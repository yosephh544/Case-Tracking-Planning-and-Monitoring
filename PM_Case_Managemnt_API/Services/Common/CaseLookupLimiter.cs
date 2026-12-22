using System.Threading.RateLimiting;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Helpers.Security;

namespace PM_Case_Managemnt_API.Services.Common;

// Limits wrong National IDs per case number, whichever IP they come from. Unknown case numbers count
// too, so being blocked doesn't reveal that a case exists.
// shortcut: counts are in memory, so a restart clears them; use a shared store when running several servers.
public sealed class CaseLookupLimiter(IOptions<SecurityOptions> security) : IDisposable
{
    private readonly PartitionedRateLimiter<string> _failures = PartitionedRateLimiter.Create<string, string>(caseNumber =>
        RateLimitPartition.GetFixedWindowLimiter(caseNumber, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = security.Value.PublicLookupFailuresPerCase,
            Window = TimeSpan.FromMinutes(security.Value.PublicLookupWindowMinutes),
        }));

    public bool IsBlocked(string caseNumber)
    {
        using var lease = _failures.AttemptAcquire(caseNumber, 0);
        return !lease.IsAcquired;
    }

    public void RecordFailure(string caseNumber) => _failures.AttemptAcquire(caseNumber).Dispose();

    public void Dispose() => _failures.Dispose();
}
