using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Auth;

public sealed class CreateUserRequest
{
    [Required, MaxLength(100), RegularExpression(@"^[A-Za-z0-9._@-]+$")]
    public string Username { get; set; } = "";

    [Required, MaxLength(150)]
    public string FullName { get; set; } = "";

    [EmailAddress, MaxLength(256)]
    public string? Email { get; set; }

    [Required, RegularExpression("^[a-f0-9]{64}$", ErrorMessage = "Password must be sent as a SHA-256 hex digest.")]
    public string PasswordHash { get; set; } = "";

    public Guid OrgUnitId { get; set; }

    [Required, MinLength(1)]
    public List<Guid> RoleIds { get; set; } = [];
}

public sealed class UpdateUserRequest
{
    [Required, MaxLength(150)]
    public string FullName { get; set; } = "";

    [EmailAddress, MaxLength(256)]
    public string? Email { get; set; }

    public Guid OrgUnitId { get; set; }

    [Required, MinLength(1)]
    public List<Guid> RoleIds { get; set; } = [];
}

public sealed class SetUserStatusRequest
{
    [Required, EnumDataType(typeof(UserStatus))]
    public UserStatus? Status { get; set; }
}

public sealed record UserRoleDto(Guid Id, string Name);

public sealed record UserDetailDto(
    Guid Id,
    string Username,
    string FullName,
    string? Email,
    UserStatus Status,
    Guid OrgUnitId,
    string OrgUnitName,
    DateTime? LastLoginAt,
    bool MustChangePassword,
    bool IsLockedOut,
    IReadOnlyList<UserRoleDto> Roles);

public sealed class ResetPasswordRequest
{
    // SHA-256 hex digest of the temporary password, hashed in the browser like a sign-in.
    [Required, RegularExpression("^[a-f0-9]{64}$", ErrorMessage = "Password must be sent as a SHA-256 hex digest.")]
    public string PasswordHash { get; set; } = "";
}

public sealed class RoleMutationRequest
{
    [Required, MaxLength(100)]
    public string Name { get; set; } = "";

    [MaxLength(300)]
    public string? Description { get; set; }

    [Required]
    public List<string> PermissionKeys { get; set; } = [];
}

public sealed record RoleDto(Guid Id, string Name, string? Description, IReadOnlyList<string> PermissionKeys);

public sealed record PermissionOptionDto(string Key, string Description);

public sealed class CreateOrgUnitRequest
{
    public Guid ParentUnitId { get; set; }

    [Required, MaxLength(150)]
    public string Name { get; set; } = "";

    [Required, MaxLength(50)]
    public string UnitType { get; set; } = "";
}

public sealed class UpdateOrgUnitRequest
{
    [Required, MaxLength(150)]
    public string Name { get; set; } = "";

    [Required, MaxLength(50)]
    public string UnitType { get; set; } = "";
}

public sealed record OrgUnitDto(Guid Id, Guid? ParentUnitId, string? ParentUnitName, string Name, string UnitType, string Path);

public sealed record DashboardSummaryDto(int TotalUsers, int ActiveUsers, int InactiveUsers, int LockedUsers);
