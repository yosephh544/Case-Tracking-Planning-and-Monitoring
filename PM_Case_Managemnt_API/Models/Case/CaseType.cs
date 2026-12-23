using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// Configurable case type whose Code feeds automatic case numbers: {budgetYear}-{Code}-{seq:D4}.
public class CaseType : TenantEntity
{
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    [MaxLength(FieldLimits.CaseCode)] public required string Code { get; set; }
    public bool IsActive { get; set; } = true;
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
