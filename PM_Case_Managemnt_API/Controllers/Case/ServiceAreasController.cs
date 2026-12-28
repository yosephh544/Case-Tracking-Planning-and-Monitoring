using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/admin/service-areas")]
[HasPermission(Permissions.WorkflowManage)]
public sealed class ServiceAreasController(ServiceAreaAdministrationService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ServiceAreaDto>>>> List(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<ServiceAreaDto>>.Ok(await service.ListAsync(ct));

    [HttpGet("unit-options")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<UnitOptionDto>>>> UnitOptions(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<UnitOptionDto>>.Ok(await service.ListUnitOptionsAsync(ct));

    [HttpPost]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ServiceAreaDto>>>> Create(CreateServiceAreasRequest request, CancellationToken ct)
    {
        var created = await service.CreateAsync(request, ct);
        var message = created.Count == 1 ? "Service area created." : $"{created.Count} service areas created.";
        return CreatedAtAction(nameof(List), ApiResponse<IReadOnlyList<ServiceAreaDto>>.Ok(created, message));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<ServiceAreaDto>>> Update(Guid id, UpdateServiceAreaRequest request, CancellationToken ct) =>
        ApiResponse<ServiceAreaDto>.Ok(await service.UpdateAsync(id, request, ct), "Service area updated.");

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(Guid id, CancellationToken ct)
    {
        await service.DeleteAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Service area deleted.");
    }
}
