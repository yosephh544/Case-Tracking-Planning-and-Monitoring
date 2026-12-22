namespace PM_Case_Managemnt_API.Data;

// Development seed data for an empty database.
public sealed class SeedOptions
{
    public static SeedOptions Development { get; } = new()
    {
        AdminPassword = "Admin@12345",
        AdminUsername = "admin",
        AdminFullName = "System Administrator",
        AdminRoleName = "System Administrator",
        TenantName = "Utility Organization",
        TenantCode = "UTL",
        RootUnitName = "Head Office",
        RootUnitType = "Organization",
        DemoCaseNumber = "UTL-2026-000001",
        DemoCaseTitle = "New Utility Line Connection",
        DemoCaseDueInDays = 10,
        DemoClientName = "Demo Customer",
        DemoClientNationalId = "ID-12345678",
        DemoClientPhone = "+251900000000",
    };

    public required string AdminPassword { get; init; }
    public required string AdminUsername { get; init; }
    public required string AdminFullName { get; init; }
    public required string AdminRoleName { get; init; }
    public required string TenantName { get; init; }
    public required string TenantCode { get; init; }
    public required string RootUnitName { get; init; }
    public required string RootUnitType { get; init; }
    public required string DemoCaseNumber { get; init; }
    public required string DemoCaseTitle { get; init; }
    public required int DemoCaseDueInDays { get; init; }
    public required string DemoClientName { get; init; }
    public required string DemoClientNationalId { get; init; }
    public required string DemoClientPhone { get; init; }
}
