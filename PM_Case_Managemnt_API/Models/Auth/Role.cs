using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Auth;

public class Role : TenantEntity
{
    [MaxLength(FieldLimits.RoleName)] public required string Name { get; set; }
    [MaxLength(FieldLimits.Description)] public string? Description { get; set; }
    // Ties this role to an org tier so case assignment & workflow routing resolve deterministically.
    public OrgUnitType OrgUnitType { get; set; }
    public List<RolePermission> RolePermissions { get; set; } = [];
}

public class Permission : BaseEntity
{
    // e.g. "role.manage"; the catalogue is wwwroot/CaseTracking.permissions.json.
    [MaxLength(100)] public required string Key { get; set; }
    [MaxLength(FieldLimits.Description)] public string? Description { get; set; }
}

public class RolePermission
{
    public Guid RoleId { get; set; }
    public Role Role { get; set; } = null!;
    public Guid PermissionId { get; set; }
    public Permission Permission { get; set; } = null!;
}

// A role is granted within an org unit; the user's scope is that unit's subtree.
public class UserRole
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid RoleId { get; set; }
    public Role Role { get; set; } = null!;
    public Guid OrgUnitId { get; set; }
    public OrgUnit OrgUnit { get; set; } = null!;
}
