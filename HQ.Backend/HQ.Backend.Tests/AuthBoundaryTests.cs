using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace HQ.Backend.Tests;

public class AuthBoundaryTests
{
    [Fact]
    public async Task ProfileResponseDoesNotExposePasswordHash()
    {
        await using var context = CreateContext();
        var user = new User
        {
            Email = "customer@example.com",
            Password = "test-hash",
            FullName = "Customer",
            Role = "Customer",
            Status = true
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        var controller = new UsersController(context);
        SetPrincipal(controller, user.Id, "Customer");

        var result = await controller.UpdateInfo(user.Id, new UpdateInfoRequest
        {
            FullName = "Updated Customer",
            Phone = "0000000000",
            Address = "Test address"
        });

        var responseJson = JsonSerializer.Serialize(Assert.IsType<OkObjectResult>(result).Value);
        Assert.False(responseJson.Contains("password", StringComparison.OrdinalIgnoreCase));
        Assert.False(responseJson.Contains("test-hash", StringComparison.Ordinal));
    }

    [Fact]
    public async Task CustomerCannotReadOrMutateAnotherUsersWishlist()
    {
        await using var context = CreateContext();
        var controller = new WishlistController(context);
        SetPrincipal(controller, 1, "Customer");

        Assert.IsType<ForbidResult>(await controller.GetWishlist(2));
        Assert.IsType<ForbidResult>(await controller.AddToWishlist(new WishlistRequest
        {
            UserId = 2,
            VariantId = 42
        }));
        Assert.IsType<ForbidResult>(await controller.RemoveFromWishlist(2, 42));
    }

    [Fact]
    public void DirectRegistrationEndpointRequiresOtpFlow()
    {
        using var context = CreateContext();
        var controller = new AuthController(
            context,
            new ConfigurationBuilder().Build(),
            new HQ.Backend.Services.OtpChallengeStore<User>(TimeProvider.System));

        Assert.IsType<BadRequestObjectResult>(controller.Register());
    }

    [Fact]
    public async Task LoginIssuesJwtWithDatabaseRole()
    {
        await using var context = CreateContext();
        context.Users.Add(new User
        {
            Email = "admin@example.com",
            Password = BCrypt.Net.BCrypt.HashPassword("test-only-password"),
            FullName = "Test Admin",
            Role = "Admin",
            Status = true
        });
        await context.SaveChangesAsync();

        var controller = new AuthController(context, CreateJwtConfiguration(), new HQ.Backend.Services.OtpChallengeStore<User>(TimeProvider.System));
        var result = Assert.IsType<OkObjectResult>(await controller.Login(new LoginRequest
        {
            Email = "admin@example.com",
            Password = "test-only-password"
        }));
        var token = (string)result.Value!.GetType().GetProperty("token")!.GetValue(result.Value)!;
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(token);

        Assert.Contains(jwt.Claims, claim => claim.Type == ClaimTypes.Role && claim.Value == "Admin");
    }

    [Fact]
    public async Task GoogleLoginFailsClosedWhenClientIdIsNotConfigured()
    {
        using var context = CreateContext();
        var controller = new AuthController(
            context,
            new ConfigurationBuilder().Build(),
            new HQ.Backend.Services.OtpChallengeStore<User>(TimeProvider.System));

        var result = Assert.IsType<ObjectResult>(await controller.GoogleLogin(new GoogleLoginRequest
        {
            Token = "not-a-real-google-token"
        }));

        Assert.Equal(StatusCodes.Status503ServiceUnavailable, result.StatusCode);
    }

    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static IConfiguration CreateJwtConfiguration() =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Secret"] = "test-only-secret-for-unit-tests-not-production-123456789",
                ["Jwt:Issuer"] = "test-issuer",
                ["Jwt:Audience"] = "test-audience"
            })
            .Build();

    private static void SetPrincipal(ControllerBase controller, int userId, string role)
    {
        var identity = new ClaimsIdentity(
            new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role)
            },
            "unit-test");
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) }
        };
    }
}
