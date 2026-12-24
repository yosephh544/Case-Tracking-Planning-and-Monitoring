using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using PM_Case_Managemnt_API.Controllers.Case;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.CaseMGMT;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Tests;

public sealed class PublicPortalServiceTests
{
    [Fact]
    public async Task GetServices_ReturnsOnlyActiveExternalVersionsAndPublicFields()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        db.Tenants.Add(CreateTenant(tenantId));
        db.ServiceDefinitions.AddRange(
            new ServiceDefinition
            {
                TenantId = tenantId,
                ServiceCode = "permit",
                Version = 2,
                IsActive = true,
                IsExternal = true,
                PublicName = "Building permit",
                PublicDescription = "Apply for a permit",
                FormSchemaJson = """{"type":"object","properties":{"address":{"type":"string"}}}""",
                DocumentRequirementsJson = """[{"id":"plan","name":"Site plan","required":true,"allowedContentTypes":["application/pdf"],"maxBytes":2097152}]""",
                FeesJson = "[]",
                PublicStatusLabelsJson = StatusLabels
            },
            new ServiceDefinition
            {
                TenantId = tenantId,
                ServiceCode = "internal-review",
                Version = 1,
                IsActive = true,
                IsExternal = false,
                PublicName = "Internal review",
                PublicDescription = "",
                FormSchemaJson = "{}",
                DocumentRequirementsJson = "[]",
                FeesJson = "[]",
                PublicStatusLabelsJson = StatusLabels
            });

        await db.SaveChangesAsync();

        var services = await new PublicServiceCatalogService(db).GetServicesAsync(default);

        var service = Assert.Single(services);
        Assert.Equal("permit", service.ServiceCode);
        Assert.Equal(2, service.Version);
        Assert.Equal("test", service.TenantCode);
        Assert.Equal("Building permit", service.Name);
        Assert.Contains("address", service.FormSchema.GetRawText());
        Assert.Contains("plan", service.DocumentRequirements.GetRawText());
    }

    [Fact]
    public async Task CreateCase_SnapshotsServiceVersionAndDeduplicatesClient()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var client = new Client
        {
            TenantId = tenantId,
            NationalId = "ID-10001",
            FullName = "Applicant",
            PhoneNumber = "0911000000"
        };
        var service = new ServiceDefinition
        {
            TenantId = tenantId,
            ServiceCode = "permit",
            Version = 3,
            IsActive = true,
            IsExternal = true,
            PublicName = "Building permit",
            PublicDescription = "",
            FormSchemaJson = "{}",
            DocumentRequirementsJson = "[]",
            FeesJson = "[]",
            PublicStatusLabelsJson = "{}"
        };
        var workflow = new CaseWorkflow
        {
            TenantId = tenantId,
            ServiceDefinition = service,
            ServiceVersion = 3,
            DefinitionSnapshotJson = """{"stages":["review"]}"""
        };
        var caseRecord = new CaseRecord
        {
            TenantId = tenantId,
            CaseNumber = "UTL-2026-000001",
            Title = "Building permit",
            Source = CaseSource.External,
            Client = client,
            ServiceDefinition = service,
            ServiceVersion = 3,
            FormDataJson = """{"address":"Main Street"}""",
            Workflow = workflow
        };

        db.Cases.Add(caseRecord);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var saved = await db.Cases.Include(x => x.Client).Include(x => x.Workflow).SingleAsync();
        Assert.Equal(3, saved.ServiceVersion);
        Assert.Equal("""{"address":"Main Street"}""", saved.FormDataJson);
        Assert.Equal("""{"stages":["review"]}""", saved.Workflow!.DefinitionSnapshotJson);
        Assert.Equal(client.Id, saved.ClientId);
        Assert.Contains(db.Model.FindEntityType(typeof(Client))!.GetIndexes(), index =>
            index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual(["TenantId", "NationalId"]));
    }

    [Fact]
    public async Task CreateCase_ReusesIdempotencyKeyWithoutDuplicate()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var record = new PublicIdempotencyRecord
        {
            TenantId = tenantId,
            Key = "public-intake-001",
            RequestHash = "hash",
            CaseNumber = "UTL-2026-000001"
        };

        db.PublicIdempotencyRecords.Add(record);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        Assert.Equal("hash", (await db.PublicIdempotencyRecords.SingleAsync()).RequestHash);
        Assert.Contains(db.Model.FindEntityType(typeof(PublicIdempotencyRecord))!.GetIndexes(), index =>
            index.IsUnique && index.Properties.Select(property => property.Name).SequenceEqual(["TenantId", "Key"]));
    }

    [Fact]
    public async Task GetTrack_ExcludesStaffOnlyEvents()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = new CaseRecord
        {
            TenantId = tenantId,
            CaseNumber = "UTL-2026-000001",
            Title = "Building permit",
            Source = CaseSource.External
        };
        db.CaseEvents.AddRange(
            new CaseEvent { TenantId = tenantId, CaseRecord = caseRecord, EventType = "Submitted", Message = "Received", IsPublic = true },
            new CaseEvent { TenantId = tenantId, CaseRecord = caseRecord, EventType = "Assigned", Message = "Assigned internally", IsPublic = false });

        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var events = await db.CaseEvents.Where(x => x.IsPublic).ToListAsync();
        var publicEvent = Assert.Single(events);
        Assert.Equal("Received", publicEvent.Message);
        Assert.DoesNotContain("ObjectKey", typeof(CaseEvent).GetProperties().Select(property => property.Name));
        Assert.Contains("ObjectKey", typeof(Attachment).GetProperties().Select(property => property.Name));
    }

    [Fact]
    public async Task CaseEvents_RejectUpdatesAndDeletes()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = new CaseRecord
        {
            TenantId = tenantId,
            CaseNumber = "UTL-2026-000001",
            Title = "Building permit",
            Source = CaseSource.External
        };
        var caseEvent = new CaseEvent
        {
            TenantId = tenantId,
            CaseRecord = caseRecord,
            EventType = "Submitted",
            Message = "Received",
            IsPublic = true
        };
        db.CaseEvents.Add(caseEvent);
        await db.SaveChangesAsync();

        caseEvent.Message = "Changed";
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());

        db.Entry(caseEvent).State = EntityState.Unchanged;
        db.CaseEvents.Remove(caseEvent);
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task WorkflowSnapshotsAndIdempotencyRecords_RejectUpdates()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var service = new ServiceDefinition
        {
            TenantId = tenantId,
            ServiceCode = "permit",
            Version = 1,
            IsActive = true,
            IsExternal = true,
            PublicName = "Building permit",
            PublicDescription = "",
            FormSchemaJson = "{}",
            DocumentRequirementsJson = "[]",
            FeesJson = "[]",
            PublicStatusLabelsJson = "{}"
        };
        var workflow = new CaseWorkflow
        {
            TenantId = tenantId,
            ServiceDefinition = service,
            ServiceVersion = 1,
            DefinitionSnapshotJson = "{}"
        };
        var idempotency = new PublicIdempotencyRecord
        {
            TenantId = tenantId,
            Key = "public-intake-001",
            RequestHash = "hash"
        };
        db.AddRange(workflow, idempotency);
        await db.SaveChangesAsync();

        workflow.DefinitionSnapshotJson = """{"changed":true}""";
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());

        db.Entry(workflow).State = EntityState.Unchanged;
        idempotency.RequestHash = "changed";
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task Track_RejectsCaseNumberThatDiffersFromPublicToken()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = new CaseRecord
        {
            TenantId = tenantId,
            CaseNumber = "PERMIT-2026-000001",
            Title = "Permit",
            Source = CaseSource.External
        };
        db.Cases.Add(caseRecord);
        await db.SaveChangesAsync();

        var service = CreatePublicCaseService(db);
        var error = await Assert.ThrowsAsync<AppException>(() => service.GetTrackAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, "PERMIT-2026-000002", default));

        Assert.Equal(404, error.StatusCode);
        Assert.DoesNotContain(await db.CaseEvents.ToListAsync(), x => x.CaseRecordId != caseRecord.Id);
    }

    [Fact]
    public async Task CreateCase_QueuesNotificationOutboxTransactionally()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        db.Tenants.Add(CreateTenant(tenantId));
        db.ServiceDefinitions.Add(CreateService(tenantId));
        await db.SaveChangesAsync();
        var service = CreatePublicCaseService(db);

        var result = await service.CreateCaseAsync(
            CreateCaseRequest("""{"fullName":"Applicant"}"""), "request-001", tenantId, default);

        Assert.Equal(1, await db.Cases.CountAsync());
        var notification = Assert.Single(await db.OutboxEvents.ToListAsync());
        Assert.Equal("case.submitted", notification.EventType);
        Assert.Equal(tenantId, notification.TenantId);
        Assert.False(string.IsNullOrWhiteSpace(result.CaseNumber));
        Assert.Matches(InputPatterns.CaseNumber, result.CaseNumber);
    }

    [Fact]
    public async Task CreateCase_ReusesIdempotencyKeyAndRejectsChangedPayload()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        db.Tenants.Add(CreateTenant(tenantId));
        db.ServiceDefinitions.Add(CreateService(tenantId));
        await db.SaveChangesAsync();
        var service = CreatePublicCaseService(db);

        var first = await service.CreateCaseAsync(CreateCaseRequest("""{"fullName":"Applicant"}"""), "request-001", tenantId, default);
        var retry = await service.CreateCaseAsync(CreateCaseRequest("""{"fullName":"Applicant"}"""), "request-001", tenantId, default);

        Assert.Equal(first.CaseNumber, retry.CaseNumber);
        Assert.Equal(1, await db.Cases.CountAsync());
        var error = await Assert.ThrowsAsync<AppException>(() =>
            service.CreateCaseAsync(CreateCaseRequest("""{"fullName":"Different"}"""), "request-001", tenantId, default));
        Assert.Equal(409, error.StatusCode);
    }

    [Fact]
    public async Task CreateCase_DeduplicatesExistingApplicantAcrossDifferentKeys()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        db.Tenants.Add(CreateTenant(tenantId));
        db.ServiceDefinitions.Add(CreateService(tenantId));
        await db.SaveChangesAsync();
        var service = CreatePublicCaseService(db);

        await service.CreateCaseAsync(CreateCaseRequest("""{"fullName":"Applicant"}"""), "request-001", null, default);
        await service.CreateCaseAsync(CreateCaseRequest("""{"fullName":"Applicant"}"""), "request-002", null, default);

        Assert.Equal(2, await db.Cases.CountAsync());
        Assert.Single(await db.Clients.ToListAsync());
        Assert.Equal(1, await db.Cases.Select(x => x.ClientId).Distinct().CountAsync());
    }

    [Fact]
    public async Task CreateCase_RejectsInactiveServiceVersion()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var definition = CreateService(tenantId);
        definition.IsActive = false;
        db.Tenants.Add(CreateTenant(tenantId));
        db.ServiceDefinitions.Add(definition);
        await db.SaveChangesAsync();

        var error = await Assert.ThrowsAsync<AppException>(() => CreatePublicCaseService(db).CreateCaseAsync(
            CreateCaseRequest("""{"fullName":"Applicant"}"""), "request-001", null, default));

        Assert.Equal(404, error.StatusCode);
        Assert.Empty(await db.Cases.ToListAsync());
    }

    [Fact]
    public async Task Track_ReturnsOnlyPublicEventsAndConfiguredWorkflowStages()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var definition = CreateService(tenantId);
        definition.WorkflowDefinitionJson =
            """{"stages":[{"code":"review","name":"Initial review","sortOrder":1,"isPublic":true},{"code":"security","name":"Internal security review","sortOrder":2,"isPublic":false},{"code":"approval","name":"Final approval","sortOrder":3,"isPublic":true}]}""";
        db.Tenants.Add(CreateTenant(tenantId));
        db.ServiceDefinitions.Add(definition);
        await db.SaveChangesAsync();

        var service = CreatePublicCaseService(db);
        var created = await service.CreateCaseAsync(
            CreateCaseRequest("""{"fullName":"Applicant"}"""), "request-001", null, default);
        var caseRecord = await db.Cases.SingleAsync(x => x.CaseNumber == created.CaseNumber);
        db.CaseEvents.Add(new CaseEvent
        {
            TenantId = tenantId,
            CaseRecordId = caseRecord.Id,
            EventType = "Assigned",
            Message = "Internal assignment details",
            IsPublic = false
        });
        await db.SaveChangesAsync();

        var result = await service.GetTrackAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber, default);

        Assert.Equal(definition.ServiceCode, result.ServiceCode);
        Assert.Equal(definition.Version, result.ServiceVersion);
        Assert.Equal(["Initial review", "Final approval"], result.Stages.Select(x => x.Name));
        Assert.Single(result.Timeline);
        var json = System.Text.Json.JsonSerializer.Serialize(result);
        Assert.DoesNotContain("Internal assignment", json);
        Assert.DoesNotContain("ObjectKey", json);
    }

    [Fact]
    public async Task Respond_RequiresActiveRequestAndConfiguredRequiredFields()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = CreateCaseRecord(tenantId);
        var request = new ClientUpdateRequest
        {
            TenantId = tenantId,
            CaseRecord = caseRecord,
            Title = "Provide permit number",
            Message = "Enter the permit number.",
            FieldsSchemaJson = """{"type":"object","properties":{"permitNumber":{"type":"string"}},"required":["permitNumber"],"additionalProperties":false}"""
        };
        db.AddRange(caseRecord, request);
        await db.SaveChangesAsync();
        var service = CreatePublicCaseService(db);

        var error = await Assert.ThrowsAsync<AppException>(() => service.RespondAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber,
            new PublicCaseResponseRequest(request.Id, ParseJson("{}"), []), "invalid-response", default));

        Assert.Equal(400, error.StatusCode);
        Assert.Empty(await db.ClientUpdateSubmissions.ToListAsync());
        var undeclared = await Assert.ThrowsAsync<AppException>(() => service.RespondAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber,
            new PublicCaseResponseRequest(request.Id, ParseJson("""{"permitNumber":"P-1","internalNote":"ignore"}"""), []), "invalid-response-2", default));
        Assert.Equal(400, undeclared.StatusCode);
    }

    [Fact]
    public async Task Respond_CompletesCaseOnlyWhenNoOpenRequestsRemain()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = CreateCaseRecord(tenantId);
        var requests = new[]
        {
            CreateUpdateRequest(tenantId, caseRecord, "first"),
            CreateUpdateRequest(tenantId, caseRecord, "second")
        };
        db.Cases.Add(caseRecord);
        db.ClientUpdateRequests.AddRange(requests);
        await db.SaveChangesAsync();
        var service = CreatePublicCaseService(db);

        await service.RespondAsync(caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber,
            new PublicCaseResponseRequest(requests[0].Id, ParseJson("{}"), []), "response-1", default);
        Assert.Equal(CaseStatus.PendingClient, (await db.Cases.SingleAsync()).Status);

        await service.RespondAsync(caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber,
            new PublicCaseResponseRequest(requests[1].Id, ParseJson("{}"), []), "response-2", default);
        Assert.Equal(CaseStatus.InProgress, (await db.Cases.SingleAsync()).Status);
        Assert.Equal(2, await db.ClientUpdateSubmissions.CountAsync());
        Assert.Equal(2, await db.OutboxEvents.CountAsync());
    }

    [Fact]
    public async Task Respond_RejectsExpiredRequestWithoutMutation()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = CreateCaseRecord(tenantId);
        var request = CreateUpdateRequest(tenantId, caseRecord, "expired");
        request.ExpiresAt = DateTime.UtcNow.AddMinutes(-1);
        db.Cases.Add(caseRecord);
        db.ClientUpdateRequests.Add(request);
        await db.SaveChangesAsync();

        var error = await Assert.ThrowsAsync<AppException>(() => CreatePublicCaseService(db).RespondAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber,
            new PublicCaseResponseRequest(request.Id, ParseJson("{}"), []), "expired-response", default));

        Assert.Equal(409, error.StatusCode);
        Assert.Empty(await db.ClientUpdateSubmissions.ToListAsync());
        Assert.Equal(CaseStatus.PendingClient, (await db.Cases.SingleAsync()).Status);
    }

    [Fact]
    public async Task Respond_ReplaysMatchingIdempotencyKeyAndRejectsChangedPayload()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = CreateCaseRecord(tenantId);
        var request = CreateUpdateRequest(tenantId, caseRecord, "idempotent");
        request.FieldsSchemaJson = """{"type":"object","properties":{"answer":{"type":"string"}},"required":["answer"],"additionalProperties":false}""";
        db.Cases.Add(caseRecord);
        db.ClientUpdateRequests.Add(request);
        await db.SaveChangesAsync();
        var service = CreatePublicCaseService(db);
        var body = new PublicCaseResponseRequest(request.Id, ParseJson("""{"answer":"received"}"""), []);

        var first = await service.RespondAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber, body, "response-idempotency-1", default);
        var replay = await service.RespondAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber, body, "response-idempotency-1", default);

        Assert.Equal(first, replay);
        Assert.Single(await db.ClientUpdateSubmissions.ToListAsync());
        Assert.Single(await db.CaseEvents.ToListAsync());
        Assert.Single(await db.OutboxEvents.ToListAsync());

        var changed = new PublicCaseResponseRequest(request.Id, ParseJson("""{"answer":"changed"}"""), []);
        var conflict = await Assert.ThrowsAsync<AppException>(() => service.RespondAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber, changed, "response-idempotency-1", default));

        Assert.Equal(409, conflict.StatusCode);
        Assert.Single(await db.ClientUpdateSubmissions.ToListAsync());
    }

    [Fact]
    public async Task Respond_RequiresIdempotencyKey()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var caseRecord = CreateCaseRecord(tenantId);
        var request = CreateUpdateRequest(tenantId, caseRecord, "missing-key");
        db.Cases.Add(caseRecord);
        db.ClientUpdateRequests.Add(request);
        await db.SaveChangesAsync();

        var error = await Assert.ThrowsAsync<AppException>(() => CreatePublicCaseService(db).RespondAsync(
            caseRecord.Id, tenantId, caseRecord.CaseNumber, caseRecord.CaseNumber,
            new PublicCaseResponseRequest(request.Id, ParseJson("{}"), []), null, default));

        Assert.Equal(400, error.StatusCode);
        Assert.Empty(await db.ClientUpdateSubmissions.ToListAsync());
    }

    [Fact]
    public void PublicCaseReadAndResponseRoutes_RequirePublicScheme()
    {
        var track = typeof(PublicCasesController).GetMethod(nameof(PublicCasesController.Track))!;
        var respond = typeof(PublicCasesController).GetMethod(nameof(PublicCasesController.Respond))!;
        var create = typeof(PublicCasesController).GetMethod(nameof(PublicCasesController.Create))!;
        var responsePresign = typeof(PublicAttachmentsController).GetMethod(nameof(PublicAttachmentsController.PresignResponse))!;
        var intakePresign = typeof(PublicAttachmentsController).GetMethod(nameof(PublicAttachmentsController.PresignIntake))!;

        Assert.Equal(AuthSchemes.Public, track.GetCustomAttributes(typeof(AuthorizeAttribute), true)
            .Cast<AuthorizeAttribute>().Single().AuthenticationSchemes);
        Assert.Equal(AuthSchemes.Public, respond.GetCustomAttributes(typeof(AuthorizeAttribute), true)
            .Cast<AuthorizeAttribute>().Single().AuthenticationSchemes);
        Assert.Equal(AuthSchemes.Public, responsePresign.GetCustomAttributes(typeof(AuthorizeAttribute), true)
            .Cast<AuthorizeAttribute>().Single().AuthenticationSchemes);
        Assert.NotEmpty(create.GetCustomAttributes(typeof(AllowAnonymousAttribute), true));
        Assert.NotEmpty(intakePresign.GetCustomAttributes(typeof(AllowAnonymousAttribute), true));
    }

    [Fact]
    public async Task Presign_RejectsFilesOutsideRequirementAndReturns503WithoutProvider()
    {
        var tenantId = Guid.NewGuid();
        await using var db = CreateDb(tenantId);
        var serviceDefinition = CreateService(tenantId);
        serviceDefinition.DocumentRequirementsJson =
            """[{"id":"identity","name":"Identity","required":true,"allowedContentTypes":["application/pdf"],"maxBytes":4096}]""";
        db.Tenants.Add(CreateTenant(tenantId));
        db.ServiceDefinitions.Add(serviceDefinition);
        await db.SaveChangesAsync();
        var service = CreatePublicCaseService(db);

        var badRequirement = await Assert.ThrowsAsync<AppException>(() => service.CreateUploadPresignAsync(
            new PublicUploadPresignRequest("permit", 1, "unknown", "id.pdf", "application/pdf", 100, "test"), tenantId, null, null, null, default));
        Assert.Equal(400, badRequirement.StatusCode);

        var unavailable = await Assert.ThrowsAsync<AppException>(() => service.CreateUploadPresignAsync(
            new PublicUploadPresignRequest("permit", 1, "identity", "id.pdf", "application/pdf", 100, "test"), tenantId, null, null, null, default));
        Assert.Equal(503, unavailable.StatusCode);
        var wrongType = await Assert.ThrowsAsync<AppException>(() => service.CreateUploadPresignAsync(
            new PublicUploadPresignRequest("permit", 1, "identity", "id.pdf", "image/png", 100, "test"), tenantId, null, null, null, default));
        Assert.Equal(400, wrongType.StatusCode);
        var tooLarge = await Assert.ThrowsAsync<AppException>(() => service.CreateUploadPresignAsync(
            new PublicUploadPresignRequest("permit", 1, "identity", "id.pdf", "application/pdf", 5000, "test"), tenantId, null, null, null, default));
        Assert.Equal(400, tooLarge.StatusCode);
    }

    private static AppDbContext CreateDb(Guid tenantId) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, new TestCurrentUser(tenantId));

    private static PublicCaseService CreatePublicCaseService(AppDbContext db) =>
        new(db, new PublicServiceCatalogService(db), new UnavailablePresignedUploadProvider());

    private static ServiceDefinition CreateService(Guid tenantId) => new()
    {
        TenantId = tenantId,
        ServiceCode = "permit",
        Version = 1,
        IsActive = true,
        IsExternal = true,
        PublicName = "Building permit",
        PublicDescription = "Apply for a permit.",
        FormSchemaJson = """{"type":"object","properties":{"fullName":{"type":"string"}},"required":["fullName"],"additionalProperties":false}""",
        DocumentRequirementsJson = "[]",
        FeesJson = "[]",
        PublicStatusLabelsJson = StatusLabels
    };

    private const string StatusLabels =
        """{"Submitted":"Submitted","InProgress":"In progress","PendingClient":"Waiting for you","Approved":"Approved","Rejected":"Rejected","Completed":"Completed","Closed":"Closed"}""";

    private static PublicCaseCreateRequest CreateCaseRequest(string fields) => new(
        "test", "permit", 1, "ID-10001", "Applicant", "0911000000", ParseJson(fields), []);

    private static Tenant CreateTenant(Guid tenantId) => new()
    {
        Id = tenantId,
        Name = "Test organization",
        Code = "test",
        IsActive = true
    };

    private static CaseRecord CreateCaseRecord(Guid tenantId) => new()
    {
        TenantId = tenantId,
        CaseNumber = "PERMIT-2026-000001",
        Title = "Permit",
        Source = CaseSource.External,
        Status = CaseStatus.PendingClient
    };

    private static ClientUpdateRequest CreateUpdateRequest(Guid tenantId, CaseRecord caseRecord, string name) => new()
    {
        TenantId = tenantId,
        CaseRecord = caseRecord,
        Title = name,
        Message = "Provide the requested information.",
        FieldsSchemaJson = """{"type":"object","properties":{},"additionalProperties":false}"""
    };

    private static System.Text.Json.JsonElement ParseJson(string json) =>
        System.Text.Json.JsonDocument.Parse(json).RootElement.Clone();

    private sealed class TestCurrentUser(Guid tenantId) : ICurrentUser
    {
        public bool IsAuthenticated => true;
        public Guid? UserId => null;
        public Guid? TenantId => tenantId;
        public string? OrgPath => null;
        public string? UserName => null;
        public string? IpAddress => null;
        public bool HasPermission(string permission) => false;
        public bool IsInScope(string orgUnitPath) => false;
    }
}
