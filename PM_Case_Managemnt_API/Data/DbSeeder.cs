using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Data;

public static class DbSeeder
{
    // Adds catalogue permissions on every start. With Seed:AdminPassword set (Development only),
    // also creates a first tenant, admin and a demo case when the database is empty.
    public static async Task SeedAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();

        await db.Database.MigrateAsync();

        var existing = await db.Permissions.Select(p => p.Key).ToListAsync();
        db.Permissions.AddRange(Permissions.All.Except(existing).Select(k => new Permission { Key = k }));
        await db.SaveChangesAsync();

        // Existing databases: the built-in administrator role picks up permissions added to the catalogue later.
        var allPermissions = await db.Permissions.ToListAsync();
        foreach (var role in await db.Roles.IgnoreQueryFilters().Include(r => r.RolePermissions)
                     .Where(r => r.Name == "System Administrator").ToListAsync())
            role.RolePermissions.AddRange(allPermissions.Where(p => role.RolePermissions.All(rp => rp.PermissionId != p.Id))
                .Select(p => new RolePermission { RoleId = role.Id, PermissionId = p.Id }));
        await db.SaveChangesAsync();

        var adminPassword = config["Seed:AdminPassword"];
        if (string.IsNullOrEmpty(adminPassword) || await db.Tenants.AnyAsync()) return;

        var tenant = new Tenant { Name = "Utility Organization", Code = "UTL" };
        var root = new OrgUnit { TenantId = tenant.Id, Name = "Head Office", UnitType = "Organization", Path = "" };
        root.Path = $"/{root.Id}/";
        var adminRole = new Role { TenantId = tenant.Id, Name = "System Administrator" };
        adminRole.RolePermissions = (await db.Permissions.ToListAsync()).Select(p => new RolePermission { Permission = p, Role = adminRole }).ToList();

        var admin = new User
        {
            TenantId = tenant.Id,
            Username = config["Seed:AdminUsername"] ?? "admin",
            FullName = "System Administrator",
            OrgUnitId = root.Id,
        };
        admin.PasswordHash = AuthService.HashForStorage(hasher, admin, adminPassword);
        admin.UserRoles.Add(new UserRole { Role = adminRole, OrgUnitId = root.Id });

        var client = new Client { TenantId = tenant.Id, NationalId = "ID-12345678", FullName = "Demo Customer", PhoneNumber = "+251900000000" };
        var demoCase = new CaseRecord
        {
            TenantId = tenant.Id,
            CaseNumber = "UTL-2026-000001",
            Client = client,
            Source = CaseSource.External,
            Status = CaseStatus.InProgress,
            Title = "New Utility Line Connection",
            DueAt = DateTime.UtcNow.AddDays(10),
        };

        db.AddRange(tenant, root, adminRole, admin, client, demoCase);
        await db.SaveChangesAsync();
    }
}
