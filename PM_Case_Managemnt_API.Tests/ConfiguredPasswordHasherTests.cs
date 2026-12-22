using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Services.Common;

namespace PM_Case_Managemnt_API.Tests;

public sealed class ConfiguredPasswordHasherTests
{
    [Fact]
    public void VerifyRequestsRehashWhenConfiguredIterationsExceedStoredIterations()
    {
        var storedHasher = new PasswordHasher<User>();
        var user = new User { Username = "test", FullName = "Test User" };
        var storedHash = storedHasher.HashPassword(user, "password");
        var configuredHasher = new ConfiguredPasswordHasher(Options.Create(new SecurityOptions
        {
            PasswordHashIterations = 220_000,
        }));

        Assert.Equal(
            PasswordVerificationResult.SuccessRehashNeeded,
            configuredHasher.VerifyHashedPassword(user, storedHash, "password"));
    }
}
