namespace PM_Case_Managemnt_API.Helpers.Security;

// Permission catalogue. Roles are built from these keys in the database; seeding adds any missing key.
public static class Permissions
{
    public const string UserView = "user.view";
    public const string UserManage = "user.manage";
    public const string RoleManage = "role.manage";
    public const string OrgUnitManage = "org_unit.manage";
    public const string CaseView = "case.view";
    public const string CaseCreate = "case.create";
    public const string CaseDecide = "case.decide";
    public const string CaseReassign = "case.reassign";
    public const string CaseEscalate = "case.escalate";
    public const string ReportView = "report.view";
    public const string WorkflowManage = "workflow.manage";
    public const string SmsTemplateManage = "sms_template.manage";
    public const string TenantManage = "tenant.manage";
    public const string AuditView = "audit.view";

    public static readonly string[] All =
    [
        UserView, UserManage, RoleManage, OrgUnitManage, CaseView, CaseCreate, CaseDecide,
        CaseReassign, CaseEscalate, ReportView, WorkflowManage, SmsTemplateManage, TenantManage, AuditView,
    ];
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
