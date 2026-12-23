using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed record CaseTypeDto(
    Guid Id,
    string Name,
    string Code,
    bool IsActive,
    int NextNumber,
    string? SampleCaseNumber,
    byte[] RowVersion);

public sealed record CaseTypeCatalogDto(
    string? ActiveBudgetYearName,
    string? ActiveBudgetYearToken,
    IReadOnlyList<CaseTypeDto> Items);

public sealed class CreateCaseTypeRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Required, MaxLength(FieldLimits.CaseCode), RegularExpression(InputPatterns.CaseCode, ErrorMessage = "Use 2 to 6 letters or digits.")]
    public string Code { get; set; } = "";

    public bool IsActive { get; set; } = true;
}

public sealed class UpdateCaseTypeRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Required, MaxLength(FieldLimits.CaseCode), RegularExpression(InputPatterns.CaseCode, ErrorMessage = "Use 2 to 6 letters or digits.")]
    public string Code { get; set; } = "";

    public bool IsActive { get; set; } = true;

    [Required]
    public byte[] RowVersion { get; set; } = [];
}
