using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Globalization;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

public sealed class PublicCaseService(
    AppDbContext db,
    PublicServiceCatalogService catalog,
    IPresignedUploadProvider uploadProvider)
{
    public async Task<PublicCaseCreatedDto> CreateCaseAsync(
        PublicCaseCreateRequest request,
        string? idempotencyKey,
        Guid? tenantId,
        CancellationToken ct)
    {
        var key = idempotencyKey?.Trim();
        if (string.IsNullOrEmpty(key) || key.Length > 128)
            throw new AppException("A valid Idempotency-Key header is required.");
        if (request.AttachmentIds is null)
            throw new AppException("Attachment references are invalid.");

        var tenant = await catalog.FindActiveTenantAsync(request.TenantCode.Trim(), ct);
        if (tenant is null || tenantId is not null && tenant.Id != tenantId)
            throw new AppException("The selected service is unavailable.", StatusCodes.Status404NotFound);

        var requestHash = HashRequest(request);
        var previous = await FindIdempotencyRecordAsync(tenant.Id, key, ct);
        if (previous is not null)
            return await ResolveIdempotentRequestAsync(previous, requestHash, tenant.Id, ct);

        var (activeTenant, definition) = await catalog.GetActiveServiceAsync(
            request.TenantCode.Trim(), request.ServiceCode.Trim(), request.ServiceVersion, ct);
        if (activeTenant.Id != tenant.Id)
            throw new AppException("The selected service is unavailable.", StatusCodes.Status404NotFound);

        PublicJsonSchemaValidator.ValidateSubmission(definition.FormSchemaJson, request.Fields);
        var requirements = PublicServiceCatalogService.ParseDocumentRequirements(definition.DocumentRequirementsJson, true);
        var attachments = await ValidateAttachmentsAsync(
            tenant.Id, request.AttachmentIds, requirements, expectedCaseId: null, ct);

        // An application is served by the branch/area the applicant picks; without one it cannot be routed.
        var areas = new ServiceAreaTree(await db.ServiceAreas.IgnoreQueryFilters().AsNoTracking()
            .Where(a => a.TenantId == tenant.Id).ToListAsync(ct));
        OrgUnit? servingUnit = null;
        if (request.ServiceAreaId is { } areaId)
        {
            if (!areas.IsSelectable(areaId))
                throw new AppException("The selected location is not active. Select another location.");
            if (areas.ServingUnitId(areaId) is not { } servingUnitId)
                throw new AppException("The selected location has no branch assigned yet.");
            servingUnit = await db.OrgUnits.IgnoreQueryFilters().AsNoTracking()
                .SingleOrDefaultAsync(u => u.Id == servingUnitId, ct)
                ?? throw new AppException("The branch serving that location was not found.", StatusCodes.Status503ServiceUnavailable);
        }
        else if (areas.All.Any(a => areas.IsSelectable(a.Id)))
        {
            throw new AppException("Select the branch or service area you live in.");
        }

        var newClient = false;
        var client = await db.Clients.IgnoreQueryFilters().SingleOrDefaultAsync(
            x => x.TenantId == tenant.Id && x.NationalId == request.NationalId.Trim().ToUpperInvariant(), ct);
        if (client is null)
        {
            client = new Client
            {
                TenantId = tenant.Id,
                NationalId = request.NationalId.Trim().ToUpperInvariant(),
                FullName = request.FullName.Trim(),
                PhoneNumber = request.PhoneNumber.Trim()
            };
            newClient = true;
        }

        for (var attempt = 0; attempt < 2; attempt++)
        {
            var caseRecord = CreateCaseRecord(activeTenant.Id, definition, client, request.Fields, request.ServiceAreaId, servingUnit);
            foreach (var attachment in attachments)
            {
                attachment.CaseRecord = caseRecord;
                attachment.CaseRecordId = caseRecord.Id;
            }

            var record = new PublicIdempotencyRecord
            {
                TenantId = tenant.Id,
                Key = key,
                RequestHash = requestHash,
                CaseRecord = caseRecord,
                CaseNumber = caseRecord.CaseNumber
            };
            db.Cases.Add(caseRecord);
            db.PublicIdempotencyRecords.Add(record);
            db.CaseEvents.Add(new CaseEvent
            {
                TenantId = tenant.Id,
                CaseRecord = caseRecord,
                EventType = "Submitted",
                Message = "Application received.",
                IsPublic = true
            });
            db.OutboxEvents.Add(new OutboxEvent
            {
                TenantId = tenant.Id,
                EventType = "case.submitted",
                PayloadJson = JsonSerializer.Serialize(new { caseRecord.Id, caseRecord.CaseNumber, definition.PublicName })
            });

            try
            {
                await db.SaveChangesAsync(ct);
                return ToCreatedDto(caseRecord);
            }
            catch (DbUpdateException)
            {
                db.ChangeTracker.Clear();
                previous = await FindIdempotencyRecordAsync(tenant.Id, key, ct);
                if (previous is not null)
                    return await ResolveIdempotentRequestAsync(previous, requestHash, tenant.Id, ct);

                if (attempt == 0 && newClient)
                {
                    var concurrentClient = await db.Clients.IgnoreQueryFilters().SingleOrDefaultAsync(
                        x => x.TenantId == tenant.Id && x.NationalId == request.NationalId.Trim().ToUpperInvariant(), ct);
                    if (concurrentClient is not null)
                    {
                        client = concurrentClient;
                        newClient = false;
                        continue;
                    }
                }

                throw;
            }
        }

        throw new InvalidOperationException("The case could not be created.");
    }

    public async Task<PublicCaseTrackDto> GetTrackAsync(
        Guid caseId,
        Guid tenantId,
        string tokenCaseNumber,
        string requestedCaseNumber,
        CancellationToken ct)
    {
        var caseRecord = await GetScopedCaseAsync(caseId, tenantId, tokenCaseNumber, requestedCaseNumber, ct);
        var definition = caseRecord.ServiceDefinition
            ?? throw new AppException("The public case configuration is unavailable.", StatusCodes.Status503ServiceUnavailable);
        var statusLabel = GetStatusLabel(definition.PublicStatusLabelsJson, caseRecord.Status);

        var timeline = await db.CaseEvents.IgnoreQueryFilters().AsNoTracking()
            .Where(x => x.TenantId == tenantId && x.CaseRecordId == caseRecord.Id && x.IsPublic)
            .OrderBy(x => x.OccurredAt)
            .Select(x => new PublicCaseEventDto(x.EventType, x.Message, x.OccurredAt))
            .ToListAsync(ct);

        IReadOnlyList<PublicCaseWorkflowStageDto> stages = caseRecord.WorkflowSnapshotId is null
            ? []
            : await db.CaseWorkflowStages.IgnoreQueryFilters().AsNoTracking()
                .Where(x => x.TenantId == tenantId && x.CaseWorkflowId == caseRecord.WorkflowSnapshotId && x.IsPublic)
                .OrderBy(x => x.SortOrder)
                .Select(x => new PublicCaseWorkflowStageDto(x.StageCode, x.Name, x.SortOrder, x.Status, x.StartedAt, x.CompletedAt))
                .ToListAsync(ct);

        var now = DateTime.UtcNow;
        var requests = await db.ClientUpdateRequests.IgnoreQueryFilters().AsNoTracking()
            .Where(x => x.TenantId == tenantId && x.CaseRecordId == caseRecord.Id &&
                x.Status == ClientUpdateRequestStatus.Active && (x.ExpiresAt == null || x.ExpiresAt > now))
            .OrderBy(x => x.CreatedAt)
            .ToListAsync(ct);
        var activeRequests = requests.Select(x =>
        {
            PublicJsonSchemaValidator.ValidateSchema(x.FieldsSchemaJson);
            _ = PublicServiceCatalogService.ParseDocumentRequirements(x.DocumentRequirementsJson, true);
            return new PublicUpdateRequestDto(
                x.Id,
                x.Title,
                x.Message,
                PublicServiceCatalogService.ParseJson(x.FieldsSchemaJson),
                PublicServiceCatalogService.ParseJson(x.DocumentRequirementsJson),
                x.ExpiresAt);
        }).ToArray();

        return new PublicCaseTrackDto(
            caseRecord.CaseNumber,
            caseRecord.Title,
            definition.ServiceCode,
            definition.Version,
            caseRecord.Status,
            statusLabel,
            caseRecord.CreatedAt,
            caseRecord.DueAt,
            timeline,
            stages,
            activeRequests);
    }

    public async Task<PublicCaseResponseDto> RespondAsync(
        Guid caseId,
        Guid tenantId,
        string tokenCaseNumber,
        string requestedCaseNumber,
        PublicCaseResponseRequest request,
        string? idempotencyKey,
        CancellationToken ct)
    {
        var caseRecord = await GetScopedCaseAsync(caseId, tenantId, tokenCaseNumber, requestedCaseNumber, ct, tracking: true);
        if (request.AttachmentIds is null)
            throw new AppException("Attachment references are invalid.");
        var key = idempotencyKey?.Trim();
        if (string.IsNullOrEmpty(key) || key.Length > 128)
            throw new AppException("A valid Idempotency-Key header is required.");
        var requestHash = HashResponseRequest(request);
        var previous = await FindResponseSubmissionAsync(caseRecord.Id, tenantId, request.RequestId, ct);
        if (previous is not null)
            return ResolveIdempotentResponse(previous, key, requestHash, caseRecord.CaseNumber);

        var updateRequest = await db.ClientUpdateRequests.IgnoreQueryFilters()
            .SingleOrDefaultAsync(x => x.Id == request.RequestId && x.TenantId == tenantId &&
                x.CaseRecordId == caseRecord.Id, ct);
        if (updateRequest is null)
            throw new AppException("The information request is unavailable.", StatusCodes.Status404NotFound);
        if (updateRequest.Status != ClientUpdateRequestStatus.Active ||
            updateRequest.ExpiresAt is { } expiresAt && expiresAt <= DateTime.UtcNow)
            throw new AppException("The information request is no longer active.", StatusCodes.Status409Conflict);

        PublicJsonSchemaValidator.ValidateSubmission(updateRequest.FieldsSchemaJson, request.Fields);
        var requirements = PublicServiceCatalogService.ParseDocumentRequirements(updateRequest.DocumentRequirementsJson, true);
        var attachments = await ValidateAttachmentsAsync(tenantId, request.AttachmentIds, requirements, caseRecord.Id, ct);

        var submittedAt = DateTime.UtcNow;
        var submission = new ClientUpdateSubmission
        {
            TenantId = tenantId,
            ClientUpdateRequest = updateRequest,
            IdempotencyKey = key,
            RequestHash = requestHash,
            SubmittedValuesJson = request.Fields.GetRawText(),
            SubmittedAt = submittedAt,
            Attachments = attachments
        };
        foreach (var attachment in attachments)
            attachment.ClientUpdateSubmission = submission;

        updateRequest.Status = ClientUpdateRequestStatus.Completed;
        updateRequest.CompletedAt = submittedAt;
        var hasOtherActiveRequests = await db.ClientUpdateRequests.IgnoreQueryFilters().AnyAsync(x =>
            x.TenantId == tenantId &&
            x.CaseRecordId == caseRecord.Id &&
            x.Id != updateRequest.Id &&
            x.Status == ClientUpdateRequestStatus.Active &&
            (x.ExpiresAt == null || x.ExpiresAt > submittedAt), ct);
        caseRecord.Status = hasOtherActiveRequests ? CaseStatus.PendingClient : CaseStatus.InProgress;
        submission.ResponseStatus = caseRecord.Status;

        db.ClientUpdateSubmissions.Add(submission);
        db.CaseEvents.Add(new CaseEvent
        {
            TenantId = tenantId,
            CaseRecord = caseRecord,
            EventType = "InformationReceived",
            Message = "Additional information received.",
            IsPublic = true,
            OccurredAt = submittedAt
        });
        db.OutboxEvents.Add(new OutboxEvent
        {
            TenantId = tenantId,
            EventType = "case.info_responded",
            PayloadJson = JsonSerializer.Serialize(new { CaseId = caseRecord.Id, caseRecord.CaseNumber, RequestId = updateRequest.Id })
        });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException exception) when (IsUniqueConstraintViolation(exception))
        {
            db.ChangeTracker.Clear();
            previous = await FindResponseSubmissionAsync(caseId, tenantId, request.RequestId, ct);
            if (previous is null) throw;
            return ResolveIdempotentResponse(previous, key, requestHash, caseRecord.CaseNumber);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            previous = await FindResponseSubmissionAsync(caseId, tenantId, request.RequestId, ct);
            if (previous is null)
                throw new AppException("The information request changed before your response was saved.", StatusCodes.Status409Conflict);
            return ResolveIdempotentResponse(previous, key, requestHash, caseRecord.CaseNumber);
        }

        return new PublicCaseResponseDto(caseRecord.CaseNumber, caseRecord.Status, submittedAt);
    }

    private async Task<ClientUpdateSubmission?> FindResponseSubmissionAsync(
        Guid caseId,
        Guid tenantId,
        Guid requestId,
        CancellationToken ct) =>
        await db.ClientUpdateSubmissions.IgnoreQueryFilters().AsNoTracking()
            .SingleOrDefaultAsync(x => x.TenantId == tenantId &&
                x.ClientUpdateRequestId == requestId &&
                x.ClientUpdateRequest!.CaseRecordId == caseId, ct);

    private static PublicCaseResponseDto ResolveIdempotentResponse(
        ClientUpdateSubmission previous,
        string key,
        string requestHash,
        string caseNumber)
    {
        if (!string.Equals(previous.IdempotencyKey, key, StringComparison.Ordinal) ||
            !CryptographicOperations.FixedTimeEquals(Convert.FromHexString(previous.RequestHash), Convert.FromHexString(requestHash)))
            throw new AppException("This Idempotency-Key was already used with different request data.", StatusCodes.Status409Conflict);
        return new PublicCaseResponseDto(caseNumber, previous.ResponseStatus, previous.SubmittedAt);
    }

    private static string HashResponseRequest(PublicCaseResponseRequest request)
    {
        var payload = JsonSerializer.Serialize(new
        {
            Fields = request.Fields.ValueKind == JsonValueKind.Undefined ? (JsonElement?)null : request.Fields,
            AttachmentIds = request.AttachmentIds.OrderBy(x => x).ToArray()
        });
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(payload)));
    }

    private static bool IsUniqueConstraintViolation(DbUpdateException exception)
    {
        for (var cause = exception.InnerException; cause is not null; cause = cause.InnerException)
            if (cause is SqlException { Number: 2601 or 2627 })
                return true;
        return false;
    }

    public async Task<PublicUploadPresignResult> CreateUploadPresignAsync(
        PublicUploadPresignRequest request,
        Guid? tenantId,
        Guid? caseId,
        string? tokenCaseNumber,
        string? requestedCaseNumber,
        CancellationToken ct)
    {
        ValidateUploadMetadata(request);
        IReadOnlyList<PublicDocumentRequirement> requirements;
        Guid resolvedTenantId;
        Guid? requestId = null;

        if (caseId is null)
        {
            if (request.RequestId is not null || string.IsNullOrWhiteSpace(request.TenantCode))
                throw new AppException("A tenant and service are required for an intake upload.");
            var (tenant, definition) = await catalog.GetActiveServiceAsync(
                request.TenantCode.Trim(), request.ServiceCode, request.ServiceVersion, ct);
            if (tenantId is not null && tenantId != tenant.Id)
                throw new AppException("The selected service is unavailable.", StatusCodes.Status404NotFound);
            resolvedTenantId = tenant.Id;
            requirements = PublicServiceCatalogService.ParseDocumentRequirements(definition.DocumentRequirementsJson, true);
        }
        else
        {
            if (tenantId is null || request.RequestId is null)
                throw new AppException("A verified case and active information request are required.", StatusCodes.Status401Unauthorized);
            var caseRecord = await GetScopedCaseAsync(caseId.Value, tenantId.Value,
                tokenCaseNumber ?? "", requestedCaseNumber ?? "", ct);
            var updateRequest = await db.ClientUpdateRequests.IgnoreQueryFilters().AsNoTracking()
                .SingleOrDefaultAsync(x => x.Id == request.RequestId && x.TenantId == tenantId &&
                    x.CaseRecordId == caseRecord.Id &&
                    x.Status == ClientUpdateRequestStatus.Active &&
                    (x.ExpiresAt == null || x.ExpiresAt > DateTime.UtcNow), ct);
            if (updateRequest is null)
                throw new AppException("The information request is unavailable.", StatusCodes.Status404NotFound);
            if (caseRecord.ServiceDefinitionId is null || caseRecord.ServiceVersion != request.ServiceVersion)
                throw new AppException("The upload does not match the verified case.", StatusCodes.Status400BadRequest);
            var definition = await db.ServiceDefinitions.IgnoreQueryFilters().AsNoTracking()
                .SingleOrDefaultAsync(x => x.TenantId == tenantId.Value &&
                    x.ServiceCode == request.ServiceCode &&
                    x.Version == request.ServiceVersion, ct);
            if (definition is null || definition.Id != caseRecord.ServiceDefinitionId)
                throw new AppException("The upload does not match the verified case.", StatusCodes.Status400BadRequest);
            resolvedTenantId = tenantId.Value;
            requestId = updateRequest.Id;
            requirements = PublicServiceCatalogService.ParseDocumentRequirements(updateRequest.DocumentRequirementsJson, true);
        }

        var requirement = requirements.SingleOrDefault(x => x.Id == request.RequirementId);
        if (requirement is null)
            throw new AppException("The file does not match a configured document requirement.");
        if (request.SizeBytes > requirement.MaxBytes ||
            !requirement.AllowedContentTypes.Contains(request.ContentType, StringComparer.OrdinalIgnoreCase))
            throw new AppException("The file type or size does not match the configured requirement.");
        if (!uploadProvider.IsAvailable)
            throw new AppException("File uploads are unavailable until object storage and malware scanning are configured.",
                StatusCodes.Status503ServiceUnavailable);

        var result = await uploadProvider.CreatePresignedUploadAsync(
            resolvedTenantId, caseId, requestId, request.RequirementId, request.FileName,
            request.ContentType, request.SizeBytes, ct);
        if (result.UploadUrl.Scheme != Uri.UriSchemeHttps || result.ExpiresAt <= DateTime.UtcNow)
            throw new AppException("The upload provider returned an invalid upload grant.", StatusCodes.Status503ServiceUnavailable);
        return result;
    }

    private async Task<CaseRecord> GetScopedCaseAsync(
        Guid caseId,
        Guid tenantId,
        string tokenCaseNumber,
        string requestedCaseNumber,
        CancellationToken ct,
        bool tracking = false)
    {
        var tokenNumber = NormalizeCaseNumber(tokenCaseNumber);
        var requestedNumber = NormalizeCaseNumber(requestedCaseNumber);
        if (string.IsNullOrEmpty(tokenNumber) || tokenNumber != requestedNumber)
            throw new AppException("The case is unavailable.", StatusCodes.Status404NotFound);

        IQueryable<CaseRecord> query = db.Cases.IgnoreQueryFilters();
        if (!tracking)
            query = query.AsNoTracking();
        var caseRecord = await query.Include(x => x.ServiceDefinition)
            .SingleOrDefaultAsync(x => x.Id == caseId && x.TenantId == tenantId &&
                x.CaseNumber == tokenNumber && x.Source == CaseSource.External, ct);
        return caseRecord ?? throw new AppException("The case is unavailable.", StatusCodes.Status404NotFound);
    }

    private async Task<List<Attachment>> ValidateAttachmentsAsync(
        Guid tenantId,
        IReadOnlyList<Guid> attachmentIds,
        IReadOnlyList<PublicDocumentRequirement> requirements,
        Guid? expectedCaseId,
        CancellationToken ct)
    {
        if (attachmentIds.Distinct().Count() != attachmentIds.Count)
            throw new AppException("Attachment references contain duplicates.");

        var allowedRequirements = requirements.ToDictionary(x => x.Id, StringComparer.Ordinal);
        var attachments = attachmentIds.Count == 0
            ? []
            : await db.Attachments.IgnoreQueryFilters()
                .Where(x => x.TenantId == tenantId && attachmentIds.Contains(x.Id))
                .ToListAsync(ct);
        if (attachments.Count != attachmentIds.Count)
            throw new AppException("One or more uploaded files are unavailable.");

        foreach (var attachment in attachments)
        {
            if (!allowedRequirements.ContainsKey(attachment.RequirementId) ||
                attachment.CaseRecordId != expectedCaseId ||
                attachment.ClientUpdateSubmissionId is not null)
                throw new AppException("One or more uploaded files do not match the configured requirements.");
            if (attachment.ScanStatus != AttachmentScanStatus.Clean)
                throw new AppException("Uploaded files are unavailable until scanning is complete.", StatusCodes.Status409Conflict);
        }

        foreach (var requirement in requirements.Where(x => x.Required))
        {
            if (!attachments.Any(x => x.RequirementId == requirement.Id))
            {
                if (!uploadProvider.IsAvailable)
                    throw new AppException("Required document upload is unavailable until storage and malware scanning are configured.",
                        StatusCodes.Status503ServiceUnavailable);
                throw new AppException($"The required document '{requirement.Name}' is missing.");
            }
        }

        return attachments;
    }

    private async Task<PublicIdempotencyRecord?> FindIdempotencyRecordAsync(Guid tenantId, string key, CancellationToken ct) =>
        await db.PublicIdempotencyRecords.IgnoreQueryFilters().AsNoTracking()
            .SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Key == key, ct);

    private async Task<PublicCaseCreatedDto> ResolveIdempotentRequestAsync(
        PublicIdempotencyRecord record,
        string requestHash,
        Guid tenantId,
        CancellationToken ct)
    {
        if (!CryptographicOperations.FixedTimeEquals(Convert.FromHexString(record.RequestHash), Convert.FromHexString(requestHash)))
            throw new AppException("This Idempotency-Key was already used with different request data.", StatusCodes.Status409Conflict);
        if (record.CaseRecordId is null)
            throw new AppException("The previous submission is still being processed.", StatusCodes.Status409Conflict);

        var caseRecord = await db.Cases.IgnoreQueryFilters().AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == record.CaseRecordId && x.TenantId == tenantId, ct);
        return caseRecord is null
            ? throw new AppException("The previous submission is unavailable.", StatusCodes.Status409Conflict)
            : ToCreatedDto(caseRecord);
    }

    private static CaseRecord CreateCaseRecord(
        Guid tenantId,
        ServiceDefinition definition,
        Client client,
        JsonElement fields,
        Guid? serviceAreaId,
        OrgUnit? servingUnit)
    {
        var now = DateTime.UtcNow;
        var stageDefinitions = PublicServiceCatalogService.ParseWorkflowStages(definition.WorkflowDefinitionJson);
        using var workflowDefinition = JsonDocument.Parse(definition.WorkflowDefinitionJson);
        var workflow = new CaseWorkflow
        {
            TenantId = tenantId,
            ServiceDefinitionId = definition.Id,
            ServiceVersion = definition.Version,
            DefinitionSnapshotJson = JsonSerializer.Serialize(new
            {
                definitionKey = definition.WorkflowDefinitionKey,
                definition = workflowDefinition.RootElement
            }),
            Stages = stageDefinitions.Select(stage => new CaseWorkflowStage
            {
                TenantId = tenantId,
                StageCode = stage.Code,
                Name = stage.Name,
                SortOrder = stage.SortOrder,
                IsPublic = stage.IsPublic
            }).ToList()
        };
        return new CaseRecord
        {
            TenantId = tenantId,
            CaseNumber = GenerateCaseNumber(definition.ServiceCode),
            Client = client,
            Source = CaseSource.External,
            Status = CaseStatus.Submitted,
            Title = definition.PublicName,
            DueAt = definition.SlaTargetDays is { } days ? now.AddDays(days) : null,
            FormDataJson = fields.GetRawText(),
            ServiceDefinitionId = definition.Id,
            ServiceVersion = definition.Version,
            ServiceAreaId = serviceAreaId,
            OrgUnitId = servingUnit?.Id,
            Workflow = workflow
        };
    }

    private static string GenerateCaseNumber(string serviceCode)
    {
        var prefix = new string(serviceCode.Where(char.IsAsciiLetter).Take(5).ToArray()).ToUpperInvariant();
        if (prefix.Length < 2)
            prefix = "PUB";
        var suffix = RandomNumberGenerator.GetInt32(0, 100_000_000).ToString("D8", CultureInfo.InvariantCulture);
        return $"{prefix}-{DateTime.UtcNow:yyyy}-{suffix}";
    }

    private static string HashRequest(PublicCaseCreateRequest request) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(request)));

    private static string NormalizeCaseNumber(string? caseNumber) => caseNumber?.Trim().ToUpperInvariant() ?? "";

    private static PublicCaseCreatedDto ToCreatedDto(CaseRecord caseRecord) =>
        new(caseRecord.CaseNumber, caseRecord.Status, caseRecord.CreatedAt, caseRecord.DueAt, RequiresVerification: true);

    private static string GetStatusLabel(string labelsJson, CaseStatus status)
    {
        try
        {
            using var labels = JsonDocument.Parse(labelsJson);
            if (labels.RootElement.ValueKind == JsonValueKind.Object &&
                labels.RootElement.TryGetProperty(status.ToString(), out var label) &&
                label.ValueKind == JsonValueKind.String &&
                !string.IsNullOrWhiteSpace(label.GetString()))
                return label.GetString()!;
        }
        catch (JsonException)
        {
            throw new AppException("The public status configuration is unavailable.", StatusCodes.Status503ServiceUnavailable);
        }

        throw new AppException("The public status label is unavailable.", StatusCodes.Status503ServiceUnavailable);
    }

    private static void ValidateUploadMetadata(PublicUploadPresignRequest request)
    {
        if (request.SizeBytes <= 0 ||
            string.IsNullOrWhiteSpace(request.FileName) ||
            request.FileName.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
            request.FileName.Contains('/') ||
            request.FileName.Contains('\\') ||
            Path.GetFileName(request.FileName) != request.FileName ||
            string.IsNullOrWhiteSpace(request.ContentType))
            throw new AppException("The upload metadata is invalid.");
    }
}
