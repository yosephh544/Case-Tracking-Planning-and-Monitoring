using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// Configurable case type whose Code feeds automatic case numbers: {budgetYear}-{Code}-{seq:D4}.
public class CaseType : TenantEntity
{
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    [MaxLength(FieldLimits.CaseCode)] public required string Code { get; set; }
    // Newline-separated obligations the applicant must fulfill (e.g. trench excavation).
    [MaxLength(4000)] public string? CustomerObligations { get; set; }
    public bool IsActive { get; set; } = true;
    // With subcases, the stages decide unit and duration. Without, the case type's own fields below apply.
    public bool HasSubcases { get; set; } = true;
    // Unit type that handles the case itself (required when HasSubcases is false).
    public OrgUnitType? OrgUnitType { get; set; }
    // Duration of the case itself (only when HasSubcases is false).
    public int? SlaMinutes { get; set; }
    // Optional exact unit of that type (only when HasSubcases is false); null = any unit of the type.
    public Guid? OrgUnitId { get; set; }
    public OrgUnit? OrgUnit { get; set; }
}

// Per-tenant, per-case-type, per-budget-year counter so sequences reset cleanly each budget year.
public class CaseNumberSequence : TenantEntity
{
    public Guid CaseTypeId { get; set; }
    public CaseType CaseType { get; set; } = null!;
    public Guid BudgetYearId { get; set; }
    public BudgetYear BudgetYear { get; set; } = null!;
    public int LastNumber { get; set; }
}

// Configurable workflow subcase/stage attached to a CaseType.
// OrgUnitType + optional OrgUnitId and RoleId drive automatic assignment; SlaMinutes supports minutes/hours/days.
public class SubcaseDefinition : TenantEntity
{
    public Guid CaseTypeId { get; set; }
    public CaseType CaseType { get; set; } = null!;
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    public int Order { get; set; } = 1;
    public ExecutionMode ExecutionMode { get; set; } = ExecutionMode.Sequential;
    public OrgUnitType OrgUnitType { get; set; }
    // Optional exact unit of that type that handles every case's stage; null = any unit of the type.
    public Guid? OrgUnitId { get; set; }
    public OrgUnit? OrgUnit { get; set; }
    public Guid? RoleId { get; set; }
    public Auth.Role? Role { get; set; }
    public int? SlaMinutes { get; set; }
    [Column(TypeName = "decimal(18,2)")] public decimal? FeeAmount { get; set; }
    public bool IsActive { get; set; } = true;
}
