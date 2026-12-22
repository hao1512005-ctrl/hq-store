using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using HQ.Backend.Data;
using HQ.Backend.Helpers;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Xunit;

namespace HQ.Backend.Tests;

public class MySqlTestWebApplicationFactory : WebApplicationFactory<Program>
{
    public string ConnectionString { get; }

    public MySqlTestWebApplicationFactory()
    {
        ConnectionString = Environment.GetEnvironmentVariable("HQ_TEST_MYSQL_CONNECTION") ?? string.Empty;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("MySqlTesting");
        builder.UseSetting("ConnectionStrings:DefaultConnection", ConnectionString);
        builder.UseSetting("Jwt:Secret", "mysql-integration-test-only-secret-key-32-bytes!");
        builder.UseSetting("Jwt:Issuer", "HQ.Backend.MySqlTests");
        builder.UseSetting("Jwt:Audience", "HQ.Frontend.MySqlTests");
        builder.UseSetting("Jwt:ExpireMinutes", "60");
        builder.UseSetting("Casso:SecureToken", "mysql-test-casso-token-123456");
        builder.UseSetting("VNPay:TmnCode", "MYSQLVNP");
        builder.UseSetting("VNPay:SecretKey", "MYSQL_VNPAY_TEST_SECRET_KEY_123456");
        builder.UseSetting("VNPay:ReturnUrl", "http://localhost:5173/payment-callback");

        builder.ConfigureServices(services =>
        {
            var hostedServices = services
                .Where(d => d.ServiceType == typeof(IHostedService))
                .ToList();
            foreach (var descriptor in hostedServices)
            {
                services.Remove(descriptor);
            }
        });
    }
}

public class MySqlWishlistAndOrdersIntegrationTests : IClassFixture<MySqlTestWebApplicationFactory>
{
    private readonly MySqlTestWebApplicationFactory _factory;

    public MySqlWishlistAndOrdersIntegrationTests(MySqlTestWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private bool HasMySqlTestEnv() => !string.IsNullOrWhiteSpace(_factory.ConnectionString);

    private async Task<(int customerId, int otherCustomerId, int adminId, int variantId)> SeedMySqlDataAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var customer = new User
        {
            Email = $"mysql_cust_{suffix}@example.com",
            Password = BCrypt.Net.BCrypt.HashPassword("TestPass123!"),
            FullName = "MySQL Customer",
            Role = "Customer",
            Status = true
        };
        var otherCustomer = new User
        {
            Email = $"mysql_other_{suffix}@example.com",
            Password = BCrypt.Net.BCrypt.HashPassword("TestPass123!"),
            FullName = "MySQL Other",
            Role = "Customer",
            Status = true
        };
        var admin = new User
        {
            Email = $"mysql_admin_{suffix}@example.com",
            Password = BCrypt.Net.BCrypt.HashPassword("AdminPass123!"),
            FullName = "MySQL Admin",
            Role = "Admin",
            Status = true
        };

        db.Users.AddRange(customer, otherCustomer, admin);

        var product = new Product
        {
            Name = $"MySQL Test Tee {suffix}",
            BrandText = "H&Q",
            Description = "MySQL integration test product",
            ImageUrl = "https://example.com/tee.jpg"
        };
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var variant = new ProductVariant
        {
            ProductId = product.Id,
            Size = "M",
            Color = "White",
            Price = 250000m,
            StockQuantity = 5,
            Sku = $"MYSQL-TEE-{suffix}"
        };
        db.ProductVariants.Add(variant);
        await db.SaveChangesAsync();

        return (customer.Id, otherCustomer.Id, admin.Id, variant.Id);
    }

    private async Task<string> LoginAsync(HttpClient client, string email, string password)
    {
        var res = await client.PostAsJsonAsync("/api/auth/login", new { Email = email, Password = password });
        res.EnsureSuccessStatusCode();
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("token").GetString()!;
    }

    [Fact]
    public async Task Wishlist_FullMySqlLifecycle_AndBoundaryChecks()
    {
        if (!HasMySqlTestEnv()) return;

        var (customerId, otherCustomerId, _, variantId) = await SeedMySqlDataAsync();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var customer = await db.Users.FindAsync(customerId);

        var client = _factory.CreateClient();

        // 1. Unauthenticated -> 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync($"/api/wishlist/{customerId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/wishlist", new { UserId = customerId, VariantId = variantId })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.DeleteAsync($"/api/wishlist/{customerId}/{variantId}")).StatusCode);

        var token = await LoginAsync(client, customer!.Email, "TestPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        // 2. Other user's wishlist -> 403 Forbidden
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/wishlist/{otherCustomerId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/wishlist", new { UserId = otherCustomerId, VariantId = variantId })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync($"/api/wishlist/{otherCustomerId}/{variantId}")).StatusCode);

        // 3. Non-existent variant -> 404 NotFound
        var missingRes = await client.PostAsJsonAsync("/api/wishlist", new { UserId = customerId, VariantId = 99999999 });
        Assert.Equal(HttpStatusCode.NotFound, missingRes.StatusCode);

        // 4. Add valid variant -> 200 OK
        var addRes = await client.PostAsJsonAsync("/api/wishlist", new { UserId = customerId, VariantId = variantId });
        Assert.Equal(HttpStatusCode.OK, addRes.StatusCode);

        // 5. Duplicate variant -> 400 BadRequest
        var dupRes = await client.PostAsJsonAsync("/api/wishlist", new { UserId = customerId, VariantId = variantId });
        Assert.Equal(HttpStatusCode.BadRequest, dupRes.StatusCode);

        // 6. Get own wishlist -> 200 OK containing variantId
        var getRes = await client.GetAsync($"/api/wishlist/{customerId}");
        Assert.Equal(HttpStatusCode.OK, getRes.StatusCode);
        var list = await getRes.Content.ReadFromJsonAsync<List<int>>();
        Assert.NotNull(list);
        Assert.Contains(variantId, list!);

        // 7. Delete own wishlist item -> 200 OK, second delete -> 404 NotFound
        var delRes = await client.DeleteAsync($"/api/wishlist/{customerId}/{variantId}");
        Assert.Equal(HttpStatusCode.OK, delRes.StatusCode);

        var delAgainRes = await client.DeleteAsync($"/api/wishlist/{customerId}/{variantId}");
        Assert.Equal(HttpStatusCode.NotFound, delAgainRes.StatusCode);
    }

    [Fact]
    public async Task Orders_MySqlLifecycle_PaymentMethod_StateMachine_AndStock()
    {
        if (!HasMySqlTestEnv()) return;

        var (customerId, _, adminId, variantId) = await SeedMySqlDataAsync();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var customer = await db.Users.FindAsync(customerId);
        var admin = await db.Users.FindAsync(adminId);

        var client = _factory.CreateClient();
        var customerToken = await LoginAsync(client, customer!.Email, "TestPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", customerToken);

        // 1. Create order with QR payment method (frontend sends fake totalAmount=1, backend must recalculate 250000*2=500000)
        var createRes = await client.PostAsJsonAsync("/api/orders/create", new
        {
            UserId = customerId,
            FullName = "MySQL Customer",
            Email = customer.Email,
            Phone = "0900000000",
            Address = "123 Test St",
            TotalAmount = 1m,
            PaymentMethod = "QR",
            Items = new[] { new { VariantId = variantId, Quantity = 2, PriceAtPurchase = 1m } }
        });
        Assert.Equal(HttpStatusCode.OK, createRes.StatusCode);
        var createdJson = await createRes.Content.ReadFromJsonAsync<JsonElement>();
        int orderId = createdJson.GetProperty("id").GetInt32();
        Assert.Equal(500000m, createdJson.GetProperty("totalAmount").GetDecimal());
        Assert.Equal("QR", createdJson.GetProperty("paymentMethod").GetString());

        // Verify stock deducted from 5 -> 3
        using (var checkScope = _factory.Services.CreateScope())
        {
            var checkDb = checkScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var v = await checkDb.ProductVariants.FindAsync(variantId);
            Assert.Equal(3, v!.StockQuantity);
        }

        // 2. Admin transitions Pending -> Shipping -> Success; invalid Success -> Cancel rejected
        var adminToken = await LoginAsync(client, admin!.Email, "AdminPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var shipRes = await client.PutAsJsonAsync($"/api/orders/{orderId}/status", new { Status = "Shipping" });
        Assert.Equal(HttpStatusCode.OK, shipRes.StatusCode);

        var successRes = await client.PutAsJsonAsync($"/api/orders/{orderId}/status", new { Status = "Success" });
        Assert.Equal(HttpStatusCode.OK, successRes.StatusCode);

        var invalidRes = await client.PutAsJsonAsync($"/api/orders/{orderId}/status", new { Status = "Cancel" });
        Assert.Equal(HttpStatusCode.BadRequest, invalidRes.StatusCode);

        // 3. Create second order and customer cancels while Pending -> stock restored
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", customerToken);
        var create2Res = await client.PostAsJsonAsync("/api/orders/create", new
        {
            UserId = customerId,
            FullName = "MySQL Customer",
            Email = customer.Email,
            Phone = "0900000000",
            Address = "123 Test St",
            TotalAmount = 250000m,
            PaymentMethod = "COD",
            Items = new[] { new { VariantId = variantId, Quantity = 1, PriceAtPurchase = 250000m } }
        });
        Assert.Equal(HttpStatusCode.OK, create2Res.StatusCode);
        int order2Id = (await create2Res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();

        var cancelRes = await client.PutAsync($"/api/orders/{order2Id}/cancel", null);
        Assert.Equal(HttpStatusCode.OK, cancelRes.StatusCode);

        using (var checkScope2 = _factory.Services.CreateScope())
        {
            var checkDb2 = checkScope2.ServiceProvider.GetRequiredService<AppDbContext>();
            var v2 = await checkDb2.ProductVariants.FindAsync(variantId);
            Assert.Equal(3, v2!.StockQuantity); // 3 -> 2 -> 3 restored
        }
    }

    [Fact]
    public async Task CassoWebhook_MySqlConcurrentCallbacks_InsertExactlyOneTransaction()
    {
        if (!HasMySqlTestEnv()) return;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var orderCode = $"HQMCONC{suffix}";
        var txId = $"mysql_tid_{suffix}";
        int orderId;

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var order = new Order
            {
                UserId = 1,
                FullName = "MySQL Concurrent",
                Email = $"conc_{suffix}@example.com",
                Phone = "0900000000",
                Address = "Test",
                OrderCode = orderCode,
                TotalAmount = 450000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            db.Orders.Add(order);
            await db.SaveChangesAsync();
            orderId = order.Id;
        }

        var client1 = _factory.CreateClient();
        var client2 = _factory.CreateClient();
        client1.DefaultRequestHeaders.Add("secure-token", "mysql-test-casso-token-123456");
        client2.DefaultRequestHeaders.Add("secure-token", "mysql-test-casso-token-123456");

        var payload = new
        {
            error = 0,
            data = new[] { new { id = txId, tid = txId, description = $"CK {orderCode}", amount = 450000m } }
        };

        var responses = await Task.WhenAll(
            client1.PostAsJsonAsync("/api/orders/webhook/casso", payload),
            client2.PostAsJsonAsync("/api/orders/webhook/casso", payload));

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));

        using var verifyScope = _factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var finalOrder = await verifyDb.Orders.FindAsync(orderId);
        Assert.Equal("Pending", finalOrder!.Status);
        Assert.Equal("Paid", finalOrder.PaymentStatus);
        Assert.NotNull(finalOrder.PaymentDate);
        Assert.Equal(1, await verifyDb.PaymentTransactions.CountAsync(t => t.Provider == "Casso" && t.ExternalTransactionId == txId));
    }

    [Fact]
    public async Task MigrationVerification_ExistingOrdersDefaultToUnpaid_AndTablesAreConsistent()
    {
        if (!HasMySqlTestEnv()) return;

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var ordersCount = await db.Orders.CountAsync();
        Assert.True(ordersCount >= 0);

        var invalidPaymentStatuses = await db.Orders
            .Where(o => o.PaymentStatus != "Unpaid" && o.PaymentStatus != "Paid" && o.PaymentStatus != "NeedsReconciliation")
            .CountAsync();
        Assert.Equal(0, invalidPaymentStatuses);
    }

    [Fact]
    public async Task VnPayIpn_MySqlLifecycle_UpdatesPaymentStatusWithoutChangingOrderStatus()
    {
        if (!HasMySqlTestEnv()) return;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var orderCode = $"HQMVNP{suffix}";
        var txNo = $"MVNP_TX_{suffix}";
        int orderId, adminId;

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var admin = new User
            {
                Email = $"vnp_admin_{suffix}@example.com",
                Password = BCrypt.Net.BCrypt.HashPassword("AdminPass123!"),
                FullName = "MySQL VNPay Admin",
                Role = "Admin",
                Status = true
            };
            db.Users.Add(admin);
            var order = new Order
            {
                UserId = 1,
                FullName = "MySQL VNPay Buyer",
                Email = $"vnp_buyer_{suffix}@example.com",
                Phone = "0900000000",
                Address = "Test",
                OrderCode = orderCode,
                TotalAmount = 375000m,
                PaymentMethod = "VNPay",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            db.Orders.Add(order);
            await db.SaveChangesAsync();
            orderId = order.Id;
            adminId = admin.Id;
        }

        var vnpParams = new SortedList<string, string>(new VnPayCompare())
        {
            ["vnp_Amount"] = "37500000",
            ["vnp_ResponseCode"] = "00",
            ["vnp_TmnCode"] = "MYSQLVNP",
            ["vnp_TransactionNo"] = txNo,
            ["vnp_TransactionStatus"] = "00",
            ["vnp_TxnRef"] = orderId.ToString()
        };
        var sb = new StringBuilder();
        foreach (var kv in vnpParams)
        {
            sb.Append(WebUtility.UrlEncode(kv.Key) + "=" + WebUtility.UrlEncode(kv.Value) + "&");
        }
        var raw = sb.ToString()[..^1];
        using var hmac = new HMACSHA512(Encoding.UTF8.GetBytes("MYSQL_VNPAY_TEST_SECRET_KEY_123456"));
        var hash = string.Concat(hmac.ComputeHash(Encoding.UTF8.GetBytes(raw)).Select(b => b.ToString("x2")));
        var qs = string.Join("&", vnpParams.Select(kv => $"{WebUtility.UrlEncode(kv.Key)}={WebUtility.UrlEncode(kv.Value)}"));

        var client = _factory.CreateClient();
        var ipnRes = await client.GetAsync($"/api/payment/vnpay-ipn?{qs}&vnp_SecureHash={hash}");
        Assert.Equal(HttpStatusCode.OK, ipnRes.StatusCode);

        using (var checkScope = _factory.Services.CreateScope())
        {
            var checkDb = checkScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var afterIpn = await checkDb.Orders.FindAsync(orderId);
            Assert.Equal("Pending", afterIpn!.Status);
            Assert.Equal("Paid", afterIpn.PaymentStatus);
            Assert.NotNull(afterIpn.PaymentDate);
        }

        // Admin transitions Pending -> Shipping -> Success
        using var adminScope = _factory.Services.CreateScope();
        var adminDb = adminScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var adminUser = await adminDb.Users.FindAsync(adminId);
        var adminToken = await LoginAsync(client, adminUser!.Email, "AdminPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"/api/orders/{orderId}/status", new { Status = "Shipping" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"/api/orders/{orderId}/status", new { Status = "Success" })).StatusCode);

        using var finalScope = _factory.Services.CreateScope();
        var finalDb = finalScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var finalOrder = await finalDb.Orders.FindAsync(orderId);
        Assert.Equal("Success", finalOrder!.Status);
        Assert.Equal("Paid", finalOrder.PaymentStatus);
        Assert.Equal(1, await finalDb.PaymentTransactions.CountAsync(t => t.Provider == "VNPay" && t.ExternalTransactionId == txNo));
    }

    [Fact]
    public async Task CleanupUnpaidOrders_MySql_OnlyCleansExpiredPendingUnpaid_AndPreservesPaymentTransactions()
    {
        if (!HasMySqlTestEnv()) return;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var expiredDate = DateTime.Now.AddHours(-25);

        int expiredUnpaidId, expiredPendingPaidId, expiredReconId, paidTxId, variantId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var product = new Product
            {
                Name = $"MySQL Cleanup {suffix}",
                BrandText = "H&Q",
                Description = "MySQL cleanup test",
                ImageUrl = "https://example.com/cln.jpg"
            };
            db.Products.Add(product);
            await db.SaveChangesAsync();

            var variant = new ProductVariant
            {
                ProductId = product.Id,
                Size = "M",
                Color = "Black",
                Price = 250000m,
                StockQuantity = 10,
                Sku = $"MCLN-{suffix}"
            };
            db.ProductVariants.Add(variant);

            var expiredUnpaid = new Order
            {
                UserId = 1,
                FullName = "MySQL Exp Unpaid",
                Email = $"mexp_{suffix}@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = $"HQMEXP{suffix}",
                TotalAmount = 500000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending",
                OrderDate = expiredDate
            };
            var expiredPendingPaid = new Order
            {
                UserId = 1,
                FullName = "MySQL Exp Paid",
                Email = $"mpaid_{suffix}@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = $"HQMPAID{suffix}",
                TotalAmount = 250000m,
                PaymentMethod = "VNPay",
                PaymentStatus = "Paid",
                Status = "Pending",
                OrderDate = expiredDate,
                PaymentDate = DateTime.UtcNow.AddHours(-24)
            };
            var expiredRecon = new Order
            {
                UserId = 1,
                FullName = "MySQL Exp Recon",
                Email = $"mrecon_{suffix}@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = $"HQMREC{suffix}",
                TotalAmount = 250000m,
                PaymentMethod = "QR",
                PaymentStatus = "NeedsReconciliation",
                Status = "Pending",
                OrderDate = expiredDate
            };
            db.Orders.AddRange(expiredUnpaid, expiredPendingPaid, expiredRecon);
            await db.SaveChangesAsync();

            db.OrderItems.AddRange(
                new OrderItem { OrderId = expiredUnpaid.Id, VariantId = variant.Id, Quantity = 2, PriceAtPurchase = 250000m },
                new OrderItem { OrderId = expiredPendingPaid.Id, VariantId = variant.Id, Quantity = 1, PriceAtPurchase = 250000m },
                new OrderItem { OrderId = expiredRecon.Id, VariantId = variant.Id, Quantity = 1, PriceAtPurchase = 250000m }
            );
            var paidTx = new PaymentTransaction
            {
                OrderId = expiredPendingPaid.Id,
                Provider = "VNPay",
                ExternalTransactionId = $"MCLN_VNP_{suffix}",
                Amount = 250000m,
                Status = "Success",
                CreatedAt = DateTime.UtcNow
            };
            db.PaymentTransactions.Add(paidTx);
            await db.SaveChangesAsync();

            expiredUnpaidId = expiredUnpaid.Id;
            expiredPendingPaidId = expiredPendingPaid.Id;
            expiredReconId = expiredRecon.Id;
            paidTxId = paidTx.Id;
            variantId = variant.Id;
        }

        var cleanupService = new HQ.Backend.Services.UnpaidOrdersCleanupService(
            _factory.Services,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<HQ.Backend.Services.UnpaidOrdersCleanupService>.Instance);
        await cleanupService.CleanupUnpaidOrdersAsync();

        using var verifyScope = _factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Null(await verifyDb.Orders.FindAsync(expiredUnpaidId));
        Assert.NotNull(await verifyDb.Orders.FindAsync(expiredPendingPaidId));
        Assert.NotNull(await verifyDb.Orders.FindAsync(expiredReconId));
        Assert.NotNull(await verifyDb.PaymentTransactions.FindAsync(paidTxId));
        Assert.Equal(12, (await verifyDb.ProductVariants.FindAsync(variantId))!.StockQuantity);
    }

    [Fact]
    public async Task DeleteCanceledOrders_MySql_DeletesOnlyCancelUnpaidWithoutTransactions()
    {
        if (!HasMySqlTestEnv()) return;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        int adminId, cancelNoTxId, cancelWithTxId, cancelPaidId, txId;

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var admin = new User
            {
                Email = $"del_admin_{suffix}@example.com",
                Password = BCrypt.Net.BCrypt.HashPassword("AdminPass123!"),
                FullName = "MySQL Del Admin",
                Role = "Admin",
                Status = true
            };
            db.Users.Add(admin);

            var product = new Product { Name = $"Del Tee {suffix}", BrandText = "H&Q", Description = "Del", ImageUrl = "https://ex.com/d.jpg" };
            db.Products.Add(product);
            await db.SaveChangesAsync();

            var variant = new ProductVariant { ProductId = product.Id, Size = "S", Color = "Black", Price = 100000m, StockQuantity = 5, Sku = $"MDEL-{suffix}" };
            db.ProductVariants.Add(variant);

            var cancelNoTx = new Order
            {
                UserId = 1,
                FullName = "Cancel NoTx",
                Email = $"cn_{suffix}@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = $"HQMDN{suffix}",
                TotalAmount = 100000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Cancel"
            };
            var cancelWithTx = new Order
            {
                UserId = 1,
                FullName = "Cancel WithTx",
                Email = $"cw_{suffix}@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = $"HQMDW{suffix}",
                TotalAmount = 100000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Cancel"
            };
            var cancelPaid = new Order
            {
                UserId = 1,
                FullName = "Cancel Paid",
                Email = $"cp_{suffix}@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = $"HQMDP{suffix}",
                TotalAmount = 100000m,
                PaymentMethod = "VNPay",
                PaymentStatus = "Paid",
                Status = "Cancel"
            };
            db.Orders.AddRange(cancelNoTx, cancelWithTx, cancelPaid);
            await db.SaveChangesAsync();

            db.OrderItems.AddRange(
                new OrderItem { OrderId = cancelNoTx.Id, VariantId = variant.Id, Quantity = 1, PriceAtPurchase = 100000m },
                new OrderItem { OrderId = cancelWithTx.Id, VariantId = variant.Id, Quantity = 1, PriceAtPurchase = 100000m }
            );
            var tx = new PaymentTransaction
            {
                OrderId = cancelWithTx.Id,
                Provider = "Casso",
                ExternalTransactionId = $"MDEL_TX_{suffix}",
                Amount = 50000m,
                Status = "NeedsReconciliation",
                CreatedAt = DateTime.UtcNow
            };
            db.PaymentTransactions.Add(tx);
            await db.SaveChangesAsync();

            adminId = admin.Id;
            cancelNoTxId = cancelNoTx.Id;
            cancelWithTxId = cancelWithTx.Id;
            cancelPaidId = cancelPaid.Id;
            txId = tx.Id;
        }

        using var adminScope = _factory.Services.CreateScope();
        var adminDb = adminScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var adminUser = await adminDb.Users.FindAsync(adminId);

        var client = _factory.CreateClient();
        var adminToken = await LoginAsync(client, adminUser!.Email, "AdminPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var delRes = await client.DeleteAsync("/api/orders/delete-canceled");
        Assert.Equal(HttpStatusCode.OK, delRes.StatusCode);

        using var verifyScope = _factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Null(await verifyDb.Orders.FindAsync(cancelNoTxId));
        Assert.False(await verifyDb.OrderItems.AnyAsync(oi => oi.OrderId == cancelNoTxId));
        Assert.NotNull(await verifyDb.Orders.FindAsync(cancelWithTxId));
        Assert.NotNull(await verifyDb.PaymentTransactions.FindAsync(txId));
        Assert.NotNull(await verifyDb.Orders.FindAsync(cancelPaidId));
    }
}
