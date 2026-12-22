using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Auth;

public class User : TenantEntity
{
    [MaxLength(100)] public required string Username { get; set; }
    [MaxLength(150)] public required string FullName { get; set; }
    [MaxLength(256)] public string? Email { get; set; }

    // PBKDF2 hash of the SHA-256 digest the browser sends; the plain password never reaches the server.
    [MaxLength(500)] public string PasswordHash { get; set; } = "";

    public UserStatus Status { get; set; } = UserStatus.Active;
    public int FailedLoginCount { get; set; }
    public DateTime? LockoutEndUtc { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public int AuthVersion { get; set; }

    // Set for new and reset accounts so the temporary password is replaced on first sign-in.
    public bool MustChangePassword { get; set; }

    public Guid OrgUnitId { get; set; }
    public OrgUnit OrgUnit { get; set; } = null!;

    public List<UserRole> UserRoles { get; set; } = [];
}

public class RefreshToken : BaseEntity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    // Only the SHA-256 of the token is stored, so a database leak can't be replayed.
    [MaxLength(64)] public required string TokenHash { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    [MaxLength(64)] public string? ReplacedByHash { get; set; }
    [MaxLength(64)] public string? CreatedByIp { get; set; }

    public bool IsActive => RevokedAt is null && ExpiresAt > DateTime.UtcNow;
}
