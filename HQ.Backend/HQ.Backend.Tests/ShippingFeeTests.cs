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
using Xunit;

namespace HQ.Backend.Tests;

public class ShippingFeeTests
{
    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("Shipping_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    private static OrdersController CreateCustomerOrdersController(AppDbContext context, int userId = 15)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection().Build();
        var controller = new OrdersController(context, configuration);
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, "Customer")
            },
            "TestAuth"
        );
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
        return controller;
    }

    [Fact]
    public async Task CreateOrder_AddsFlat30kShippingFee_WhenSubtotalBelow500k()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "Áo Thun", CategoryId = 1 });
        context.ProductVariants.Add(new ProductVariant
        {
            Id = 10,
            ProductId = 1,
            Color = "Trắng",
            Size = "M",
            Price = 250_000m,
            StockQuantity = 10,
            Sku = "AT-M"
        });
        await context.SaveChangesAsync();

        var controller = CreateCustomerOrdersController(context);
        var res = await controller.CreateOrder(new CreateOrderRequest
        {
            UserId = 15,
            FullName = "Nguyễn Văn A",
            Email = "a@example.com",
            Phone = "0901234567",
            Address = "Hà Nội",
            PaymentMethod = "COD",
            Items = new List<OrderItemRequest>
            {
                new() { VariantId = 10, Quantity = 1 }
            }
        });

        var ok = Assert.IsType<OkObjectResult>(res);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(ok.Value));
        Assert.Equal(30_000m, doc.RootElement.GetProperty("shippingFee").GetDecimal());
        Assert.Equal(280_000m, doc.RootElement.GetProperty("totalAmount").GetDecimal());
    }

    [Fact]
    public async Task CreateOrder_AppliesFreeShipping_WhenSubtotalIs500kOrMore()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "Áo Sơ Mi", CategoryId = 1 });
        context.ProductVariants.Add(new ProductVariant
        {
            Id = 11,
            ProductId = 1,
            Color = "Đen",
            Size = "L",
            Price = 250_000m,
            StockQuantity = 10,
            Sku = "ASM-L"
        });
        await context.SaveChangesAsync();

        var controller = CreateCustomerOrdersController(context);
        var res = await controller.CreateOrder(new CreateOrderRequest
        {
            UserId = 15,
            FullName = "Nguyễn Văn B",
            Email = "b@example.com",
            Phone = "0901234567",
            Address = "TP.HCM",
            PaymentMethod = "QR",
            Items = new List<OrderItemRequest>
            {
                new() { VariantId = 11, Quantity = 2 }
            }
        });

        var ok = Assert.IsType<OkObjectResult>(res);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(ok.Value));
        Assert.Equal(0m, doc.RootElement.GetProperty("shippingFee").GetDecimal());
        Assert.Equal(500_000m, doc.RootElement.GetProperty("totalAmount").GetDecimal());
    }

    [Fact]
    public async Task CreateOrder_Keeps30kShipping_WhenVoucherAppliedToUnder500kOrder()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "Quần Shorts", CategoryId = 1 });
        context.ProductVariants.Add(new ProductVariant
        {
            Id = 12,
            ProductId = 1,
            Color = "Be",
            Size = "M",
            Price = 300_000m,
            StockQuantity = 5,
            Sku = "QS-M"
        });
        context.Promotions.Add(new Promotion
        {
            Id = 1,
            Code = "GIAM50K",
            Description = "Giảm 50k",
            DiscountType = "FixedAmount",
            DiscountValue = 50_000m,
            Status = 1,
            StartDate = DateTime.Now.AddDays(-1),
            EndDate = DateTime.Now.AddDays(5)
        });
        await context.SaveChangesAsync();

        var controller = CreateCustomerOrdersController(context);
        var res = await controller.CreateOrder(new CreateOrderRequest
        {
            UserId = 15,
            FullName = "Nguyễn Văn C",
            Email = "c@example.com",
            Phone = "0901234567",
            Address = "Đà Nẵng",
            PromoCode = "GIAM50K",
            PaymentMethod = "COD",
            Items = new List<OrderItemRequest>
            {
                new() { VariantId = 12, Quantity = 1 }
            }
        });

        var ok = Assert.IsType<OkObjectResult>(res);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(ok.Value));
        Assert.Equal(30_000m, doc.RootElement.GetProperty("shippingFee").GetDecimal());
        Assert.Equal(280_000m, doc.RootElement.GetProperty("totalAmount").GetDecimal());
    }
}
