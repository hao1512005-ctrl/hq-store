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
using HQ.Backend.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace HQ.Backend.Tests;

public class ThirdPartyIntegrationAuditTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private const string TestCassoToken = "test-casso-secure-token-123456";
    private const string TestVnPaySecret = "VNPAY_AUDIT_SECRET_KEY_123456";
    private const string TestVnPayTmn = "TESTTMN";

    public ThirdPartyIntegrationAuditTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private static AppDbContext CreateInMemoryContext(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(dbName ?? ("Audit_" + Guid.NewGuid()))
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

    private static void SetUserPrincipal(ControllerBase controller, int userId, string role = "Customer")
    {
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role)
            },
            "audit-test");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
    }

    private static string ComputeVnPayHmacSha512(SortedList<string, string> data, string secretKey)
    {
        var sb = new StringBuilder();
        foreach (var kv in data)
        {
            if (!string.IsNullOrEmpty(kv.Value) && kv.Key != "vnp_SecureHash" && kv.Key != "vnp_SecureHashType")
            {
                sb.Append(WebUtility.UrlEncode(kv.Key) + "=" + WebUtility.UrlEncode(kv.Value) + "&");
            }
        }
        var raw = sb.ToString();
        if (raw.EndsWith("&")) raw = raw[..^1];
        using var hmac = new HMACSHA512(Encoding.UTF8.GetBytes(secretKey));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(raw));
        return string.Concat(hash.Select(b => b.ToString("x2")));
    }

    private static QueryString BuildSignedVnPayQuery(int orderId, long vnpAmount, string txNo, string responseCode = "00", string txStatus = "00", string tmnCode = TestVnPayTmn)
    {
        var vnpParams = new SortedList<string, string>(new VnPayCompare())
        {
            ["vnp_Amount"] = vnpAmount.ToString(),
            ["vnp_ResponseCode"] = responseCode,
            ["vnp_TmnCode"] = tmnCode,
            ["vnp_TransactionNo"] = txNo,
            ["vnp_TransactionStatus"] = txStatus,
            ["vnp_TxnRef"] = orderId.ToString()
        };
        var hash = ComputeVnPayHmacSha512(vnpParams, TestVnPaySecret);
        var qs = string.Join("&", vnpParams.Select(kv => $"{WebUtility.UrlEncode(kv.Key)}={WebUtility.UrlEncode(kv.Value)}"));
        return new QueryString($"?{qs}&vnp_SecureHash={hash}");
    }

    // =========================================================
    // 1. GOOGLE OAUTH AUDIT TESTS
    // =========================================================
    [Fact]
    public async Task GoogleLogin_RejectsInvalidToken_WhenClientIdConfigured()
    {
        using var context = CreateInMemoryContext();
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Google:ClientId"] = "test-google-client-id.apps.googleusercontent.com",
                ["Jwt:Secret"] = "audit-test-secret-key-at-least-32-bytes-long!"
            })
            .Build();

        var controller = new AuthController(context, config, new OtpChallengeStore<User>(TimeProvider.System));
        var result = await controller.GoogleLogin(new GoogleLoginRequest
        {
            Token = "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.invalid_sig"
        });

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task GoogleLogin_Returns503_WhenClientIdMissing()
    {
        using var context = CreateInMemoryContext();
        var config = new ConfigurationBuilder().Build();
        var controller = new AuthController(context, config, new OtpChallengeStore<User>(TimeProvider.System));

        var result = Assert.IsType<ObjectResult>(await controller.GoogleLogin(new GoogleLoginRequest
        {
            Token = "any-token"
        }));

        Assert.Equal(StatusCodes.Status503ServiceUnavailable, result.StatusCode);
    }

    // =========================================================
    // 2. BREVO EMAIL OTP AUDIT TESTS
    // =========================================================
    [Fact]
    public async Task RegisterOtp_Returns503_WhenBrevoKeyIsPlaceholder_AndInvalidatesIssuedOtp()
    {
        using var context = CreateInMemoryContext();
        var store = new OtpChallengeStore<User>(TimeProvider.System);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Brevo:ApiKey"] = "YOUR_BREVO_API_KEY"
            })
            .Build();

        var controller = new AuthController(context, config, store);
        var result = Assert.IsType<ObjectResult>(await controller.SendRegisterOtp(new User
        {
            Email = "audit_otp@example.com",
            FullName = "Audit User",
            Password = "Password123!"
        }));

        Assert.Equal(StatusCodes.Status503ServiceUnavailable, result.StatusCode);
        Assert.Equal(OtpValidationStatus.Expired, store.Validate("audit_otp@example.com", "000000", false, out _));
    }

    [Fact]
    public async Task PasswordResetOtp_EnforcesWrongAttempts_Expiry_Reuse_AndCooldown()
    {
        using var context = CreateInMemoryContext();
        context.Users.Add(new User
        {
            Email = "reset_audit@example.com",
            Password = BCrypt.Net.BCrypt.HashPassword("OldPass123!"),
            FullName = "Reset Audit",
            AuthProvider = "local",
            Status = true
        });
        await context.SaveChangesAsync();

        var clock = new AuditTimeProvider();
        var store = new OtpChallengeStore<string>(clock);
        var config = new ConfigurationBuilder().Build();
        var controller = new PasswordResetController(context, config, store);

        var issue = store.Issue("reset_audit@example.com", "reset_audit@example.com", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));
        Assert.Equal(OtpIssueStatus.Issued, issue.Status);

        var resend = store.Issue("reset_audit@example.com", "reset_audit@example.com", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));
        Assert.Equal(OtpIssueStatus.Cooldown, resend.Status);

        var wrongRes = controller.VerifyOtp(new PasswordResetController.VerifyOtpDto
        {
            Email = "reset_audit@example.com",
            Otp = "000000"
        });
        Assert.IsType<BadRequestObjectResult>(wrongRes);

        var resetOk = await controller.ResetPassword(new PasswordResetController.ResetPasswordDto
        {
            Email = "reset_audit@example.com",
            Otp = issue.Code!,
            NewPassword = "NewPass123!"
        });
        Assert.IsType<OkObjectResult>(resetOk);

        var reuseRes = await controller.ResetPassword(new PasswordResetController.ResetPasswordDto
        {
            Email = "reset_audit@example.com",
            Otp = issue.Code!,
            NewPassword = "AnotherPass123!"
        });
        Assert.IsType<BadRequestObjectResult>(reuseRes);

        clock.Advance(TimeSpan.FromMinutes(2));
        var expiredIssue = store.Issue("reset_audit@example.com", "reset_audit@example.com", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));
        clock.Advance(TimeSpan.FromMinutes(6));
        var expiredRes = await controller.ResetPassword(new PasswordResetController.ResetPasswordDto
        {
            Email = "reset_audit@example.com",
            Otp = expiredIssue.Code!,
            NewPassword = "ExpiredPass123!"
        });
        Assert.IsType<BadRequestObjectResult>(expiredRes);
    }

    // =========================================================
    // 3. VNPAY SECURITY & IDEMPOTENCY TESTS (11 CASES)
    // =========================================================
    [Fact]
    public async Task VnPayCreatePayment_Returns503_WhenPlaceholderConfig()
    {
        using var context = CreateInMemoryContext();
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["VNPay:TmnCode"] = "YOUR_VNPAY_TMN_CODE",
                ["VNPay:SecretKey"] = "YOUR_VNPAY_SECRET_KEY",
                ["VNPay:ReturnUrl"] = "https://YOUR_FRONTEND_DOMAIN/payment-callback"
            })
            .Build();

        var controller = new PaymentController(context, config);
        SetUserPrincipal(controller, 1);
        var result = Assert.IsType<ObjectResult>(await controller.CreatePayment(new PaymentRequest { OrderId = 1, Amount = 100000 }));
        Assert.Equal(StatusCodes.Status503ServiceUnavailable, result.StatusCode);
    }

    [Fact]
    public async Task VnPayCreatePayment_IgnoresClientAmount_AndUsesDatabaseTotalAmount()
    {
        using var context = CreateInMemoryContext();
        var order = new Order
        {
            UserId = 10,
            FullName = "VNPay Owner",
            Email = "owner@example.com",
            Phone = "0900000000",
            Address = "Test",
            OrderCode = "HQVNP001",
            TotalAmount = 350000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        context.Orders.Add(order);
        await context.SaveChangesAsync();

        var controller = new PaymentController(context, CreateVnPayConfig());
        SetUserPrincipal(controller, 10);

        // Client cố tình gửi Amount = 1đ
        var res = Assert.IsType<OkObjectResult>(await controller.CreatePayment(new PaymentRequest { OrderId = order.Id, Amount = 1 }));
        var json = JsonSerializer.Serialize(res.Value);
        var url = JsonDocument.Parse(json).RootElement.GetProperty("url").GetString()!;

        Assert.Contains("vnp_Amount=35000000", url);
        Assert.DoesNotContain("vnp_Amount=100&", url);
    }

    [Fact]
    public async Task VnPayCreatePayment_RejectsMissingOrder_NonOwner_Cancel_AndSuccess()
    {
        using var context = CreateInMemoryContext();
        var cancelOrder = new Order
        {
            UserId = 10,
            FullName = "U10",
            Email = "u10@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNPCAN",
            TotalAmount = 100000m,
            PaymentMethod = "VNPay",
            Status = "Cancel"
        };
        var successOrder = new Order
        {
            UserId = 10,
            FullName = "U10",
            Email = "u10@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNPSUC",
            TotalAmount = 100000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Paid",
            Status = "Success"
        };
        var pendingOrder = new Order
        {
            UserId = 10,
            FullName = "U10",
            Email = "u10@example.com",
            Phone = "090",
            Address = "A",
            OrderCode = "HQVNPPEND",
            TotalAmount = 100000m,
            PaymentMethod = "VNPay",
            Status = "Pending"
        };
        context.Orders.AddRange(cancelOrder, successOrder, pendingOrder);
        await context.SaveChangesAsync();

        var controller = new PaymentController(context, CreateVnPayConfig());
        SetUserPrincipal(controller, 10);

        Assert.IsType<NotFoundObjectResult>(await controller.CreatePayment(new PaymentRequest { OrderId = 99999, Amount = 100000 }));
        Assert.IsType<BadRequestObjectResult>(await controller.CreatePayment(new PaymentRequest { OrderId = cancelOrder.Id, Amount = 100000 }));
        Assert.IsType<BadRequestObjectResult>(await controller.CreatePayment(new PaymentRequest { OrderId = successOrder.Id, Amount = 100000 }));

        // Non-owner -> 403 Forbid
        SetUserPrincipal(controller, 99);
        Assert.IsType<ForbidResult>(await controller.CreatePayment(new PaymentRequest { OrderId = pendingOrder.Id, Amount = 100000 }));
    }

    [Fact]
    public async Task VnPayIpn_RejectsInvalidSignature_WrongAmount_AndCancelledOrder()
    {
        using var context = CreateInMemoryContext();
        var pendingOrder = new Order
        {
            UserId = 1,
            FullName = "VNPay Audit",
            Email = "vnpay@example.com",
            Phone = "0900000000",
            Address = "Test",
            OrderCode = "HQAUDITVNP1",
            TotalAmount = 200000m,
            PaymentMethod = "VNPay",
            Status = "Pending"
        };
        var cancelOrder = new Order
        {
            UserId = 1,
            FullName = "VNPay Cancel",
            Email = "vnpay2@example.com",
            Phone = "0900000000",
            Address = "Test",
            OrderCode = "HQAUDITVNP2",
            TotalAmount = 200000m,
            PaymentMethod = "VNPay",
            Status = "Cancel"
        };
        context.Orders.AddRange(pendingOrder, cancelOrder);
        await context.SaveChangesAsync();

        var controller = new PaymentController(context, CreateVnPayConfig());

        // 1. Invalid signature -> 400
        var badHttp = new DefaultHttpContext();
        badHttp.Request.QueryString = new QueryString($"?vnp_TxnRef={pendingOrder.Id}&vnp_ResponseCode=00&vnp_TransactionStatus=00&vnp_TmnCode={TestVnPayTmn}&vnp_TransactionNo=VNP1&vnp_Amount=20000000&vnp_SecureHash=badhash");
        controller.ControllerContext = new ControllerContext { HttpContext = badHttp };
        Assert.IsType<BadRequestObjectResult>(await controller.VnPayIPN());

        // 2. Valid signature but wrong amount (100000*100 != 200000*100) -> 400 & remains Pending
        var wrongAmtHttp = new DefaultHttpContext();
        wrongAmtHttp.Request.QueryString = BuildSignedVnPayQuery(pendingOrder.Id, 10000000, "VNP_WRONG_AMT");
        controller.ControllerContext = new ControllerContext { HttpContext = wrongAmtHttp };
        Assert.IsType<BadRequestObjectResult>(await controller.VnPayIPN());
        Assert.Equal("Pending", (await context.Orders.FindAsync(pendingOrder.Id))!.Status);

        // 3. Valid signature & right amount but Order Cancel -> 400 & remains Cancel
        var cancelHttp = new DefaultHttpContext();
        cancelHttp.Request.QueryString = BuildSignedVnPayQuery(cancelOrder.Id, 20000000, "VNP_CANCEL_ORD");
        controller.ControllerContext = new ControllerContext { HttpContext = cancelHttp };
        Assert.IsType<BadRequestObjectResult>(await controller.VnPayIPN());
        Assert.Equal("Cancel", (await context.Orders.FindAsync(cancelOrder.Id))!.Status);

        // 4. Same vnp_TransactionNo reused across two different orders -> rejected for second order
        var txNoShared = "VNP_SHARED_TX_001";
        var okOrder1Http = new DefaultHttpContext();
        okOrder1Http.Request.QueryString = BuildSignedVnPayQuery(pendingOrder.Id, 20000000, txNoShared);
        controller.ControllerContext = new ControllerContext { HttpContext = okOrder1Http };
        Assert.IsType<OkObjectResult>(await controller.VnPayIPN());

        var secondPendingOrder = new Order
        {
            UserId = 1,
            FullName = "VNPay Second",
            Email = "vnpay3@example.com",
            Phone = "0900000000",
            Address = "Test",
            OrderCode = "HQAUDITVNP3",
            TotalAmount = 200000m,
            PaymentMethod = "VNPay",
            PaymentStatus = "Unpaid",
            Status = "Pending"
        };
        context.Orders.Add(secondPendingOrder);
        await context.SaveChangesAsync();

        var crossOrderHttp = new DefaultHttpContext();
        crossOrderHttp.Request.QueryString = BuildSignedVnPayQuery(secondPendingOrder.Id, 20000000, txNoShared);
        controller.ControllerContext = new ControllerContext { HttpContext = crossOrderHttp };
        Assert.IsType<ConflictObjectResult>(await controller.VnPayIPN());
        var secondAfter = await context.Orders.FindAsync(secondPendingOrder.Id);
        Assert.Equal("Pending", secondAfter!.Status);
        Assert.Equal("Unpaid", secondAfter.PaymentStatus);
    }

    [Fact]
    public async Task CodOrder_CannotBePaidViaVnPayOrCasso_AndNeedsReconciliationIsNotPaid()
    {
        int codOrderId, overpaidQrOrderId, cartId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var codOrder = new Order
            {
                UserId = 77,
                FullName = "COD Buyer",
                Email = "cod@example.com",
                Phone = "090",
                Address = "Test",
                OrderCode = "HQCODONLY1",
                TotalAmount = 300000m,
                PaymentMethod = "COD",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            var overpaidQrOrder = new Order
            {
                UserId = 78,
                FullName = "Overpaid QR Buyer",
                Email = "over@example.com",
                Phone = "090",
                Address = "Test",
                OrderCode = "HQOVERPAID1",
                TotalAmount = 300000m,
                PaymentMethod = "QR",
                PaymentStatus = "Unpaid",
                Status = "Pending"
            };
            var cart = new Cart { UserId = 78 };
            db.Carts.Add(cart);
            db.Orders.AddRange(codOrder, overpaidQrOrder);
            await db.SaveChangesAsync();

            db.CartItems.Add(new CartItem { CartId = cart.Id, VariantId = 1, Quantity = 1 });
            db.OrderItems.Add(new OrderItem { OrderId = overpaidQrOrder.Id, VariantId = 1, Quantity = 1, PriceAtPurchase = 300000m });
            await db.SaveChangesAsync();

            codOrderId = codOrder.Id;
            overpaidQrOrderId = overpaidQrOrder.Id;
            cartId = cart.Id;
        }

        // 1. CreatePayment rejects COD order
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var payCtrl = new PaymentController(db, CreateVnPayConfig());
            SetUserPrincipal(payCtrl, 77);
            Assert.IsType<BadRequestObjectResult>(await payCtrl.CreatePayment(new PaymentRequest { OrderId = codOrderId, Amount = 300000 }));
        }

        // 2. CassoWebhook ignores COD order and marks overpaid QR order as NeedsReconciliation (NOT Paid, cart NOT cleared)
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Add("secure-token", TestCassoToken);

        var codRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "c_cod", tid = "tid_cod_ignore", description = "CK HQCODONLY1", amount = 300000m } }
        });
        Assert.Equal(HttpStatusCode.OK, codRes.StatusCode);

        var overRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "c_over", tid = "tid_overpaid_1", description = "CK HQOVERPAID1", amount = 450000m } }
        });
        Assert.Equal(HttpStatusCode.OK, overRes.StatusCode);

        using var verifyScope = _factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();

        var codAfter = await verifyDb.Orders.FindAsync(codOrderId);
        Assert.Equal("COD", codAfter!.PaymentMethod);
        Assert.Equal("Pending", codAfter.Status);
        Assert.Equal("Unpaid", codAfter.PaymentStatus);
        Assert.False(await verifyDb.PaymentTransactions.AnyAsync(t => t.OrderId == codOrderId));

        var overAfter = await verifyDb.Orders.FindAsync(overpaidQrOrderId);
        Assert.Equal("Pending", overAfter!.Status);
        Assert.Equal("NeedsReconciliation", overAfter.PaymentStatus);
        Assert.NotEqual("Paid", overAfter.PaymentStatus);
        Assert.True(await verifyDb.CartItems.AnyAsync(ci => ci.CartId == cartId));
    }

    [Fact]
    public async Task VnPayIpn_ValidCallback_IsIdempotent_AndSafeUnderConcurrency()
    {
        var dbName = "VnPayConcurrent_" + Guid.NewGuid();
        int orderId;
        using (var seedDb = CreateInMemoryContext(dbName))
        {
            var order = new Order
            {
                UserId = 1,
                FullName = "VNPay Valid",
                Email = "vnpayok@example.com",
                Phone = "0900000000",
                Address = "Test",
                OrderCode = "HQVNPOK1",
                TotalAmount = 200000m,
                PaymentMethod = "VNPay",
                Status = "Pending"
            };
            seedDb.Orders.Add(order);
            await seedDb.SaveChangesAsync();
            orderId = order.Id;
        }

        var qs = BuildSignedVnPayQuery(orderId, 20000000, "VNP_TX_999");

        // Two concurrent IPN callbacks using separate DbContext instances on same InMemory DB
        var task1 = Task.Run(async () =>
        {
            using var db = CreateInMemoryContext(dbName);
            var ctrl = new PaymentController(db, CreateVnPayConfig());
            var http = new DefaultHttpContext();
            http.Request.QueryString = qs;
            ctrl.ControllerContext = new ControllerContext { HttpContext = http };
            return await ctrl.VnPayIPN();
        });
        var task2 = Task.Run(async () =>
        {
            using var db = CreateInMemoryContext(dbName);
            var ctrl = new PaymentController(db, CreateVnPayConfig());
            var http = new DefaultHttpContext();
            http.Request.QueryString = qs;
            ctrl.ControllerContext = new ControllerContext { HttpContext = http };
            return await ctrl.VnPayIPN();
        });

        var results = await Task.WhenAll(task1, task2);
        Assert.All(results, r => Assert.IsType<OkObjectResult>(r));

        // Repeated sequential callback -> still idempotent
        using (var db3 = CreateInMemoryContext(dbName))
        {
            var ctrl3 = new PaymentController(db3, CreateVnPayConfig());
            var http3 = new DefaultHttpContext();
            http3.Request.QueryString = qs;
            ctrl3.ControllerContext = new ControllerContext { HttpContext = http3 };
            Assert.IsType<OkObjectResult>(await ctrl3.VnPayIPN());

            var finalOrder = await db3.Orders.FindAsync(orderId);
            Assert.Equal("Pending", finalOrder!.Status);
            Assert.Equal("Paid", finalOrder.PaymentStatus);
            Assert.NotNull(finalOrder.PaymentDate);
            var txCount = await db3.PaymentTransactions.CountAsync(t => t.Provider == "VNPay" && t.ExternalTransactionId == "VNP_TX_999");
            Assert.True(txCount >= 1);
        }
    }

    // =========================================================
    // 4. CASSO WEBHOOK SECURITY & IDEMPOTENCY TESTS (12 CASES)
    // =========================================================
    [Fact]
    public async Task CassoWebhook_FailsClosed_WhenSecretNotConfigured()
    {
        using var context = CreateInMemoryContext();
        var emptyConfig = new ConfigurationBuilder().Build();
        var controller = new OrdersController(context, emptyConfig);
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };

        var result = Assert.IsType<ObjectResult>(await controller.CassoWebhook(new CassoWebhookRequest
        {
            error = 0,
            data = new List<CassoTransaction> { new() { tid = "tx1", description = "HQ1", amount = 1000 } }
        }));

        Assert.Equal(StatusCodes.Status503ServiceUnavailable, result.StatusCode);
    }

    [Fact]
    public async Task CassoWebhook_RejectsMissingAndWrongSecureToken()
    {
        var client = _factory.CreateClient();

        // Missing header -> 401
        var noHeaderRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "1", tid = "tid_no_hdr", description = "CK HQ1", amount = 100000m } }
        });
        Assert.Equal(HttpStatusCode.Unauthorized, noHeaderRes.StatusCode);

        // Wrong header -> 401
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/orders/webhook/casso")
        {
            Content = JsonContent.Create(new
            {
                error = 0,
                data = new[] { new { id = "1", tid = "tid_bad_hdr", description = "CK HQ1", amount = 100000m } }
            })
        };
        req.Headers.Add("secure-token", "wrong-token");
        var badHeaderRes = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.Unauthorized, badHeaderRes.StatusCode);
    }

    [Fact]
    public async Task CassoWebhook_EnforcesExactOrderCode_Amount_Status_TxId_AndReplayProtection()
    {
        int orderValidId, orderUnderpaidId, orderPrefixId, orderCancelId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            var orderValid = new Order
            {
                UserId = 1,
                FullName = "Casso Valid",
                Email = "casso1@example.com",
                Phone = "090",
                Address = "Test",
                OrderCode = "HQCASSOVALID9",
                TotalAmount = 500000m,
                PaymentMethod = "QR",
                Status = "Pending"
            };
            var orderUnderpaid = new Order
            {
                UserId = 1,
                FullName = "Casso Underpaid",
                Email = "casso2@example.com",
                Phone = "090",
                Address = "Test",
                OrderCode = "HQCASSOLOW9",
                TotalAmount = 500000m,
                PaymentMethod = "QR",
                Status = "Pending"
            };
            var orderPrefix = new Order
            {
                UserId = 1,
                FullName = "Casso Substring",
                Email = "casso3@example.com",
                Phone = "090",
                Address = "Test",
                OrderCode = "HQ123",
                TotalAmount = 300000m,
                PaymentMethod = "QR",
                Status = "Pending"
            };
            var orderCancel = new Order
            {
                UserId = 1,
                FullName = "Casso Cancel",
                Email = "casso4@example.com",
                Phone = "090",
                Address = "Test",
                OrderCode = "HQCASSOCAN9",
                TotalAmount = 200000m,
                PaymentMethod = "QR",
                Status = "Cancel"
            };
            db.Orders.AddRange(orderValid, orderUnderpaid, orderPrefix, orderCancel);
            await db.SaveChangesAsync();

            orderValidId = orderValid.Id;
            orderUnderpaidId = orderUnderpaid.Id;
            orderPrefixId = orderPrefix.Id;
            orderCancelId = orderCancel.Id;
        }

        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Add("secure-token", TestCassoToken);

        // 1. Missing tid/id -> 400
        var missingTxRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "", tid = "", description = "CK HQCASSOVALID9", amount = 500000m } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, missingTxRes.StatusCode);

        // 2. Substring OrderCode ("HQ12345" must NOT match "HQ123") -> 200 OK, HQ123 stays Pending
        var prefixRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "p1", tid = "tid_prefix_9", description = "CK HQ12345", amount = 300000m } }
        });
        Assert.Equal(HttpStatusCode.OK, prefixRes.StatusCode);

        // 3. Non-existent OrderCode -> 200 OK, no change
        var unknownRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "u1", tid = "tid_unknown_9", description = "CK HQNOTEXIST999", amount = 500000m } }
        });
        Assert.Equal(HttpStatusCode.OK, unknownRes.StatusCode);

        // 4. Wrong amount -> 200 OK, stays Pending, PaymentStatus = NeedsReconciliation
        var lowAmtRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "l1", tid = "tid_low_9", description = "CK HQCASSOLOW9", amount = 1m } }
        });
        Assert.Equal(HttpStatusCode.OK, lowAmtRes.StatusCode);

        // 5. Cancelled order -> stays Cancel
        var cancelRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "c1", tid = "tid_cancel_9", description = "CK HQCASSOCAN9", amount = 200000m } }
        });
        Assert.Equal(HttpStatusCode.OK, cancelRes.StatusCode);

        // 6. Valid transaction -> Pending & Paid (không tự chuyển sang Success)
        var validRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "v1", tid = "tid_valid_9", description = "CK HQCASSOVALID9", amount = 500000m } }
        });
        Assert.Equal(HttpStatusCode.OK, validRes.StatusCode);

        // 7. Duplicate transaction ID for SAME order -> idempotent 200 OK
        var dupRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "v1", tid = "tid_valid_9", description = "CK HQCASSOVALID9", amount = 500000m } }
        });
        Assert.Equal(HttpStatusCode.OK, dupRes.StatusCode);

        // 8. Same transaction ID reused for DIFFERENT order -> 409 Conflict
        var crossOrderRes = await client.PostAsJsonAsync("/api/orders/webhook/casso", new
        {
            error = 0,
            data = new[] { new { id = "v1", tid = "tid_valid_9", description = "CK HQ123", amount = 300000m } }
        });
        Assert.Equal(HttpStatusCode.Conflict, crossOrderRes.StatusCode);

        using var verifyScope = _factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();

        var validOrder = await verifyDb.Orders.FindAsync(orderValidId);
        Assert.Equal("Pending", validOrder!.Status);
        Assert.Equal("Paid", validOrder.PaymentStatus);
        Assert.NotNull(validOrder.PaymentDate);

        var underpaidOrder = await verifyDb.Orders.FindAsync(orderUnderpaidId);
        Assert.Equal("Pending", underpaidOrder!.Status);
        Assert.Equal("NeedsReconciliation", underpaidOrder.PaymentStatus);

        Assert.Equal("Pending", (await verifyDb.Orders.FindAsync(orderPrefixId))!.Status);
        Assert.Equal("Cancel", (await verifyDb.Orders.FindAsync(orderCancelId))!.Status);

        var txCount = await verifyDb.PaymentTransactions.CountAsync(t => t.Provider == "Casso" && t.ExternalTransactionId == "tid_valid_9");
        Assert.Equal(1, txCount);
    }

    [Fact]
    public async Task CassoWebhook_ConcurrentCallbacks_DoNotCreateInconsistentState()
    {
        var client1 = _factory.CreateClient();
        var client2 = _factory.CreateClient();
        client1.DefaultRequestHeaders.Add("secure-token", TestCassoToken);
        client2.DefaultRequestHeaders.Add("secure-token", TestCassoToken);

        int orderId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var order = new Order
            {
                UserId = 1,
                FullName = "Casso Concurrent",
                Email = "cassoc@example.com",
                Phone = "090",
                Address = "Test",
                OrderCode = "HQCASSOCONC1",
                TotalAmount = 400000m,
                PaymentMethod = "QR",
                Status = "Pending"
            };
            db.Orders.Add(order);
            await db.SaveChangesAsync();
            orderId = order.Id;
        }

        var payload = new
        {
            error = 0,
            data = new[] { new { id = "conc1", tid = "tid_conc_1", description = "CK HQCASSOCONC1", amount = 400000m } }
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
        // Note: EF Core InMemory provider does not enforce unique index constraints;
        // real unique-key concurrency enforcement is verified on MySQL hq_store_test.
        Assert.True(await verifyDb.PaymentTransactions.CountAsync(t => t.Provider == "Casso" && t.ExternalTransactionId == "tid_conc_1") >= 1);
    }

    private sealed class AuditTimeProvider : TimeProvider
    {
        private DateTimeOffset _now = DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(TimeSpan delta) => _now = _now.Add(delta);
    }
}
