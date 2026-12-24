using HQ.Backend.Data;
using Microsoft.EntityFrameworkCore;

namespace HQ.Backend.Services
{
    public static class PromotionEligibilityHelper
    {
        public const string WelcomePromoCode = "WELCOME2026";
        public const string FirstOrderPromoRejectedMessage =
            "Mã WELCOME2026 chỉ áp dụng cho đơn hàng đầu tiên của tài khoản.";

        public static bool IsWelcomePromoCode(string? code) =>
            !string.IsNullOrWhiteSpace(code) &&
            string.Equals(code.Trim(), WelcomePromoCode, StringComparison.OrdinalIgnoreCase);

        public static async Task<bool> HasPlacedActiveOrderAsync(AppDbContext context, int userId)
        {
            if (userId <= 0) return false;

            return await context.Orders
                .AsNoTracking()
                .AnyAsync(o =>
                    o.UserId == userId &&
                    o.Status != null &&
                    o.Status.ToLower() != "cancel");
        }

        public static async Task<bool> IsEligibleForPromotionAsync(AppDbContext context, string? code, int? userId)
        {
            if (!IsWelcomePromoCode(code))
            {
                return true;
            }

            if (!userId.HasValue || userId.Value <= 0)
            {
                return true;
            }

            return !await HasPlacedActiveOrderAsync(context, userId.Value);
        }
    }
}
