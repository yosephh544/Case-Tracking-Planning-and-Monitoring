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
            .OrderBy(t => t.Name)
            .ToListAsync(ct);

        var sequences = activeYear is null
            ? new Dictionary<Guid, int>()
            : await db.CaseNumberSequences.AsNoTracking()
                .Where(s => s.BudgetYearId == activeYear.Id)
                .ToDictionaryAsync(s => s.CaseTypeId, s => s.LastNumber, ct);

        var items = types.Select(t =>
        {
            var nextNo = sequences.GetValueOrDefault(t.Id) + 1;
            var sample = yearToken is null ? null : FormatCaseNumber(yearToken, t.Code, nextNo);
            return new CaseTypeDto(t.Id, t.Name, t.Code, t.IsActive, nextNo, sample, t.RowVersion);
        }).ToArray();

        return new CaseTypeCatalogDto(activeYear?.Name, yearToken, items);
    }

    public async Task<CaseTypeDto> CreateAsync(CreateCaseTypeRequest request, CancellationToken ct)
    {
        var (name, code) = Normalize(request.Name, request.Code);
        await EnsureUniqueAsync(null, name, code, ct);

        var entity = new CaseType { Name = name, Code = code, IsActive = request.IsActive };
        db.CaseTypes.Add(entity);
        await db.SaveChangesAsync(ct);
        return await ToDtoWithPreviewAsync(entity, ct);
    }

    public async Task<CaseTypeDto> UpdateAsync(Guid id, UpdateCaseTypeRequest request, CancellationToken ct)
    {
        var entity = await LoadAsync(id, ct);
        var (name, code) = Normalize(request.Name, request.Code);
        await EnsureUniqueAsync(id, name, code, ct);

        db.ExpectVersion(entity, request.RowVersion);
        entity.Name = name;
        entity.Code = code;
        entity.IsActive = request.IsActive;
        await db.SaveChangesAsync(ct);
        return await ToDtoWithPreviewAsync(entity, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var entity = await LoadAsync(id, ct);
        var hasIssuedNumbers = await db.CaseNumberSequences.AnyAsync(s => s.CaseTypeId == id && s.LastNumber > 0, ct);
        if (hasIssuedNumbers)
            throw new AppException("This case type already issued case numbers. Deactivate it instead.", StatusCodes.Status409Conflict);

        db.CaseTypes.Remove(entity);
        await db.SaveChangesAsync(ct);
    }

    // Atomically reserves the next {budgetYear}-{code}-{seq:D4} number for the active budget year.
    public async Task<string> GenerateNextCaseNumberAsync(Guid caseTypeId, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var activeYear = await db.BudgetYears
                .FirstOrDefaultAsync(b => b.Status == BudgetYearStatus.Active, ct)
                ?? throw new AppException("No active budget year is configured.", StatusCodes.Status409Conflict);

            var caseType = await db.CaseTypes.FirstOrDefaultAsync(t => t.Id == caseTypeId && t.IsActive, ct)
                ?? throw new AppException("Active case type not found.", StatusCodes.Status404NotFound);

            var seq = await db.CaseNumberSequences
                .FirstOrDefaultAsync(s => s.CaseTypeId == caseTypeId && s.BudgetYearId == activeYear.Id, ct);
            if (seq is null)
            {
                seq = new CaseNumberSequence { CaseTypeId = caseTypeId, BudgetYearId = activeYear.Id, LastNumber = 1 };
                db.CaseNumberSequences.Add(seq);
            }
            else
            {
                seq.LastNumber++;
            }

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return FormatCaseNumber(ExtractBudgetYearToken(activeYear.Name), caseType.Code, seq.LastNumber);
        });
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

        var nextNo = lastNo + 1;
        var sample = activeYear is null ? null : FormatCaseNumber(ExtractBudgetYearToken(activeYear.Name), entity.Code, nextNo);
        return new CaseTypeDto(entity.Id, entity.Name, entity.Code, entity.IsActive, nextNo, sample, entity.RowVersion);
    }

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
