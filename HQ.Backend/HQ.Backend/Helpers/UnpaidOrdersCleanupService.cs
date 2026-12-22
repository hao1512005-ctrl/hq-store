using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using HQ.Backend.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace HQ.Backend.Services
{
    public class UnpaidOrdersCleanupService : BackgroundService
    {
        private readonly IServiceProvider _serviceProvider;
        private readonly ILogger<UnpaidOrdersCleanupService> _logger;

        public UnpaidOrdersCleanupService(IServiceProvider serviceProvider, ILogger<UnpaidOrdersCleanupService> logger)
        {
            _serviceProvider = serviceProvider;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                var now = DateTime.Now;
                // Cài đặt giờ chạy là 5h00 sáng
                var nextRun = new DateTime(now.Year, now.Month, now.Day, 5, 0, 0); 
                
                // Nếu hiện tại đã qua 5h sáng, thì lịch chạy tiếp theo sẽ là 5h sáng ngày hôm sau
                if (now > nextRun)
                {
                    nextRun = nextRun.AddDays(1);
                }

                var delay = nextRun - now;
                _logger.LogInformation($"Task dọn dẹp đơn hàng sẽ chạy sau: {delay.TotalHours} giờ nữa (Vào lúc {nextRun:dd/MM/yyyy HH:mm:ss}).");

                // Cho Task chờ đến giờ đã định
                await Task.Delay(delay, stoppingToken);

                if (!stoppingToken.IsCancellationRequested)
                {
                    await CleanupUnpaidOrdersAsync();
                }
            }
        }

        public async Task CleanupUnpaidOrdersAsync(CancellationToken cancellationToken = default)
        {
            using var scope = _serviceProvider.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);

            try
            {
                _logger.LogInformation("Bắt đầu tự động xử lý các đơn hàng quá hạn và đơn hàng đã hủy...");

                // 1. Chỉ hoàn kho và hủy đơn hàng đồng thời thỏa: Pending + Unpaid + quá hạn 24h
                var cutoff = DateTime.Now.AddHours(-24);
                var expiredOrders = await context.Orders
                    .Where(o => o.Status == "Pending" && o.PaymentStatus == "Unpaid" && o.OrderDate <= cutoff)
                    .ToListAsync(cancellationToken);

                if (expiredOrders.Any())
                {
                    var expiredIds = expiredOrders.Select(o => o.Id).ToList();
                    var expiredItems = await context.OrderItems
                        .Where(oi => expiredIds.Contains(oi.OrderId))
                        .ToListAsync(cancellationToken);

                    foreach (var item in expiredItems)
                    {
                        var variant = await context.ProductVariants.FindAsync(new object[] { item.VariantId }, cancellationToken);
                        if (variant != null)
                        {
                            variant.StockQuantity += item.Quantity;
                        }
                    }

                    foreach (var order in expiredOrders)
                    {
                        order.Status = "Cancel";
                    }

                    await context.SaveChangesAsync(cancellationToken);
                    _logger.LogInformation($"Đã hủy thành công {expiredOrders.Count} đơn hàng chưa thanh toán quá 24h và hoàn trả kho.");
                }

                // 2. Chỉ xóa đơn đã Cancel khi chưa thanh toán và không gắn với giao dịch PaymentTransaction nào
                int deletedRows;
                if (context.Database.IsRelational())
                {
                    // Xóa order_items thuộc tập đơn hợp lệ trước để tương thích cả FK ON DELETE RESTRICT lẫn CASCADE trên MySQL/MariaDB 10.4
                    await context.Database.ExecuteSqlRawAsync(
                        @"DELETE oi FROM order_items oi
                          INNER JOIN orders o ON oi.order_id = o.id
                          WHERE o.status = 'Cancel'
                            AND o.payment_status = 'Unpaid'
                            AND NOT EXISTS (
                                SELECT 1 FROM payment_transactions pt WHERE pt.order_id = o.id
                            )",
                        cancellationToken
                    );

                    deletedRows = await context.Database.ExecuteSqlRawAsync(
                        @"DELETE FROM orders
                          WHERE status = 'Cancel'
                            AND payment_status = 'Unpaid'
                            AND NOT EXISTS (
                                SELECT 1 FROM payment_transactions pt WHERE pt.order_id = orders.id
                            )",
                        cancellationToken
                    );
                }
                else
                {
                    var txOrderIds = await context.PaymentTransactions
                        .Select(pt => pt.OrderId)
                        .Distinct()
                        .ToListAsync(cancellationToken);

                    var deletableOrders = await context.Orders
                        .Where(o => o.Status == "Cancel"
                            && o.PaymentStatus == "Unpaid"
                            && !txOrderIds.Contains(o.Id))
                        .ToListAsync(cancellationToken);

                    deletedRows = deletableOrders.Count;
                    if (deletedRows > 0)
                    {
                        var deletableIds = deletableOrders.Select(o => o.Id).ToList();
                        var deletableItems = await context.OrderItems
                            .Where(oi => deletableIds.Contains(oi.OrderId))
                            .ToListAsync(cancellationToken);
                        context.OrderItems.RemoveRange(deletableItems);
                        context.Orders.RemoveRange(deletableOrders);
                        await context.SaveChangesAsync(cancellationToken);
                    }
                }

                await transaction.CommitAsync(cancellationToken);

                if (deletedRows > 0)
                {
                    _logger.LogInformation($"Đã dọn dẹp thành công {deletedRows} đơn hàng đã hủy khỏi hệ thống.");
                }
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync(cancellationToken);
                _logger.LogError(ex, "Đã xảy ra lỗi khi tự động xử lý đơn hàng.");
            }
        }
    }
}