using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[AllowAnonymous]
[Route("api/v1/public/services")]
public sealed class PublicServicesController(PublicServiceCatalogService catalog) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<PublicServiceDto>>>> List(CancellationToken ct) =>
        ApiResponse<IReadOnlyList<PublicServiceDto>>.Ok(await catalog.GetServicesAsync(ct));
}
