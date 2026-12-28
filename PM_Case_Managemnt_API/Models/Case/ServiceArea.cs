using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// A place applicants are served in (sub-city, woreda, kebele…), nested to any depth. A case registered
// for an area is worked by the unit that serves it; an area without its own unit uses its parent's.
public class ServiceArea : TenantEntity
{
    public Guid? ParentId { get; set; }
    public ServiceArea? Parent { get; set; }
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    public Guid? OrgUnitId { get; set; }
    public OrgUnit? OrgUnit { get; set; }
    // An inactive area, and every area under it, is not offered at registration.
    public bool IsActive { get; set; } = true;
}
