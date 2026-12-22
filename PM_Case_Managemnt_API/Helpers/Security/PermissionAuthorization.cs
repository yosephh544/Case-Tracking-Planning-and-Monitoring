using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace PM_Case_Managemnt_API.Helpers.Security;

// Usage: [HasPermission(Permissions.CaseReassign)] on a controller or action.
public sealed class HasPermissionAttribute(string permission) : AuthorizeAttribute(PolicyPrefix + permission)
{
    public const string PolicyPrefix = "perm:";
}

public sealed class PermissionRequirement(string permission) : IAuthorizationRequirement
{
    public string Permission { get; } = permission;
}

public sealed class PermissionHandler : AuthorizationHandler<PermissionRequirement>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, PermissionRequirement requirement)
    {
        if (context.User.HasClaim(AppClaims.Permission, requirement.Permission) && !context.User.HasClaim(c => c.Type == AppClaims.MustChangePassword))
            context.Succeed(requirement);
        return Task.CompletedTask;
    }
}

// Builds "perm:x" policies on demand so no permission needs registering in Program.cs.
public sealed class PermissionPolicyProvider(IOptions<AuthorizationOptions> options) : DefaultAuthorizationPolicyProvider(options)
{
    public override async Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        if (!policyName.StartsWith(HasPermissionAttribute.PolicyPrefix, StringComparison.Ordinal))
            return await base.GetPolicyAsync(policyName);

        return new AuthorizationPolicyBuilder(AuthSchemes.Office)
            .RequireAuthenticatedUser()
            .AddRequirements(new PermissionRequirement(policyName[HasPermissionAttribute.PolicyPrefix.Length..]))
            .Build();
    }
}
