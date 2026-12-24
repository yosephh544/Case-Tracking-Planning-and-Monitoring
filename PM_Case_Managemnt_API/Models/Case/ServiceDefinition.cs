using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

public class ServiceDefinition : TenantEntity
{
    [MaxLength(80)] public required string ServiceCode { get; set; }
    public int Version { get; set; }
    public bool IsActive { get; set; }
    public bool IsExternal { get; set; }
    [MaxLength(150)] public required string PublicName { get; set; }
    [MaxLength(1000)] public required string PublicDescription { get; set; }
    public required string FormSchemaJson { get; set; }
    public string DocumentRequirementsJson { get; set; } = "[]";
    public string FeesJson { get; set; } = "[]";
    public string PublicStatusLabelsJson { get; set; } = "{}";
    public string WorkflowDefinitionJson { get; set; } = """{"stages":[]}""";
    [MaxLength(100)] public string? WorkflowDefinitionKey { get; set; }
    public int? SlaTargetDays { get; set; }
}
