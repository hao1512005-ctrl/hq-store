using System.Text;
using HQ.Backend.Data;
using HQ.Backend.Models;
using HQ.Backend.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

if (!builder.Environment.IsEnvironment("Testing"))
{
    var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
    if (string.IsNullOrWhiteSpace(connectionString))
    {
        throw new InvalidOperationException(
            "Database connection is not configured. Set ConnectionStrings__DefaultConnection in the environment.");
    }

    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseMySql(connectionString, ServerVersion.AutoDetect(connectionString)));
}

var allowedOrigins = (builder.Configuration["Cors:AllowedOrigin"] ?? string.Empty)
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
var jwtSecret = builder.Configuration["Jwt:Secret"];
if (string.IsNullOrWhiteSpace(jwtSecret))
{
    jwtSecret = Environment.GetEnvironmentVariable("JWT_SECRET");
}
if (string.IsNullOrWhiteSpace(jwtSecret))
{
    throw new InvalidOperationException("JWT Secret is not configured. Set 'Jwt:Secret' in appsettings.Development.json or 'JWT_SECRET' environment variable.");
}

var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "HQ.Backend";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "HQ.Frontend";

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,
            ValidateAudience = true,
            ValidAudience = jwtAudience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddHostedService<UnpaidOrdersCleanupService>();
builder.Services.AddSingleton(new OtpChallengeStore<User>(TimeProvider.System));
builder.Services.AddSingleton(new OtpChallengeStore<string>(TimeProvider.System));
builder.Services.AddHttpClient<IOtpEmailSender, HttpOtpEmailSender>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll",
        policy =>
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
});

builder.Services.AddControllers();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

if (!app.Environment.IsEnvironment("Testing"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (db.Database.IsRelational())
    {
        try
        {
            db.Database.ExecuteSqlRaw(@"
                CREATE TABLE IF NOT EXISTS `notifications` (
                    `id` INT NOT NULL AUTO_INCREMENT,
                    `user_id` INT NOT NULL,
                    `order_id` INT NULL,
                    `title` VARCHAR(150) NOT NULL,
                    `message` VARCHAR(255) NOT NULL,
                    `is_read` TINYINT(1) NOT NULL DEFAULT 0,
                    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    KEY `idx_notifications_user_read_created` (`user_id`, `is_read`, `created_at`),
                    KEY `idx_notifications_order_id` (`order_id`),
                    CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
            ");
        }
        catch
        {
            db.Database.ExecuteSqlRaw(@"
                CREATE TABLE IF NOT EXISTS `notifications` (
                    `id` INT NOT NULL AUTO_INCREMENT,
                    `user_id` INT NOT NULL,
                    `order_id` INT NULL,
                    `title` VARCHAR(150) NOT NULL,
                    `message` VARCHAR(255) NOT NULL,
                    `is_read` TINYINT(1) NOT NULL DEFAULT 0,
                    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    KEY `idx_notifications_user_read_created` (`user_id`, `is_read`, `created_at`),
                    KEY `idx_notifications_order_id` (`order_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
            ");
        }

        try
        {
            var conn = db.Database.GetDbConnection();
            if (conn.State != System.Data.ConnectionState.Open)
            {
                conn.Open();
            }

            using var tableCmd = conn.CreateCommand();
            tableCmd.CommandText = @"
                SELECT COUNT(*)
                FROM INFORMATION_SCHEMA.TABLES
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'news';";
            var newsTableExists = Convert.ToInt32(tableCmd.ExecuteScalar() ?? 0) > 0;

            if (newsTableExists)
            {
                using var colCmd = conn.CreateCommand();
                colCmd.CommandText = @"
                    SELECT COUNT(*)
                    FROM INFORMATION_SCHEMA.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME = 'news'
                      AND COLUMN_NAME = 'is_published';";
                var colExists = Convert.ToInt32(colCmd.ExecuteScalar() ?? 0) > 0;

                if (!colExists)
                {
                    db.Database.ExecuteSqlRaw(@"
                        ALTER TABLE `news`
                        ADD COLUMN `is_published` TINYINT(1) NOT NULL DEFAULT 1;
                    ");
                }
            }

            var columnUpgradeQueries = new[]
            {
                (
                    CheckSql: "SELECT CHARACTER_MAXIMUM_LENGTH FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'image_url' AND DATA_TYPE = 'varchar';",
                    AlterSql: "ALTER TABLE `products` MODIFY COLUMN `image_url` TEXT NULL;"
                ),
                (
                    CheckSql: "SELECT CHARACTER_MAXIMUM_LENGTH FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'news' AND COLUMN_NAME = 'img_url' AND DATA_TYPE = 'varchar';",
                    AlterSql: "ALTER TABLE `news` MODIFY COLUMN `img_url` TEXT NULL;"
                )
            };

            foreach (var item in columnUpgradeQueries)
            {
                using var lenCmd = conn.CreateCommand();
                lenCmd.CommandText = item.CheckSql;
                var lenObj = lenCmd.ExecuteScalar();
                if (lenObj != null && lenObj != DBNull.Value && Convert.ToInt64(lenObj) < 2000)
                {
#pragma warning disable EF1002
                    db.Database.ExecuteSqlRaw(item.AlterSql);
#pragma warning restore EF1002
                }
            }

            using var reviewRatingTypeCmd = conn.CreateCommand();
            reviewRatingTypeCmd.CommandText = @"
                SELECT COUNT(*)
                FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'reviews'
                  AND COLUMN_NAME = 'rating'
                  AND DATA_TYPE = 'tinyint';";
            if (Convert.ToInt32(reviewRatingTypeCmd.ExecuteScalar() ?? 0) > 0)
            {
                db.Database.ExecuteSqlRaw(@"
                    ALTER TABLE `reviews`
                    MODIFY COLUMN `rating` INT NULL;
                ");
            }

            using var ordersTableCmd = conn.CreateCommand();
            ordersTableCmd.CommandText = @"
                SELECT COUNT(*)
                FROM INFORMATION_SCHEMA.TABLES
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'orders';";
            var ordersTableExists = Convert.ToInt32(ordersTableCmd.ExecuteScalar() ?? 0) > 0;

            if (ordersTableExists)
            {
                using var cartDeductedCmd = conn.CreateCommand();
                cartDeductedCmd.CommandText = @"
                    SELECT COUNT(*)
                    FROM INFORMATION_SCHEMA.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME = 'orders'
                      AND COLUMN_NAME = 'cart_deducted';";
                if (Convert.ToInt32(cartDeductedCmd.ExecuteScalar() ?? 0) == 0)
                {
                    db.Database.ExecuteSqlRaw(@"
                        ALTER TABLE `orders`
                        ADD COLUMN `cart_deducted` TINYINT(1) NOT NULL DEFAULT 0;
                    ");
                }

                using var promoCodeColCmd = conn.CreateCommand();
                promoCodeColCmd.CommandText = @"
                    SELECT COUNT(*)
                    FROM INFORMATION_SCHEMA.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME = 'orders'
                      AND COLUMN_NAME = 'promo_code';";
                if (Convert.ToInt32(promoCodeColCmd.ExecuteScalar() ?? 0) == 0)
                {
                    db.Database.ExecuteSqlRaw(@"
                        ALTER TABLE `orders`
                        ADD COLUMN `promo_code` VARCHAR(50) NULL;
                    ");
                }
            }
        }
        catch
        {
            // Ignore schema helper failures on unsupported relational providers
        }
    }
}

app.UseSwagger();
app.UseSwaggerUI();

if (app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

app.UseRouting();

app.UseCors("AllowAll");

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();

public partial class Program { }