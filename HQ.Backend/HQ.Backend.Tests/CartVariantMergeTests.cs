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
using Xunit;

namespace HQ.Backend.Tests;

public class CartVariantMergeTests
{
    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("CartMerge_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    private static CartController CreateControllerForUser(AppDbContext context, int userId)
    {
        var controller = new CartController(context);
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
    public async Task ChangeCartItemVariant_UpdatesVariantInPlace_WhenNoDuplicateExists()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "AirSense Blazer", CategoryId = 1 });
        context.ProductVariants.AddRange(
            new ProductVariant { Id = 10, ProductId = 1, Color = "Đen", Size = "M", Price = 450000, StockQuantity = 5, Sku = "SKU-10" },
            new ProductVariant { Id = 11, ProductId = 1, Color = "Xanh Navy", Size = "L", Price = 450000, StockQuantity = 5, Sku = "SKU-11" }
        );
        context.Carts.Add(new Cart { Id = 1, UserId = 99 });
        context.CartItems.Add(new CartItem { Id = 100, CartId = 1, VariantId = 10, Quantity = 2 });
        await context.SaveChangesAsync();

        var controller = CreateControllerForUser(context, 99);
        var res = await controller.ChangeCartItemVariant(100, new ChangeCartVariantRequest { NewVariantId = 11 });

        var ok = Assert.IsType<OkObjectResult>(res);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(ok.Value));
        Assert.False(doc.RootElement.GetProperty("merged").GetBoolean());
        Assert.Equal(11, doc.RootElement.GetProperty("variantId").GetInt32());

        var itemInDb = await context.CartItems.FindAsync(100);
        Assert.NotNull(itemInDb);
        Assert.Equal(11, itemInDb!.VariantId);
        Assert.Equal(2, itemInDb.Quantity);
    }

    [Fact]
    public async Task ChangeCartItemVariant_MergesAndSumsQuantity_WhenTargetVariantAlreadyInCart()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "AirSense Blazer", CategoryId = 1 });
        context.ProductVariants.AddRange(
            new ProductVariant { Id = 10, ProductId = 1, Color = "Đen", Size = "M", Price = 450000, StockQuantity = 10, Sku = "SKU-10" },
            new ProductVariant { Id = 11, ProductId = 1, Color = "Xanh Navy", Size = "L", Price = 450000, StockQuantity = 10, Sku = "SKU-11" }
        );
        context.Carts.Add(new Cart { Id = 1, UserId = 99 });
        context.CartItems.AddRange(
            new CartItem { Id = 100, CartId = 1, VariantId = 10, Quantity = 2 },
            new CartItem { Id = 101, CartId = 1, VariantId = 11, Quantity = 3 }
        );
        await context.SaveChangesAsync();

        var controller = CreateControllerForUser(context, 99);
        var res = await controller.ChangeCartItemVariant(100, new ChangeCartVariantRequest { NewVariantId = 11 });

        var ok = Assert.IsType<OkObjectResult>(res);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(ok.Value));
        Assert.True(doc.RootElement.GetProperty("merged").GetBoolean());
        Assert.Equal(101, doc.RootElement.GetProperty("targetCartItemId").GetInt32());
        Assert.Equal(5, doc.RootElement.GetProperty("quantity").GetInt32());

        Assert.Null(await context.CartItems.FindAsync(100));
        var mergedItem = await context.CartItems.FindAsync(101);
        Assert.NotNull(mergedItem);
        Assert.Equal(5, mergedItem!.Quantity);
    }

    [Fact]
    public async Task ChangeCartItemVariant_ReturnsBadRequest_WhenMergedQuantityExceedsStock()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "AirSense Blazer", CategoryId = 1 });
        context.ProductVariants.AddRange(
            new ProductVariant { Id = 10, ProductId = 1, Color = "Đen", Size = "M", Price = 450000, StockQuantity = 10, Sku = "SKU-10" },
            new ProductVariant { Id = 11, ProductId = 1, Color = "Xanh Navy", Size = "L", Price = 450000, StockQuantity = 4, Sku = "SKU-11" }
        );
        context.Carts.Add(new Cart { Id = 1, UserId = 99 });
        context.CartItems.AddRange(
            new CartItem { Id = 100, CartId = 1, VariantId = 10, Quantity = 2 },
            new CartItem { Id = 101, CartId = 1, VariantId = 11, Quantity = 3 }
        );
        await context.SaveChangesAsync();

        var controller = CreateControllerForUser(context, 99);
        var res = await controller.ChangeCartItemVariant(100, new ChangeCartVariantRequest { NewVariantId = 11 });

        Assert.IsType<BadRequestObjectResult>(res);
        Assert.Equal(2, (await context.CartItems.FindAsync(100))!.Quantity);
        Assert.Equal(3, (await context.CartItems.FindAsync(101))!.Quantity);
    }
}
