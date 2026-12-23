using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed class RoleAdministrationService(AppDbContext db, ICurrentUser currentUser)
{
    // The catalogue grouped by module, limited to what the caller holds (they cannot grant anything else).
    public IReadOnlyList<PermissionModuleDto> GetAssignablePermissions() =>
        Permissions.Modules
            .Select(m => new PermissionModuleDto(m.Key, m.Name, m.Permissions
                .Where(p => currentUser.HasPermission(p.Key))
                .Select(p => new PermissionOptionDto(p.Key, p.Name, p.Description))
                .ToArray()))
            .Where(m => m.Permissions.Count > 0)
            .ToArray();

    public async Task<IReadOnlyList<RoleDto>> ListAsync(CancellationToken ct)
    {
        var roles = await db.Roles
            .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .OrderBy(r => r.Name)
            .ToListAsync(ct);
        var userCounts = await db.UserRoles
            .GroupBy(ur => ur.RoleId)
            .Select(g => new { RoleId = g.Key, Count = g.Select(ur => ur.UserId).Distinct().Count() })
            .ToDictionaryAsync(x => x.RoleId, x => x.Count, ct);
        return roles.Where(CanManage)
            .Select(r => ToDto(r, userCounts.GetValueOrDefault(r.Id)))
            .ToArray();
    }

    // Refused while anyone holds the role, so deleting never silently strips a user's access.
    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var role = await db.Roles
            .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .SingleOrDefaultAsync(r => r.Id == id, ct);
        if (role is null || !CanManage(role))
            throw new AppException("Role not found.", StatusCodes.Status404NotFound);

        var holders = await db.UserRoles.Where(ur => ur.RoleId == id).Select(ur => ur.UserId).Distinct().CountAsync(ct);
        if (holders > 0)
            throw new AppException(
                $"This role is assigned to {holders} {(holders == 1 ? "employee" : "employees")}. Remove it from them first.",
                StatusCodes.Status409Conflict);

        db.Roles.Remove(role);
        await db.SaveChangesAsync(ct);
    }

    public async Task<RoleDto> CreateAsync(RoleMutationRequest request, CancellationToken ct)
    {
        var name = request.Name.Trim();
        if (await db.Roles.AnyAsync(r => r.Name == name, ct))
            throw new AppException("A role with that name already exists.", StatusCodes.Status409Conflict);

        var permissionKeys = ValidatePermissions(request.PermissionKeys);
        var orgUnitType = request.OrgUnitType ?? throw new AppException("Select an organization unit type.");
        var role = new Role { Name = name, Description = NormalizeDescription(request.Description), OrgUnitType = orgUnitType };
        role.RolePermissions = await BuildRolePermissionsAsync(role, permissionKeys, ct);
        db.Roles.Add(role);
        await db.SaveChangesAsync(ct);
        return ToDto(role, 0);
    }

    public async Task<RoleDto> UpdateAsync(Guid id, RoleMutationRequest request, CancellationToken ct)
    {
        var role = await db.Roles
            .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .SingleOrDefaultAsync(r => r.Id == id, ct);
        if (role is null || !CanManage(role))
            throw new AppException("Role not found.", StatusCodes.Status404NotFound);

        var name = request.Name.Trim();
        if (await db.Roles.AnyAsync(r => r.Id != id && r.Name == name, ct))
            throw new AppException("A role with that name already exists.", StatusCodes.Status409Conflict);

        var orgUnitType = request.OrgUnitType ?? throw new AppException("Select an organization unit type.");
        var orgUnitTypeChanged = role.OrgUnitType != orgUnitType;
        if (orgUnitTypeChanged)
        {
            var hasMismatch = await db.UserRoles
                .AnyAsync(ur => ur.RoleId == id && ur.OrgUnit.UnitType != orgUnitType, ct);
            if (hasMismatch)
                throw new AppException(
                    "Remove this role from employees in other unit types before changing its unit type.",
                    StatusCodes.Status409Conflict);
        }

        var permissionKeys = ValidatePermissions(request.PermissionKeys);
        var permissionsChanged = !role.RolePermissions.Select(rp => rp.Permission.Key)
            .ToHashSet(StringComparer.Ordinal).SetEquals(permissionKeys);
        var nameChanged = !string.Equals(role.Name, name, StringComparison.Ordinal);
        var desiredKeys = permissionKeys.ToHashSet(StringComparer.Ordinal);
        var removedPermissions = role.RolePermissions
            .Where(rp => !desiredKeys.Contains(rp.Permission.Key))
            .ToList();
        if (removedPermissions.Count > 0)
        {
            db.RolePermissions.RemoveRange(removedPermissions);
            role.RolePermissions.RemoveAll(rp => !desiredKeys.Contains(rp.Permission.Key));
        }
        var existingKeys = role.RolePermissions.Select(rp => rp.Permission.Key).ToHashSet(StringComparer.Ordinal);
        var addedKeys = permissionKeys.Where(key => !existingKeys.Contains(key)).ToArray();
        role.RolePermissions.AddRange(await BuildRolePermissionsAsync(role, addedKeys, ct));
        role.Name = name;
        role.Description = NormalizeDescription(request.Description);
        role.OrgUnitType = orgUnitType;
        if (permissionsChanged || nameChanged || orgUnitTypeChanged)
        {
            var affectedUsers = await db.Users
                .Where(user => user.UserRoles.Any(assignment => assignment.RoleId == role.Id))
                .ToListAsync(ct);
            foreach (var user in affectedUsers) user.AuthVersion++;
        }
        await db.SaveChangesAsync(ct);
        var userCount = await db.UserRoles.Where(ur => ur.RoleId == role.Id).Select(ur => ur.UserId).Distinct().CountAsync(ct);
        return ToDto(role, userCount);
    }

    private string[] ValidatePermissions(IReadOnlyCollection<string>? permissionKeys)
    {
        if (permissionKeys is null)
            throw new AppException("Permission keys are required.");
        var keys = permissionKeys.Distinct(StringComparer.Ordinal).ToArray();
        if (keys.Any(key => !Permissions.All.Contains(key, StringComparer.Ordinal)))
            throw new AppException("The request contains an unknown permission.");
        if (keys.Any(key => !currentUser.HasPermission(key)))
            throw new AppException("You cannot grant permissions you do not have.", StatusCodes.Status403Forbidden);
        return keys;
    }

    private async Task<List<RolePermission>> BuildRolePermissionsAsync(Role role, IReadOnlyCollection<string> keys, CancellationToken ct)
    {
        var permissions = await db.Permissions.Where(p => keys.Contains(p.Key)).ToListAsync(ct);
        var existingKeys = permissions.Select(p => p.Key).ToHashSet(StringComparer.Ordinal);
        var missing = keys.Where(key => !existingKeys.Contains(key))
            .Select(key => new Permission { Key = key, Description = Permissions.Descriptions[key] })
            .ToList();
        db.Permissions.AddRange(missing);
        permissions.AddRange(missing);
        var byKey = permissions.ToDictionary(p => p.Key, StringComparer.Ordinal);
        return keys.Select(key => new RolePermission { Role = role, Permission = byKey[key] }).ToList();
    }

    private bool CanManage(Role role) =>
        role.RolePermissions.All(rp => currentUser.HasPermission(rp.Permission.Key));

    private static RoleDto ToDto(Role role, int userCount) =>
        new(role.Id, role.Name, role.Description, role.OrgUnitType, role.RolePermissions.Select(rp => rp.Permission.Key).Order().ToArray(), userCount);

    private static string? NormalizeDescription(string? description) =>
        string.IsNullOrWhiteSpace(description) ? null : description.Trim();
}
