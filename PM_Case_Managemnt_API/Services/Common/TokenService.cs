using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed class JwtOptions
{
    public const string Section = "Jwt";

    // At least 32 bytes. Set it with user-secrets or an environment variable, never in a committed file.
    public string Key { get; set; } = "";
    public string Issuer { get; set; } = "case-tracking-api";
    public string OfficeAudience { get; set; } = "case-tracking-office";
    public string PublicAudience { get; set; } = "case-tracking-public";
    public int AccessTokenMinutes { get; set; } = 15;
    public int PublicTokenMinutes { get; set; } = 30;
    public int RefreshTokenDays { get; set; } = 7;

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
