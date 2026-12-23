using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed class OrganizationAdministrationService(AppDbContext db, ICurrentUser currentUser)
{
    public async Task<IReadOnlyList<OrgUnitDto>> ListAsync(CancellationToken ct)
    {
        var scope = currentUser.OrgPath ?? "\0";
        return await db.OrgUnits.AsNoTracking()
            .Where(unit => unit.Path.StartsWith(scope))
            .OrderBy(unit => unit.Path)
            .Select(unit => new OrgUnitDto(
                unit.Id, unit.ParentUnitId, unit.ParentUnit == null ? null : unit.ParentUnit.Name,
                unit.Name, unit.UnitType, unit.Path))
            .ToListAsync(ct);
    }

    public async Task<OrgUnitDto> CreateAsync(CreateOrgUnitRequest request, CancellationToken ct)
    {
        var parent = await db.OrgUnits.SingleOrDefaultAsync(unit => unit.Id == request.ParentUnitId, ct);
        if (parent is null || !currentUser.IsInScope(parent.Path))
            throw new AppException("Parent organization unit not found.", StatusCodes.Status404NotFound);

        var unit = new OrgUnit
        {
            ParentUnit = parent,
            ParentUnitId = parent.Id,
            Name = request.Name.Trim(),
            UnitType = request.UnitType ?? throw new AppException("Select a unit type."),
            Path = "",
        };
        unit.Path = $"{parent.Path}{unit.Id}/";
        if (unit.Path.Length > 900)
            throw new AppException("This organization unit would exceed the maximum hierarchy depth.");

        db.OrgUnits.Add(unit);
        await db.SaveChangesAsync(ct);
        return new OrgUnitDto(unit.Id, unit.ParentUnitId, parent.Name, unit.Name, unit.UnitType, unit.Path);
    }

    public async Task<OrgUnitDto> UpdateAsync(Guid id, UpdateOrgUnitRequest request, CancellationToken ct)
    {
        var unit = await db.OrgUnits.Include(item => item.ParentUnit).SingleOrDefaultAsync(item => item.Id == id, ct);
        if (unit is null || !currentUser.IsInScope(unit.Path))
            throw new AppException("Organization unit not found.", StatusCodes.Status404NotFound);

        var nextType = request.UnitType ?? throw new AppException("Select a unit type.");
        if (unit.UnitType != nextType)
        {
            var hasRoleMismatch = await db.UserRoles
                .AnyAsync(ur => ur.OrgUnitId == unit.Id && ur.Role.OrgUnitType != nextType, ct);
            if (hasRoleMismatch)
                throw new AppException(
                    "Cannot change unit type while employees in this unit hold roles for another unit type.",
                    StatusCodes.Status409Conflict);
        }

        unit.Name = request.Name.Trim();
        unit.UnitType = nextType;
        await db.SaveChangesAsync(ct);
        return new OrgUnitDto(unit.Id, unit.ParentUnitId, unit.ParentUnit?.Name, unit.Name, unit.UnitType, unit.Path);
    }
}
