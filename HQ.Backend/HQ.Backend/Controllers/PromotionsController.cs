using HQ.Backend.Data;
using HQ.Backend.Models;
using HQ.Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using System.Security.Claims;

namespace HQ.Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class PromotionsController : ControllerBase
    {
        private static readonly NumberFormatInfo ViNumberFormat = new()
        {
            NumberGroupSeparator = ".",
            NumberDecimalSeparator = ","
        };

        private readonly AppDbContext _context;

        public PromotionsController(AppDbContext context)
        {
            _context = context;
        }

        private int? GetCurrentUserId()
        {
            var claim = User?.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out var id) ? id : null;
        }

        [HttpGet]
        public async Task<IActionResult> GetPromotions([FromQuery] bool activeOnly = false)
        {
            var now = DateTime.Now;
            var query = _context.Promotions.AsQueryable();

            if (activeOnly)
            {
                query = query.Where(p => p.Status == 1 && p.StartDate <= now && p.EndDate >= now);
            }

            var promotions = await query
                .OrderByDescending(p => p.Id)
                .ToListAsync();

            if (!activeOnly)
            {
                return Ok(promotions);
            }

            var currentUserId = GetCurrentUserId();
            if (currentUserId.HasValue &&
                await PromotionEligibilityHelper.HasPlacedActiveOrderAsync(_context, currentUserId.Value))
            {
                promotions = promotions
                    .Where(p => !PromotionEligibilityHelper.IsWelcomePromoCode(p.Code))
                    .ToList();
            }

            var activePromotions = promotions.Select(p => new
            {
                p.Id,
                p.Code,
                p.Description,
                p.DiscountValue,
                p.DiscountType,
                DiscountText = string.Equals(p.DiscountType, "Percentage", StringComparison.OrdinalIgnoreCase)
                    ? $"{p.DiscountValue.ToString("0.##", CultureInfo.InvariantCulture)}%"
                    : $"{p.DiscountValue.ToString("#,0", ViNumberFormat)}đ",
                StartDate = p.StartDate.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture),
                EndDate = p.EndDate.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture),
                p.Status
            });

            return Ok(activePromotions);
        }

        [HttpGet("validate/{code}")]
        public async Task<IActionResult> ValidatePromotion(string code)
        {
            var normalizedCode = (code ?? string.Empty).Trim().ToLower();
            var now = DateTime.Now;
            var promotion = await _context.Promotions
                .Where(p => p.Status == 1 && p.StartDate <= now && p.EndDate >= now && p.Code.ToLower() == normalizedCode)
                .Select(p => new {
                    p.Code,
                    p.Description,
                    p.DiscountValue,
                    p.DiscountType
                })
                .FirstOrDefaultAsync();

            if (promotion == null)
            {
                return NotFound(new { message = "Mã giảm giá không hợp lệ hoặc đã hết hạn." });
            }

            var currentUserId = GetCurrentUserId();
            if (!await PromotionEligibilityHelper.IsEligibleForPromotionAsync(_context, promotion.Code, currentUserId))
            {
                return BadRequest(new { message = PromotionEligibilityHelper.FirstOrderPromoRejectedMessage });
            }

            return Ok(promotion);
        }
        [Authorize(Roles = "Admin")]
        [HttpPost]
        public async Task<IActionResult> CreatePromotion([FromBody] Promotion promotion)
        {
            if (promotion == null) return BadRequest();

            try
            {
                _context.Promotions.Add(promotion);
                await _context.SaveChangesAsync();
                return Ok(promotion);
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Lỗi: {ex.Message}");
            }
        }
        [Authorize(Roles = "Admin")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdatePromotion(int id, [FromBody] Promotion promotion)
        {
            if (id != promotion.Id) return BadRequest("ID không khớp.");

            // Đánh dấu bản ghi này đã bị thay đổi
            _context.Entry(promotion).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
                return Ok(new { message = "Cập nhật thành công!" });
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!_context.Promotions.Any(p => p.Id == id)) return NotFound();
                throw;
            }
        }
        [Authorize(Roles = "Admin")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeletePromotion(int id)
        {
            var promotion = await _context.Promotions.FindAsync(id);
            if (promotion == null) return NotFound();

            _context.Promotions.Remove(promotion);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Đã xóa khuyến mãi thành công." });
        }
        [Authorize(Roles = "Admin")]
        [HttpGet("inventory")]
        public async Task<IActionResult> GetInventory()
        {
            try 
            {
                var inventory = await _context.ProductVariants
                    .Include(v => v.Product)
                        .ThenInclude(p => p.Category)
                    .Select(v => new {
                        sku = v.Sku,
                        productName = v.Product.Name,
                        categoryName = v.Product.Category != null ? v.Product.Category.Name : "N/A",
                        stockQuantity = v.StockQuantity,
                        size = v.Size,
                        color = v.Color,
                        // FIX: So sánh Status không phân biệt hoa thường (Pending/pending)
                        reservedQuantity = _context.OrderItems
                            .Where(oi => oi.VariantId == v.Id && 
                                        oi.Order.Status.ToLower() == "pending") 
                            .Sum(oi => (int?)oi.Quantity) ?? 0,
                        updatedAt = DateTime.Now.ToString("dd/MM/yyyy HH:mm")
                    })
                    .ToListAsync();

                return Ok(inventory);
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Lỗi: {ex.Message}");
            }
        }
    }
}