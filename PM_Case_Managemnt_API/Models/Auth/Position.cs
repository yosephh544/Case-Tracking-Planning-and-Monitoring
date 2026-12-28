using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Auth;

// A job title for one kind of unit, e.g. "Branch Manager" for branches. Like roles, an employee
// can hold only a position of their own unit's type.
public class Position : TenantEntity
{
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    public OrgUnitType UnitType { get; set; }
    // Inactive positions stay on the employees who hold them but are no longer offered.
    public bool IsActive { get; set; } = true;
}
