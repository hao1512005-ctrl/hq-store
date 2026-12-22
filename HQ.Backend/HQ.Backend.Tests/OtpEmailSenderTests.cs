using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using HQ.Backend.Controllers;
using HQ.Backend.Data;
using HQ.Backend.Models;
using HQ.Backend.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace HQ.Backend.Tests;

public class OtpEmailSenderTests
{
    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, Task<HttpResponseMessage>> _handler;

        public HttpRequestMessage? LastRequest { get; private set; }
        public string? LastBody { get; private set; }

        public StubHttpMessageHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> handler)
        {
            _handler = handler;
        }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            LastRequest = request;
            LastBody = request.Content != null
                ? await request.Content.ReadAsStringAsync(cancellationToken)
                : null;
            return await _handler(request);
        }
    }

    private static AppDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("OtpSender_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new AppDbContext(options);
    }

    [Fact]
    public async Task SendOtpAsync_PrefersResendWhenConfigured_AndSendsExpectedPayload()
    {
        var handler = new StubHttpMessageHandler(_ =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"id\":\"re_123\"}", Encoding.UTF8, "application/json")
            }));

        using var httpClient = new HttpClient(handler);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Resend:ApiKey"] = "re_test_key_only",
                ["Resend:FromEmail"] = "H&Q Store <noreply@nguyenhao151.id.vn>",
                ["Brevo:ApiKey"] = "xkeysib-fallback"
            })
            .Build();

        var sender = new HttpOtpEmailSender(httpClient, config);
        var sent = await sender.SendOtpAsync("customer@example.com", "OTP Test", "123456", "Đăng ký tài khoản");

        Assert.True(sent);
        Assert.NotNull(handler.LastRequest);
        Assert.Equal("https://api.resend.com/emails", handler.LastRequest!.RequestUri!.ToString());
        Assert.Equal("Bearer", handler.LastRequest.Headers.Authorization?.Scheme);
        Assert.Equal("re_test_key_only", handler.LastRequest.Headers.Authorization?.Parameter);

        using var json = JsonDocument.Parse(handler.LastBody!);
        Assert.Equal("H&Q Store <noreply@nguyenhao151.id.vn>", json.RootElement.GetProperty("from").GetString());
        Assert.Equal("customer@example.com", json.RootElement.GetProperty("to")[0].GetString());
        Assert.Equal("OTP Test", json.RootElement.GetProperty("subject").GetString());
        Assert.Contains("123456", json.RootElement.GetProperty("html").GetString());
    }

    [Fact]
    public async Task SendOtpAsync_ReturnsFalse_WhenResendReturnsErrorStatus()
    {
        var handler = new StubHttpMessageHandler(_ =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.Forbidden)
            {
                Content = new StringContent("{\"message\":\"Domain not verified\"}", Encoding.UTF8, "application/json")
            }));

        using var httpClient = new HttpClient(handler);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Resend:ApiKey"] = "re_test_key_only"
            })
            .Build();

        var sender = new HttpOtpEmailSender(httpClient, config);
        var sent = await sender.SendOtpAsync("customer@example.com", "OTP Test", "123456", "Đặt lại mật khẩu");

        Assert.False(sent);
    }

    [Fact]
    public async Task AuthAndPasswordResetControllers_ReturnOk_WhenInjectedSenderSucceeds()
    {
        var handler = new StubHttpMessageHandler(_ =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"id\":\"re_456\"}", Encoding.UTF8, "application/json")
            }));

        using var httpClient = new HttpClient(handler);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Resend:ApiKey"] = "re_test_key_only"
            })
            .Build();
        var sender = new HttpOtpEmailSender(httpClient, config);

        using var context = CreateInMemoryContext();
        context.Users.Add(new User
        {
            Email = "existing_user@example.com",
            Password = BCrypt.Net.BCrypt.HashPassword("Secret123!"),
            FullName = "Existing User",
            AuthProvider = "local",
            Status = true
        });
        await context.SaveChangesAsync();

        var authController = new AuthController(
            context,
            config,
            new OtpChallengeStore<User>(TimeProvider.System),
            sender);
        var registerResult = await authController.SendRegisterOtp(new User
        {
            Email = "new_user@example.com",
            FullName = "New User",
            Password = "Password123!"
        });
        Assert.IsType<OkObjectResult>(registerResult);

        var resetController = new PasswordResetController(
            context,
            config,
            new OtpChallengeStore<string>(TimeProvider.System),
            sender);
        var resetResult = await resetController.ForgotPassword(new PasswordResetController.ForgotPasswordDto
        {
            Email = "existing_user@example.com"
        });
        Assert.IsType<OkObjectResult>(resetResult);
    }
}
