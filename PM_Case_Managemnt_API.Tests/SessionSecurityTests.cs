using System.Buffers.Binary;
using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Tests;

public sealed class SessionSecurityTests : IAsyncLifetime
{
    private static readonly string Digest = new('a', 64);
    private readonly SecurityOptions _security = new()
    {
        MaxFailedLogins = 5,
        LockoutMinutes = 15,
        PasswordHashIterations = 220_000,
        SessionIdleMinutes = 60,
        SessionMaxHours = 12,
        RefreshReuseGraceSeconds = 10,
        PublicLookupFailuresPerCase = 2,
        PublicLookupWindowMinutes = 15,
    };
    private readonly AppDbContext _db = new(
        new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, new Anonymous());
    private readonly CountingHasher _hasher;
    private readonly User _user;

    public SessionSecurityTests()
    {
        _hasher = new CountingHasher(_security.PasswordHashIterations);
        var tenant = Guid.NewGuid();
        var unit = new OrgUnit { TenantId = tenant, Name = "Operations", UnitType = OrgUnitType.Department, Path = "/x/" };
        _user = new User { TenantId = tenant, Username = "case.officer", FullName = "Case Officer", OrgUnit = unit, OrgUnitId = unit.Id };
        _user.PasswordHash = _hasher.HashPassword(_user, Digest);
        _db.AddRange(unit, _user);
    }

    public async Task InitializeAsync() => await _db.SaveChangesAsync();
    public async Task DisposeAsync() => await _db.DisposeAsync();

    private AuthService Auth => new(_db, Tokens, _hasher, Options.Create(_security), NullLogger<AuthService>.Instance);

    private static TokenService Tokens => new(Options.Create(new JwtOptions
    {
        Key = new string('k', JwtOptions.MinKeyLength),
        Issuer = "test",
        OfficeAudience = "office",
        PublicAudience = "public",
        AccessTokenMinutes = 15,
        PublicTokenMinutes = 30,
    }));

    private Task<AuthResult> SignIn(string? digest = null) =>
        Auth.LoginAsync(new LoginRequest { Username = _user.Username, PasswordHash = digest ?? Digest }, null, default);

    private Task<AuthResult> Refresh(string token) => Auth.RefreshAsync(token, null, default);

    private Task<RefreshToken> Stored(string token) =>
        _db.RefreshTokens.SingleAsync(t => t.TokenHash == Hashing.Sha256Hex(token));

    private static async Task AssertUnauthorized(Func<Task> action) =>
        Assert.Equal(401, (await Assert.ThrowsAsync<AppException>(action)).StatusCode);

    [Fact]
    public async Task SignIn_UpgradesHashesMadeWithFewerIterations()
    {
        _user.PasswordHash = new CountingHasher(100_000).HashPassword(_user, Digest);
        await _db.SaveChangesAsync();

        await SignIn();

        Assert.Equal(220_000u, BinaryPrimitives.ReadUInt32BigEndian(Convert.FromBase64String(_user.PasswordHash).AsSpan(5)));
        await SignIn();
    }

    [Fact]
    public async Task Refresh_KeepsTheSessionStartAndStopsAtTheMaximum()
    {
        var first = await SignIn();
        var start = DateTime.UtcNow.AddHours(-11.5);
        (await Stored(first.RefreshToken)).SessionStartedAt = start;
        await _db.SaveChangesAsync();

        var second = await Refresh(first.RefreshToken);

        // 30 minutes of the 12 hours remain, which is less than the 60 idle minutes.
        Assert.Equal(start.AddHours(12), second.RefreshExpiresAt);
        var stored = await Stored(second.RefreshToken);
        Assert.Equal(start, stored.SessionStartedAt);

        stored.SessionStartedAt = DateTime.UtcNow.AddHours(-12);
        await _db.SaveChangesAsync();
        await AssertUnauthorized(() => Refresh(second.RefreshToken));
    }

    [Fact]
    public async Task Refresh_StopsAfterTheIdleLimit()
    {
        var session = await SignIn();
        Assert.InRange(session.RefreshExpiresAt, DateTime.UtcNow.AddMinutes(59), DateTime.UtcNow.AddMinutes(60));

        (await Stored(session.RefreshToken)).ExpiresAt = DateTime.UtcNow.AddSeconds(-1);
        await _db.SaveChangesAsync();
        await AssertUnauthorized(() => Refresh(session.RefreshToken));
    }

    [Fact]
    public async Task Refresh_AllowsASecondTabWithinTheGraceWindow()
    {
        var first = await SignIn();
        var tabA = await Refresh(first.RefreshToken);
        var tabB = await Refresh(first.RefreshToken);

        Assert.Equal(0, _user.AuthVersion);
        await Refresh(tabA.RefreshToken);
        await Refresh(tabB.RefreshToken);
    }

    [Fact]
    public async Task Refresh_TreatsLaterReuseAsTheftAndEndsEverything()
    {
        var first = await SignIn();
        var second = await Refresh(first.RefreshToken);
        (await Stored(first.RefreshToken)).RevokedAt = DateTime.UtcNow.AddSeconds(-11);
        await _db.SaveChangesAsync();

        await AssertUnauthorized(() => Refresh(first.RefreshToken));

        Assert.Equal(1, _user.AuthVersion);
        await AssertUnauthorized(() => Refresh(second.RefreshToken));
    }

    [Fact]
    public async Task Logout_EndsTheWholeSessionAndIssuedAccessTokensButNotOtherSessions()
    {
        var other = await SignIn();
        var first = await SignIn();
        var tabA = await Refresh(first.RefreshToken);
        var tabB = await Refresh(first.RefreshToken);

        await Auth.LogoutAsync(tabB.RefreshToken, default);

        Assert.Equal(1, _user.AuthVersion);
        // Still inside the grace window, but an ended session must stay ended.
        await AssertUnauthorized(() => Refresh(first.RefreshToken));
        await AssertUnauthorized(() => Refresh(tabA.RefreshToken));
        await Refresh(other.RefreshToken);
    }

    [Theory]
    [InlineData(UserStatus.Inactive, false)]
    [InlineData(UserStatus.Active, true)]
    public async Task SignIn_ChecksThePasswordEvenWhenTheAccountIsBlocked(UserStatus status, bool lockedOut)
    {
        _user.Status = status;
        _user.LockoutEndUtc = lockedOut ? DateTime.UtcNow.AddMinutes(5) : null;
        await _db.SaveChangesAsync();
        _hasher.Verifications = 0;

        await AssertUnauthorized(() => SignIn());

        Assert.Equal(1, _hasher.Verifications);
    }

    [Fact]
    public async Task CaseLookup_PausesPerCaseAfterFailuresWithoutRevealingWhichCasesExist()
    {
        AddCase("UTL-2026-000001");
        AddCase("UTL-2026-000002");
        await _db.SaveChangesAsync();
        using var limiter = new CaseLookupLimiter(Options.Create(_security));
        var service = new PublicAccessService(_db, Tokens, limiter, NullLogger<PublicAccessService>.Instance);
        async Task<int> Try(string caseNumber, string phoneNumber)
        {
            try { await service.VerifyAsync(new PublicAccessRequest { CaseNumber = caseNumber, PhoneNumber = phoneNumber }, default); return 200; }
            catch (AppException e) { return e.StatusCode; }
        }

        // Correct lookups never count towards the limit.
        for (var i = 0; i < 5; i++) Assert.Equal(200, await Try("UTL-2026-000001", "+0911 000-000"));

        foreach (var number in new[] { "UTL-2026-000001", "UTL-2026-999999" })
        {
            Assert.Equal(401, await Try(number, "0911-000-001"));
            Assert.Equal(401, await Try(number.ToLowerInvariant(), "0911-000-001"));
            Assert.Equal(429, await Try(number, "0911000000"));
        }
        Assert.Equal(200, await Try("UTL-2026-000002", "0911000000"));
    }

    [Fact]
    public async Task CaseLookup_RejectsInternalCases()
    {
        AddCase("INT-2026-000001", CaseSource.Internal);
        await _db.SaveChangesAsync();
        using var limiter = new CaseLookupLimiter(Options.Create(_security));
        var service = new PublicAccessService(_db, Tokens, limiter, NullLogger<PublicAccessService>.Instance);

        var error = await Assert.ThrowsAsync<AppException>(() => service.VerifyAsync(
            new PublicAccessRequest { CaseNumber = "INT-2026-000001", PhoneNumber = "0911000000" }, default));

        Assert.Equal(401, error.StatusCode);
    }

    [Theory]
    [InlineData("0911000000", true)]
    [InlineData("+251 91-100-0000", true)]
    [InlineData("0911", false)]
    [InlineData("phone-number", false)]
    public void PublicAccessRequest_ValidatesPhoneNumber(string phoneNumber, bool expectedValid)
    {
        var request = new PublicAccessRequest
        {
            CaseNumber = "UTL-2026-000001",
            PhoneNumber = phoneNumber
        };
        var results = new List<ValidationResult>();

        var isValid = Validator.TryValidateObject(request, new ValidationContext(request), results, validateAllProperties: true);

        Assert.Equal(expectedValid, isValid);
    }

    [Fact]
    public void PublicAccessRequest_RejectsUnexpectedPayloadFields()
    {
        const string payload = """{"caseNumber":"UTL-2026-000001","phoneNumber":"0911000000","nationalId":"must-not-be-accepted"}""";

        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<PublicAccessRequest>(payload));
    }

    [Fact]
    public void FixedTimeEquals_HandlesDifferentInputLengths()
    {
        Assert.False(Hashing.FixedTimeEquals("0911000000", "091100000"));
    }

    [Fact]
    public async Task PublicVerification_RejectsInternalCases()
    {
        AddCase("INTL-2026-000001", CaseSource.Internal);
        await _db.SaveChangesAsync();
        using var limiter = new CaseLookupLimiter(Options.Create(_security));
        var service = new PublicAccessService(_db, Tokens, limiter, NullLogger<PublicAccessService>.Instance);

        var error = await Assert.ThrowsAsync<AppException>(() =>
            service.VerifyAsync(new PublicAccessRequest { CaseNumber = "INTL-2026-000001", PhoneNumber = "0911000000" }, default));

        Assert.Equal(401, error.StatusCode);
    }

    [Fact]
    public async Task PublicVerification_ReturnsUnauthorizedForPhoneWithDifferentLength()
    {
        AddCase("UTL-2026-000003");
        await _db.SaveChangesAsync();
        using var limiter = new CaseLookupLimiter(Options.Create(_security));
        var service = new PublicAccessService(_db, Tokens, limiter, NullLogger<PublicAccessService>.Instance);

        var error = await Assert.ThrowsAsync<AppException>(() =>
            service.VerifyAsync(new PublicAccessRequest { CaseNumber = "UTL-2026-000003", PhoneNumber = "091100000" }, default));

        Assert.Equal(401, error.StatusCode);
    }

    [Fact]
    public async Task Audit_MasksNationalIdAndPhone()
    {
        AddCase("UTL-2026-000001");
        await _db.SaveChangesAsync();

        var changes = (await _db.AuditLogs.SingleAsync(a => a.EntityType == nameof(Client))).Changes!;

        Assert.DoesNotContain("ID-1", changes);
        Assert.DoesNotContain("0911000000", changes);
        Assert.Contains("\"NationalId\":{\"new\":\"***\"}", changes);
        Assert.Contains("\"PhoneNumber\":{\"new\":\"***\"}", changes);
    }

    private void AddCase(string number, CaseSource source = CaseSource.External) => _db.Add(new CaseRecord
    {
        TenantId = _user.TenantId,
        CaseNumber = number,
        Title = "Connection",
        Source = source,
        Client = new Client { TenantId = _user.TenantId, NationalId = "ID-1", FullName = "Customer", PhoneNumber = "0911000000" },
    });

    private sealed class CountingHasher(int iterations)
        : PasswordHasher<User>(Options.Create(new PasswordHasherOptions { IterationCount = iterations }))
    {
        public int Verifications { get; set; }

        public override PasswordVerificationResult VerifyHashedPassword(User user, string hashedPassword, string providedPassword)
        {
            Verifications++;
            return base.VerifyHashedPassword(user, hashedPassword, providedPassword);
        }
    }

    private sealed class Anonymous : ICurrentUser
    {
        public bool IsAuthenticated => false;
        public Guid? UserId => null;
        public Guid? TenantId => null;
        public string? OrgPath => null;
        public bool HasPermission(string permission) => false;
        public bool IsInScope(string orgUnitPath) => false;
    }
}
