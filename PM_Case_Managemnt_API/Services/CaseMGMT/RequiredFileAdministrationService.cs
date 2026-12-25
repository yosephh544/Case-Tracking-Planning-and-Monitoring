using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// Configuration list of documents customers must attach. Tenant scoping and auditing come from AppDbContext.
public sealed class RequiredFileAdministrationService(AppDbContext db)
{
    public async Task<List<RequiredFileDto>> ListAsync(CancellationToken ct) =>
        await db.RequiredFiles.AsNoTracking()
            .OrderBy(f => f.Name)
            .Select(f => new RequiredFileDto(f.Id, f.Name, f.FileType, f.RowVersion))
            .ToListAsync(ct);

    public async Task<RequiredFileDto> CreateAsync(CreateRequiredFileRequest request, CancellationToken ct)
    {
        var name = await ValidateNameAsync(request.Name, null, ct);
        var entity = new RequiredFile
        {
            Name = name,
            FileType = request.FileType ?? throw new AppException("Select a file type."),
        };
        db.RequiredFiles.Add(entity);
        await db.SaveChangesAsync(ct);
        return ToDto(entity);
    }

    public async Task<RequiredFileDto> UpdateAsync(Guid id, UpdateRequiredFileRequest request, CancellationToken ct)
    {
        var entity = await LoadAsync(id, ct);
        db.ExpectVersion(entity, request.RowVersion);
        entity.Name = await ValidateNameAsync(request.Name, id, ct);
        entity.FileType = request.FileType ?? throw new AppException("Select a file type.");
        await db.SaveChangesAsync(ct);
        return ToDto(entity);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var entity = await LoadAsync(id, ct);
        var usedBy = await db.CaseTypeRequiredFiles.AsNoTracking()
            .Where(l => l.RequiredFileId == id)
            .Select(l => l.CaseType.Name)
            .ToListAsync(ct);
        usedBy.AddRange(await db.SubcaseDefinitionRequiredFiles.AsNoTracking()
            .Where(l => l.RequiredFileId == id)
            .Select(l => l.SubcaseDefinition.CaseType.Name + " › " + l.SubcaseDefinition.Name)
            .ToListAsync(ct));
        if (usedBy.Count > 0)
        {
            usedBy.Sort(StringComparer.CurrentCulture);
            throw new AppException(
                $"Used by {string.Join(", ", usedBy.Take(3))}{(usedBy.Count > 3 ? $" and {usedBy.Count - 3} more" : "")}. Remove it there first.",
                StatusCodes.Status409Conflict);
        }
        db.RequiredFiles.Remove(entity);
        await db.SaveChangesAsync(ct);
    }

    private async Task<string> ValidateNameAsync(string rawName, Guid? excludeId, CancellationToken ct)
    {
        var name = rawName.Trim();
        if (string.IsNullOrWhiteSpace(name)) throw new AppException("Name is required.");
        if (await db.RequiredFiles.AnyAsync(f => f.Id != excludeId && f.Name == name, ct))
            throw new AppException("A required file with that name already exists.", StatusCodes.Status409Conflict);
        return name;
    }

    private async Task<RequiredFile> LoadAsync(Guid id, CancellationToken ct) =>
        await db.RequiredFiles.FirstOrDefaultAsync(f => f.Id == id, ct)
        ?? throw new AppException("Required file not found.", StatusCodes.Status404NotFound);

    private static RequiredFileDto ToDto(RequiredFile f) => new(f.Id, f.Name, f.FileType, f.RowVersion);
}
