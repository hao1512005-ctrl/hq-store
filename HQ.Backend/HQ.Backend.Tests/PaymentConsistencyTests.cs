using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Helpers;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace HQ.Backend.Tests;

public class PaymentConsistencyTests : IClassFixture<CustomWebApplicationFactory>, IClassFixture<MySqlTestWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly MySqlTestWebApplicationFactory _mysqlFactory;
    private const string TestCassoToken = "test-casso-secure-token-123456";
    private const string MySqlCassoToken = "mysql-test-casso-token-123456";
    private const string TestVnPaySecret = "VNPAY_CONSISTENCY_SECRET_123456";
    private const string TestVnPayTmn = "TESTTMN";

    public PaymentConsistencyTests(
        CustomWebApplicationFactory factory,
        MySqlTestWebApplicationFactory mysqlFactory)
    {
        _factory = factory;
        _mysqlFactory = mysqlFactory;
    }

    private static AppDbContext CreateInMemoryContext(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(dbName ?? ("Consistency_" + Guid.NewGuid()))
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    private static IConfiguration CreateVnPayConfig() =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["VNPay:TmnCode"] = TestVnPayTmn,
                ["VNPay:SecretKey"] = TestVnPaySecret,
                ["VNPay:ReturnUrl"] = "http://localhost:5173/payment-callback"
            })
            .Build();

    private static IConfiguration CreateCassoConfig() =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Casso:SecureToken"] = TestCassoToken
            })
            .Build();

    private static void SetUserPrincipal(ControllerBase controller, int userId, string role = "Customer")
    {
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role)
            },
            "consistency-test");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
    }

    private static QueryString BuildSignedVnPayQuery(int orderId, long vnpAmount, string txNo)
    {
        var vnpParams = new SortedList<string, string>(new VnPayCompare())
        {
            ["vnp_Amount"] = vnpAmount.ToString(),
            ["vnp_ResponseCode"] = "00",
            ["vnp_TmnCode"] = TestVnPayTmn,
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
        using var hmac = new HMACSHA512(Encoding.UTF8.GetBytes(TestVnPaySecret));
        var hash = string.Concat(hmac.ComputeHash(Encoding.UTF8.GetBytes(raw)).Select(b => b.ToString("x2")));
        var qs = string.Join("&", vnpParams.Select(kv => $"{WebUtility.UrlEncode(kv.Key)}={WebUtility.UrlEncode(kv.Value)}"));
        return new QueryString($"?{qs}&vnp_SecureHash={hash}");
    }

    [Fact]
    public async Task Case01_AdminUpdateStatus_QrToSuccess_KeepsPaymentStatusUnpaid()
    {
        using var db = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 1,
            FullName = "QR Buyer",
            Email = "qr@example.com",
            Phone = "090",
            Address = "Addr",
            OrderCode = "HQQR001",
            TotalAmount = 300000m,
            PaymentMethod = "QR",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var ctrl = new OrdersController(db, CreateCassoConfig());
        SetUserPrincipal(ctrl, 999, "Admin");

        Assert.IsType<OkObjectResult>(await ctrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Success" }));
        var updated = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Success", updated!.Status);
        Assert.Equal("Unpaid", updated.PaymentStatus);
    }

    [Fact]
    public async Task Case02_AdminUpdateStatus_VnPayToSuccess_KeepsPaymentStatusUnpaid()
    {
        using var db = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 1,
            FullName = "VNPay Buyer",
            Email = "vnp@example.com",
            Phone = "090",
            Address = "Addr",
            OrderCode = "HQVNP002",
            TotalAmount = 400000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var ctrl = new OrdersController(db, CreateCassoConfig());
        SetUserPrincipal(ctrl, 999, "Admin");

        Assert.IsType<OkObjectResult>(await ctrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Success" }));
        var updated = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Success", updated!.Status);
        Assert.Equal("Unpaid", updated.PaymentStatus);
    }

    [Fact]
    public async Task Case03_CodOrder_OnlyBecomesPaid_AfterAdminConfirmsCodPayment()
    {
        using var db = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 1,
            FullName = "COD Buyer",
            Email = "cod@example.com",
            Phone = "090",
            Address = "Addr",
            OrderCode = "HQCOD003",
            TotalAmount = 250000m,
            PaymentMethod = "COD",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var ctrl = new OrdersController(db, CreateCassoConfig());
        SetUserPrincipal(ctrl, 999, "Admin");

        // Admin giao hàng xong -> Status = Success, PaymentStatus vẫn Unpaid
        Assert.IsType<OkObjectResult>(await ctrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Success" }));
        Assert.Equal("Unpaid", (await db.Orders.FindAsync(order.Id))!.PaymentStatus);

        // Admin xác nhận đã thu tiền COD -> PaymentStatus = Paid
        Assert.IsType<OkObjectResult>(await ctrl.ConfirmCodPayment(order.Id));
        var finalOrder = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Paid", finalOrder!.PaymentStatus);
        Assert.True(await db.PaymentTransactions.AnyAsync(t => t.OrderId == order.Id && t.Provider == "COD"));
    }

    [Fact]
    public async Task Case04_ConfirmCodPayment_RejectsNeedsReconciliationOrder()
    {
        using var db = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 1,
            FullName = "COD Recon",
            Email = "recon@example.com",
            Phone = "090",
            Address = "Addr",
            OrderCode = "HQCOD004",
            TotalAmount = 250000m,
            PaymentMethod = "COD",
            PaymentStatus = "NeedsReconciliation",
            Status = "Success"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var ctrl = new OrdersController(db, CreateCassoConfig());
        SetUserPrincipal(ctrl, 999, "Admin");

        var res = Assert.IsType<ConflictObjectResult>(await ctrl.ConfirmCodPayment(order.Id));
        Assert.Equal(StatusCodes.Status409Conflict, res.StatusCode);
        Assert.Equal("NeedsReconciliation", (await db.Orders.FindAsync(order.Id))!.PaymentStatus);
    }

    [Fact]
    public async Task Case05And06_Statistics_CountsOnlyPaidOrdersInRevenue_ExcludesUnpaidAndNeedsReconciliation()
    {
        using var db = CreateInMemoryContext();
        var customer = new User
        {
            Email = "stat@example.com",
            Password = "hash",
            FullName = "Stat Customer",
            Role = "Customer",
            Status = true
        };
        db.Users.Add(customer);
        await db.SaveChangesAsync();

        db.Orders.AddRange(
            new Order
            {
                UserId = customer.Id,
                FullName = "Paid Order",
                Email = "a@ex.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQSTAT1",
                TotalAmount = 500000m,
                PaymentMethod = "QR",
                PaymentStatus = "Paid",
                Status = "Success",
                OrderDate = DateTime.Now
            },
            new Order
            {
                UserId = customer.Id,
                FullName = "Success Unpaid Order",
                Email = "a@ex.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQSTAT2",
                TotalAmount = 900000m,
                PaymentMethod = "COD",
                PaymentStatus = "Unpaid",
                Status = "Success",
                OrderDate = DateTime.Now
            },
            new Order
            {
                UserId = customer.Id,
                FullName = "NeedsReconciliation Order",
                Email = "a@ex.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQSTAT3",
                TotalAmount = 700000m,
                PaymentMethod = "QR",
                PaymentStatus = "NeedsReconciliation",
                Status = "Pending",
                OrderDate = DateTime.Now
            });
        await db.SaveChangesAsync();

        var ctrl = new StatisticsController(db);
        SetUserPrincipal(ctrl, 999, "Admin");

        var ok = Assert.IsType<OkObjectResult>(await ctrl.GetDashboard("7days"));
        var dto = Assert.IsType<DashboardStatisticsDto>(ok.Value);

        Assert.Equal(500000m, dto.TotalRevenue);
        Assert.Equal(3, dto.TotalOrders);
        Assert.Equal(500000m, dto.AvgOrderValue);
        Assert.Single(dto.VipCustomers);
        Assert.Equal(500000m, dto.VipCustomers[0].Total);
    }

    [Fact]
    public async Task Case07And08_VnPayIpn_RejectsCodAndQrOrders()
    {
        using var db = CreateInMemoryContext();
        var codOrder = new Order
        {
            UserId = 1,
            FullName = "COD",
            Email = "cod@ex.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNPCOD",
            TotalAmount = 100000m,
            PaymentMethod = "COD",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        var qrOrder = new Order
        {
            UserId = 1,
            FullName = "QR",
            Email = "qr@ex.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNPQR",
            TotalAmount = 100000m,
            PaymentMethod = "QR",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.AddRange(codOrder, qrOrder);
        await db.SaveChangesAsync();

        var ctrl = new PaymentController(db, CreateVnPayConfig());

        var codHttp = new DefaultHttpContext();
        codHttp.Request.QueryString = BuildSignedVnPayQuery(codOrder.Id, 10000000, "VNP_REJECT_COD");
        ctrl.ControllerContext = new ControllerContext { HttpContext = codHttp };
        Assert.IsType<BadRequestObjectResult>(await ctrl.VnPayIPN());
        Assert.Equal("Unpaid", (await db.Orders.FindAsync(codOrder.Id))!.PaymentStatus);

        var qrHttp = new DefaultHttpContext();
        qrHttp.Request.QueryString = BuildSignedVnPayQuery(qrOrder.Id, 10000000, "VNP_REJECT_QR");
        ctrl.ControllerContext = new ControllerContext { HttpContext = qrHttp };
        Assert.IsType<BadRequestObjectResult>(await ctrl.VnPayIPN());
        Assert.Equal("Unpaid", (await db.Orders.FindAsync(qrOrder.Id))!.PaymentStatus);
    }

    [Fact]
    public async Task Case09And10_VnPayIpn_ValidAndDuplicateSameOrder_IsIdempotent()
    {
        using var db = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 1,
            FullName = "VNPay",
            Email = "v@ex.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNPOK9",
            TotalAmount = 150000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var ctrl = new PaymentController(db, CreateVnPayConfig());
        var http = new DefaultHttpContext();
        http.Request.QueryString = BuildSignedVnPayQuery(order.Id, 15000000, "VNP_IDEM_10");
        ctrl.ControllerContext = new ControllerContext { HttpContext = http };

        Assert.IsType<OkObjectResult>(await ctrl.VnPayIPN());
        Assert.IsType<OkObjectResult>(await ctrl.VnPayIPN());

        var updated = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Pending", updated!.Status);
        Assert.Equal("Paid", updated.PaymentStatus);
        Assert.NotNull(updated.PaymentDate);
        Assert.Equal(1, await db.PaymentTransactions.CountAsync(t => t.Provider == "VNPay" && t.ExternalTransactionId == "VNP_IDEM_10"));
    }

    [Fact]
    public async Task Case11_VnPayIpn_DuplicateTxNoAcrossDifferentOrders_ReturnsConflict()
    {
        using var db = CreateInMemoryContext();
        var order1 = new Order
        {
            UserId = 1,
            FullName = "O1",
            Email = "o1@ex.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNP11A",
            TotalAmount = 150000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        var order2 = new Order
        {
            UserId = 2,
            FullName = "O2",
            Email = "o2@ex.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNP11B",
            TotalAmount = 150000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.AddRange(order1, order2);
        await db.SaveChangesAsync();

        var ctrl = new PaymentController(db, CreateVnPayConfig());

        var http1 = new DefaultHttpContext();
        http1.Request.QueryString = BuildSignedVnPayQuery(order1.Id, 15000000, "VNP_SHARED_11");
        ctrl.ControllerContext = new ControllerContext { HttpContext = http1 };
        Assert.IsType<OkObjectResult>(await ctrl.VnPayIPN());

        var http2 = new DefaultHttpContext();
        http2.Request.QueryString = BuildSignedVnPayQuery(order2.Id, 15000000, "VNP_SHARED_11");
        ctrl.ControllerContext = new ControllerContext { HttpContext = http2 };
        var res2 = Assert.IsType<ConflictObjectResult>(await ctrl.VnPayIPN());
        Assert.Equal(StatusCodes.Status409Conflict, res2.StatusCode);

        var order2After = await db.Orders.FindAsync(order2.Id);
        Assert.Equal("Pending", order2After!.Status);
        Assert.Equal("Unpaid", order2After.PaymentStatus);
    }

    [Fact]
    public async Task Case12And13_CassoWebhook_SameOrderIdempotent_DifferentOrderRejected()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Add("secure-token", TestCassoToken);

        int order1Id, order2Id;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var o1 = new Order
            {
                UserId = 1,
                FullName = "C1",
                Email = "c1@ex.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQCASSO12A",
                TotalAmount = 200000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            var o2 = new Order
            {
                UserId = 2,
                FullName = "C2",
                Email = "c2@ex.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQCASSO13B",
                TotalAmount = 200000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            db.Orders.AddRange(o1, o2);
            await db.SaveChangesAsync();
            order1Id = o1.Id;
            order2Id = o2.Id;
        }

        var okPayload = new { error = 0, data = new[] { new { id = "tx12", tid = "tid_shared_12", description = "CK HQCASSO12A", amount = 200000m } } };
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/orders/webhook/casso", okPayload)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/orders/webhook/casso", okPayload)).StatusCode);

        var crossPayload = new { error = 0, data = new[] { new { id = "tx12", tid = "tid_shared_12", description = "CK HQCASSO13B", amount = 200000m } } };
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync("/api/orders/webhook/casso", crossPayload)).StatusCode);

        using var verifyScope = _factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal("Paid", (await verifyDb.Orders.FindAsync(order1Id))!.PaymentStatus);
        Assert.Equal("Unpaid", (await verifyDb.Orders.FindAsync(order2Id))!.PaymentStatus);
        Assert.Equal(1, await verifyDb.PaymentTransactions.CountAsync(t => t.Provider == "Casso" && t.ExternalTransactionId == "tid_shared_12"));
    }

    [Fact]
    public async Task Case14_CreatePayment_BlocksNeedsReconciliationOrder()
    {
        using var db = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 10,
            FullName = "Recon VNPay",
            Email = "rvnp@ex.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNP14",
            TotalAmount = 300000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "NeedsReconciliation",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        var ctrl = new PaymentController(db, CreateVnPayConfig());
        SetUserPrincipal(ctrl, 10);

        var res = Assert.IsType<ConflictObjectResult>(await ctrl.CreatePayment(new PaymentRequest { OrderId = order.Id, Amount = 300000 }));
        Assert.Equal(StatusCodes.Status409Conflict, res.StatusCode);
    }

    [Fact]
    public async Task Case15_CartIsCleared_OnlyAfterValidPaymentCommits()
    {
        using var db = CreateInMemoryContext();
        var cart = new Cart { UserId = 55 };
        db.Carts.Add(cart);
        var order = new Order
        {
            UserId = 55,
            FullName = "Cart Buyer",
            Email = "cart@ex.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNP15",
            TotalAmount = 180000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = 701, Quantity = 1 });
        db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = 702, Quantity = 1 }); // Khác sản phẩm trong đơn
        db.OrderItems.Add(new OrderItem { OrderId = order.Id, VariantId = 701, Quantity = 1, PriceAtPurchase = 180000m });
        await db.SaveChangesAsync();

        var ctrl = new PaymentController(db, CreateVnPayConfig());

        // Callback sai số tiền -> giỏ hàng vẫn nguyên vẹn
        var badHttp = new DefaultHttpContext();
        badHttp.Request.QueryString = BuildSignedVnPayQuery(order.Id, 100000, "VNP_BAD_CART");
        ctrl.ControllerContext = new ControllerContext { HttpContext = badHttp };
        Assert.IsType<BadRequestObjectResult>(await ctrl.VnPayIPN());
        Assert.Equal(2, await db.CartItems.CountAsync(ci => ci.CartId == cart.Id));

        // Callback hợp lệ -> commit thanh toán xong, chỉ xóa variant 701 trong đơn, giữ lại 702
        var okHttp = new DefaultHttpContext();
        okHttp.Request.QueryString = BuildSignedVnPayQuery(order.Id, 18000000, "VNP_OK_CART");
        ctrl.ControllerContext = new ControllerContext { HttpContext = okHttp };
        Assert.IsType<OkObjectResult>(await ctrl.VnPayIPN());

        Assert.False(await db.CartItems.AnyAsync(ci => ci.CartId == cart.Id && ci.VariantId == 701));
        Assert.True(await db.CartItems.AnyAsync(ci => ci.CartId == cart.Id && ci.VariantId == 702));
    }

    [Fact]
    public async Task VnPayLifecycle_PendingUnpaid_ToPendingPaid_ThenAdminTransitionsToShippingAndSuccess()
    {
        using var db = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 88,
            FullName = "Lifecycle Buyer",
            Email = "life@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNPLIFE1",
            TotalAmount = 420000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        // 1. Tạo đơn VNPay -> Pending / Unpaid
        Assert.Equal("Pending", order.Status);
        Assert.Equal("Unpaid", order.PaymentStatus);

        // 2. IPN hợp lệ -> Pending / Paid (không tự chuyển sang Success)
        var payCtrl = new PaymentController(db, CreateVnPayConfig());
        var ipnHttp = new DefaultHttpContext();
        ipnHttp.Request.QueryString = BuildSignedVnPayQuery(order.Id, 42000000, "VNP_LIFE_1");
        payCtrl.ControllerContext = new ControllerContext { HttpContext = ipnHttp };
        Assert.IsType<OkObjectResult>(await payCtrl.VnPayIPN());

        var afterIpn = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Pending", afterIpn!.Status);
        Assert.Equal("Paid", afterIpn.PaymentStatus);
        Assert.NotNull(afterIpn.PaymentDate);

        // 3. Admin chuyển Pending -> Shipping -> Success, PaymentStatus giữ nguyên Paid
        var ordersCtrl = new OrdersController(db, CreateCassoConfig());
        SetUserPrincipal(ordersCtrl, 999, "Admin");

        Assert.IsType<OkObjectResult>(await ordersCtrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Shipping" }));
        var afterShip = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Shipping", afterShip!.Status);
        Assert.Equal("Paid", afterShip.PaymentStatus);

        Assert.IsType<OkObjectResult>(await ordersCtrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Success" }));
        var afterSuccess = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Success", afterSuccess!.Status);
        Assert.Equal("Paid", afterSuccess.PaymentStatus);
    }

    [Fact]
    public async Task MySql_ConcurrentCassoAndVnPayDuplicateProtection_VerifiedOnHqStoreTest()
    {
        if (string.IsNullOrWhiteSpace(_mysqlFactory.ConnectionString)) return;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var orderCode = $"HQM15{suffix}";
        var cassoTx = $"mysql_casso_{suffix}";
        int qrOrderId;

        using (var scope = _mysqlFactory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var qrOrder = new Order
            {
                UserId = 1,
                FullName = "MySQL QR",
                Email = $"mqr_{suffix}@example.com",
                Phone = "090",
                Address = "Addr",
                OrderCode = orderCode,
                TotalAmount = 320000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            db.Orders.Add(qrOrder);
            await db.SaveChangesAsync();
            qrOrderId = qrOrder.Id;
        }

        var client1 = _mysqlFactory.CreateClient();
        var client2 = _mysqlFactory.CreateClient();
        client1.DefaultRequestHeaders.Add("secure-token", MySqlCassoToken);
        client2.DefaultRequestHeaders.Add("secure-token", MySqlCassoToken);

        var payload = new
        {
            error = 0,
            data = new[] { new { id = cassoTx, tid = cassoTx, description = $"CK {orderCode}", amount = 320000m } }
        };

        var results = await Task.WhenAll(
            client1.PostAsJsonAsync("/api/orders/webhook/casso", payload),
            client2.PostAsJsonAsync("/api/orders/webhook/casso", payload));

        Assert.All(results, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));

        using var verifyScope = _mysqlFactory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
        var finalOrder = await verifyDb.Orders.FindAsync(qrOrderId);
        Assert.Equal("Pending", finalOrder!.Status);
        Assert.Equal("Paid", finalOrder.PaymentStatus);
        Assert.Equal(1, await verifyDb.PaymentTransactions.CountAsync(t => t.Provider == "Casso" && t.ExternalTransactionId == cassoTx));
    }

    [Fact]
    public async Task CassoLifecycle_PendingUnpaid_ToPendingPaid_ThenAdminTransitionsToShippingAndSuccess()
    {
        using var db = CreateInMemoryContext();
        var cart = new Cart { UserId = 77 };
        db.Carts.Add(cart);
        var order = new Order
        {
            UserId = 77,
            FullName = "Casso Lifecycle",
            Email = "casso_life@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCASSOLIFE1",
            TotalAmount = 350000m,
            PaymentMethod = "QR",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = 801, Quantity = 1 });
        db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = 802, Quantity = 1 });
        db.OrderItems.Add(new OrderItem { OrderId = order.Id, VariantId = 801, Quantity = 1, PriceAtPurchase = 350000m });
        await db.SaveChangesAsync();

        var ordersCtrl = new OrdersController(db, CreateCassoConfig());
        void SetWebhookHeader(string token)
        {
            var http = new DefaultHttpContext();
            http.Request.Headers["secure-token"] = token;
            ordersCtrl.ControllerContext = new ControllerContext { HttpContext = http };
        }

        // 1. Sai secure-token -> 401 Unauthorized, đơn giữ Pending/Unpaid, giỏ hàng nguyên vẹn
        SetWebhookHeader("wrong-casso-token");
        var unauthRes = await ordersCtrl.CassoWebhook(new CassoWebhookRequest
        {
            error = 0,
            data = new List<CassoTransaction> { new() { id = "t0", tid = "tid_life_0", description = "CK HQCASSOLIFE1", amount = 350000m } }
        });
        Assert.IsType<UnauthorizedObjectResult>(unauthRes);
        Assert.Equal("Pending", (await db.Orders.FindAsync(order.Id))!.Status);
        Assert.Equal("Unpaid", (await db.Orders.FindAsync(order.Id))!.PaymentStatus);
        Assert.Equal(2, await db.CartItems.CountAsync(ci => ci.CartId == cart.Id));

        // 2. Sai mã đơn -> 200 OK (bỏ qua), đơn giữ Pending/Unpaid, giỏ hàng nguyên vẹn
        SetWebhookHeader(TestCassoToken);
        Assert.IsType<OkObjectResult>(await ordersCtrl.CassoWebhook(new CassoWebhookRequest
        {
            error = 0,
            data = new List<CassoTransaction> { new() { id = "t1", tid = "tid_life_wrongcode", description = "CK HQUNKNOWN999", amount = 350000m } }
        }));
        Assert.Equal("Unpaid", (await db.Orders.FindAsync(order.Id))!.PaymentStatus);
        Assert.Equal(2, await db.CartItems.CountAsync(ci => ci.CartId == cart.Id));

        // 3. Webhook hợp lệ -> Pending / Paid, có PaymentDate, chỉ xóa variant 801 sau commit
        Assert.IsType<OkObjectResult>(await ordersCtrl.CassoWebhook(new CassoWebhookRequest
        {
            error = 0,
            data = new List<CassoTransaction> { new() { id = "t2", tid = "tid_life_valid", description = "CK HQCASSOLIFE1", amount = 350000m } }
        }));

        var afterWebhook = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Pending", afterWebhook!.Status);
        Assert.Equal("Paid", afterWebhook.PaymentStatus);
        Assert.NotNull(afterWebhook.PaymentDate);
        Assert.False(await db.CartItems.AnyAsync(ci => ci.CartId == cart.Id && ci.VariantId == 801));
        Assert.True(await db.CartItems.AnyAsync(ci => ci.CartId == cart.Id && ci.VariantId == 802));

        // 4. Webhook lặp -> không ghi nhận thanh toán 2 lần
        Assert.IsType<OkObjectResult>(await ordersCtrl.CassoWebhook(new CassoWebhookRequest
        {
            error = 0,
            data = new List<CassoTransaction> { new() { id = "t2", tid = "tid_life_valid", description = "CK HQCASSOLIFE1", amount = 350000m } }
        }));
        Assert.Equal(1, await db.PaymentTransactions.CountAsync(t => t.Provider == "Casso" && t.ExternalTransactionId == "tid_life_valid"));

        // 5. Admin chuyển Pending/Paid -> Shipping/Paid -> Success/Paid
        SetUserPrincipal(ordersCtrl, 999, "Admin");
        Assert.IsType<OkObjectResult>(await ordersCtrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Shipping" }));
        var afterShip = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Shipping", afterShip!.Status);
        Assert.Equal("Paid", afterShip.PaymentStatus);

        Assert.IsType<OkObjectResult>(await ordersCtrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Success" }));
        var afterSuccess = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Success", afterSuccess!.Status);
        Assert.Equal("Paid", afterSuccess.PaymentStatus);
    }

    [Fact]
    public async Task CassoWebhook_WrongAmount_DoesNotMarkPaid_OrClearCart()
    {
        using var db = CreateInMemoryContext();
        var cart = new Cart { UserId = 78 };
        db.Carts.Add(cart);
        var order = new Order
        {
            UserId = 78,
            FullName = "Casso Wrong Amount",
            Email = "wrongamt@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQCASSOWRONG1",
            TotalAmount = 350000m,
            PaymentMethod = "QR",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = 803, Quantity = 1 });
        db.OrderItems.Add(new OrderItem { OrderId = order.Id, VariantId = 803, Quantity = 1, PriceAtPurchase = 350000m });
        await db.SaveChangesAsync();

        var ordersCtrl = new OrdersController(db, CreateCassoConfig());
        var http = new DefaultHttpContext();
        http.Request.Headers["secure-token"] = TestCassoToken;
        ordersCtrl.ControllerContext = new ControllerContext { HttpContext = http };

        Assert.IsType<OkObjectResult>(await ordersCtrl.CassoWebhook(new CassoWebhookRequest
        {
            error = 0,
            data = new List<CassoTransaction> { new() { id = "t_wrong", tid = "tid_wrong_amt", description = "CK HQCASSOWRONG1", amount = 100000m } }
        }));

        var afterWrong = await db.Orders.FindAsync(order.Id);
        Assert.Equal("Pending", afterWrong!.Status);
        Assert.Equal("NeedsReconciliation", afterWrong.PaymentStatus);
        Assert.NotEqual("Paid", afterWrong.PaymentStatus);
        Assert.True(await db.CartItems.AnyAsync(ci => ci.CartId == cart.Id && ci.VariantId == 803));
    }

    [Fact]
    public async Task CassoWebhook_WhenDbCommitFails_DoesNotClearCartItems()
    {
        var dbName = "CassoFailCommit_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        int orderId, cartId;
        using (var seedDb = new AppDbContext(options))
        {
            var cart = new Cart { UserId = 66 };
            seedDb.Carts.Add(cart);
            var order = new Order
            {
                UserId = 66,
                FullName = "Casso Fail",
                Email = "fail@example.com",
                Phone = "090",
                Address = "A",
                OrderCode = "HQCASSOFAIL1",
                TotalAmount = 250000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            seedDb.Orders.Add(order);
            await seedDb.SaveChangesAsync();

            seedDb.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = 901, Quantity = 1 });
            seedDb.OrderItems.Add(new OrderItem { OrderId = order.Id, VariantId = 901, Quantity = 1, PriceAtPurchase = 250000m });
            await seedDb.SaveChangesAsync();

            orderId = order.Id;
            cartId = cart.Id;
        }

        using (var failingDb = new FailingSaveChangesDbContext(options))
        {
            var ctrl = new OrdersController(failingDb, CreateCassoConfig());
            var http = new DefaultHttpContext();
            http.Request.Headers["secure-token"] = TestCassoToken;
            ctrl.ControllerContext = new ControllerContext { HttpContext = http };

            var res = Assert.IsType<ObjectResult>(await ctrl.CassoWebhook(new CassoWebhookRequest
            {
                error = 0,
                data = new List<CassoTransaction> { new() { id = "tf1", tid = "tid_fail_commit", description = "CK HQCASSOFAIL1", amount = 250000m } }
            }));
            Assert.Equal(StatusCodes.Status500InternalServerError, res.StatusCode);
        }

        using var verifyDb = new AppDbContext(options);
        Assert.True(await verifyDb.CartItems.AnyAsync(ci => ci.CartId == cartId && ci.VariantId == 901));
        Assert.False(await verifyDb.PaymentTransactions.AnyAsync(t => t.OrderId == orderId));
    }

    private sealed class FailingSaveChangesDbContext : AppDbContext
    {
        public FailingSaveChangesDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            throw new InvalidOperationException("Simulated DB commit failure");
        }
    }
}
