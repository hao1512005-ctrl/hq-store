using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Mail;
using System.Security.Claims;
using System.Text;
using BCrypt.Net;
using Google.Apis.Auth;
using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Models;
using HQ.Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration; // Đảm bảo có namespace này
using Microsoft.IdentityModel.Tokens;

namespace HQ.Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _configuration; // Khai báo IConfiguration để đọc biến môi trường
        private readonly OtpChallengeStore<User> _registerOtpStorage;

        public class VerifyRegisterOtpDto { public string Email { get; set; } public string Otp { get; set; } }

        // Inject IConfiguration vào Constructor
        public AuthController(
            AppDbContext context,
            IConfiguration configuration,
            OtpChallengeStore<User> registerOtpStorage)
        { 
            _context = context; 
            _configuration = configuration;
            _registerOtpStorage = registerOtpStorage;
        }

        [HttpPost("register")]
        public IActionResult Register()
        {
            return BadRequest(new { message = "Vui lòng đăng ký bằng luồng xác minh OTP." });
        }

        [HttpPost("send-register-otp")]
        public async Task<IActionResult> SendRegisterOtp([FromBody] User user)
        {
            if (user == null ||
                string.IsNullOrWhiteSpace(user.Email) ||
                !new EmailAddressAttribute().IsValid(user.Email) ||
                string.IsNullOrWhiteSpace(user.Password) ||
                user.Password.Length < 6 ||
                string.IsNullOrWhiteSpace(user.FullName))
            {
                return BadRequest(new { message = "Vui lòng cung cấp email hợp lệ, họ tên và mật khẩu ít nhất 6 ký tự." });
            }

            var email = user.Email.Trim();
            if (await _context.Users.AnyAsync(u => u.Email == email))
                return BadRequest(new { message = "Email đã được sử dụng!" });

            var pendingUser = new User
            {
                Email = email,
                Password = BCrypt.Net.BCrypt.HashPassword(user.Password),
                FullName = user.FullName.Trim(),
                CreatedAt = DateTime.UtcNow,
                Status = true,
                Role = "Customer",
                AuthProvider = "local"
            };

            var issue = _registerOtpStorage.Issue(
                email,
                pendingUser,
                TimeSpan.FromMinutes(5),
                TimeSpan.FromSeconds(60));

            if (issue.Status == OtpIssueStatus.Cooldown)
            {
                return StatusCode(StatusCodes.Status429TooManyRequests, new { message = "Vui lòng chờ trước khi yêu cầu mã OTP mới." });
            }

            bool isSent = await SendEmailAsync(email, "[H&Q Store] Mã OTP Xác Thực Đăng Ký Tài Khoản", issue.Code!);
            if (isSent) 
            {
                return Ok(new { message = "Mã OTP đã được gửi thật qua API Brevo!" });
            }

            _registerOtpStorage.Remove(email);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Dịch vụ gửi email chưa được cấu hình hoặc đang lỗi." });
        }

        [HttpPost("verify-register-otp")]
        public async Task<IActionResult> VerifyRegisterOtp([FromBody] VerifyRegisterOtpDto request)
        {
            if (request == null || string.IsNullOrWhiteSpace(request.Email))
            {
                return BadRequest(new { message = "Email và mã OTP là bắt buộc." });
            }

            var email = request.Email.Trim();

            // Check if email already exists in database (account already created)
            if (await _context.Users.AnyAsync(u => u.Email == email))
            {
                _registerOtpStorage.Remove(email);
                return BadRequest(new { message = "Tài khoản này đã tồn tại. Vui lòng đăng nhập!" });
            }

            var status = _registerOtpStorage.Validate(email, request.Otp, true, out var pendingUser);
            if (status != OtpValidationStatus.Valid || pendingUser == null)
            {
                return status switch
                {
                    OtpValidationStatus.Expired => BadRequest(new { message = "Mã OTP đã hết hạn. Vui lòng gửi mã mới." }),
                    OtpValidationStatus.AttemptsExceeded => StatusCode(StatusCodes.Status429TooManyRequests, new { message = "Mã OTP đã bị hủy do nhập sai quá nhiều lần." }),
                    OtpValidationStatus.NotFound => BadRequest(new { message = "OTP không tồn tại. Vui lòng gửi mã mới." }),
                    _ => BadRequest(new { message = "Mã OTP không hợp lệ." })
                };
            }

            _context.Users.Add(pendingUser);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Đăng ký thành công!" });
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] Models.LoginRequest request)
        {
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == request.Email);

            if (user == null || !BCrypt.Net.BCrypt.Verify(request.Password, user.Password))
            {
                return Unauthorized(new { message = "Email hoặc mật khẩu không chính xác!" });
            }

            if (!user.Status)
            {
                return BadRequest(new { message = "Tài khoản của bạn đã bị khóa!" });
            }
            if (string.IsNullOrEmpty(user.Role))
            {
                user.Role = "Customer"; 
                _context.Users.Update(user);
                await _context.SaveChangesAsync();
            }

            var userRole = user.Role ?? "Customer";
            var token = GenerateJwtToken(user);

            return Ok(new
            {
                message = "Đăng nhập thành công!",
                token = token,
                user = new
                {
                    id = user.Id,
                    email = user.Email,
                    full_name = user.FullName,
                    role = userRole,
                    avatar = user.AvatarUrl,
                    address = user.Address,
                    phone = user.Phone
                }
            });
        }

        [HttpPost("google-login")]
        public async Task<IActionResult> GoogleLogin([FromBody] GoogleLoginRequest request)
        {
            try
            {
                if (request == null || string.IsNullOrWhiteSpace(request.Token))
                {
                    return BadRequest(new { message = "Google credential là bắt buộc." });
                }

                var googleClientId = _configuration["Google:ClientId"];
                if (string.IsNullOrWhiteSpace(googleClientId))
                {
                    return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Đăng nhập Google chưa được cấu hình." });
                }

                var settings = new GoogleJsonWebSignature.ValidationSettings()
                {
                    Audience = new List<string> { googleClientId }
                };
                var payload = await GoogleJsonWebSignature.ValidateAsync(request.Token, settings);
                if (!payload.EmailVerified)
                {
                    return Unauthorized(new { message = "Email Google chưa được xác minh." });
                }

                var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == payload.Email);
                if (user == null)
                {
                    user = new User
                    {
                        Email = payload.Email,
                        FullName = payload.Name,
                        Password = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString()),
                        Role = "Customer",
                        AuthProvider = "google",
                        GoogleId = payload.Subject,
                        AvatarUrl = payload.Picture,
                        Status = true,
                        CreatedAt = DateTime.Now
                    };

                    _context.Users.Add(user);
                    await _context.SaveChangesAsync();
                }
                else if (!user.Status)
                {
                    return Unauthorized(new { message = "Tài khoản của bạn đã bị khóa." });
                }
                else if (string.IsNullOrEmpty(user.Role))
                {
                    user.Role = "Customer";
                    _context.Users.Update(user);
                    await _context.SaveChangesAsync();
                }

                return Ok(new
                {
                    message = "Đăng nhập Google thành công",
                    token = GenerateJwtToken(user),
                    user = new
                    {
                        id = user.Id,
                        email = user.Email,
                        full_name = user.FullName,
                        role = user.Role ?? "Customer",
                        avatar = user.AvatarUrl,
                        address = user.Address,
                        phone = user.Phone
                    }
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Google Login Error]: {ex.Message}");
                return BadRequest(new { message = "Xác thực Google thất bại." });
            }
        }

        [Authorize(Roles = "Admin")]
        [HttpGet("verify-admin/{id}")]
        public async Task<IActionResult> VerifyAdmin(int id)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null)
                return NotFound(new { message = "Không tìm thấy người dùng!" });

            if (string.IsNullOrEmpty(user.Role) || !user.Role.Equals("Admin", StringComparison.OrdinalIgnoreCase))
            {
                return Unauthorized(new { message = "Bạn không có quyền truy cập trang quản trị!" });
            }

            return Ok(new { message = "Xác thực Admin thành công!" });
        }

        private async Task<bool> SendEmailAsync(string toEmail, string subject, string body)
        {
            try
            {
                // Đọc API Key từ Biến môi trường (Railway hoặc file cấu hình local)
                string brevoApiKey = _configuration["Brevo:ApiKey"];

                if (string.IsNullOrWhiteSpace(brevoApiKey) ||
                    brevoApiKey.Contains("YOUR_", StringComparison.OrdinalIgnoreCase) ||
                    brevoApiKey.Contains("PLACEHOLDER", StringComparison.OrdinalIgnoreCase))
                {
                    Console.WriteLine("[Brevo Error]: Không tìm thấy API Key trong cấu hình hệ thống!");
                    return false;
                }

                using (var client = new HttpClient())
                {
                    client.BaseAddress = new Uri("https://api.brevo.com/v3/");
                    client.DefaultRequestHeaders.Add("api-key", brevoApiKey); // Sử dụng biến an toàn
                    client.DefaultRequestHeaders.Accept.Add(new System.Net.Http.Headers.MediaTypeWithQualityHeaderValue("application/json"));

                    var emailData = new
                    {
                        sender = new { name = "H&Q Store", email = "hao1512005@gmail.com" },
                        to = new[] { new { email = toEmail, name = "Khách Hàng" } },
                        subject = subject,
                        htmlContent = $@"<h3>Mã OTP xác thực của bạn là: <b style='color:blue; font-size:24px;'>{body}</b></h3>"
                    };

                    var options = new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase };
                    var jsonContent = new StringContent(System.Text.Json.JsonSerializer.Serialize(emailData, options), System.Text.Encoding.UTF8, "application/json");

                    var response = await client.PostAsync("smtp/email", jsonContent);

                    // Bổ sung thêm log kiểm tra phản hồi từ Brevo nếu gặp lỗi
                    if (!response.IsSuccessStatusCode)
                    {
                        string errorResponse = await response.Content.ReadAsStringAsync();
                        Console.WriteLine($"[Brevo API Response Error] StatusCode: {response.StatusCode}, Content: {errorResponse}");
                    }

                    return response.IsSuccessStatusCode;
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine("[Brevo API Exception]: " + ex.Message);
                return false;
            }
        }

        private string GenerateJwtToken(User user)
        {
            var jwtSecret = _configuration["Jwt:Secret"];
            if (string.IsNullOrWhiteSpace(jwtSecret))
            {
                jwtSecret = Environment.GetEnvironmentVariable("JWT_SECRET")
                    ?? throw new InvalidOperationException("JWT Secret is not configured.");
            }

            var jwtIssuer = _configuration["Jwt:Issuer"] ?? "HQ.Backend";
            var jwtAudience = _configuration["Jwt:Audience"] ?? "HQ.Frontend";
            var expireMinutes = int.TryParse(_configuration["Jwt:ExpireMinutes"], out var mins) ? mins : 1440;

            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Email, user.Email ?? string.Empty),
                new Claim(ClaimTypes.Name, user.FullName ?? user.Email ?? string.Empty),
                new Claim(ClaimTypes.Role, string.IsNullOrWhiteSpace(user.Role) ? "Customer" : user.Role)
            };

            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer: jwtIssuer,
                audience: jwtAudience,
                claims: claims,
                expires: DateTime.UtcNow.AddMinutes(expireMinutes),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}