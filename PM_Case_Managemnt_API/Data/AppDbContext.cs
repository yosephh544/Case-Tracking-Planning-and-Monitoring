using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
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
    public DbSet<Position> Positions => Set<Position>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<CaseRecord> Cases => Set<CaseRecord>();
    public DbSet<CaseSubcase> CaseSubcases => Set<CaseSubcase>();
    public DbSet<CaseAttachment> CaseAttachments => Set<CaseAttachment>();
    public DbSet<CaseSubcaseAction> CaseSubcaseActions => Set<CaseSubcaseAction>();
    public DbSet<CaseType> CaseTypes => Set<CaseType>();
    public DbSet<CaseNumberSequence> CaseNumberSequences => Set<CaseNumberSequence>();
    public DbSet<SubcaseDefinition> SubcaseDefinitions => Set<SubcaseDefinition>();
    public DbSet<RequiredFile> RequiredFiles => Set<RequiredFile>();
    public DbSet<CaseTypeRequiredFile> CaseTypeRequiredFiles => Set<CaseTypeRequiredFile>();
    public DbSet<SubcaseDefinitionRequiredFile> SubcaseDefinitionRequiredFiles => Set<SubcaseDefinitionRequiredFile>();
    public DbSet<ServiceArea> ServiceAreas => Set<ServiceArea>();
    public DbSet<ServiceDefinition> ServiceDefinitions => Set<ServiceDefinition>();
    public DbSet<CaseWorkflow> CaseWorkflows => Set<CaseWorkflow>();
    public DbSet<CaseWorkflowStage> CaseWorkflowStages => Set<CaseWorkflowStage>();
    public DbSet<CaseEvent> CaseEvents => Set<CaseEvent>();
    public DbSet<ClientUpdateRequest> ClientUpdateRequests => Set<ClientUpdateRequest>();
    public DbSet<ClientUpdateSubmission> ClientUpdateSubmissions => Set<ClientUpdateSubmission>();
    public DbSet<Attachment> Attachments => Set<Attachment>();
    public DbSet<PublicIdempotencyRecord> PublicIdempotencyRecords => Set<PublicIdempotencyRecord>();
    public DbSet<SmsTemplate> SmsTemplates => Set<SmsTemplate>();
    public DbSet<SmsMessage> SmsMessages => Set<SmsMessage>();
    public DbSet<BudgetYear> BudgetYears => Set<BudgetYear>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<OutboxEvent> OutboxEvents => Set<OutboxEvent>();

    // Read by the query filters on every query; null (anonymous, e.g. during login) means no tenant filter.
    private Guid? CurrentTenantId => currentUser.TenantId;

    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        builder.Properties<Enum>().HaveConversion<string>().HaveMaxLength(30);
        // Version-100 collation knows Ethiopic letters; the older default ignores them,
        // so different Amharic names compared (and indexed) as equal.
        builder.Properties<string>().UseCollation("Latin1_General_100_CI_AS");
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
            e.HasIndex(x => x.ServiceAreaId);
            e.HasOne(x => x.ServiceArea).WithMany().HasForeignKey(x => x.ServiceAreaId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<Role>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<Position>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.UnitType, x.Name }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<Permission>().HasIndex(x => x.Key).IsUnique();
        b.Entity<RolePermission>().HasKey(x => new { x.RoleId, x.PermissionId });
        b.Entity<UserRole>().HasKey(x => new { x.UserId, x.RoleId, x.OrgUnitId });

        b.Entity<RefreshToken>(e =>
        {
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasIndex(x => x.SessionId);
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
            e.HasIndex(x => x.CaseTypeId);
            e.HasIndex(x => x.WorkflowSnapshotId).IsUnique();
            e.HasOne(x => x.ServiceDefinition).WithMany().HasForeignKey(x => x.ServiceDefinitionId);
            e.HasOne(x => x.Workflow).WithOne().HasForeignKey<CaseRecord>(x => x.WorkflowSnapshotId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<ServiceDefinition>(e =>
        {
            e.ToTable("ServiceDefinitions");
            e.HasIndex(x => new { x.TenantId, x.ServiceCode, x.Version }).IsUnique();
            e.HasIndex(x => new { x.TenantId, x.IsActive, x.IsExternal });
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseAttachment>(e =>
        {
            e.HasOne(x => x.CaseRecord).WithMany(x => x.Attachments).HasForeignKey(x => x.CaseRecordId);
            e.HasIndex(x => x.CaseRecordId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseSubcaseAction>(e =>
        {
            e.HasIndex(x => new { x.CaseRecordId, x.CreatedAt });
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseSubcase>(e =>
        {
            e.HasOne(x => x.CaseRecord).WithMany(x => x.Subcases).HasForeignKey(x => x.CaseRecordId);
            e.HasIndex(x => new { x.CaseRecordId, x.Order });
            e.HasIndex(x => new { x.OrgUnitId, x.Status });
            e.HasIndex(x => x.ServiceAreaId);
            e.HasOne(x => x.ServiceArea).WithMany().HasForeignKey(x => x.ServiceAreaId);
            e.Property(x => x.FeeAmount).HasPrecision(18, 2);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseType>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
            e.HasIndex(x => new { x.TenantId, x.Code }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseWorkflow>(e =>
        {
            e.ToTable("CaseWorkflows");
            e.HasOne(x => x.ServiceDefinition).WithMany().HasForeignKey(x => x.ServiceDefinitionId);
            e.HasMany(x => x.Stages).WithOne(x => x.CaseWorkflow).HasForeignKey(x => x.CaseWorkflowId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseWorkflowStage>(e =>
        {
            e.ToTable("CaseWorkflowStages");
            e.HasIndex(x => new { x.CaseWorkflowId, x.SortOrder }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseEvent>(e =>
        {
            e.ToTable("CaseEvents");
            e.HasIndex(x => new { x.CaseRecordId, x.OccurredAt });
            e.HasOne(x => x.CaseRecord).WithMany().HasForeignKey(x => x.CaseRecordId);
            e.HasOne(x => x.CaseWorkflowStage).WithMany().HasForeignKey(x => x.CaseWorkflowStageId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<ClientUpdateRequest>(e =>
        {
            e.ToTable("ClientUpdateRequests");
            e.HasIndex(x => new { x.TenantId, x.CaseRecordId, x.Status });
            e.HasOne(x => x.CaseRecord).WithMany().HasForeignKey(x => x.CaseRecordId);
            e.HasMany(x => x.Submissions).WithOne(x => x.ClientUpdateRequest).HasForeignKey(x => x.ClientUpdateRequestId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<ClientUpdateSubmission>(e =>
        {
            e.ToTable("ClientUpdateSubmissions");
            e.HasIndex(x => new { x.TenantId, x.ClientUpdateRequestId }).IsUnique();
            e.HasOne(x => x.ClientUpdateRequest).WithMany(x => x.Submissions).HasForeignKey(x => x.ClientUpdateRequestId);
            e.HasMany(x => x.Attachments).WithOne(x => x.ClientUpdateSubmission).HasForeignKey(x => x.ClientUpdateSubmissionId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<Attachment>(e =>
        {
            e.ToTable("Attachments");
            e.HasIndex(x => new { x.TenantId, x.CaseRecordId, x.ScanStatus });
            e.HasOne(x => x.CaseRecord).WithMany().HasForeignKey(x => x.CaseRecordId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<PublicIdempotencyRecord>(e =>
        {
            e.ToTable("PublicIdempotencyRecords");
            e.HasIndex(x => new { x.TenantId, x.Key }).IsUnique();
            e.HasOne(x => x.CaseRecord).WithMany().HasForeignKey(x => x.CaseRecordId);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseNumberSequence>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.CaseTypeId, x.BudgetYearId }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<SubcaseDefinition>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.CaseTypeId, x.Name }).IsUnique();
            e.HasIndex(x => new { x.CaseTypeId, x.Order });
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<SmsMessage>(e =>
        {
            e.HasIndex(x => new { x.Status, x.NextAttemptAt });
            e.HasIndex(x => new { x.TenantId, x.CreatedAt });
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<SmsTemplate>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
            e.HasIndex(x => new { x.TenantId, x.EventKey });
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<RequiredFile>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<CaseTypeRequiredFile>(e =>
        {
            e.HasIndex(x => new { x.CaseTypeId, x.RequiredFileId }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<SubcaseDefinitionRequiredFile>(e =>
        {
            e.HasIndex(x => new { x.SubcaseDefinitionId, x.RequiredFileId }).IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<ServiceArea>(e =>
        {
            e.HasOne(x => x.Parent).WithMany().HasForeignKey(x => x.ParentId);
            // No filter: SQL Server then treats a null ParentId as one value, so top-level names are unique too.
            e.HasIndex(x => new { x.TenantId, x.ParentId, x.Name }).IsUnique().HasFilter(null);
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<BudgetYear>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
            e.HasIndex(x => new { x.TenantId, x.Status })
                .HasFilter("[Status] = 'Active'")
                .IsUnique();
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<OutboxEvent>(e =>
        {
            e.ToTable("OutboxEvents");
            e.HasIndex(x => new { x.TenantId, x.DispatchedAt, x.CreatedAt });
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        b.Entity<AuditLog>(e =>
        {
            e.HasIndex(x => new { x.TenantId, x.CreatedAt });
            e.HasIndex(x => new { x.EntityType, x.EntityId });
            e.HasQueryFilter(x => CurrentTenantId == null || x.TenantId == CurrentTenantId);
        });

        // Records are deactivated, not deleted; Restrict also avoids SQL Server's multiple-cascade-path error.
        foreach (var fk in b.Model.GetEntityTypes().SelectMany(t => t.GetForeignKeys()))
            fk.DeleteBehavior = DeleteBehavior.Restrict;
    }

    // Optimistic concurrency: the save fails (409) if the row changed since the client read rowVersion.
    public void ExpectVersion(BaseEntity entity, byte[] rowVersion) =>
        Entry(entity).Property(e => e.RowVersion).OriginalValue = rowVersion;

    public override Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        foreach (var entry in ChangeTracker.Entries<BaseEntity>())
        {
            if (entry.State == EntityState.Modified) entry.Entity.UpdatedAt = DateTime.UtcNow;
            // New tenant-owned rows default to the caller's tenant so it can't be forgotten.
            if (entry.State == EntityState.Added && entry.Entity is TenantEntity { TenantId: var t } te && t == Guid.Empty && CurrentTenantId is { } tid)
                te.TenantId = tid;
        }

        if (ChangeTracker.Entries().Any(entry =>
                (entry.State is EntityState.Modified or EntityState.Deleted) &&
                (entry.Entity is AuditLog or CaseEvent or CaseWorkflow or ClientUpdateSubmission or OutboxEvent or PublicIdempotencyRecord)))
            throw new InvalidOperationException("Audit, workflow snapshot, case event, idempotency, and outbox records are immutable.");

        AuditLogs.AddRange(ChangeTracker.Entries().Select(BuildAudit).OfType<AuditLog>().ToList());
        return base.SaveChangesAsync(ct);
    }

    // FR-08 audit trail. Bookkeeping fields that change on every sign-in or save aren't worth a row on their own.
    private static readonly HashSet<string> NotAudited =
    [
        nameof(BaseEntity.RowVersion), nameof(BaseEntity.UpdatedAt), nameof(User.FailedLoginCount),
        nameof(User.LastLoginAt), nameof(User.LockoutEndUtc), nameof(User.AuthVersion),
    ];
    private static readonly HashSet<string> Masked =
    [
        nameof(User.PasswordHash), nameof(Client.NationalId), nameof(Client.PhoneNumber),
        nameof(CaseRecord.FormDataJson), nameof(ClientUpdateSubmission.SubmittedValuesJson),
        nameof(Attachment.ObjectKey), nameof(Attachment.ChecksumSha256), nameof(PublicIdempotencyRecord.RequestHash),
        nameof(OutboxEvent.PayloadJson),
    ];

    // SmsMessage is its own delivery log, and holds phone numbers the audit trail would otherwise copy.
    public static bool IsAudited(Type type) =>
        type != typeof(AuditLog) && type != typeof(RefreshToken) && type != typeof(SmsMessage);

    private AuditLog? BuildAudit(EntityEntry entry)
    {
        if (!IsAudited(entry.Metadata.ClrType)) return null;
        if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted)) return null;

        var changes = new Dictionary<string, object?>();
        foreach (var p in entry.Properties)
        {
            var name = p.Metadata.Name;
            if (NotAudited.Contains(name)) continue;
            if (entry.State == EntityState.Modified && !p.IsModified) continue;
            object? Mask(object? v) => Masked.Contains(name) && v is not null ? "***" : v;
            changes[name] = entry.State switch
            {
                EntityState.Added => new { @new = Mask(p.CurrentValue) },
                EntityState.Deleted => new { old = Mask(p.OriginalValue) },
                _ => new { old = Mask(p.OriginalValue), @new = Mask(p.CurrentValue) },
            };
        }
        if (changes.Count == 0) return null;

        var key = entry.Metadata.FindPrimaryKey()!.Properties.Select(k => entry.Property(k.Name).CurrentValue?.ToString());
        return new AuditLog
        {
            TenantId = (entry.Entity as TenantEntity)?.TenantId ?? CurrentTenantId,
            ActorUserId = currentUser.UserId,
            ActorName = currentUser.UserName,
            Action = entry.State.ToString(),
            EntityType = entry.Metadata.ClrType.Name,
            EntityId = string.Join(",", key),
            Changes = JsonSerializer.Serialize(changes),
            IpAddress = currentUser.IpAddress,
        };
    }
}
