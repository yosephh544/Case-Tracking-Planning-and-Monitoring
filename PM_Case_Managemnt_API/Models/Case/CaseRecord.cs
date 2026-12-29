using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// External applicant. No login: identified by (TenantId, NationalId).
public class Client : TenantEntity
{
    [MaxLength(FieldLimits.NationalId)] public required string NationalId { get; set; }
    [MaxLength(FieldLimits.Name)] public required string FullName { get; set; }
    [MaxLength(FieldLimits.PhoneNumber)] public required string PhoneNumber { get; set; }
    // The language their SMS are sent in.
    public Language Language { get; set; } = Language.Amharic;
}

// Minimal case row so the public portal can verify Case Number + National ID.
// Workflow, subcases and audit columns come with the case module.
public class CaseRecord : TenantEntity
{
    [MaxLength(FieldLimits.CaseNumber)] public required string CaseNumber { get; set; }
    public Guid? ClientId { get; set; }
    public Client? Client { get; set; }
    public CaseSource Source { get; set; }
    public CaseStatus Status { get; set; } = CaseStatus.Submitted;
    [MaxLength(150)] public required string Title { get; set; }
    public DateTime? DueAt { get; set; }
    public string? FormDataJson { get; set; }

    // Null only for rows created before case registration existed.
    public Guid? CaseTypeId { get; set; }
    public CaseType? CaseType { get; set; }
    // Unit of the staff member who registered the case.
    public Guid? OrgUnitId { get; set; }
    public OrgUnit? OrgUnit { get; set; }
    public Guid? RegisteredByUserId { get; set; }
    // Where the applicant is served; its unit decided where the stages went.
    public Guid? ServiceAreaId { get; set; }
    public ServiceArea? ServiceArea { get; set; }
    // Set when staff close an approved case (status Completed), e.g. after the service is delivered.
    public DateTime? ClosedAt { get; set; }
    [MaxLength(FieldLimits.Name)] public string? ClosedByUserName { get; set; }
    public List<CaseSubcase> Subcases { get; set; } = [];
    public List<CaseAttachment> Attachments { get; set; } = [];
    // Set for cases submitted through the public portal.
    public Guid? ServiceDefinitionId { get; set; }
    public ServiceDefinition? ServiceDefinition { get; set; }
    public int? ServiceVersion { get; set; }
    public Guid? WorkflowSnapshotId { get; set; }
    public CaseWorkflow? Workflow { get; set; }
}
