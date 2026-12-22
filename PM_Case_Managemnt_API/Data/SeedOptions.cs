using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.Data;

// "Seed" section: first tenant, admin and demo case for an empty Development database.
public sealed class SeedOptions
{
    public const string Section = "Seed";

    // Kept in appsettings.Local.json (not committed). Empty means nothing is seeded.
    public string AdminPassword { get; set; } = "";
    [Required] public string AdminUsername { get; set; } = "";
    [Required] public string AdminFullName { get; set; } = "";
    [Required] public string AdminRoleName { get; set; } = "";
    [Required] public string TenantName { get; set; } = "";
    [Required] public string TenantCode { get; set; } = "";
    [Required] public string RootUnitName { get; set; } = "";
    [Required] public string RootUnitType { get; set; } = "";
    [Required] public string DemoCaseNumber { get; set; } = "";
    [Required] public string DemoCaseTitle { get; set; } = "";
    [Range(1, int.MaxValue)] public int DemoCaseDueInDays { get; set; }
    [Required] public string DemoClientName { get; set; } = "";
    [Required] public string DemoClientNationalId { get; set; } = "";
    [Required] public string DemoClientPhone { get; set; } = "";
}
