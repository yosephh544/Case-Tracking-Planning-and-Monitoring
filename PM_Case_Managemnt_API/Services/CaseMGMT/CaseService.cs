using PM_Case_Managemnt_API.Services.Sms;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Storage;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// Case registration and browsing. Registration copies the case type's subcase definitions into
// per-case stages, so staff never enter subcases by hand.
public sealed class CaseService(
    AppDbContext db,
    ICurrentUser currentUser,
    CaseTypeAdministrationService caseTypes,
    CaseQueueService queue,
    FileStorage storage,
    SmsNotifier sms,
    CaseAssignmentService assignment)
{
    // Cases the caller may see: registered in their home/role units or a unit below them,
    // or worked by one of those units, or assigned to them personally.
    public async Task<PagedResult<CaseListItemDto>> ListAsync(CaseQuery query, CancellationToken ct)
    {
        var cases = await VisibleCasesAsync(ct);

        if (query.Status is { } status)
            cases = cases.Where(c => c.Status == status);
        if (query.Source is { } source)
            cases = cases.Where(c => c.Source == source);
        if (query.Group is { } group)
        {
            var inGroup = StatusesOf(group);
            cases = cases.Where(c => inGroup.Contains(c.Status));
        }
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            cases = cases.Where(c =>
                c.CaseNumber.Contains(term) ||
                c.Title.Contains(term) ||
                (c.Client != null && c.Client.FullName.Contains(term)));
        }

        return await cases
            .OrderByDescending(c => c.CreatedAt)
            .ThenByDescending(c => c.Id)
            .Select(c => new CaseListItemDto(
                c.Id,
                c.CaseNumber,
                c.Title,
                c.Source,
                c.Status,
                c.Client != null ? c.Client.FullName : null,
                c.CreatedAt,
                c.DueAt,
                c.ServiceArea != null ? c.ServiceArea.Name : null))
            .ToPagedResultAsync(query, ct);
    }

    public async Task<CaseSummaryDto> GetSummaryAsync(CancellationToken ct)
    {
        var cases = await VisibleCasesAsync(ct);
        var counts = await cases
            .GroupBy(c => c.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        int CountOf(params CaseStatus[] statuses) =>
            counts.Where(x => statuses.Contains(x.Status)).Sum(x => x.Count);

        var total = counts.Sum(x => x.Count);
        var open = CountOf(StatusesOf(CaseStatusGroup.Open));
        var pendingClient = CountOf(StatusesOf(CaseStatusGroup.PendingClient));
        var resolved = CountOf(StatusesOf(CaseStatusGroup.Resolved));
        return new CaseSummaryDto(total, open, pendingClient, resolved);
    }

    private static CaseStatus[] StatusesOf(CaseStatusGroup group) => group switch
    {
        CaseStatusGroup.Open => [CaseStatus.Submitted, CaseStatus.InProgress],
        CaseStatusGroup.PendingClient => [CaseStatus.PendingClient],
        _ => [CaseStatus.Approved, CaseStatus.Rejected, CaseStatus.Completed, CaseStatus.Closed],
    };

    public async Task<CaseDetailDto> GetAsync(Guid id, CancellationToken ct)
    {
        var visible = await VisibleCasesAsync(ct);
        var detail = await visible
            .Where(c => c.Id == id)
            .Select(c => new
            {
                c.Id, c.CaseNumber, c.Title, c.Source, c.Status,
                ClientName = c.Client != null ? c.Client.FullName : null,
                ClientNationalId = c.Client != null ? c.Client.NationalId : null,
                ClientPhoneNumber = c.Client != null ? c.Client.PhoneNumber : null,
                ClientLanguage = c.Client != null ? c.Client.Language : (Language?)null,
                c.CreatedAt, c.UpdatedAt, c.DueAt,
                CaseTypeName = c.CaseType != null ? c.CaseType.Name : null,
                OrgUnitName = c.OrgUnit != null ? c.OrgUnit.Name : null,
                c.CaseTypeId,
                c.ServiceAreaId,
                c.ClosedAt,
                c.ClosedByUserName,
                c.RowVersion,
            })
            .FirstOrDefaultAsync(ct)
            ?? throw new AppException("Case not found.", StatusCodes.Status404NotFound);

        var actionable = currentUser.HasPermission(Permissions.CaseDecide)
            ? (await (await queue.ScopeAsync(ct)).Where(s => s.CaseRecordId == id).Select(s => s.Id).ToListAsync(ct)).ToHashSet()
            : [];
        var subcaseRows = await db.CaseSubcases.AsNoTracking()
            .Where(s => s.CaseRecordId == id)
            .OrderBy(s => s.Order).ThenBy(s => s.Name)
            .Select(s => new
            {
                s.Id, s.Name, s.Order, s.ExecutionMode, s.OrgUnitType,
                OrgUnitName = s.OrgUnit != null ? s.OrgUnit.Name : null,
                ServiceAreaName = s.ServiceArea != null ? s.ServiceArea.Name : null,
                s.Status, s.SlaMinutes, s.StartedAt, s.CompletedAt, s.WaitingMinutes, s.WaitingSince, s.AssignedUserName, s.AssignedUserId, s.AssignedAt, s.RowVersion,
            })
            .ToListAsync(ct);
        var canReassign = currentUser.HasPermission(Permissions.CaseReassign);
        var subcases = subcaseRows.Select(s => new CaseSubcaseDto(
                s.Id, s.Name, s.Order, s.ExecutionMode, s.OrgUnitType, s.OrgUnitName, s.ServiceAreaName, s.Status, s.SlaMinutes,
                s.StartedAt, s.CompletedAt, s.WaitingMinutes, s.WaitingSince, s.AssignedUserName,
                s.AssignedUserId, s.AssignedAt,
                canReassign && s.Status is SubcaseStatus.Open or SubcaseStatus.InProgress or SubcaseStatus.Returned,
                actionable.Contains(s.Id) ? CaseWorkflowService.AllowedActions(s.Status) : [],
                s.RowVersion))
            .ToList();

        var history = await db.CaseSubcaseActions.AsNoTracking()
            .Where(a => a.CaseRecordId == id)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new CaseHistoryItemDto(a.Id, a.CaseSubcase.Name, a.Action, a.ToStatus, a.Note, a.UserName, a.CreatedAt))
            .ToListAsync(ct);

        var attachments = await db.CaseAttachments.AsNoTracking()
            .Where(a => a.CaseRecordId == id)
            .OrderBy(a => a.CreatedAt)
            .Select(a => new CaseAttachmentDto(
                a.Id, a.FileName, a.ContentType, a.SizeBytes, a.RequiredFileId,
                a.RequiredFile != null ? a.RequiredFile.Name : null, a.CreatedAt))
            .ToListAsync(ct);

        var location = detail.ServiceAreaId is { } areaId
            ? new ServiceAreaTree(await db.ServiceAreas.AsNoTracking().ToListAsync(ct)).Label(areaId)
            : null;

        var slots = await DocumentSlotsAsync(id, detail.CaseTypeId, ct);
        var documents = slots.Values
            .OrderByDescending(x => x.RequiredAtRegistration).ThenBy(x => x.File.Name)
            .Select(x => new CaseDocumentSlotDto(
                x.File.Id, x.File.Name, x.File.FileType, x.File.IsRequired, x.RequiredAtRegistration, x.File.MaxSizeMb, x.Stages,
                attachments.LastOrDefault(a => a.RequiredFileId == x.File.Id)))
            .ToList();

        return new CaseDetailDto(
            detail.Id, detail.CaseNumber, detail.Title, detail.Source, detail.Status,
            detail.ClientName, detail.ClientNationalId, detail.ClientPhoneNumber, detail.ClientLanguage,
            detail.CreatedAt, detail.UpdatedAt, detail.DueAt, detail.CaseTypeName, detail.OrgUnitName, location,
            subcases, attachments, documents, history, CanUploadDocuments(detail.Status),
            currentUser.HasPermission(Permissions.CaseCreate) && CanEditApplicant(detail.Status),
            CanCloseCase() && detail.Status == CaseStatus.Approved,
            detail.ClosedAt, detail.ClosedByUserName,
            storage.MaxFileBytes, detail.RowVersion);
    }

    // Fixes a mistyped applicant. The applicant is keyed by national ID, so a changed ID links the case
    // to that person (creating them if new) rather than renaming the old record's ID.
    public async Task<CaseDetailDto> UpdateApplicantAsync(Guid id, UpdateCaseApplicantRequest request, CancellationToken ct)
    {
        var record = await db.Cases.FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new AppException("Case not found.", StatusCodes.Status404NotFound);
        db.ExpectVersion(record, request.RowVersion);
        if (!CanEditApplicant(record.Status))
            throw new AppException("The applicant can only be changed while the case is active.", StatusCodes.Status409Conflict);

        var applicant = ReadApplicant(request.NationalId, request.FullName, request.PhoneNumber);
        if (applicant is { } a)
        {
            record.Client = await UpsertClientAsync(a.NationalId, a.FullName, a.PhoneNumber, request.Language, ct);
        }
        else
        {
            if (record.Source == CaseSource.External)
                throw new AppException("Applicant details are required for an external case.");
            record.ClientId = null;
            record.Client = null;
        }
        record.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    // Closes an approved case once the service is delivered: status Completed, and the applicant is told.
    public async Task<CaseDetailDto> CloseAsync(Guid id, CloseCaseRequest request, CancellationToken ct)
    {
        if (!CanCloseCase())
            throw new AppException("You do not have permission to close cases.", StatusCodes.Status403Forbidden);
        var record = await db.Cases.FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new AppException("Case not found.", StatusCodes.Status404NotFound);
        db.ExpectVersion(record, request.RowVersion);
        if (record.Status != CaseStatus.Approved)
            throw new AppException("Only an approved case can be closed. Reload the case.", StatusCodes.Status409Conflict);

        record.Status = CaseStatus.Completed;
        record.ClosedAt = DateTime.UtcNow;
        record.ClosedByUserName = currentUser.UserId is { } userId
            ? await db.Users.AsNoTracking().Where(u => u.Id == userId).Select(u => u.FullName).FirstOrDefaultAsync(ct)
            : null;
        await sms.QueueAsync(record, SmsCatalog.Completed, null, ct);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    // The front desk (registrars) or the handlers who worked the case may close it.
    private bool CanCloseCase() =>
        currentUser.HasPermission(Permissions.CaseCreate) || currentUser.HasPermission(Permissions.CaseDecide);

    private static bool CanEditApplicant(CaseStatus status) =>
        status is CaseStatus.Submitted or CaseStatus.InProgress or CaseStatus.PendingClient;

    // Uploads (or replaces) the file for one prerequisite of an existing case, typically a document
    // a later subcase needs that the applicant did not bring at registration.
    public async Task<CaseAttachmentDto> UploadDocumentAsync(Guid caseId, Guid requiredFileId, IFormFile? file, CancellationToken ct)
    {
        if (!currentUser.HasPermission(Permissions.CaseCreate) && !currentUser.HasPermission(Permissions.CaseDecide))
            throw new AppException("You do not have permission to upload case documents.", StatusCodes.Status403Forbidden);
        if (file is null)
            throw new AppException("Choose a file to upload.");

        var record = await db.Cases.FirstOrDefaultAsync(c => c.Id == caseId, ct)
            ?? throw new AppException("Case not found.", StatusCodes.Status404NotFound);
        if (!CanUploadDocuments(record.Status))
            throw new AppException("Documents cannot be added to a closed case.", StatusCodes.Status409Conflict);

        var slots = await DocumentSlotsAsync(caseId, record.CaseTypeId, ct);
        if (!slots.TryGetValue(requiredFileId, out var slot))
            throw new AppException("This case does not need that document.");
        var contentType = await storage.ValidateAsync(file, slot.File.FileType, slot.File.MaxSizeMb, slot.File.Name, ct);

        var previous = await db.CaseAttachments
            .Where(a => a.CaseRecordId == caseId && a.RequiredFileId == requiredFileId)
            .ToListAsync(ct);
        var key = await storage.SaveAsync(file, record.TenantId, caseId, ct);
        var attachment = new CaseAttachment
        {
            CaseRecordId = caseId,
            RequiredFileId = requiredFileId,
            FileName = SafeFileName(file.FileName),
            ContentType = contentType,
            SizeBytes = file.Length,
            StorageKey = key,
            UploadedByUserId = currentUser.UserId,
        };
        try
        {
            db.CaseAttachments.RemoveRange(previous);
            db.CaseAttachments.Add(attachment);
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            storage.TryDelete(key);
            throw;
        }
        // Old bytes go only once the new row is committed.
        foreach (var old in previous) storage.TryDelete(old.StorageKey);

        return new CaseAttachmentDto(attachment.Id, attachment.FileName, attachment.ContentType, attachment.SizeBytes, requiredFileId, slot.File.Name, attachment.CreatedAt);
    }

    private static bool CanUploadDocuments(CaseStatus status) =>
        status is not (CaseStatus.Closed or CaseStatus.Completed or CaseStatus.Rejected);

    // The case type's own prerequisites plus those of the stages this case actually has.
    private async Task<Dictionary<Guid, (RequiredFile File, bool RequiredAtRegistration, List<string> Stages)>> DocumentSlotsAsync(
        Guid caseId, Guid? caseTypeId, CancellationToken ct)
    {
        var slots = new Dictionary<Guid, (RequiredFile File, bool RequiredAtRegistration, List<string> Stages)>();
        if (caseTypeId is { } typeId)
        {
            var caseLevel = await db.CaseTypeRequiredFiles.AsNoTracking()
                .Where(l => l.CaseTypeId == typeId).Select(l => l.RequiredFile).ToListAsync(ct);
            foreach (var f in caseLevel) slots[f.Id] = (f, f.IsRequired, []);
        }

        var stageLevel = await (
                from s in db.CaseSubcases.AsNoTracking()
                where s.CaseRecordId == caseId && s.SubcaseDefinitionId != null
                join l in db.SubcaseDefinitionRequiredFiles.AsNoTracking() on s.SubcaseDefinitionId equals l.SubcaseDefinitionId
                orderby s.Order, s.Name
                select new { s.Name, l.RequiredFile })
            .ToListAsync(ct);
        foreach (var x in stageLevel)
        {
            if (!slots.TryGetValue(x.RequiredFile.Id, out var slot))
                slots[x.RequiredFile.Id] = slot = (x.RequiredFile, false, []);
            if (!slot.Stages.Contains(x.Name)) slot.Stages.Add(x.Name);
        }
        return slots;
    }

    public async Task<(Stream Content, string ContentType, string FileName)> OpenAttachmentAsync(Guid caseId, Guid attachmentId, CancellationToken ct)
    {
        var a = await db.CaseAttachments.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == attachmentId && x.CaseRecordId == caseId, ct)
            ?? throw new AppException("Document not found.", StatusCodes.Status404NotFound);
        try
        {
            return (storage.OpenRead(a.StorageKey), a.ContentType, a.FileName);
        }
        catch (Exception e) when (e is FileNotFoundException or DirectoryNotFoundException)
        {
            throw new AppException("The stored file is missing.", StatusCodes.Status404NotFound);
        }
    }

    public async Task<CaseIntakeCatalogDto> GetIntakeCatalogAsync(CancellationToken ct)
    {
        var catalog = await caseTypes.ListAsync(ct);
        var active = catalog.Items.Where(t => t.IsActive).ToList();
        var typeIds = active.Select(t => t.Id).ToArray();

        var definitions = await db.SubcaseDefinitions.AsNoTracking()
            .Where(s => typeIds.Contains(s.CaseTypeId) && s.IsActive)
            .OrderBy(s => s.Order).ThenBy(s => s.Name)
            .ToListAsync(ct);
        var defIds = definitions.Select(s => s.Id).ToArray();
        var filesByDef = (await db.SubcaseDefinitionRequiredFiles.AsNoTracking()
                .Where(l => defIds.Contains(l.SubcaseDefinitionId))
                .OrderBy(l => l.RequiredFile.Name)
                .Select(l => new { l.SubcaseDefinitionId, File = new RequiredFileDto(l.RequiredFile.Id, l.RequiredFile.Name, l.RequiredFile.FileType, l.RequiredFile.IsRequired, l.RequiredFile.MaxSizeMb, l.RequiredFile.RowVersion) })
                .ToListAsync(ct))
            .ToLookup(x => x.SubcaseDefinitionId, x => x.File);

        var units = await db.OrgUnits.AsNoTracking().ToListAsync(ct);
        var unitsById = units.ToDictionary(u => u.Id);

        // Branch units route by the applicant's area, so intake asks for it whenever a stage is a Branch.
        bool StageNeedsLocation(Guid? configuredId, OrgUnitType type) => type == OrgUnitType.Branch;

        var items = active.Select(t =>
        {
            var stages = t.HasSubcases
                ? definitions.Where(d => d.CaseTypeId == t.Id).ToList()
                : [];
            var requiresLocation = t.HasSubcases
                ? stages.Any(d => StageNeedsLocation(d.OrgUnitId, d.OrgUnitType))
                : StageNeedsLocation(null, t.OrgUnitType!.Value);
            return new IntakeCaseTypeDto(
                t.Id, t.Name, t.Code, t.HasSubcases, t.OrgUnitType, t.TotalSlaMinutes, t.SampleCaseNumber, storage.MaxFileBytes,
                t.CustomerObligations, t.RequiredFiles,
                t.HasSubcases
                    ? stages
                        .Select(d => new IntakeSubcaseDto(d.Name, d.Order, d.ExecutionMode, d.OrgUnitType, d.SlaMinutes, d.FeeAmount, filesByDef[d.Id].ToArray()))
                        .ToArray()
                    : [],
                requiresLocation);
        }).ToList();

        var areas = new ServiceAreaTree(await db.ServiceAreas.AsNoTracking().ToListAsync(ct));
        var unitNames = units.ToDictionary(u => u.Id, u => u.Name);
        var locations = areas.All
            .Where(a => areas.IsSelectable(a.Id))
            .Select(a => new IntakeLocationDto(
                a.Id, a.ParentId, a.Name, areas.Label(a.Id),
                areas.ServingUnitId(a.Id) is { } unitId ? unitNames.GetValueOrDefault(unitId) : null))
            .ToList();
        return new CaseIntakeCatalogDto(catalog.ActiveBudgetYearName, items, locations);
    }

    public async Task<CreatedCaseDto> CreateAsync(CreateCaseForm form, IFormFileCollection files, CancellationToken ct)
    {
        var applicant = ReadApplicant(form);
        if (form.Source == CaseSource.External && applicant is null)
            throw new AppException("Applicant details are required for an external case.");
        var uploads = await ValidateUploadsAsync(form.CaseTypeId!.Value, files, ct);
        var tenantId = currentUser.TenantId
            ?? throw new AppException("No organization is selected.", StatusCodes.Status403Forbidden);

        // Two registrars can race for the same sequence number; the loser retries with the next one.
        const int attempts = 3;
        for (var attempt = 1; ; attempt++)
        {
            var saved = new List<string>();
            try
            {
                var strategy = db.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    await using var tx = await db.Database.BeginTransactionAsync(ct);
                    var (created, record) = await RegisterAsync(form, applicant, ct);
                    await sms.QueueAsync(record, SmsCatalog.Submitted, null, ct);
                    foreach (var (requiredFileId, file, contentType) in uploads)
                    {
                        var key = await storage.SaveAsync(file, tenantId, record.Id, ct);
                        saved.Add(key);
                        record.Attachments.Add(new CaseAttachment
                        {
                            RequiredFileId = requiredFileId,
                            FileName = SafeFileName(file.FileName),
                            ContentType = contentType,
                            SizeBytes = file.Length,
                            StorageKey = key,
                            UploadedByUserId = currentUser.UserId,
                        });
                    }
                    await db.SaveChangesAsync(ct);
                    await tx.CommitAsync(ct);
                    saved.Clear();
                    return created;
                });
            }
            catch (DbUpdateException) when (attempt < attempts)
            {
                db.ChangeTracker.Clear();
            }
            finally
            {
                // Anything still listed here belongs to a registration that did not commit.
                foreach (var key in saved) storage.TryDelete(key);
            }
        }
    }

    // Case-level prerequisites marked required need a file now; everything else may come later.
    private async Task<List<(Guid RequiredFileId, IFormFile File, string ContentType)>> ValidateUploadsAsync(
        Guid caseTypeId, IFormFileCollection files, CancellationToken ct)
    {
        var caseLevel = await db.CaseTypeRequiredFiles.AsNoTracking()
            .Where(l => l.CaseTypeId == caseTypeId)
            .Select(l => l.RequiredFile)
            .ToListAsync(ct);
        var stageLevel = await db.SubcaseDefinitionRequiredFiles.AsNoTracking()
            .Where(l => l.SubcaseDefinition.CaseTypeId == caseTypeId && l.SubcaseDefinition.IsActive)
            .Select(l => l.RequiredFile)
            .ToListAsync(ct);
        var allowed = caseLevel.Concat(stageLevel).DistinctBy(f => f.Id).ToDictionary(f => f.Id);

        var result = new List<(Guid, IFormFile, string)>();
        foreach (var group in files.GroupBy(f => f.Name))
        {
            if (!Guid.TryParse(group.Key, out var id) || !allowed.TryGetValue(id, out var required))
                throw new AppException("A document was sent for a prerequisite this case does not have.");
            if (group.Count() > 1)
                throw new AppException($"{required.Name}: upload only one file.");
            var file = group.Single();
            var contentType = await storage.ValidateAsync(file, required.FileType, required.MaxSizeMb, required.Name, ct);
            result.Add((id, file, contentType));
        }

        var missing = caseLevel.Where(f => f.IsRequired && result.All(r => r.Item1 != f.Id)).Select(f => f.Name).OrderBy(n => n).ToList();
        if (missing.Count > 0)
            throw new AppException($"Attach the required documents: {string.Join(", ", missing)}.");
        return result;
    }

    private static (string NationalId, string FullName, string PhoneNumber)? ReadApplicant(CreateCaseForm form) =>
        ReadApplicant(form.NationalId, form.FullName, form.PhoneNumber);

    private static (string NationalId, string FullName, string PhoneNumber)? ReadApplicant(
        string? rawNationalId, string? rawFullName, string? rawPhone)
    {
        var nationalId = rawNationalId?.Trim() ?? "";
        var fullName = rawFullName?.Trim() ?? "";
        var phone = rawPhone?.Trim() ?? "";
        if (nationalId.Length == 0 && fullName.Length == 0 && phone.Length == 0) return null;
        if (nationalId.Length == 0 || fullName.Length == 0 || phone.Length == 0)
            throw new AppException("Enter the applicant's full name, national ID and phone number.");
        fullName = string.Join(' ', fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries));
        if (!ApplicantRules.IsPersonName(fullName))
            throw new AppException("Enter the applicant's full name: at least a given name and father's name, letters only.");
        if (!ApplicantRules.IsIdNumber(nationalId))
            throw new AppException($"National ID must be 4 to {ApplicantRules.IdMaxLength} letters or digits (\"/\" and \"-\" allowed).");
        var mobile = ApplicantRules.NormalizeMobile(phone)
            ?? throw new AppException("Enter an Ethiopian mobile number, e.g. 0911000000.");
        return (nationalId, fullName, mobile);
    }

    private static string SafeFileName(string raw)
    {
        var name = Path.GetFileName(raw.Replace('\\', '/')).Trim();
        name = new string(name.Where(c => !char.IsControl(c)).ToArray());
        if (name.Length == 0) name = "document";
        return name.Length <= 255 ? name : name[^255..];
    }

    private async Task<(CreatedCaseDto, CaseRecord)> RegisterAsync(
        CreateCaseForm request, (string NationalId, string FullName, string PhoneNumber)? applicant, CancellationToken ct)
    {
        var caseType = await db.CaseTypes.FirstOrDefaultAsync(t => t.Id == request.CaseTypeId && t.IsActive, ct)
            ?? throw new AppException("Select an active case type.", StatusCodes.Status404NotFound);

        var definitions = caseType.HasSubcases
            ? await db.SubcaseDefinitions.AsNoTracking()
                .Where(s => s.CaseTypeId == caseType.Id && s.IsActive)
                .OrderBy(s => s.Order).ThenBy(s => s.Name)
                .ToListAsync(ct)
            : [];
        if (caseType.HasSubcases && definitions.Count == 0)
            throw new AppException($"{caseType.Name} has no active subcases configured yet.", StatusCodes.Status409Conflict);
        if (!caseType.HasSubcases && caseType.OrgUnitType is null)
            throw new AppException($"{caseType.Name} has no handling unit configured yet.", StatusCodes.Status409Conflict);

        var userId = currentUser.UserId;
        var homeUnit = userId is null ? null : await db.Users.AsNoTracking()
            .Where(u => u.Id == userId).Select(u => u.OrgUnit).FirstOrDefaultAsync(ct);
        var units = await db.OrgUnits.AsNoTracking().ToListAsync(ct);
        var unitsById = units.ToDictionary(u => u.Id);

        // The applicant's service area decides which branch works the case. Without one (internal
        // requests before any areas are configured) the registrar's own unit does.
        var areas = new ServiceAreaTree(await db.ServiceAreas.AsNoTracking().ToListAsync(ct));
        OrgUnit? servingUnit = null;
        if (request.ServiceAreaId is { } areaId)
        {
            if (!areas.IsSelectable(areaId))
                throw new AppException("The selected location is not active. Select another location.");
            if (areas.ServingUnitId(areaId) is not { } servingId || !unitsById.TryGetValue(servingId, out servingUnit))
                throw new AppException("The selected location has no branch assigned yet. Ask an administrator to assign one.");
        }

        bool StageNeedsLocation(Guid? configuredId, OrgUnitType type) => type == OrgUnitType.Branch;

        var requiresLocation = caseType.HasSubcases
            ? definitions.Any(d => StageNeedsLocation(d.OrgUnitId, d.OrgUnitType))
            : StageNeedsLocation(caseType.OrgUnitId, caseType.OrgUnitType!.Value);
        if (request.ServiceAreaId is null &&
            (requiresLocation || (request.Source == CaseSource.External && areas.All.Any(a => areas.IsSelectable(a.Id)))))
            throw new AppException("Select the branch or service area the case belongs to.");

        var anchor = servingUnit ?? homeUnit;

        var caseNumber = await caseTypes.ReserveCaseNumberAsync(caseType, ct);
        var record = new CaseRecord
        {
            CaseNumber = caseNumber,
            CaseTypeId = caseType.Id,
            Title = caseType.Name,
            Source = request.Source,
            Status = CaseStatus.Submitted,
            OrgUnitId = homeUnit?.Id,
            RegisteredByUserId = userId,
            ServiceAreaId = request.ServiceAreaId,
        };
        if (applicant is { } a)
            record.Client = await UpsertClientAsync(a.NationalId, a.FullName, a.PhoneNumber, request.Language, ct);

        // A case type without subcases still gets one stage, so every case is worked the same way.
        var stages = caseType.HasSubcases
            ? definitions.Select(d => new CaseSubcase
            {
                SubcaseDefinitionId = d.Id,
                Name = d.Name,
                Order = d.Order,
                ExecutionMode = d.ExecutionMode,
                OrgUnitType = d.OrgUnitType,
                OrgUnitId = d.OrgUnitId,
                RoleId = d.RoleId,
                SlaMinutes = d.SlaMinutes,
                FeeAmount = d.FeeAmount ?? 0,
            }).ToList()
            : [new CaseSubcase
            {
                Name = caseType.Name,
                Order = 1,
                ExecutionMode = ExecutionMode.Sequential,
                OrgUnitType = caseType.OrgUnitType!.Value,
                OrgUnitId = caseType.OrgUnitId,
                SlaMinutes = caseType.SlaMinutes,
            }];

        // A stage keeps the exact unit its configuration names, while that unit still has the stage's type
        // and either serves the whole organization or covers the applicant's branch; otherwise the unit is
        // found from the org tree, starting at the unit serving the applicant's location.
        var firstOrder = stages.Min(s => s.Order);
        foreach (var stage in stages)
        {
            var configured = stage.OrgUnitId is { } unitId && unitsById.TryGetValue(unitId, out var unit) && unit.UnitType == stage.OrgUnitType
                && (unit.UnitType != OrgUnitType.Branch || servingUnit is null
                    || servingUnit.Id == unit.Id
                    || servingUnit.Path.StartsWith(unit.Path, StringComparison.Ordinal))
                ? unit
                : null;
            stage.OrgUnitId = (configured ?? ResolveUnit(stage.OrgUnitType, anchor, units))?.Id;
            // Branch-based units only receive work from the branch their staff are assigned to.
            stage.ServiceAreaId = request.ServiceAreaId;
            // The first step opens for its unit; its clock starts only when an employee takes it (Start).
            if (stage.Order == firstOrder) stage.Status = SubcaseStatus.Open;
        }
        record.Subcases = stages;
        // No due date yet: it is projected once work is assigned (see CaseWorkflowService).

        db.Cases.Add(record);
        // The first step goes straight to the least busy employee of its unit.
        await assignment.AssignAsync(stages.Where(st => st.Status == SubcaseStatus.Open), ct);
        return (new CreatedCaseDto(record.Id, record.CaseNumber), record);
    }

    private async Task<Client> UpsertClientAsync(
        string nationalId, string fullName, string phone, Language language, CancellationToken ct)
    {
        var client = await db.Clients.FirstOrDefaultAsync(c => c.NationalId == nationalId, ct);
        if (client is null)
        {
            client = new Client { NationalId = nationalId, FullName = fullName, PhoneNumber = phone, Language = language };
            db.Clients.Add(client);
        }
        else
        {
            client.FullName = fullName;
            client.PhoneNumber = phone;
            client.Language = language;
        }
        return client;
    }

    // Cases the caller can see: registered by their home unit or a unit below it, or by one of
    // their role units, worked by any of those units, or assigned to them personally.
    private async Task<IQueryable<CaseRecord>> VisibleCasesAsync(CancellationToken ct)
    {
        var userId = currentUser.UserId;
        IQueryable<CaseRecord> none = db.Cases.AsNoTracking().Where(_ => false);
        if (userId is null) return none;

        var homeUnitId = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId).Select(u => (Guid?)u.OrgUnitId).SingleOrDefaultAsync(ct);
        var roleUnitIds = await db.UserRoles.AsNoTracking()
            .Where(r => r.UserId == userId).Select(r => r.OrgUnitId).Distinct().ToListAsync(ct);
        var seedIds = roleUnitIds.Concat(homeUnitId is { } homeId ? [homeId] : []).Distinct().ToArray();
        if (seedIds.Length == 0) return none;

        var units = await db.OrgUnits.AsNoTracking().Select(u => new { u.Id, u.Path }).ToListAsync(ct);
        var paths = units.Where(u => seedIds.Contains(u.Id)).Select(u => u.Path).ToArray();
        if (paths.Length == 0) return none;
        var scopeIds = units
            .Where(u => paths.Any(p => u.Path.StartsWith(p, StringComparison.Ordinal)))
            .Select(u => u.Id)
            .ToArray();

        return db.Cases.AsNoTracking().Where(c =>
            (c.OrgUnitId != null && scopeIds.Contains(c.OrgUnitId.Value)) ||
            c.Subcases.Any(s =>
                (s.OrgUnitId != null && scopeIds.Contains(s.OrgUnitId.Value)) ||
                s.AssignedUserId == userId));
    }

    // Picks the unit that handles a stage: the nearest unit of the required type at or above the starting
    // unit (the one serving the applicant's location, else the registrar's), else the only such unit below
    // it. It never reaches outside the starting branch, so work cannot leak to another branch's staff;
    // null leaves the stage unassigned for a supervisor to route.
    private static OrgUnit? ResolveUnit(OrgUnitType type, OrgUnit? start, IReadOnlyList<OrgUnit> units)
    {
        if (start is not null)
        {
            var byId = units.ToDictionary(u => u.Id);
            var lineage = start.Path.Split('/', StringSplitOptions.RemoveEmptyEntries)
                .Select(seg => Guid.TryParse(seg, out var g) ? g : Guid.Empty)
                .Reverse();
            foreach (var id in lineage)
                if (byId.TryGetValue(id, out var unit) && unit.UnitType == type)
                    return unit;

            var below = units.Where(u => u.UnitType == type && u.Path.StartsWith(start.Path, StringComparison.Ordinal)).Take(2).ToList();
            return below.Count == 1 ? below[0] : null;
        }

        var centralized = units.Where(u => u.UnitType == type && type != OrgUnitType.Branch).Take(2).ToList();
        return centralized.Count == 1 ? centralized[0] : null;
    }
}
