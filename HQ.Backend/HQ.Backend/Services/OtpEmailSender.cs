using System;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;

namespace HQ.Backend.Services
{
    public interface IOtpEmailSender
    {
        Task<bool> SendOtpAsync(string toEmail, string subject, string otpCode, string purposeText);
    }

    /// <summary>
    /// Gửi OTP qua Resend (ưu tiên khi có Resend:ApiKey / RESEND_API_KEY) hoặc Brevo làm fallback.
    /// </summary>
    public sealed class HttpOtpEmailSender : IOtpEmailSender
    {
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        };

        private readonly IConfiguration _configuration;
        private readonly HttpClient _httpClient;

        public HttpOtpEmailSender(HttpClient httpClient, IConfiguration configuration)
        {
            _httpClient = httpClient;
            if (_httpClient.Timeout == TimeSpan.FromSeconds(100))
            {
                _httpClient.Timeout = TimeSpan.FromSeconds(15);
            }
            _configuration = configuration;
        }

        public async Task<bool> SendOtpAsync(string toEmail, string subject, string otpCode, string purposeText)
        {
            var resendApiKey = ResolveConfiguredSecret("Resend:ApiKey", "RESEND_API_KEY");
            if (!string.IsNullOrEmpty(resendApiKey))
            {
                return await SendViaResendAsync(resendApiKey, toEmail, subject, otpCode, purposeText);
            }

            var brevoApiKey = ResolveConfiguredSecret("Brevo:ApiKey", "BREVO_API_KEY");
            if (!string.IsNullOrEmpty(brevoApiKey))
            {
                return await SendViaBrevoAsync(brevoApiKey, toEmail, subject, otpCode, purposeText);
            }

            Console.WriteLine("[Email OTP]: Chưa cấu hình Resend:ApiKey hoặc Brevo:ApiKey trong hệ thống.");
            return false;
        }

        private string ResolveConfiguredSecret(string configKey, string envKey)
        {
            var value = _configuration[configKey];
            if (string.IsNullOrWhiteSpace(value))
            {
                value = Environment.GetEnvironmentVariable(envKey);
            }

            if (string.IsNullOrWhiteSpace(value) ||
                value.Contains("YOUR_", StringComparison.OrdinalIgnoreCase) ||
                value.Contains("PLACEHOLDER", StringComparison.OrdinalIgnoreCase))
            {
                return string.Empty;
            }

            return value.Trim();
        }

        private static string BuildOtpHtml(string otpCode, string purposeText)
        {
            var safePurpose = WebUtility.HtmlEncode(purposeText);
            var safeCode = WebUtility.HtmlEncode(otpCode);
            return $"<p>{safePurpose}</p><h3>Mã OTP xác thực của bạn là: <b style='color:#111827; font-size:24px; letter-spacing:4px;'>{safeCode}</b></h3><p>Mã có hiệu lực trong 5 phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.</p>";
        }

        private async Task<bool> SendViaResendAsync(
            string apiKey,
            string toEmail,
            string subject,
            string otpCode,
            string purposeText)
        {
            try
            {
                var fromEmail = _configuration["Resend:FromEmail"];
                if (string.IsNullOrWhiteSpace(fromEmail))
                {
                    fromEmail = Environment.GetEnvironmentVariable("RESEND_FROM_EMAIL");
                }
                if (string.IsNullOrWhiteSpace(fromEmail))
                {
                    fromEmail = "H&Q Store <onboarding@resend.dev>";
                }

                var payload = new
                {
                    from = fromEmail.Trim(),
                    to = new[] { toEmail },
                    subject,
                    html = BuildOtpHtml(otpCode, purposeText)
                };

                using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails")
                {
                    Content = new StringContent(
                        JsonSerializer.Serialize(payload, JsonOptions),
                        Encoding.UTF8,
                        "application/json")
                };
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
                request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

                using var response = await _httpClient.SendAsync(request);
                if (!response.IsSuccessStatusCode)
                {
                    var errorBody = await response.Content.ReadAsStringAsync();
                    Console.WriteLine($"[Resend API Error] StatusCode: {(int)response.StatusCode}, Content: {errorBody}");
                    return false;
                }

                return true;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Resend API Exception]: {ex.Message}");
                return false;
            }
        }

        private async Task<bool> SendViaBrevoAsync(
            string apiKey,
            string toEmail,
            string subject,
            string otpCode,
            string purposeText)
        {
            try
            {
                var senderEmail = _configuration["Brevo:SenderEmail"];
                if (string.IsNullOrWhiteSpace(senderEmail))
                {
                    senderEmail = "hao1512005@gmail.com";
                }

                var payload = new
                {
                    sender = new { name = "H&Q Store", email = senderEmail.Trim() },
                    to = new[] { new { email = toEmail, name = "Khách Hàng" } },
                    subject,
                    htmlContent = BuildOtpHtml(otpCode, purposeText)
                };

                using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email")
                {
                    Content = new StringContent(
                        JsonSerializer.Serialize(payload, JsonOptions),
                        Encoding.UTF8,
                        "application/json")
                };
                request.Headers.Add("api-key", apiKey);
                request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

                using var response = await _httpClient.SendAsync(request);
                if (!response.IsSuccessStatusCode)
                {
                    var errorBody = await response.Content.ReadAsStringAsync();
                    Console.WriteLine($"[Brevo API Error] StatusCode: {(int)response.StatusCode}, Content: {errorBody}");
                    return false;
                }

                return true;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Brevo API Exception]: {ex.Message}");
                return false;
            }
        }
    }
}
