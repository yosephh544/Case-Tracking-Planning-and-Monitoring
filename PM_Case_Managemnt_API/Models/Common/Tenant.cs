using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.Models.Common;

public class Tenant : BaseEntity
{
    [MaxLength(150)] public required string Name { get; set; }
    [MaxLength(50)] public required string Code { get; set; }
    public bool IsActive { get; set; } = true;

    // Sender name shown on outgoing SMS (most gateways allow 11 characters).
    [MaxLength(11)] public string? SmsSenderId { get; set; }
}

public class OrgUnit : TenantEntity
{
    public Guid? ParentUnitId { get; set; }
    public OrgUnit? ParentUnit { get; set; }

    [MaxLength(150)] public required string Name { get; set; }
    [MaxLength(50)] public required string UnitType { get; set; }

    // Materialized path ("/{id}/{id}/") so hierarchy scope checks are a prefix match.
    [MaxLength(900)] public required string Path { get; set; }
}
