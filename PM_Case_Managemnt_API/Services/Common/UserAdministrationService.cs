using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed class UserAdministrationService(
    AppDbContext db,
    ICurrentUser currentUser,
    IPasswordHasher<User> hasher)
{
    public async Task<IReadOnlyList<UserRoleDto>> GetAssignableRolesAsync(CancellationToken ct)
    {
        var roles = await db.Roles
            .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .OrderBy(r => r.Name)
            .ToListAsync(ct);
        return roles.Where(r => r.RolePermissions.All(rp => currentUser.HasPermission(rp.Permission.Key)))
            .Select(r => new UserRoleDto(r.Id, r.Name, r.OrgUnitType))
            .ToArray();
    }

    public async Task<IReadOnlyList<StaffAreaOptionDto>> ListStaffAreasAsync(CancellationToken ct)
    {
        var areas = await db.ServiceAreas.AsNoTracking().OrderBy(a => a.Name).ToListAsync(ct);
        var tree = new ServiceAreaTree(areas);
        return areas.Select(a => new StaffAreaOptionDto(
                a.Id, a.Name, tree.Label(a.Id), a.OrgUnitId, a.OrgUnit?.Name))
            .ToArray();
    }

    public async Task<UserDetailDto> GetAsync(Guid id, CancellationToken ct)
    {
        var user = await FindInScopeAsync(id, ct);
        return ToDto(user);
    }

    public async Task<UserDetailDto> CreateAsync(CreateUserRequest request, CancellationToken ct)
    {
        var username = request.Username.Trim();
        if (await db.Users.IgnoreQueryFilters().AnyAsync(u => u.Username == username, ct))
            throw new AppException("That username is already in use.", StatusCodes.Status409Conflict);

        var unit = await FindOrgUnitInScopeAsync(request.OrgUnitId, ct);
        var roles = await ResolveRolesAsync(request.RoleIds, unit, ct);
        var position = await ResolvePositionAsync(request.PositionId, unit, null, ct);
        var area = await ResolveServiceAreaAsync(request.ServiceAreaId, unit, ct);
        var user = new User
        {
            Username = username,
            FullName = request.FullName.Trim(),
            Email = NormalizeEmail(request.Email),
            PhoneNumber = NormalizePhone(request.PhoneNumber),
            PositionId = position?.Id,
            Position = position,
            PasswordHash = "",
            OrgUnit = unit,
            OrgUnitId = unit.Id,
            ServiceArea = area,
            ServiceAreaId = area?.Id,
            MustChangePassword = true,
        };
        user.PasswordHash = hasher.HashPassword(user, request.PasswordHash);
        user.UserRoles = roles.Select(role => new UserRole
        {
            User = user,
            Role = role,
            OrgUnitId = unit.Id,
        }).ToList();

        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    public async Task<UserDetailDto> UpdateAsync(Guid id, UpdateUserRequest request, CancellationToken ct)
    {
        var user = await FindInScopeAsync(id, ct);
        var unit = await FindOrgUnitInScopeAsync(request.OrgUnitId, ct);
        var roles = await ResolveRolesAsync(request.RoleIds, unit, ct);
        var position = await ResolvePositionAsync(request.PositionId, unit, user.PositionId, ct);
        var area = await ResolveServiceAreaAsync(request.ServiceAreaId, unit, ct);

        if (currentUser.UserId == user.Id
            && (unit.Id != user.OrgUnitId || area?.Id != user.ServiceAreaId || !roles.Select(r => r.Id).Order().SequenceEqual(user.UserRoles.Select(ur => ur.RoleId).Order())))
        {
            throw new AppException("You cannot change your own organization unit, branch or roles.", StatusCodes.Status403Forbidden);
        }

        var assignmentsChanged = unit.Id != user.OrgUnitId
            || area?.Id != user.ServiceAreaId
            || !roles.Select(r => r.Id).Order().SequenceEqual(user.UserRoles.Select(ur => ur.RoleId).Order());

        user.FullName = request.FullName.Trim();
        user.Email = NormalizeEmail(request.Email);
        user.PhoneNumber = NormalizePhone(request.PhoneNumber);
        user.PositionId = position?.Id;
        user.Position = position;
        user.OrgUnit = unit;
        user.OrgUnitId = unit.Id;
        user.ServiceArea = area;
        user.ServiceAreaId = area?.Id;

        if (assignmentsChanged)
        {
            user.AuthVersion++;
            var desiredRoleIds = roles.Select(role => role.Id).ToHashSet();
            if (unit.Id != user.UserRoles.FirstOrDefault()?.OrgUnitId)
            {
                db.UserRoles.RemoveRange(user.UserRoles);
                user.UserRoles.Clear();
                user.UserRoles.AddRange(roles.Select(role => new UserRole
                {
                    UserId = user.Id,
                    User = user,
                    RoleId = role.Id,
                    Role = role,
                    OrgUnitId = unit.Id,
                }));
            }
            else
            {
                var removed = user.UserRoles.Where(assignment => !desiredRoleIds.Contains(assignment.RoleId)).ToList();
                db.UserRoles.RemoveRange(removed);
                user.UserRoles.RemoveAll(assignment => !desiredRoleIds.Contains(assignment.RoleId));
                var existingRoleIds = user.UserRoles.Select(assignment => assignment.RoleId).ToHashSet();
                user.UserRoles.AddRange(roles.Where(role => !existingRoleIds.Contains(role.Id)).Select(role => new UserRole
                {
                    UserId = user.Id,
                    User = user,
                    RoleId = role.Id,
                    Role = role,
                    OrgUnitId = unit.Id,
                }));
            }
            await RevokeRefreshTokensAsync(user.Id, ct);
        }
        await db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    public async Task<UserDetailDto> SetStatusAsync(Guid id, UserStatus status, CancellationToken ct)
    {
        if (!Enum.IsDefined(status))
            throw new AppException("Invalid user status.");
        var user = await FindInScopeAsync(id, ct);
        if (currentUser.UserId == user.Id)
            throw new AppException("You cannot change your own account status.", StatusCodes.Status403Forbidden);

        if (user.Status != status)
        {
            user.Status = status;
            user.AuthVersion++;
            user.LockoutEndUtc = null;
            user.FailedLoginCount = 0;
            await RevokeRefreshTokensAsync(user.Id, ct);
            await db.SaveChangesAsync(ct);
        }

        return ToDto(user);
    }

    // The admin sets a temporary password; the user must replace it at next sign-in, and every session ends.
    public async Task<UserDetailDto> ResetPasswordAsync(Guid id, string passwordHash, CancellationToken ct)
    {
        var user = await FindInScopeAsync(id, ct);
        if (currentUser.UserId == user.Id)
            throw new AppException("Use Change password for your own account.", StatusCodes.Status403Forbidden);

        user.PasswordHash = hasher.HashPassword(user, passwordHash);
        user.MustChangePassword = true;
        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        user.AuthVersion++;
        await RevokeRefreshTokensAsync(user.Id, ct);
        await db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    // Clears a lockout from failed sign-ins (FR-01) without touching the password.
    public async Task<UserDetailDto> UnlockAsync(Guid id, CancellationToken ct)
    {
        var user = await FindInScopeAsync(id, ct);
        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        if (user.Status == UserStatus.Locked) user.Status = UserStatus.Active;
        await db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    private async Task<User> FindInScopeAsync(Guid id, CancellationToken ct)
    {
        var user = await db.Users
            .Include(u => u.OrgUnit)
            .Include(u => u.Position)
            .Include(u => u.ServiceArea)
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .SingleOrDefaultAsync(u => u.Id == id, ct);
        if (user is null || !currentUser.IsInScope(user.OrgUnit.Path))
            throw new AppException("User not found.", StatusCodes.Status404NotFound);
        return user;
    }

    private async Task<OrgUnit> FindOrgUnitInScopeAsync(Guid id, CancellationToken ct)
    {
        var unit = await db.OrgUnits.SingleOrDefaultAsync(u => u.Id == id, ct);
        if (unit is null || !currentUser.IsInScope(unit.Path))
            throw new AppException("Organization unit not found.", StatusCodes.Status404NotFound);
        return unit;
    }

    private async Task<List<Role>> ResolveRolesAsync(IReadOnlyCollection<Guid>? roleIds, OrgUnit unit, CancellationToken ct)
    {
        if (roleIds is null)
            throw new AppException("Role assignments are required.");
        var ids = roleIds.Distinct().ToArray();
        if (ids.Length == 0)
            throw new AppException("Assign at least one role.");
        if (ids.Length != roleIds.Count)
            throw new AppException("Role assignments must not contain duplicates.");

        var roles = await db.Roles
            .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .Where(r => ids.Contains(r.Id))
            .ToListAsync(ct);
        if (roles.Count != ids.Length)
            throw new AppException("One or more roles were not found.", StatusCodes.Status404NotFound);
        if (roles.Any(r => r.RolePermissions.Any(rp => !currentUser.HasPermission(rp.Permission.Key))))
            throw new AppException("You cannot assign a role with permissions you do not have.", StatusCodes.Status403Forbidden);
        if (roles.Any(r => r.OrgUnitType != unit.UnitType))
            throw new AppException($"One or more selected roles do not apply to {unit.UnitType} units.");
        return roles;
    }

    // A branch-based unit needs the area each employee covers; the area must be served by that
    // unit or a unit below it, so work never crosses branches.
    private async Task<ServiceArea?> ResolveServiceAreaAsync(Guid? areaId, OrgUnit unit, CancellationToken ct)
    {
        if (areaId is null)
        {
            if (unit.UnitType == OrgUnitType.Branch)
                throw new AppException("Select the branch or service area this employee works in.");
            return null;
        }

        var area = await db.ServiceAreas.SingleOrDefaultAsync(a => a.Id == areaId, ct)
            ?? throw new AppException("Service area not found.", StatusCodes.Status404NotFound);
        var tree = new ServiceAreaTree(await db.ServiceAreas.AsNoTracking().ToListAsync(ct));
        if (tree.ServingUnitId(area.Id) is not { } servingId)
            throw new AppException("That area has no serving branch yet. Assign one under Service areas.");
        var servingUnit = await db.OrgUnits.AsNoTracking().SingleOrDefaultAsync(u => u.Id == servingId, ct)
            ?? throw new AppException("The branch serving that area was not found.", StatusCodes.Status409Conflict);
        if (servingUnit.Id != unit.Id && !servingUnit.Path.StartsWith(unit.Path, StringComparison.Ordinal))
            throw new AppException($"{area.Name} is served by {servingUnit.Name}, not {unit.Name}.");
        return area;
    }

    // A position of the unit's type; an inactive one only when the employee already holds it.
    private async Task<Position?> ResolvePositionAsync(Guid? positionId, OrgUnit unit, Guid? heldPositionId, CancellationToken ct)
    {
        if (positionId is not { } id) return null;
        var position = await db.Positions.SingleOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new AppException("Position not found.", StatusCodes.Status404NotFound);
        if (position.UnitType != unit.UnitType)
            throw new AppException($"\"{position.Name}\" is not a position for {unit.UnitType} units.");
        if (!position.IsActive && position.Id != heldPositionId)
            throw new AppException($"\"{position.Name}\" is no longer in use. Select another position.");
        return position;
    }

    private async Task RevokeRefreshTokensAsync(Guid userId, CancellationToken ct)
    {
        var tokens = await db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null).ToListAsync(ct);
        foreach (var token in tokens) token.RevokedAt = DateTime.UtcNow;
    }

    private static string? NormalizePhone(string? phone) =>
        string.IsNullOrWhiteSpace(phone)
            ? null
            : ApplicantRules.NormalizeMobile(phone) ?? throw new AppException("Enter an Ethiopian mobile number, e.g. 0911000000.");

    private static string? NormalizeEmail(string? email) =>
        string.IsNullOrWhiteSpace(email) ? null : email.Trim();

    private static UserDetailDto ToDto(User user) =>
        new(user.Id, user.Username, user.FullName, user.Email, user.PhoneNumber, user.PositionId, user.Position?.Name,
            user.Status, user.OrgUnitId, user.OrgUnit.Name, user.ServiceAreaId, user.ServiceArea?.Name,
            user.LastLoginAt, user.MustChangePassword, user.LockoutEndUtc > DateTime.UtcNow, user.UserRoles.Select(ur => new UserRoleDto(ur.RoleId, ur.Role.Name, ur.Role.OrgUnitType)).OrderBy(r => r.Name).ToArray());
}
