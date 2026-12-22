using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace HQ.Backend.Services;

public enum OtpIssueStatus
{
    Issued,
    Cooldown
}

public enum OtpValidationStatus
{
    Valid,
    NotFound,
    Expired,
    Invalid,
    AttemptsExceeded
}

public readonly record struct OtpIssueResult(OtpIssueStatus Status, string? Code);

public sealed class OtpChallengeStore<TPayload>
{
    public const int MaximumAttempts = 5;

    private readonly object _sync = new();
    private readonly Dictionary<string, Challenge> _challenges = new(StringComparer.OrdinalIgnoreCase);
    private readonly TimeProvider _timeProvider;

    public OtpChallengeStore(TimeProvider timeProvider)
    {
        _timeProvider = timeProvider;
    }

    public OtpIssueResult Issue(string key, TPayload payload, TimeSpan lifetime, TimeSpan resendCooldown)
    {
        var normalizedKey = NormalizeKey(key);
        var now = _timeProvider.GetUtcNow();

        lock (_sync)
        {
            foreach (var expiredKey in _challenges
                .Where(entry => entry.Value.ExpiresAt <= now && entry.Value.NextIssueAt <= now)
                .Select(entry => entry.Key)
                .ToArray())
            {
                _challenges.Remove(expiredKey);
            }

            if (_challenges.TryGetValue(normalizedKey, out var existing) && existing.NextIssueAt > now)
            {
                return new OtpIssueResult(OtpIssueStatus.Cooldown, null);
            }

            var code = RandomNumberGenerator.GetInt32(100_000, 1_000_000)
                .ToString(CultureInfo.InvariantCulture);

            _challenges[normalizedKey] = new Challenge(
                code,
                payload,
                now.Add(lifetime),
                now.Add(resendCooldown),
                0);

            return new OtpIssueResult(OtpIssueStatus.Issued, code);
        }
    }

    public OtpValidationStatus Validate(string key, string? submittedCode, bool consume, out TPayload? payload)
    {
        var normalizedKey = NormalizeKey(key);
        var now = _timeProvider.GetUtcNow();
        payload = default;

        lock (_sync)
        {
            if (!_challenges.TryGetValue(normalizedKey, out var challenge))
            {
                return OtpValidationStatus.NotFound;
            }

            if (now >= challenge.ExpiresAt)
            {
                if (now >= challenge.NextIssueAt)
                {
                    _challenges.Remove(normalizedKey);
                }

                return OtpValidationStatus.Expired;
            }

            if (challenge.FailedAttempts >= MaximumAttempts)
            {
                return OtpValidationStatus.AttemptsExceeded;
            }

            if (!MatchesCode(challenge.Code, submittedCode))
            {
                var failedAttempts = challenge.FailedAttempts + 1;
                if (failedAttempts >= MaximumAttempts)
                {
                    _challenges[normalizedKey] = challenge with { FailedAttempts = failedAttempts };
                    return OtpValidationStatus.AttemptsExceeded;
                }

                _challenges[normalizedKey] = challenge with { FailedAttempts = failedAttempts };
                return OtpValidationStatus.Invalid;
            }

            payload = challenge.Payload;
            if (consume)
            {
                _challenges.Remove(normalizedKey);
            }

            return OtpValidationStatus.Valid;
        }
    }

    public void Remove(string key)
    {
        lock (_sync)
        {
            var normalizedKey = NormalizeKey(key);
            if (_challenges.TryGetValue(normalizedKey, out var challenge))
            {
                _challenges[normalizedKey] = challenge with
                {
                    ExpiresAt = _timeProvider.GetUtcNow(),
                    FailedAttempts = MaximumAttempts
                };
            }
        }
    }

    private static string NormalizeKey(string key) => key.Trim();

    private static bool MatchesCode(string expected, string? submitted)
    {
        if (submitted is null || submitted.Length != 6 || !submitted.All(char.IsAsciiDigit))
        {
            return false;
        }

        return CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(expected),
            Encoding.ASCII.GetBytes(submitted));
    }

    private sealed record Challenge(
        string Code,
        TPayload Payload,
        DateTimeOffset ExpiresAt,
        DateTimeOffset NextIssueAt,
        int FailedAttempts);
}
