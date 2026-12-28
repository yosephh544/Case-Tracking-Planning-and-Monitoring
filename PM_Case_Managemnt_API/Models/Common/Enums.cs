namespace PM_Case_Managemnt_API.Models.Common;

// Shared enums, stored as strings in SQL Server (see AppDbContext.ConfigureConventions).
// Anything admins must add without a deploy (roles, case types) is data, not an enum.

public enum OrgUnitType { Organization, Directorate, Department, Division, Branch, Team, Unit }

public enum BudgetYearStatus { Planned, Active, Closed }

public enum UserStatus { Active, Inactive, Locked }

public enum CaseSource { External, Internal }

public enum CaseStatus { Submitted, InProgress, PendingClient, Approved, Rejected, Completed, Closed }

// Cancelled: never worked because the case was rejected at another stage.
public enum SubcaseStatus { Pending, Open, InProgress, Approved, Rejected, Returned, Cancelled }

public enum ExecutionMode { Sequential, Parallel }

// Reassign is a timeline entry only (a supervisor moved the stage); it is never an allowed handler action.
public enum SubcaseAction { Start, Approve, Reject, Return, Reassign }

// Kind of file a required document accepts. Upload validation maps each to extensions.
public enum RequiredFileType { Pdf, Image, Word, Excel, Any }

// Outbox state of one SMS: queued, accepted by the gateway, or given up after the last retry.
public enum SmsStatus { Pending, Sent, Failed }

// Language of an SMS template, and the one an applicant wants their SMS in.
public enum Language { Amharic, English }
