using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Sms;

namespace PM_Case_Managemnt_API.Controllers.Common;

[ApiController]
[Route("api/v1/admin")]
[HasPermission(Permissions.SmsTemplateManage)]
public sealed class SmsController(SmsAdministrationService sms) : ControllerBase
{
    [HttpGet("sms-templates")]
    public async Task<ActionResult<ApiResponse<SmsOverviewDto>>> Overview(CancellationToken ct) =>
        ApiResponse<SmsOverviewDto>.Ok(await sms.GetOverviewAsync(ct));

    // Suggested name and message for the chosen event, case type and language.
    [HttpGet("sms-templates/draft")]
    public async Task<ActionResult<ApiResponse<SmsTemplateDraftDto>>> Draft(
        [FromQuery] string eventKey, [FromQuery] Guid? caseTypeId, [FromQuery] Language language, CancellationToken ct) =>
        ApiResponse<SmsTemplateDraftDto>.Ok(await sms.DraftAsync(eventKey, caseTypeId, language, ct));

    [HttpPost("sms-templates")]
    public async Task<ActionResult<ApiResponse<SmsTemplateDto>>> Create(SmsTemplateRequest request, CancellationToken ct) =>
        ApiResponse<SmsTemplateDto>.Ok(await sms.CreateTemplateAsync(request, ct), "Template created.");

    [HttpPut("sms-templates/{id:guid}")]
    public async Task<ActionResult<ApiResponse<SmsTemplateDto>>> Update(Guid id, SmsTemplateRequest request, CancellationToken ct) =>
        ApiResponse<SmsTemplateDto>.Ok(await sms.UpdateTemplateAsync(id, request, ct), "Template saved.");

    [HttpDelete("sms-templates/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> Delete(Guid id, CancellationToken ct)
    {
        await sms.DeleteTemplateAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Template deleted.");
    }

    [HttpPost("sms-templates/test")]
    public async Task<ActionResult<ApiResponse<SmsTestResultDto>>> Test(SmsTestRequest request, CancellationToken ct) =>
        ApiResponse<SmsTestResultDto>.Ok(await sms.SendTestAsync(request, ct));

    [HttpGet("sms-messages")]
    public async Task<ActionResult<ApiResponse<PagedResult<SmsMessageDto>>>> Messages([FromQuery] SmsMessageQuery query, CancellationToken ct) =>
        ApiResponse<PagedResult<SmsMessageDto>>.Ok(await sms.ListMessagesAsync(query, ct));

    [HttpPost("sms-messages/{id:guid}/retry")]
    public async Task<ActionResult<ApiResponse<SmsMessageDto>>> Retry(Guid id, CancellationToken ct) =>
        ApiResponse<SmsMessageDto>.Ok(await sms.RetryAsync(id, ct), "Message queued again.");
}
