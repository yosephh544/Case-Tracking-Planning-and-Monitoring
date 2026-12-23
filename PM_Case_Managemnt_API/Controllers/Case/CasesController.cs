using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/cases")]
[HasPermission(Permissions.CaseView)]
public sealed class CasesController(CaseService cases) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<PagedResult<CaseListItemDto>>>> List([FromQuery] CaseQuery query, CancellationToken ct) =>
        ApiResponse<PagedResult<CaseListItemDto>>.Ok(await cases.ListAsync(query, ct));

    [HttpGet("summary")]
    public async Task<ActionResult<ApiResponse<CaseSummaryDto>>> Summary(CancellationToken ct) =>
        ApiResponse<CaseSummaryDto>.Ok(await cases.GetSummaryAsync(ct));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponse<CaseDetailDto>>> Get(Guid id, CancellationToken ct) =>
        ApiResponse<CaseDetailDto>.Ok(await cases.GetAsync(id, ct));
}
