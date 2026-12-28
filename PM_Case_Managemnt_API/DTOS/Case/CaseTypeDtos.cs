using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed record CaseTypeDto(
    Guid Id,
    string Name,
    string Code,
    bool IsActive,
    bool HasSubcases,
    OrgUnitType? OrgUnitType,
    Guid? OrgUnitId,
    string? OrgUnitName,
    int? SlaMinutes,
    int NextNumber,
    string? SampleCaseNumber,
    int SubcaseCount,
    int TotalSlaMinutes,
    IReadOnlyList<string> CustomerObligations,
    IReadOnlyList<RequiredFileDto> RequiredFiles,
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

    public List<string>? CustomerObligations { get; set; }

    public bool HasSubcases { get; set; } = true;

    [EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? OrgUnitType { get; set; }

    // Optional exact unit of OrgUnitType; null = any unit of that type.
    public Guid? OrgUnitId { get; set; }

    [Range(1, 5_256_000)]
    public int? SlaMinutes { get; set; }
    public List<Guid>? RequiredFileIds { get; set; }

    public bool IsActive { get; set; } = true;
}

public sealed class UpdateCaseTypeRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Required, MaxLength(FieldLimits.CaseCode), RegularExpression(InputPatterns.CaseCode, ErrorMessage = "Use 2 to 6 letters or digits.")]
    public string Code { get; set; } = "";

    public List<string>? CustomerObligations { get; set; }

    public bool HasSubcases { get; set; } = true;

    [EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? OrgUnitType { get; set; }

    // Optional exact unit of OrgUnitType; null = any unit of that type.
    public Guid? OrgUnitId { get; set; }

    [Range(1, 5_256_000)]
    public int? SlaMinutes { get; set; }
    // Omit to keep the current links.
    public List<Guid>? RequiredFileIds { get; set; }

    public bool IsActive { get; set; } = true;

    [Required]
    public byte[] RowVersion { get; set; } = [];
}

public sealed record SubcaseRoleOptionDto(Guid Id, string Name, OrgUnitType OrgUnitType);

// An org unit a case type or subcase can be pinned to; the client lists those of the chosen unit type.
public sealed record UnitOptionDto(Guid Id, string Name, OrgUnitType UnitType, string? ParentName);

public sealed record SubcaseDefinitionDto(
    Guid Id,
    Guid CaseTypeId,
    string Name,
    int Order,
    ExecutionMode ExecutionMode,
    OrgUnitType OrgUnitType,
    Guid? OrgUnitId,
    string? OrgUnitName,
    Guid? RoleId,
    string? RoleName,
    int? SlaMinutes,
    decimal? FeeAmount,
    bool IsActive,
    IReadOnlyList<RequiredFileDto> RequiredFiles,
    byte[] RowVersion);

public sealed class CreateSubcaseDefinitionRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Range(1, 999)]
    public int Order { get; set; } = 1;

    [Required, EnumDataType(typeof(ExecutionMode))]
    public ExecutionMode? ExecutionMode { get; set; }

    [Required, EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? OrgUnitType { get; set; }

    // Optional exact unit of OrgUnitType; null = any unit of that type.
    public Guid? OrgUnitId { get; set; }

    public Guid? RoleId { get; set; }

    [Range(1, 5_256_000)]
    public int? SlaMinutes { get; set; }

    [Range(0, 1_000_000_000)]
    public decimal? FeeAmount { get; set; }

    public bool IsActive { get; set; } = true;

    public List<Guid>? RequiredFileIds { get; set; }
}

public sealed class UpdateSubcaseDefinitionRequest
{
    [Required, MaxLength(FieldLimits.Name)]
    public string Name { get; set; } = "";

    [Range(1, 999)]
    public int Order { get; set; } = 1;

    [Required, EnumDataType(typeof(ExecutionMode))]
    public ExecutionMode? ExecutionMode { get; set; }

    [Required, EnumDataType(typeof(OrgUnitType))]
    public OrgUnitType? OrgUnitType { get; set; }

    // Optional exact unit of OrgUnitType; null = any unit of that type.
    public Guid? OrgUnitId { get; set; }

    public Guid? RoleId { get; set; }

    [Range(1, 5_256_000)]
    public int? SlaMinutes { get; set; }

    [Range(0, 1_000_000_000)]
    public decimal? FeeAmount { get; set; }

    public bool IsActive { get; set; } = true;

    // Omit to keep the current links.
    public List<Guid>? RequiredFileIds { get; set; }

    [Required]
    public byte[] RowVersion { get; set; } = [];
}
