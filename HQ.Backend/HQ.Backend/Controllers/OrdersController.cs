using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Models;
using HQ.Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace HQ.Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class OrdersController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _configuration;
        private static readonly Regex OrderCodeRegex = new(@"\b(HQ[A-Z0-9]+)\b", RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Dictionary<string, HashSet<string>> AllowedTransitions = new(StringComparer.OrdinalIgnoreCase)
        {
            ["Pending"] = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Shipping", "Success", "Cancel" },
            ["Shipping"] = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Success", "Cancel" },
            ["Success"] = new HashSet<string>(StringComparer.OrdinalIgnoreCase),
            ["Cancel"] = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        };

        public OrdersController(AppDbContext context, IConfiguration configuration)
        {
            _context = context;
            _configuration = configuration;
        }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out var id) ? id : null;
        }

        private static string NormalizePaymentMethod(string? method)
        {
            if (string.IsNullOrWhiteSpace(method)) return "COD";
            var normalized = method.Trim().ToLowerInvariant();
            return normalized switch
            {
                "qr" or "bank" => "QR",
                "vnpay" => "VNPay",
                "cod" => "COD",
                _ => "COD"
            };
        }

        private static string? NormalizeOrderStatus(string? status)
        {
            if (string.IsNullOrWhiteSpace(status)) return null;
            return status.Trim().ToLowerInvariant() switch
            {
                "pending" => "Pending",
                "shipping" => "Shipping",
                "success" => "Success",
                "cancel" => "Cancel",
                _ => null
            };
        }

        private async Task RestoreOrderStockAsync(int orderId)
        {
            var orderItems = await _context.OrderItems
                .Where(oi => oi.OrderId == orderId)
                .ToListAsync();

            foreach (var item in orderItems)
            {
                var variant = await _context.ProductVariants.FindAsync(item.VariantId);
                if (variant != null)
                {
                    variant.StockQuantity += item.Quantity;
                    _context.ProductVariants.Update(variant);
                }
            }
        }


        [Authorize]
        [HttpPost("create")]
        public async Task<IActionResult> CreateOrder([FromBody] CreateOrderRequest request)
        {
            var currentUserId = GetCurrentUserId();
            if (!User.IsInRole("Admin") && (!currentUserId.HasValue || (request.UserId > 0 && request.UserId != currentUserId.Value)))
            {
                return Forbid();
            }

            int effectiveUserId = currentUserId ?? request.UserId;

            if (request.Items == null || !request.Items.Any())
            {
                return BadRequest(new { message = "Đơn hàng phải có ít nhất 1 sản phẩm!" });
            }

            if (request.Items.Any(i => i.Quantity <= 0))
            {
                return BadRequest(new { message = "Số lượng sản phẩm phải lớn hơn 0!" });
            }

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var groupedItems = request.Items
                    .GroupBy(i => i.VariantId)
                    .Select(g => new { VariantId = g.Key, Quantity = g.Sum(x => x.Quantity) })
                    .ToList();

                decimal subtotal = 0m;
                var orderItems = new List<OrderItem>();

                foreach (var item in groupedItems)
                {
                    var variant = await _context.ProductVariants.FindAsync(item.VariantId);
                    if (variant == null)
                    {
                        await transaction.RollbackAsync();
                        return NotFound(new { message = $"Sản phẩm variant {item.VariantId} không tồn tại!" });
                    }

                    if (variant.StockQuantity < item.Quantity)
                    {
                        await transaction.RollbackAsync();
                        return BadRequest(new { message = $"Sản phẩm '{variant.Color} - Size {variant.Size}' chỉ còn {variant.StockQuantity} sản phẩm, không đủ {item.Quantity}!" });
                    }

                    // Trừ tồn kho ngay khi tạo đơn hợp lệ
                    variant.StockQuantity -= item.Quantity;
                    _context.ProductVariants.Update(variant);

                    subtotal += variant.Price * item.Quantity;

                    orderItems.Add(new OrderItem
                    {
                        VariantId = item.VariantId,
                        Quantity = item.Quantity,
                        PriceAtPurchase = variant.Price
                    });
                }

                // Kiểm tra và tính lại voucher từ DB (không tin tổng tiền từ frontend)
                decimal discountAmount = 0m;
                string? appliedPromoCode = null;
                if (!string.IsNullOrWhiteSpace(request.PromoCode))
                {
                    var now = DateTime.Now;
                    var promoCode = request.PromoCode.Trim();
                    var normalizedPromoCode = promoCode.ToLower();
                    var promotion = await _context.Promotions
                        .FirstOrDefaultAsync(p => p.Code.ToLower() == normalizedPromoCode && p.Status == 1 && p.StartDate <= now && p.EndDate >= now);

                    if (promotion == null)
                    {
                        await transaction.RollbackAsync();
                        return BadRequest(new { message = "Mã giảm giá không hợp lệ hoặc đã hết hạn!" });
                    }

                    if (!await PromotionEligibilityHelper.IsEligibleForPromotionAsync(_context, promotion.Code, effectiveUserId))
                    {
                        await transaction.RollbackAsync();
                        return BadRequest(new { message = PromotionEligibilityHelper.FirstOrderPromoRejectedMessage });
                    }

                    appliedPromoCode = promotion.Code;
                    discountAmount = promotion.DiscountType == "Percentage"
                        ? Math.Round(subtotal * promotion.DiscountValue / 100m, 0, MidpointRounding.AwayFromZero)
                        : Math.Min(promotion.DiscountValue, subtotal);
                }

                decimal shippingFee = ShippingPolicyHelper.CalculateShippingFee(subtotal);
                decimal finalTotal = Math.Max(0m, subtotal - discountAmount) + shippingFee;
                string paymentMethod = NormalizePaymentMethod(request.PaymentMethod);
                string orderCode = "HQ" + DateTime.Now.ToString("yyMMddHHmm") + new Random().Next(100, 999);

                var order = new Order
                {
                    UserId = effectiveUserId,
                    FullName = request.FullName,
                    Email = request.Email,
                    Phone = request.Phone,
                    Address = request.Address,
                    TotalAmount = finalTotal,
                    PromoCode = appliedPromoCode,
                    OrderCode = orderCode,
                    Status = "Pending",
                    PaymentMethod = paymentMethod,
                    PaymentStatus = "Unpaid",
                    OrderDate = DateTime.Now,
                    PaymentDate = null
                };

                _context.Orders.Add(order);
                await _context.SaveChangesAsync();

                foreach (var orderItem in orderItems)
                {
                    orderItem.OrderId = order.Id;
                }

                _context.OrderItems.AddRange(orderItems);
                await _context.SaveChangesAsync();

                await CartOrderSyncHelper.DeductOrderedCartItemsOnceAsync(_context, order, orderItems);
                OrderNotificationHelper.AddOrderCreatedNotification(_context, order);
                await _context.SaveChangesAsync();

                await transaction.CommitAsync();

                return Ok(new
                {
                    id = order.Id,
                    orderCode = order.OrderCode,
                    subtotal = subtotal,
                    discountAmount = discountAmount,
                    shippingFee = shippingFee,
                    totalAmount = order.TotalAmount,
                    paymentMethod = order.PaymentMethod
                });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Lỗi tạo đơn", error = ex.Message });
            }
        }

        // Casso Webhook v1 (payload: { error, data: [...] }) sử dụng HTTP header "secure-token"
        [AllowAnonymous]
        [HttpPost("webhook/casso")]
        public async Task<IActionResult> CassoWebhook([FromBody] CassoWebhookRequest request)
        {
            var expectedToken = _configuration["Casso:SecureToken"];
            if (string.IsNullOrWhiteSpace(expectedToken))
            {
                expectedToken = Environment.GetEnvironmentVariable("CASSO_SECURE_TOKEN");
            }

            if (string.IsNullOrWhiteSpace(expectedToken) ||
                expectedToken.Contains("YOUR_", StringComparison.OrdinalIgnoreCase))
            {
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = 1, message = "Casso webhook chưa được cấu hình." });
            }

            var providedToken = Request.Headers["secure-token"].FirstOrDefault();
            if (string.IsNullOrWhiteSpace(providedToken) || !FixedTimeEquals(expectedToken, providedToken))
            {
                return Unauthorized(new { error = 1, message = "Unauthorized webhook" });
            }

            if (request == null || request.error != 0 || request.data == null || !request.data.Any())
            {
                return BadRequest(new { error = 1, message = "Không có dữ liệu giao dịch hợp lệ" });
            }

            using var dbTransaction = await _context.Database.BeginTransactionAsync();
            var confirmedOrdersForCartSync = new List<Order>();
            try
            {
                foreach (var transaction in request.data)
                {
                    if (transaction.amount <= 0)
                    {
                        await dbTransaction.RollbackAsync();
                        return BadRequest(new { error = 1, message = "Số tiền giao dịch phải lớn hơn 0" });
                    }

                    var txId = !string.IsNullOrWhiteSpace(transaction.tid)
                        ? transaction.tid.Trim()
                        : (transaction.id?.Trim() ?? string.Empty);

                    if (string.IsNullOrWhiteSpace(txId))
                    {
                        await dbTransaction.RollbackAsync();
                        return BadRequest(new { error = 1, message = "Thiếu mã giao dịch (tid/id)" });
                    }

                    var existingTx = await _context.PaymentTransactions
                        .FirstOrDefaultAsync(pt => pt.Provider == "Casso" && pt.ExternalTransactionId == txId);

                    var description = transaction.description ?? string.Empty;
                    var extractedCodes = OrderCodeRegex.Matches(description)
                        .Select(m => m.Groups[1].Value.ToUpperInvariant())
                        .Distinct()
                        .ToList();

                    Order? matchedOrder = null;
                    if (extractedCodes.Count > 0)
                    {
                        matchedOrder = await _context.Orders
                            .FirstOrDefaultAsync(o => extractedCodes.Contains(o.OrderCode.ToUpper()));
                    }

                    if (existingTx != null)
                    {
                        if (matchedOrder != null && existingTx.OrderId != matchedOrder.Id)
                        {
                            await dbTransaction.RollbackAsync();
                            return Conflict(new { error = 1, message = "Mã giao dịch đã được sử dụng cho đơn hàng khác" });
                        }
                        continue;
                    }

                    if (matchedOrder == null)
                    {
                        continue;
                    }

                    if (!string.Equals(matchedOrder.PaymentMethod, "QR", StringComparison.OrdinalIgnoreCase) &&
                        !string.Equals(matchedOrder.PaymentMethod, "Bank", StringComparison.OrdinalIgnoreCase) &&
                        !string.Equals(matchedOrder.PaymentMethod, "Casso", StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    if (!string.Equals(matchedOrder.Status, "Pending", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(matchedOrder.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(matchedOrder.PaymentStatus, "NeedsReconciliation", StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    if (transaction.amount != matchedOrder.TotalAmount)
                    {
                        matchedOrder.PaymentStatus = "NeedsReconciliation";
                        _context.PaymentTransactions.Add(new PaymentTransaction
                        {
                            OrderId = matchedOrder.Id,
                            Provider = "Casso",
                            ExternalTransactionId = txId,
                            Amount = transaction.amount,
                            Status = "NeedsReconciliation",
                            CreatedAt = DateTime.UtcNow
                        });
                        continue;
                    }

                    if (_context.Database.IsRelational())
                    {
                        var nowUtc = DateTime.UtcNow;
                        int updatedRows = await _context.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE orders SET payment_status = 'Paid', payment_date = {nowUtc} WHERE id = {matchedOrder.Id} AND status = 'Pending' AND payment_status NOT IN ('Paid', 'NeedsReconciliation')");

                        if (updatedRows == 0)
                        {
                            continue;
                        }
                    }
                    else
                    {
                        // Chỉ xác nhận đã thanh toán; trạng thái giao hàng giữ Pending để Admin xử lý tiếp (Shipping -> Success).
                        matchedOrder.PaymentStatus = "Paid";
                        matchedOrder.PaymentDate = DateTime.UtcNow;
                    }

                    _context.PaymentTransactions.Add(new PaymentTransaction
                    {
                        OrderId = matchedOrder.Id,
                        Provider = "Casso",
                        ExternalTransactionId = txId,
                        Amount = transaction.amount,
                        Status = "Success",
                        CreatedAt = DateTime.UtcNow
                    });

                    OrderNotificationHelper.AddPaymentSucceededNotification(_context, matchedOrder);

                    if (matchedOrder.UserId.HasValue)
                    {
                        confirmedOrdersForCartSync.Add(matchedOrder);
                    }
                }

                await _context.SaveChangesAsync();
                await dbTransaction.CommitAsync();

                // Chỉ trừ/xóa giỏ hàng SAU KHI DB transaction thanh toán đã commit hoàn tất
                if (confirmedOrdersForCartSync.Any())
                {
                    bool anyCartUpdated = false;
                    foreach (var syncedOrder in confirmedOrdersForCartSync)
                    {
                        if (await CartOrderSyncHelper.DeductOrderedCartItemsOnceAsync(_context, syncedOrder))
                        {
                            anyCartUpdated = true;
                        }
                    }

                    if (anyCartUpdated)
                    {
                        await _context.SaveChangesAsync();
                    }
                }

                return Ok(new { error = 0, message = "Xử lý thành công" });
            }
            catch (DbUpdateException)
            {
                await dbTransaction.RollbackAsync();
                _context.ChangeTracker.Clear();

                foreach (var transaction in request.data)
                {
                    var txId = !string.IsNullOrWhiteSpace(transaction.tid)
                        ? transaction.tid.Trim()
                        : (transaction.id?.Trim() ?? string.Empty);
                    if (string.IsNullOrWhiteSpace(txId)) continue;

                    var existing = await _context.PaymentTransactions
                        .AsNoTracking()
                        .FirstOrDefaultAsync(pt => pt.Provider == "Casso" && pt.ExternalTransactionId == txId);

                    if (existing != null)
                    {
                        var extractedCodes = OrderCodeRegex.Matches(transaction.description ?? string.Empty)
                            .Select(m => m.Groups[1].Value.ToUpperInvariant())
                            .Distinct()
                            .ToList();
                        var matched = extractedCodes.Count > 0
                            ? await _context.Orders.AsNoTracking().FirstOrDefaultAsync(o => extractedCodes.Contains(o.OrderCode.ToUpper()))
                            : null;

                        if (matched != null && existing.OrderId != matched.Id)
                        {
                            Console.WriteLine($"[Casso Webhook Conflict]: Transaction {txId} already belongs to another order.");
                            return Conflict(new { error = 1, message = "Mã giao dịch đã được sử dụng cho đơn hàng khác" });
                        }
                    }
                }

                return Ok(new { error = 0, message = "Giao dịch đã được xử lý trước đó" });
            }
            catch (Exception ex)
            {
                await dbTransaction.RollbackAsync();
                Console.WriteLine($"[Casso Webhook Error]: {ex.Message}");
                return StatusCode(500, new { error = 1, message = "Lỗi Database" });
            }
        }

        private static bool FixedTimeEquals(string expected, string actual)
        {
            var expectedBytes = Encoding.UTF8.GetBytes(expected ?? string.Empty);
            var actualBytes = Encoding.UTF8.GetBytes(actual ?? string.Empty);
            return CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);
        }

        [Authorize(Roles = "Admin")]
        [HttpGet("admin/all")]
        public async Task<IActionResult> GetAllOrders()
        {
            var orders = await _context.Orders
                .OrderByDescending(o => o.OrderDate)
                .Select(o => new
                {
                    o.Id,
                    o.UserId,
                    o.OrderCode,
                    o.FullName,
                    o.Email,
                    o.Phone,
                    o.Address,
                    o.TotalAmount,
                    o.Status,
                    o.PaymentMethod,
                    o.PaymentStatus,
                    o.OrderDate,
                    o.PaymentDate
                })
                .ToListAsync();

            return Ok(orders);
        }

        [Authorize]
        [HttpGet("user/{userId}")]
        public async Task<IActionResult> GetUserOrders(int userId)
        {
            var currentUserId = GetCurrentUserId();
            if (!User.IsInRole("Admin") && (!currentUserId.HasValue || currentUserId.Value != userId))
            {
                return Forbid();
            }

            var orders = await _context.Orders
                .Where(o => o.UserId == userId)
                .OrderByDescending(o => o.OrderDate)
                .Select(o => new
                {
                    o.Id,
                    o.OrderCode,
                    o.TotalAmount,
                    o.Status,
                    o.PaymentMethod,
                    o.PaymentStatus,
                    o.OrderDate
                })
                .ToListAsync();

            return Ok(orders);
        }

        [Authorize]
        [HttpGet("{id}")]
        public async Task<IActionResult> GetOrderById(int id)
        {
            var order = await _context.Orders.FirstOrDefaultAsync(o => o.Id == id);

            if (order == null)
                return NotFound(new { message = "Không tìm thấy đơn hàng" });

            var currentUserId = GetCurrentUserId();
            if (!User.IsInRole("Admin") && (!currentUserId.HasValue || order.UserId != currentUserId.Value))
            {
                return Forbid();
            }

            var items = await _context.OrderItems
                .Where(oi => oi.OrderId == id)
                .Join(_context.ProductVariants, oi => oi.VariantId, v => v.Id, (oi, v) => new { oi, v })
                .Join(_context.Products, joined => joined.v.ProductId, p => p.Id, (joined, p) => new
                {
                    Id = joined.oi.Id,
                    VariantId = joined.v.Id,
                    ProductId = p.Id,
                    ProductName = p.Name,
                    Size = joined.v.Size,
                    Color = joined.v.Color,
                    PriceAtPurchase = joined.oi.PriceAtPurchase,
                    Quantity = joined.oi.Quantity,
                    Image = p.ImageUrl
                }).ToListAsync();

            return Ok(new
            {
                id = order.Id,
                userId = order.UserId,
                orderCode = order.OrderCode,
                fullName = order.FullName,
                email = order.Email,
                phone = order.Phone,
                address = order.Address,
                totalAmount = order.TotalAmount,
                status = order.Status,
                paymentMethod = order.PaymentMethod,
                paymentStatus = order.PaymentStatus,
                orderDate = order.OrderDate,
                paymentDate = order.PaymentDate,
                items = items
            });
        }

        [Authorize(Roles = "Admin")]
        [HttpPut("{id}/status")]
        public async Task<IActionResult> UpdateOrderStatus(int id, [FromBody] UpdateOrderStatusRequest request)
        {
            var targetStatus = NormalizeOrderStatus(request?.Status);
            if (targetStatus == null)
            {
                return BadRequest(new { message = "Trạng thái không hợp lệ. Chỉ chấp nhận: Pending, Shipping, Success, Cancel." });
            }

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var order = await _context.Orders.FindAsync(id);
                if (order == null)
                {
                    await transaction.RollbackAsync();
                    return NotFound(new { message = "Không tìm thấy đơn hàng để cập nhật" });
                }

                var currentStatus = NormalizeOrderStatus(order.Status) ?? order.Status;
                if (string.Equals(currentStatus, targetStatus, StringComparison.OrdinalIgnoreCase))
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new { message = $"Đơn hàng đã ở trạng thái '{targetStatus}'." });
                }

                if (!AllowedTransitions.TryGetValue(currentStatus, out var validNext) || !validNext.Contains(targetStatus))
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new { message = $"Không thể chuyển trạng thái từ '{currentStatus}' sang '{targetStatus}'." });
                }

                if (targetStatus == "Cancel")
                {
                    await RestoreOrderStockAsync(order.Id);
                }
                else if (targetStatus == "Success")
                {
                    // Không tự động đánh dấu PaymentStatus = "Paid" khi Admin chuyển trạng thái giao hàng sang Success.
                    // QR/VNPay chỉ được Paid qua callback hợp lệ từ provider; COD chỉ Paid qua endpoint xác nhận thu tiền.
                    await CartOrderSyncHelper.DeductOrderedCartItemsOnceAsync(_context, order);
                }

                order.Status = targetStatus;
                _context.Orders.Update(order);
                OrderNotificationHelper.AddStatusUpdatedNotification(_context, order, targetStatus);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new { message = "Cập nhật trạng thái đơn hàng thành công", status = order.Status, paymentStatus = order.PaymentStatus });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Lỗi khi cập nhật trạng thái đơn hàng", error = ex.Message });
            }
        }

        [Authorize(Roles = "Admin")]
        [HttpPut("{id}/confirm-cod-payment")]
        public async Task<IActionResult> ConfirmCodPayment(int id)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var order = await _context.Orders.FindAsync(id);
                if (order == null)
                {
                    await transaction.RollbackAsync();
                    return NotFound(new { message = "Không tìm thấy đơn hàng" });
                }

                if (!string.Equals(order.PaymentMethod, "COD", StringComparison.OrdinalIgnoreCase))
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new { message = "Chỉ đơn hàng COD mới được xác nhận thu tiền thủ công." });
                }

                if (string.Equals(order.PaymentStatus, "NeedsReconciliation", StringComparison.OrdinalIgnoreCase))
                {
                    await transaction.RollbackAsync();
                    return Conflict(new { message = "Đơn hàng đang cần đối soát (NeedsReconciliation), không thể xác nhận thu tiền." });
                }

                if (string.Equals(order.Status, "Cancel", StringComparison.OrdinalIgnoreCase))
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new { message = "Không thể xác nhận thu tiền cho đơn hàng đã hủy." });
                }

                if (string.Equals(order.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new { message = "Đơn hàng COD này đã được xác nhận thu tiền trước đó." });
                }

                order.PaymentStatus = "Paid";
                order.PaymentDate ??= DateTime.UtcNow;

                _context.PaymentTransactions.Add(new PaymentTransaction
                {
                    OrderId = order.Id,
                    Provider = "COD",
                    ExternalTransactionId = $"COD-{order.Id}",
                    Amount = order.TotalAmount,
                    Status = "Success",
                    CreatedAt = DateTime.UtcNow
                });

                OrderNotificationHelper.AddPaymentSucceededNotification(_context, order);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new
                {
                    message = "Xác nhận đã thu tiền COD thành công.",
                    status = order.Status,
                    paymentStatus = order.PaymentStatus
                });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Lỗi khi xác nhận thu tiền COD", error = ex.Message });
            }
        }

        [Authorize]
        [HttpPut("{id}/cancel")]
        public async Task<IActionResult> CancelOrderByUser(int id)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var order = await _context.Orders.FindAsync(id);
                if (order == null)
                {
                    await transaction.RollbackAsync();
                    return NotFound(new { message = "Không tìm thấy đơn hàng" });
                }

                var currentUserId = GetCurrentUserId();
                if (!User.IsInRole("Admin") && (!currentUserId.HasValue || order.UserId != currentUserId.Value))
                {
                    await transaction.RollbackAsync();
                    return Forbid();
                }

                if (!string.Equals(order.Status, "Pending", StringComparison.OrdinalIgnoreCase))
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new { message = "Chỉ có thể hủy đơn hàng khi đang ở trạng thái Chờ xử lý (Pending)." });
                }

                await RestoreOrderStockAsync(order.Id);
                order.Status = "Cancel";
                _context.Orders.Update(order);
                OrderNotificationHelper.AddStatusUpdatedNotification(_context, order, "Cancel", canceledByCustomer: true);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new { message = "Đã hủy đơn hàng và hoàn trả tồn kho thành công.", status = order.Status });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Lỗi khi hủy đơn hàng", error = ex.Message });
            }
        }

        [Authorize(Roles = "Admin")]
        [HttpDelete("cleanup-unpaid")]
        public async Task<IActionResult> CleanupUnpaidOrders()
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var cutoff = DateTime.Now.AddHours(-24);
                var expiredOrders = await _context.Orders
                    .Where(o => o.Status == "Pending" && o.PaymentStatus == "Unpaid" && o.OrderDate <= cutoff)
                    .ToListAsync();

                if (!expiredOrders.Any())
                {
                    await transaction.RollbackAsync();
                    return Ok(new { message = "Không có đơn hàng nào quá hạn cần xử lý." });
                }

                foreach (var order in expiredOrders)
                {
                    await RestoreOrderStockAsync(order.Id);
                    order.Status = "Cancel";
                    OrderNotificationHelper.AddStatusUpdatedNotification(
                        _context,
                        order,
                        "Cancel",
                        customMessage: $"Đơn hàng #{order.OrderCode} đã tự động hủy do quá thời hạn thanh toán 24 giờ."
                    );
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new { message = $"Đã hủy thành công {expiredOrders.Count} đơn hàng chưa thanh toán quá 24h và hoàn trả kho." });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Lỗi khi xử lý đơn hàng quá hạn", error = ex.Message });
            }
        }

        [Authorize(Roles = "Admin")]
        [HttpDelete("delete-canceled")]
        public async Task<IActionResult> DeleteCanceledOrders()
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                int rowsAffected;
                if (_context.Database.IsRelational())
                {
                    // Xóa order_items thuộc nhóm đơn hợp lệ trước để tương thích cả FK ON DELETE RESTRICT lẫn CASCADE trên MySQL/MariaDB 10.4
                    await _context.Database.ExecuteSqlRawAsync(
                        @"DELETE oi FROM order_items oi
                          INNER JOIN orders o ON oi.order_id = o.id
                          WHERE o.status = 'Cancel'
                            AND o.payment_status = 'Unpaid'
                            AND NOT EXISTS (
                                SELECT 1 FROM payment_transactions pt WHERE pt.order_id = o.id
                            )"
                    );

                    rowsAffected = await _context.Database.ExecuteSqlRawAsync(
                        @"DELETE FROM orders
                          WHERE status = 'Cancel'
                            AND payment_status = 'Unpaid'
                            AND NOT EXISTS (
                                SELECT 1 FROM payment_transactions pt WHERE pt.order_id = orders.id
                            )"
                    );
                }
                else
                {
                    var txOrderIds = await _context.PaymentTransactions
                        .Select(pt => pt.OrderId)
                        .Distinct()
                        .ToListAsync();

                    var deletableOrders = await _context.Orders
                        .Where(o => o.Status == "Cancel"
                            && o.PaymentStatus == "Unpaid"
                            && !txOrderIds.Contains(o.Id))
                        .ToListAsync();

                    rowsAffected = deletableOrders.Count;
                    if (rowsAffected > 0)
                    {
                        var deletableIds = deletableOrders.Select(o => o.Id).ToList();
                        var deletableItems = await _context.OrderItems
                            .Where(oi => deletableIds.Contains(oi.OrderId))
                            .ToListAsync();

                        _context.OrderItems.RemoveRange(deletableItems);
                        _context.Orders.RemoveRange(deletableOrders);
                        await _context.SaveChangesAsync();
                    }
                }

                await transaction.CommitAsync();

                if (rowsAffected == 0)
                {
                    return Ok(new { message = "Không có đơn hàng đã hủy nào cần xóa." });
                }

                return Ok(new { message = $"Đã xóa thành công {rowsAffected} đơn hàng đã hủy khỏi hệ thống." });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Lỗi khi xóa đơn hàng đã hủy", error = ex.Message });
            }
        }
    }
}
