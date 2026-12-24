using System.Text.Encodings.Web;
using System.Text.Json;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace HQ.Backend.Tests;

public class NewsPublishTests
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("NewsPublishTests_" + Guid.NewGuid())
            .Options;
        return new AppDbContext(options);
    }

    [Fact]
    public async Task HiddenNewsIsExcludedFromPublicEndpointsButVisibleToAdmin()
    {
        await using var context = CreateContext();
        context.News.AddRange(
            new News
            {
                Id = 1,
                Category = "Phong cách",
                Title = "Bài viết công khai",
                Description = "Mô tả bài viết công khai",
                Content = "Nội dung chi tiết công khai",
                PublishDate = new DateTime(2026, 6, 25),
                IsPublished = true,
            },
            new News
            {
                Id = 2,
                Category = "Ẩn riêng",
                Title = "Bài viết tạm ẩn",
                Description = "Mô tả bài viết tạm ẩn",
                Content = "Nội dung chi tiết tạm ẩn",
                PublishDate = new DateTime(2026, 6, 25),
                IsPublished = false,
            }
        );
        await context.SaveChangesAsync();

        var controller = new NewsController(context);

        var publicList = JsonSerializer.Serialize(
            Assert.IsType<OkObjectResult>(await controller.GetNews()).Value,
            JsonOptions
        );
        Assert.Contains("Bài viết công khai", publicList);
        Assert.DoesNotContain("Bài viết tạm ẩn", publicList);

        var publicCategories = JsonSerializer.Serialize(
            Assert.IsType<OkObjectResult>(await controller.GetNewsCategories()).Value,
            JsonOptions
        );
        Assert.Contains("Phong cách", publicCategories);
        Assert.DoesNotContain("Ẩn riêng", publicCategories);

        var publicTitles = JsonSerializer.Serialize(
            Assert.IsType<OkObjectResult>(await controller.GetNewsTitles()).Value,
            JsonOptions
        );
        Assert.Contains("Bài viết công khai", publicTitles);
        Assert.DoesNotContain("Bài viết tạm ẩn", publicTitles);

        Assert.IsType<NotFoundObjectResult>(await controller.GetNewsById(2));
        Assert.IsType<OkObjectResult>(await controller.GetNewsById(1));

        var adminList = JsonSerializer.Serialize(
            Assert.IsType<OkObjectResult>(await controller.GetAllNewsForAdmin()).Value,
            JsonOptions
        );
        Assert.Contains("Bài viết công khai", adminList);
        Assert.Contains("Bài viết tạm ẩn", adminList);
    }

    [Fact]
    public async Task UpdateNewsPersistsIsPublishedToggleAndControlsPublicVisibility()
    {
        await using var context = CreateContext();
        context.News.Add(new News
        {
            Id = 10,
            Category = "Phong cách",
            Title = "Cách bảo quản quần áo Linen",
            Description = "Mẹo giặt và là ủi đồ Linen",
            Content = "Nội dung chi tiết bảo quản Linen",
            PublishDate = new DateTime(2026, 6, 25),
            IsPublished = true,
        });
        await context.SaveChangesAsync();

        var controller = new NewsController(context);

        var hideResult = await controller.UpdateNews(
            10,
            new UpdateNewsRequest
            {
                Title = "Cách bảo quản quần áo Linen",
                Category = "Phong cách",
                Description = "Mẹo giặt và là ủi đồ Linen",
                Content = "Nội dung chi tiết bảo quản Linen",
                PublishDate = new DateTime(2026, 6, 25),
                IsPublished = false,
            }
        );

        var hideJson = JsonSerializer.Serialize(
            Assert.IsType<OkObjectResult>(hideResult).Value,
            JsonOptions
        );
        Assert.Contains("\"isPublished\":false", hideJson);

        var hiddenEntity = await context.News.FindAsync(10);
        Assert.NotNull(hiddenEntity);
        Assert.False(hiddenEntity!.IsPublished);

        Assert.IsType<NotFoundObjectResult>(await controller.GetNewsById(10));

        var publicAfterHide = JsonSerializer.Serialize(
            Assert.IsType<OkObjectResult>(await controller.GetNews()).Value,
            JsonOptions
        );
        Assert.DoesNotContain("Cách bảo quản quần áo Linen", publicAfterHide);

        var adminAfterHide = JsonSerializer.Serialize(
            Assert.IsType<OkObjectResult>(await controller.GetAllNewsForAdmin()).Value,
            JsonOptions
        );
        Assert.Contains("\"IsPublished\":false", adminAfterHide);

        var publishResult = await controller.UpdateNews(
            10,
            new UpdateNewsRequest
            {
                Title = "Cách bảo quản quần áo Linen",
                Category = "Phong cách",
                Description = "Mẹo giặt và là ủi đồ Linen",
                Content = "Nội dung chi tiết bảo quản Linen",
                PublishDate = new DateTime(2026, 6, 25),
                IsPublished = true,
            }
        );
        Assert.IsType<OkObjectResult>(publishResult);
        Assert.IsType<OkObjectResult>(await controller.GetNewsById(10));
    }
}
