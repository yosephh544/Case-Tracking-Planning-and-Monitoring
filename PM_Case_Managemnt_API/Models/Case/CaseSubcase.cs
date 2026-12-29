using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// A work stage of one registered case, copied from the case type's subcase definitions at registration
// (or a single stage built from the case type itself when it has no subcases).
public class CaseSubcase : TenantEntity
{
    public Guid CaseRecordId { get; set; }
    public CaseRecord CaseRecord { get; set; } = null!;
    public Guid? SubcaseDefinitionId { get; set; }
    public SubcaseDefinition? SubcaseDefinition { get; set; }

    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    public int Order { get; set; }
    public ExecutionMode ExecutionMode { get; set; }
    public OrgUnitType OrgUnitType { get; set; }
    public Guid? OrgUnitId { get; set; }
    public OrgUnit? OrgUnit { get; set; }
    public Guid? RoleId { get; set; }

    // The branch/area the case was registered for. Branch-based units only receive stages
    // carrying the area their staff are assigned to.
    public Guid? ServiceAreaId { get; set; }
    public ServiceArea? ServiceArea { get; set; }
    public int? SlaMinutes { get; set; }
    public decimal FeeAmount { get; set; }

    public SubcaseStatus Status { get; set; } = SubcaseStatus.Pending;
    // The phase timer: runs from StartedAt (someone took it) to CompletedAt, minus time spent
    // waiting on the applicant after a Return. SlaMinutes is the target it is measured against.
    public DateTime? StartedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public int WaitingMinutes { get; set; }
    public DateTime? WaitingSince { get; set; }

    // Who took the stage (Start); a name snapshot keeps history readable if the user is renamed or removed.
    public Guid? AssignedUserId { get; set; }
    [MaxLength(FieldLimits.Name)] public string? AssignedUserName { get; set; }
    // When the stage was last given to someone (automatically, by Start or by a reassign).
    public DateTime? AssignedAt { get; set; }
}

// Audit trail of what a handler did to a stage, with the reason given.
public class CaseSubcaseAction : TenantEntity
{
    public Guid CaseRecordId { get; set; }
    public Guid CaseSubcaseId { get; set; }
    public CaseSubcase CaseSubcase { get; set; } = null!;
    public SubcaseAction Action { get; set; }
    public SubcaseStatus FromStatus { get; set; }
    public SubcaseStatus ToStatus { get; set; }
    [MaxLength(FieldLimits.ActionNote)] public string? Note { get; set; }
    public Guid? UserId { get; set; }
    [MaxLength(FieldLimits.Name)] public string? UserName { get; set; }
}
