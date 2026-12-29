using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed class CaseQuery : PagedRequest
{
    public CaseStatus? Status { get; set; }
    public CaseSource? Source { get; set; }
    public CaseStatusGroup? Group { get; set; }
}

// The buckets the summary cards count, so a card click lists exactly what it counted.
public enum CaseStatusGroup { Open, PendingClient, Resolved }

public sealed record CaseListItemDto(
    Guid Id,
    string CaseNumber,
    string Title,
    CaseSource Source,
    CaseStatus Status,
    string? ClientName,
    DateTime CreatedAt,
    DateTime? DueAt,
    string? ServiceAreaName);

public sealed record CaseDetailDto(
    Guid Id,
    string CaseNumber,
    string Title,
    CaseSource Source,
    CaseStatus Status,
    string? ClientName,
    string? ClientNationalId,
    string? ClientPhoneNumber,
    Language? ClientLanguage,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime? DueAt,
    string? CaseTypeName,
    string? OrgUnitName,
    string? ServiceAreaName,
    IReadOnlyList<CaseSubcaseDto> Subcases,
    IReadOnlyList<CaseAttachmentDto> Attachments,
    IReadOnlyList<CaseDocumentSlotDto> Documents,
    IReadOnlyList<CaseHistoryItemDto> History,
    bool CanUploadDocuments,
    bool CanEditApplicant,
    bool CanClose,
    DateTime? ClosedAt,
    string? ClosedByUserName,
    long MaxFileBytes,
    byte[] RowVersion);

// One prerequisite of the case and the file uploaded for it, if any.
public sealed record CaseDocumentSlotDto(
    Guid RequiredFileId,
    string Name,
    RequiredFileType FileType,
    bool IsRequired,
    bool RequiredAtRegistration,
    int MaxSizeMb,
    IReadOnlyList<string> Stages,
    CaseAttachmentDto? Attachment);

public sealed record CaseSubcaseDto(
    Guid Id,
    string Name,
    int Order,
    ExecutionMode ExecutionMode,
    OrgUnitType OrgUnitType,
    string? OrgUnitName,
    string? ServiceAreaName,
    SubcaseStatus Status,
    int? SlaMinutes,
    DateTime? StartedAt,
    DateTime? CompletedAt,
    int WaitingMinutes,
    DateTime? WaitingSince,
    string? AssignedUserName,
    Guid? AssignedUserId,
    DateTime? AssignedAt,
    bool CanReassign,
    IReadOnlyList<SubcaseAction> AllowedActions,
    byte[] RowVersion);

public sealed record CaseHistoryItemDto(
    Guid Id,
    string SubcaseName,
    SubcaseAction Action,
    SubcaseStatus ToStatus,
    string? Note,
    string? UserName,
    DateTime At);

// Null UserId sends the stage back to its unit's queue.
public sealed record AssignSubcaseRequest(Guid? UserId, [Required] byte[] RowVersion);

// An employee who may take a stage, with how many active stages they already hold.
public sealed record SubcaseAssigneeDto(Guid Id, string FullName, int OpenStages, bool IsCurrent);

public sealed record SubcaseActionRequest(
    [EnumDataType(typeof(SubcaseAction))] SubcaseAction Action,
    [MaxLength(FieldLimits.ActionNote)] string? Note,
    [Required] byte[] RowVersion);

// What a registrar needs to pick a case type: the next number, prerequisites, and the stages it will create.
// Locations lists the service areas an applicant can be registered for (empty when none are configured).
public sealed record CaseIntakeCatalogDto(
    string? ActiveBudgetYearName,
    IReadOnlyList<IntakeCaseTypeDto> Items,
    IReadOnlyList<IntakeLocationDto> Locations);

// Name is the area's own name and Label its path, e.g. "Bole › Woreda 03"; ParentId lets the form list
// each area under its parent. ServingUnitName is null when no unit serves it yet.
public sealed record IntakeLocationDto(Guid Id, Guid? ParentId, string Name, string Label, string? ServingUnitName);

public sealed record IntakeCaseTypeDto(
    Guid Id,
    string Name,
    string Code,
    bool HasSubcases,
    OrgUnitType? OrgUnitType,
    int TotalSlaMinutes,
    string? NextCaseNumber,
    long MaxFileBytes,
    IReadOnlyList<string> CustomerObligations,
    IReadOnlyList<RequiredFileDto> RequiredFiles,
    IReadOnlyList<IntakeSubcaseDto> Subcases,
    bool RequiresLocation);

public sealed record IntakeSubcaseDto(
    string Name,
    int Order,
    ExecutionMode ExecutionMode,
    OrgUnitType OrgUnitType,
    int? SlaMinutes,
    decimal? FeeAmount,
    IReadOnlyList<RequiredFileDto> RequiredFiles);

// Sent as multipart/form-data: these fields plus one file per prerequisite, each file's
// form field named with the RequiredFile id it satisfies.
public sealed class CreateCaseForm
{
    [Required] public Guid? CaseTypeId { get; set; }
    [EnumDataType(typeof(CaseSource))] public CaseSource Source { get; set; }
    [MaxLength(FieldLimits.NationalId)] public string? NationalId { get; set; }
    [MaxLength(FieldLimits.Name)] public string? FullName { get; set; }
    // Format checked in CaseService (ApplicantRules), which also normalizes it.
    [MaxLength(FieldLimits.PhoneNumber)] public string? PhoneNumber { get; set; }
    // The language the applicant's SMS are sent in.
    [EnumDataType(typeof(Language))] public Language Language { get; set; } = Language.Amharic;
    // The service area the applicant is served in; routes the stages to the unit serving it.
    public Guid? ServiceAreaId { get; set; }
}

public sealed class CloseCaseRequest
{
    [Required] public byte[] RowVersion { get; set; } = [];
}

// Corrects the applicant on an active case. All blank removes the applicant (internal cases only).
public sealed class UpdateCaseApplicantRequest
{
    [MaxLength(FieldLimits.NationalId)] public string? NationalId { get; set; }
    [MaxLength(FieldLimits.Name)] public string? FullName { get; set; }
    [MaxLength(FieldLimits.PhoneNumber)] public string? PhoneNumber { get; set; }
    [EnumDataType(typeof(Language))] public Language Language { get; set; } = Language.Amharic;
    [Required] public byte[] RowVersion { get; set; } = [];
}

public sealed record CaseAttachmentDto(
    Guid Id,
    string FileName,
    string ContentType,
    long SizeBytes,
    Guid? RequiredFileId,
    string? RequiredFileName,
    DateTime CreatedAt);

public sealed record CreatedCaseDto(Guid Id, string CaseNumber);

public sealed record CaseSummaryDto(int Total, int Open, int PendingClient, int Resolved);

public sealed class CaseQueueQuery : PagedRequest
{
    public SubcaseStatus? Status { get; set; }
    public bool OverdueOnly { get; set; }
    // Only stages assigned to the caller, instead of every stage in their unit scope.
    public bool AssignedToMe { get; set; }
}

public sealed record CaseQueueItemDto(
    Guid SubcaseId,
    Guid CaseId,
    string CaseNumber,
    string CaseTitle,
    string SubcaseName,
    int Order,
    SubcaseStatus Status,
    OrgUnitType OrgUnitType,
    string? OrgUnitName,
    string? ServiceAreaName,
    string? ClientName,
    int? SlaMinutes,
    DateTime? StartedAt,
    int WaitingMinutes,
    DateTime? WaitingSince,
    int MissingDocuments,
    string? AssignedUserName,
    IReadOnlyList<SubcaseAction> AllowedActions,
    byte[] RowVersion);

public sealed record CaseQueueSummaryDto(int Total, int Open, int InProgress, int Returned, int OverTime);
