using System.Text.Json;

namespace PM_Case_Managemnt_API.Helpers.Security;

// Permission keys used by [HasPermission]. The catalogue (modules, keys, descriptions) lives in
// wwwroot/CaseTracking.permissions.json; nothing is seeded, roles reference these keys in the database.
public static class Permissions
{
    // Administration module
    public const string UserView = "user.view";
    public const string UserManage = "user.manage";
    public const string RoleManage = "role.manage";
    public const string OrgUnitManage = "org_unit.manage";
    public const string SmsTemplateManage = "sms_template.manage";
    public const string TenantManage = "tenant.manage";
    public const string AuditView = "audit.view";

    // Case management module
    public const string CaseView = "case.view";
    public const string CaseCreate = "case.create";
    public const string CaseDecide = "case.decide";
    public const string CaseReassign = "case.reassign";
    public const string CaseEscalate = "case.escalate";
    public const string WorkflowManage = "workflow.manage";

    // Reports module
    public const string ReportView = "report.view";

    public const string CatalogFileName = "CaseTracking.permissions.json";

    public sealed record PermissionEntry(string Key, string Name, string Description);
    public sealed record PermissionModule(string Key, string Name, IReadOnlyList<PermissionEntry> Permissions);
    private sealed record CatalogFile(List<PermissionModule>? Modules);

    // Loaded at startup by Load.
    public static IReadOnlyList<PermissionModule> Modules { get; private set; } = [];
    public static IReadOnlyList<string> All { get; private set; } = [];
    public static IReadOnlyDictionary<string, string> Descriptions { get; private set; } = new Dictionary<string, string>();

    // Reads the catalogue and checks it matches the constants above, so a typo fails at startup, not at request time.
    public static void Load(string webRootPath)
    {
        var path = Path.Combine(webRootPath, CatalogFileName);
        var catalog = JsonSerializer.Deserialize<CatalogFile>(File.ReadAllText(path),
                          new JsonSerializerOptions { PropertyNameCaseInsensitive = true })
                      ?? throw new InvalidOperationException($"{path} is empty.");

        var modules = catalog.Modules ?? [];
        var entries = modules.SelectMany(m => m.Permissions ?? []).ToList();
        var duplicate = entries.GroupBy(e => e.Key, StringComparer.Ordinal).FirstOrDefault(g => g.Count() > 1);
        if (duplicate is not null)
            throw new InvalidOperationException($"{path}: permission '{duplicate.Key}' is listed twice.");
        if (entries.Any(e => string.IsNullOrWhiteSpace(e.Name)))
            throw new InvalidOperationException($"{path}: every permission must have a name.");

        var declared = typeof(Permissions).GetFields()
            .Where(f => f.IsLiteral && f.FieldType == typeof(string) && f.Name != nameof(CatalogFileName))
            .Select(f => (string)f.GetRawConstantValue()!)
            .ToHashSet(StringComparer.Ordinal);
        var keys = entries.Select(e => e.Key).ToHashSet(StringComparer.Ordinal);
        if (!declared.SetEquals(keys))
            throw new InvalidOperationException(
                $"{path} does not match Permissions.cs. Missing from file: [{string.Join(", ", declared.Except(keys))}]; " +
                $"unknown in file: [{string.Join(", ", keys.Except(declared))}].");

        Modules = modules;
        All = entries.Select(e => e.Key).ToArray();
        Descriptions = entries.ToDictionary(e => e.Key, e => e.Description, StringComparer.Ordinal);
    }
}

public static class AppClaims
{
    public const string UserId = "user_id";
    public const string TenantId = "tenant_id";
    public const string OrgUnitId = "org_unit_id";
    public const string OrgPath = "org_path";
    // Org unit paths the user may act in (SRS 7.2 token claims); today the home unit subtree.
    public const string Scope = "scope";
    // Present until a new or reset account sets its own password; blocks everything but /auth/me and change-password.
    public const string MustChangePassword = "must_change_password";
    public const string AuthVersion = "auth_version";
    public const string Permission = "perm";
    public const string CaseId = "case_id";
    public const string CaseNumber = "case_number";
}

public static class AuthPolicies
{
    // Signed in, even with a pending password change. Every other endpoint also needs the change done.
    public const string SignedIn = "SignedIn";
}

public static class AuthSchemes
{
    // Separate schemes so a public case token can never call office endpoints, and vice versa.
    public const string Office = "Office";
    public const string Public = "Public";
}
