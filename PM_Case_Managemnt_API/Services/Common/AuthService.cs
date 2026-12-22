using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed record AuthResult(LoginResponse Response, string RefreshToken, DateTime RefreshExpiresAt);

// Office (employee) portal sign-in: JWT access token + rotating refresh token.
public sealed class AuthService(
    AppDbContext db,
    TokenService tokens,
    IPasswordHasher<User> hasher,
    IOptions<SecurityOptions> security,
    ILogger<AuthService> logger)
{
    private const string InvalidCredentials = "Invalid username or password.";

    // Verified against when the user doesn't exist, so a missing user takes as long as a wrong password.
    // Made with the configured hasher so both cost the same.
    private static string? _dummyHash;

    public async Task<AuthResult> LoginAsync(LoginRequest request, string? ip, CancellationToken ct)
    {
        var user = await db.Users.Include(u => u.OrgUnit)
            .FirstOrDefaultAsync(u => u.Username == request.Username.Trim(), ct);

        if (user is null)
        {
            hasher.VerifyHashedPassword(null!, _dummyHash ??= hasher.HashPassword(null!, new string('0', 64)), request.PasswordHash);
            logger.LogWarning("Login failed: unknown user from {Ip}", ip);
            throw new AppException(InvalidCredentials, StatusCodes.Status401Unauthorized);
        }

        // Checked before the status so a locked or inactive account takes as long as a wrong password.
        var result = hasher.VerifyHashedPassword(user, user.PasswordHash, request.PasswordHash);

        // One generic message for every failure so the response never confirms an account exists.
        if (user.Status != UserStatus.Active || user.LockoutEndUtc > DateTime.UtcNow)
        {
            logger.LogWarning("Login refused for user {UserId}: {Status}, locked until {Lockout}", user.Id, user.Status, user.LockoutEndUtc);
            throw new AppException(InvalidCredentials, StatusCodes.Status401Unauthorized);
        }

        if (result == PasswordVerificationResult.Failed)
        {
            user.FailedLoginCount++;
            if (user.FailedLoginCount >= security.Value.MaxFailedLogins)
            {
                user.LockoutEndUtc = DateTime.UtcNow.AddMinutes(security.Value.LockoutMinutes);
                user.FailedLoginCount = 0;
                logger.LogWarning("User {UserId} locked out after {Count} failed logins", user.Id, security.Value.MaxFailedLogins);
            }
            await db.SaveChangesAsync(ct);
            throw new AppException(InvalidCredentials, StatusCodes.Status401Unauthorized);
        }

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
            user.PasswordHash = hasher.HashPassword(user, request.PasswordHash);

        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        user.LastLoginAt = DateTime.UtcNow;

        var (refresh, refreshExpires) = AddRefreshToken(user.Id, Guid.CreateVersion7(), DateTime.UtcNow, ip);
        await db.SaveChangesAsync(ct);
        logger.LogInformation("User {UserId} signed in", user.Id);
        return new AuthResult(await IssueAccessAsync(user, ct), refresh, refreshExpires);
    }

    public async Task<AuthResult> RefreshAsync(string? refreshToken, string? ip, CancellationToken ct)
    {
        try
        {
            return await RotateAsync(refreshToken, ip, ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Another tab rotated this token between our read and save; look again and use the grace window.
            db.ChangeTracker.Clear();
            return await RotateAsync(refreshToken, ip, ct);
        }
    }

    private async Task<AuthResult> RotateAsync(string? refreshToken, string? ip, CancellationToken ct)
    {
        var unauthorized = new AppException("Your session has expired. Please sign in again.", StatusCodes.Status401Unauthorized);
        if (string.IsNullOrEmpty(refreshToken)) throw unauthorized;

        var stored = await db.RefreshTokens.Include(t => t.User).ThenInclude(u => u.OrgUnit)
            .FirstOrDefaultAsync(t => t.TokenHash == Hashing.Sha256Hex(refreshToken), ct);
        if (stored is null) throw unauthorized;

        var now = DateTime.UtcNow;
        if (stored.SessionStartedAt.AddHours(security.Value.SessionMaxHours) <= now) throw unauthorized;

        var rotatedJustNow = stored.ReplacedByHash is not null
            && stored.RevokedAt?.AddSeconds(security.Value.RefreshReuseGraceSeconds) > now;
        if (rotatedJustNow)
        {
            // Two tabs refreshed together: fine while the session is still open, but never revive an ended one.
            if (!await db.RefreshTokens.AnyAsync(t => t.SessionId == stored.SessionId && t.RevokedAt == null && t.ExpiresAt > now, ct))
                throw unauthorized;
        }
        else if (!stored.IsActive)
        {
            // A rotated token replayed later means it was stolen: end every session of this user.
            if (stored.ReplacedByHash is not null)
            {
                await RevokeAsync(db.RefreshTokens.Where(t => t.UserId == stored.UserId), ct);
                stored.User.AuthVersion++; // access tokens already issued stop working too
                await db.SaveChangesAsync(ct);
                logger.LogWarning("Refresh token reuse detected for user {UserId}; all sessions revoked", stored.UserId);
            }
            throw unauthorized;
        }

        if (stored.User.Status != UserStatus.Active || stored.User.LockoutEndUtc > DateTime.UtcNow) throw unauthorized;

        var (next, nextExpires) = AddRefreshToken(stored.UserId, stored.SessionId, stored.SessionStartedAt, ip);
        if (!rotatedJustNow)
        {
            stored.RevokedAt = now;
            stored.ReplacedByHash = Hashing.Sha256Hex(next);
        }
        await db.SaveChangesAsync(ct);
        return new AuthResult(await IssueAccessAsync(stored.User, ct), next, nextExpires);
    }

    public async Task LogoutAsync(string? refreshToken, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(refreshToken)) return;
        var stored = await db.RefreshTokens.Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == Hashing.Sha256Hex(refreshToken), ct);
        if (stored is { RevokedAt: null })
        {
            await RevokeAsync(db.RefreshTokens.Where(t => t.SessionId == stored.SessionId), ct);
            // Access tokens already issued stop working at once; the user's other devices just refresh.
            stored.User.AuthVersion++;
            await db.SaveChangesAsync(ct);
        }
    }

    public async Task<AuthUserDto> GetUserAsync(Guid userId, CancellationToken ct)
    {
        var user = await db.Users.Include(u => u.OrgUnit).FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new AppException("User not found.", StatusCodes.Status404NotFound);
        var (roles, perms) = await GetRolesAndPermissionsAsync(user, ct);
        return ToDto(user, roles, perms);
    }

    public async Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new AppException("User not found.", StatusCodes.Status404NotFound);

        if (hasher.VerifyHashedPassword(user, user.PasswordHash, request.CurrentPasswordHash) == PasswordVerificationResult.Failed)
            throw new AppException("Your current password is incorrect.");
        if (request.NewPasswordHash == request.CurrentPasswordHash)
            throw new AppException("Choose a new password that is different from the current one.");

        user.PasswordHash = hasher.HashPassword(user, request.NewPasswordHash);
        user.MustChangePassword = false;
        user.AuthVersion++; // older access tokens (and the must-change flag in them) stop working at once
        await db.SaveChangesAsync(ct);
        logger.LogInformation("User {UserId} changed their password", user.Id);
    }

    // Signs out every other session after a password change; keepToken is the caller's new refresh token.
    public Task RevokeOtherSessionsAsync(Guid userId, string keepToken, CancellationToken ct)
    {
        var keep = Hashing.Sha256Hex(keepToken);
        return db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null && t.TokenHash != keep)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, DateTime.UtcNow), ct);
    }

    public static string HashForStorage(IPasswordHasher<User> hasher, User user, string plainPassword) =>
        hasher.HashPassword(user, Hashing.Sha256Hex(PasswordDigestPrefix + plainPassword));

    // Must match the prefix the Angular client hashes with (core/security/hash.ts).
    public const string PasswordDigestPrefix = "case-tracking|";

    private async Task<LoginResponse> IssueAccessAsync(User user, CancellationToken ct)
    {
        var (roles, perms) = await GetRolesAndPermissionsAsync(user, ct);
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(AppClaims.UserId, user.Id.ToString()),
            new(ClaimTypes.Name, user.Username),
            new(AppClaims.TenantId, user.TenantId.ToString()),
            new(AppClaims.OrgUnitId, user.OrgUnitId.ToString()),
            new(AppClaims.AuthVersion, user.AuthVersion.ToString(CultureInfo.InvariantCulture)),
            // shortcut: scope is the user's home unit subtree; switch to per-role unit scope when roles are granted in other units.
            new(AppClaims.OrgPath, user.OrgUnit.Path),
            new(AppClaims.Scope, user.OrgUnit.Path),
        };
        if (user.MustChangePassword) claims.Add(new Claim(AppClaims.MustChangePassword, "true"));
        claims.AddRange(roles.Select(r => new Claim(ClaimTypes.Role, r)));
        claims.AddRange(perms.Select(p => new Claim(AppClaims.Permission, p)));

        var (token, expires) = tokens.CreateOfficeToken(claims);
        return new LoginResponse(token, expires, ToDto(user, roles, perms));
    }

    private async Task<(List<string> Roles, List<string> Permissions)> GetRolesAndPermissionsAsync(User user, CancellationToken ct)
    {
        var userId = user.Id;
        var roles = await db.UserRoles.Where(ur => ur.UserId == userId).Select(ur => ur.Role.Name).Distinct().ToListAsync(ct);
        var perms = await db.UserRoles.Where(ur => ur.UserId == userId)
            .SelectMany(ur => ur.Role.RolePermissions.Select(rp => rp.Permission.Key))
            .Distinct().ToListAsync(ct);
        // The super admin gets every catalogue permission, so new modules need no role or seed changes.
        if (user.IsSuperAdmin) perms = Permissions.All.Union(perms, StringComparer.Ordinal).ToList();
        return (roles, perms);
    }

    private (string Token, DateTime ExpiresAt) AddRefreshToken(Guid userId, Guid sessionId, DateTime sessionStartedAt, string? ip)
    {
        var token = Hashing.NewToken();
        var idleEnd = DateTime.UtcNow.AddMinutes(security.Value.SessionIdleMinutes);
        var sessionEnd = sessionStartedAt.AddHours(security.Value.SessionMaxHours);
        var expires = idleEnd < sessionEnd ? idleEnd : sessionEnd;
        db.RefreshTokens.Add(new RefreshToken { UserId = userId, TokenHash = Hashing.Sha256Hex(token), ExpiresAt = expires, SessionId = sessionId, SessionStartedAt = sessionStartedAt, CreatedByIp = ip });
        return (token, expires);
    }

    // Marks the tokens revoked; the caller saves.
    private static async Task RevokeAsync(IQueryable<RefreshToken> tokens, CancellationToken ct)
    {
        foreach (var token in await tokens.Where(t => t.RevokedAt == null).ToListAsync(ct)) token.RevokedAt = DateTime.UtcNow;
    }

    private static AuthUserDto ToDto(User u, List<string> roles, List<string> perms) =>
        new(u.Id, u.Username, u.FullName, u.TenantId, u.OrgUnitId, u.OrgUnit.Name, roles, perms, u.MustChangePassword);
}
