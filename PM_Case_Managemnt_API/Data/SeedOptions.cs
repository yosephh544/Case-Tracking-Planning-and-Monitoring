using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Data;

// Development seed data for an empty database: one tenant, its root unit and the super admin.
public sealed class SeedOptions
{
    public static SeedOptions Development { get; } = new()
    {
        AdminPassword = "Admin@12345",
        AdminUsername = "admin",
        AdminFullName = "System Administrator",
        TenantName = "Utility Organization",
        TenantCode = "UTL",
        RootUnitName = "Head Office",
        RootUnitType = OrgUnitType.Organization,
    };

    public required string AdminPassword { get; init; }
    public required string AdminUsername { get; init; }
    public required string AdminFullName { get; init; }
    public required string TenantName { get; init; }
    public required string TenantCode { get; init; }
    public required string RootUnitName { get; init; }
    public required OrgUnitType RootUnitType { get; init; }
}
