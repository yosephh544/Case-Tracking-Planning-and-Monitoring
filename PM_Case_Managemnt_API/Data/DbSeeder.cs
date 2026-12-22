using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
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
        var seed = scope.ServiceProvider.GetRequiredService<IOptions<SeedOptions>>().Value;
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();

        await db.Database.MigrateAsync();

        var existing = await db.Permissions.Select(p => p.Key).ToListAsync();
        db.Permissions.AddRange(Permissions.All.Except(existing).Select(k => new Permission { Key = k }));
        await db.SaveChangesAsync();

        // Existing databases: the built-in administrator role picks up permissions added to the catalogue later.
        var allPermissions = await db.Permissions.ToListAsync();
        foreach (var role in await db.Roles.IgnoreQueryFilters().Include(r => r.RolePermissions)
                     .Where(r => r.Name == seed.AdminRoleName).ToListAsync())
            role.RolePermissions.AddRange(allPermissions.Where(p => role.RolePermissions.All(rp => rp.PermissionId != p.Id))
                .Select(p => new RolePermission { RoleId = role.Id, PermissionId = p.Id }));
        await db.SaveChangesAsync();

        if (string.IsNullOrEmpty(seed.AdminPassword) || await db.Tenants.AnyAsync()) return;
        Validator.ValidateObject(seed, new ValidationContext(seed), validateAllProperties: true);

        var tenant = new Tenant { Name = seed.TenantName, Code = seed.TenantCode };
        var root = new OrgUnit { TenantId = tenant.Id, Name = seed.RootUnitName, UnitType = seed.RootUnitType, Path = "" };
        root.Path = $"/{root.Id}/";
        var adminRole = new Role { TenantId = tenant.Id, Name = seed.AdminRoleName };
        adminRole.RolePermissions = (await db.Permissions.ToListAsync()).Select(p => new RolePermission { Permission = p, Role = adminRole }).ToList();

        var admin = new User
        {
            TenantId = tenant.Id,
            Username = seed.AdminUsername,
            FullName = seed.AdminFullName,
            OrgUnitId = root.Id,
        };
        admin.PasswordHash = AuthService.HashForStorage(hasher, admin, seed.AdminPassword);
        admin.UserRoles.Add(new UserRole { Role = adminRole, OrgUnitId = root.Id });

        var client = new Client { TenantId = tenant.Id, NationalId = seed.DemoClientNationalId, FullName = seed.DemoClientName, PhoneNumber = seed.DemoClientPhone };
        var demoCase = new CaseRecord
        {
            TenantId = tenant.Id,
            CaseNumber = seed.DemoCaseNumber,
            Client = client,
            Source = CaseSource.External,
            Status = CaseStatus.InProgress,
            Title = seed.DemoCaseTitle,
            DueAt = DateTime.UtcNow.AddDays(seed.DemoCaseDueInDays),
        };

        db.AddRange(tenant, root, adminRole, admin, client, demoCase);
        await db.SaveChangesAsync();
    }
}
