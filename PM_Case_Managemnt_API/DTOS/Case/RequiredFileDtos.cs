using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed record RequiredFileDto(Guid Id, string Name, RequiredFileType FileType, bool IsRequired, int MaxSizeMb, byte[] RowVersion);

public sealed class CreateRequiredFileRequest
{
    [Required, MaxLength(FieldLimits.Name)] public string Name { get; set; } = "";
    [Required, EnumDataType(typeof(RequiredFileType))] public RequiredFileType? FileType { get; set; }
    public bool IsRequired { get; set; } = true;
    [Range(1, RequiredFileLimits.MaxSizeMb)] public int MaxSizeMb { get; set; } = RequiredFileLimits.DefaultMaxSizeMb;
}

public sealed class UpdateRequiredFileRequest
{
    [Required, MaxLength(FieldLimits.Name)] public string Name { get; set; } = "";
    [Required, EnumDataType(typeof(RequiredFileType))] public RequiredFileType? FileType { get; set; }
    public bool IsRequired { get; set; } = true;
    [Range(1, RequiredFileLimits.MaxSizeMb)] public int MaxSizeMb { get; set; } = RequiredFileLimits.DefaultMaxSizeMb;
    [Required] public byte[] RowVersion { get; set; } = [];
}
