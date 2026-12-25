using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/admin/required-files")]
[HasPermission(Permissions.WorkflowManage)]
public sealed class RequiredFilesController(RequiredFileAdministrationService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<List<RequiredFileDto>>>> List(CancellationToken ct) =>
        ApiResponse<List<RequiredFileDto>>.Ok(await service.ListAsync(ct));

    [HttpPost]
    public async Task<ActionResult<ApiResponse<RequiredFileDto>>> Create(CreateRequiredFileRequest request, CancellationToken ct)
    {
        var created = await service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(List), ApiResponse<RequiredFileDto>.Ok(created, "Required file created."));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<RequiredFileDto>>> Update(Guid id, UpdateRequiredFileRequest request, CancellationToken ct) =>
        ApiResponse<RequiredFileDto>.Ok(await service.UpdateAsync(id, request, ct), "Required file updated.");

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(Guid id, CancellationToken ct)
    {
        await service.DeleteAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Required file deleted.");
    }
}
