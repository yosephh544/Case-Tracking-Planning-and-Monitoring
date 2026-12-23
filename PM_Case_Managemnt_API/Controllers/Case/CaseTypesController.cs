using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/admin/case-types")]
[HasPermission(Permissions.WorkflowManage)]
public sealed class CaseTypesController(CaseTypeAdministrationService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<CaseTypeCatalogDto>>> List(CancellationToken ct) =>
        ApiResponse<CaseTypeCatalogDto>.Ok(await service.ListAsync(ct));

    [HttpPost]
    public async Task<ActionResult<ApiResponse<CaseTypeDto>>> Create(CreateCaseTypeRequest request, CancellationToken ct)
    {
        var created = await service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(List), ApiResponse<CaseTypeDto>.Ok(created, "Case type created."));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<CaseTypeDto>>> Update(Guid id, UpdateCaseTypeRequest request, CancellationToken ct) =>
        ApiResponse<CaseTypeDto>.Ok(await service.UpdateAsync(id, request, ct), "Case type updated.");

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(Guid id, CancellationToken ct)
    {
        await service.DeleteAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Case type deleted.");
    }
}
