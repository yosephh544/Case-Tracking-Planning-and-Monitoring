using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.Models.Common;

// FR-07: one editable SMS text per event key, per tenant.
public class SmsTemplate : TenantEntity
{
    [MaxLength(60)] public required string Key { get; set; }
    [MaxLength(500)] public required string Body { get; set; }
    public bool IsActive { get; set; } = true;
}
