using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.DTOS.Common;

namespace PM_Case_Managemnt_API.DTOS.Auth;

// Configuration screens of the staff portal: SMS templates (FR-07), organization settings, audit log (FR-08).


public sealed record SmsTemplateDto(
    string Key, string Description, string Body, bool IsActive, bool IsCustomized,
    IReadOnlyList<string> Placeholders, byte[]? RowVersion);

public sealed class SmsTemplateRequest
{
    [Required, MaxLength(480)] public string Body { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public byte[]? RowVersion { get; set; }
}

// ---------- Tenant settings ----------

public sealed record TenantSettingsDto(string Name, string Code, string? SmsSenderId, byte[] RowVersion);

public sealed class TenantSettingsRequest
{
    [Required, MaxLength(150)] public string Name { get; set; } = "";

    [RegularExpression(@"^[A-Za-z0-9 ]{1,11}$", ErrorMessage = "Use up to 11 letters, digits or spaces.")]
    public string? SmsSenderId { get; set; }

    [Required] public byte[] RowVersion { get; set; } = [];
}

// ---------- Audit log ----------

public sealed class AuditQuery : PagedRequest
{
    [MaxLength(100)] public string? EntityType { get; set; }
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
}

public sealed record AuditLogDto(
    long Id, DateTime CreatedAt, string? ActorName, string Action, string EntityType, string EntityId,
    string? Changes, string? IpAddress);
