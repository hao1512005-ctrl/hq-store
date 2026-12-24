using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Helpers;
using HQ.Backend.Models;
using HQ.Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace HQ.Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class PaymentController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _configuration;

        public PaymentController(AppDbContext context, IConfiguration configuration)
        {
            _context = context;
            _configuration = configuration;
        }

        [Authorize]
        [HttpPost("create-payment")]
        public async Task<IActionResult> CreatePayment([FromBody] PaymentRequest request)
        {
            try
            {
                // request.Amount từ client bị bỏ qua hoàn toàn; số tiền được lấy trực tiếp từ Order.TotalAmount trong DB.
                if (request == null || request.OrderId <= 0)
                {
                    return BadRequest(new { message = "Mã đơn hàng không hợp lệ!" });
                }

                string vnp_Returnurl = _configuration["VNPay:ReturnUrl"] ?? string.Empty;
                string vnp_Url = _configuration["VNPay:Url"] ?? "https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html";
                if (!IsConfigured(vnp_Url))
                {
                    vnp_Url = "https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html";
                }
                string vnp_TmnCode = _configuration["VNPay:TmnCode"] ?? string.Empty;
                string vnp_HashSecret = _configuration["VNPay:SecretKey"] ?? string.Empty;

                if (!IsConfigured(vnp_Returnurl) || !IsConfigured(vnp_TmnCode) || !IsConfigured(vnp_HashSecret))
                {
                    return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Cổng thanh toán chưa được cấu hình." });
                }

                var order = await _context.Orders.FindAsync(request.OrderId);
                if (order == null)
                {
                    return NotFound(new { message = "Không tìm thấy đơn hàng!" });
                }

                var currentUserIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
                if (!User.IsInRole("Admin") && (!int.TryParse(currentUserIdClaim, out var currentUserId) || order.UserId != currentUserId))
                {
                    return Forbid();
                }

                if (!string.Equals(order.PaymentMethod, "VNPay", StringComparison.OrdinalIgnoreCase))
                {
                    return BadRequest(new { message = "Đơn hàng này không sử dụng phương thức thanh toán VNPay." });
                }

                if (string.Equals(order.PaymentStatus, "NeedsReconciliation", StringComparison.OrdinalIgnoreCase))
                {
                    return Conflict(new { message = "Đơn hàng đang cần đối soát thanh toán, không thể khởi tạo giao dịch mới." });
                }

                if (!string.Equals(order.Status, "Pending", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(order.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
                {
                    return BadRequest(new { message = "Đơn hàng không ở trạng thái được phép thanh toán." });
                }

                long vnpAmount = ToVnPayAmount(order.TotalAmount);
                if (vnpAmount <= 0)
                {
                    return BadRequest(new { message = "Số tiền đơn hàng không hợp lệ!" });
                }

                string ipAddress = HttpContext.Request.Headers["X-Forwarded-For"].FirstOrDefault() ?? string.Empty;
                if (string.IsNullOrEmpty(ipAddress))
                {
                    ipAddress = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
                }
                if (ipAddress.Contains(","))
                {
                    ipAddress = ipAddress.Split(',')[0].Trim();
                }
                if (ipAddress.Contains("::ffff:"))
                {
                    ipAddress = ipAddress.Replace("::ffff:", "");
                }
                if (ipAddress.Contains(":") || string.IsNullOrEmpty(ipAddress))
                {
                    ipAddress = "127.0.0.1";
                }

                VnPayLibrary vnpay = new VnPayLibrary();
                vnpay.AddRequestData("vnp_Version", "2.1.0");
                vnpay.AddRequestData("vnp_Command", "pay");
                vnpay.AddRequestData("vnp_TmnCode", vnp_TmnCode);
                var vietnamTime = DateTime.UtcNow.AddHours(7);
                vnpay.AddRequestData("vnp_Amount", vnpAmount.ToString());
                vnpay.AddRequestData("vnp_CreateDate", vietnamTime.ToString("yyyyMMddHHmmss"));
                vnpay.AddRequestData("vnp_CurrCode", "VND");
                vnpay.AddRequestData("vnp_IpAddr", ipAddress);
                vnpay.AddRequestData("vnp_Locale", "vn");
                vnpay.AddRequestData("vnp_OrderInfo", "Thanh toan don hang:" + order.Id);
                vnpay.AddRequestData("vnp_OrderType", "other");
                vnpay.AddRequestData("vnp_ReturnUrl", vnp_Returnurl);
                vnpay.AddRequestData("vnp_TxnRef", order.Id.ToString());

                string paymentUrl = vnpay.CreateRequestUrl(vnp_Url, vnp_HashSecret);
                return Ok(new { url = paymentUrl });
            }
            catch (Exception ex)
            {
                Console.WriteLine("[VNPay Create Error Critical]: " + ex.Message);
                return StatusCode(500, new { message = "Lỗi xử lý khởi tạo cổng thanh toán VNPay!" });
            }
        }

        [AllowAnonymous]
        [HttpGet("vnpay-ipn")]
        public async Task<IActionResult> VnPayIPN()
        {
            try
            {
                string configuredTmnCode = _configuration["VNPay:TmnCode"] ?? string.Empty;
                string secretKey = _configuration["VNPay:SecretKey"] ?? string.Empty;
                if (!IsConfigured(configuredTmnCode) || !IsConfigured(secretKey))
                {
                    return StatusCode(StatusCodes.Status503ServiceUnavailable, new { RspCode = "99", Message = "Cổng thanh toán chưa được cấu hình." });
                }

                var vnpayData = Request.Query;
                VnPayLibrary vnpay = new VnPayLibrary();

                foreach (var (key, value) in vnpayData)
                {
                    if (!string.IsNullOrEmpty(key) && key.StartsWith("vnp_"))
                    {
                        vnpay.AddResponseData(key, value.ToString());
                    }
                }

                string vnp_SecureHash = Request.Query["vnp_SecureHash"].ToString();
                if (string.IsNullOrWhiteSpace(vnp_SecureHash) || !vnpay.ValidateSignature(vnp_SecureHash, secretKey))
                {
                    return BadRequest(new { RspCode = "97", Message = "Invalid Signature" });
                }

                string vnp_TmnCode = vnpay.GetResponseData("vnp_TmnCode");
                if (!FixedTimeEquals(configuredTmnCode, vnp_TmnCode))
                {
                    return BadRequest(new { RspCode = "97", Message = "Invalid TmnCode" });
                }

                if (!int.TryParse(vnpay.GetResponseData("vnp_TxnRef"), out int orderId) || orderId <= 0)
                {
                    return BadRequest(new { RspCode = "01", Message = "Invalid OrderId" });
                }

                if (!long.TryParse(vnpay.GetResponseData("vnp_Amount"), out long vnpAmount) || vnpAmount <= 0)
                {
                    return BadRequest(new { RspCode = "04", Message = "Invalid Amount" });
                }

                string vnp_ResponseCode = vnpay.GetResponseData("vnp_ResponseCode");
                string vnp_TransactionStatus = vnpay.GetResponseData("vnp_TransactionStatus");
                string vnp_TransactionNo = vnpay.GetResponseData("vnp_TransactionNo");

                if (vnp_ResponseCode != "00" || vnp_TransactionStatus != "00")
                {
                    return Ok(new { RspCode = "00", Message = "Payment not successful" });
                }

                if (string.IsNullOrWhiteSpace(vnp_TransactionNo))
                {
                    return BadRequest(new { RspCode = "99", Message = "Missing vnp_TransactionNo" });
                }

                using var transaction = await _context.Database.BeginTransactionAsync();
                try
                {
                    var existingTx = await _context.PaymentTransactions
                        .FirstOrDefaultAsync(pt => pt.Provider == "VNPay" && pt.ExternalTransactionId == vnp_TransactionNo);

                    if (existingTx != null)
                    {
                        await transaction.RollbackAsync();
                        if (existingTx.OrderId == orderId)
                        {
                            return Ok(new { RspCode = "00", Message = "Confirm Success" });
                        }
                        return Conflict(new { RspCode = "99", Message = "Transaction already used for another order" });
                    }

                    var order = await _context.Orders.FindAsync(orderId);
                    if (order == null)
                    {
                        await transaction.RollbackAsync();
                        return NotFound(new { RspCode = "01", Message = "Order not found" });
                    }

                    if (!string.Equals(order.PaymentMethod, "VNPay", StringComparison.OrdinalIgnoreCase))
                    {
                        await transaction.RollbackAsync();
                        return BadRequest(new { RspCode = "02", Message = "Order does not use VNPay payment method" });
                    }

                    if (string.Equals(order.PaymentStatus, "NeedsReconciliation", StringComparison.OrdinalIgnoreCase))
                    {
                        await transaction.RollbackAsync();
                        return Conflict(new { RspCode = "02", Message = "Order requires reconciliation" });
                    }

                    long expectedVnpAmount = ToVnPayAmount(order.TotalAmount);
                    if (vnpAmount != expectedVnpAmount)
                    {
                        await transaction.RollbackAsync();
                        return BadRequest(new { RspCode = "04", Message = "Invalid Amount" });
                    }

                    if (string.Equals(order.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
                    {
                        await transaction.RollbackAsync();
                        return Ok(new { RspCode = "00", Message = "Order already confirmed" });
                    }

                    if (!string.Equals(order.Status, "Pending", StringComparison.OrdinalIgnoreCase))
                    {
                        await transaction.RollbackAsync();
                        return BadRequest(new { RspCode = "02", Message = "Order is not in Pending state" });
                    }

                    if (_context.Database.IsRelational())
                    {
                        var nowUtc = DateTime.UtcNow;
                        int updatedRows = await _context.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE orders SET payment_status = 'Paid', payment_date = {nowUtc} WHERE id = {order.Id} AND status = 'Pending' AND payment_status <> 'Paid'");

                        if (updatedRows == 0)
                        {
                            await transaction.RollbackAsync();
                            return Ok(new { RspCode = "00", Message = "Order already processed" });
                        }
                    }
                    else
                    {
                        order.PaymentStatus = "Paid";
                        order.PaymentDate = DateTime.UtcNow;
                    }

                    _context.PaymentTransactions.Add(new PaymentTransaction
                    {
                        OrderId = order.Id,
                        Provider = "VNPay",
                        ExternalTransactionId = vnp_TransactionNo,
                        Amount = order.TotalAmount,
                        Status = "Success",
                        CreatedAt = DateTime.UtcNow
                    });

                    OrderNotificationHelper.AddPaymentSucceededNotification(_context, order);

                    await _context.SaveChangesAsync();
                    await transaction.CommitAsync();

                    // Chỉ xóa giỏ hàng SAU KHI DB transaction thanh toán đã commit hoàn tất
                    if (order.UserId.HasValue)
                    {
                        await ClearOrderedCartItemsAsync(order.UserId.Value, order.Id);
                    }

                    return Ok(new { RspCode = "00", Message = "Confirm Success" });
                }
                catch (DbUpdateException)
                {
                    await transaction.RollbackAsync();
                    _context.ChangeTracker.Clear();

                    var existing = await _context.PaymentTransactions
                        .AsNoTracking()
                        .FirstOrDefaultAsync(pt => pt.Provider == "VNPay" && pt.ExternalTransactionId == vnp_TransactionNo);

                    if (existing != null)
                    {
                        if (existing.OrderId == orderId)
                        {
                            return Ok(new { RspCode = "00", Message = "Confirm Success" });
                        }
                        Console.WriteLine($"[VNPay IPN Conflict]: Transaction {vnp_TransactionNo} already belongs to another order.");
                        return Conflict(new { RspCode = "99", Message = "Transaction already used for another order" });
                    }

                    return StatusCode(500, new { RspCode = "99", Message = "Lỗi xử lý thanh toán" });
                }
                catch (Exception ex)
                {
                    await transaction.RollbackAsync();
                    Console.WriteLine($"[VNPay IPN Transaction Error]: {ex.Message}");
                    return StatusCode(500, new { RspCode = "99", Message = "Lỗi xử lý thanh toán" });
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine("[VNPay IPN Error]: " + ex.Message);
                return StatusCode(500, new { RspCode = "99", Message = "Internal Error" });
            }
        }

        private async Task ClearOrderedCartItemsAsync(int userId, int orderId)
        {
            var cart = await _context.Carts.FirstOrDefaultAsync(c => c.UserId == userId);
            if (cart == null) return;

            var orderedVariantIds = await _context.OrderItems
                .Where(oi => oi.OrderId == orderId)
                .Select(oi => oi.VariantId)
                .ToListAsync();

            var cartItemsToRemove = await _context.CartItems
                .Where(ci => ci.CartId == cart.Id && orderedVariantIds.Contains(ci.VariantId))
                .ToListAsync();

            if (cartItemsToRemove.Any())
            {
                _context.CartItems.RemoveRange(cartItemsToRemove);
                await _context.SaveChangesAsync();
            }
        }

        private static long ToVnPayAmount(decimal totalAmountVnd) =>
            decimal.ToInt64(decimal.Round(totalAmountVnd, 0, MidpointRounding.AwayFromZero)) * 100L;

        private static bool IsConfigured(string value) =>
            !string.IsNullOrWhiteSpace(value) &&
            !value.Contains("YOUR_", StringComparison.OrdinalIgnoreCase);

        private static bool FixedTimeEquals(string expected, string actual)
        {
            var expectedBytes = Encoding.UTF8.GetBytes(expected ?? string.Empty);
            var actualBytes = Encoding.UTF8.GetBytes(actual ?? string.Empty);
            return CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);
        }
    }
}
