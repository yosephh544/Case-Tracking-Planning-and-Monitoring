using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed record RequiredFileDto(Guid Id, string Name, RequiredFileType FileType, byte[] RowVersion);

public sealed class CreateRequiredFileRequest
{
    [Required, MaxLength(FieldLimits.Name)] public string Name { get; set; } = "";
    [Required, EnumDataType(typeof(RequiredFileType))] public RequiredFileType? FileType { get; set; }
}

public sealed class UpdateRequiredFileRequest
{
    [Required, MaxLength(FieldLimits.Name)] public string Name { get; set; } = "";
    [Required, EnumDataType(typeof(RequiredFileType))] public RequiredFileType? FileType { get; set; }
    [Required] public byte[] RowVersion { get; set; } = [];
}
