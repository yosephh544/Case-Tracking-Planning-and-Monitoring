using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/public/cases")]
public sealed class PublicCasesController(PublicCaseService cases) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost]
    public async Task<ActionResult<ApiResponse<PublicCaseCreatedDto>>> Create(PublicCaseCreateRequest request, CancellationToken ct)
    {
        var result = await cases.CreateCaseAsync(request, Request.Headers["Idempotency-Key"].FirstOrDefault(), null, ct);
        return ApiResponse<PublicCaseCreatedDto>.Ok(result, "Application received.");
    }

    [Authorize(AuthenticationSchemes = AuthSchemes.Public)]
    [HttpGet("track")]
    public async Task<ActionResult<ApiResponse<PublicCaseTrackDto>>> Track([FromQuery] string caseNumber, CancellationToken ct)
    {
        var token = GetPublicTokenContext();
        return ApiResponse<PublicCaseTrackDto>.Ok(await cases.GetTrackAsync(
            token.CaseId, token.TenantId, token.CaseNumber, caseNumber, ct));
    }

    [Authorize(AuthenticationSchemes = AuthSchemes.Public)]
    [HttpPost("{caseNo}/respond")]
    public async Task<ActionResult<ApiResponse<PublicCaseResponseDto>>> Respond(
        string caseNo,
        PublicCaseResponseRequest request,
        CancellationToken ct)
    {
        var token = GetPublicTokenContext();
        return ApiResponse<PublicCaseResponseDto>.Ok(await cases.RespondAsync(
            token.CaseId, token.TenantId, token.CaseNumber, caseNo, request,
            Request.Headers["Idempotency-Key"].FirstOrDefault(), ct), "Information submitted.");
    }

    private PublicTokenContext GetPublicTokenContext()
    {
        var caseIdValue = User.FindFirstValue(AppClaims.CaseId);
        var tenantIdValue = User.FindFirstValue(AppClaims.TenantId);
        var caseNumber = User.FindFirstValue(AppClaims.CaseNumber);
        if (!Guid.TryParse(caseIdValue, out var caseId) ||
            !Guid.TryParse(tenantIdValue, out var tenantId) ||
            string.IsNullOrWhiteSpace(caseNumber))
            throw new AppException("The public access token is invalid.", StatusCodes.Status401Unauthorized);

        return new PublicTokenContext(caseId, tenantId, caseNumber);
    }

    private sealed record PublicTokenContext(Guid CaseId, Guid TenantId, string CaseNumber);
}
