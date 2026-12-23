using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Common;

// SMS templates (FR-07), tenant settings and the audit log viewer (FR-08).
public sealed partial class SettingsAdministrationService(AppDbContext db, ICurrentUser me)
{
    public sealed record SmsEvent(string Key, string Description, string DefaultBody);

    // Events the system sends SMS for. Keys are fixed in code because the code raises them; the text is configurable.
    public static readonly SmsEvent[] SmsEvents =
    [
        new("case.submitted", "Request submitted", "Your request {case_number} for {service_name} has been received. Use this number to track it."),
        new("case.accepted", "Request accepted", "Your request {case_number} has been accepted and is now {status}."),
        new("case.info_requested", "More information needed", "We need more information for {case_number}. Please open the tracking page to respond."),
        new("case.approved", "Request approved", "Good news: your request {case_number} has been approved."),
        new("case.rejected", "Request rejected", "Your request {case_number} was not approved. Open the tracking page for details."),
        new("case.completed", "Request completed", "Your request {case_number} is complete. Thank you."),
    ];

    public static readonly string[] Placeholders = ["{case_number}", "{status}", "{service_name}", "{customer_name}", "{due_date}"];

    [GeneratedRegex(@"\{[^{}]*\}")]
    private static partial Regex PlaceholderRegex();

    public async Task<List<SmsTemplateDto>> ListSmsTemplatesAsync(CancellationToken ct)
    {
        var saved = await db.SmsTemplates.AsNoTracking().ToDictionaryAsync(t => t.Key, ct);
        return SmsEvents.Select(e => saved.TryGetValue(e.Key, out var t)
            ? new SmsTemplateDto(e.Key, e.Description, t.Body, t.IsActive, true, Placeholders, t.RowVersion)
            : new SmsTemplateDto(e.Key, e.Description, e.DefaultBody, true, false, Placeholders, null)).ToList();
    }

    public async Task<SmsTemplateDto> SaveSmsTemplateAsync(string key, SmsTemplateRequest r, CancellationToken ct)
    {
        var evt = SmsEvents.FirstOrDefault(e => e.Key == key)
            ?? throw new AppException("Unknown SMS template.", StatusCodes.Status404NotFound);

        var unknown = PlaceholderRegex().Matches(r.Body).Select(m => m.Value).FirstOrDefault(p => !Placeholders.Contains(p));
        if (unknown is not null)
            throw new AppException($"{unknown} isn't a known placeholder. Use {string.Join(", ", Placeholders)}.");

        var template = await db.SmsTemplates.FirstOrDefaultAsync(t => t.Key == key, ct);
        if (template is null)
        {
            template = new SmsTemplate { Key = key, Body = r.Body.Trim(), IsActive = r.IsActive };
            db.SmsTemplates.Add(template);
        }
        else
        {
            if (r.RowVersion is null) throw new AppException("RowVersion is required.");
            db.ExpectVersion(template, r.RowVersion);
            template.Body = r.Body.Trim();
            template.IsActive = r.IsActive;
        }
        await db.SaveChangesAsync(ct);
        return new SmsTemplateDto(key, evt.Description, template.Body, template.IsActive, true, Placeholders, template.RowVersion);
    }

    public async Task<TenantSettingsDto> GetTenantAsync(CancellationToken ct)
    {
        var t = await LoadTenantAsync(ct);
        return new TenantSettingsDto(t.Name, t.Code, t.SmsSenderId, t.RowVersion);
    }

    public async Task<TenantSettingsDto> SaveTenantAsync(TenantSettingsRequest r, CancellationToken ct)
    {
        var t = await LoadTenantAsync(ct);
        db.ExpectVersion(t, r.RowVersion);
        t.Name = r.Name.Trim();
        t.SmsSenderId = string.IsNullOrWhiteSpace(r.SmsSenderId) ? null : r.SmsSenderId.Trim();
        await db.SaveChangesAsync(ct);
        return new TenantSettingsDto(t.Name, t.Code, t.SmsSenderId, t.RowVersion);
    }

    // ---------- Budget years ----------

    public async Task<List<BudgetYearDto>> ListBudgetYearsAsync(CancellationToken ct) =>
        await db.BudgetYears.AsNoTracking()
            .OrderByDescending(b => b.StartDate)
            .Select(b => new BudgetYearDto(b.Id, b.Name, b.StartDate, b.EndDate, b.Status, b.RowVersion))
            .ToListAsync(ct);

    public async Task<BudgetYearDto> CreateBudgetYearAsync(CreateBudgetYearRequest r, CancellationToken ct)
    {
        var (name, start, end) = ValidateBudgetYear(r.Name, r.StartDate, r.EndDate);
        if (await db.BudgetYears.AnyAsync(b => b.Name == name, ct))
            throw new AppException("A budget year with that name already exists.", StatusCodes.Status409Conflict);
        await EnsureNoOverlapAsync(null, start, end, ct);

        var entity = new BudgetYear { Name = name, StartDate = start, EndDate = end, Status = BudgetYearStatus.Planned };
        db.BudgetYears.Add(entity);
        await db.SaveChangesAsync(ct);
        return ToDto(entity);
    }

    public async Task<BudgetYearDto> UpdateBudgetYearAsync(Guid id, UpdateBudgetYearRequest r, CancellationToken ct)
    {
        var entity = await LoadBudgetYearAsync(id, ct);
        if (entity.Status == BudgetYearStatus.Closed)
            throw new AppException("Closed budget years cannot be edited.", StatusCodes.Status409Conflict);

        var (name, start, end) = ValidateBudgetYear(r.Name, r.StartDate, r.EndDate);
        if (await db.BudgetYears.AnyAsync(b => b.Id != id && b.Name == name, ct))
            throw new AppException("A budget year with that name already exists.", StatusCodes.Status409Conflict);
        await EnsureNoOverlapAsync(id, start, end, ct);

        db.ExpectVersion(entity, r.RowVersion);
        entity.Name = name;
        entity.StartDate = start;
        entity.EndDate = end;
        await db.SaveChangesAsync(ct);
        return ToDto(entity);
    }

    public async Task<BudgetYearDto> ActivateBudgetYearAsync(Guid id, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var target = await LoadBudgetYearAsync(id, ct);
            if (target.Status == BudgetYearStatus.Closed)
                throw new AppException("Closed budget years cannot be reactivated.", StatusCodes.Status409Conflict);

            if (target.Status != BudgetYearStatus.Active)
            {
                var currentActive = await db.BudgetYears
                    .Where(b => b.Status == BudgetYearStatus.Active && b.Id != id)
                    .ToListAsync(ct);
                foreach (var active in currentActive) active.Status = BudgetYearStatus.Closed;
                if (currentActive.Count > 0) await db.SaveChangesAsync(ct);

                target.Status = BudgetYearStatus.Active;
                await db.SaveChangesAsync(ct);
            }

            await tx.CommitAsync(ct);
            return ToDto(target);
        });
    }

    public async Task<BudgetYearDto> CloseBudgetYearAsync(Guid id, CancellationToken ct)
    {
        var entity = await LoadBudgetYearAsync(id, ct);
        if (entity.Status != BudgetYearStatus.Active)
            throw new AppException("Only the active budget year can be closed.", StatusCodes.Status409Conflict);

        entity.Status = BudgetYearStatus.Closed;
        await db.SaveChangesAsync(ct);
        return ToDto(entity);
    }

    public async Task DeleteBudgetYearAsync(Guid id, CancellationToken ct)
    {
        var entity = await LoadBudgetYearAsync(id, ct);
        if (entity.Status != BudgetYearStatus.Planned)
            throw new AppException("Only planned budget years can be deleted.", StatusCodes.Status409Conflict);

        db.BudgetYears.Remove(entity);
        await db.SaveChangesAsync(ct);
    }

    private async Task<BudgetYear> LoadBudgetYearAsync(Guid id, CancellationToken ct) =>
        await db.BudgetYears.FirstOrDefaultAsync(b => b.Id == id, ct)
        ?? throw new AppException("Budget year not found.", StatusCodes.Status404NotFound);

    private static (string Name, DateOnly Start, DateOnly End) ValidateBudgetYear(string rawName, DateOnly? rawStart, DateOnly? rawEnd)
    {
        var name = rawName.Trim();
        if (string.IsNullOrWhiteSpace(name))
            throw new AppException("Budget year name is required.");
        if (rawStart is not { } start || rawEnd is not { } end)
            throw new AppException("Start date and end date are required.");
        if (end <= start)
            throw new AppException("End date must be after start date.");
        return (name, start, end);
    }

    private async Task EnsureNoOverlapAsync(Guid? excludeId, DateOnly start, DateOnly end, CancellationToken ct)
    {
        var overlapping = await db.BudgetYears.AsNoTracking()
            .Where(b => b.Id != excludeId && start <= b.EndDate && end >= b.StartDate)
            .Select(b => b.Name)
            .FirstOrDefaultAsync(ct);
        if (overlapping is not null)
            throw new AppException($"Dates overlap with “{overlapping}”.", StatusCodes.Status409Conflict);
    }

    private static BudgetYearDto ToDto(BudgetYear b) =>
        new(b.Id, b.Name, b.StartDate, b.EndDate, b.Status, b.RowVersion);

    public Task<PagedResult<AuditLogDto>> ListAuditAsync(AuditQuery q, CancellationToken ct)
    {
        var query = db.AuditLogs.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(q.EntityType)) query = query.Where(a => a.EntityType == q.EntityType);
        if (!string.IsNullOrWhiteSpace(q.Search))
        {
            var s = q.Search.Trim();
            query = query.Where(a => a.EntityId.Contains(s) || (a.ActorName != null && a.ActorName.Contains(s)));
        }
        if (q.From is { } from) query = query.Where(a => a.CreatedAt >= from);
        if (q.To is { } to) query = query.Where(a => a.CreatedAt < to);

        return query.OrderByDescending(a => a.Id)
            .Select(a => new AuditLogDto(a.Id, a.CreatedAt, a.ActorName, a.Action, a.EntityType, a.EntityId, a.Changes, a.IpAddress))
            .ToPagedResultAsync(q, ct);
    }

    // Read from the model so new record types show up in the filter by themselves.
    public IReadOnlyList<string> ListAuditEntityTypes() =>
        db.Model.GetEntityTypes().Select(t => t.ClrType)
            .Where(AppDbContext.IsAudited)
            .Select(t => t.Name).Distinct().Order(StringComparer.Ordinal).ToArray();

    private async Task<Tenant> LoadTenantAsync(CancellationToken ct) =>
        await db.Tenants.FirstOrDefaultAsync(t => t.Id == me.TenantId, ct)
        ?? throw new AppException("Organization not found.", StatusCodes.Status404NotFound);
}
