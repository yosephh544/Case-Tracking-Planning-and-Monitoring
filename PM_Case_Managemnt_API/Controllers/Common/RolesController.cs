using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Controllers.Common;

[ApiController]
[Route("api/v1/admin/roles")]
[HasPermission(Permissions.RoleManage)]
public sealed class RolesController(RoleAdministrationService administration) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<RoleDto>>>> List(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<RoleDto>>.Ok(await administration.ListAsync(ct));

    [HttpGet("permissions")]
    public ActionResult<ApiResponse<IReadOnlyList<PermissionModuleDto>>> GetPermissions() =>
        ApiResponse<IReadOnlyList<PermissionModuleDto>>.Ok(administration.GetAssignablePermissions());

    [HttpPost]
    public async Task<ActionResult<ApiResponse<RoleDto>>> Create(RoleMutationRequest request, CancellationToken ct)
    {
        var role = await administration.CreateAsync(request, ct);
        return CreatedAtAction(nameof(List), ApiResponse<RoleDto>.Ok(role, "Role created."));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<RoleDto>>> Update(Guid id, RoleMutationRequest request, CancellationToken ct) =>
        ApiResponse<RoleDto>.Ok(await administration.UpdateAsync(id, request, ct), "Role updated.");

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(Guid id, CancellationToken ct)
    {
        await administration.DeleteAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Role deleted.");
    }
}
