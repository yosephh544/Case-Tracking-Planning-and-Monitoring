using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Tests;

public sealed class StaffAdministrationServiceTests
{
    [Fact]
    public async Task CreateUser_RejectsOrganizationOutsideCallerScope()
    {
        var caller = new TestCurrentUser(TenantId, $"/{Guid.NewGuid()}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        var outsideUnit = new OrgUnit
        {
            TenantId = TenantId,
            Name = "Outside",
            UnitType = OrgUnitType.Department,
            Path = $"/{Guid.NewGuid()}/",
        };
        db.OrgUnits.Add(outsideUnit);
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        var request = new CreateUserRequest
        {
            Username = "new.user",
            FullName = "New User",
            PasswordHash = new string('a', 64),
            OrgUnitId = outsideUnit.Id,
            RoleIds = [Guid.NewGuid()],
        };

        var error = await Assert.ThrowsAsync<AppException>(() => service.CreateAsync(request, default));

        Assert.Equal(404, error.StatusCode);
        Assert.Empty(await db.Users.ToListAsync());
    }

    [Fact]
    public async Task CreateUser_RejectsNullRoleIds()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        db.OrgUnits.Add(new OrgUnit
        {
            TenantId = TenantId,
            Name = "Operations",
            UnitType = OrgUnitType.Department,
            Path = $"/{rootId}/",
        });
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        var request = new CreateUserRequest
        {
            Username = "new.user",
            FullName = "New User",
            PasswordHash = new string('a', 64),
            OrgUnitId = await db.OrgUnits.Select(unit => unit.Id).SingleAsync(),
            RoleIds = null!,
        };

        var error = await Assert.ThrowsAsync<AppException>(() => service.CreateAsync(request, default));

        Assert.Equal(400, error.StatusCode);
        Assert.Empty(await db.Users.ToListAsync());
    }

    [Fact]
    public async Task CreateUser_HashesBrowserDigestAndAssignsOnlyScopedRoles()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        var unit = new OrgUnit
        {
            TenantId = TenantId,
            Name = "Operations",
            UnitType = OrgUnitType.Department,
            Path = $"/{rootId}/",
        };
        var role = new Role { TenantId = TenantId, Name = "Case Officer", OrgUnitType = OrgUnitType.Department };
        db.AddRange(unit, role);
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        var digest = new string('b', 64);
        var request = new CreateUserRequest
        {
            Username = "new.user",
            FullName = "New User",
            Email = "new.user@example.test",
            PasswordHash = digest,
            OrgUnitId = unit.Id,
            RoleIds = [role.Id],
        };

        var created = await service.CreateAsync(request, default);
        var user = await db.Users.Include(x => x.UserRoles).SingleAsync();
        var verification = new PasswordHasher<User>().VerifyHashedPassword(user, user.PasswordHash, digest);

        Assert.Equal("new.user", created.Username);
        Assert.Equal(UserStatus.Active, created.Status);
        Assert.Equal(PasswordVerificationResult.Success, verification);
        Assert.Collection(user.UserRoles, assignment => Assert.Equal(role.Id, assignment.RoleId));
        Assert.Equal(unit.Id, user.UserRoles[0].OrgUnitId);
    }

    [Fact]
    public async Task CreateRole_RejectsPermissionsCallerDoesNotHave()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.RoleManage);
        await using var db = CreateDb(caller);
        var service = new RoleAdministrationService(db, caller);
        var request = new RoleMutationRequest
        {
            Name = "Elevated",
            OrgUnitType = OrgUnitType.Department,
            PermissionKeys = [Permissions.RoleManage, Permissions.CaseDecide],
        };

        var error = await Assert.ThrowsAsync<AppException>(() => service.CreateAsync(request, default));

        Assert.Equal(403, error.StatusCode);
        Assert.Empty(await db.Roles.ToListAsync());
    }

    [Fact]
    public async Task CreateRole_RejectsNullPermissionKeys()
    {
        var caller = new TestCurrentUser(TenantId, $"/{Guid.NewGuid()}/", Permissions.RoleManage);
        await using var db = CreateDb(caller);
        var service = new RoleAdministrationService(db, caller);
        var request = new RoleMutationRequest { Name = "Reviewers", OrgUnitType = OrgUnitType.Department, PermissionKeys = null! };

        var error = await Assert.ThrowsAsync<AppException>(() => service.CreateAsync(request, default));

        Assert.Equal(400, error.StatusCode);
        Assert.Empty(await db.Roles.ToListAsync());
    }

    [Fact]
    public async Task UpdateUser_LeavesUnchangedRoleAssignmentsInPlace()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        var unit = new OrgUnit
        {
            TenantId = TenantId,
            Name = "Operations",
            UnitType = OrgUnitType.Department,
            Path = $"/{rootId}/",
        };
        var role = new Role { TenantId = TenantId, Name = "Case Officer", OrgUnitType = OrgUnitType.Department };
        var user = new User
        {
            TenantId = TenantId,
            Username = "case.officer",
            FullName = "Case Officer",
            PasswordHash = "stored",
            OrgUnit = unit,
            OrgUnitId = unit.Id,
        };
        user.UserRoles.Add(new UserRole { User = user, Role = role, OrgUnitId = unit.Id });
        db.AddRange(unit, role, user);
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        await service.UpdateAsync(user.Id, new UpdateUserRequest
        {
            FullName = "Updated Name",
            OrgUnitId = unit.Id,
            RoleIds = [role.Id],
        }, default);

        Assert.Equal("Updated Name", user.FullName);
        Assert.Single(await db.UserRoles.ToListAsync());
    }

    [Fact]
    public async Task UpdateUser_ChangesAuthVersionAndRevokesRefreshTokensWhenAssignmentsChange()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        var unit = new OrgUnit
        {
            TenantId = TenantId,
            Name = "Operations",
            UnitType = OrgUnitType.Department,
            Path = $"/{rootId}/",
        };
        var oldRole = new Role { TenantId = TenantId, Name = "Old role", OrgUnitType = OrgUnitType.Department };
        var newRole = new Role { TenantId = TenantId, Name = "New role", OrgUnitType = OrgUnitType.Department };
        var user = new User
        {
            TenantId = TenantId,
            Username = "case.officer",
            FullName = "Case Officer",
            PasswordHash = "stored",
            OrgUnit = unit,
            OrgUnitId = unit.Id,
        };
        user.UserRoles.Add(new UserRole { User = user, Role = oldRole, OrgUnit = unit, OrgUnitId = unit.Id });
        var refresh = new RefreshToken
        {
            User = user,
            TokenHash = new string('d', 64),
            ExpiresAt = DateTime.UtcNow.AddDays(1),
        };
        db.AddRange(unit, oldRole, newRole, user, refresh);
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        await service.UpdateAsync(user.Id, new UpdateUserRequest
        {
            FullName = user.FullName,
            OrgUnitId = unit.Id,
            RoleIds = [newRole.Id],
        }, default);

        Assert.Equal(1, user.AuthVersion);
        Assert.NotNull(refresh.RevokedAt);
    }

    [Fact]
    public async Task SetStatus_RevokesRefreshTokens()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        var unit = new OrgUnit
        {
            TenantId = TenantId,
            Name = "Operations",
            UnitType = OrgUnitType.Department,
            Path = $"/{rootId}/",
        };
        var user = new User
        {
            TenantId = TenantId,
            Username = "case.officer",
            FullName = "Case Officer",
            PasswordHash = "stored",
            OrgUnit = unit,
            OrgUnitId = unit.Id,
        };
        var refresh = new RefreshToken
        {
            User = user,
            TokenHash = new string('c', 64),
            ExpiresAt = DateTime.UtcNow.AddDays(1),
        };
        db.AddRange(unit, user, refresh);
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        await service.SetStatusAsync(user.Id, UserStatus.Inactive, default);

        Assert.NotNull(refresh.RevokedAt);
        Assert.Equal(1, user.AuthVersion);
    }

    [Fact]
    public async Task Refresh_RejectsActiveAccountLockout()
    {
        var caller = new TestCurrentUser(TenantId, $"/{Guid.NewGuid()}/");
        await using var db = CreateDb(caller);
        var unit = new OrgUnit
        {
            TenantId = TenantId,
            Name = "Operations",
            UnitType = OrgUnitType.Department,
            Path = caller.OrgPath!,
        };
        var user = new User
        {
            TenantId = TenantId,
            Username = "case.officer",
            FullName = "Case Officer",
            PasswordHash = "stored",
            OrgUnit = unit,
            OrgUnitId = unit.Id,
            LockoutEndUtc = DateTime.UtcNow.AddMinutes(5),
        };
        var token = "existing-refresh-token";
        var refresh = new RefreshToken
        {
            User = user,
            TokenHash = Hashing.Sha256Hex(token),
            ExpiresAt = DateTime.UtcNow.AddDays(1),
            SessionStartedAt = DateTime.UtcNow,
        };
        db.AddRange(unit, user, refresh);
        await db.SaveChangesAsync();

        var jwt = Options.Create(TestJwt);
        var service = new AuthService(db, new TokenService(jwt), new PasswordHasher<User>(), Options.Create(TestSecurity), NullLogger<AuthService>.Instance);

        var error = await Assert.ThrowsAsync<AppException>(() => service.RefreshAsync(token, null, default));

        Assert.Equal(401, error.StatusCode);
        Assert.Null(refresh.RevokedAt);
        Assert.Single(await db.RefreshTokens.ToListAsync());
    }

    [Fact]
    public async Task Login_LocksAccountAfterConfiguredFailures()
    {
        var caller = new TestCurrentUser(TenantId, $"/{Guid.NewGuid()}/");
        await using var db = CreateDb(caller);
        var unit = new OrgUnit { TenantId = TenantId, Name = "Operations", UnitType = OrgUnitType.Department, Path = caller.OrgPath! };
        var user = new User { TenantId = TenantId, Username = "case.officer", FullName = "Case Officer", OrgUnit = unit, OrgUnitId = unit.Id };
        var hasher = new PasswordHasher<User>();
        user.PasswordHash = hasher.HashPassword(user, new string('a', 64));
        db.AddRange(unit, user);
        await db.SaveChangesAsync();
        var jwt = Options.Create(TestJwt);
        var service = new AuthService(db, new TokenService(jwt), hasher, Options.Create(TestSecurity), NullLogger<AuthService>.Instance);
        var wrong = new LoginRequest { Username = user.Username, PasswordHash = new string('b', 64) };

        await Assert.ThrowsAsync<AppException>(() => service.LoginAsync(wrong, null, default));
        Assert.Null(user.LockoutEndUtc);
        await Assert.ThrowsAsync<AppException>(() => service.LoginAsync(wrong, null, default));

        Assert.InRange(user.LockoutEndUtc!.Value, DateTime.UtcNow.AddMinutes(6), DateTime.UtcNow.AddMinutes(7));
    }

    [Fact]
    public void AuditEntityTypes_ComeFromTheModelWithoutUnauditedTypes()
    {
        var caller = new TestCurrentUser(TenantId, "/x/");
        using var db = CreateDb(caller);

        var types = new SettingsAdministrationService(db, caller).ListAuditEntityTypes();

        Assert.Contains(nameof(User), types);
        Assert.DoesNotContain(nameof(AuditLog), types);
        Assert.DoesNotContain(nameof(RefreshToken), types);
    }

    [Fact]
    public async Task OfficeTokenValidator_RejectsTokenAfterAuthVersionChanges()
    {
        var caller = new TestCurrentUser(TenantId, $"/{Guid.NewGuid()}/");
        await using var db = CreateDb(caller);
        var user = new User
        {
            TenantId = TenantId,
            Username = "case.officer",
            FullName = "Case Officer",
            PasswordHash = "stored",
            OrgUnit = new OrgUnit
            {
                TenantId = TenantId,
                Name = "Operations",
                UnitType = OrgUnitType.Department,
                Path = caller.OrgPath!,
            },
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var validator = new OfficeTokenValidator(db);
        Claim[] claims =
        [
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(AppClaims.AuthVersion, user.AuthVersion.ToString()),
        ];
        var tokenService = new TokenService(Options.Create(TestJwt));
        var (token, _) = tokenService.CreateOfficeToken(claims);
        var principal = new ClaimsPrincipal(new ClaimsIdentity(
            new JsonWebTokenHandler().ReadJsonWebToken(token).Claims, "test"));

        Assert.True(await validator.IsValidAsync(principal, default));

        user.AuthVersion++;
        await db.SaveChangesAsync();

        Assert.False(await validator.IsValidAsync(principal, default));
    }

    [Fact]
    public async Task UpdateRole_DiffsPermissionsWithoutReplacingUnchangedLinks()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(
            TenantId,
            $"/{rootId}/",
            Permissions.RoleManage,
            Permissions.UserView,
            Permissions.CaseView,
            Permissions.UserManage);
        await using var db = CreateDb(caller);
        var userView = new Permission { Key = Permissions.UserView };
        var caseView = new Permission { Key = Permissions.CaseView };
        var role = new Role { TenantId = TenantId, Name = "Reviewers", OrgUnitType = OrgUnitType.Department };
        var unit = new OrgUnit
        {
            TenantId = TenantId,
            Name = "Operations",
            UnitType = OrgUnitType.Department,
            Path = $"/{rootId}/",
        };
        var user = new User
        {
            TenantId = TenantId,
            Username = "reviewer",
            FullName = "Reviewer",
            PasswordHash = "stored",
            OrgUnit = unit,
            OrgUnitId = unit.Id,
        };
        role.RolePermissions =
        [
            new RolePermission { Role = role, Permission = userView },
            new RolePermission { Role = role, Permission = caseView },
        ];
        user.UserRoles.Add(new UserRole { User = user, Role = role, OrgUnit = unit, OrgUnitId = unit.Id });
        db.AddRange(unit, userView, caseView, role, user);
        await db.SaveChangesAsync();

        var service = new RoleAdministrationService(db, caller);
        await service.UpdateAsync(role.Id, new RoleMutationRequest
        {
            Name = "Reviewers",
            OrgUnitType = OrgUnitType.Department,
            PermissionKeys = [Permissions.UserView, Permissions.UserManage],
        }, default);

        var actual = (await db.RolePermissions.Include(link => link.Permission)
            .Select(link => link.Permission.Key).ToListAsync()).Order(StringComparer.Ordinal);
        Assert.Equal(new[] { Permissions.UserView, Permissions.UserManage }.Order(StringComparer.Ordinal), actual);
        Assert.Equal(1, user.AuthVersion);
    }

    [Fact]
    public async Task ResetPassword_ForcesChangeRevokesSessionsAndAuditsWithoutTheHash()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        var unit = new OrgUnit { TenantId = TenantId, Name = "Operations", UnitType = OrgUnitType.Department, Path = $"/{rootId}/" };
        var user = new User
        {
            TenantId = TenantId,
            Username = "case.officer",
            FullName = "Case Officer",
            PasswordHash = "stored",
            OrgUnit = unit,
            OrgUnitId = unit.Id,
            LockoutEndUtc = DateTime.UtcNow.AddMinutes(10),
        };
        var refresh = new RefreshToken { User = user, TokenHash = new string('d', 64), ExpiresAt = DateTime.UtcNow.AddDays(1) };
        db.AddRange(unit, user, refresh);
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        var dto = await service.ResetPasswordAsync(user.Id, new string('b', 64), default);

        Assert.True(dto.MustChangePassword);
        Assert.False(dto.IsLockedOut);
        Assert.NotNull(refresh.RevokedAt);
        Assert.Equal(1, user.AuthVersion);
        var audit = await db.AuditLogs.SingleAsync(a => a.EntityType == nameof(User) && a.Action == "Modified");
        Assert.Contains("\"PasswordHash\":{\"old\":\"***\",\"new\":\"***\"}", audit.Changes);
        Assert.DoesNotContain(user.PasswordHash, audit.Changes);
    }

    [Fact]
    public async Task ResetPassword_RefusesOwnAccount()
    {
        var rootId = Guid.NewGuid();
        var caller = new TestCurrentUser(TenantId, $"/{rootId}/", Permissions.UserManage);
        await using var db = CreateDb(caller);
        var unit = new OrgUnit { TenantId = TenantId, Name = "Operations", UnitType = OrgUnitType.Department, Path = $"/{rootId}/" };
        var self = new User { TenantId = TenantId, Username = "me", FullName = "Me", PasswordHash = "stored", OrgUnit = unit, OrgUnitId = unit.Id };
        caller.UserId = self.Id;
        db.AddRange(unit, self);
        await db.SaveChangesAsync();

        var service = new UserAdministrationService(db, caller, new PasswordHasher<User>());
        var error = await Assert.ThrowsAsync<AppException>(() => service.ResetPasswordAsync(self.Id, new string('b', 64), default));

        Assert.Equal(403, error.StatusCode);
    }

    [Fact]
    public void AuditLog_RejectsEditsToExistingEntries()
    {
        var caller = new TestCurrentUser(TenantId, "/x/");
        using var db = CreateDb(caller);
        var entry = new AuditLog { Action = "Added", EntityType = "User", EntityId = "1" };
        db.Attach(entry).State = EntityState.Modified;

        Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync()).GetAwaiter().GetResult();
    }

    private static readonly Guid TenantId = Guid.NewGuid();
    private static readonly SecurityOptions TestSecurity = new() { MaxFailedLogins = 2, LockoutMinutes = 7, SessionIdleMinutes = 30, SessionMaxHours = 8 };
    private static readonly JwtOptions TestJwt = new()
    {
        Key = new string('k', JwtOptions.MinKeyLength),
        Issuer = "test",
        OfficeAudience = "test-office",
        PublicAudience = "test-public",
        AccessTokenMinutes = 5,
        PublicTokenMinutes = 5,
    };

    private static AppDbContext CreateDb(TestCurrentUser caller)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options, caller);
    }

    private sealed class TestCurrentUser(Guid tenantId, string orgPath, params string[] permissions) : ICurrentUser
    {
        public bool IsAuthenticated => true;
        public Guid? UserId { get; set; } = Guid.NewGuid();
        public Guid? TenantId => tenantId;
        public string? OrgPath => orgPath;
        public bool HasPermission(string permission) => permissions.Contains(permission, StringComparer.Ordinal);
        public bool IsInScope(string orgUnitPath) => orgUnitPath.StartsWith(orgPath, StringComparison.Ordinal);
    }
}
