using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;

namespace PM_Case_Managemnt_API.Services.Common;

// Public (accountless) portal: Case Number + National ID gives a short-lived token for that one case.
public sealed class PublicAccessService(AppDbContext db, TokenService tokens, CaseLookupLimiter lookups, ILogger<PublicAccessService> logger)
{
    private const string NoMatch = "We couldn't find a case with that Case Number and National ID.";

    public async Task<PublicAccessResponse> VerifyAsync(PublicAccessRequest request, CancellationToken ct)
    {
        var caseNumber = request.CaseNumber.Trim().ToUpperInvariant();
        var nationalId = request.NationalId.Trim().ToUpperInvariant();

        if (lookups.IsBlocked(caseNumber))
        {
            logger.LogWarning("Public case lookups paused for case {CaseNumber}", caseNumber);
            throw new AppException("Too many failed attempts for this case. Please try again later.", StatusCodes.Status429TooManyRequests);
        }

        var found = await db.Cases.AsNoTracking()
            .Where(c => c.CaseNumber == caseNumber && c.Client != null)
            .Select(c => new { c.Id, c.TenantId, c.CaseNumber, c.Title, c.Status, c.CreatedAt, c.DueAt, c.ClientId, NationalId = c.Client!.NationalId })
            .FirstOrDefaultAsync(ct);

        // Same message whether the case is missing or the ID is wrong, so case numbers can't be enumerated.
        if (found is null || !Hashing.FixedTimeEquals(found.NationalId.ToUpperInvariant(), nationalId))
        {
            lookups.RecordFailure(caseNumber);
            logger.LogWarning("Public case verification failed for case {CaseNumber}", caseNumber);
            throw new AppException(NoMatch, StatusCodes.Status401Unauthorized);
        }

        var (token, expires) = tokens.CreatePublicToken(
        [
            new Claim(ClaimTypes.NameIdentifier, found.ClientId!.Value.ToString()),
            new Claim(AppClaims.TenantId, found.TenantId.ToString()),
            new Claim(AppClaims.CaseId, found.Id.ToString()),
            new Claim(AppClaims.CaseNumber, found.CaseNumber),
        ]);

        return new PublicAccessResponse(token, expires,
            new PublicCaseSummary(found.CaseNumber, found.Title, found.Status, found.CreatedAt, found.DueAt));
    }
}
