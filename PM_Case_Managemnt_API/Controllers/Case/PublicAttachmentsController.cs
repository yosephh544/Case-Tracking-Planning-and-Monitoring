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
public sealed class PublicAttachmentsController(PublicCaseService cases) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("/api/v1/attachments/presign")]
    public async Task<ActionResult<ApiResponse<PublicUploadPresignResult>>> PresignIntake(
        PublicUploadPresignRequest request,
        CancellationToken ct)
    {
        var result = await cases.CreateUploadPresignAsync(request, null, null, null, null, ct);
        return ApiResponse<PublicUploadPresignResult>.Ok(result, "Upload grant created.");
    }

    [Authorize(AuthenticationSchemes = AuthSchemes.Public)]
    [HttpPost("/api/v1/public/cases/{caseNo}/attachments/presign")]
    public async Task<ActionResult<ApiResponse<PublicUploadPresignResult>>> PresignResponse(
        string caseNo,
        PublicUploadPresignRequest request,
        CancellationToken ct)
    {
        var caseIdValue = User.FindFirstValue(AppClaims.CaseId);
        var tenantIdValue = User.FindFirstValue(AppClaims.TenantId);
        var tokenCaseNumber = User.FindFirstValue(AppClaims.CaseNumber);
        if (!Guid.TryParse(caseIdValue, out var caseId) ||
            !Guid.TryParse(tenantIdValue, out var tenantId) ||
            string.IsNullOrWhiteSpace(tokenCaseNumber))
            throw new AppException("The public access token is invalid.", StatusCodes.Status401Unauthorized);

        var result = await cases.CreateUploadPresignAsync(
            request, tenantId, caseId, tokenCaseNumber, caseNo, ct);
        return ApiResponse<PublicUploadPresignResult>.Ok(result, "Upload grant created.");
    }
}
