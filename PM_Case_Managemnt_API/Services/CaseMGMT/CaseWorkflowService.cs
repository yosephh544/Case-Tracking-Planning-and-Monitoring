using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Sms;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// Moves a case's stages forward:
//   Start    Open/Returned -> InProgress       (the handler takes the stage; its phase timer starts here)
//   Approve  InProgress    -> Approved         (needs the stage's documents; opens the next step when this step is done)
//   Return   InProgress    -> Returned         (back to the applicant with a reason; case waits on the client)
//   Reject   InProgress/Returned -> Rejected   (with a reason; ends the case and cancels the other stages)
public sealed class CaseWorkflowService(
    AppDbContext db, ICurrentUser currentUser, CaseQueueService queue, CaseService cases, SmsNotifier sms,
    CaseAssignmentService assignment)
{
    private static readonly SubcaseStatus[] Unfinished =
        [SubcaseStatus.Pending, SubcaseStatus.Open, SubcaseStatus.InProgress, SubcaseStatus.Returned];

    public static IReadOnlyList<SubcaseAction> AllowedActions(SubcaseStatus status) => status switch
    {
        SubcaseStatus.Open => [SubcaseAction.Start],
        SubcaseStatus.Returned => [SubcaseAction.Start, SubcaseAction.Reject],
        SubcaseStatus.InProgress => [SubcaseAction.Approve, SubcaseAction.Return, SubcaseAction.Reject],
        _ => [],
    };

    public async Task<CaseDetailDto> ActAsync(Guid caseId, Guid subcaseId, SubcaseActionRequest request, CancellationToken ct)
    {
        // The queue scope is the authorization rule: only stages routed to the caller can be acted on.
        var inScope = await (await queue.ScopeAsync(ct)).AnyAsync(s => s.Id == subcaseId && s.CaseRecordId == caseId, ct);
        var stage = await db.CaseSubcases.Include(s => s.CaseRecord)
            .FirstOrDefaultAsync(s => s.Id == subcaseId && s.CaseRecordId == caseId, ct)
            ?? throw new AppException("Subcase not found.", StatusCodes.Status404NotFound);
        if (!inScope)
            throw new AppException("This subcase is not in your queue.", StatusCodes.Status403Forbidden);
        db.ExpectVersion(stage, request.RowVersion);

        if (!AllowedActions(stage.Status).Contains(request.Action))
            throw new AppException($"A subcase that is {stage.Status} cannot be {PastTense(request.Action)}. Reload the case.", StatusCodes.Status409Conflict);

        var note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        if (note is null && request.Action is SubcaseAction.Reject or SubcaseAction.Return)
            throw new AppException(request.Action == SubcaseAction.Reject
                ? "Give the reason for rejecting."
                : "Say what the applicant needs to do or bring.");

        var userName = await CurrentUserNameAsync(ct);
        var now = DateTime.UtcNow;
        var record = stage.CaseRecord;
        var from = stage.Status;
        var caseBefore = record.Status;

        switch (request.Action)
        {
            case SubcaseAction.Start:
                if (from == SubcaseStatus.Returned)
                    ResumeTimer(stage, now);   // waiting on the applicant does not count
                else
                    stage.StartedAt = now;     // the phase timer starts when someone takes it
                stage.Status = SubcaseStatus.InProgress;
                if (stage.AssignedUserId != currentUser.UserId) stage.AssignedAt = now;
                stage.AssignedUserId = currentUser.UserId;
                stage.AssignedUserName = userName;
                if (record.Status is CaseStatus.Submitted ||
                    (record.Status is CaseStatus.PendingClient && !await OtherStageReturnedAsync(stage, ct)))
                    record.Status = CaseStatus.InProgress;
                break;

            case SubcaseAction.Approve:
                await EnsureDocumentsAsync(stage, ct);
                stage.Status = SubcaseStatus.Approved;
                stage.CompletedAt = now;
                await AdvanceAsync(stage, now, ct);
                break;

            case SubcaseAction.Return:
                stage.Status = SubcaseStatus.Returned;
                stage.WaitingSince = now;
                record.Status = CaseStatus.PendingClient;
                break;

            case SubcaseAction.Reject:
                ResumeTimer(stage, now);
                stage.Status = SubcaseStatus.Rejected;
                stage.CompletedAt = now;
                var others = await db.CaseSubcases
                    .Where(s => s.CaseRecordId == caseId && s.Id != stage.Id && Unfinished.Contains(s.Status))
                    .ToListAsync(ct);
                foreach (var other in others)
                {
                    other.Status = SubcaseStatus.Cancelled;
                    other.CompletedAt = now;
                }
                record.Status = CaseStatus.Rejected;
                break;
        }

        // The applicant hears about the steps that concern them; the outbox row commits with this change.
        var smsEvent = request.Action switch
        {
            SubcaseAction.Start when caseBefore == CaseStatus.Submitted && record.Status == CaseStatus.InProgress => SmsCatalog.Accepted,
            SubcaseAction.Return => SmsCatalog.InfoRequested,
            SubcaseAction.Reject => SmsCatalog.Rejected,
            SubcaseAction.Approve when caseBefore != CaseStatus.Approved && record.Status == CaseStatus.Approved => SmsCatalog.Approved,
            _ => null,
        };
        if (smsEvent is not null)
            await sms.QueueAsync(record, smsEvent, note, ct);

        db.CaseSubcaseActions.Add(new CaseSubcaseAction
        {
            CaseRecordId = caseId,
            CaseSubcaseId = stage.Id,
            Action = request.Action,
            FromStatus = from,
            ToStatus = stage.Status,
            Note = note,
            UserId = currentUser.UserId,
            UserName = userName,
        });
        await db.SaveChangesAsync(ct);
        return await cases.GetAsync(caseId, ct);
    }

    // When every stage of this step is approved, the next step opens; after the last step the case is approved.
    private async Task AdvanceAsync(CaseSubcase approved, DateTime now, CancellationToken ct)
    {
        var stages = await db.CaseSubcases.Where(s => s.CaseRecordId == approved.CaseRecordId).ToListAsync(ct);
        if (stages.Any(s => s.Order == approved.Order && s.Status != SubcaseStatus.Approved))
            return;

        var next = stages.Where(s => s.Status == SubcaseStatus.Pending).ToList();
        if (next.Count == 0)
        {
            if (stages.All(s => s.Status == SubcaseStatus.Approved))
                approved.CaseRecord.Status = CaseStatus.Approved;
            return;
        }

        var nextOrder = next.Min(s => s.Order);
        // The next step opens for its unit; each stage's clock starts when someone takes it.
        var opened = next.Where(s => s.Order == nextOrder).ToList();
        foreach (var s in opened)
            s.Status = SubcaseStatus.Open;
        approved.CaseRecord.Status = CaseStatus.InProgress;
        // Each opened stage goes to the least busy employee of its unit.
        await assignment.AssignAsync(opened, ct);
    }

    // Closes an applicant wait, if one is open, adding it to the time the phase timer skips.
    private static void ResumeTimer(CaseSubcase stage, DateTime now)
    {
        if (stage.WaitingSince is not { } since) return;
        stage.WaitingMinutes += (int)Math.Max(0, (now - since).TotalMinutes);
        stage.WaitingSince = null;
    }

    private async Task EnsureDocumentsAsync(CaseSubcase stage, CancellationToken ct)
    {
        if (stage.SubcaseDefinitionId is null) return;
        var missing = await db.SubcaseDefinitionRequiredFiles.AsNoTracking()
            .Where(l => l.SubcaseDefinitionId == stage.SubcaseDefinitionId && l.RequiredFile.IsRequired &&
                        !db.CaseAttachments.Any(a => a.CaseRecordId == stage.CaseRecordId && a.RequiredFileId == l.RequiredFileId))
            .Select(l => l.RequiredFile.Name)
            .OrderBy(n => n)
            .ToListAsync(ct);
        if (missing.Count > 0)
            throw new AppException($"Upload the documents this subcase needs before approving: {string.Join(", ", missing)}.", StatusCodes.Status409Conflict);
    }

    private Task<bool> OtherStageReturnedAsync(CaseSubcase stage, CancellationToken ct) =>
        db.CaseSubcases.AnyAsync(s => s.CaseRecordId == stage.CaseRecordId && s.Id != stage.Id && s.Status == SubcaseStatus.Returned, ct);

    private async Task<string?> CurrentUserNameAsync(CancellationToken ct) =>
        currentUser.UserId is { } id
            ? await db.Users.AsNoTracking().Where(u => u.Id == id).Select(u => u.FullName).FirstOrDefaultAsync(ct)
            : null;

    private static string PastTense(SubcaseAction action) => action switch
    {
        SubcaseAction.Start => "started",
        SubcaseAction.Approve => "approved",
        SubcaseAction.Return => "returned",
        _ => "rejected",
    };
}
