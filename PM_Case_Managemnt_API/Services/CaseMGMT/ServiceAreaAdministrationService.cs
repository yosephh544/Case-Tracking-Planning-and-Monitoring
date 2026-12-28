using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// Configuration list of the places applicants are served in, and the unit serving each.
public sealed class ServiceAreaAdministrationService(AppDbContext db)
{
    public async Task<IReadOnlyList<ServiceAreaDto>> ListAsync(CancellationToken ct) =>
        await db.ServiceAreas.AsNoTracking()
            .OrderBy(a => a.Name)
            .Select(a => new ServiceAreaDto(
                a.Id, a.Name, a.ParentId, a.OrgUnitId, a.OrgUnit != null ? a.OrgUnit.Name : null, a.IsActive, a.RowVersion))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<UnitOptionDto>> ListUnitOptionsAsync(CancellationToken ct) =>
        await db.OrgUnits.AsNoTracking()
            .OrderBy(u => u.Name)
            .Select(u => new UnitOptionDto(u.Id, u.Name, u.UnitType, u.ParentUnit != null ? u.ParentUnit.Name : null))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<ServiceAreaDto>> CreateAsync(CreateServiceAreasRequest request, CancellationToken ct)
    {
        var names = CleanNames(request.Names);
        var parent = request.ParentId is { } parentId ? await LoadAsync(parentId, "Parent area not found.", ct) : null;
        var unit = await ResolveUnitAsync(request.OrgUnitId, ct);

        var siblings = await db.ServiceAreas.AsNoTracking()
            .Where(a => a.ParentId == request.ParentId)
            .Select(a => a.Name)
            .ToListAsync(ct);
        var taken = names.Where(n => siblings.Contains(n, StringComparer.OrdinalIgnoreCase)).ToList();
        if (taken.Count > 0)
            throw new AppException(
                $"{NameList(taken)} already {(taken.Count == 1 ? "exists" : "exist")} {Under(parent)}.", StatusCodes.Status409Conflict);

        var created = names
            .Select(name => new ServiceArea { Name = name, ParentId = parent?.Id, OrgUnitId = unit?.Id, IsActive = request.IsActive })
            .ToList();
        db.ServiceAreas.AddRange(created);
        await db.SaveChangesAsync(ct);
        return created.Select(a => ToDto(a, unit?.Name)).ToList();
    }

    public async Task<ServiceAreaDto> UpdateAsync(Guid id, UpdateServiceAreaRequest request, CancellationToken ct)
    {
        var area = await LoadAsync(id, "Service area not found.", ct);
        db.ExpectVersion(area, request.RowVersion);
        var name = CleanName(request.Name);
        if (name.Length == 0) throw new AppException("Name is required.");

        ServiceArea? parent = null;
        if (request.ParentId is { } parentId)
        {
            var tree = new ServiceAreaTree(await db.ServiceAreas.AsNoTracking().ToListAsync(ct));
            if (!tree.Contains(parentId))
                throw new AppException("Parent area not found.", StatusCodes.Status404NotFound);
            if (tree.Lineage(parentId).Any(a => a.Id == id))
                throw new AppException("An area cannot be moved under itself or one of its sub-areas.");
            parent = tree.Lineage(parentId).First();
        }
        if (await db.ServiceAreas.AnyAsync(a => a.Id != id && a.ParentId == request.ParentId && a.Name == name, ct))
            throw new AppException($"{name} already exists {Under(parent)}.", StatusCodes.Status409Conflict);

        var unit = await ResolveUnitAsync(request.OrgUnitId, ct);
        area.Name = name;
        area.ParentId = request.ParentId;
        area.OrgUnitId = unit?.Id;
        area.IsActive = request.IsActive;
        await db.SaveChangesAsync(ct);
        return ToDto(area, unit?.Name);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var area = await LoadAsync(id, "Service area not found.", ct);
        if (await db.ServiceAreas.AnyAsync(a => a.ParentId == id, ct))
            throw new AppException($"{area.Name} has sub-areas. Delete or move them first.", StatusCodes.Status409Conflict);
        var cases = await db.Cases.CountAsync(c => c.ServiceAreaId == id, ct);
        if (cases > 0)
            throw new AppException(
                $"{cases} {(cases == 1 ? "case was" : "cases were")} registered for {area.Name}, so it cannot be deleted. Deactivate it instead.",
                StatusCodes.Status409Conflict);
        db.ServiceAreas.Remove(area);
        await db.SaveChangesAsync(ct);
    }

    private static List<string> CleanNames(IEnumerable<string?> raw)
    {
        var names = raw.Select(CleanName).Where(n => n.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (names.Count == 0) throw new AppException("Enter at least one name.");
        if (names.Count > ServiceAreaLimits.MaxBatch)
            throw new AppException($"Add at most {ServiceAreaLimits.MaxBatch} areas at a time.");
        var tooLong = names.FirstOrDefault(n => n.Length > FieldLimits.Name);
        if (tooLong is not null)
            throw new AppException($"“{tooLong[..40]}…” is longer than {FieldLimits.Name} characters.");
        return names;
    }

    // Trims and collapses inner whitespace, so "Woreda  03" and "Woreda 03" are the same area.
    private static string CleanName(string? raw) =>
        string.Join(' ', (raw ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static string Under(ServiceArea? parent) => parent is null ? "at the top level" : $"under {parent.Name}";

    private static string NameList(IReadOnlyList<string> names) =>
        names.Count <= 3 ? string.Join(", ", names) : $"{string.Join(", ", names.Take(3))} and {names.Count - 3} more";

    private async Task<ServiceArea> LoadAsync(Guid id, string notFound, CancellationToken ct) =>
        await db.ServiceAreas.FirstOrDefaultAsync(a => a.Id == id, ct)
        ?? throw new AppException(notFound, StatusCodes.Status404NotFound);

    private async Task<OrgUnit?> ResolveUnitAsync(Guid? unitId, CancellationToken ct) =>
        unitId is { } id
            ? await db.OrgUnits.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct)
              ?? throw new AppException("Selected unit not found.", StatusCodes.Status404NotFound)
            : null;

    private static ServiceAreaDto ToDto(ServiceArea a, string? unitName) =>
        new(a.Id, a.Name, a.ParentId, a.OrgUnitId, unitName, a.IsActive, a.RowVersion);
}
