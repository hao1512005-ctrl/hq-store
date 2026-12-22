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

public class NotificationsTests
{
    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("Notifications_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    private static NotificationsController CreateNotificationsController(AppDbContext context, int? userId)
    {
        var controller = new NotificationsController(context);
        var identity = userId.HasValue
            ? new ClaimsIdentity(
                new[]
                {
                    new Claim(ClaimTypes.NameIdentifier, userId.Value.ToString()),
                    new Claim(ClaimTypes.Role, "Customer")
                },
                "TestAuth"
            )
            : new ClaimsIdentity();

        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
        return controller;
    }

    private static OrdersController CreateOrdersController(AppDbContext context, int userId, string role = "Customer")
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection().Build();
        var controller = new OrdersController(context, configuration);
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role)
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
    public async Task GetMyNotifications_ReturnsUnauthorized_WhenClaimMissing()
    {
        using var context = CreateInMemoryContext();
        var controller = CreateNotificationsController(context, null);

        var result = await controller.GetMyNotifications();

        Assert.IsType<UnauthorizedObjectResult>(result);
    }

    [Fact]
    public async Task GetMyNotifications_ReturnsOnlyCurrentUserNotifications_OrderedNewestFirst()
    {
        using var context = CreateInMemoryContext();
        var now = DateTime.UtcNow;
        context.Notifications.AddRange(
            new Notification
            {
                Id = 1,
                UserId = 10,
                OrderId = 101,
                Title = "Đơn hàng mới",
                Message = "Đơn hàng #HQ001 đã được tạo.",
                IsRead = false,
                CreatedAt = now.AddMinutes(-10)
            },
            new Notification
            {
                Id = 2,
                UserId = 10,
                OrderId = 101,
                Title = "Thanh toán thành công",
                Message = "Đơn hàng #HQ001 đã thanh toán thành công.",
                IsRead = true,
                CreatedAt = now.AddMinutes(-2)
            },
            new Notification
            {
                Id = 3,
                UserId = 20,
                OrderId = 202,
                Title = "Đơn hàng mới",
                Message = "Thông báo của người dùng khác.",
                IsRead = false,
                CreatedAt = now
            }
        );
        await context.SaveChangesAsync();

        var controller = CreateNotificationsController(context, 10);
        var result = await controller.GetMyNotifications();

        var ok = Assert.IsType<OkObjectResult>(result);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(ok.Value));
        Assert.Equal(1, doc.RootElement.GetProperty("unreadCount").GetInt32());
        var list = doc.RootElement.GetProperty("notifications");
        Assert.Equal(2, list.GetArrayLength());
        Assert.Equal(2, list[0].GetProperty("id").GetInt32());
        Assert.Equal(1, list[1].GetProperty("id").GetInt32());
    }

    [Fact]
    public async Task MarkAsRead_PreventsIdorForOtherUserNotification()
    {
        using var context = CreateInMemoryContext();
        context.Notifications.Add(new Notification
        {
            Id = 55,
            UserId = 10,
            OrderId = 101,
            Title = "Đơn hàng mới",
            Message = "Đơn hàng #HQ055 đã được tạo.",
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();

        var attackerController = CreateNotificationsController(context, 99);
        var result = await attackerController.MarkAsRead(55);

        Assert.IsType<ForbidResult>(result);
        var persisted = await context.Notifications.FindAsync(55);
        Assert.NotNull(persisted);
        Assert.False(persisted!.IsRead);
    }

    [Fact]
    public async Task MarkAsRead_And_MarkAllAsRead_UpdateOnlyCurrentUser()
    {
        using var context = CreateInMemoryContext();
        var now = DateTime.UtcNow;
        context.Notifications.AddRange(
            new Notification { Id = 1, UserId = 10, OrderId = 1, Title = "T1", Message = "M1", IsRead = false, CreatedAt = now },
            new Notification { Id = 2, UserId = 10, OrderId = 2, Title = "T2", Message = "M2", IsRead = false, CreatedAt = now },
            new Notification { Id = 3, UserId = 20, OrderId = 3, Title = "T3", Message = "M3", IsRead = false, CreatedAt = now }
        );
        await context.SaveChangesAsync();

        var controller = CreateNotificationsController(context, 10);

        var singleResult = await controller.MarkAsRead(1);
        var singleOk = Assert.IsType<OkObjectResult>(singleResult);
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(singleOk.Value)))
        {
            Assert.True(doc.RootElement.GetProperty("isRead").GetBoolean());
            Assert.Equal(1, doc.RootElement.GetProperty("unreadCount").GetInt32());
        }

        var allResult = await controller.MarkAllAsRead();
        var allOk = Assert.IsType<OkObjectResult>(allResult);
        using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(allOk.Value)))
        {
            Assert.Equal(1, doc.RootElement.GetProperty("updatedCount").GetInt32());
            Assert.Equal(0, doc.RootElement.GetProperty("unreadCount").GetInt32());
        }

        Assert.False((await context.Notifications.FindAsync(3))!.IsRead);
    }

    [Fact]
    public async Task OrderLifecycle_CreatesNotificationsForOrderCreateCodPaymentAndStatusChanges()
    {
        using var context = CreateInMemoryContext();
        context.Products.Add(new Product { Id = 1, Name = "Áo Blazer Đen", CategoryId = 1 });
        context.ProductVariants.Add(new ProductVariant
        {
            Id = 5,
            ProductId = 1,
            Color = "Đen",
            Size = "M",
            Price = 500000,
            StockQuantity = 10,
            Sku = "BLZ-M"
        });
        await context.SaveChangesAsync();

        var customerOrdersController = CreateOrdersController(context, 12, "Customer");
        var createRes = await customerOrdersController.CreateOrder(new CreateOrderRequest
        {
            UserId = 12,
            FullName = "Nguyễn Văn A",
            Email = "test@example.com",
            Phone = "0901234567",
            Address = "Hà Nội",
            PaymentMethod = "COD",
            Items = new List<OrderItemRequest>
            {
                new() { VariantId = 5, Quantity = 1 }
            }
        });

        var createOk = Assert.IsType<OkObjectResult>(createRes);
        using var createDoc = JsonDocument.Parse(JsonSerializer.Serialize(createOk.Value));
        int orderId = createDoc.RootElement.GetProperty("id").GetInt32();
        string orderCode = createDoc.RootElement.GetProperty("orderCode").GetString()!;

        var adminOrdersController = CreateOrdersController(context, 1, "Admin");
        Assert.IsType<OkObjectResult>(await adminOrdersController.UpdateOrderStatus(orderId, new UpdateOrderStatusRequest { Status = "Shipping" }));
        Assert.IsType<OkObjectResult>(await adminOrdersController.ConfirmCodPayment(orderId));
        Assert.IsType<OkObjectResult>(await adminOrdersController.UpdateOrderStatus(orderId, new UpdateOrderStatusRequest { Status = "Success" }));

        var notifications = await context.Notifications
            .Where(n => n.UserId == 12 && n.OrderId == orderId)
            .OrderBy(n => n.Id)
            .ToListAsync();

        Assert.Equal(4, notifications.Count);
        Assert.Contains($"#{orderCode}", notifications[0].Message);
        Assert.Equal("Đơn hàng mới", notifications[0].Title);
        Assert.Equal("Đơn hàng đang giao", notifications[1].Title);
        Assert.Equal("Thanh toán thành công", notifications[2].Title);
        Assert.Equal("Đơn hàng hoàn thành", notifications[3].Title);
    }
}
