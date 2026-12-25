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
        var saved = await db.SmsTemplates.AsNoTracking().ToDictionaryAsync(t => t.Key, ct);
        var templates = SmsCatalog.Events.Select(e => saved.TryGetValue(e.Key, out var t)
                ? ToDto(e, t.Body, t.IsActive, true, t.RowVersion)
                : ToDto(e, e.DefaultBody, true, false, null))
            .ToList();
        return new SmsOverviewDto(gateway.Name, gateway.IsLive, await SenderIdAsync(ct), SmsCatalog.SampleValues, templates);
    }

    public async Task<SmsTemplateDto> SaveTemplateAsync(string key, SmsTemplateRequest r, CancellationToken ct)
    {
        var evt = SmsCatalog.Find(key) ?? throw new AppException("Unknown SMS template.", StatusCodes.Status404NotFound);
        var body = CheckBody(r.Body);

        var template = await db.SmsTemplates.FirstOrDefaultAsync(t => t.Key == key, ct);
        if (template is null)
        {
            template = new SmsTemplate { Key = key, Body = body, IsActive = r.IsActive };
            db.SmsTemplates.Add(template);
        }
        else
        {
            if (r.RowVersion is null) throw new AppException("RowVersion is required.");
            db.ExpectVersion(template, r.RowVersion);
            template.Body = body;
            template.IsActive = r.IsActive;
        }
        await db.SaveChangesAsync(ct);
        return ToDto(evt, template.Body, template.IsActive, true, template.RowVersion);
    }

    // Sends the (unsaved) text right away with sample values, so admins can check wording and the gateway.
    public async Task<SmsTestResultDto> SendTestAsync(string key, SmsTestRequest r, CancellationToken ct)
    {
        var evt = SmsCatalog.Find(key) ?? throw new AppException("Unknown SMS template.", StatusCodes.Status404NotFound);
        var phone = SmsCatalog.ToInternational(r.PhoneNumber)
            ?? throw new AppException("Enter an Ethiopian mobile number, e.g. 0911000000.");
        var body = SmsCatalog.Render(CheckBody(r.Body), SmsCatalog.SampleValues);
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
            Items = page.Items.Select(i => i with { EventName = SmsCatalog.Find(i.EventKey)?.Description }).ToList(),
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
            message.Id, message.EventKey, SmsCatalog.Find(message.EventKey)?.Description, message.CaseRecordId,
            message.CaseRecord?.CaseNumber, message.PhoneNumber, message.Body, message.Status, message.Attempts,
            message.Provider, message.LastError, message.IsTest, message.CreatedAt, message.SentAt, message.NextAttemptAt);
    }

    private static string CheckBody(string raw)
    {
        var body = raw.Trim();
        if (body.Length == 0) throw new AppException("Enter the message text.");
        var unknown = SmsCatalog.PlaceholderRegex().Matches(body).Select(m => m.Value)
            .FirstOrDefault(p => !SmsCatalog.Placeholders.Contains(p));
        if (unknown is not null)
            throw new AppException($"{unknown} isn't a known placeholder. Use {string.Join(", ", SmsCatalog.Placeholders)}.");
        return body;
    }

    private Task<string?> SenderIdAsync(CancellationToken ct) =>
        db.Tenants.AsNoTracking().Where(t => t.Id == me.TenantId).Select(t => t.SmsSenderId).FirstOrDefaultAsync(ct);

    private static SmsTemplateDto ToDto(SmsCatalog.SmsEvent e, string body, bool active, bool customized, byte[]? version) =>
        new(e.Key, e.Description, e.Trigger, body, e.DefaultBody, active, customized, SmsCatalog.Placeholders, version);
}
