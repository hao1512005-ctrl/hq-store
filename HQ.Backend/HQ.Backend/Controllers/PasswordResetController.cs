using HQ.Backend.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System;
using System.Net;
using System.Net.Mail;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration; // Đảm bảo đã có namespace này
using HQ.Backend.Services;

namespace HQ.Backend.Controllers
{
    [Route("api/auth")]
    [ApiController]
    public class PasswordResetController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _configuration; // Khai báo IConfiguration để đọc biến cấu hình an toàn
        private readonly OtpChallengeStore<string> _otpStorage;

        // Inject IConfiguration vào Constructor
        public PasswordResetController(
            AppDbContext context,
            IConfiguration configuration,
            OtpChallengeStore<string> otpStorage)
        {
            _context = context;
            _configuration = configuration;
            _otpStorage = otpStorage;
        }

        public class ForgotPasswordDto { public string Email { get; set; } }
        public class VerifyOtpDto { public string Email { get; set; } public string Otp { get; set; } }
        public class ResetPasswordDto { public string Email { get; set; } public string Otp { get; set; } public string NewPassword { get; set; } }

        [HttpPost("forgot-password")]
        public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordDto request)
        {
            if (request == null || string.IsNullOrWhiteSpace(request.Email))
            {
                return BadRequest(new { message = "Email là bắt buộc." });
            }

            var email = request.Email.Trim();
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == email);
            
            if (user == null)
                return NotFound(new { message = "Email này không tồn tại trong hệ thống!" });

            if (user.AuthProvider == "google")
                return BadRequest(new { message = "Tài khoản này được đăng nhập bằng Google, không thể đổi mật khẩu qua hệ thống!" });

            var issue = _otpStorage.Issue(
                email,
                email,
                TimeSpan.FromMinutes(5),
                TimeSpan.FromSeconds(60));

            if (issue.Status == OtpIssueStatus.Cooldown)
            {
                return StatusCode(StatusCodes.Status429TooManyRequests, new { message = "Vui lòng chờ trước khi yêu cầu mã OTP mới." });
            }

            bool isSent = await SendEmailAsync(email, "Mã OTP đặt lại mật khẩu - H&Q Store", issue.Code!);

            if (isSent) 
                return Ok(new { message = "Mã OTP đã được gửi thật qua API Brevo!" });

            _otpStorage.Remove(email);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Dịch vụ gửi email chưa được cấu hình hoặc đang lỗi." });
        }

        [HttpPost("verify-otp")]
        public IActionResult VerifyOtp([FromBody] VerifyOtpDto request)
        {
            if (request == null || string.IsNullOrWhiteSpace(request.Email))
            {
                return BadRequest(new { message = "Email và mã OTP là bắt buộc." });
            }

            var status = _otpStorage.Validate(request.Email, request.Otp, false, out _);
            return status switch
            {
                OtpValidationStatus.Valid => Ok(new { message = "Xác thực thành công!" }),
                OtpValidationStatus.Expired => BadRequest(new { message = "OTP đã hết hạn." }),
                OtpValidationStatus.AttemptsExceeded => StatusCode(StatusCodes.Status429TooManyRequests, new { message = "OTP đã bị hủy do nhập sai quá nhiều lần." }),
                OtpValidationStatus.NotFound => BadRequest(new { message = "OTP không tồn tại hoặc đã hết hạn." }),
                _ => BadRequest(new { message = "OTP không hợp lệ." })
            };
        }

        [HttpPost("reset-password")]
        public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordDto request)
        {
            if (request == null ||
                string.IsNullOrWhiteSpace(request.Email) ||
                string.IsNullOrWhiteSpace(request.NewPassword) ||
                request.NewPassword.Length < 6)
            {
                return BadRequest(new { message = "Email, OTP và mật khẩu mới tối thiểu 6 ký tự là bắt buộc." });
            }

            var email = request.Email.Trim();
            var status = _otpStorage.Validate(email, request.Otp, true, out _);
            if (status != OtpValidationStatus.Valid)
            {
                return status switch
                {
                    OtpValidationStatus.Expired => BadRequest(new { message = "Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới." }),
                    OtpValidationStatus.AttemptsExceeded => StatusCode(StatusCodes.Status429TooManyRequests, new { message = "OTP đã bị hủy do nhập sai quá nhiều lần." }),
                    OtpValidationStatus.NotFound => BadRequest(new { message = "OTP không tồn tại hoặc đã hết hạn." }),
                    _ => BadRequest(new { message = "Mã OTP không hợp lệ." })
                };
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == email);
            if (user == null)
                return NotFound(new { message = "Không tìm thấy thông tin người dùng." });

            user.Password = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
            
            await _context.SaveChangesAsync();

            return Ok(new { message = "Mật khẩu đã được cập nhật thành công!" });
        }

        private async Task<bool> SendEmailAsync(string toEmail, string subject, string body)
        {
            try
            {
                // Đọc API Key từ cấu hình hệ thống (Biến môi trường Railway hoặc file appsettings ở Local)
                string brevoApiKey = _configuration["Brevo:ApiKey"];

                if (string.IsNullOrWhiteSpace(brevoApiKey) ||
                    brevoApiKey.Contains("YOUR_", StringComparison.OrdinalIgnoreCase) ||
                    brevoApiKey.Contains("PLACEHOLDER", StringComparison.OrdinalIgnoreCase))
                {
                    Console.WriteLine("[Brevo Reset Error]: Không tìm thấy API Key trong cấu hình hệ thống!");
                    return false;
                }

                using (var client = new HttpClient())
                {
                    client.BaseAddress = new Uri("https://api.brevo.com/v3/");
                    client.DefaultRequestHeaders.Add("api-key", brevoApiKey); // Sử dụng cấu hình an toàn
                    client.DefaultRequestHeaders.Accept.Add(new System.Net.Http.Headers.MediaTypeWithQualityHeaderValue("application/json"));

                    var emailData = new
                    {
                        sender = new { name = "H&Q Store", email = "hao1512005@gmail.com" },
                        to = new[] { new { email = toEmail, name = "Khách Hàng" } },
                        subject = subject,
                        htmlContent = $@"<h3>Mã OTP xác thực đặt lại mật khẩu của bạn là: <b style='color:blue; font-size:24px;'>{body}</b></h3>"
                    };

                    var options = new System.Text.Json.JsonSerializerOptions 
                    { 
                        PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase 
                    };
                    
                    var jsonContent = new StringContent(
                        System.Text.Json.JsonSerializer.Serialize(emailData, options), 
                        System.Text.Encoding.UTF8, 
                        "application/json"
                    );

                    var response = await client.PostAsync("smtp/email", jsonContent);

                    // Bổ sung ghi log phản hồi từ Brevo nếu xảy ra lỗi
                    if (!response.IsSuccessStatusCode)
                    {
                        string errorResponse = await response.Content.ReadAsStringAsync();
                        Console.WriteLine($"[Brevo Reset API Error] StatusCode: {response.StatusCode}, Content: {errorResponse}");
                    }

                    return response.IsSuccessStatusCode;
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine("[Brevo API Quên MK Error]: " + ex.Message);
                return false;
            }
        }
    }
}