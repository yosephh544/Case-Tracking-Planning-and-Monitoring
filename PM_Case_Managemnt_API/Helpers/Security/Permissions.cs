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

    public static readonly string[] All =
    [
        UserView, UserManage, RoleManage, OrgUnitManage, CaseView, CaseCreate, CaseDecide,
        CaseReassign, CaseEscalate, ReportView, WorkflowManage, SmsTemplateManage,
    ];
}

public static class AppClaims
{
    public const string TenantId = "tenant_id";
    public const string OrgUnitId = "org_unit_id";
    public const string OrgPath = "org_path";
    public const string AuthVersion = "auth_version";
    public const string Permission = "perm";
    public const string CaseId = "case_id";
    public const string CaseNumber = "case_number";
}

public static class AuthSchemes
{
    // Separate schemes so a public case token can never call office endpoints, and vice versa.
    public const string Office = "Office";
    public const string Public = "Public";
}
