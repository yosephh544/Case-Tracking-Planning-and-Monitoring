using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Case;

namespace PM_Case_Managemnt_API.Models.Common;

// Outbox row: queued in the same transaction as the case change that caused it, delivered by SmsDispatcher.
public class SmsMessage : TenantEntity
{
    [MaxLength(60)] public required string EventKey { get; set; }
    public Guid? CaseRecordId { get; set; }
    public CaseRecord? CaseRecord { get; set; }
    // International form without "+", e.g. 251911000000.
    [MaxLength(20)] public required string PhoneNumber { get; set; }
    [MaxLength(1000)] public required string Body { get; set; }
    public SmsStatus Status { get; set; } = SmsStatus.Pending;
    public int Attempts { get; set; }
    public DateTime? NextAttemptAt { get; set; }
    public DateTime? SentAt { get; set; }
    // Which gateway handled it; "Log" means it was only written to the server log.
    [MaxLength(30)] public string? Provider { get; set; }
    [MaxLength(100)] public string? ProviderMessageId { get; set; }
    [MaxLength(500)] public string? LastError { get; set; }
    public bool IsTest { get; set; }
}
