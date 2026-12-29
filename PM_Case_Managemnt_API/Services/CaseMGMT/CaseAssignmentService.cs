using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// Gives each newly opened stage to the least busy employee who may work it, and lets a supervisor move it.
// Eligible: active, and holds in the stage's unit a role that grants case.decide (plus the stage's role, if it names one).
// Least busy: fewest active stages assigned; ties go to whoever was given work longest ago.
public sealed class CaseAssignmentService(AppDbContext db, ICurrentUser currentUser)
{
    public const string SystemName = "System";

    private static readonly SubcaseStatus[] Active = [SubcaseStatus.Open, SubcaseStatus.InProgress, SubcaseStatus.Returned];

    private sealed record Candidate(Guid Id, string FullName, int Load, DateTime? LastAssignedAt);

    // Assigns stages that were just opened. Stages of one call spread out: each pick counts toward the next.
    public async Task AssignAsync(IEnumerable<CaseSubcase> openedStages, CancellationToken ct)
    {
        var picked = new Dictionary<Guid, int>();
        var cache = new Dictionary<(Guid, Guid?, Guid?), List<Candidate>>();
        var now = DateTime.UtcNow;
        foreach (var stage in openedStages.Where(s => s.OrgUnitId != null && s.AssignedUserId == null))
        {
            var key = (stage.OrgUnitId!.Value, stage.RoleId, stage.ServiceAreaId);
            if (!cache.TryGetValue(key, out var candidates))
                cache[key] = candidates = await CandidatesAsync([stage.OrgUnitId.Value], stage.RoleId, stage.ServiceAreaId, ct);
            var choice = candidates
                .OrderBy(c => c.Load + picked.GetValueOrDefault(c.Id))
                .ThenBy(c => picked.ContainsKey(c.Id))
                .ThenBy(c => c.LastAssignedAt ?? DateTime.MinValue)
                .ThenBy(c => c.FullName, StringComparer.CurrentCulture)
                .FirstOrDefault();
            if (choice is null) continue;   // nobody to give it to: it waits in the unit's queue

            picked[choice.Id] = picked.GetValueOrDefault(choice.Id) + 1;
            Give(stage, choice.Id, choice.FullName, now);
            Log(stage, $"Assigned automatically to {choice.FullName}", SystemName);
        }
    }

    public async Task<IReadOnlyList<SubcaseAssigneeDto>> ListAssigneesAsync(Guid caseId, Guid subcaseId, CancellationToken ct)
    {
        var stage = await LoadStageAsync(caseId, subcaseId, tracked: false, ct);
        var candidates = await CandidatesAsync(await UnitsForAsync(stage, ct), stage.RoleId, stage.ServiceAreaId, ct);
        return candidates
            .OrderBy(c => c.Load).ThenBy(c => c.FullName, StringComparer.CurrentCulture)
            .Select(c => new SubcaseAssigneeDto(c.Id, c.FullName, c.Load, c.Id == stage.AssignedUserId))
            .ToList();
    }

    public async Task ReassignAsync(Guid caseId, Guid subcaseId, AssignSubcaseRequest request, CancellationToken ct)
    {
        var stage = await LoadStageAsync(caseId, subcaseId, tracked: true, ct);
        db.ExpectVersion(stage, request.RowVersion);
        if (!Active.Contains(stage.Status))
            throw new AppException($"A subcase that is {stage.Status} cannot be reassigned. Reload the case.", StatusCodes.Status409Conflict);
        if (request.UserId == stage.AssignedUserId)
            throw new AppException(request.UserId is null ? "This subcase is already in the unit queue." : "This subcase is already assigned to that employee.");

        string note;
        if (request.UserId is { } userId)
        {
            var candidate = (await CandidatesAsync(await UnitsForAsync(stage, ct), stage.RoleId, stage.ServiceAreaId, ct)).FirstOrDefault(c => c.Id == userId)
                ?? throw new AppException("That employee cannot work this subcase: they need a role with Case decide in its unit and a matching branch.");
            Give(stage, candidate.Id, candidate.FullName, DateTime.UtcNow);
            note = $"Assigned to {candidate.FullName}";
        }
        else
        {
            stage.AssignedUserId = null;
            stage.AssignedUserName = null;
            stage.AssignedAt = null;
            note = "Returned to the unit queue";
        }

        var userName = currentUser.UserId is { } id
            ? await db.Users.AsNoTracking().Where(u => u.Id == id).Select(u => u.FullName).FirstOrDefaultAsync(ct)
            : null;
        Log(stage, note, userName);
        await db.SaveChangesAsync(ct);
    }

    private async Task<List<Candidate>> CandidatesAsync(Guid[] unitIds, Guid? roleId, Guid? serviceAreaId, CancellationToken ct)
    {
        // A branch-based stage only reaches staff whose own area covers the case's area.
        Guid[] areaScope = [];
        if (serviceAreaId is { } seed)
        {
            var tree = new ServiceAreaTree(await db.ServiceAreas.AsNoTracking().ToListAsync(ct));
            areaScope = tree.Lineage(seed).Select(a => a.Id).ToArray();
        }

        return await db.Users.AsNoTracking()
            .Where(u => u.Status == UserStatus.Active &&
                u.UserRoles.Any(r => unitIds.Contains(r.OrgUnitId) &&
                    r.Role.RolePermissions.Any(p => p.Permission.Key == Permissions.CaseDecide) &&
                    (roleId == null || r.RoleId == roleId) &&
                    ((r.OrgUnit.UnitType != OrgUnitType.Branch) || serviceAreaId == null ||
                        (u.ServiceAreaId != null && areaScope.Contains(u.ServiceAreaId.Value)))))
            .Select(u => new Candidate(
                u.Id,
                u.FullName,
                db.CaseSubcases.Count(s => s.AssignedUserId == u.Id && Active.Contains(s.Status)),
                db.CaseSubcases.Where(s => s.AssignedUserId == u.Id).Max(s => s.AssignedAt)))
            .ToListAsync(ct);
    }

    // A stage that was never routed to one unit may go to anyone in a unit of its type, but an
    // area-less stage never lands in a branch-based unit.
    private async Task<Guid[]> UnitsForAsync(CaseSubcase stage, CancellationToken ct) =>
        stage.OrgUnitId is { } unitId
            ? [unitId]
            : await db.OrgUnits.AsNoTracking()
                .Where(u => u.UnitType == stage.OrgUnitType && (stage.ServiceAreaId != null || stage.OrgUnitType != OrgUnitType.Branch))
                .Select(u => u.Id).ToArrayAsync(ct);

    private async Task<CaseSubcase> LoadStageAsync(Guid caseId, Guid subcaseId, bool tracked, CancellationToken ct)
    {
        var query = tracked ? db.CaseSubcases : db.CaseSubcases.AsNoTracking();
        return await query.FirstOrDefaultAsync(s => s.Id == subcaseId && s.CaseRecordId == caseId, ct)
            ?? throw new AppException("Subcase not found.", StatusCodes.Status404NotFound);
    }

    private static void Give(CaseSubcase stage, Guid userId, string name, DateTime now)
    {
        stage.AssignedUserId = userId;
        stage.AssignedUserName = name;
        stage.AssignedAt = now;
    }

    private void Log(CaseSubcase stage, string note, string? userName) =>
        db.CaseSubcaseActions.Add(new CaseSubcaseAction
        {
            CaseRecordId = stage.CaseRecordId,
            CaseSubcaseId = stage.Id,
            Action = SubcaseAction.Reassign,
            FromStatus = stage.Status,
            ToStatus = stage.Status,
            Note = note,
            UserId = userName == SystemName ? null : currentUser.UserId,
            UserName = userName,
        });
}
