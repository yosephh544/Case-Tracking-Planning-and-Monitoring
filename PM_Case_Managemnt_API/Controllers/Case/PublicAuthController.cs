using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Controllers.Case;

[ApiController]
[Route("api/v1/public/auth")]
public sealed class PublicAuthController(PublicAccessService publicAccess) : ControllerBase
{
    // Later public endpoints use [Authorize(AuthenticationSchemes = AuthSchemes.Public)] and read the case_id claim.
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicies.PublicVerify)]
    [RequestSizeLimit(4 * 1024)]
    [Consumes("application/json")]
    [HttpPost("verify")]
    public async Task<ActionResult<ApiResponse<PublicAccessResponse>>> Verify(PublicAccessRequest request, CancellationToken ct) =>
        ApiResponse<PublicAccessResponse>.Ok(await publicAccess.VerifyAsync(request, ct), "Case verified.");
}
