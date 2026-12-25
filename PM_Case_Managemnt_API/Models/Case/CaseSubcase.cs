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
    public int? SlaMinutes { get; set; }
    public decimal FeeAmount { get; set; }

    public SubcaseStatus Status { get; set; } = SubcaseStatus.Pending;
    public DateTime? StartedAt { get; set; }
    public DateTime? DueAt { get; set; }
    public DateTime? CompletedAt { get; set; }

    // Who took the stage (Start); a name snapshot keeps history readable if the user is renamed or removed.
    public Guid? AssignedUserId { get; set; }
    [MaxLength(FieldLimits.Name)] public string? AssignedUserName { get; set; }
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
