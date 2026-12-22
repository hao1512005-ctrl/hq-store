using HQ.Backend.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;

namespace HQ.Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class NotificationsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public NotificationsController(AppDbContext context)
        {
            _context = context;
        }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out var userId) && userId > 0 ? userId : null;
        }

        [HttpGet]
        public async Task<IActionResult> GetMyNotifications()
        {
            var currentUserId = GetCurrentUserId();
            if (!currentUserId.HasValue)
            {
                return Unauthorized(new { message = "Phiên đăng nhập không hợp lệ." });
            }

            var notifications = await _context.Notifications
                .Where(n => n.UserId == currentUserId.Value)
                .OrderByDescending(n => n.CreatedAt)
                .ThenByDescending(n => n.Id)
                .Take(30)
                .Select(n => new
                {
                    id = n.Id,
                    orderId = n.OrderId,
                    title = n.Title,
                    message = n.Message,
                    isRead = n.IsRead,
                    createdAt = DateTime.SpecifyKind(n.CreatedAt, DateTimeKind.Utc)
                })
                .ToListAsync();

            var unreadCount = await _context.Notifications
                .CountAsync(n => n.UserId == currentUserId.Value && !n.IsRead);

            return Ok(new
            {
                unreadCount,
                notifications
            });
        }

        [HttpPut("{id}/read")]
        public async Task<IActionResult> MarkAsRead(int id)
        {
            var currentUserId = GetCurrentUserId();
            if (!currentUserId.HasValue)
            {
                return Unauthorized(new { message = "Phiên đăng nhập không hợp lệ." });
            }

            var notification = await _context.Notifications.FirstOrDefaultAsync(n => n.Id == id);
            if (notification == null)
            {
                return NotFound(new { message = "Không tìm thấy thông báo." });
            }

            // Chống lỗi bảo mật IDOR: chỉ chủ sở hữu mới được phép đánh dấu đã đọc
            if (notification.UserId != currentUserId.Value)
            {
                return Forbid();
            }

            if (!notification.IsRead)
            {
                notification.IsRead = true;
                await _context.SaveChangesAsync();
            }

            var unreadCount = await _context.Notifications
                .CountAsync(n => n.UserId == currentUserId.Value && !n.IsRead);

            return Ok(new
            {
                message = "Đã đánh dấu đã đọc.",
                id = notification.Id,
                isRead = notification.IsRead,
                unreadCount
            });
        }

        [HttpPut("read-all")]
        public async Task<IActionResult> MarkAllAsRead()
        {
            var currentUserId = GetCurrentUserId();
            if (!currentUserId.HasValue)
            {
                return Unauthorized(new { message = "Phiên đăng nhập không hợp lệ." });
            }

            var unreadNotifications = await _context.Notifications
                .Where(n => n.UserId == currentUserId.Value && !n.IsRead)
                .ToListAsync();

            if (unreadNotifications.Count > 0)
            {
                foreach (var notification in unreadNotifications)
                {
                    notification.IsRead = true;
                }
                await _context.SaveChangesAsync();
            }

            return Ok(new
            {
                message = "Đã đánh dấu tất cả thông báo là đã đọc.",
                updatedCount = unreadNotifications.Count,
                unreadCount = 0
            });
        }
    }
}
