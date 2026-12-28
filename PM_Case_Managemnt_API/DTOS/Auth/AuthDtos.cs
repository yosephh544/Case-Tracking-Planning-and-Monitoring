using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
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

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class PublicAccessRequest
{
    // e.g. UTL-2026-004821
    [Required, MaxLength(FieldLimits.CaseNumber), RegularExpression(InputPatterns.CaseNumber, ErrorMessage = "Enter the case number exactly as shown on your case confirmation.")]
    public string CaseNumber { get; set; } = "";

    [Required, MaxLength(FieldLimits.PhoneNumber), RegularExpression(InputPatterns.PhoneNumber, ErrorMessage = "Enter a valid phone number.")]
    public string PhoneNumber { get; set; } = "";
}

public sealed record PublicCaseSummary(string CaseNumber, string Title, CaseStatus Status, DateTime SubmittedAt, DateTime? DueAt);

public sealed record PublicAccessResponse(string AccessToken, DateTime ExpiresAt, PublicCaseSummary Case);

public sealed record UserListItemDto(
    Guid Id, string Username, string FullName, string? Email, string? PhoneNumber, string? PositionName,
    UserStatus Status, string OrgUnitName, DateTime? LastLoginAt, bool IsLockedOut);
