using Microsoft.AspNetCore.Mvc;
using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace HQ.Backend.Controllers
{
    [ApiController]
    [Route("api/chatbot")]
    public class ChatbotController : ControllerBase
    {
        private static string GetApiKey()
        {
            return Environment.GetEnvironmentVariable("GEMINI_API_KEY")?.Trim() ?? string.Empty;
        }

        private static string GetGeminiModel()
        {
            var configured = Environment.GetEnvironmentVariable("GEMINI_MODEL")?.Trim();
            return string.IsNullOrWhiteSpace(configured) ? "gemini-3.5-flash-lite" : configured;
        }

        internal static string GetGeminiUrl(string apiKey) =>
            $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(GetGeminiModel())}:generateContent?key={Uri.EscapeDataString(apiKey)}";
        private static string _trainingData = LoadTrainingData();
        private static List<string> _conversationHistory = new List<string>();
        private const int MaxHistoryEntries = 10;

        public ChatbotController()
        {
            if (string.IsNullOrEmpty(_trainingData))
            {
                _trainingData = LoadTrainingData();
            }
        }

        internal static string LoadTrainingData(params string[] candidateRoots)
        {
            var roots = candidateRoots != null && candidateRoots.Length > 0
                ? candidateRoots
                : new[] { AppContext.BaseDirectory, Directory.GetCurrentDirectory() };

            foreach (var root in roots.Where(r => !string.IsNullOrWhiteSpace(r)).Distinct(StringComparer.OrdinalIgnoreCase))
            {
                var candidatePaths = new[]
                {
                    Path.Combine(root, "Controllers", "data.txt"),
                    Path.Combine(root, "ChatBot", "data.txt")
                };

                foreach (var filePath in candidatePaths)
                {
                    try
                    {
                        if (System.IO.File.Exists(filePath))
                        {
                            var content = System.IO.File.ReadAllText(filePath);
                            if (!string.IsNullOrWhiteSpace(content))
                            {
                                return content;
                            }
                        }
                    }
                    catch
                    {
                        // Thử tiếp đường dẫn dự phòng nếu đọc file lỗi
                    }
                }
            }

            return string.Empty;
        }

        public class ChatRequest
        {
            public string message { get; set; } = string.Empty;
        }

        [HttpPost]
        [HttpPost("ask")]
        [HttpPost("/api/chat")]
        public async Task<IActionResult> Chat([FromBody] ChatRequest request)
        {
            if (request == null || string.IsNullOrEmpty(request.message))
                return BadRequest(new { message = "Tin nhắn không được để trống." });

            var apiKey = GetApiKey();
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return StatusCode(503, new { message = "Dịch vụ tư vấn chưa được cấu hình." });
            }

            try
            {
                // Build history text (limited)
                var historyText = string.Join("\n", _conversationHistory);

                var prompt = _trainingData
                    + "\n\n--- LỊCH SỬ ĐỐI THOẠI: ---\n"
                    + historyText
                    + "\n\n--- CÂU HỎI CỦA KHÁCH HÀNG: ---\n"
                    + request.message
                    + "\n\nHãy trả lời đóng vai nhân viên H&Q Store như hướng dẫn.";

                var requestBody = new
                {
                    contents = new[]
                    {
                        new
                        {
                            parts = new[]
                            {
                                new { text = prompt }
                            }
                        }
                    }
                };

                using var client = new HttpClient();
                var content = new StringContent(JsonSerializer.Serialize(requestBody), Encoding.UTF8, "application/json");

                var response = await client.PostAsync(GetGeminiUrl(apiKey), content);
                var responseString = await response.Content.ReadAsStringAsync();

                if (!response.IsSuccessStatusCode)
                {
                    return Ok(new { reply = "Lỗi API Google: " + responseString });
                }

                using var doc = JsonDocument.Parse(responseString);
                string? botReply = null;
                try
                {
                    botReply = doc.RootElement
                        .GetProperty("candidates")[0]
                        .GetProperty("content")
                        .GetProperty("parts")[0]
                        .GetProperty("text").GetString();
                }
                catch
                {
                    botReply = responseString;
                }

                botReply = botReply?.Trim();

                // Append to in-memory history
                _conversationHistory.Add("User: " + request.message);
                if (!string.IsNullOrEmpty(botReply)) _conversationHistory.Add("Assistant: " + botReply);
                // Trim history
                if (_conversationHistory.Count > MaxHistoryEntries)
                {
                    var removeCount = _conversationHistory.Count - MaxHistoryEntries;
                    _conversationHistory.RemoveRange(0, removeCount);
                }

                return Ok(new { reply = botReply });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[CRITICAL ERROR]: {ex.Message}");
                return Ok(new { reply = $"[Mẫu Code HTTP Error]: {ex.Message}" });
            }
        }
    }
}