using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace HQ.Backend.Tests;

public class WelcomePromoTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public WelcomePromoTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("WelcomePromo_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    private static void SetUser(ControllerBase controller, int userId, string role = "Customer")
    {
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role)
            },
            "welcome-test");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
    }

    [Fact]
    public async Task Welcome2026_Applies50kOnFirstOrder_ThenDisappearsAndRejectsSecondOrder()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "AirSense Tee", CategoryId = 1 });
        context.ProductVariants.Add(new ProductVariant
        {
            Id = 10,
            ProductId = 1,
            Color = "Đen",
            Size = "M",
            Price = 300_000m,
            StockQuantity = 10,
            Sku = "TEE-M"
        });
        context.Promotions.AddRange(
            new Promotion
            {
                Id = 1,
                Code = "WELCOME2026",
                Description = "Giảm 50k cho đơn hàng đầu tiên",
                DiscountType = "FixedAmount",
                DiscountValue = 50_000m,
                Status = 1,
                StartDate = DateTime.Now.AddDays(-1),
                EndDate = DateTime.Now.AddDays(30)
            },
            new Promotion
            {
                Id = 2,
                Code = "TET",
                Description = "Giảm 10%",
                DiscountType = "Percentage",
                DiscountValue = 10m,
                Status = 1,
                StartDate = DateTime.Now.AddDays(-1),
                EndDate = DateTime.Now.AddDays(30)
            }
        );
        await context.SaveChangesAsync();

        var promosCtrl = new PromotionsController(context);
        SetUser(promosCtrl, 77);

        // 1. Before first order: WELCOME2026 is visible and validates successfully
        var initialPromos = Assert.IsType<OkObjectResult>(await promosCtrl.GetPromotions(activeOnly: true));
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(initialPromos.Value)))
        {
            var codes = doc.RootElement.EnumerateArray().Select(x => x.GetProperty("Code").GetString()).ToList();
            Assert.Contains("WELCOME2026", codes);
            Assert.Contains("TET", codes);
        }
        Assert.IsType<OkObjectResult>(await promosCtrl.ValidatePromotion("welcome2026"));

        // 2. Place first order with WELCOME2026 -> 300k - 50k + 30k ship = 280k
        var ordersCtrl = new OrdersController(context, new ConfigurationBuilder().Build());
        SetUser(ordersCtrl, 77);
        var order1Res = await ordersCtrl.CreateOrder(new CreateOrderRequest
        {
            UserId = 77,
            FullName = "First Buyer",
            Email = "first@example.com",
            Phone = "0901234567",
            Address = "Hà Nội",
            PromoCode = "WELCOME2026",
            PaymentMethod = "COD",
            Items = new List<OrderItemRequest> { new() { VariantId = 10, Quantity = 1 } }
        });

        var ok1 = Assert.IsType<OkObjectResult>(order1Res);
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(ok1.Value)))
        {
            Assert.Equal(50_000m, doc.RootElement.GetProperty("discountAmount").GetDecimal());
            Assert.Equal(280_000m, doc.RootElement.GetProperty("totalAmount").GetDecimal());
        }

        // 3. After first order: WELCOME2026 disappears from active list for this account
        var afterPromos = Assert.IsType<OkObjectResult>(await promosCtrl.GetPromotions(activeOnly: true));
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(afterPromos.Value)))
        {
            var codes = doc.RootElement.EnumerateArray().Select(x => x.GetProperty("Code").GetString()).ToList();
            Assert.DoesNotContain("WELCOME2026", codes);
            Assert.Contains("TET", codes);
        }

        // 4. Validate and second order with WELCOME2026 are both rejected
        Assert.IsType<BadRequestObjectResult>(await promosCtrl.ValidatePromotion("WELCOME2026"));
        var order2Res = await ordersCtrl.CreateOrder(new CreateOrderRequest
        {
            UserId = 77,
            FullName = "First Buyer",
            Email = "first@example.com",
            Phone = "0901234567",
            Address = "Hà Nội",
            PromoCode = "WELCOME2026",
            PaymentMethod = "COD",
            Items = new List<OrderItemRequest> { new() { VariantId = 10, Quantity = 1 } }
        });
        Assert.IsType<BadRequestObjectResult>(order2Res);
    }

    [Fact]
    public async Task Welcome2026_IsRestoredIfFirstOrderIsCancelled_AndStillVisibleToAdminAndOtherAccounts()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "Linen Polo", CategoryId = 1 });
        context.ProductVariants.Add(new ProductVariant
        {
            Id = 20,
            ProductId = 1,
            Color = "Trắng",
            Size = "L",
            Price = 300_000m,
            StockQuantity = 10,
            Sku = "POLO-L"
        });
        context.Promotions.Add(new Promotion
        {
            Id = 1,
            Code = "WELCOME2026",
            Description = "Giảm 50k cho đơn hàng đầu tiên",
            DiscountType = "FixedAmount",
            DiscountValue = 50_000m,
            Status = 1,
            StartDate = DateTime.Now.AddDays(-1),
            EndDate = DateTime.Now.AddDays(30)
        });
        await context.SaveChangesAsync();

        var ordersCtrl = new OrdersController(context, new ConfigurationBuilder().Build());
        SetUser(ordersCtrl, 88);
        var createRes = Assert.IsType<OkObjectResult>(await ordersCtrl.CreateOrder(new CreateOrderRequest
        {
            UserId = 88,
            FullName = "Cancel Buyer",
            Email = "cancel@example.com",
            Phone = "0901234567",
            Address = "Hà Nội",
            PromoCode = "WELCOME2026",
            PaymentMethod = "COD",
            Items = new List<OrderItemRequest> { new() { VariantId = 20, Quantity = 1 } }
        }));

        int orderId;
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(createRes.Value)))
        {
            orderId = doc.RootElement.GetProperty("id").GetInt32();
        }

        var promosCtrl = new PromotionsController(context);
        // Other account (user 89) still sees WELCOME2026
        SetUser(promosCtrl, 89);
        var otherUserPromos = Assert.IsType<OkObjectResult>(await promosCtrl.GetPromotions(activeOnly: true));
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(otherUserPromos.Value)))
        {
            Assert.Contains("WELCOME2026", doc.RootElement.EnumerateArray().Select(x => x.GetProperty("Code").GetString()));
        }

        // Admin endpoint (activeOnly=false) still shows WELCOME2026
        var adminPromos = Assert.IsType<OkObjectResult>(await promosCtrl.GetPromotions(activeOnly: false));
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(adminPromos.Value)))
        {
            Assert.Contains("WELCOME2026", doc.RootElement.EnumerateArray().Select(x => x.GetProperty("Code").GetString()));
        }

        // User 88 cancels pending order -> eligibility restored
        SetUser(ordersCtrl, 88);
        Assert.IsType<OkObjectResult>(await ordersCtrl.CancelOrderByUser(orderId));

        SetUser(promosCtrl, 88);
        var afterCancelPromos = Assert.IsType<OkObjectResult>(await promosCtrl.GetPromotions(activeOnly: true));
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(afterCancelPromos.Value)))
        {
            Assert.Contains("WELCOME2026", doc.RootElement.EnumerateArray().Select(x => x.GetProperty("Code").GetString()));
        }
    }

    [Fact]
    public async Task Welcome2026_HttpFlow_HidesUsedVoucherAfterFirstOrderViaJwt()
    {
        int userId, variantId;
        string userEmail;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            userEmail = $"welcome_{Guid.NewGuid():N}@example.com";
            var user = new User
            {
                Email = userEmail,
                Password = BCrypt.Net.BCrypt.HashPassword("TestPass123!"),
                FullName = "Welcome HTTP User",
                Role = "Customer",
                Status = true
            };
            var product = new Product { Name = "HTTP Jacket", ImageUrl = "https://example.com/j.jpg" };
            db.Users.Add(user);
            db.Products.Add(product);
            await db.SaveChangesAsync();

            var variant = new ProductVariant
            {
                ProductId = product.Id,
                Color = "Black",
                Size = "L",
                Price = 600_000m,
                StockQuantity = 5,
                Sku = "HTTP-J-L"
            };
            db.ProductVariants.Add(variant);

            if (!await db.Promotions.AnyAsync(p => p.Code == "WELCOME2026"))
            {
                db.Promotions.Add(new Promotion
                {
                    Code = "WELCOME2026",
                    Description = "Giảm 50k cho đơn hàng đầu tiên",
                    DiscountType = "FixedAmount",
                    DiscountValue = 50_000m,
                    Status = 1,
                    StartDate = DateTime.Now.AddDays(-1),
                    EndDate = DateTime.Now.AddDays(30)
                });
            }
            await db.SaveChangesAsync();

            userId = user.Id;
            variantId = variant.Id;
        }

        var client = _factory.CreateClient();
        var loginRes = await client.PostAsJsonAsync("/api/auth/login", new { Email = userEmail, Password = "TestPass123!" });
        loginRes.EnsureSuccessStatusCode();
        var token = (await loginRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var beforeRes = await client.GetFromJsonAsync<JsonElement>("/api/Promotions?activeOnly=true");
        Assert.Contains("WELCOME2026", beforeRes.EnumerateArray().Select(x => x.GetProperty("code").GetString()));

        var createRes = await client.PostAsJsonAsync("/api/orders/create", new
        {
            UserId = userId,
            FullName = "Welcome HTTP User",
            Email = userEmail,
            Phone = "0901234567",
            Address = "Hà Nội",
            PromoCode = "WELCOME2026",
            PaymentMethod = "COD",
            Items = new[] { new { VariantId = variantId, Quantity = 1 } }
        });
        Assert.Equal(HttpStatusCode.OK, createRes.StatusCode);
        var orderJson = await createRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(50_000m, orderJson.GetProperty("discountAmount").GetDecimal());
        Assert.Equal(550_000m, orderJson.GetProperty("totalAmount").GetDecimal());

        var afterRes = await client.GetFromJsonAsync<JsonElement>("/api/Promotions?activeOnly=true");
        Assert.DoesNotContain("WELCOME2026", afterRes.EnumerateArray().Select(x => x.GetProperty("code").GetString()));

        var validateSecond = await client.GetAsync("/api/Promotions/validate/WELCOME2026");
        Assert.Equal(HttpStatusCode.BadRequest, validateSecond.StatusCode);
    }
}
