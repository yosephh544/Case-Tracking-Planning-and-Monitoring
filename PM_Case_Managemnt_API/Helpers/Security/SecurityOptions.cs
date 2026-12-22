using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.Helpers.Security;

// "Security" section of appsettings.json. No defaults here: a missing value stops startup.
public sealed class SecurityOptions
{
    public const string Section = "Security";

    [Range(1, int.MaxValue)] public int MaxFailedLogins { get; set; }
    [Range(1, int.MaxValue)] public int LockoutMinutes { get; set; }
    [Range(1, int.MaxValue)] public int StaffSignInRequestsPerWindow { get; set; }
    [Range(1, int.MaxValue)] public int PublicVerifyRequestsPerWindow { get; set; }
    [Range(1, int.MaxValue)] public int RateLimitWindowSeconds { get; set; }
    [Range(1, int.MaxValue)] public int TokenClockSkewSeconds { get; set; }
}

public static class RateLimitPolicies
{
    public const string StaffSignIn = "auth";
    public const string PublicVerify = "public";
}
