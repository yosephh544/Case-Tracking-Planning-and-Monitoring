using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed class JwtOptions
{
    public const string Section = "Jwt";
    public const int MinKeyLength = 32;

    // At least MinKeyLength characters. Set it in appsettings.Local.json or an environment variable, never in a committed file.
    public string Key { get; set; } = "";
    // The rest comes from appsettings.json; a missing value stops startup.
    [Required] public string Issuer { get; set; } = "";
    [Required] public string OfficeAudience { get; set; } = "";
    [Required] public string PublicAudience { get; set; } = "";
    [Range(1, int.MaxValue)] public int AccessTokenMinutes { get; set; }
    [Range(1, int.MaxValue)] public int PublicTokenMinutes { get; set; }
    [Range(1, int.MaxValue)] public int RefreshTokenDays { get; set; }

    public SymmetricSecurityKey SigningKey() => new(Encoding.UTF8.GetBytes(Key));
}

public sealed class TokenService(IOptions<JwtOptions> options)
{
    private readonly JwtOptions _opt = options.Value;
    private readonly JsonWebTokenHandler _handler = new();

    public (string Token, DateTime ExpiresAt) CreateOfficeToken(IEnumerable<Claim> claims) =>
        Create(claims, _opt.OfficeAudience, _opt.AccessTokenMinutes);

    public (string Token, DateTime ExpiresAt) CreatePublicToken(IEnumerable<Claim> claims) =>
        Create(claims, _opt.PublicAudience, _opt.PublicTokenMinutes);

    private (string, DateTime) Create(IEnumerable<Claim> claims, string audience, int minutes)
    {
        var expires = DateTime.UtcNow.AddMinutes(minutes);
        var token = _handler.CreateToken(new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims.Append(new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()))),
            Issuer = _opt.Issuer,
            Audience = audience,
            Expires = expires,
            SigningCredentials = new SigningCredentials(_opt.SigningKey(), SecurityAlgorithms.HmacSha256),
        });
        return (token, expires);
    }
}
