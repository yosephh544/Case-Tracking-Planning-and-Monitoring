using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Sms;

// FR-07 configuration screen: template text per event, a test send, and the delivery log.
public sealed class SmsAdministrationService(
    AppDbContext db, ICurrentUser me, ISmsGateway gateway, IOptions<SmsOptions> options)
{
    public async Task<SmsOverviewDto> GetOverviewAsync(CancellationToken ct)
    {
        var caseTypes = await db.CaseTypes.AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.Name)
            .Select(t => new SmsOptionDto(t.Id, t.Name))
            .ToListAsync(ct);
        var languages = Enum.GetValues<Language>();
        var events = SmsCatalog.Events
            .Select(e => new SmsEventDto(e.Key, e.Name, e.Trigger, languages.ToDictionary(l => l, e.DefaultFor), e.Placeholders))
            .ToList();
        var samples = languages.ToDictionary(l => l, SmsCatalog.SampleValues);
        return new SmsOverviewDto(
            gateway.Name, gateway.IsLive, await SenderIdAsync(ct), samples, events, caseTypes,
            await ListTemplatesAsync(ct));
    }

    public async Task<List<SmsTemplateDto>> ListTemplatesAsync(CancellationToken ct)
    {
        var rows = await db.SmsTemplates.AsNoTracking()
            .Select(t => new
            {
                t.Id, t.Name, t.EventKey, t.CaseTypeId, t.Language,
                CaseTypeName = t.CaseType != null ? t.CaseType.Name : null,
                t.Body, t.IsActive, t.CreatedAt, t.UpdatedAt, t.RowVersion,
            })
            .ToListAsync(ct);
        // Catalog order (the order a case goes through), then general before case-type-specific.
        var order = SmsCatalog.Events.Select((e, i) => (e.Key, i)).ToDictionary(x => x.Key, x => x.i);
        return rows
            .OrderBy(t => order.GetValueOrDefault(t.EventKey, int.MaxValue))
            .ThenBy(t => t.CaseTypeId != null)
            .ThenBy(t => t.Language)
            .ThenBy(t => t.Name)
            .Select(t => new SmsTemplateDto(
                t.Id, t.Name, t.EventKey, SmsCatalog.Find(t.EventKey)?.Name, t.CaseTypeId, t.CaseTypeName, t.Language,
                t.Body, t.IsActive, t.CreatedAt, t.UpdatedAt, t.RowVersion))
            .ToList();
    }

    public async Task<SmsTemplateDto> CreateTemplateAsync(SmsTemplateRequest r, CancellationToken ct)
    {
        var template = new SmsTemplate { Name = "", EventKey = "", Body = "" };
        await ApplyAsync(template, r, ct);
        db.SmsTemplates.Add(template);
        await db.SaveChangesAsync(ct);
        return await GetTemplateAsync(template.Id, ct);
    }

    public async Task<SmsTemplateDto> UpdateTemplateAsync(Guid id, SmsTemplateRequest r, CancellationToken ct)
    {
        var template = await db.SmsTemplates.FirstOrDefaultAsync(t => t.Id == id, ct)
            ?? throw new AppException("SMS template not found.", StatusCodes.Status404NotFound);
        if (r.RowVersion is null) throw new AppException("RowVersion is required.");
        db.ExpectVersion(template, r.RowVersion);
        await ApplyAsync(template, r, ct);
        await db.SaveChangesAsync(ct);
        return await GetTemplateAsync(id, ct);
    }

    // Messages already queued keep their text, so deleting a template never affects them.
    public async Task DeleteTemplateAsync(Guid id, CancellationToken ct)
    {
        var template = await db.SmsTemplates.FirstOrDefaultAsync(t => t.Id == id, ct)
            ?? throw new AppException("SMS template not found.", StatusCodes.Status404NotFound);
        db.SmsTemplates.Remove(template);
        await db.SaveChangesAsync(ct);
    }

    // Sends the (unsaved) text right away with sample values, so admins can check wording and the gateway.
    public async Task<SmsTemplateDraftDto> DraftAsync(string eventKey, Guid? caseTypeId, Language language, CancellationToken ct)
    {
        var evt = SmsCatalog.Find(eventKey) ?? throw new AppException("Unknown SMS event.", StatusCodes.Status400BadRequest);
        var name = evt.Name;
        if (caseTypeId is { } id)
        {
            var caseType = await db.CaseTypes.AsNoTracking().Where(t => t.Id == id).Select(t => t.Name).FirstOrDefaultAsync(ct)
                ?? throw new AppException("Case type not found.", StatusCodes.Status400BadRequest);
            name = $"{name} – {caseType}";
        }
        if (language == Language.Amharic) name += " (Amharic)";
        if (name.Length > FieldLimits.Name) name = name[..FieldLimits.Name];
        return new SmsTemplateDraftDto(name, evt.DefaultFor(language), evt.Placeholders);
    }

    public async Task<SmsTestResultDto> SendTestAsync(SmsTestRequest r, CancellationToken ct)
    {
        var evt = SmsCatalog.Find(r.EventKey) ?? throw new AppException("Select the event this SMS is for.");
        var phone = SmsCatalog.ToInternational(r.PhoneNumber)
            ?? throw new AppException("Enter an Ethiopian mobile number, e.g. 0911000000.");
        var body = SmsCatalog.Render(CheckBody(r.Body, evt), SmsCatalog.SampleValues(r.Language));
        var tenantId = me.TenantId ?? throw new AppException("No organization is selected.", StatusCodes.Status403Forbidden);

        var result = await gateway.SendAsync(phone, body, await SenderIdAsync(ct), ct);
        var message = new SmsMessage
        {
            TenantId = tenantId,
            EventKey = evt.Key,
            PhoneNumber = phone,
            Body = body,
            IsTest = true,
        };
        // A test is never retried: the admin sees the outcome and can send again.
        SmsDispatcher.Apply(message, result with { Retryable = false }, gateway.Name, 1);
        db.SmsMessages.Add(message);
        await db.SaveChangesAsync(ct);
        return new SmsTestResultDto(result.Success, gateway.IsLive, gateway.Name, phone, body, result.Error);
    }

    private async Task ApplyAsync(SmsTemplate template, SmsTemplateRequest r, CancellationToken ct)
    {
        var name = string.Join(' ', r.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries));
        if (name.Length == 0) throw new AppException("Enter a name.");
        var evt = SmsCatalog.Find(r.EventKey) ?? throw new AppException("Select the event this SMS is for.");
        var body = CheckBody(r.Body, evt);

        if (r.CaseTypeId is { } caseTypeId && !await db.CaseTypes.AnyAsync(t => t.Id == caseTypeId, ct))
            throw new AppException("Select a valid case type.", StatusCodes.Status404NotFound);
        if (await db.SmsTemplates.AnyAsync(t => t.Id != template.Id && t.Name == name, ct))
            throw new AppException($"An SMS template named “{name}” already exists.", StatusCodes.Status409Conflict);

        // One active message per event, case type and language, so an applicant never gets two texts for one step.
        if (r.IsActive)
        {
            var clash = await db.SmsTemplates
                .Where(t => t.Id != template.Id && t.IsActive && t.EventKey == evt.Key && t.CaseTypeId == r.CaseTypeId &&
                            t.Language == r.Language)
                .Select(t => t.Name)
                .FirstOrDefaultAsync(ct);
            if (clash is not null)
                throw new AppException(
                    $"“{clash}” is already active for this event, {(r.CaseTypeId is null ? "all case types" : "case type")} and language. Turn it off first, or save this one as inactive.",
                    StatusCodes.Status409Conflict);
        }

        template.Name = name;
        template.EventKey = evt.Key;
        template.CaseTypeId = r.CaseTypeId;
        template.Language = r.Language;
        template.Body = body;
        template.IsActive = r.IsActive;
    }

    private async Task<SmsTemplateDto> GetTemplateAsync(Guid id, CancellationToken ct) =>
        (await ListTemplatesAsync(ct)).First(t => t.Id == id);

    public async Task<PagedResult<SmsMessageDto>> ListMessagesAsync(SmsMessageQuery query, CancellationToken ct)
    {
        var messages = db.SmsMessages.AsNoTracking();
        if (query.Status is { } status)
            messages = messages.Where(m => m.Status == status);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            // Staff type 09…; stored numbers are 2519….
            var phone = SmsCatalog.ToInternational(term) ?? term;
            messages = messages.Where(m =>
                m.PhoneNumber.Contains(phone) ||
                (m.CaseRecord != null && m.CaseRecord.CaseNumber.Contains(term)) ||
                m.Body.Contains(term));
        }

        var page = await messages
            .OrderByDescending(m => m.CreatedAt)
            .Select(m => new SmsMessageDto(
                m.Id, m.EventKey, null, m.CaseRecordId, m.CaseRecord != null ? m.CaseRecord.CaseNumber : null,
                m.PhoneNumber, m.Body, m.Status, m.Attempts, m.Provider, m.LastError, m.IsTest, m.CreatedAt, m.SentAt,
                m.NextAttemptAt))
            .ToPagedResultAsync(query, ct);
        return page with
        {
            Items = page.Items.Select(i => i with { EventName = SmsCatalog.Find(i.EventKey)?.Name }).ToList(),
        };
    }

    // Puts a failed (or stuck) message back in the queue; the dispatcher picks it up on its next pass.
    public async Task<SmsMessageDto> RetryAsync(Guid id, CancellationToken ct)
    {
        var message = await db.SmsMessages.Include(m => m.CaseRecord).FirstOrDefaultAsync(m => m.Id == id, ct)
            ?? throw new AppException("Message not found.", StatusCodes.Status404NotFound);
        if (message.IsTest)
            throw new AppException("Send a new test message instead.", StatusCodes.Status409Conflict);
        if (message.Status == SmsStatus.Sent)
            throw new AppException("This message was already sent.", StatusCodes.Status409Conflict);

        message.Status = SmsStatus.Pending;
        message.NextAttemptAt = DateTime.UtcNow;
        message.LastError = null;
        // A manual retry gets the full set of attempts again.
        message.Attempts = 0;
        await db.SaveChangesAsync(ct);
        return new SmsMessageDto(
            message.Id, message.EventKey, SmsCatalog.Find(message.EventKey)?.Name, message.CaseRecordId,
            message.CaseRecord?.CaseNumber, message.PhoneNumber, message.Body, message.Status, message.Attempts,
            message.Provider, message.LastError, message.IsTest, message.CreatedAt, message.SentAt, message.NextAttemptAt);
    }

    private static string CheckBody(string raw, SmsCatalog.SmsEvent evt)
    {
        var body = raw.Trim();
        if (body.Length == 0) throw new AppException("Enter the message text.");
        var unknown = SmsCatalog.PlaceholderRegex().Matches(body).Select(m => m.Value)
            .FirstOrDefault(p => !evt.Placeholders.Contains(p));
        if (unknown is not null)
            throw new AppException($"{unknown} can't be used for “{evt.Name}”. Use {string.Join(", ", evt.Placeholders)}.");
        return body;
    }

    private Task<string?> SenderIdAsync(CancellationToken ct) =>
        db.Tenants.AsNoTracking().Where(t => t.Id == me.TenantId).Select(t => t.SmsSenderId).FirstOrDefaultAsync(ct);

}
