using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

public class PublicIdempotencyRecord : TenantEntity
{
    [MaxLength(128)] public required string Key { get; set; }
    [MaxLength(64)] public required string RequestHash { get; set; }
    public Guid? CaseRecordId { get; set; }
    public CaseRecord? CaseRecord { get; set; }
    [MaxLength(30)] public string? CaseNumber { get; set; }
    public DateTime? ExpiresAt { get; set; }
}
