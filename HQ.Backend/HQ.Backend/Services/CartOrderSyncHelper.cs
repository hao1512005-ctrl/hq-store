using HQ.Backend.Data;
using HQ.Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace HQ.Backend.Services
{
    public static class CartOrderSyncHelper
    {
        /// <summary>
        /// Deducts purchased quantities from the user's cart once per order:
        /// removes items whose cart quantity is &lt;= ordered quantity, or subtracts when cart has more.
        /// </summary>
        public static async Task<bool> DeductOrderedCartItemsOnceAsync(
            AppDbContext context,
            Order order,
            IReadOnlyCollection<OrderItem>? preloadedItems = null)
        {
            if (order == null || !order.UserId.HasValue || order.CartDeducted)
            {
                return false;
            }

            await DeductFromCartAsync(context, order.UserId.Value, order.Id, preloadedItems);
            order.CartDeducted = true;
            return true;
        }

        private static async Task DeductFromCartAsync(
            AppDbContext context,
            int userId,
            int orderId,
            IReadOnlyCollection<OrderItem>? preloadedItems)
        {
            var cart = await context.Carts.FirstOrDefaultAsync(c => c.UserId == userId);
            if (cart == null) return;

            var itemsSource = preloadedItems
                ?? await context.OrderItems
                    .AsNoTracking()
                    .Where(oi => oi.OrderId == orderId && oi.Quantity > 0)
                    .ToListAsync();

            var orderedQuantities = itemsSource
                .Where(oi => oi.Quantity > 0)
                .GroupBy(oi => oi.VariantId)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.Quantity));

            if (orderedQuantities.Count == 0) return;

            var variantIds = orderedQuantities.Keys.ToList();
            var matchingCartItems = await context.CartItems
                .Where(ci => ci.CartId == cart.Id && variantIds.Contains(ci.VariantId))
                .ToListAsync();

            foreach (var cartItem in matchingCartItems)
            {
                if (!orderedQuantities.TryGetValue(cartItem.VariantId, out var purchasedQty) || purchasedQty <= 0)
                {
                    continue;
                }

                if (cartItem.Quantity <= purchasedQty)
                {
                    context.CartItems.Remove(cartItem);
                }
                else
                {
                    cartItem.Quantity -= purchasedQty;
                    context.CartItems.Update(cartItem);
                }
            }
        }
    }
}
