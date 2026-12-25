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

        var template = await db.SmsTemplates.AsNoTracking().FirstOrDefaultAsync(t => t.Key == eventKey, ct);
        if (template is { IsActive: false }) return;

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
            ["{status}"] = SmsCatalog.StatusText(record.Status),
            ["{reason}"] = reason ?? "",
            ["{organization}"] = organization,
        };
        var body = SmsCatalog.Render(template?.Body ?? evt.DefaultBody, values);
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
