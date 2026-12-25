using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Auth;

// Configuration screens of the staff portal: SMS templates (FR-07), organization settings, audit log (FR-08).


public sealed record SmsTemplateDto(
    string Key, string Description, string Trigger, string Body, string DefaultBody, bool IsActive, bool IsCustomized,
    IReadOnlyList<string> Placeholders, byte[]? RowVersion);

// The configured gateway, the sender name, and sample values the editor uses for its preview.
public sealed record SmsOverviewDto(
    string Provider, bool IsLive, string? SenderId, IReadOnlyDictionary<string, string> SampleValues,
    IReadOnlyList<SmsTemplateDto> Templates);

public sealed class SmsTestRequest
{
    [Required, MaxLength(FieldLimits.PhoneNumber)] public string PhoneNumber { get; set; } = "";
    [Required, MaxLength(FieldLimits.SmsBody)] public string Body { get; set; } = "";
}

public sealed record SmsTestResultDto(bool Sent, bool IsLive, string Provider, string PhoneNumber, string Body, string? Error);

public sealed class SmsMessageQuery : PagedRequest
{
    public SmsStatus? Status { get; set; }
}

public sealed record SmsMessageDto(
    Guid Id, string EventKey, string? EventName, Guid? CaseRecordId, string? CaseNumber, string PhoneNumber, string Body,
    SmsStatus Status, int Attempts, string? Provider, string? LastError, bool IsTest, DateTime CreatedAt, DateTime? SentAt,
    DateTime? NextAttemptAt);

public sealed class SmsTemplateRequest
{
    [Required, MaxLength(FieldLimits.SmsBody)] public string Body { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public byte[]? RowVersion { get; set; }
}

// ---------- Tenant settings ----------

public sealed record TenantSettingsDto(string Name, string Code, string? SmsSenderId, byte[] RowVersion);

public sealed class TenantSettingsRequest
{
    [Required, MaxLength(FieldLimits.Name)] public string Name { get; set; } = "";

    [RegularExpression(InputPatterns.SmsSenderId, ErrorMessage = "Use up to 11 letters, digits or spaces.")]
    public string? SmsSenderId { get; set; }

    [Required] public byte[] RowVersion { get; set; } = [];
}

// ---------- Audit log ----------

public sealed class AuditQuery : PagedRequest
{
    [MaxLength(FieldLimits.EntityType)] public string? EntityType { get; set; }
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
}

public sealed record AuditLogDto(
    long Id, DateTime CreatedAt, string? ActorName, string Action, string EntityType, string EntityId,
    string? Changes, string? IpAddress);

// ---------- Budget years ----------

public sealed record BudgetYearDto(
    Guid Id, string Name, DateOnly StartDate, DateOnly EndDate, BudgetYearStatus Status, byte[] RowVersion);

public sealed class CreateBudgetYearRequest
{
    [Required, MaxLength(FieldLimits.BudgetYearName)] public string Name { get; set; } = "";
    [Required] public DateOnly? StartDate { get; set; }
    [Required] public DateOnly? EndDate { get; set; }
}

public sealed class UpdateBudgetYearRequest
{
    [Required, MaxLength(FieldLimits.BudgetYearName)] public string Name { get; set; } = "";
    [Required] public DateOnly? StartDate { get; set; }
    [Required] public DateOnly? EndDate { get; set; }
    [Required] public byte[] RowVersion { get; set; } = [];
}
