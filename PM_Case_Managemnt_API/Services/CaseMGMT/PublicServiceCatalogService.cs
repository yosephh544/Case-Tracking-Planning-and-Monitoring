using System.Text.Json;
using Json.Schema;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

public sealed class PublicServiceCatalogService(AppDbContext db)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<IReadOnlyList<PublicServiceDto>> GetServicesAsync(CancellationToken ct)
    {
        var definitions = await (
            from service in db.ServiceDefinitions.IgnoreQueryFilters().AsNoTracking()
            join tenant in db.Tenants.AsNoTracking() on service.TenantId equals tenant.Id
            where service.IsActive && service.IsExternal && tenant.IsActive
            orderby tenant.Code, service.ServiceCode, service.Version
            select new { TenantCode = tenant.Code, Definition = service })
            .ToListAsync(ct);

        var tenantIds = definitions.Select(x => x.Definition.TenantId).Distinct().ToArray();
        var areas = await db.ServiceAreas.IgnoreQueryFilters().AsNoTracking()
            .Where(a => tenantIds.Contains(a.TenantId))
            .ToListAsync(ct);
        var unitNames = await db.OrgUnits.IgnoreQueryFilters().AsNoTracking()
            .ToDictionaryAsync(u => u.Id, u => u.Name, ct);
        var locationsByTenant = areas.GroupBy(a => a.TenantId).ToDictionary(
            g => g.Key,
            g =>
            {
                var tree = new ServiceAreaTree(g);
                return tree.All.Where(a => tree.IsSelectable(a.Id))
                    .Select(a => new PublicLocationDto(
                        a.Id, tree.Label(a.Id),
                        tree.ServingUnitId(a.Id) is { } unitId ? unitNames.GetValueOrDefault(unitId) : null))
                    .OrderBy(a => a.Label)
                    .ToArray();
            });

        return definitions.Select(x =>
        {
            var locations = locationsByTenant.GetValueOrDefault(x.Definition.TenantId) ?? [];
            return ToDto(x.TenantCode, x.Definition, locations);
        }).ToArray();
    }

    public async Task<(Tenant Tenant, ServiceDefinition Definition)> GetActiveServiceAsync(
        string tenantCode,
        string serviceCode,
        int version,
        CancellationToken ct)
    {
        var tenant = await db.Tenants.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Code == tenantCode && x.IsActive, ct);
        if (tenant is null)
            throw new AppException("The selected service is unavailable.", StatusCodes.Status404NotFound);

        var definition = await FindActiveServiceAsync(tenant.Id, serviceCode, version, ct);
        if (definition is null)
            throw new AppException("The selected service version is unavailable.", StatusCodes.Status404NotFound);

        ValidateConfiguration(definition);
        return (tenant, definition);
    }

    public async Task<Tenant?> FindActiveTenantAsync(string tenantCode, CancellationToken ct) =>
        await db.Tenants.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Code == tenantCode && x.IsActive, ct);

    public async Task<ServiceDefinition?> FindActiveServiceAsync(
        Guid tenantId,
        string serviceCode,
        int version,
        CancellationToken ct) =>
        await db.ServiceDefinitions.IgnoreQueryFilters().AsNoTracking()
            .SingleOrDefaultAsync(x => x.TenantId == tenantId
                && x.ServiceCode == serviceCode
                && x.Version == version
                && x.IsActive
                && x.IsExternal, ct);

    public static IReadOnlyList<PublicDocumentRequirement> ParseDocumentRequirements(string json, bool unavailableOnError)
    {
        try
        {
            var requirements = JsonSerializer.Deserialize<List<PublicDocumentRequirement>>(json, JsonOptions);
            if (requirements is null || requirements.Any(x =>
                    string.IsNullOrWhiteSpace(x.Id) ||
                    string.IsNullOrWhiteSpace(x.Name) ||
                    x.AllowedContentTypes is null ||
                    x.AllowedContentTypes.Count == 0 ||
                    x.AllowedContentTypes.Any(string.IsNullOrWhiteSpace) ||
                    x.MaxBytes <= 0) ||
                requirements.Select(x => x.Id).Distinct(StringComparer.Ordinal).Count() != requirements.Count)
                throw new JsonException("Invalid document requirement.");

            return requirements;
        }
        catch (JsonException)
        {
            var statusCode = unavailableOnError ? StatusCodes.Status503ServiceUnavailable : StatusCodes.Status400BadRequest;
            throw new AppException("The service document requirements are unavailable or invalid.", statusCode);
        }
    }

    public static IReadOnlyList<WorkflowStageDefinition> ParseWorkflowStages(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object ||
                !document.RootElement.TryGetProperty("stages", out var stages) ||
                stages.ValueKind != JsonValueKind.Array)
                throw new JsonException("Invalid workflow definition.");

            var definitions = stages.EnumerateArray().Select(stage =>
            {
                if (stage.ValueKind != JsonValueKind.Object ||
                    !stage.TryGetProperty("code", out var code) || code.ValueKind != JsonValueKind.String ||
                    !stage.TryGetProperty("name", out var name) || name.ValueKind != JsonValueKind.String ||
                    !stage.TryGetProperty("sortOrder", out var order) || !order.TryGetInt32(out var sortOrder) ||
                    !stage.TryGetProperty("isPublic", out var isPublic) ||
                    isPublic.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                    throw new JsonException("Invalid workflow stage.");

                var stageCode = code.GetString();
                var stageName = name.GetString();
                if (string.IsNullOrWhiteSpace(stageCode) || stageCode.Length > 100 ||
                    string.IsNullOrWhiteSpace(stageName) || stageName.Length > 150 || sortOrder < 0)
                    throw new JsonException("Invalid workflow stage.");

                return new WorkflowStageDefinition(stageCode, stageName, sortOrder, isPublic.GetBoolean());
            }).ToArray();

            if (definitions.Select(x => x.Code).Distinct(StringComparer.Ordinal).Count() != definitions.Length ||
                definitions.Select(x => x.SortOrder).Distinct().Count() != definitions.Length)
                throw new JsonException("Workflow stages must have unique codes and order values.");

            return definitions;
        }
        catch (JsonException)
        {
            throw UnavailableConfiguration();
        }
    }

    public static void ValidateConfiguration(ServiceDefinition definition)
    {
        if (string.IsNullOrWhiteSpace(definition.PublicName) ||
            string.IsNullOrWhiteSpace(definition.PublicDescription) ||
            definition.SlaTargetDays < 0)
            throw UnavailableConfiguration();

        try
        {
            PublicJsonSchemaValidator.ValidateSchema(definition.FormSchemaJson);

            using var fees = JsonDocument.Parse(definition.FeesJson);
            if (fees.RootElement.ValueKind != JsonValueKind.Array)
                throw UnavailableConfiguration();

            using var labels = JsonDocument.Parse(definition.PublicStatusLabelsJson);
            if (labels.RootElement.ValueKind != JsonValueKind.Object || !labels.RootElement.EnumerateObject().Any())
                throw UnavailableConfiguration();

            _ = ParseDocumentRequirements(definition.DocumentRequirementsJson, unavailableOnError: true);
            _ = ParseWorkflowStages(definition.WorkflowDefinitionJson);
        }
        catch (JsonException)
        {
            throw UnavailableConfiguration();
        }
        catch (JsonSchemaException) { throw UnavailableConfiguration(); }
    }

    public static JsonElement ParseJson(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            return document.RootElement.Clone();
        }
        catch (JsonException)
        {
            throw UnavailableConfiguration();
        }
    }

    private static PublicServiceDto ToDto(string tenantCode, ServiceDefinition definition, IReadOnlyList<PublicLocationDto> locations)
    {
        ValidateConfiguration(definition);
        return new PublicServiceDto(
            tenantCode,
            definition.ServiceCode,
            definition.Version,
            definition.PublicName,
            definition.PublicDescription,
            ParseJson(definition.FormSchemaJson),
            ParseJson(definition.DocumentRequirementsJson),
            ParseJson(definition.FeesJson),
            ParseJson(definition.PublicStatusLabelsJson),
            definition.SlaTargetDays,
            locations,
            locations.Count > 0);
    }

    private static AppException UnavailableConfiguration() =>
        new("The public service configuration is unavailable or invalid.", StatusCodes.Status503ServiceUnavailable);
}

public sealed record WorkflowStageDefinition(string Code, string Name, int SortOrder, bool IsPublic);
