using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.Helpers.Security;

// "Security" section of appsettings.json. A missing number stops startup.
public sealed class SecurityOptions
{
    public const string Section = "Security";

    [Range(1, int.MaxValue)] public int MaxFailedLogins { get; set; }
    [Range(1, int.MaxValue)] public int LockoutMinutes { get; set; }
    [Range(1, int.MaxValue)] public int StaffSignInRequestsPerWindow { get; set; }
    [Range(1, int.MaxValue)] public int PublicVerifyRequestsPerWindow { get; set; }
    [Range(1, int.MaxValue)] public int RateLimitWindowSeconds { get; set; }
    [Range(1, int.MaxValue)] public int TokenClockSkewSeconds { get; set; }

    // PBKDF2-HMAC-SHA512 rounds (OWASP: 220,000). Older hashes are upgraded at the user's next sign-in.
    [Range(100_000, int.MaxValue)] public int PasswordHashIterations { get; set; }

    // A staff session ends after this long without a refresh, and at the maximum however active it is.
    [Range(1, int.MaxValue)] public int SessionIdleMinutes { get; set; }
    [Range(1, int.MaxValue)] public int SessionMaxHours { get; set; }

    // Two tabs can send the same refresh token at once; within this window that isn't treated as theft.
    [Range(0, 60)] public int RefreshReuseGraceSeconds { get; set; }

    // Wrong National IDs allowed per case number before lookups of that case pause.
    [Range(1, int.MaxValue)] public int PublicLookupFailuresPerCase { get; set; }
    [Range(1, int.MaxValue)] public int PublicLookupWindowMinutes { get; set; }

    // True unless switched off: the browser then drops the staff refresh cookie on plain http:// sites.
    public bool RefreshCookieRequiresHttps { get; set; } = true;
}

public static class RateLimitPolicies
{
    public const string StaffSignIn = "auth";
    public const string PublicVerify = "public";
}
