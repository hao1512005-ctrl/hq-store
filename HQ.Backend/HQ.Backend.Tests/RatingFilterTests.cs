using System.Text.Json;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace HQ.Backend.Tests;

public class RatingFilterTests
{
    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("RatingFilter_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    private static List<int> ExtractIds(IActionResult actionResult)
    {
        var ok = Assert.IsType<OkObjectResult>(actionResult);
        var json = JsonSerializer.Serialize(ok.Value);
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.EnumerateArray()
            .Select(el => el.GetProperty("Id").GetInt32())
            .ToList();
    }

    private static List<(int Id, int Rating)> ExtractIdAndRatings(IActionResult actionResult)
    {
        var ok = Assert.IsType<OkObjectResult>(actionResult);
        var json = JsonSerializer.Serialize(ok.Value);
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.EnumerateArray()
            .Select(el => (el.GetProperty("Id").GetInt32(), el.GetProperty("Rating").GetInt32()))
            .ToList();
    }

    [Fact]
    public async Task GetProducts_FiltersByExactRoundedStarRating_WithoutMergingHigherStars()
    {
        using var context = CreateInMemoryContext();

        context.Users.Add(new User { Id = 1, FullName = "Tester", Email = "test@example.com", Password = "x" });
        context.Products.AddRange(
            new Product { Id = 1, Name = "P1 One Star", CategoryId = 1 },
            new Product { Id = 2, Name = "P2 Two Stars", CategoryId = 1 },
            new Product { Id = 3, Name = "P3 Three Stars", CategoryId = 1 },
            new Product { Id = 4, Name = "P4 Four Stars (4.0)", CategoryId = 1 },
            new Product { Id = 5, Name = "P5 Five Stars (4.5)", CategoryId = 1 },
            new Product { Id = 6, Name = "P6 Five Stars (5.0)", CategoryId = 1 },
            new Product { Id = 7, Name = "P7 Unrated", CategoryId = 1 }
        );
        context.Reviews.AddRange(
            new Review { Id = 1, UserId = 1, ProductId = 1, Rating = 1 },
            new Review { Id = 2, UserId = 1, ProductId = 2, Rating = 2 },
            new Review { Id = 3, UserId = 1, ProductId = 3, Rating = 3 },
            new Review { Id = 4, UserId = 1, ProductId = 4, Rating = 4 },
            new Review { Id = 5, UserId = 1, ProductId = 5, Rating = 4 },
            new Review { Id = 6, UserId = 1, ProductId = 5, Rating = 5 }, // avg 4.5 -> 5
            new Review { Id = 7, UserId = 1, ProductId = 6, Rating = 5 }
        );
        await context.SaveChangesAsync();

        var controller = new ProductsController(context);

        Assert.Equal(7, ExtractIds(await controller.GetProducts(null)).Count);
        Assert.Equal(new[] { 5, 6 }, ExtractIds(await controller.GetProducts(null, null, 5)).OrderBy(id => id));
        Assert.Equal(new[] { 4 }, ExtractIds(await controller.GetProducts(null, null, 4)));
        Assert.Equal(new[] { 3 }, ExtractIds(await controller.GetProducts(null, null, 3)));
        Assert.Equal(new[] { 2 }, ExtractIds(await controller.GetProducts(null, null, 2)));
        Assert.Equal(new[] { 1 }, ExtractIds(await controller.GetProducts(null, null, 1)));

        // Category filter + exact rating filter compose together
        Assert.Equal(new[] { 4 }, ExtractIds(await controller.GetProducts(1, "Four", 4)));
    }

    [Fact]
    public async Task ReviewsController_GetByRating_ReturnsExactStarReviewsOnly()
    {
        using var context = CreateInMemoryContext();

        context.Users.Add(new User { Id = 1, FullName = "Reviewer", Email = "r@example.com", Password = "x" });
        context.Reviews.AddRange(
            new Review { Id = 1, UserId = 1, ProductId = 1, Rating = 3 },
            new Review { Id = 2, UserId = 1, ProductId = 1, Rating = 4 },
            new Review { Id = 3, UserId = 1, ProductId = 1, Rating = 5 }
        );
        await context.SaveChangesAsync();

        var controller = new ReviewsController(context);

        var fourStarReviews = ExtractIdAndRatings(await controller.GetByRating(4));
        Assert.Equal(new[] { (2, 4) }, fourStarReviews);

        var fiveStarReviews = ExtractIdAndRatings(await controller.GetByRating(5));
        Assert.Equal(new[] { (3, 5) }, fiveStarReviews);

        var allReviews = ExtractIdAndRatings(await controller.GetAll());
        Assert.Equal(new[] { (1, 3), (2, 4), (3, 5) }, allReviews.OrderBy(r => r.Id));
    }
}
