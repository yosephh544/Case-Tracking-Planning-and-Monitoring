using System.ComponentModel.DataAnnotations;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Models.Case;

// A document customers must attach (e.g. "Kebele ID", "Site plan"), with the kind of file accepted.
public class RequiredFile : TenantEntity
{
    [MaxLength(FieldLimits.Name)] public required string Name { get; set; }
    public RequiredFileType FileType { get; set; }
    // Must be uploaded: at registration when the case type asks for it, before approval when a subcase does.
    public bool IsRequired { get; set; } = true;
    // Largest upload accepted for this document; FileStorage:MaxFileBytes is the hard ceiling.
    public int MaxSizeMb { get; set; } = RequiredFileLimits.DefaultMaxSizeMb;
}

public static class RequiredFileLimits
{
    public const int DefaultMaxSizeMb = 5;
    public const int MaxSizeMb = 50;
}

// Which required files a case type asks for (many-to-many).
public class CaseTypeRequiredFile : TenantEntity
{
    public Guid CaseTypeId { get; set; }
    public CaseType CaseType { get; set; } = null!;
    public Guid RequiredFileId { get; set; }
    public RequiredFile RequiredFile { get; set; } = null!;
}

// Which required files a subcase (stage) asks for (many-to-many).
public class SubcaseDefinitionRequiredFile : TenantEntity
{
    public Guid SubcaseDefinitionId { get; set; }
    public SubcaseDefinition SubcaseDefinition { get; set; } = null!;
    public Guid RequiredFileId { get; set; }
    public RequiredFile RequiredFile { get; set; } = null!;
}
