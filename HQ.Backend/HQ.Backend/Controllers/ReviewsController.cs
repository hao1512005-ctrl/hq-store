using HQ.Backend.Data;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace HQ.Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ReviewsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ReviewsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var reviews = await _context.Reviews
                .Join(_context.Users,
                    r => r.UserId,
                    u => u.Id,
                    (r, u) => new {
                        r.Id,
                        r.UserId,
                        r.ProductId,
                        r.Rating,
                        r.Comment,
                        r.CreatedAt,
                        userName = u.FullName
                    })
                .OrderByDescending(r => r.CreatedAt)
                .ToListAsync();

            return Ok(reviews);
        }

        [HttpGet("product/{productId}")]
        public async Task<IActionResult> GetByProduct(int productId)
        {
            var reviews = await _context.Reviews
                .Where(r => r.ProductId == productId)
                .Join(_context.Users,
                    r => r.UserId,
                    u => u.Id,
                    (r, u) => new {
                        r.Id,
                        r.UserId,
                        r.ProductId,
                        r.Rating,
                        r.Comment,
                        r.CreatedAt,
                        userName = u.FullName
                    })
                .OrderByDescending(r => r.CreatedAt)
                .ToListAsync();

            return Ok(reviews);
        }

        [HttpGet("rating/{rating}")]
        public async Task<IActionResult> GetByRating(int rating)
        {
            if (rating < 1 || rating > 5)
            {
                return BadRequest("Rating must be between 1 and 5");
            }

            var reviews = await _context.Reviews
                .Where(r => r.Rating == rating)
                .Join(_context.Users,
                    r => r.UserId,
                    u => u.Id,
                    (r, u) => new {
                        r.Id,
                        r.UserId,
                        r.ProductId,
                        r.Rating,
                        r.Comment,
                        r.CreatedAt,
                        userName = u.FullName
                    })
                .OrderByDescending(r => r.CreatedAt)
                .ToListAsync();

            return Ok(reviews);
        }

        [Authorize]
        [HttpPost]
        public async Task<IActionResult> CreateReview([FromBody] CreateReviewRequest request)
        {
            if (request.Rating < 1 || request.Rating > 5)
            {
                return BadRequest(new { message = "Số sao đánh giá phải từ 1 đến 5." });
            }

            var currentUserIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(currentUserIdClaim, out var currentUserId))
            {
                return Unauthorized(new { message = "Vui lòng đăng nhập để đánh giá." });
            }

            if (!User.IsInRole("Admin") && request.UserId > 0 && request.UserId != currentUserId)
            {
                return Forbid();
            }

            int effectiveUserId = currentUserId;

            bool productExists = await _context.Products.AnyAsync(p => p.Id == request.ProductId);
            if (!productExists)
            {
                return NotFound(new { message = "Sản phẩm không tồn tại." });
            }

            bool hasPurchased = await (
                from o in _context.Orders
                join oi in _context.OrderItems on o.Id equals oi.OrderId
                join v in _context.ProductVariants on oi.VariantId equals v.Id
                where o.UserId == effectiveUserId
                      && o.Status == "Success"
                      && v.ProductId == request.ProductId
                select o.Id
            ).AnyAsync();

            if (!hasPurchased)
            {
                return BadRequest(new { message = "Bạn chỉ có thể đánh giá sản phẩm sau khi đã mua và hoàn tất thanh toán đơn hàng!" });
            }

            bool alreadyReviewed = await _context.Reviews
                .AnyAsync(r => r.UserId == effectiveUserId && r.ProductId == request.ProductId);

            if (alreadyReviewed)
            {
                return BadRequest(new { message = "Bạn đã đánh giá sản phẩm này rồi!" });
            }

            var review = new Review
            {
                UserId = effectiveUserId,
                ProductId = request.ProductId,
                Rating = request.Rating,
                Comment = request.Comment?.Trim(),
                CreatedAt = DateTime.Now
            };

            _context.Reviews.Add(review);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetByProduct), new { productId = review.ProductId }, review);
        }
    }

    public class CreateReviewRequest
    {
        public int UserId { get; set; }
        public int ProductId { get; set; }
        public int Rating { get; set; }
        public string? Comment { get; set; }
    }
}
