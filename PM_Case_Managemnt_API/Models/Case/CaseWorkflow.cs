using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

public class CaseWorkflow : TenantEntity
{
    public Guid ServiceDefinitionId { get; set; }
    public ServiceDefinition? ServiceDefinition { get; set; }
    public int ServiceVersion { get; set; }
    public required string DefinitionSnapshotJson { get; set; }
    public ICollection<CaseWorkflowStage> Stages { get; set; } = [];
}

public class CaseWorkflowStage : TenantEntity
{
    public Guid CaseWorkflowId { get; set; }
    public CaseWorkflow? CaseWorkflow { get; set; }
    [MaxLength(100)] public required string StageCode { get; set; }
    [MaxLength(150)] public required string Name { get; set; }
    public int SortOrder { get; set; }
    public SubcaseStatus Status { get; set; } = SubcaseStatus.Pending;
    public bool IsPublic { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
}

public class CaseEvent : TenantEntity
{
    public Guid CaseRecordId { get; set; }
    public CaseRecord? CaseRecord { get; set; }
    public Guid? CaseWorkflowStageId { get; set; }
    public CaseWorkflowStage? CaseWorkflowStage { get; set; }
    [MaxLength(80)] public required string EventType { get; set; }
    [MaxLength(1000)] public required string Message { get; set; }
    public bool IsPublic { get; set; }
    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
}
