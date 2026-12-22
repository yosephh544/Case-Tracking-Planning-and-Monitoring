using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Controllers.Common;

[ApiController]
[Route("api/v1/auth")]
public sealed class AuthController(AuthService auth, IOptions<SecurityOptions> security) : ControllerBase
{
    private const string RefreshCookie = "cts_refresh";

    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicies.StaffSignIn)]
    [HttpPost("login")]
    public async Task<ActionResult<ApiResponse<LoginResponse>>> Login(LoginRequest request, CancellationToken ct)
    {
        var result = await auth.LoginAsync(request, ClientIp, ct);
        SetRefreshCookie(result.RefreshToken, result.RefreshExpiresAt);
        return ApiResponse<LoginResponse>.Ok(result.Response, "Signed in.");
    }

    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicies.StaffSignIn)]
    [HttpPost("refresh")]
    public async Task<ActionResult<ApiResponse<LoginResponse>>> Refresh(CancellationToken ct)
    {
        var result = await auth.RefreshAsync(Request.Cookies[RefreshCookie], ClientIp, ct);
        SetRefreshCookie(result.RefreshToken, result.RefreshExpiresAt);
        return ApiResponse<LoginResponse>.Ok(result.Response);
    }

    [AllowAnonymous]
    [HttpPost("logout")]
    public async Task<ActionResult<ApiResponse<object>>> Logout(CancellationToken ct)
    {
        await auth.LogoutAsync(Request.Cookies[RefreshCookie], ct);
        Response.Cookies.Delete(RefreshCookie, CookieOptions(DateTime.UnixEpoch));
        return ApiResponse<object>.Ok(new { }, "Signed out.");
    }

    [Authorize(Policy = AuthPolicies.SignedIn)]
    [EnableRateLimiting(RateLimitPolicies.StaffSignIn)]
    [HttpPost("change-password")]
    public async Task<ActionResult<ApiResponse<LoginResponse>>> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        var userId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        await auth.ChangePasswordAsync(userId, request, ct);
        // Fresh session without the must-change flag; every other session is signed out.
        var result = await auth.RefreshAsync(Request.Cookies[RefreshCookie], ClientIp, ct);
        await auth.RevokeOtherSessionsAsync(userId, result.RefreshToken, ct);
        SetRefreshCookie(result.RefreshToken, result.RefreshExpiresAt);
        return ApiResponse<LoginResponse>.Ok(result.Response, "Password changed.");
    }

    [Authorize(Policy = AuthPolicies.SignedIn)]
    [HttpGet("me")]
    public async Task<ActionResult<ApiResponse<AuthUserDto>>> Me(CancellationToken ct) =>
        ApiResponse<AuthUserDto>.Ok(await auth.GetUserAsync(Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!), ct));

    private string? ClientIp => HttpContext.Connection.RemoteIpAddress?.ToString();

    // HttpOnly so scripts (and XSS) can't read it; scoped to the auth routes only.
    private void SetRefreshCookie(string token, DateTime expires) =>
        Response.Cookies.Append(RefreshCookie, token, CookieOptions(expires));

    private CookieOptions CookieOptions(DateTime expires) => new()
    {
        HttpOnly = true,
        Secure = security.Value.RefreshCookieRequiresHttps || Request.IsHttps,
        SameSite = SameSiteMode.Strict,
        Path = "/api/v1/auth",
        Expires = expires,
    };
}
