using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Auth;

public sealed record PositionDto(Guid Id, string Name, OrgUnitType UnitType, bool IsActive, int EmployeeCount, byte[] RowVersion);

public sealed class CreatePositionRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Required, EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? UnitType { get; set; }

    public bool IsActive { get; set; } = true;
}

public sealed class UpdatePositionRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Required, EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? UnitType { get; set; }

    public bool IsActive { get; set; }

    [Required]
    public byte[] RowVersion { get; set; } = [];
}
