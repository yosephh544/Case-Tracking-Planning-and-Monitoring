using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// Sends a case type's stages (or one subcase's stage) to an exact org unit, so a new case does not
// depend on where it was registered. Without a rule the unit is found from the org tree.
public class CaseRoutingRule : TenantEntity
{
    public Guid CaseTypeId { get; set; }
    public CaseType CaseType { get; set; } = null!;
    // Null: every stage of the case type whose unit type matches the unit's.
    public Guid? SubcaseDefinitionId { get; set; }
    public SubcaseDefinition? SubcaseDefinition { get; set; }
    public Guid OrgUnitId { get; set; }
    public OrgUnit OrgUnit { get; set; } = null!;
    public bool IsActive { get; set; } = true;
}
