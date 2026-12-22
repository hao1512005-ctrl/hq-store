using System.Text.Json;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace HQ.Backend.Tests;

public class CatalogAndChatbotTests
{
    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("CatalogChatbot_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new AppDbContext(options);
    }

    [Fact]
    public async Task GetPromotions_ActiveOnlyTrue_HidesExpiredAndInactiveAndFormatsDisplayFields()
    {
        using var context = CreateInMemoryContext();
        var now = DateTime.Now;

        context.Promotions.AddRange(
            new Promotion
            {
                Code = "EXPIRED",
                Description = "Hết hạn",
                DiscountValue = 30000,
                DiscountType = "Fixed",
                StartDate = now.AddDays(-20),
                EndDate = now.AddDays(-1),
                Status = 1
            },
            new Promotion
            {
                Code = "INACTIVE",
                Description = "Đang tạm dừng",
                DiscountValue = 15,
                DiscountType = "Percentage",
                StartDate = now.AddDays(-5),
                EndDate = now.AddDays(5),
                Status = 0
            },
            new Promotion
            {
                Code = "FIXED30K",
                Description = "Giảm 30k",
                DiscountValue = 30000,
                DiscountType = "Fixed",
                StartDate = now.AddDays(-1),
                EndDate = now.AddDays(10),
                Status = 1
            },
            new Promotion
            {
                Code = "SALE10",
                Description = "Giảm 10%",
                DiscountValue = 10,
                DiscountType = "Percentage",
                StartDate = now.AddDays(-1),
                EndDate = now.AddDays(10),
                Status = 1
            }
        );
        await context.SaveChangesAsync();

        var controller = new PromotionsController(context);

        var activeResult = Assert.IsType<OkObjectResult>(await controller.GetPromotions(activeOnly: true));
        var activeJson = JsonDocument.Parse(JsonSerializer.Serialize(activeResult.Value));
        var activeItems = activeJson.RootElement.EnumerateArray().ToList();

        Assert.Equal(2, activeItems.Count);
        Assert.DoesNotContain(activeItems, item => item.GetProperty("Code").GetString() == "EXPIRED");
        Assert.DoesNotContain(activeItems, item => item.GetProperty("Code").GetString() == "INACTIVE");

        var sale10 = activeItems.Single(item => item.GetProperty("Code").GetString() == "SALE10");
        Assert.Equal("10%", sale10.GetProperty("DiscountText").GetString());
        Assert.Matches(@"^\d{2}/\d{2}/\d{4}$", sale10.GetProperty("EndDate").GetString()!);

        var fixed30 = activeItems.Single(item => item.GetProperty("Code").GetString() == "FIXED30K");
        Assert.Equal("30.000đ", fixed30.GetProperty("DiscountText").GetString());

        var adminResult = Assert.IsType<OkObjectResult>(await controller.GetPromotions(activeOnly: false));
        var adminItems = JsonSerializer.Deserialize<List<Promotion>>(JsonSerializer.Serialize(adminResult.Value))!;
        Assert.Equal(4, adminItems.Count);
    }

    [Fact]
    public void ChatbotController_LoadTrainingData_FindsCopiedControllersDataTxt()
    {
        var loaded = ChatbotController.LoadTrainingData(AppContext.BaseDirectory);

        Assert.False(string.IsNullOrWhiteSpace(loaded));
        Assert.Contains("H&Q Store", loaded, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void ChatbotController_UsesSupportedGeminiModelByDefault()
    {
        var url = ChatbotController.GetGeminiUrl("test-key");
        Assert.Contains("/models/gemini-3.5-flash-lite:generateContent", url);
    }
}
