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

    [HasPermission(Permissions.TenantManage)]
    [HttpGet("budget-years")]
    public async Task<ActionResult<ApiResponse<List<BudgetYearDto>>>> BudgetYears(CancellationToken ct) =>
        ApiResponse<List<BudgetYearDto>>.Ok(await settings.ListBudgetYearsAsync(ct));

    [HasPermission(Permissions.TenantManage)]
    [HttpPost("budget-years")]
    public async Task<ActionResult<ApiResponse<BudgetYearDto>>> CreateBudgetYear(CreateBudgetYearRequest request, CancellationToken ct)
    {
        var created = await settings.CreateBudgetYearAsync(request, ct);
        return CreatedAtAction(nameof(BudgetYears), ApiResponse<BudgetYearDto>.Ok(created, "Budget year created."));
    }

    [HasPermission(Permissions.TenantManage)]
    [HttpPut("budget-years/{id:guid}")]
    public async Task<ActionResult<ApiResponse<BudgetYearDto>>> UpdateBudgetYear(Guid id, UpdateBudgetYearRequest request, CancellationToken ct) =>
        ApiResponse<BudgetYearDto>.Ok(await settings.UpdateBudgetYearAsync(id, request, ct), "Budget year updated.");

    [HasPermission(Permissions.TenantManage)]
    [HttpPost("budget-years/{id:guid}/activate")]
    public async Task<ActionResult<ApiResponse<BudgetYearDto>>> ActivateBudgetYear(Guid id, CancellationToken ct) =>
        ApiResponse<BudgetYearDto>.Ok(await settings.ActivateBudgetYearAsync(id, ct), "Budget year activated.");

    [HasPermission(Permissions.TenantManage)]
    [HttpPost("budget-years/{id:guid}/close")]
    public async Task<ActionResult<ApiResponse<BudgetYearDto>>> CloseBudgetYear(Guid id, CancellationToken ct) =>
        ApiResponse<BudgetYearDto>.Ok(await settings.CloseBudgetYearAsync(id, ct), "Budget year closed.");

    [HasPermission(Permissions.TenantManage)]
    [HttpDelete("budget-years/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteBudgetYear(Guid id, CancellationToken ct)
    {
        await settings.DeleteBudgetYearAsync(id, ct);
        return ApiResponse<object>.Ok(new { }, "Budget year deleted.");
    }

    [HasPermission(Permissions.AuditView)]
    [HttpGet("audit-logs")]
    public async Task<ActionResult<ApiResponse<PagedResult<AuditLogDto>>>> AuditLogs([FromQuery] AuditQuery query, CancellationToken ct) =>
        ApiResponse<PagedResult<AuditLogDto>>.Ok(await settings.ListAuditAsync(query, ct));

    [HasPermission(Permissions.AuditView)]
    [HttpGet("audit-logs/entity-types")]
    public ActionResult<ApiResponse<IReadOnlyList<string>>> AuditEntityTypes() =>
        ApiResponse<IReadOnlyList<string>>.Ok(settings.ListAuditEntityTypes());
}
