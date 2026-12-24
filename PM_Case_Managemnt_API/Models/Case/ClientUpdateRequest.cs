using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

public class ClientUpdateRequest : TenantEntity
{
    public Guid CaseRecordId { get; set; }
    public CaseRecord? CaseRecord { get; set; }
    [MaxLength(150)] public required string Title { get; set; }
    [MaxLength(1000)] public required string Message { get; set; }
    public required string FieldsSchemaJson { get; set; }
    public string DocumentRequirementsJson { get; set; } = "[]";
    public ClientUpdateRequestStatus Status { get; set; } = ClientUpdateRequestStatus.Active;
    public DateTime? ExpiresAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public ICollection<ClientUpdateSubmission> Submissions { get; set; } = [];
}

public class ClientUpdateSubmission : TenantEntity
{
    public Guid ClientUpdateRequestId { get; set; }
    public ClientUpdateRequest? ClientUpdateRequest { get; set; }
    [MaxLength(128)] public required string IdempotencyKey { get; set; }
    [MaxLength(64)] public required string RequestHash { get; set; }
    public CaseStatus ResponseStatus { get; set; }
    public required string SubmittedValuesJson { get; set; }
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public ICollection<Attachment> Attachments { get; set; } = [];
}

public enum ClientUpdateRequestStatus
{
    Active,
    Completed,
    Expired,
    Cancelled
}
