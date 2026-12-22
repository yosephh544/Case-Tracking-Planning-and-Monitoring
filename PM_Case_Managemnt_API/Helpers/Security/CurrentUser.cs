using System.Security.Claims;

namespace PM_Case_Managemnt_API.Helpers.Security;

public interface ICurrentUser
{
    bool IsAuthenticated { get; }
    Guid? UserId { get; }
    string? UserName => null;
    string? IpAddress => null;
    Guid? TenantId { get; }
    string? OrgPath { get; }
    bool HasPermission(string permission);

    // True when the org unit path is inside the caller's subtree (ABAC scope check against IDOR).
    bool IsInScope(string orgUnitPath);
}

public sealed class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private ClaimsPrincipal? User => accessor.HttpContext?.User;

    public bool IsAuthenticated => User?.Identity?.IsAuthenticated == true;
    public Guid? UserId => GetGuid(ClaimTypes.NameIdentifier);
    public Guid? TenantId => GetGuid(AppClaims.TenantId);
    public string? OrgPath => User?.FindFirstValue(AppClaims.OrgPath);
    public string? UserName => User?.FindFirstValue(ClaimTypes.Name);
    public string? IpAddress => accessor.HttpContext?.Connection.RemoteIpAddress?.ToString();

    public bool HasPermission(string permission) => User?.HasClaim(AppClaims.Permission, permission) == true;

    public bool IsInScope(string orgUnitPath) =>
        OrgPath is { Length: > 0 } scope && orgUnitPath.StartsWith(scope, StringComparison.Ordinal);

    private Guid? GetGuid(string claim) => Guid.TryParse(User?.FindFirstValue(claim), out var id) ? id : null;
}
