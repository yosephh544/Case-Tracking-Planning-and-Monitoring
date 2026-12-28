using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/admin/case-routing")]
[HasPermission(Permissions.WorkflowManage)]
public sealed class CaseRoutingController(CaseRoutingAdministrationService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<CaseRoutingOverviewDto>>> Overview(CancellationToken ct) =>
        ApiResponse<CaseRoutingOverviewDto>.Ok(await service.GetOverviewAsync(ct));

    [HttpPost]
    public async Task<ActionResult<ApiResponse<CaseRoutingRuleDto>>> Create(CaseRoutingRuleRequest request, CancellationToken ct) =>
        ApiResponse<CaseRoutingRuleDto>.Ok(await service.CreateAsync(request, ct), "Routing rule created.");

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<CaseRoutingRuleDto>>> Update(Guid id, CaseRoutingRuleRequest request, CancellationToken ct) =>
        ApiResponse<CaseRoutingRuleDto>.Ok(await service.UpdateAsync(id, request, ct), "Routing rule saved.");

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(Guid id, CancellationToken ct)
    {
        await service.DeleteAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Routing rule deleted.");
    }
}
