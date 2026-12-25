using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// A document uploaded for a case. The bytes live in file storage; only the key is stored here.
public class CaseAttachment : TenantEntity
{
    public Guid CaseRecordId { get; set; }
    public CaseRecord CaseRecord { get; set; } = null!;
    // The prerequisite this file satisfies; null for an extra document.
    public Guid? RequiredFileId { get; set; }
    public RequiredFile? RequiredFile { get; set; }

    [MaxLength(255)] public required string FileName { get; set; }
    [MaxLength(100)] public required string ContentType { get; set; }
    public long SizeBytes { get; set; }
    [MaxLength(400)] public required string StorageKey { get; set; }
    public Guid? UploadedByUserId { get; set; }
}
