using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using HQ.Backend.Data;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Xunit;

namespace HQ.Backend.Tests;

public class CustomWebApplicationFactory : WebApplicationFactory<Program>
{
    private readonly string _dbName = "HQStoreIntegration_" + Guid.NewGuid();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Jwt:Secret", "integration-test-only-secret-key-at-least-32-bytes!");
        builder.UseSetting("Jwt:Issuer", "HQ.Backend.Tests");
        builder.UseSetting("Jwt:Audience", "HQ.Frontend.Tests");
        builder.UseSetting("Jwt:ExpireMinutes", "60");
        builder.UseSetting("Casso:SecureToken", "test-casso-secure-token-123456");

        builder.ConfigureServices(services =>
        {
            services.AddDbContext<AppDbContext>(options =>
                options.UseInMemoryDatabase(_dbName)
                    .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning)));

            var hostedServices = services
                .Where(d => d.ServiceType == typeof(IHostedService))
                .ToList();
            foreach (var descriptor in hostedServices)
            {
                services.Remove(descriptor);
            }
        });
    }
}

public class IntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public IntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private async Task<(int customerId, int otherCustomerId, int adminId, int variantId)> SeedTestDataAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var customerEmail = $"customer_{Guid.NewGuid():N}@example.com";
        var otherEmail = $"other_{Guid.NewGuid():N}@example.com";
        var adminEmail = $"admin_{Guid.NewGuid():N}@example.com";

        var customer = new User
        {
            Email = customerEmail,
            Password = BCrypt.Net.BCrypt.HashPassword("TestPass123!"),
            FullName = "Integration Customer",
            Role = "Customer",
            Status = true
        };
        var otherCustomer = new User
        {
            Email = otherEmail,
            Password = BCrypt.Net.BCrypt.HashPassword("TestPass123!"),
            FullName = "Other Customer",
            Role = "Customer",
            Status = true
        };
        var admin = new User
        {
            Email = adminEmail,
            Password = BCrypt.Net.BCrypt.HashPassword("AdminPass123!"),
            FullName = "Integration Admin",
            Role = "Admin",
            Status = true
        };

        db.Users.AddRange(customer, otherCustomer, admin);

        var product = new Product
        {
            Name = "Test Jacket",
            BrandText = "H&Q",
            Description = "Test description",
            ImageUrl = "https://example.com/jacket.jpg"
        };
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var variant = new ProductVariant
        {
            ProductId = product.Id,
            Size = "L",
            Color = "Black",
            Price = 500000m,
            StockQuantity = 10,
            Sku = "TEST-JKT-L"
        };
        db.ProductVariants.Add(variant);
        await db.SaveChangesAsync();

        return (customer.Id, otherCustomer.Id, admin.Id, variant.Id);
    }

    private async Task<string> LoginAndGetTokenAsync(HttpClient client, string email, string password)
    {
        var response = await client.PostAsJsonAsync("/api/auth/login", new
        {
            Email = email,
            Password = password
        });
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("token").GetString()!;
    }

    [Fact]
    public async Task Login_IssuesJwtAndDoesNotExposePasswordHash()
    {
        var (customerId, _, _, _) = await SeedTestDataAsync();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var customer = await db.Users.FindAsync(customerId);

        var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new
        {
            Email = customer!.Email,
            Password = "TestPass123!"
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var rawJson = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("password", rawJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(customer.Password, rawJson, StringComparison.Ordinal);

        var json = JsonDocument.Parse(rawJson).RootElement;
        var token = json.GetProperty("token").GetString();
        Assert.False(string.IsNullOrWhiteSpace(token));

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var ordersResponse = await client.GetAsync($"/api/orders/user/{customerId}");
        Assert.Equal(HttpStatusCode.OK, ordersResponse.StatusCode);
    }

    [Fact]
    public async Task RoleAuthorization_RejectsCustomerOnAdminEndpointAndAllowsAdmin()
    {
        var (customerId, _, adminId, _) = await SeedTestDataAsync();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var customer = await db.Users.FindAsync(customerId);
        var admin = await db.Users.FindAsync(adminId);

        var client = _factory.CreateClient();

        // Unauthenticated -> 401
        var unauthRes = await client.GetAsync("/api/orders/admin/all");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthRes.StatusCode);

        // Customer -> 403
        var customerToken = await LoginAndGetTokenAsync(client, customer!.Email, "TestPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", customerToken);
        var customerRes = await client.GetAsync("/api/orders/admin/all");
        Assert.Equal(HttpStatusCode.Forbidden, customerRes.StatusCode);

        // Admin -> 200
        var adminToken = await LoginAndGetTokenAsync(client, admin!.Email, "AdminPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var adminRes = await client.GetAsync("/api/orders/admin/all");
        Assert.Equal(HttpStatusCode.OK, adminRes.StatusCode);
    }

    [Fact]
    public async Task Wishlist_EnforcesOwnershipOverHttp()
    {
        var (customerId, otherCustomerId, _, _) = await SeedTestDataAsync();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var customer = await db.Users.FindAsync(customerId);

        var client = _factory.CreateClient();

        // Unauthenticated -> 401
        var unauthRes = await client.GetAsync($"/api/wishlist/{customerId}");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthRes.StatusCode);

        // Authenticated as customerId, accessing otherCustomerId -> 403 Forbidden
        var token = await LoginAndGetTokenAsync(client, customer!.Email, "TestPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var otherGet = await client.GetAsync($"/api/wishlist/{otherCustomerId}");
        Assert.Equal(HttpStatusCode.Forbidden, otherGet.StatusCode);

        var otherPost = await client.PostAsJsonAsync("/api/wishlist", new
        {
            UserId = otherCustomerId,
            VariantId = 1
        });
        Assert.Equal(HttpStatusCode.Forbidden, otherPost.StatusCode);

        // Accessing own wishlist passes auth/ownership gate (not 401 or 403)
        var ownGet = await client.GetAsync($"/api/wishlist/{customerId}");
        Assert.NotEqual(HttpStatusCode.Unauthorized, ownGet.StatusCode);
        Assert.NotEqual(HttpStatusCode.Forbidden, ownGet.StatusCode);
    }

    [Fact]
    public async Task Cart_RejectsUnauthenticatedAndAllowsAuthenticatedAddAndGet()
    {
        var (customerId, _, _, variantId) = await SeedTestDataAsync();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var customer = await db.Users.FindAsync(customerId);

        var client = _factory.CreateClient();

        // Unauthenticated -> 401
        var unauthAdd = await client.PostAsJsonAsync("/api/cart/add", new
        {
            UserId = customerId,
            VariantId = variantId,
            Quantity = 1
        });
        Assert.Equal(HttpStatusCode.Unauthorized, unauthAdd.StatusCode);

        var unauthGet = await client.GetAsync($"/api/cart/{customerId}");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthGet.StatusCode);

        // Authenticated -> 200 OK & item persisted in cart
        var token = await LoginAndGetTokenAsync(client, customer!.Email, "TestPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var addRes = await client.PostAsJsonAsync("/api/cart/add", new
        {
            UserId = customerId,
            VariantId = variantId,
            Quantity = 2
        });
        Assert.Equal(HttpStatusCode.OK, addRes.StatusCode);

        var getRes = await client.GetAsync($"/api/cart/{customerId}");
        Assert.Equal(HttpStatusCode.OK, getRes.StatusCode);
        var cartJson = await getRes.Content.ReadFromJsonAsync<JsonElement>();
        var items = cartJson.GetProperty("items");
        Assert.Equal(1, items.GetArrayLength());
        Assert.Equal(2, items[0].GetProperty("quantity").GetInt32());
    }

    [Fact]
    public async Task ProfileUpdate_DoesNotExposePasswordHashOverHttp()
    {
        var (customerId, _, _, _) = await SeedTestDataAsync();
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var customer = await db.Users.FindAsync(customerId);

        var client = _factory.CreateClient();
        var token = await LoginAndGetTokenAsync(client, customer!.Email, "TestPass123!");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var updateRes = await client.PutAsJsonAsync($"/api/users/{customerId}/info", new
        {
            FullName = "Updated Integration Name",
            Phone = "0909000111",
            Address = "123 Test St"
        });
        Assert.Equal(HttpStatusCode.OK, updateRes.StatusCode);

        var rawJson = await updateRes.Content.ReadAsStringAsync();
        Assert.DoesNotContain("password", rawJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(customer.Password, rawJson, StringComparison.Ordinal);
    }
}
