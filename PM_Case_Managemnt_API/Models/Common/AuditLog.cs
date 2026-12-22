using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;

namespace PM_Case_Managemnt_API.Models.Common;

// FR-08: append-only record of every data change, written by AppDbContext.SaveChangesAsync.
// A database trigger rejects UPDATE and DELETE on this table.
public class AuditLog
{
    public long Id { get; set; }
    public Guid? TenantId { get; set; }
    public Guid? ActorUserId { get; set; }
    [MaxLength(FieldLimits.Username)] public string? ActorName { get; set; }
    [MaxLength(20)] public required string Action { get; set; }
    [MaxLength(FieldLimits.EntityType)] public required string EntityType { get; set; }
    [MaxLength(200)] public required string EntityId { get; set; }

    // {"Property": {"old": ..., "new": ...}}; secrets are masked.
    public string? Changes { get; set; }
    [MaxLength(64)] public string? IpAddress { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
