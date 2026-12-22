using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Controllers.Common;

[ApiController]
[Route("api/v1/admin")]
public sealed class SettingsController(SettingsAdministrationService settings) : ControllerBase
{
    [HasPermission(Permissions.SmsTemplateManage)]
    [HttpGet("sms-templates")]
    public async Task<ActionResult<ApiResponse<List<SmsTemplateDto>>>> SmsTemplates(CancellationToken ct) =>
        ApiResponse<List<SmsTemplateDto>>.Ok(await settings.ListSmsTemplatesAsync(ct));

    [HasPermission(Permissions.SmsTemplateManage)]
    [HttpPut("sms-templates/{key}")]
    public async Task<ActionResult<ApiResponse<SmsTemplateDto>>> SaveSmsTemplate(string key, SmsTemplateRequest request, CancellationToken ct) =>
        ApiResponse<SmsTemplateDto>.Ok(await settings.SaveSmsTemplateAsync(key, request, ct), "Template saved.");

    [HasPermission(Permissions.TenantManage)]
    [HttpGet("tenant")]
    public async Task<ActionResult<ApiResponse<TenantSettingsDto>>> Tenant(CancellationToken ct) =>
        ApiResponse<TenantSettingsDto>.Ok(await settings.GetTenantAsync(ct));

    [HasPermission(Permissions.TenantManage)]
    [HttpPut("tenant")]
    public async Task<ActionResult<ApiResponse<TenantSettingsDto>>> SaveTenant(TenantSettingsRequest request, CancellationToken ct) =>
        ApiResponse<TenantSettingsDto>.Ok(await settings.SaveTenantAsync(request, ct), "Settings saved.");

    [HasPermission(Permissions.AuditView)]
    [HttpGet("audit-logs")]
    public async Task<ActionResult<ApiResponse<PagedResult<AuditLogDto>>>> AuditLogs([FromQuery] AuditQuery query, CancellationToken ct) =>
        ApiResponse<PagedResult<AuditLogDto>>.Ok(await settings.ListAuditAsync(query, ct));

    [HasPermission(Permissions.AuditView)]
    [HttpGet("audit-logs/entity-types")]
    public ActionResult<ApiResponse<IReadOnlyList<string>>> AuditEntityTypes() =>
        ApiResponse<IReadOnlyList<string>>.Ok(settings.ListAuditEntityTypes());
}
