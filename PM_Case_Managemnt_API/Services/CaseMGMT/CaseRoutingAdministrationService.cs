using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// Configuration of where new cases go: a case type, or one of its subcases, to an exact org unit.
// CaseService.RegisterAsync applies the rules; this service only keeps them valid.
public sealed class CaseRoutingAdministrationService(AppDbContext db)
{
    public async Task<CaseRoutingOverviewDto> GetOverviewAsync(CancellationToken ct)
    {
        var caseTypes = await db.CaseTypes.AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.Name)
            .Select(t => new { t.Id, t.Name, t.HasSubcases, t.OrgUnitType })
            .ToListAsync(ct);
        var subcases = await db.SubcaseDefinitions.AsNoTracking()
            .Where(s => s.IsActive)
            .OrderBy(s => s.Order).ThenBy(s => s.Name)
            .Select(s => new { s.CaseTypeId, Option = new RoutingSubcaseOptionDto(s.Id, s.Name, s.OrgUnitType) })
            .ToListAsync(ct);
        var subcasesByType = subcases.ToLookup(s => s.CaseTypeId, s => s.Option);

        var units = await db.OrgUnits.AsNoTracking()
            .OrderBy(u => u.UnitType).ThenBy(u => u.Name)
            .Select(u => new RoutingUnitOptionDto(u.Id, u.Name, u.UnitType, u.ParentUnit != null ? u.ParentUnit.Name : null))
            .ToListAsync(ct);

        return new CaseRoutingOverviewDto(
            await ListRulesAsync(ct),
            caseTypes.Select(t => new RoutingCaseTypeOptionDto(
                t.Id, t.Name, t.HasSubcases, t.OrgUnitType,
                t.HasSubcases ? subcasesByType[t.Id].ToList() : [])).ToList(),
            units);
    }

    public async Task<CaseRoutingRuleDto> CreateAsync(CaseRoutingRuleRequest request, CancellationToken ct)
    {
        var rule = new CaseRoutingRule();
        await ApplyAsync(rule, request, ct);
        db.CaseRoutingRules.Add(rule);
        await db.SaveChangesAsync(ct);
        return await GetRuleAsync(rule.Id, ct);
    }

    public async Task<CaseRoutingRuleDto> UpdateAsync(Guid id, CaseRoutingRuleRequest request, CancellationToken ct)
    {
        var rule = await LoadAsync(id, ct);
        db.ExpectVersion(rule, request.RowVersion ?? throw new AppException("Reload the page and try again."));
        await ApplyAsync(rule, request, ct);
        await db.SaveChangesAsync(ct);
        return await GetRuleAsync(rule.Id, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        db.CaseRoutingRules.Remove(await LoadAsync(id, ct));
        await db.SaveChangesAsync(ct);
    }

    private async Task ApplyAsync(CaseRoutingRule rule, CaseRoutingRuleRequest r, CancellationToken ct)
    {
        var caseType = await db.CaseTypes.AsNoTracking()
            .Where(t => t.Id == r.CaseTypeId)
            .Select(t => new { t.Name, t.HasSubcases, t.OrgUnitType })
            .FirstOrDefaultAsync(ct)
            ?? throw new AppException("Select a case type.");
        var unit = await db.OrgUnits.AsNoTracking()
            .Where(u => u.Id == r.OrgUnitId)
            .Select(u => new { u.Name, u.UnitType })
            .FirstOrDefaultAsync(ct)
            ?? throw new AppException("Select a unit.");

        if (r.SubcaseDefinitionId is { } subcaseId)
        {
            var subcase = await db.SubcaseDefinitions.AsNoTracking()
                .Where(s => s.Id == subcaseId && s.CaseTypeId == r.CaseTypeId)
                .Select(s => new { s.Name, s.OrgUnitType })
                .FirstOrDefaultAsync(ct)
                ?? throw new AppException($"Select a subcase of {caseType.Name}.");
            if (subcase.OrgUnitType != unit.UnitType)
                throw new AppException($"{subcase.Name} is handled by a {subcase.OrgUnitType}; {unit.Name} is a {unit.UnitType}.");
        }
        else
        {
            var types = caseType.HasSubcases
                ? await db.SubcaseDefinitions.AsNoTracking()
                    .Where(s => s.CaseTypeId == r.CaseTypeId && s.IsActive)
                    .Select(s => s.OrgUnitType).Distinct().ToListAsync(ct)
                : caseType.OrgUnitType is { } own ? [own] : [];
            if (!types.Contains(unit.UnitType))
                throw new AppException(types.Count == 0
                    ? $"{caseType.Name} has no handling unit type configured yet."
                    : $"{caseType.Name} is handled by {string.Join(" / ", types)} units; {unit.Name} is a {unit.UnitType}.");
        }

        if (await db.CaseRoutingRules.AnyAsync(x => x.Id != rule.Id && x.CaseTypeId == r.CaseTypeId && x.SubcaseDefinitionId == r.SubcaseDefinitionId, ct))
            throw new AppException(
                r.SubcaseDefinitionId is null
                    ? $"{caseType.Name} already has a routing rule for all subcases. Edit that one instead."
                    : "This subcase already has a routing rule. Edit that one instead.",
                StatusCodes.Status409Conflict);

        rule.CaseTypeId = r.CaseTypeId;
        rule.SubcaseDefinitionId = r.SubcaseDefinitionId;
        rule.OrgUnitId = r.OrgUnitId;
        rule.IsActive = r.IsActive;
    }

    private Task<List<CaseRoutingRuleDto>> ListRulesAsync(CancellationToken ct) =>
        Project(db.CaseRoutingRules.AsNoTracking())
            .OrderBy(r => r.CaseTypeName).ThenBy(r => r.SubcaseName != null).ThenBy(r => r.SubcaseName)
            .ToListAsync(ct);

    private async Task<CaseRoutingRuleDto> GetRuleAsync(Guid id, CancellationToken ct) =>
        await Project(db.CaseRoutingRules.AsNoTracking().Where(r => r.Id == id)).FirstAsync(ct);

    private static IQueryable<CaseRoutingRuleDto> Project(IQueryable<CaseRoutingRule> rules) =>
        rules.Select(r => new CaseRoutingRuleDto(
            r.Id, r.CaseTypeId, r.CaseType.Name,
            r.SubcaseDefinitionId, r.SubcaseDefinition != null ? r.SubcaseDefinition.Name : null,
            r.OrgUnitId, r.OrgUnit.Name, r.OrgUnit.UnitType,
            r.IsActive, r.CreatedAt, r.RowVersion));

    private async Task<CaseRoutingRule> LoadAsync(Guid id, CancellationToken ct) =>
        await db.CaseRoutingRules.FirstOrDefaultAsync(r => r.Id == id, ct)
        ?? throw new AppException("Routing rule not found.", StatusCodes.Status404NotFound);
}
