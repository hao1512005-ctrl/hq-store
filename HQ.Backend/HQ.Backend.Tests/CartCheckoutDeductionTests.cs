using System.Security.Claims;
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

public class CartCheckoutDeductionTests
{
    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("CartDeduction_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    private static OrdersController CreateCustomerOrdersController(AppDbContext context, int userId, string role = "Customer")
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Casso:SecureToken"] = "test-casso-token"
            })
            .Build();
        var controller = new OrdersController(context, configuration);
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role)
            },
            "test-auth");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
        return controller;
    }

    [Theory]
    [InlineData("COD")]
    [InlineData("QR")]
    [InlineData("VNPay")]
    public async Task CreateOrder_RemovesCartItem_WhenPurchasedAllQuantity(string paymentMethod)
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "AirSense Jacket", CategoryId = 1 });
        context.ProductVariants.AddRange(
            new ProductVariant { Id = 10, ProductId = 1, Color = "Đen", Size = "L", Price = 450000m, StockQuantity = 5, Sku = "SKU-10" },
            new ProductVariant { Id = 11, ProductId = 1, Color = "Be", Size = "M", Price = 450000m, StockQuantity = 5, Sku = "SKU-11" }
        );
        var cart = new Cart { Id = 1, UserId = 42 };
        context.Carts.Add(cart);
        context.CartItems.AddRange(
            new CartItem { Id = 100, CartId = 1, VariantId = 10, Quantity = 1 },
            new CartItem { Id = 101, CartId = 1, VariantId = 11, Quantity = 2 }
        );
        await context.SaveChangesAsync();

        var controller = CreateCustomerOrdersController(context, 42);
        var result = await controller.CreateOrder(new CreateOrderRequest
        {
            UserId = 42,
            FullName = "Nguyễn Test",
            Email = "test@example.com",
            Phone = "0901234567",
            Address = "Hà Nội",
            PaymentMethod = paymentMethod,
            Items = new List<OrderItemRequest> { new() { VariantId = 10, Quantity = 1 } }
        });

        Assert.IsType<OkObjectResult>(result);
        Assert.False(await context.CartItems.AnyAsync(ci => ci.CartId == 1 && ci.VariantId == 10));
        var untouched = await context.CartItems.FirstOrDefaultAsync(ci => ci.CartId == 1 && ci.VariantId == 11);
        Assert.NotNull(untouched);
        Assert.Equal(2, untouched!.Quantity);
    }

    [Fact]
    public async Task CreateOrder_SubtracksPurchasedQuantity_WhenCartHasMoreItems_AndDoesNotDoubleDeductLater()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "Linen Shirt", CategoryId = 1 });
        context.ProductVariants.Add(new ProductVariant
        {
            Id = 20,
            ProductId = 1,
            Color = "Trắng",
            Size = "L",
            Price = 300000m,
            StockQuantity = 10,
            Sku = "SKU-20"
        });
        var cart = new Cart { Id = 2, UserId = 55 };
        context.Carts.Add(cart);
        context.CartItems.Add(new CartItem { Id = 200, CartId = 2, VariantId = 20, Quantity = 3 });
        await context.SaveChangesAsync();

        var customerCtrl = CreateCustomerOrdersController(context, 55);
        var createRes = await customerCtrl.CreateOrder(new CreateOrderRequest
        {
            UserId = 55,
            FullName = "Khách Hàng",
            Email = "kh@example.com",
            Phone = "0901234567",
            Address = "Hà Nội",
            PaymentMethod = "QR",
            Items = new List<OrderItemRequest> { new() { VariantId = 20, Quantity = 1 } }
        });

        Assert.IsType<OkObjectResult>(createRes);
        var cartItemAfterCreate = await context.CartItems.FirstOrDefaultAsync(ci => ci.CartId == 2 && ci.VariantId == 20);
        Assert.NotNull(cartItemAfterCreate);
        Assert.Equal(2, cartItemAfterCreate!.Quantity);

        var order = await context.Orders.FirstAsync(o => o.UserId == 55);
        Assert.True(order.CartDeducted);

        // Even when Admin later marks order Success, cart must NOT deduct a second time (stays 2)
        var adminCtrl = CreateCustomerOrdersController(context, 1, "Admin");
        Assert.IsType<OkObjectResult>(await adminCtrl.UpdateOrderStatus(order.Id, new UpdateOrderStatusRequest { Status = "Success" }));

        var cartItemAfterSuccess = await context.CartItems.FirstOrDefaultAsync(ci => ci.CartId == 2 && ci.VariantId == 20);
        Assert.NotNull(cartItemAfterSuccess);
        Assert.Equal(2, cartItemAfterSuccess!.Quantity);
    }
}
