using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed record PublicServiceDto(
    string TenantCode,
    string ServiceCode,
    int Version,
    string Name,
    string Description,
    JsonElement FormSchema,
    JsonElement DocumentRequirements,
    JsonElement Fees,
    JsonElement StatusLabels,
    int? SlaTargetDays,
    IReadOnlyList<PublicLocationDto> Locations,
    bool RequiresLocation);

// A branch/service area the applicant can choose; the unit serving it receives the case.
public sealed record PublicLocationDto(Guid Id, string Label, string? ServingUnitName);

public sealed record PublicDocumentRequirement(
    string Id,
    string Name,
    bool Required,
    IReadOnlyList<string> AllowedContentTypes,
    long MaxBytes);

public sealed record PublicCaseCreateRequest(
    [property: Required, StringLength(50, MinimumLength = 1)] string TenantCode,
    [property: Required, StringLength(80, MinimumLength = 1)] string ServiceCode,
    [property: Range(1, int.MaxValue)] int ServiceVersion,
    [property: Required, StringLength(FieldLimits.NationalId, MinimumLength = 4), RegularExpression(InputPatterns.NationalId)] string NationalId,
    [property: Required, StringLength(150, MinimumLength = 1)] string FullName,
    [property: Required, StringLength(20, MinimumLength = 1)] string PhoneNumber,
    JsonElement Fields,
    IReadOnlyList<Guid> AttachmentIds,
    Guid? ServiceAreaId = null);

public sealed record PublicCaseCreatedDto(
    string CaseNumber,
    CaseStatus Status,
    DateTime CreatedAt,
    DateTime? DueAt,
    bool RequiresVerification);

public sealed record PublicCaseEventDto(
    string EventType,
    string Message,
    DateTime OccurredAt);

public sealed record PublicCaseWorkflowStageDto(
    string StageCode,
    string Name,
    int SortOrder,
    SubcaseStatus Status,
    DateTime? StartedAt,
    DateTime? CompletedAt);

public sealed record PublicUpdateRequestDto(
    Guid RequestId,
    string Title,
    string Message,
    JsonElement FieldsSchema,
    JsonElement DocumentRequirements,
    DateTime? ExpiresAt);

public sealed record PublicCaseTrackDto(
    string CaseNumber,
    string Title,
    string ServiceCode,
    int ServiceVersion,
    CaseStatus Status,
    string StatusLabel,
    DateTime CreatedAt,
    DateTime? DueAt,
    IReadOnlyList<PublicCaseEventDto> Timeline,
    IReadOnlyList<PublicCaseWorkflowStageDto> Stages,
    IReadOnlyList<PublicUpdateRequestDto> ActiveRequests);

public sealed record PublicCaseResponseRequest(
    Guid RequestId,
    JsonElement Fields,
    IReadOnlyList<Guid> AttachmentIds);

public sealed record PublicCaseResponseDto(
    string CaseNumber,
    CaseStatus Status,
    DateTime SubmittedAt);

public sealed record PublicUploadPresignRequest(
    [property: Required, StringLength(80, MinimumLength = 1)] string ServiceCode,
    [property: Range(1, int.MaxValue)] int ServiceVersion,
    [property: Required, StringLength(100, MinimumLength = 1)] string RequirementId,
    [property: Required, StringLength(255, MinimumLength = 1)] string FileName,
    [property: Required, StringLength(150, MinimumLength = 1)] string ContentType,
    [property: Range(1, long.MaxValue)] long SizeBytes,
    string? TenantCode = null,
    Guid? RequestId = null);

public sealed record PublicUploadPresignResult(
    Guid AttachmentId,
    Uri UploadUrl,
    IReadOnlyDictionary<string, string> Headers,
    DateTime ExpiresAt);
