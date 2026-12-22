using System.Security.Claims;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.Models;
using HQ.Backend.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace HQ.Backend.Tests;

public class CleanupOrdersTests
{
    private static ServiceProvider BuildServiceProvider(string dbName)
    {
        var services = new ServiceCollection();
        services.AddDbContext<AppDbContext>(options =>
            options.UseInMemoryDatabase(dbName)
                .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning)));
        return services.BuildServiceProvider();
    }

    private static IConfiguration CreateTestConfig() =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Casso:SecureToken"] = "cleanup-test-casso-token"
            })
            .Build();

    private static void SetAdminPrincipal(ControllerBase controller)
    {
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, "999"),
                new Claim(ClaimTypes.Role, "Admin")
            },
            "cleanup-test");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
    }

    private sealed class CleanupSeedIds
    {
        public int ExpiredUnpaidId { get; init; }
        public int FreshUnpaidId { get; init; }
        public int ExpiredPendingPaidId { get; init; }
        public int ExpiredPendingReconId { get; init; }
        public int ShippingPaidId { get; init; }
        public int SuccessPaidId { get; init; }
        public int CancelWithTxId { get; init; }
        public int VariantExpiredId { get; init; }
        public int VariantProtectedId { get; init; }
        public int CartId { get; init; }
        public int PaidTxId { get; init; }
        public int ReconTxId { get; init; }
        public int CancelTxId { get; init; }
    }

    private static async Task<CleanupSeedIds> SeedCleanupMatrixAsync(AppDbContext db)
    {
        var now = DateTime.Now;
        var expiredDate = now.AddHours(-25);
        var freshDate = now.AddHours(-2);

        var product = new Product
        {
            Name = "Cleanup Tee",
            BrandText = "H&Q",
            Description = "Cleanup test product",
            ImageUrl = "https://example.com/cleanup.jpg"
        };
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var vExpired = new ProductVariant
        {
            ProductId = product.Id,
            Size = "M",
            Color = "Black",
            Price = 200000m,
            StockQuantity = 10,
            Sku = "CLN-EXP"
        };
        var vProtected = new ProductVariant
        {
            ProductId = product.Id,
            Size = "L",
            Color = "White",
            Price = 300000m,
            StockQuantity = 10,
            Sku = "CLN-PRO"
        };
        db.ProductVariants.AddRange(vExpired, vProtected);

        var cart = new Cart { UserId = 42 };
        db.Carts.Add(cart);
        await db.SaveChangesAsync();

        db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = vExpired.Id, Quantity = 1 });
        db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = vProtected.Id, Quantity = 2 });

        var expiredUnpaid = new Order
        {
            UserId = 42,
            FullName = "Expired Unpaid",
            Email = "exp@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCLNEXP1",
            TotalAmount = 400000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending",
            OrderDate = expiredDate
        };
        var freshUnpaid = new Order
        {
            UserId = 42,
            FullName = "Fresh Unpaid",
            Email = "fresh@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCLNFRESH1",
            TotalAmount = 300000m,
            PaymentMethod = "QR",
            PaymentStatus = "Unpaid",
            Status = "Pending",
            OrderDate = freshDate
        };
        var expiredPendingPaid = new Order
        {
            UserId = 42,
            FullName = "Pending Paid",
            Email = "paid@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCLNPAID1",
            TotalAmount = 300000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Paid",
            Status = "Pending",
            OrderDate = expiredDate,
            PaymentDate = DateTime.UtcNow.AddHours(-24)
        };
        var expiredPendingRecon = new Order
        {
            UserId = 42,
            FullName = "Pending Recon",
            Email = "recon@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCLNRECON1",
            TotalAmount = 300000m,
            PaymentMethod = "QR",
            PaymentStatus = "NeedsReconciliation",
            Status = "Pending",
            OrderDate = expiredDate
        };
        var shippingPaid = new Order
        {
            UserId = 42,
            FullName = "Shipping Paid",
            Email = "ship@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCLNSHIP1",
            TotalAmount = 300000m,
            PaymentMethod = "QR",
            PaymentStatus = "Paid",
            Status = "Shipping",
            OrderDate = expiredDate,
            PaymentDate = DateTime.UtcNow.AddHours(-24)
        };
        var successPaid = new Order
        {
            UserId = 42,
            FullName = "Success Paid",
            Email = "succ@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCLNSUCC1",
            TotalAmount = 300000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Paid",
            Status = "Success",
            OrderDate = expiredDate,
            PaymentDate = DateTime.UtcNow.AddHours(-24)
        };
        var cancelWithTx = new Order
        {
            UserId = 42,
            FullName = "Cancel With Tx",
            Email = "cantx@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCLNCANTX1",
            TotalAmount = 300000m,
            PaymentMethod = "QR",
            PaymentStatus = "Unpaid",
            Status = "Cancel",
            OrderDate = expiredDate
        };

        db.Orders.AddRange(
            expiredUnpaid,
            freshUnpaid,
            expiredPendingPaid,
            expiredPendingRecon,
            shippingPaid,
            successPaid,
            cancelWithTx);
        await db.SaveChangesAsync();

        db.OrderItems.AddRange(
            new OrderItem { OrderId = expiredUnpaid.Id, VariantId = vExpired.Id, Quantity = 2, PriceAtPurchase = 200000m },
            new OrderItem { OrderId = freshUnpaid.Id, VariantId = vProtected.Id, Quantity = 1, PriceAtPurchase = 300000m },
            new OrderItem { OrderId = expiredPendingPaid.Id, VariantId = vProtected.Id, Quantity = 3, PriceAtPurchase = 300000m },
            new OrderItem { OrderId = expiredPendingRecon.Id, VariantId = vProtected.Id, Quantity = 4, PriceAtPurchase = 300000m },
            new OrderItem { OrderId = shippingPaid.Id, VariantId = vProtected.Id, Quantity = 5, PriceAtPurchase = 300000m },
            new OrderItem { OrderId = successPaid.Id, VariantId = vProtected.Id, Quantity = 6, PriceAtPurchase = 300000m },
            new OrderItem { OrderId = cancelWithTx.Id, VariantId = vProtected.Id, Quantity = 1, PriceAtPurchase = 300000m }
        );

        var paidTx = new PaymentTransaction
        {
            OrderId = expiredPendingPaid.Id,
            Provider = "VNPay",
            ExternalTransactionId = "CLN_VNP_1",
            Amount = 300000m,
            Status = "Success",
            CreatedAt = DateTime.UtcNow
        };
        var reconTx = new PaymentTransaction
        {
            OrderId = expiredPendingRecon.Id,
            Provider = "Casso",
            ExternalTransactionId = "CLN_CASSO_RECON_1",
            Amount = 100000m,
            Status = "NeedsReconciliation",
            CreatedAt = DateTime.UtcNow
        };
        var cancelTx = new PaymentTransaction
        {
            OrderId = cancelWithTx.Id,
            Provider = "Casso",
            ExternalTransactionId = "CLN_CASSO_CAN_1",
            Amount = 100000m,
            Status = "NeedsReconciliation",
            CreatedAt = DateTime.UtcNow
        };
        db.PaymentTransactions.AddRange(paidTx, reconTx, cancelTx);
        await db.SaveChangesAsync();

        return new CleanupSeedIds
        {
            ExpiredUnpaidId = expiredUnpaid.Id,
            FreshUnpaidId = freshUnpaid.Id,
            ExpiredPendingPaidId = expiredPendingPaid.Id,
            ExpiredPendingReconId = expiredPendingRecon.Id,
            ShippingPaidId = shippingPaid.Id,
            SuccessPaidId = successPaid.Id,
            CancelWithTxId = cancelWithTx.Id,
            VariantExpiredId = vExpired.Id,
            VariantProtectedId = vProtected.Id,
            CartId = cart.Id,
            PaidTxId = paidTx.Id,
            ReconTxId = reconTx.Id,
            CancelTxId = cancelTx.Id
        };
    }

    [Fact]
    public async Task UnpaidOrdersCleanupService_OnlyCleansExpiredPendingUnpaid_PreservesPaidReconTransactionsStockAndCart()
    {
        var dbName = "CleanupService_" + Guid.NewGuid();
        using var sp = BuildServiceProvider(dbName);

        CleanupSeedIds ids;
        using (var seedScope = sp.CreateScope())
        {
            var db = seedScope.ServiceProvider.GetRequiredService<AppDbContext>();
            ids = await SeedCleanupMatrixAsync(db);
        }

        var service = new UnpaidOrdersCleanupService(sp, NullLogger<UnpaidOrdersCleanupService>.Instance);
        await service.CleanupUnpaidOrdersAsync();

        using var verifyScope = sp.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();

        // 1. Pending / Unpaid quá hạn: đã bị cleanup
        Assert.Null(await verifyDb.Orders.FindAsync(ids.ExpiredUnpaidId));

        // 2. Pending / Unpaid chưa quá hạn: không cleanup
        var fresh = await verifyDb.Orders.FindAsync(ids.FreshUnpaidId);
        Assert.NotNull(fresh);
        Assert.Equal("Pending", fresh!.Status);
        Assert.Equal("Unpaid", fresh.PaymentStatus);

        // 3. Pending / Paid quá hạn: không cleanup
        var paid = await verifyDb.Orders.FindAsync(ids.ExpiredPendingPaidId);
        Assert.NotNull(paid);
        Assert.Equal("Pending", paid!.Status);
        Assert.Equal("Paid", paid.PaymentStatus);

        // 4. Pending / NeedsReconciliation quá hạn: không cleanup
        var recon = await verifyDb.Orders.FindAsync(ids.ExpiredPendingReconId);
        Assert.NotNull(recon);
        Assert.Equal("Pending", recon!.Status);
        Assert.Equal("NeedsReconciliation", recon.PaymentStatus);

        // 5. Shipping / Paid: không cleanup
        var shipping = await verifyDb.Orders.FindAsync(ids.ShippingPaidId);
        Assert.NotNull(shipping);
        Assert.Equal("Shipping", shipping!.Status);
        Assert.Equal("Paid", shipping.PaymentStatus);

        // 6. Success / Paid: không cleanup
        var success = await verifyDb.Orders.FindAsync(ids.SuccessPaidId);
        Assert.NotNull(success);
        Assert.Equal("Success", success!.Status);
        Assert.Equal("Paid", success.PaymentStatus);

        // 7. PaymentTransaction không bị xóa nhầm (kể cả đơn Cancel có PaymentTransaction)
        Assert.NotNull(await verifyDb.Orders.FindAsync(ids.CancelWithTxId));
        Assert.NotNull(await verifyDb.PaymentTransactions.FindAsync(ids.PaidTxId));
        Assert.NotNull(await verifyDb.PaymentTransactions.FindAsync(ids.ReconTxId));
        Assert.NotNull(await verifyDb.PaymentTransactions.FindAsync(ids.CancelTxId));

        // 8. Chỉ hoàn kho đúng đơn hết hạn Pending/Unpaid (+2), tồn kho các đơn được bảo vệ và giỏ hàng không đổi
        var vExpired = await verifyDb.ProductVariants.FindAsync(ids.VariantExpiredId);
        var vProtected = await verifyDb.ProductVariants.FindAsync(ids.VariantProtectedId);
        Assert.Equal(12, vExpired!.StockQuantity);
        Assert.Equal(10, vProtected!.StockQuantity);

        Assert.Equal(2, await verifyDb.CartItems.CountAsync(ci => ci.CartId == ids.CartId));
    }

    [Fact]
    public async Task OrdersController_CleanupUnpaidOrders_OnlyCancelsExpiredPendingUnpaid_PreservesPaidReconStockAndCart()
    {
        var dbName = "CleanupController_" + Guid.NewGuid();
        using var sp = BuildServiceProvider(dbName);

        CleanupSeedIds ids;
        using (var seedScope = sp.CreateScope())
        {
            var seedDb = seedScope.ServiceProvider.GetRequiredService<AppDbContext>();
            ids = await SeedCleanupMatrixAsync(seedDb);
        }

        using (var actScope = sp.CreateScope())
        {
            var actDb = actScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var ctrl = new OrdersController(actDb, CreateTestConfig());
            SetAdminPrincipal(ctrl);

            Assert.IsType<OkObjectResult>(await ctrl.CleanupUnpaidOrders());
        }

        using var verifyScope = sp.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();

        // 1. Pending / Unpaid quá hạn -> Cancel và hoàn kho (+2)
        var expired = await verifyDb.Orders.FindAsync(ids.ExpiredUnpaidId);
        Assert.Equal("Cancel", expired!.Status);
        Assert.Equal("Unpaid", expired.PaymentStatus);

        // 2-6. Các đơn còn lại đều giữ nguyên trạng thái
        Assert.Equal("Pending", (await verifyDb.Orders.FindAsync(ids.FreshUnpaidId))!.Status);
        Assert.Equal("Pending", (await verifyDb.Orders.FindAsync(ids.ExpiredPendingPaidId))!.Status);
        Assert.Equal("Paid", (await verifyDb.Orders.FindAsync(ids.ExpiredPendingPaidId))!.PaymentStatus);
        Assert.Equal("Pending", (await verifyDb.Orders.FindAsync(ids.ExpiredPendingReconId))!.Status);
        Assert.Equal("NeedsReconciliation", (await verifyDb.Orders.FindAsync(ids.ExpiredPendingReconId))!.PaymentStatus);
        Assert.Equal("Shipping", (await verifyDb.Orders.FindAsync(ids.ShippingPaidId))!.Status);
        Assert.Equal("Success", (await verifyDb.Orders.FindAsync(ids.SuccessPaidId))!.Status);

        // 7-8. PaymentTransactions, tồn kho đơn được bảo vệ, và giỏ hàng không bị tác động ngoài ý muốn
        Assert.Equal(3, await verifyDb.PaymentTransactions.CountAsync());
        Assert.Equal(12, (await verifyDb.ProductVariants.FindAsync(ids.VariantExpiredId))!.StockQuantity);
        Assert.Equal(10, (await verifyDb.ProductVariants.FindAsync(ids.VariantProtectedId))!.StockQuantity);
        Assert.Equal(2, await verifyDb.CartItems.CountAsync(ci => ci.CartId == ids.CartId));
    }

    [Fact]
    public async Task OrdersController_DeleteCanceledOrders_NonRelationalInMemory_DeletesOnlyCancelUnpaidWithoutTransactions()
    {
        var dbName = "DeleteCanceledInMem_" + Guid.NewGuid();
        using var sp = BuildServiceProvider(dbName);

        int cancelUnpaidNoTxId, cancelUnpaidWithTxId, cancelPaidId, pendingUnpaidId, cancelTxId;
        using (var seedScope = sp.CreateScope())
        {
            var db = seedScope.ServiceProvider.GetRequiredService<AppDbContext>();

            var cancelUnpaidNoTx = new Order
            {
                UserId = 1,
                FullName = "Cancel Unpaid NoTx",
                Email = "c1@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQDEL1",
                TotalAmount = 150000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Cancel"
            };
            var cancelUnpaidWithTx = new Order
            {
                UserId = 1,
                FullName = "Cancel Unpaid WithTx",
                Email = "c2@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQDEL2",
                TotalAmount = 150000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Cancel"
            };
            var cancelPaid = new Order
            {
                UserId = 1,
                FullName = "Cancel Paid",
                Email = "c3@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQDEL3",
                TotalAmount = 150000m,
                PaymentMethod = "VNPay",
                PaymentStatus = "Paid",
                Status = "Cancel"
            };
            var pendingUnpaid = new Order
            {
                UserId = 1,
                FullName = "Pending Unpaid",
                Email = "c4@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQDEL4",
                TotalAmount = 150000m,
                PaymentMethod = "COD",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            db.Orders.AddRange(cancelUnpaidNoTx, cancelUnpaidWithTx, cancelPaid, pendingUnpaid);
            await db.SaveChangesAsync();

            db.OrderItems.AddRange(
                new OrderItem { OrderId = cancelUnpaidNoTx.Id, VariantId = 1, Quantity = 1, PriceAtPurchase = 150000m },
                new OrderItem { OrderId = cancelUnpaidWithTx.Id, VariantId = 1, Quantity = 1, PriceAtPurchase = 150000m }
            );
            var tx = new PaymentTransaction
            {
                OrderId = cancelUnpaidWithTx.Id,
                Provider = "Casso",
                ExternalTransactionId = "DEL_TX_KEEP",
                Amount = 100000m,
                Status = "NeedsReconciliation",
                CreatedAt = DateTime.UtcNow
            };
            db.PaymentTransactions.Add(tx);
            await db.SaveChangesAsync();

            cancelUnpaidNoTxId = cancelUnpaidNoTx.Id;
            cancelUnpaidWithTxId = cancelUnpaidWithTx.Id;
            cancelPaidId = cancelPaid.Id;
            pendingUnpaidId = pendingUnpaid.Id;
            cancelTxId = tx.Id;
        }

        // Database không hỗ trợ ExecuteSqlRawAsync (InMemory) -> xử lý an toàn qua nhánh non-relational, không văng lỗi runtime
        using (var actScope = sp.CreateScope())
        {
            var actDb = actScope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.False(actDb.Database.IsRelational());

            var ctrl = new OrdersController(actDb, CreateTestConfig());
            SetAdminPrincipal(ctrl);

            Assert.IsType<OkObjectResult>(await ctrl.DeleteCanceledOrders());
        }

        using var verifyScope = sp.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Null(await verifyDb.Orders.FindAsync(cancelUnpaidNoTxId));
        Assert.False(await verifyDb.OrderItems.AnyAsync(oi => oi.OrderId == cancelUnpaidNoTxId));

        Assert.NotNull(await verifyDb.Orders.FindAsync(cancelUnpaidWithTxId));
        Assert.True(await verifyDb.OrderItems.AnyAsync(oi => oi.OrderId == cancelUnpaidWithTxId));
        Assert.NotNull(await verifyDb.PaymentTransactions.FindAsync(cancelTxId));

        Assert.NotNull(await verifyDb.Orders.FindAsync(cancelPaidId));
        Assert.NotNull(await verifyDb.Orders.FindAsync(pendingUnpaidId));
    }

    [Fact]
    public async Task OrdersController_DeleteCanceledOrders_WhenSaveFails_RollsBackAndPreservesOrders()
    {
        var dbName = "DeleteCanceledRollback_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        int orderId;
        using (var seedDb = new AppDbContext(options))
        {
            var order = new Order
            {
                UserId = 1,
                FullName = "Cancel Rollback",
                Email = "delrb@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQDELRB1",
                TotalAmount = 100000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Cancel"
            };
            seedDb.Orders.Add(order);
            await seedDb.SaveChangesAsync();

            seedDb.OrderItems.Add(new OrderItem { OrderId = order.Id, VariantId = 1, Quantity = 1, PriceAtPurchase = 100000m });
            await seedDb.SaveChangesAsync();
            orderId = order.Id;
        }

        using (var failingDb = new FailingSaveChangesDbContext(options))
        {
            var ctrl = new OrdersController(failingDb, CreateTestConfig());
            SetAdminPrincipal(ctrl);

            var res = Assert.IsType<ObjectResult>(await ctrl.DeleteCanceledOrders());
            Assert.Equal(StatusCodes.Status500InternalServerError, res.StatusCode);
        }

        using var verifyDb = new AppDbContext(options);
        Assert.NotNull(await verifyDb.Orders.FindAsync(orderId));
        Assert.True(await verifyDb.OrderItems.AnyAsync(oi => oi.OrderId == orderId));
    }

    [Fact]
    public async Task OrdersController_CleanupUnpaidOrders_WhenSaveFails_RollsBackStockAndStatus()
    {
        var dbName = "CleanupRollback_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        int orderId, variantId;
        using (var seedDb = new AppDbContext(options))
        {
            var product = new Product { Name = "RB Tee", BrandText = "H&Q", Description = "RB", ImageUrl = "https://ex.com/rb.jpg" };
            seedDb.Products.Add(product);
            await seedDb.SaveChangesAsync();

            var variant = new ProductVariant { ProductId = product.Id, Size = "M", Color = "Red", Price = 100000m, StockQuantity = 5, Sku = "RB-1" };
            seedDb.ProductVariants.Add(variant);

            var order = new Order
            {
                UserId = 1,
                FullName = "Cleanup RB",
                Email = "clnrb@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQCLNRB1",
                TotalAmount = 200000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending",
                OrderDate = DateTime.Now.AddHours(-30)
            };
            seedDb.Orders.Add(order);
            await seedDb.SaveChangesAsync();

            seedDb.OrderItems.Add(new OrderItem { OrderId = order.Id, VariantId = variant.Id, Quantity = 2, PriceAtPurchase = 100000m });
            await seedDb.SaveChangesAsync();

            orderId = order.Id;
            variantId = variant.Id;
        }

        using (var failingDb = new FailingSaveChangesDbContext(options))
        {
            var ctrl = new OrdersController(failingDb, CreateTestConfig());
            SetAdminPrincipal(ctrl);

            var res = Assert.IsType<ObjectResult>(await ctrl.CleanupUnpaidOrders());
            Assert.Equal(StatusCodes.Status500InternalServerError, res.StatusCode);
        }

        using var verifyDb = new AppDbContext(options);
        Assert.Equal("Pending", (await verifyDb.Orders.FindAsync(orderId))!.Status);
        Assert.Equal(5, (await verifyDb.ProductVariants.FindAsync(variantId))!.StockQuantity);
    }

    [Fact]
    public async Task UnpaidOrdersCleanupService_WhenSaveFails_RollsBackWithoutMutatingOrdersOrStock()
    {
        var dbName = "ServiceCleanupRollback_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        int orderId, variantId;
        using (var seedDb = new AppDbContext(options))
        {
            var product = new Product { Name = "Svc RB Tee", BrandText = "H&Q", Description = "RB", ImageUrl = "https://ex.com/srb.jpg" };
            seedDb.Products.Add(product);
            await seedDb.SaveChangesAsync();

            var variant = new ProductVariant { ProductId = product.Id, Size = "M", Color = "Blue", Price = 100000m, StockQuantity = 7, Sku = "SRB-1" };
            seedDb.ProductVariants.Add(variant);

            var order = new Order
            {
                UserId = 1,
                FullName = "Svc RB",
                Email = "svcrb@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQSVCRB1",
                TotalAmount = 300000m,
                PaymentMethod = "VNPay",
                PaymentStatus = "Unpaid",
                Status = "Pending",
                OrderDate = DateTime.Now.AddHours(-30)
            };
            seedDb.Orders.Add(order);
            await seedDb.SaveChangesAsync();

            seedDb.OrderItems.Add(new OrderItem { OrderId = order.Id, VariantId = variant.Id, Quantity = 3, PriceAtPurchase = 100000m });
            await seedDb.SaveChangesAsync();

            orderId = order.Id;
            variantId = variant.Id;
        }

        var services = new ServiceCollection();
        services.AddScoped<AppDbContext>(_ => new FailingSaveChangesDbContext(options));
        using var sp = services.BuildServiceProvider();

        var service = new UnpaidOrdersCleanupService(sp, NullLogger<UnpaidOrdersCleanupService>.Instance);
        await service.CleanupUnpaidOrdersAsync();

        using var verifyDb = new AppDbContext(options);
        Assert.Equal("Pending", (await verifyDb.Orders.FindAsync(orderId))!.Status);
        Assert.Equal(7, (await verifyDb.ProductVariants.FindAsync(variantId))!.StockQuantity);
    }

    private sealed class FailingSaveChangesDbContext : AppDbContext
    {
        public FailingSaveChangesDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            throw new InvalidOperationException("Simulated DB failure during cleanup");
        }
    }
}
