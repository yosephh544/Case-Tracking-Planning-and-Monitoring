using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Common;

// Job titles per unit type. Tenant scoping and auditing come from AppDbContext.
public sealed class PositionAdministrationService(AppDbContext db)
{
    public async Task<List<PositionDto>> ListAsync(CancellationToken ct) =>
        await db.Positions.AsNoTracking()
            .OrderBy(p => p.UnitType).ThenBy(p => p.Name)
            .Select(p => new PositionDto(p.Id, p.Name, p.UnitType, p.IsActive, db.Users.Count(u => u.PositionId == p.Id), p.RowVersion))
            .ToListAsync(ct);

    public async Task<PositionDto> CreateAsync(CreatePositionRequest request, CancellationToken ct)
    {
        var unitType = request.UnitType ?? throw new AppException("Select a unit type.");
        var position = new Position
        {
            Name = await ValidateNameAsync(request.Name, unitType, null, ct),
            UnitType = unitType,
            IsActive = request.IsActive,
        };
        db.Positions.Add(position);
        await db.SaveChangesAsync(ct);
        return new PositionDto(position.Id, position.Name, position.UnitType, position.IsActive, 0, position.RowVersion);
    }

    public async Task<PositionDto> UpdateAsync(Guid id, UpdatePositionRequest request, CancellationToken ct)
    {
        var position = await LoadAsync(id, ct);
        db.ExpectVersion(position, request.RowVersion);
        var unitType = request.UnitType ?? throw new AppException("Select a unit type.");
        var holders = await db.Users.CountAsync(u => u.PositionId == id, ct);
        if (unitType != position.UnitType && holders > 0)
            throw new AppException(
                $"{Employees(holders)} {(holders == 1 ? "holds" : "hold")} this position, so its unit type cannot change.",
                StatusCodes.Status409Conflict);

        position.Name = await ValidateNameAsync(request.Name, unitType, id, ct);
        position.UnitType = unitType;
        position.IsActive = request.IsActive;
        await db.SaveChangesAsync(ct);
        return new PositionDto(position.Id, position.Name, position.UnitType, position.IsActive, holders, position.RowVersion);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var position = await LoadAsync(id, ct);
        var holders = await db.Users.CountAsync(u => u.PositionId == id, ct);
        if (holders > 0)
            throw new AppException(
                $"{Employees(holders)} {(holders == 1 ? "holds" : "hold")} this position. Deactivate it instead.",
                StatusCodes.Status409Conflict);
        db.Positions.Remove(position);
        await db.SaveChangesAsync(ct);
    }

    private async Task<Position> LoadAsync(Guid id, CancellationToken ct) =>
        await db.Positions.SingleOrDefaultAsync(p => p.Id == id, ct)
        ?? throw new AppException("Position not found.", StatusCodes.Status404NotFound);

    // Unique per unit type: two "Manager" positions are fine for a branch and a department.
    private async Task<string> ValidateNameAsync(string raw, OrgUnitType unitType, Guid? excludeId, CancellationToken ct)
    {
        var name = string.Join(' ', raw.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (name.Length == 0) throw new AppException("Enter a position name.");
        if (name.Length > FieldLimits.Name) throw new AppException($"Position name must be at most {FieldLimits.Name} characters.");
        var siblings = await db.Positions.AsNoTracking()
            .Where(p => p.UnitType == unitType && p.Id != excludeId)
            .Select(p => p.Name)
            .ToListAsync(ct);
        if (siblings.Any(s => string.Equals(s, name, StringComparison.OrdinalIgnoreCase)))
            throw new AppException($"{unitType} already has a position named \"{name}\".", StatusCodes.Status409Conflict);
        return name;
    }

    private static string Employees(int count) => count == 1 ? "1 employee" : $"{count} employees";
}
