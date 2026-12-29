using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Controllers.Common;

// Reference use of the shared pieces: permission check, org scope, tenant filter, pagination, ApiResponse.
[ApiController]
[Route("api/v1/users")]
public sealed class UsersController(
    AppDbContext db,
    ICurrentUser currentUser,
    UserAdministrationService administration,
    OrganizationAdministrationService organizations) : ControllerBase
{
    [HasPermission(Permissions.UserView)]
    [HttpGet]
    public async Task<ActionResult<ApiResponse<PagedResult<UserListItemDto>>>> List([FromQuery] UserListRequest request, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var scope = currentUser.OrgPath ?? "\0";
        var query = db.Users.AsNoTracking().Where(u => u.OrgUnit.Path.StartsWith(scope));

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var s = request.Search.Trim();
            query = query.Where(u => u.Username.Contains(s) || u.FullName.Contains(s) || (u.Email != null && u.Email.Contains(s))
                || (u.PhoneNumber != null && u.PhoneNumber.Contains(s)) || (u.Position != null && u.Position.Name.Contains(s)));
        }

        // A unit includes the employees of every unit under it.
        if (request.OrgUnitId is { } unitId)
        {
            var unitPath = await db.OrgUnits.AsNoTracking().Where(o => o.Id == unitId).Select(o => o.Path).SingleOrDefaultAsync(ct) ?? "\0";
            query = query.Where(u => u.OrgUnit.Path.StartsWith(unitPath));
        }

        if (request.Status is { } status)
            query = query.Where(u => u.Status == status);

        var page = await query.OrderBy(u => u.FullName).ThenBy(u => u.Id)
            .Select(u => new UserListItemDto(
                u.Id, u.Username, u.FullName, u.Email, u.PhoneNumber, u.Position != null ? u.Position.Name : null,
                u.Status, u.OrgUnit.Name, u.LastLoginAt, u.LockoutEndUtc > now))
            .ToPagedResultAsync(request, ct);

        return ApiResponse<PagedResult<UserListItemDto>>.Ok(page);
    }

    [HasPermission(Permissions.UserView)]
    [HttpGet("summary")]
    public async Task<ActionResult<ApiResponse<DashboardSummaryDto>>> Summary(CancellationToken ct)
    {
        var scope = currentUser.OrgPath ?? "\0";
        var users = db.Users.AsNoTracking().Where(u => u.OrgUnit.Path.StartsWith(scope));
        var summary = new DashboardSummaryDto(
            await users.CountAsync(ct),
            await users.CountAsync(u => u.Status == UserStatus.Active, ct),
            await users.CountAsync(u => u.Status == UserStatus.Inactive, ct),
            await users.CountAsync(u => u.Status == UserStatus.Locked, ct));
        return ApiResponse<DashboardSummaryDto>.Ok(summary);
    }

    [HasPermission(Permissions.UserView)]
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponse<UserDetailDto>>> Get(Guid id, CancellationToken ct) =>
        ApiResponse<UserDetailDto>.Ok(await administration.GetAsync(id, ct));

    [HasPermission(Permissions.UserManage)]
    [HttpGet("assignable-roles")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<UserRoleDto>>>> AssignableRoles(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<UserRoleDto>>.Ok(await administration.GetAssignableRolesAsync(ct));

    [HasPermission(Permissions.UserManage)]
    [HttpGet("assignable-org-units")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<OrgUnitDto>>>> AssignableOrgUnits(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<OrgUnitDto>>.Ok(await organizations.ListAsync(ct));

    [HasPermission(Permissions.UserManage)]
    [HttpGet("assignable-service-areas")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<StaffAreaOptionDto>>>> AssignableServiceAreas(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<StaffAreaOptionDto>>.Ok(await administration.ListStaffAreasAsync(ct));

    [HasPermission(Permissions.UserManage)]
    [HttpPost]
    public async Task<ActionResult<ApiResponse<UserDetailDto>>> Create(CreateUserRequest request, CancellationToken ct)
    {
        var user = await administration.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = user.Id }, ApiResponse<UserDetailDto>.Ok(user, "User created."));
    }

    [HasPermission(Permissions.UserManage)]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<UserDetailDto>>> Update(Guid id, UpdateUserRequest request, CancellationToken ct) =>
        ApiResponse<UserDetailDto>.Ok(await administration.UpdateAsync(id, request, ct), "User updated.");

    [HasPermission(Permissions.UserManage)]
    [HttpPatch("{id:guid}/status")]
    public async Task<ActionResult<ApiResponse<UserDetailDto>>> SetStatus(Guid id, SetUserStatusRequest request, CancellationToken ct) =>
        ApiResponse<UserDetailDto>.Ok(await administration.SetStatusAsync(id, request.Status!.Value, ct), "User status updated.");

    [HasPermission(Permissions.UserManage)]
    [HttpPost("{id:guid}/reset-password")]
    public async Task<ActionResult<ApiResponse<UserDetailDto>>> ResetPassword(Guid id, ResetPasswordRequest request, CancellationToken ct) =>
        ApiResponse<UserDetailDto>.Ok(await administration.ResetPasswordAsync(id, request.PasswordHash, ct), "Password reset. The user must change it at next sign-in.");

    [HasPermission(Permissions.UserManage)]
    [HttpPost("{id:guid}/unlock")]
    public async Task<ActionResult<ApiResponse<UserDetailDto>>> Unlock(Guid id, CancellationToken ct) =>
        ApiResponse<UserDetailDto>.Ok(await administration.UnlockAsync(id, ct), "Account unlocked.");
}
