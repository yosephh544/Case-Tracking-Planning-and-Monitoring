using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// The subcases waiting on the signed-in handler: active stages routed to a unit they belong to
// (home unit or a unit where they hold a role), limited to the stage's role when it names one.
// Stages that could not be routed to a unit show to handlers whose unit has the required type.
public sealed class CaseQueueService(AppDbContext db, ICurrentUser currentUser)
{
    private static readonly SubcaseStatus[] Active = [SubcaseStatus.Open, SubcaseStatus.InProgress, SubcaseStatus.Returned];

    public async Task<PagedResult<CaseQueueItemDto>> ListAsync(CaseQueueQuery query, CancellationToken ct)
    {
        var items = await ScopeAsync(ct);
        if (query.Status is { } status)
            items = items.Where(s => s.Status == status);
        if (query.OverdueOnly)
        {
            var now = DateTime.UtcNow;
            items = items.Where(s => s.DueAt != null && s.DueAt < now);
        }
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            items = items.Where(s =>
                s.CaseRecord.CaseNumber.Contains(term) ||
                s.CaseRecord.Title.Contains(term) ||
                s.Name.Contains(term) ||
                (s.CaseRecord.Client != null && s.CaseRecord.Client.FullName.Contains(term)));
        }

        // Most urgent first; stages without a deadline go last.
        var page = await items
            .OrderBy(s => s.DueAt == null)
            .ThenBy(s => s.DueAt)
            .ThenBy(s => s.CreatedAt)
            .Select(s => new CaseQueueItemDto(
                s.Id,
                s.CaseRecordId,
                s.CaseRecord.CaseNumber,
                s.CaseRecord.Title,
                s.Name,
                s.Order,
                s.Status,
                s.OrgUnitType,
                s.OrgUnit != null ? s.OrgUnit.Name : null,
                s.CaseRecord.Client != null ? s.CaseRecord.Client.FullName : null,
                s.StartedAt,
                s.DueAt,
                db.SubcaseDefinitionRequiredFiles.Count(l =>
                    l.SubcaseDefinitionId == s.SubcaseDefinitionId && l.RequiredFile.IsRequired &&
                    !db.CaseAttachments.Any(a => a.CaseRecordId == s.CaseRecordId && a.RequiredFileId == l.RequiredFileId)),
                s.AssignedUserName,
                Array.Empty<SubcaseAction>(),
                s.RowVersion))
            .ToPagedResultAsync(query, ct);

        // Everything in the queue is in the caller's scope, so the status alone decides the actions.
        return page with { Items = page.Items.Select(i => i with { AllowedActions = CaseWorkflowService.AllowedActions(i.Status) }).ToList() };
    }

    public async Task<CaseQueueSummaryDto> GetSummaryAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var endOfDay = now.Date.AddDays(1);
        var rows = await (await ScopeAsync(ct))
            .Select(s => new { s.Status, s.DueAt })
            .ToListAsync(ct);

        return new CaseQueueSummaryDto(
            rows.Count,
            rows.Count(r => r.Status == SubcaseStatus.Open),
            rows.Count(r => r.Status == SubcaseStatus.InProgress),
            rows.Count(r => r.Status == SubcaseStatus.Returned),
            rows.Count(r => r.DueAt < now),
            rows.Count(r => r.DueAt >= now && r.DueAt < endOfDay));
    }

    // Active stages the signed-in handler may act on.
    public async Task<IQueryable<CaseSubcase>> ScopeAsync(CancellationToken ct)
    {
        var userId = currentUser.UserId
            ?? throw new AppException("Sign in to see your queue.", StatusCodes.Status401Unauthorized);

        var homeUnitId = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId).Select(u => u.OrgUnitId).FirstOrDefaultAsync(ct);
        var assignments = await db.UserRoles.AsNoTracking()
            .Where(r => r.UserId == userId)
            .Select(r => new { r.RoleId, r.OrgUnitId })
            .ToListAsync(ct);

        var unitIds = assignments.Select(a => a.OrgUnitId).Append(homeUnitId).Distinct().ToArray();
        var roleIds = assignments.Select(a => a.RoleId).Distinct().ToArray();
        var unitTypes = await db.OrgUnits.AsNoTracking()
            .Where(u => unitIds.Contains(u.Id)).Select(u => u.UnitType).Distinct().ToArrayAsync(ct);

        return db.CaseSubcases.AsNoTracking()
            .Where(s => Active.Contains(s.Status))
            .Where(s =>
                (s.OrgUnitId != null && unitIds.Contains(s.OrgUnitId.Value) &&
                    // The role must be held in that same unit, not just anywhere.
                    (s.RoleId == null || db.UserRoles.Any(r => r.UserId == userId && r.RoleId == s.RoleId && r.OrgUnitId == s.OrgUnitId))) ||
                (s.OrgUnitId == null && unitTypes.Contains(s.OrgUnitType) &&
                    (s.RoleId == null || roleIds.Contains(s.RoleId.Value))));
    }
}
