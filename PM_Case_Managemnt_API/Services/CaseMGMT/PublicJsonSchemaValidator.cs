using System.Text.Json;
using Json.Schema;
using PM_Case_Managemnt_API.Helpers;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

internal static class PublicJsonSchemaValidator
{
    public static void ValidateSchema(string schemaJson)
    {
        try
        {
            using var document = JsonDocument.Parse(schemaJson);
            if (!IsObjectSchema(document.RootElement))
                throw ConfigurationUnavailable();
            _ = JsonSchema.FromText(schemaJson);
        }
        catch (JsonException)
        {
            throw ConfigurationUnavailable();
        }
        catch (JsonSchemaException)
        {
            throw ConfigurationUnavailable();
        }
    }

    public static void ValidateSubmission(string schemaJson, JsonElement fields)
    {
        ValidateSchema(schemaJson);
        if (fields.ValueKind != JsonValueKind.Object)
            throw new AppException("Submitted fields must be an object.");

        using var document = JsonDocument.Parse(schemaJson);
        if (!HasOnlyDeclaredProperties(document.RootElement, fields))
            throw new AppException("Submitted fields contain an undeclared property.");

        try
        {
            var result = JsonSchema.FromText(schemaJson).Evaluate(fields);
            if (!result.IsValid)
                throw new AppException("Submitted fields do not meet the configured requirements.");
        }
        catch (JsonSchemaException)
        {
            throw ConfigurationUnavailable();
        }
    }

    private static bool IsObjectSchema(JsonElement schema) =>
        schema.ValueKind == JsonValueKind.Object &&
        schema.TryGetProperty("type", out var type) &&
        type.ValueKind == JsonValueKind.String &&
        type.GetString() == "object" &&
        schema.TryGetProperty("properties", out var properties) &&
        properties.ValueKind == JsonValueKind.Object;

    private static bool HasOnlyDeclaredProperties(JsonElement schema, JsonElement value)
    {
        if (value.ValueKind == JsonValueKind.Object)
        {
            if (!schema.TryGetProperty("properties", out var properties) || properties.ValueKind != JsonValueKind.Object)
                return !value.EnumerateObject().Any();

            foreach (var property in value.EnumerateObject())
            {
                if (!properties.TryGetProperty(property.Name, out var propertySchema) ||
                    !HasOnlyDeclaredProperties(propertySchema, property.Value))
                    return false;
            }
        }
        else if (value.ValueKind == JsonValueKind.Array && schema.TryGetProperty("items", out var items))
        {
            return value.EnumerateArray().All(item => HasOnlyDeclaredProperties(items, item));
        }

        return true;
    }

    private static AppException ConfigurationUnavailable() =>
        new("The configured form schema is unavailable or invalid.", StatusCodes.Status503ServiceUnavailable);
}
