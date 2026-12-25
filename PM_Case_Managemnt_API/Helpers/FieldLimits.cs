namespace PM_Case_Managemnt_API.Helpers;

// One place for lengths used by both request validation and database columns.
// The client mirrors these in shared/limits.ts. Changing one that a model uses needs a migration.
public static class FieldLimits
{
    public const int Username = 100;
    public const int Name = 150;
    public const int Email = 256;
    public const int RoleName = 100;
    public const int Description = 300;
    public const int BudgetYearName = 50;
    public const int CaseCode = 6;
    public const int CaseNumber = 30;
    public const int Search = 100;
    public const int EntityType = 100;
    public const int NationalId = 32;
    public const int PhoneNumber = 20;
    public const int SmsBody = 480;
    public const int SmsSenderId = 11;
    public const int ActionNote = 1000;
}

// Input formats shared by the request DTOs. The client mirrors these in shared/limits.ts.
public static class InputPatterns
{
    public const string Username = @"^[A-Za-z0-9._@-]+$";
    public const string CaseNumber = @"^([A-Za-z]{2,5}-\d{4}-\d{4,8}|[A-Za-z0-9]{1,8}-[A-Za-z0-9]{2,6}-\d{4,8})$";
    public const string NationalId = @"^[A-Za-z0-9-]{4,32}$";
    public const string CaseCode = @"^[A-Za-z0-9]{2,6}$";
    public const string PhoneNumber = @"^\+?[0-9][0-9 ()-]{5,18}[0-9]$";
    public const string SmsSenderId = @"^[A-Za-z0-9 ]{1,11}$";
    public const string PasswordDigest = "^[a-f0-9]{64}$";
    public const string PasswordDigestError = "Password must be sent as a SHA-256 hex digest.";
}
