using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Auth;

public sealed class CreateUserRequest
{
    [Required, MaxLength(FieldLimits.Username), RegularExpression(InputPatterns.Username)]
    public string Username { get; set; } = "";

    [Required, MaxLength(FieldLimits.Name)]
    public string FullName { get; set; } = "";

    [EmailAddress, MaxLength(FieldLimits.Email)]
    public string? Email { get; set; }

    // Ethiopian mobile in any common form; stored as 09XXXXXXXX.
    [MaxLength(FieldLimits.PhoneNumber)]
    public string? PhoneNumber { get; set; }

    public Guid? PositionId { get; set; }

    [Required, RegularExpression(InputPatterns.PasswordDigest, ErrorMessage = InputPatterns.PasswordDigestError)]
    public string PasswordHash { get; set; } = "";

    public Guid OrgUnitId { get; set; }

    public Guid? ServiceAreaId { get; set; }

    [Required, MinLength(1)]
    public List<Guid> RoleIds { get; set; } = [];
}

public sealed class UpdateUserRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string FullName { get; set; } = "";

    [EmailAddress, MaxLength(FieldLimits.Email)]
    public string? Email { get; set; }

    // Ethiopian mobile in any common form; stored as 09XXXXXXXX.
    [MaxLength(FieldLimits.PhoneNumber)]
    public string? PhoneNumber { get; set; }

    public Guid? PositionId { get; set; }

    public Guid OrgUnitId { get; set; }

    public Guid? ServiceAreaId { get; set; }

    [Required, MinLength(1)]
    public List<Guid> RoleIds { get; set; } = [];
}

// The staff directory: a search plus optional unit (with its sub-units) and status filters.
public sealed class UserListRequest : PagedRequest
{
    public Guid? OrgUnitId { get; set; }

    [EnumDataType(typeof(UserStatus))]
    public UserStatus? Status { get; set; }
}

public sealed class SetUserStatusRequest
{
    [Required, EnumDataType(typeof(UserStatus))]
    public UserStatus? Status { get; set; }
}

public sealed record UserRoleDto(Guid Id, string Name, OrgUnitType OrgUnitType);

public sealed record UserDetailDto(
    Guid Id,
    string Username,
    string FullName,
    string? Email,
    string? PhoneNumber,
    Guid? PositionId,
    string? PositionName,
    UserStatus Status,
    Guid OrgUnitId,
    string OrgUnitName,
    Guid? ServiceAreaId,
    string? ServiceAreaName,
    DateTime? LastLoginAt,
    bool MustChangePassword,
    bool IsLockedOut,
    IReadOnlyList<UserRoleDto> Roles);

public sealed class ResetPasswordRequest
{
    // SHA-256 hex digest of the temporary password, hashed in the browser like a sign-in.
    [Required, RegularExpression(InputPatterns.PasswordDigest, ErrorMessage = InputPatterns.PasswordDigestError)]
    public string PasswordHash { get; set; } = "";
}

public sealed class RoleMutationRequest
{
    [Required, MaxLength(FieldLimits.RoleName)]
    public string Name { get; set; } = "";

    [MaxLength(FieldLimits.Description)]
    public string? Description { get; set; }

    [Required, EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? OrgUnitType { get; set; }

    [Required]
    public List<string> PermissionKeys { get; set; } = [];
}

public sealed record RoleDto(Guid Id, string Name, string? Description, OrgUnitType OrgUnitType, IReadOnlyList<string> PermissionKeys, int UserCount);

public sealed record PermissionOptionDto(string Key, string Name, string Description);

public sealed record PermissionModuleDto(string Key, string Name, IReadOnlyList<PermissionOptionDto> Permissions);

public sealed class CreateOrgUnitRequest
{
    public Guid ParentUnitId { get; set; }

    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Required, EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? UnitType { get; set; }
}

public sealed class UpdateOrgUnitRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Required, EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? UnitType { get; set; }
}

public sealed record OrgUnitDto(
    Guid Id,
    Guid? ParentUnitId,
    string? ParentUnitName,
    string Name,
    OrgUnitType UnitType,
    string Path,
    int AssignedJobs = 0,
    int CompletedJobs = 0,
    int Performance = 0,
    string Band = "empty");

public sealed record DashboardSummaryDto(int TotalUsers, int ActiveUsers, int InactiveUsers, int LockedUsers);

public sealed record OrgUnitPerformanceDto(
    Guid Id,
    Guid? ParentUnitId,
    string Name,
    OrgUnitType UnitType,
    string Path,
    int TotalUsers,
    int ActiveUsers,
    int InactiveUsers,
    int LockedUsers,
    int Performance,
    string Band);

public sealed record OrganizationPerformanceReportDto(
    int OverallPerformance,
    string OverallBand,
    int TotalUnits,
    int TotalUsers,
    int ActiveUsers,
    int InactiveUsers,
    int LockedUsers,
    DateTime GeneratedAt,
    IReadOnlyList<OrgUnitPerformanceDto> Units);

// A service area an employee can be assigned to, with the unit serving it.
public sealed record StaffAreaOptionDto(Guid Id, string Name, string Label, Guid? OrgUnitId, string? OrgUnitName);
