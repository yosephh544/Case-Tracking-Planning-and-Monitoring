using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.Models.Common;

public class OutboxEvent : TenantEntity
{
    [MaxLength(100)] public required string EventType { get; set; }
    public required string PayloadJson { get; set; }
    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
    public DateTime? DispatchedAt { get; set; }
    public int Attempts { get; set; }
    [MaxLength(1000)] public string? LastError { get; set; }
}
