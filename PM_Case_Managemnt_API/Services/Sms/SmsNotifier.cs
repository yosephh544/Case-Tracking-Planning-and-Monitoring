using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Sms;

// Queues the applicant SMS for a case event. It only adds the outbox row: the caller's SaveChanges commits it
// together with the case change, so a rolled-back change never sends a message.
public sealed class SmsNotifier(AppDbContext db)
{
    public async Task QueueAsync(CaseRecord record, string eventKey, string? reason, CancellationToken ct)
    {
        var evt = SmsCatalog.Find(eventKey);
        if (evt is null || record.Source != CaseSource.External) return;

        var client = record.Client
            ?? (record.ClientId is { } clientId ? await db.Clients.FirstOrDefaultAsync(c => c.Id == clientId, ct) : null);
        var phone = SmsCatalog.ToInternational(client?.PhoneNumber);
        if (client is null || phone is null) return;

        // The applicant's language comes first, then a template for this case type over the general one.
        // A template in the other language is used only when none exists in theirs; none at all means no SMS.
        var language = client.Language;
        var template = await db.SmsTemplates.AsNoTracking()
            .Where(t => t.IsActive && t.EventKey == eventKey && (t.CaseTypeId == null || t.CaseTypeId == record.CaseTypeId))
            .OrderBy(t => t.Language != language)
            .ThenBy(t => t.CaseTypeId == null)
            .ThenBy(t => t.CreatedAt)
            .FirstOrDefaultAsync(ct);
        if (template is null) return;

        var serviceName = record.CaseType?.Name
            ?? (record.CaseTypeId is { } typeId
                ? await db.CaseTypes.Where(t => t.Id == typeId).Select(t => t.Name).FirstOrDefaultAsync(ct)
                : null)
            ?? record.Title;
        var tenantId = record.TenantId != Guid.Empty ? record.TenantId : client.TenantId;
        var organization = await db.Tenants.IgnoreQueryFilters().Where(t => t.Id == tenantId)
            .Select(t => t.Name).FirstOrDefaultAsync(ct) ?? "";

        var values = new Dictionary<string, string>
        {
            ["{case_number}"] = record.CaseNumber,
            ["{service_name}"] = serviceName,
            ["{customer_name}"] = client.FullName,
            ["{status}"] = SmsCatalog.StatusText(record.Status, template.Language),
            ["{reason}"] = reason ?? "",
            ["{organization}"] = organization,
        };
        var body = SmsCatalog.Render(template.Body, values);
        if (body.Length == 0) return;

        db.SmsMessages.Add(new SmsMessage
        {
            TenantId = tenantId,
            EventKey = eventKey,
            CaseRecord = record,
            PhoneNumber = phone,
            Body = body.Length <= 1000 ? body : body[..1000],
            NextAttemptAt = DateTime.UtcNow,
        });
    }
}
