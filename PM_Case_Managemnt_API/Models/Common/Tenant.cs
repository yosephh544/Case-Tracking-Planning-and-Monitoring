using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;

namespace PM_Case_Managemnt_API.Models.Common;

public class Tenant : BaseEntity
{
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    [MaxLength(50)] public required string Code { get; set; }
    public bool IsActive { get; set; } = true;

    // Sender name shown on outgoing SMS (most gateways allow 11 characters).
    [MaxLength(FieldLimits.SmsSenderId)] public string? SmsSenderId { get; set; }
}

public class OrgUnit : TenantEntity
{
    public Guid? ParentUnitId { get; set; }
    public OrgUnit? ParentUnit { get; set; }

    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    [MaxLength(FieldLimits.UnitType)] public required string UnitType { get; set; }

    // Materialized path ("/{id}/{id}/") so hierarchy scope checks are a prefix match.
    [MaxLength(900)] public required string Path { get; set; }
}
