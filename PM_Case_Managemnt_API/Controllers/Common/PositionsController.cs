using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Controllers.Common;

// Job titles per unit type. Managed by whoever manages employees, who also picks them on the employee form.
[ApiController]
[Route("api/v1/admin/positions")]
[HasPermission(Permissions.UserManage)]
public sealed class PositionsController(PositionAdministrationService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<List<PositionDto>>>> List(CancellationToken ct) =>
        ApiResponse<List<PositionDto>>.Ok(await service.ListAsync(ct));

    [HttpPost]
    public async Task<ActionResult<ApiResponse<PositionDto>>> Create(CreatePositionRequest request, CancellationToken ct)
    {
        var created = await service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(List), ApiResponse<PositionDto>.Ok(created, "Position created."));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<PositionDto>>> Update(Guid id, UpdatePositionRequest request, CancellationToken ct) =>
        ApiResponse<PositionDto>.Ok(await service.UpdateAsync(id, request, ct), "Position updated.");

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(Guid id, CancellationToken ct)
    {
        await service.DeleteAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Position deleted.");
    }
}
