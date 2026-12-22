using HQ.Backend.Data;
using HQ.Backend.Models;

namespace HQ.Backend.Services
{
    public static class OrderNotificationHelper
    {
        private const int MaxTitleLength = 150;
        private const int MaxMessageLength = 255;

        public static void AddNotification(
            AppDbContext context,
            Order order,
            string title,
            string message)
        {
            if (order == null || !order.UserId.HasValue || order.UserId.Value <= 0)
            {
                return;
            }

            context.Notifications.Add(new Notification
            {
                UserId = order.UserId.Value,
                OrderId = order.Id > 0 ? order.Id : null,
                Title = Truncate(title, MaxTitleLength),
                Message = Truncate(message, MaxMessageLength),
                IsRead = false,
                CreatedAt = DateTime.UtcNow
            });
        }

        public static void AddOrderCreatedNotification(AppDbContext context, Order order)
        {
            AddNotification(
                context,
                order,
                "Đơn hàng mới",
                $"Đơn hàng #{order.OrderCode} đã được tạo, đang chờ xử lý/thanh toán."
            );
        }

        public static void AddPaymentSucceededNotification(AppDbContext context, Order order)
        {
            AddNotification(
                context,
                order,
                "Thanh toán thành công",
                $"Đơn hàng #{order.OrderCode} đã thanh toán thành công."
            );
        }

        public static void AddStatusUpdatedNotification(
            AppDbContext context,
            Order order,
            string targetStatus,
            bool canceledByCustomer = false,
            string? customMessage = null)
        {
            var (title, defaultMessage) = targetStatus switch
            {
                "Shipping" => (
                    "Đơn hàng đang giao",
                    $"Đơn hàng #{order.OrderCode} đã được xác nhận và đang trên đường giao."
                ),
                "Success" => (
                    "Đơn hàng hoàn thành",
                    $"Đơn hàng #{order.OrderCode} đã được giao thành công. Cảm ơn bạn đã mua sắm tại H&Q Store!"
                ),
                "Cancel" => (
                    "Đơn hàng đã hủy",
                    canceledByCustomer
                        ? $"Đơn hàng #{order.OrderCode} đã được hủy theo yêu cầu của bạn."
                        : $"Đơn hàng #{order.OrderCode} đã bị hủy."
                ),
                _ => (
                    "Cập nhật đơn hàng",
                    $"Đơn hàng #{order.OrderCode} đã chuyển sang trạng thái {targetStatus}."
                )
            };

            AddNotification(context, order, title, customMessage ?? defaultMessage);
        }

        private static string Truncate(string value, int maxLength)
        {
            if (string.IsNullOrWhiteSpace(value)) return string.Empty;
            var trimmed = value.Trim();
            return trimmed.Length <= maxLength ? trimmed : trimmed.Substring(0, maxLength);
        }
    }
}
