using HQ.Backend.Services;
using Xunit;

namespace HQ.Backend.Tests;

public class OtpChallengeStoreTests
{
    [Fact]
    public void IssueCreatesSixDigitCodeAndConsumeAllowsOnlyOneUse()
    {
        var store = new OtpChallengeStore<string>(new TestTimeProvider());
        var issue = store.Issue("customer@example.com", "payload", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));

        Assert.Equal(OtpIssueStatus.Issued, issue.Status);
        Assert.Matches("^[0-9]{6}$", issue.Code);
        Assert.Equal(
            OtpValidationStatus.Valid,
            store.Validate("customer@example.com", issue.Code, true, out var payload));
        Assert.Equal("payload", payload);
        Assert.Equal(
            OtpValidationStatus.NotFound,
            store.Validate("customer@example.com", issue.Code, true, out _));
    }

    [Fact]
    public void ExpiredChallengeCannotBeValidated()
    {
        var clock = new TestTimeProvider();
        var store = new OtpChallengeStore<string>(clock);
        var issue = store.Issue("customer@example.com", "payload", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));

        clock.Advance(TimeSpan.FromMinutes(5));

        Assert.Equal(
            OtpValidationStatus.Expired,
            store.Validate("customer@example.com", issue.Code, true, out _));
    }

    [Fact]
    public void FifthInvalidAttemptRemovesChallenge()
    {
        var store = new OtpChallengeStore<string>(new TestTimeProvider());
        store.Issue("customer@example.com", "payload", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));

        for (var attempt = 1; attempt < OtpChallengeStore<string>.MaximumAttempts; attempt++)
        {
            Assert.Equal(
                OtpValidationStatus.Invalid,
                store.Validate("customer@example.com", "000000", false, out _));
        }

        Assert.Equal(
            OtpValidationStatus.AttemptsExceeded,
            store.Validate("customer@example.com", "000000", false, out _));
        Assert.Equal(
            OtpValidationStatus.AttemptsExceeded,
            store.Validate("customer@example.com", "000000", false, out _));
    }

    [Fact]
    public void ResendIsThrottledUntilCooldownExpires()
    {
        var clock = new TestTimeProvider();
        var store = new OtpChallengeStore<string>(clock);
        store.Issue("customer@example.com", "first", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));

        var throttled = store.Issue("customer@example.com", "second", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));
        Assert.Equal(OtpIssueStatus.Cooldown, throttled.Status);

        clock.Advance(TimeSpan.FromSeconds(61));
        var resent = store.Issue("customer@example.com", "second", TimeSpan.FromMinutes(5), TimeSpan.FromSeconds(60));

        Assert.Equal(OtpIssueStatus.Issued, resent.Status);
        Assert.Equal(
            OtpValidationStatus.Valid,
            store.Validate("customer@example.com", resent.Code, true, out var payload));
        Assert.Equal("second", payload);
    }

    private sealed class TestTimeProvider : TimeProvider
    {
        private DateTimeOffset _now = DateTimeOffset.UtcNow;

        public override DateTimeOffset GetUtcNow() => _now;

        public void Advance(TimeSpan duration) => _now = _now.Add(duration);
    }
}
