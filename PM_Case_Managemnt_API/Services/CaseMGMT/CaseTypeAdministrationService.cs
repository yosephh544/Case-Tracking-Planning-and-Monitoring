using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

public sealed partial class CaseTypeAdministrationService(AppDbContext db)
{
    [GeneratedRegex(@"\d{4}")]
    private static partial Regex FourDigitYearRegex();

    [GeneratedRegex(@"[^A-Z0-9]")]
    private static partial Regex NonAlnumRegex();

    // Turns e.g. "2018 E.C." -> "2018", "FY 2026/27" -> "2026", "BY1" -> "BY1".
    public static string ExtractBudgetYearToken(string budgetYearName)
    {
        var yearMatch = FourDigitYearRegex().Match(budgetYearName);
        if (yearMatch.Success) return yearMatch.Value;
        var clean = NonAlnumRegex().Replace(budgetYearName.ToUpperInvariant(), "");
        return clean.Length == 0 ? "0000" : clean[..Math.Min(clean.Length, 8)];
    }

    public static string FormatCaseNumber(string budgetYearToken, string caseCode, int sequenceNumber) =>
        $"{budgetYearToken}-{caseCode.ToUpperInvariant()}-{sequenceNumber:D4}";

    public async Task<CaseTypeCatalogDto> ListAsync(CancellationToken ct)
    {
        var activeYear = await db.BudgetYears.AsNoTracking()
            .Where(b => b.Status == BudgetYearStatus.Active)
            .Select(b => new { b.Id, b.Name })
            .FirstOrDefaultAsync(ct);

        var yearToken = activeYear is null ? null : ExtractBudgetYearToken(activeYear.Name);
        var types = await db.CaseTypes.AsNoTracking()
            .Include(t => t.OrgUnit)
            .OrderBy(t => t.Name)
            .ToListAsync(ct);

        var sequences = activeYear is null
            ? new Dictionary<Guid, int>()
            : await db.CaseNumberSequences.AsNoTracking()
                .Where(s => s.BudgetYearId == activeYear.Id)
                .ToDictionaryAsync(s => s.CaseTypeId, s => s.LastNumber, ct);

        var subcaseRows = await db.SubcaseDefinitions.AsNoTracking()
            .Where(s => s.IsActive)
            .Select(s => new { s.CaseTypeId, s.Order, s.ExecutionMode, s.SlaMinutes })
            .ToListAsync(ct);

        var subcaseCounts = await db.SubcaseDefinitions.AsNoTracking()
            .GroupBy(s => s.CaseTypeId)
            .Select(g => new { CaseTypeId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.CaseTypeId, x => x.Count, ct);

        var filesByCaseType = (await db.CaseTypeRequiredFiles.AsNoTracking()
                .OrderBy(l => l.RequiredFile.Name)
                .Select(l => new { l.CaseTypeId, File = new RequiredFileDto(l.RequiredFile.Id, l.RequiredFile.Name, l.RequiredFile.FileType, l.RequiredFile.IsRequired, l.RequiredFile.MaxSizeMb, l.RequiredFile.RowVersion) })
                .ToListAsync(ct))
            .GroupBy(x => x.CaseTypeId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<RequiredFileDto>)g.Select(x => x.File).ToArray());

        var slaByCaseType = subcaseRows
            .GroupBy(s => s.CaseTypeId)
            .ToDictionary(
                g => g.Key,
                g => ComputeTotalSlaMinutes(g.Select(x => (x.Order, x.ExecutionMode, x.SlaMinutes))));

        var items = types.Select(t =>
        {
            var nextNo = sequences.GetValueOrDefault(t.Id) + 1;
            var sample = yearToken is null ? null : FormatCaseNumber(yearToken, t.Code, nextNo);
            return new CaseTypeDto(
                t.Id, t.Name, t.Code, t.IsActive, t.HasSubcases, t.OrgUnitType, t.OrgUnitId, t.OrgUnit?.Name, t.SlaMinutes, nextNo, sample,
                subcaseCounts.GetValueOrDefault(t.Id),
                TotalSla(t, slaByCaseType.GetValueOrDefault(t.Id)),
                ParseLines(t.CustomerObligations),
                filesByCaseType.GetValueOrDefault(t.Id) ?? [],
                t.RowVersion);
        }).ToArray();

        return new CaseTypeCatalogDto(activeYear?.Name, yearToken, items);
    }

    public async Task<CaseTypeDto> CreateAsync(CreateCaseTypeRequest request, CancellationToken ct)
    {
        var (name, code) = Normalize(request.Name, request.Code);
        await EnsureUniqueAsync(null, name, code, ct);
        var fileIds = await ValidateRequiredFileIdsAsync(request.RequiredFileIds, ct);
        var (unitType, slaMinutes) = ResolveHandling(request.HasSubcases, request.OrgUnitType, request.SlaMinutes);
        var unit = unitType is { } type ? await ResolveUnitAsync(request.OrgUnitId, type, ct) : null;

        var entity = new CaseType
        {
            Name = name,
            Code = code,
            CustomerObligations = SerializeLines(request.CustomerObligations),
            IsActive = request.IsActive,
            HasSubcases = request.HasSubcases,
            OrgUnitType = unitType,
            OrgUnitId = unit?.Id,
            OrgUnit = unit,
            SlaMinutes = slaMinutes,
        };
        db.CaseTypes.Add(entity);
        db.CaseTypeRequiredFiles.AddRange(fileIds.Select(fid => new CaseTypeRequiredFile { CaseType = entity, RequiredFileId = fid }));
        await db.SaveChangesAsync(ct);
        return await ToDtoWithPreviewAsync(entity, ct);
    }

    public async Task<CaseTypeDto> UpdateAsync(Guid id, UpdateCaseTypeRequest request, CancellationToken ct)
    {
        var entity = await LoadAsync(id, ct);
        var (name, code) = Normalize(request.Name, request.Code);
        await EnsureUniqueAsync(id, name, code, ct);
        // null = leave links as they are (e.g. the activate/deactivate toggle doesn't send them)
        var fileIds = request.RequiredFileIds is null ? null : await ValidateRequiredFileIdsAsync(request.RequiredFileIds, ct);
        var (unitType, slaMinutes) = ResolveHandling(request.HasSubcases, request.OrgUnitType, request.SlaMinutes);
        var unit = unitType is { } type ? await ResolveUnitAsync(request.OrgUnitId, type, ct) : null;
        if (!request.HasSubcases && entity.HasSubcases && await db.SubcaseDefinitions.AnyAsync(s => s.CaseTypeId == id, ct))
            throw new AppException("This case type still has subcases. Remove them first to handle it without subcases.", StatusCodes.Status409Conflict);

        db.ExpectVersion(entity, request.RowVersion);
        entity.Name = name;
        entity.Code = code;
        entity.CustomerObligations = SerializeLines(request.CustomerObligations);
        entity.IsActive = request.IsActive;
        entity.HasSubcases = request.HasSubcases;
        entity.OrgUnitType = unitType;
        entity.OrgUnitId = unit?.Id;
        entity.OrgUnit = unit;
        entity.SlaMinutes = slaMinutes;
        if (fileIds is not null) await SyncRequiredFilesAsync(entity.Id, fileIds, ct);
        await db.SaveChangesAsync(ct);
        return await ToDtoWithPreviewAsync(entity, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var entity = await LoadAsync(id, ct);
        if (await db.SubcaseDefinitions.AnyAsync(s => s.CaseTypeId == id, ct))
            throw new AppException("Remove subcases first, or deactivate this case type.", StatusCodes.Status409Conflict);
        var hasIssuedNumbers = await db.CaseNumberSequences.AnyAsync(s => s.CaseTypeId == id && s.LastNumber > 0, ct);
        if (hasIssuedNumbers)
            throw new AppException("This case type already issued case numbers. Deactivate it instead.", StatusCodes.Status409Conflict);
        if (await db.SmsTemplates.AnyAsync(t => t.CaseTypeId == id, ct))
            throw new AppException("SMS templates use this case type. Change or delete them first.", StatusCodes.Status409Conflict);

        db.CaseTypeRequiredFiles.RemoveRange(await db.CaseTypeRequiredFiles.Where(l => l.CaseTypeId == id).ToListAsync(ct));
        db.CaseTypes.Remove(entity);
        await db.SaveChangesAsync(ct);
    }

    // ---------- Subcase definitions ----------

    public async Task<IReadOnlyList<SubcaseRoleOptionDto>> ListRoleOptionsAsync(CancellationToken ct) =>
        await db.Roles.AsNoTracking()
            .OrderBy(r => r.Name)
            .Select(r => new SubcaseRoleOptionDto(r.Id, r.Name, r.OrgUnitType))
            .ToArrayAsync(ct);

    public async Task<IReadOnlyList<UnitOptionDto>> ListUnitOptionsAsync(CancellationToken ct) =>
        await db.OrgUnits.AsNoTracking()
            .OrderBy(u => u.Name)
            .Select(u => new UnitOptionDto(u.Id, u.Name, u.UnitType, u.ParentUnit != null ? u.ParentUnit.Name : null))
            .ToArrayAsync(ct);

    public async Task<IReadOnlyList<SubcaseDefinitionDto>> ListSubcasesAsync(Guid caseTypeId, CancellationToken ct)
    {
        await LoadAsync(caseTypeId, ct);
        var subcases = await db.SubcaseDefinitions.AsNoTracking()
            .Include(s => s.Role)
            .Include(s => s.OrgUnit)
            .Where(s => s.CaseTypeId == caseTypeId)
            .OrderBy(s => s.Order).ThenBy(s => s.Name)
            .ToListAsync(ct);
        var files = await SubcaseFilesAsync(subcases.Select(s => s.Id).ToArray(), ct);
        return subcases.Select(s => ToSubcaseDto(s, files.GetValueOrDefault(s.Id) ?? [])).ToArray();
    }

    public async Task<SubcaseDefinitionDto> CreateSubcaseAsync(Guid caseTypeId, CreateSubcaseDefinitionRequest request, CancellationToken ct)
    {
        var caseType = await LoadAsync(caseTypeId, ct);
        if (!caseType.HasSubcases)
            throw new AppException("This case type is set to work without subcases. Turn on \"Has subcases\" first.", StatusCodes.Status409Conflict);
        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name)) throw new AppException("Subcase name is required.");
        if (await db.SubcaseDefinitions.AnyAsync(s => s.CaseTypeId == caseTypeId && s.Name == name, ct))
            throw new AppException("A subcase with that name already exists for this case type.", StatusCodes.Status409Conflict);

        var mode = request.ExecutionMode ?? throw new AppException("Select an execution mode.");
        var unitType = request.OrgUnitType ?? throw new AppException("Select a unit type.");
        var role = await ResolveSubcaseRoleAsync(request.RoleId, unitType, ct);
        var unit = await ResolveUnitAsync(request.OrgUnitId, unitType, ct);
        var fileIds = await ValidateRequiredFileIdsAsync(request.RequiredFileIds, ct);

        var entity = new SubcaseDefinition
        {
            CaseTypeId = caseTypeId,
            Name = name,
            Order = request.Order,
            ExecutionMode = mode,
            OrgUnitType = unitType,
            OrgUnitId = unit?.Id,
            OrgUnit = unit,
            RoleId = role?.Id,
            Role = role,
            SlaMinutes = request.SlaMinutes,
            FeeAmount = request.FeeAmount,
            IsActive = request.IsActive,
        };
        db.SubcaseDefinitions.Add(entity);
        db.SubcaseDefinitionRequiredFiles.AddRange(fileIds.Select(fid => new SubcaseDefinitionRequiredFile { SubcaseDefinition = entity, RequiredFileId = fid }));
        await db.SaveChangesAsync(ct);
        return await ToSubcaseDtoAsync(entity, ct);
    }

    public async Task<SubcaseDefinitionDto> UpdateSubcaseAsync(Guid caseTypeId, Guid id, UpdateSubcaseDefinitionRequest request, CancellationToken ct)
    {
        var entity = await db.SubcaseDefinitions.Include(s => s.Role).Include(s => s.OrgUnit)
            .FirstOrDefaultAsync(s => s.Id == id && s.CaseTypeId == caseTypeId, ct)
            ?? throw new AppException("Subcase not found.", StatusCodes.Status404NotFound);

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name)) throw new AppException("Subcase name is required.");
        if (await db.SubcaseDefinitions.AnyAsync(s => s.CaseTypeId == caseTypeId && s.Id != id && s.Name == name, ct))
            throw new AppException("A subcase with that name already exists for this case type.", StatusCodes.Status409Conflict);

        var mode = request.ExecutionMode ?? throw new AppException("Select an execution mode.");
        var unitType = request.OrgUnitType ?? throw new AppException("Select a unit type.");
        var role = await ResolveSubcaseRoleAsync(request.RoleId, unitType, ct);
        var unit = await ResolveUnitAsync(request.OrgUnitId, unitType, ct);
        // null = leave links as they are
        var fileIds = request.RequiredFileIds is null ? null : await ValidateRequiredFileIdsAsync(request.RequiredFileIds, ct);

        db.ExpectVersion(entity, request.RowVersion);
        entity.Name = name;
        entity.Order = request.Order;
        entity.ExecutionMode = mode;
        entity.OrgUnitType = unitType;
        entity.OrgUnitId = unit?.Id;
        entity.OrgUnit = unit;
        entity.RoleId = role?.Id;
        entity.Role = role;
        entity.SlaMinutes = request.SlaMinutes;
        entity.FeeAmount = request.FeeAmount;
        entity.IsActive = request.IsActive;
        if (fileIds is not null)
        {
            var existing = await db.SubcaseDefinitionRequiredFiles.Where(l => l.SubcaseDefinitionId == id).ToListAsync(ct);
            db.SubcaseDefinitionRequiredFiles.RemoveRange(existing.Where(l => !fileIds.Contains(l.RequiredFileId)));
            var have = existing.Select(l => l.RequiredFileId).ToHashSet();
            db.SubcaseDefinitionRequiredFiles.AddRange(fileIds.Where(fid => !have.Contains(fid))
                .Select(fid => new SubcaseDefinitionRequiredFile { SubcaseDefinitionId = id, RequiredFileId = fid }));
        }
        await db.SaveChangesAsync(ct);
        return await ToSubcaseDtoAsync(entity, ct);
    }

    public async Task DeleteSubcaseAsync(Guid caseTypeId, Guid id, CancellationToken ct)
    {
        var entity = await db.SubcaseDefinitions
            .FirstOrDefaultAsync(s => s.Id == id && s.CaseTypeId == caseTypeId, ct)
            ?? throw new AppException("Subcase not found.", StatusCodes.Status404NotFound);
        if (await db.CaseSubcases.AnyAsync(c => c.SubcaseDefinitionId == id, ct))
            throw new AppException("Registered cases already use this subcase. Deactivate it instead of deleting it.", StatusCodes.Status409Conflict);

        db.SubcaseDefinitionRequiredFiles.RemoveRange(
            await db.SubcaseDefinitionRequiredFiles.Where(l => l.SubcaseDefinitionId == id).ToListAsync(ct));
        db.SubcaseDefinitions.Remove(entity);
        await db.SaveChangesAsync(ct);
    }

    private async Task<Models.Auth.Role?> ResolveSubcaseRoleAsync(Guid? roleId, OrgUnitType unitType, CancellationToken ct)
    {
        if (roleId is not { } id) return null;
        var role = await db.Roles.FirstOrDefaultAsync(r => r.Id == id, ct)
            ?? throw new AppException("Selected role not found.", StatusCodes.Status404NotFound);
        if (role.OrgUnitType != unitType)
            throw new AppException($"Selected role does not apply to {unitType} units.");
        return role;
    }

    // An optional exact unit must be of the unit type that handles the work.
    private async Task<OrgUnit?> ResolveUnitAsync(Guid? unitId, OrgUnitType unitType, CancellationToken ct)
    {
        if (unitId is not { } id) return null;
        var unit = await db.OrgUnits.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new AppException("Selected unit not found.", StatusCodes.Status404NotFound);
        if (unit.UnitType != unitType)
            throw new AppException($"{unit.Name} is a {unit.UnitType}, not a {unitType}. Select a {unitType} unit.");
        return unit;
    }

    private static SubcaseDefinitionDto ToSubcaseDto(SubcaseDefinition s, IReadOnlyList<RequiredFileDto> files) =>
        new(s.Id, s.CaseTypeId, s.Name, s.Order, s.ExecutionMode, s.OrgUnitType, s.OrgUnitId, s.OrgUnit?.Name,
            s.RoleId, s.Role?.Name, s.SlaMinutes, s.FeeAmount, s.IsActive, files, s.RowVersion);

    private async Task<SubcaseDefinitionDto> ToSubcaseDtoAsync(SubcaseDefinition s, CancellationToken ct) =>
        ToSubcaseDto(s, (await SubcaseFilesAsync([s.Id], ct)).GetValueOrDefault(s.Id) ?? []);

    private async Task<Dictionary<Guid, IReadOnlyList<RequiredFileDto>>> SubcaseFilesAsync(Guid[] subcaseIds, CancellationToken ct) =>
        (await db.SubcaseDefinitionRequiredFiles.AsNoTracking()
            .Where(l => subcaseIds.Contains(l.SubcaseDefinitionId))
            .OrderBy(l => l.RequiredFile.Name)
            .Select(l => new { l.SubcaseDefinitionId, File = new RequiredFileDto(l.RequiredFile.Id, l.RequiredFile.Name, l.RequiredFile.FileType, l.RequiredFile.IsRequired, l.RequiredFile.MaxSizeMb, l.RequiredFile.RowVersion) })
            .ToListAsync(ct))
        .GroupBy(x => x.SubcaseDefinitionId)
        .ToDictionary(g => g.Key, g => (IReadOnlyList<RequiredFileDto>)g.Select(x => x.File).ToArray());

    // Atomically reserves the next {budgetYear}-{code}-{seq:D4} number for the active budget year.
    public async Task<string> GenerateNextCaseNumberAsync(Guid caseTypeId, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var caseType = await db.CaseTypes.FirstOrDefaultAsync(t => t.Id == caseTypeId && t.IsActive, ct)
                ?? throw new AppException("Active case type not found.", StatusCodes.Status404NotFound);
            var number = await ReserveCaseNumberAsync(caseType, ct);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return number;
        });
    }

    // Bumps the sequence row without saving: the caller saves it inside its own transaction,
    // so a failed registration does not burn a number. Concurrent bumps collide on RowVersion (409).
    public async Task<string> ReserveCaseNumberAsync(CaseType caseType, CancellationToken ct)
    {
        var activeYear = await db.BudgetYears
            .FirstOrDefaultAsync(b => b.Status == BudgetYearStatus.Active, ct)
            ?? throw new AppException("No active budget year is configured.", StatusCodes.Status409Conflict);

        var seq = await db.CaseNumberSequences
            .FirstOrDefaultAsync(s => s.CaseTypeId == caseType.Id && s.BudgetYearId == activeYear.Id, ct);
        if (seq is null)
        {
            seq = new CaseNumberSequence { CaseTypeId = caseType.Id, BudgetYearId = activeYear.Id, LastNumber = 1 };
            db.CaseNumberSequences.Add(seq);
        }
        else
        {
            seq.LastNumber++;
        }

        return FormatCaseNumber(ExtractBudgetYearToken(activeYear.Name), caseType.Code, seq.LastNumber);
    }

    private async Task<CaseType> LoadAsync(Guid id, CancellationToken ct) =>
        await db.CaseTypes.FirstOrDefaultAsync(t => t.Id == id, ct)
        ?? throw new AppException("Case type not found.", StatusCodes.Status404NotFound);

    private async Task EnsureUniqueAsync(Guid? excludeId, string name, string code, CancellationToken ct)
    {
        if (await db.CaseTypes.AnyAsync(t => t.Id != excludeId && t.Name == name, ct))
            throw new AppException("A case type with that name already exists.", StatusCodes.Status409Conflict);
        if (await db.CaseTypes.AnyAsync(t => t.Id != excludeId && t.Code == code, ct))
            throw new AppException("A case type with that code already exists.", StatusCodes.Status409Conflict);
    }

    private async Task<CaseTypeDto> ToDtoWithPreviewAsync(CaseType entity, CancellationToken ct)
    {
        var activeYear = await db.BudgetYears.AsNoTracking()
            .Where(b => b.Status == BudgetYearStatus.Active)
            .Select(b => new { b.Id, b.Name })
            .FirstOrDefaultAsync(ct);

        var lastNo = activeYear is null
            ? 0
            : await db.CaseNumberSequences.AsNoTracking()
                .Where(s => s.CaseTypeId == entity.Id && s.BudgetYearId == activeYear.Id)
                .Select(s => s.LastNumber)
                .FirstOrDefaultAsync(ct);

        var activeSubs = await db.SubcaseDefinitions.AsNoTracking()
            .Where(s => s.CaseTypeId == entity.Id && s.IsActive)
            .Select(s => new { s.Order, s.ExecutionMode, s.SlaMinutes })
            .ToListAsync(ct);
        var subcaseCount = await db.SubcaseDefinitions.AsNoTracking()
            .CountAsync(s => s.CaseTypeId == entity.Id, ct);

        var requiredFiles = await db.CaseTypeRequiredFiles.AsNoTracking()
            .Where(l => l.CaseTypeId == entity.Id)
            .OrderBy(l => l.RequiredFile.Name)
            .Select(l => new RequiredFileDto(l.RequiredFile.Id, l.RequiredFile.Name, l.RequiredFile.FileType, l.RequiredFile.IsRequired, l.RequiredFile.MaxSizeMb, l.RequiredFile.RowVersion))
            .ToListAsync(ct);

        var unitName = entity.OrgUnit?.Name ?? (entity.OrgUnitId is { } unitId
            ? await db.OrgUnits.AsNoTracking().Where(u => u.Id == unitId).Select(u => u.Name).FirstOrDefaultAsync(ct)
            : null);

        var nextNo = lastNo + 1;
        var sample = activeYear is null ? null : FormatCaseNumber(ExtractBudgetYearToken(activeYear.Name), entity.Code, nextNo);
        var totalSla = ComputeTotalSlaMinutes(activeSubs.Select(s => (s.Order, s.ExecutionMode, s.SlaMinutes)));
        return new CaseTypeDto(
            entity.Id, entity.Name, entity.Code, entity.IsActive, entity.HasSubcases, entity.OrgUnitType, entity.OrgUnitId, unitName, entity.SlaMinutes, nextNo, sample,
            subcaseCount, TotalSla(entity, totalSla), ParseLines(entity.CustomerObligations),
            requiredFiles, entity.RowVersion);
    }

    private static int TotalSla(CaseType t, int subcaseTotal) => t.HasSubcases ? subcaseTotal : t.SlaMinutes ?? 0;

    // Without subcases the case type needs its own unit type; with subcases its own fields are cleared.
    private static (OrgUnitType? UnitType, int? SlaMinutes) ResolveHandling(bool hasSubcases, OrgUnitType? unitType, int? slaMinutes)
    {
        if (hasSubcases) return (null, null);
        if (unitType is null) throw new AppException("Select the unit type that handles this case.");
        return (unitType, slaMinutes);
    }

    private async Task<Guid[]> ValidateRequiredFileIdsAsync(List<Guid>? ids, CancellationToken ct)
    {
        var distinct = (ids ?? []).Distinct().ToArray();
        if (distinct.Length == 0) return distinct;
        var found = await db.RequiredFiles.CountAsync(f => distinct.Contains(f.Id), ct);
        if (found != distinct.Length)
            throw new AppException("One or more selected required files no longer exist.", StatusCodes.Status404NotFound);
        return distinct;
    }

    private async Task SyncRequiredFilesAsync(Guid caseTypeId, Guid[] fileIds, CancellationToken ct)
    {
        var existing = await db.CaseTypeRequiredFiles.Where(l => l.CaseTypeId == caseTypeId).ToListAsync(ct);
        db.CaseTypeRequiredFiles.RemoveRange(existing.Where(l => !fileIds.Contains(l.RequiredFileId)));
        var have = existing.Select(l => l.RequiredFileId).ToHashSet();
        db.CaseTypeRequiredFiles.AddRange(fileIds.Where(fid => !have.Contains(fid))
            .Select(fid => new CaseTypeRequiredFile { CaseTypeId = caseTypeId, RequiredFileId = fid }));
    }

    // Sequential stages add together; parallel stages sharing the same Order contribute their max duration.
    public static int ComputeTotalSlaMinutes(IEnumerable<(int Order, ExecutionMode ExecutionMode, int? SlaMinutes)> stages)
    {
        var total = 0;
        foreach (var group in stages.GroupBy(s => s.Order))
        {
            var seq = group.Where(s => s.ExecutionMode == ExecutionMode.Sequential).Sum(s => s.SlaMinutes ?? 0);
            var parallel = group.Where(s => s.ExecutionMode == ExecutionMode.Parallel).Select(s => s.SlaMinutes ?? 0).DefaultIfEmpty(0).Max();
            total += seq + parallel;
        }
        return total;
    }

    private static string? SerializeLines(IEnumerable<string>? lines)
    {
        if (lines is null) return null;
        var cleaned = lines
            .SelectMany(l => l.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries))
            .Select(l => l.Trim())
            .Where(l => l.Length > 0)
            .ToArray();
        if (cleaned.Length == 0) return null;
        var joined = string.Join('\n', cleaned);
        if (joined.Length > 4000)
            throw new AppException("Checklist text must be at most 4000 characters.");
        return joined;
    }

    internal static IReadOnlyList<string> ParseLines(string? raw) =>
        string.IsNullOrWhiteSpace(raw)
            ? []
            : raw.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    private static (string Name, string Code) Normalize(string rawName, string rawCode)
    {
        var name = rawName.Trim();
        var code = rawCode.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(name))
            throw new AppException("Case type name is required.");
        if (code.Length is < 2 or > FieldLimits.CaseCode || code.Any(c => !char.IsAsciiLetterOrDigit(c)))
            throw new AppException("Case code must be 2 to 6 letters or digits.");
        return (name, code);
    }
}
