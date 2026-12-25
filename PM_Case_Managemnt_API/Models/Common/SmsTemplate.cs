using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;

namespace PM_Case_Managemnt_API.Models.Common;

// FR-07: an SMS the applicant receives when a case event happens. Admins add as many as they need:
// one general template per event, plus case-type-specific ones that take precedence for that type.
public class SmsTemplate : TenantEntity
{
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    // One of SmsCatalog.Events: the code raises events, so the list of events is fixed.
    [MaxLength(60)] public required string EventKey { get; set; }
    // Null: every case type without its own template for this event.
    public Guid? CaseTypeId { get; set; }
    public CaseType? CaseType { get; set; }
    public Language Language { get; set; } = Language.Amharic;
    [MaxLength(FieldLimits.SmsBody)] public required string Body { get; set; }
    public bool IsActive { get; set; } = true;
}
