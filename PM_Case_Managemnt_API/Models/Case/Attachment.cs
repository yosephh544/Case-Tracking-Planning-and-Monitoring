using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

public class Attachment : TenantEntity
{
    public Guid? CaseRecordId { get; set; }
    public CaseRecord? CaseRecord { get; set; }
    public Guid? ClientUpdateSubmissionId { get; set; }
    public ClientUpdateSubmission? ClientUpdateSubmission { get; set; }
    [MaxLength(100)] public required string RequirementId { get; set; }
    [MaxLength(255)] public required string OriginalFileName { get; set; }
    [MaxLength(512)] public required string ObjectKey { get; set; }
    [MaxLength(150)] public required string DeclaredContentType { get; set; }
    [MaxLength(150)] public string? DetectedContentType { get; set; }
    public long SizeBytes { get; set; }
    [MaxLength(64)] public string? ChecksumSha256 { get; set; }
    public AttachmentScanStatus ScanStatus { get; set; } = AttachmentScanStatus.Pending;
}

public enum AttachmentScanStatus
{
    Pending,
    Clean,
    Rejected
}
