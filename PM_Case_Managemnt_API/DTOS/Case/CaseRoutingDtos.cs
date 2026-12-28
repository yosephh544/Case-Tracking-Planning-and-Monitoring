using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed record CaseRoutingRuleDto(
    Guid Id,
    Guid CaseTypeId,
    string CaseTypeName,
    Guid? SubcaseDefinitionId,
    string? SubcaseName,
    Guid OrgUnitId,
    string OrgUnitName,
    OrgUnitType OrgUnitType,
    bool IsActive,
    DateTime CreatedAt,
    byte[] RowVersion);

public sealed record RoutingSubcaseOptionDto(Guid Id, string Name, OrgUnitType OrgUnitType);

// A case type with the unit types its stages need: its own (no subcases) or its subcases'.
public sealed record RoutingCaseTypeOptionDto(
    Guid Id, string Name, bool HasSubcases, OrgUnitType? OrgUnitType, IReadOnlyList<RoutingSubcaseOptionDto> Subcases);

public sealed record RoutingUnitOptionDto(Guid Id, string Name, OrgUnitType UnitType, string? ParentName);

public sealed record CaseRoutingOverviewDto(
    IReadOnlyList<CaseRoutingRuleDto> Rules,
    IReadOnlyList<RoutingCaseTypeOptionDto> CaseTypes,
    IReadOnlyList<RoutingUnitOptionDto> Units);

public sealed class CaseRoutingRuleRequest
{
    [Required] public Guid CaseTypeId { get; set; }
    public Guid? SubcaseDefinitionId { get; set; }
    [Required] public Guid OrgUnitId { get; set; }
    public bool IsActive { get; set; } = true;
    public byte[]? RowVersion { get; set; }
}
