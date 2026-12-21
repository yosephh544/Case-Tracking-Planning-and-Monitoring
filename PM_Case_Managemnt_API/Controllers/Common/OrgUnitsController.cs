using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Controllers.Common;

[ApiController]
[Route("api/v1/admin/org-units")]
[HasPermission(Permissions.OrgUnitManage)]
public sealed class OrgUnitsController(OrganizationAdministrationService administration) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<OrgUnitDto>>>> List(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<OrgUnitDto>>.Ok(await administration.ListAsync(ct));

    [HttpPost]
    public async Task<ActionResult<ApiResponse<OrgUnitDto>>> Create(CreateOrgUnitRequest request, CancellationToken ct)
    {
        var unit = await administration.CreateAsync(request, ct);
        return CreatedAtAction(nameof(List), ApiResponse<OrgUnitDto>.Ok(unit, "Organization unit created."));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<OrgUnitDto>>> Update(Guid id, UpdateOrgUnitRequest request, CancellationToken ct) =>
        ApiResponse<OrgUnitDto>.Ok(await administration.UpdateAsync(id, request, ct), "Organization unit updated.");
}
