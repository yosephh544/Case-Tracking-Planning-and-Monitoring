using System.Text.RegularExpressions;

namespace PM_Case_Managemnt_API.Helpers;

// Format rules for applicant details. The client mirrors these in shared/validators.ts.
public static partial class ApplicantRules
{
    // Ethiopian mobile numbers: 09XXXXXXXX / 07XXXXXXXX, also written +2519…, 2519… or 9… (spaces and dashes ignored).
    // Returns the local form "09XXXXXXXX", or null when it is not a mobile number.
    public static string? NormalizeMobile(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var trimmed = raw.Trim();
        if (trimmed.Any(c => !char.IsAsciiDigit(c) && c is not (' ' or '-' or '+' or '(' or ')'))) return null;
        var digits = string.Concat(trimmed.Where(char.IsAsciiDigit));
        if (digits.StartsWith("251") && digits.Length == 12) digits = "0" + digits[3..];
        else if (digits.Length == 9) digits = "0" + digits;
        return MobilePattern().IsMatch(digits) ? digits : null;
    }

    // Digits only, mapped the same way, for comparing numbers typed in different forms.
    public static string ComparablePhone(string raw) =>
        NormalizeMobile(raw) ?? string.Concat(raw.Where(char.IsAsciiDigit));

    // At least two names (given name and father's name), letters in any script.
    public static bool IsPersonName(string value) => PersonNamePattern().IsMatch(value);

    // ID numbers such as Fayda (FAN: 16 digits) or kebele IDs: 4–16 letters, digits, "/" and "-".
    public const int IdMaxLength = 16;
    public static bool IsIdNumber(string value) => IdNumberPattern().IsMatch(value);

    [GeneratedRegex(@"^0[79]\d{8}$")]
    private static partial Regex MobilePattern();

    [GeneratedRegex(@"^[\p{L}\p{M}][\p{L}\p{M}'.\-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}'.\-]*)+$")]
    private static partial Regex PersonNamePattern();

    [GeneratedRegex(@"^[\p{L}\p{N}][\p{L}\p{N}/\-]{3,15}$")]
    private static partial Regex IdNumberPattern();
}
