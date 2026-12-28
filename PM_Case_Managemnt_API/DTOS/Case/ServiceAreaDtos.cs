using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;

namespace PM_Case_Managemnt_API.DTOS.Case;

// OrgUnitId is the area's own unit; null means it uses its parent's.
public sealed record ServiceAreaDto(
    Guid Id,
    string Name,
    Guid? ParentId,
    Guid? OrgUnitId,
    string? OrgUnitName,
    bool IsActive,
    byte[] RowVersion);

// Names holds one area per entry, so a sub-city's woredas can be added in one go.
public sealed class CreateServiceAreasRequest
{
    public Guid? ParentId { get; set; }
    [Required, MinLength(1), MaxLength(ServiceAreaLimits.MaxBatch)] public List<string> Names { get; set; } = [];
    public Guid? OrgUnitId { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class UpdateServiceAreaRequest
{
    [Required, MaxLength(FieldLimits.Name)] public string Name { get; set; } = "";
    public Guid? ParentId { get; set; }
    public Guid? OrgUnitId { get; set; }
    public bool IsActive { get; set; } = true;
    [Required] public byte[] RowVersion { get; set; } = [];
}

public static class ServiceAreaLimits
{
    public const int MaxBatch = 200;
}
