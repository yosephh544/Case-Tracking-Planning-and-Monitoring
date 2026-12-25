using PM_Case_Managemnt_API.Services.Sms;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Data;

public static class DbSeeder
{
    // Seeds only the super admin (with the tenant and root unit it needs). No roles or permissions are seeded:
    // the super admin gets every permission in wwwroot/CaseTracking.permissions.json at sign-in.
    public static async Task SeedAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var seed = SeedOptions.Development;
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();

        await db.Database.MigrateAsync();

        // Existing databases: mark the already-seeded admin account as the super admin.
        if (await db.Tenants.AnyAsync())
        {
            await db.Users.IgnoreQueryFilters()
                .Where(u => u.Username == seed.AdminUsername && !u.IsSuperAdmin)
                .ExecuteUpdateAsync(s => s.SetProperty(u => u.IsSuperAdmin, true));
            return;
        }

        var tenant = new Tenant { Name = seed.TenantName, Code = seed.TenantCode };
        var root = new OrgUnit { TenantId = tenant.Id, Name = seed.RootUnitName, UnitType = seed.RootUnitType, Path = "" };
        root.Path = $"/{root.Id}/";

        var admin = new User
        {
            TenantId = tenant.Id,
            Username = seed.AdminUsername,
            FullName = seed.AdminFullName,
            OrgUnitId = root.Id,
            IsSuperAdmin = true,
        };
        admin.PasswordHash = AuthService.HashForStorage(hasher, admin, seed.AdminPassword);

        db.AddRange(tenant, root, admin);
        db.SmsTemplates.AddRange(SmsCatalog.DefaultTemplates(tenant.Id));
        await db.SaveChangesAsync();
    }
}
