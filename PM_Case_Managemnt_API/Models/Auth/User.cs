using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Auth;

public class User : TenantEntity
{
    [MaxLength(FieldLimits.Username)] public required string Username { get; set; }
    [MaxLength(FieldLimits.Name)] public required string FullName { get; set; }
    [MaxLength(FieldLimits.Email)] public string? Email { get; set; }
    // Ethiopian mobile in local form (09XXXXXXXX / 07XXXXXXXX), for texting staff.
    [MaxLength(FieldLimits.PhoneNumber)] public string? PhoneNumber { get; set; }

    // Job title; always one of the positions for this employee's unit type.
    public Guid? PositionId { get; set; }
    public Position? Position { get; set; }

    // PBKDF2 hash of the SHA-256 digest the browser sends; the plain password never reaches the server.
    [MaxLength(500)] public string PasswordHash { get; set; } = "";

    public UserStatus Status { get; set; } = UserStatus.Active;
    public int FailedLoginCount { get; set; }
    public DateTime? LockoutEndUtc { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public int AuthVersion { get; set; }

    // Set for new and reset accounts so the temporary password is replaced on first sign-in.
    public bool MustChangePassword { get; set; }

    // Seeded system administrator: holds every catalogue permission without any role. Not settable through the API.
    public bool IsSuperAdmin { get; set; }

    public Guid OrgUnitId { get; set; }
    public OrgUnit OrgUnit { get; set; } = null!;

    // The branch/service area this employee works in. Required when the unit is branch-based,
    // so cases from other branches never reach them.
    public Guid? ServiceAreaId { get; set; }
    public ServiceArea? ServiceArea { get; set; }

    public List<UserRole> UserRoles { get; set; } = [];
}

public class RefreshToken : BaseEntity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    // Only the SHA-256 of the token is stored, so a database leak can't be replayed.
    [MaxLength(64)] public required string TokenHash { get; set; }
    public DateTime ExpiresAt { get; set; }

    // Shared by every token rotated from one sign-in, so the whole session can be ended and time-limited.
    public Guid SessionId { get; set; }
    public DateTime SessionStartedAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    [MaxLength(64)] public string? ReplacedByHash { get; set; }
    [MaxLength(64)] public string? CreatedByIp { get; set; }

    public bool IsActive => RevokedAt is null && ExpiresAt > DateTime.UtcNow;
}
