using System.Globalization;
using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed class OfficeTokenValidator(AppDbContext db)
{
    public Task<bool> IsValidAsync(ClaimsPrincipal? principal, CancellationToken ct)
    {
        var id = principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        var version = principal?.FindFirst(AppClaims.AuthVersion)?.Value;
        var authVersion = 0;
        if (!Guid.TryParse(id, out var userId)
            || (version is not null && !int.TryParse(version, NumberStyles.None, CultureInfo.InvariantCulture, out authVersion)))
            return Task.FromResult(false);

        var now = DateTime.UtcNow;
        return db.Users.AsNoTracking().AnyAsync(user =>
            user.Id == userId
            && user.Status == UserStatus.Active
            && user.AuthVersion == authVersion
            && (user.LockoutEndUtc == null || user.LockoutEndUtc <= now), ct);
    }
}
