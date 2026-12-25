using System.ComponentModel.DataAnnotations;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace PM_Case_Managemnt_API.Services.Sms;

public sealed class SmsOptions
{
    public const string Section = "Sms";

    // "Log" writes messages to the server log only (development and before a gateway account exists);
    // "AfroMessage" sends through api.afromessage.com.
    [Required] public string Provider { get; set; } = SmsProviders.Log;
    [Range(1, 20)] public int MaxAttempts { get; set; } = 5;
    [Range(5, 600)] public int PollSeconds { get; set; } = 15;
    [Range(1, 200)] public int BatchSize { get; set; } = 50;
    public AfroMessageOptions AfroMessage { get; set; } = new();
}

public sealed class AfroMessageOptions
{
    public string BaseUrl { get; set; } = "https://api.afromessage.com/api/send";
    // API token from the AfroMessage dashboard. Keep it in user secrets or environment variables, not in git.
    public string Token { get; set; } = "";
    // Identifier (short code / sender) id from the dashboard.
    public string IdentifierId { get; set; } = "";
}

public static class SmsProviders
{
    public const string Log = "Log";
    public const string AfroMessage = "AfroMessage";
}

public sealed record SmsSendResult(bool Success, string? ProviderMessageId, string? Error, bool Retryable = true);

public interface ISmsGateway
{
    string Name { get; }
    bool IsLive { get; }
    Task<SmsSendResult> SendAsync(string phoneNumber, string body, string? senderId, CancellationToken ct);
}

public sealed class LogSmsGateway(ILogger<LogSmsGateway> logger) : ISmsGateway
{
    public string Name => SmsProviders.Log;
    public bool IsLive => false;

    public Task<SmsSendResult> SendAsync(string phoneNumber, string body, string? senderId, CancellationToken ct)
    {
        logger.LogInformation("SMS (not sent, Log provider) to {Phone} from {Sender}: {Body}", phoneNumber, senderId ?? "-", body);
        return Task.FromResult(new SmsSendResult(true, null, null));
    }
}

public sealed class AfroMessageSmsGateway(HttpClient http, IOptions<SmsOptions> options, ILogger<AfroMessageSmsGateway> logger) : ISmsGateway
{
    private readonly AfroMessageOptions settings = options.Value.AfroMessage;

    public string Name => SmsProviders.AfroMessage;
    public bool IsLive => true;

    public async Task<SmsSendResult> SendAsync(string phoneNumber, string body, string? senderId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(settings.Token))
            return new SmsSendResult(false, null, "The SMS gateway token is not configured.", Retryable: false);

        var payload = new Dictionary<string, string>
        {
            ["to"] = phoneNumber,
            ["message"] = body,
        };
        if (!string.IsNullOrWhiteSpace(settings.IdentifierId)) payload["from"] = settings.IdentifierId;
        if (!string.IsNullOrWhiteSpace(senderId)) payload["sender"] = senderId;

        using var request = new HttpRequestMessage(HttpMethod.Post, settings.BaseUrl) { Content = JsonContent.Create(payload) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.Token);
        try
        {
            using var response = await http.SendAsync(request, ct);
            var text = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
                return new SmsSendResult(false, null, $"Gateway returned {(int)response.StatusCode}: {Trim(text)}",
                    Retryable: (int)response.StatusCode >= 500 || (int)response.StatusCode == 429);

            // {"acknowledge":"success","response":{"message_id":"..."}} or {"acknowledge":"error","response":{"errors":[...]}}
            using var json = JsonDocument.Parse(text);
            var root = json.RootElement;
            var ack = root.TryGetProperty("acknowledge", out var a) ? a.GetString() : null;
            var inner = root.TryGetProperty("response", out var r) ? r : default;
            if (string.Equals(ack, "success", StringComparison.OrdinalIgnoreCase))
            {
                var id = inner.ValueKind == JsonValueKind.Object && inner.TryGetProperty("message_id", out var m) ? m.ToString() : null;
                return new SmsSendResult(true, id, null);
            }
            var error = inner.ValueKind == JsonValueKind.Object && inner.TryGetProperty("errors", out var errs)
                ? string.Join("; ", errs.EnumerateArray().Select(e => e.ToString()))
                : Trim(text);
            return new SmsSendResult(false, null, error, Retryable: false);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            if (ct.IsCancellationRequested) throw;
            logger.LogWarning(e, "AfroMessage send failed");
            return new SmsSendResult(false, null, e is JsonException ? "Unexpected gateway response." : "Could not reach the SMS gateway.");
        }
    }

    private static string Trim(string text) => text.Length <= 300 ? text : text[..300];
}
