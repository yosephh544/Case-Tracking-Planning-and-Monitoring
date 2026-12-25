using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Sms;

// Delivers queued SMS in the background, retrying failures with growing delays until MaxAttempts.
// Runs outside any request, so the tenant filter is off and it sees every organization's outbox.
public sealed class SmsDispatcher(IServiceScopeFactory scopes, IOptions<SmsOptions> options, ILogger<SmsDispatcher> logger)
    : BackgroundService
{
    private static readonly TimeSpan[] Backoff =
        [TimeSpan.FromMinutes(1), TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(15), TimeSpan.FromHours(1)];

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var delay = TimeSpan.FromSeconds(options.Value.PollSeconds);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await DeliverBatchAsync(stoppingToken);
            }
            catch (Exception e) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(e, "SMS dispatch failed");
            }
            try { await Task.Delay(delay, stoppingToken); }
            catch (TaskCanceledException) { break; }
        }
    }

    private async Task DeliverBatchAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var gateway = scope.ServiceProvider.GetRequiredService<ISmsGateway>();
        var now = DateTime.UtcNow;

        var due = await db.SmsMessages
            .Where(m => m.Status == SmsStatus.Pending && (m.NextAttemptAt == null || m.NextAttemptAt <= now))
            .OrderBy(m => m.CreatedAt)
            .Take(options.Value.BatchSize)
            .ToListAsync(ct);
        if (due.Count == 0) return;

        var tenantIds = due.Select(m => m.TenantId).Distinct().ToList();
        var senders = await db.Tenants.IgnoreQueryFilters().Where(t => tenantIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.SmsSenderId, ct);

        foreach (var message in due)
        {
            var result = await gateway.SendAsync(message.PhoneNumber, message.Body, senders.GetValueOrDefault(message.TenantId), ct);
            Apply(message, result, gateway.Name, options.Value.MaxAttempts);
            // Saved one at a time so a crash mid-batch never re-sends what already went out.
            await db.SaveChangesAsync(ct);
        }
    }

    public static void Apply(SmsMessage message, SmsSendResult result, string provider, int maxAttempts)
    {
        var now = DateTime.UtcNow;
        message.Attempts++;
        message.Provider = provider;
        if (result.Success)
        {
            message.Status = SmsStatus.Sent;
            message.SentAt = now;
            message.ProviderMessageId = result.ProviderMessageId;
            message.LastError = null;
            message.NextAttemptAt = null;
            return;
        }

        message.LastError = result.Error is { Length: > 500 } e ? e[..500] : result.Error;
        if (!result.Retryable || message.Attempts >= maxAttempts)
        {
            message.Status = SmsStatus.Failed;
            message.NextAttemptAt = null;
        }
        else
        {
            message.NextAttemptAt = now + Backoff[Math.Min(message.Attempts - 1, Backoff.Length - 1)];
        }
    }
}
