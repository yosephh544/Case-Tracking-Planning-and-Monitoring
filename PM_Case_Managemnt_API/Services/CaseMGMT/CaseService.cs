using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// Skeleton service over the existing Cases table; intake, routing, subcases, and actions will plug in here.
public sealed class CaseService(AppDbContext db)
{
    // shortcut: CaseRecord has no OrgUnitId yet; add org-subtree scope filtering once routing/assignment is modeled.
    public Task<PagedResult<CaseListItemDto>> ListAsync(CaseQuery query, CancellationToken ct)
    {
        var cases = db.Cases.AsNoTracking();

        if (query.Status is { } status)
            cases = cases.Where(c => c.Status == status);
        if (query.Source is { } source)
            cases = cases.Where(c => c.Source == source);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            cases = cases.Where(c =>
                c.CaseNumber.Contains(term) ||
                c.Title.Contains(term) ||
                (c.Client != null && c.Client.FullName.Contains(term)));
        }

        return cases
            .OrderByDescending(c => c.CreatedAt)
            .ThenByDescending(c => c.Id)
            .Select(c => new CaseListItemDto(
                c.Id,
                c.CaseNumber,
                c.Title,
                c.Source,
                c.Status,
                c.Client != null ? c.Client.FullName : null,
                c.CreatedAt,
                c.DueAt))
            .ToPagedResultAsync(query, ct);
    }

    public async Task<CaseSummaryDto> GetSummaryAsync(CancellationToken ct)
    {
        var counts = await db.Cases.AsNoTracking()
            .GroupBy(c => c.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        int CountOf(params CaseStatus[] statuses) =>
            counts.Where(x => statuses.Contains(x.Status)).Sum(x => x.Count);

        var total = counts.Sum(x => x.Count);
        var open = CountOf(CaseStatus.Submitted, CaseStatus.InProgress);
        var pendingClient = CountOf(CaseStatus.PendingClient);
        var resolved = CountOf(CaseStatus.Approved, CaseStatus.Rejected, CaseStatus.Completed, CaseStatus.Closed);
        return new CaseSummaryDto(total, open, pendingClient, resolved);
    }

    public async Task<CaseDetailDto> GetAsync(Guid id, CancellationToken ct) =>
        await db.Cases.AsNoTracking()
            .Where(c => c.Id == id)
            .Select(c => new CaseDetailDto(
                c.Id,
                c.CaseNumber,
                c.Title,
                c.Source,
                c.Status,
                c.Client != null ? c.Client.FullName : null,
                c.CreatedAt,
                c.UpdatedAt,
                c.DueAt,
                c.RowVersion))
            .FirstOrDefaultAsync(ct)
        ?? throw new AppException("Case not found.", StatusCodes.Status404NotFound);
}
