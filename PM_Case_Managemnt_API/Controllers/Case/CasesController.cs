using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/cases")]
[HasPermission(Permissions.CaseView)]
public sealed class CasesController(
    CaseService cases, CaseQueueService queue, CaseWorkflowService workflow, CaseAssignmentService assignment) : ControllerBase
{
    // All documents of one registration together.
    private const long MaxUploadBytes = 100L * 1024 * 1024;

    [HttpGet]
    public async Task<ActionResult<ApiResponse<PagedResult<CaseListItemDto>>>> List([FromQuery] CaseQuery query, CancellationToken ct) =>
        ApiResponse<PagedResult<CaseListItemDto>>.Ok(await cases.ListAsync(query, ct));

    [HttpGet("summary")]
    public async Task<ActionResult<ApiResponse<CaseSummaryDto>>> Summary(CancellationToken ct) =>
        ApiResponse<CaseSummaryDto>.Ok(await cases.GetSummaryAsync(ct));

    [HttpGet("queue")]
    [HasPermission(Permissions.CaseDecide)]
    public async Task<ActionResult<ApiResponse<PagedResult<CaseQueueItemDto>>>> Queue([FromQuery] CaseQueueQuery query, CancellationToken ct) =>
        ApiResponse<PagedResult<CaseQueueItemDto>>.Ok(await queue.ListAsync(query, ct));

    [HttpGet("queue/summary")]
    [HasPermission(Permissions.CaseDecide)]
    public async Task<ActionResult<ApiResponse<CaseQueueSummaryDto>>> QueueSummary(CancellationToken ct) =>
        ApiResponse<CaseQueueSummaryDto>.Ok(await queue.GetSummaryAsync(ct));

    [HttpGet("intake")]
    [HasPermission(Permissions.CaseCreate)]
    public async Task<ActionResult<ApiResponse<CaseIntakeCatalogDto>>> Intake(CancellationToken ct) =>
        ApiResponse<CaseIntakeCatalogDto>.Ok(await cases.GetIntakeCatalogAsync(ct));

    [HttpPost]
    [HasPermission(Permissions.CaseCreate)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxUploadBytes)]
    public async Task<ActionResult<ApiResponse<CreatedCaseDto>>> Create([FromForm] CreateCaseForm form, CancellationToken ct)
    {
        var created = await cases.CreateAsync(form, Request.Form.Files, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, ApiResponse<CreatedCaseDto>.Ok(created, $"Case {created.CaseNumber} registered."));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponse<CaseDetailDto>>> Get(Guid id, CancellationToken ct) =>
        ApiResponse<CaseDetailDto>.Ok(await cases.GetAsync(id, ct));

    // Permission (CaseCreate or CaseDecide) is checked in the service.
    [HttpPost("{id:guid}/close")]
    public async Task<ActionResult<ApiResponse<CaseDetailDto>>> Close(Guid id, CloseCaseRequest request, CancellationToken ct) =>
        ApiResponse<CaseDetailDto>.Ok(await cases.CloseAsync(id, request, ct), "Case closed.");

    [HttpPut("{id:guid}/applicant")]
    [HasPermission(Permissions.CaseCreate)]
    public async Task<ActionResult<ApiResponse<CaseDetailDto>>> UpdateApplicant(Guid id, UpdateCaseApplicantRequest request, CancellationToken ct) =>
        ApiResponse<CaseDetailDto>.Ok(await cases.UpdateApplicantAsync(id, request, ct), "Applicant updated.");

    // Permission (CaseCreate or CaseDecide) is checked in the service: either role may add documents.
    [HttpPost("{id:guid}/attachments")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxUploadBytes)]
    public async Task<ActionResult<ApiResponse<CaseAttachmentDto>>> Upload(
        Guid id, [FromForm] Guid requiredFileId, IFormFile? file, CancellationToken ct) =>
        ApiResponse<CaseAttachmentDto>.Ok(await cases.UploadDocumentAsync(id, requiredFileId, file, ct), "Document uploaded.");

    [HttpPost("{id:guid}/subcases/{subcaseId:guid}/actions")]
    [HasPermission(Permissions.CaseDecide)]
    public async Task<ActionResult<ApiResponse<CaseDetailDto>>> Act(Guid id, Guid subcaseId, SubcaseActionRequest request, CancellationToken ct) =>
        ApiResponse<CaseDetailDto>.Ok(await workflow.ActAsync(id, subcaseId, request, ct), request.Action switch
        {
            SubcaseAction.Start => "Subcase started.",
            SubcaseAction.Approve => "Subcase approved.",
            SubcaseAction.Return => "Returned to the applicant.",
            _ => "Case rejected.",
        });

    [HttpGet("{id:guid}/subcases/{subcaseId:guid}/assignees")]
    [HasPermission(Permissions.CaseReassign)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SubcaseAssigneeDto>>>> Assignees(Guid id, Guid subcaseId, CancellationToken ct) =>
        ApiResponse<IReadOnlyList<SubcaseAssigneeDto>>.Ok(await assignment.ListAssigneesAsync(id, subcaseId, ct));

    [HttpPost("{id:guid}/subcases/{subcaseId:guid}/assign")]
    [HasPermission(Permissions.CaseReassign)]
    public async Task<ActionResult<ApiResponse<CaseDetailDto>>> Assign(Guid id, Guid subcaseId, AssignSubcaseRequest request, CancellationToken ct)
    {
        await assignment.ReassignAsync(id, subcaseId, request, ct);
        return ApiResponse<CaseDetailDto>.Ok(await cases.GetAsync(id, ct), request.UserId is null ? "Returned to the unit queue." : "Subcase reassigned.");
    }

    [HttpGet("{id:guid}/attachments/{attachmentId:guid}")]
    public async Task<IActionResult> Download(Guid id, Guid attachmentId, CancellationToken ct)
    {
        var (content, contentType, fileName) = await cases.OpenAttachmentAsync(id, attachmentId, ct);
        return File(content, contentType, fileName);
    }
}
