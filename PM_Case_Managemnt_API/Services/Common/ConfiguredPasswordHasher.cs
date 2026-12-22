using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;

namespace PM_Case_Managemnt_API.Services.Common;

public sealed class ConfiguredPasswordHasher(IOptions<SecurityOptions> security) : IPasswordHasher<User>
{
    private readonly PasswordHasher<User> _hasher = new(Options.Create(new PasswordHasherOptions
    {
        IterationCount = security.Value.PasswordHashIterations,
    }));

    public string HashPassword(User user, string password) => _hasher.HashPassword(user, password);

    public PasswordVerificationResult VerifyHashedPassword(User user, string hashedPassword, string providedPassword) =>
        _hasher.VerifyHashedPassword(user, hashedPassword, providedPassword);
}
