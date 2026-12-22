using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Auth;

public sealed class LoginRequest
{
    [Required, MaxLength(100), RegularExpression(@"^[A-Za-z0-9._@-]+$")]
    public string Username { get; set; } = "";

    // SHA-256 hex digest computed in the browser, never the plain password.
    [Required, RegularExpression("^[a-f0-9]{64}$", ErrorMessage = "Password must be sent as a SHA-256 hex digest.")]
    public string PasswordHash { get; set; } = "";
}

public sealed record AuthUserDto(
    Guid Id,
    string Username,
    string FullName,
    Guid TenantId,
    Guid OrgUnitId,
    string OrgUnitName,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions,
    bool MustChangePassword);

public sealed class ChangePasswordRequest
{
    [Required, RegularExpression("^[a-f0-9]{64}$", ErrorMessage = "Password must be sent as a SHA-256 hex digest.")]
    public string CurrentPasswordHash { get; set; } = "";

    [Required, RegularExpression("^[a-f0-9]{64}$", ErrorMessage = "Password must be sent as a SHA-256 hex digest.")]
    public string NewPasswordHash { get; set; } = "";
}

public sealed record LoginResponse(string AccessToken, DateTime ExpiresAt, AuthUserDto User);

public sealed class PublicAccessRequest
{
    // e.g. UTL-2026-004821
    [Required, RegularExpression(@"^[A-Za-z]{2,5}-\d{4}-\d{4,8}$", ErrorMessage = "Enter a valid case number, for example UTL-2026-004821.")]
    public string CaseNumber { get; set; } = "";

    [Required, RegularExpression(@"^[A-Za-z0-9-]{4,32}$", ErrorMessage = "Enter a valid National ID.")]
    public string NationalId { get; set; } = "";
}

public sealed record PublicCaseSummary(string CaseNumber, string Title, CaseStatus Status, DateTime SubmittedAt, DateTime? DueAt);

public sealed record PublicAccessResponse(string AccessToken, DateTime ExpiresAt, PublicCaseSummary Case);

public sealed record UserListItemDto(Guid Id, string Username, string FullName, string? Email, UserStatus Status, string OrgUnitName, DateTime? LastLoginAt, bool IsLockedOut);
