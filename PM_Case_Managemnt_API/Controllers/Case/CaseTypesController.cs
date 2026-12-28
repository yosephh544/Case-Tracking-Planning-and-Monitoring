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

    [HttpGet("role-options")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SubcaseRoleOptionDto>>>> RoleOptions(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<SubcaseRoleOptionDto>>.Ok(await service.ListRoleOptionsAsync(ct));

    [HttpGet("unit-options")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<UnitOptionDto>>>> UnitOptions(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<UnitOptionDto>>.Ok(await service.ListUnitOptionsAsync(ct));

    [HttpGet("{caseTypeId:guid}/subcases")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SubcaseDefinitionDto>>>> Subcases(Guid caseTypeId, CancellationToken ct) =>
        ApiResponse<IReadOnlyList<SubcaseDefinitionDto>>.Ok(await service.ListSubcasesAsync(caseTypeId, ct));

    [HttpPost("{caseTypeId:guid}/subcases")]
    public async Task<ActionResult<ApiResponse<SubcaseDefinitionDto>>> CreateSubcase(
        Guid caseTypeId, CreateSubcaseDefinitionRequest request, CancellationToken ct)
    {
        var created = await service.CreateSubcaseAsync(caseTypeId, request, ct);
        return CreatedAtAction(nameof(Subcases), new { caseTypeId }, ApiResponse<SubcaseDefinitionDto>.Ok(created, "Subcase added."));
    }

    [HttpPut("{caseTypeId:guid}/subcases/{id:guid}")]
    public async Task<ActionResult<ApiResponse<SubcaseDefinitionDto>>> UpdateSubcase(
        Guid caseTypeId, Guid id, UpdateSubcaseDefinitionRequest request, CancellationToken ct) =>
        ApiResponse<SubcaseDefinitionDto>.Ok(await service.UpdateSubcaseAsync(caseTypeId, id, request, ct), "Subcase updated.");

    [HttpDelete("{caseTypeId:guid}/subcases/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteSubcase(Guid caseTypeId, Guid id, CancellationToken ct)
    {
        await service.DeleteSubcaseAsync(caseTypeId, id, ct);
        return ApiResponse<object>.Ok(new { }, "Subcase deleted.");
    }
}
