using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;

namespace PM_Case_Managemnt_API.Models.Common;

// Tenant-scoped fiscal/planning year. At most one row per tenant may be Active (enforced by filtered unique index).
public class BudgetYear : TenantEntity
{
    [MaxLength(FieldLimits.BudgetYearName)] public required string Name { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public BudgetYearStatus Status { get; set; } = BudgetYearStatus.Planned;
}
