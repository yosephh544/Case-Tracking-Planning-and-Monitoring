using System.Security.Cryptography;
using System.Text;

namespace PM_Case_Managemnt_API.Helpers.Security;

public static class Hashing
{
    public static string Sha256Hex(string value) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    public static string NewToken(int bytes = 64) => Base64UrlEncode(RandomNumberGenerator.GetBytes(bytes));

    // Constant-time compare so response timing doesn't leak how much of a secret matched.
    public static bool FixedTimeEquals(string a, string b)
    {
        var aHash = SHA256.HashData(Encoding.UTF8.GetBytes(a));
        var bHash = SHA256.HashData(Encoding.UTF8.GetBytes(b));
        return CryptographicOperations.FixedTimeEquals(aHash, bHash);
    }

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
