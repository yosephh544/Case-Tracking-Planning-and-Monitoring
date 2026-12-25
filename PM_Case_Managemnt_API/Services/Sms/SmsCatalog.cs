using System.Text.RegularExpressions;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Sms;

// The events the system raises and the values a template can use. Keys are fixed in code because the code
// raises them; the text is configurable per organization.
public static partial class SmsCatalog
{
    public sealed record SmsEvent(
        string Key, string Name, string Trigger, string DefaultBody, string DefaultBodyAmharic, IReadOnlyList<string> Placeholders)
    {
        public string DefaultFor(Language language) => language == Language.Amharic ? DefaultBodyAmharic : DefaultBody;
    }

    public const string Submitted = "case.submitted";
    public const string Accepted = "case.accepted";
    public const string InfoRequested = "case.info_requested";
    public const string Approved = "case.approved";
    public const string Rejected = "case.rejected";
    public const string Completed = "case.completed";

    private static readonly string[] Common = ["{case_number}", "{service_name}", "{customer_name}", "{status}", "{organization}"];
    private static readonly string[] WithReason = [.. Common, "{reason}"];

    public static readonly SmsEvent[] Events =
    [
        new(Submitted, "Request submitted", "When an external case is registered",
            "Your request {case_number} for {service_name} has been received. Use this number to track it.",
            "ለ{service_name} ያቀረቡት ጥያቄ {case_number} ደርሶናል። ሂደቱን ለመከታተል ይህን ቁጥር ይጠቀሙ።", Common),
        new(Accepted, "Request accepted", "When a handler starts work on the case",
            "Your request {case_number} for {service_name} has been accepted and is now {status}.",
            "ለ{service_name} ያቀረቡት ጥያቄ {case_number} ተቀባይነት አግኝቶ {status} ነው።", Common),
        new(InfoRequested, "More information needed", "When a subcase is returned to the applicant",
            "We need more information for your request {case_number} for {service_name}: {reason}",
            "ለ{service_name} ያቀረቡት ጥያቄ {case_number} ተጨማሪ መረጃ ያስፈልገዋል፦ {reason}", WithReason),
        new(Approved, "Request approved", "When the last subcase is approved",
            "Good news: your request {case_number} for {service_name} has been approved.",
            "ለ{service_name} ያቀረቡት ጥያቄ {case_number} ጸድቋል።", Common),
        new(Rejected, "Request rejected", "When the case is rejected",
            "Your request {case_number} for {service_name} was not approved. Reason: {reason}",
            "ለ{service_name} ያቀረቡት ጥያቄ {case_number} አልጸደቀም። ምክንያት፦ {reason}", WithReason),
        new(Completed, "Request completed", "When staff close an approved case",
            "Your request {case_number} for {service_name} is complete. Thank you.",
            "ለ{service_name} ያቀረቡት ጥያቄ {case_number} ተጠናቋል። እናመሰግናለን።", Common),
    ];

    public static readonly string[] Placeholders = WithReason;

    public static string NameFor(SmsEvent e, Language language) =>
        language == Language.Amharic ? $"{e.Name} (Amharic)" : e.Name;

    /// <summary>One active, general template per event and language: what a new organization starts with.</summary>
    public static IEnumerable<SmsTemplate> DefaultTemplates(Guid tenantId) =>
        Events.SelectMany(e => Enum.GetValues<Language>().Select(l => new SmsTemplate
        {
            TenantId = tenantId,
            Name = NameFor(e, l),
            EventKey = e.Key,
            Language = l,
            Body = e.DefaultFor(l),
        }));

    // Shown in the editor preview and used for test messages.
    public static IReadOnlyDictionary<string, string> SampleValues(Language language) => language == Language.Amharic
        ? new Dictionary<string, string>
        {
            ["{case_number}"] = "2019-EC-0001",
            ["{service_name}"] = "አዲስ የውሃ መስመር",
            ["{customer_name}"] = "አበበ ከበደ",
            ["{status}"] = StatusText(CaseStatus.InProgress, Language.Amharic),
            ["{reason}"] = "የቀበሌ መታወቂያ ቅጂ ይዘው ይምጡ።",
            ["{organization}"] = "የውሃ አገልግሎት",
        }
        : new Dictionary<string, string>
        {
            ["{case_number}"] = "2019-EC-0001",
            ["{service_name}"] = "New water connection",
            ["{customer_name}"] = "Abebe Kebede",
            ["{status}"] = StatusText(CaseStatus.InProgress, Language.English),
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

    // How the applicant reads the case status, in their language.
    public static string StatusText(CaseStatus status, Language language) => language == Language.Amharic
        ? status switch
        {
            CaseStatus.Submitted => "ደርሷል",
            CaseStatus.InProgress => "በሂደት ላይ",
            CaseStatus.PendingClient => "ምላሽዎን በመጠባበቅ ላይ",
            CaseStatus.Approved => "ጸድቋል",
            CaseStatus.Rejected => "አልጸደቀም",
            CaseStatus.Completed => "ተጠናቋል",
            _ => "ተዘግቷል",
        }
        : status switch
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
