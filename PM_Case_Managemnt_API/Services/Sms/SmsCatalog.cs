using System.Text.RegularExpressions;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Sms;

// The events the system raises and the values a template can use. Keys are fixed in code because the code
// raises them; the text is configurable per organization.
public static partial class SmsCatalog
{
    public sealed record SmsEvent(string Key, string Description, string Trigger, string DefaultBody);

    public const string Submitted = "case.submitted";
    public const string Accepted = "case.accepted";
    public const string InfoRequested = "case.info_requested";
    public const string Approved = "case.approved";
    public const string Rejected = "case.rejected";
    public const string Completed = "case.completed";

    public static readonly SmsEvent[] Events =
    [
        new(Submitted, "Request submitted", "When an external case is registered",
            "Your request {case_number} for {service_name} has been received. Use this number to track it."),
        new(Accepted, "Request accepted", "When a handler starts work on the case",
            "Your request {case_number} has been accepted and is now {status}."),
        new(InfoRequested, "More information needed", "When a subcase is returned to the applicant",
            "We need more information for {case_number}: {reason}"),
        new(Approved, "Request approved", "When the last subcase is approved",
            "Good news: your request {case_number} has been approved."),
        new(Rejected, "Request rejected", "When the case is rejected",
            "Your request {case_number} was not approved. Reason: {reason}"),
        new(Completed, "Request completed", "When staff close an approved case",
            "Your request {case_number} is complete. Thank you."),
    ];

    public static readonly string[] Placeholders =
        ["{case_number}", "{service_name}", "{customer_name}", "{status}", "{reason}", "{organization}"];

    // Shown in the editor preview and used for test messages.
    public static readonly IReadOnlyDictionary<string, string> SampleValues = new Dictionary<string, string>
    {
        ["{case_number}"] = "2019-EC-0001",
        ["{service_name}"] = "New water connection",
        ["{customer_name}"] = "Abebe Kebede",
        ["{status}"] = "in progress",
        ["{reason}"] = "Please bring a copy of your kebele ID.",
        ["{organization}"] = "Water Utility",
    };

    [GeneratedRegex(@"\{[^{}]*\}")]
    public static partial Regex PlaceholderRegex();

    [GeneratedRegex(@"[ \t]{2,}")]
    private static partial Regex ExtraSpaces();

    public static SmsEvent? Find(string key) => Events.FirstOrDefault(e => e.Key == key);

    // Fills known placeholders; anything else in braces (e.g. one removed from the catalog) is dropped.
    public static string Render(string body, IReadOnlyDictionary<string, string> values)
    {
        var text = PlaceholderRegex().Replace(body, m => values.TryGetValue(m.Value, out var v) ? v : "");
        return ExtraSpaces().Replace(text, " ").Trim();
    }

    // How the applicant reads the case status.
    public static string StatusText(CaseStatus status) => status switch
    {
        CaseStatus.Submitted => "received",
        CaseStatus.InProgress => "in progress",
        CaseStatus.PendingClient => "waiting for your response",
        CaseStatus.Approved => "approved",
        CaseStatus.Rejected => "not approved",
        CaseStatus.Completed => "completed",
        _ => "closed",
    };

    // Stored mobiles are 09XXXXXXXX / 07XXXXXXXX; gateways want 2519XXXXXXXX.
    public static string? ToInternational(string? phone)
    {
        var local = Helpers.ApplicantRules.NormalizeMobile(phone ?? "");
        return local is null ? null : "251" + local[1..];
    }
}
