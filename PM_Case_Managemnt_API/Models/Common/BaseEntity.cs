using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.Models.Common;

public abstract class BaseEntity
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    // SQL Server rowversion: EF rejects stale writes with DbUpdateConcurrencyException (returned as 409).
    [Timestamp]
    public byte[] RowVersion { get; set; } = [];
}

public abstract class TenantEntity : BaseEntity
{
    public Guid TenantId { get; set; }
}
