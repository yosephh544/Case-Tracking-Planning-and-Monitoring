using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options, ICurrentUser currentUser) : DbContext(options)
{
    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<OrgUnit> OrgUnits => Set<OrgUnit>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<CaseRecord> Cases => Set<CaseRecord>();

    // Read by the query filters on every query; null (anonymous, e.g. during login) means no tenant filter.
    private Guid? CurrentTenantId => currentUser.TenantId;

    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        builder.Properties<Enum>().HaveConversion<string>().HaveMaxLength(30);
        // All times are stored as UTC; mark them UTC on read so JSON carries the "Z".
        builder.Properties<DateTime>().HaveConversion<UtcConverter>();
        builder.Properties<DateTime?>().HaveConversion<UtcConverter>();
    }

    private sealed class UtcConverter() : ValueConverter<DateTime, DateTime>(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Tenant>().HasIndex(x => x.Code).IsUnique();

        b.Entity<OrgUnit>(e =>
        {
            e.HasIndex(x => x.Path);
            e.HasOne(x => x.ParentUnit).WithMany().HasForeignKey(x => x.ParentUnitId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<User>(e =>
        {
            // shortcut: usernames are unique across tenants so login needs no tenant code; add (TenantId, Username) when tenants share usernames.
            e.HasIndex(x => x.Username).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<Role>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<Permission>().HasIndex(x => x.Key).IsUnique();
        b.Entity<RolePermission>().HasKey(x => new { x.RoleId, x.PermissionId });
        b.Entity<UserRole>().HasKey(x => new { x.UserId, x.RoleId, x.OrgUnitId });

        b.Entity<RefreshToken>(e =>
        {
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.Ignore(x => x.IsActive);
        });

        b.Entity<Client>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.NationalId }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseRecord>(e =>
        {
            e.ToTable("Cases");
            e.HasIndex(x => x.CaseNumber).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        // Records are deactivated, not deleted; Restrict also avoids SQL Server's multiple-cascade-path error.
        foreach (var fk in b.Model.GetEntityTypes().SelectMany(t => t.GetForeignKeys()))
            fk.DeleteBehavior = DeleteBehavior.Restrict;
    }

    public override Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        foreach (var entry in ChangeTracker.Entries<BaseEntity>())
        {
            if (entry.State == EntityState.Modified) entry.Entity.UpdatedAt = DateTime.UtcNow;
            // New tenant-owned rows default to the caller's tenant so it can't be forgotten.
            if (entry.State == EntityState.Added && entry.Entity is TenantEntity { TenantId: var t } te && t == Guid.Empty && CurrentTenantId is { } tid)
                te.TenantId = tid;
        }
        return base.SaveChangesAsync(ct);
    }
}
