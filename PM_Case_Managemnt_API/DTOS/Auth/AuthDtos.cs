using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Auth;

public sealed class LoginRequest
{
    [Required, MaxLength(FieldLimits.Username), RegularExpression(InputPatterns.Username)]
    public string Username { get; set; } = "";

    // SHA-256 hex digest computed in the browser, never the plain password.
    [Required, RegularExpression(InputPatterns.PasswordDigest, ErrorMessage = InputPatterns.PasswordDigestError)]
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
    [Required, RegularExpression(InputPatterns.PasswordDigest, ErrorMessage = InputPatterns.PasswordDigestError)]
    public string CurrentPasswordHash { get; set; } = "";

    [Required, RegularExpression(InputPatterns.PasswordDigest, ErrorMessage = InputPatterns.PasswordDigestError)]
    public string NewPasswordHash { get; set; } = "";
}

public sealed record LoginResponse(string AccessToken, DateTime ExpiresAt, AuthUserDto User);

public sealed class PublicAccessRequest
{
    // e.g. UTL-2026-004821
    [Required, RegularExpression(InputPatterns.CaseNumber, ErrorMessage = "Enter the case number exactly as shown on your case confirmation.")]
    public string CaseNumber { get; set; } = "";

    [Required, RegularExpression(InputPatterns.NationalId, ErrorMessage = "Enter a valid National ID.")]
    public string NationalId { get; set; } = "";
}

public sealed record PublicCaseSummary(string CaseNumber, string Title, CaseStatus Status, DateTime SubmittedAt, DateTime? DueAt);

public sealed record PublicAccessResponse(string AccessToken, DateTime ExpiresAt, PublicCaseSummary Case);

public sealed record UserListItemDto(Guid Id, string Username, string FullName, string? Email, UserStatus Status, string OrgUnitName, DateTime? LastLoginAt, bool IsLockedOut);
