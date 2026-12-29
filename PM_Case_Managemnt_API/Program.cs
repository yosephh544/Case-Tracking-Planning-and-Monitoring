using PM_Case_Managemnt_API.Services.Sms;
using PM_Case_Managemnt_API.Services.Storage;
using System.Security.Claims;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Auth;
using PM_Case_Managemnt_API.Services.CaseMGMT;
using PM_Case_Managemnt_API.Services.Common;

var builder = WebApplication.CreateBuilder(args);

// Developer secrets live in appsettings.Local.json (not committed); environment variables still win.
if (builder.Environment.IsDevelopment())
    builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true).AddEnvironmentVariables();

// Database (SQL Server)
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection"), sql => sql.EnableRetryOnFailure())
        // Related rows always share a tenant, so the tenant filters can't hide one side of a required relationship.
        .ConfigureWarnings(w => w.Ignore(CoreEventId.PossibleIncorrectRequiredNavigationWithQueryFilterInteractionWarning)));

// Auth services
builder.Services.AddOptions<JwtOptions>()
    .Bind(builder.Configuration.GetSection(JwtOptions.Section))
    .Validate(o => o.Key.Length >= JwtOptions.MinKeyLength,
        $"Jwt:Key must be at least {JwtOptions.MinKeyLength} characters. In Development, set it in appsettings.Local.json (see appsettings.Local.example.json).")
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddOptions<SecurityOptions>()
    .Bind(builder.Configuration.GetSection(SecurityOptions.Section))
    .ValidateDataAnnotations()
    .Validate<IOptions<JwtOptions>>((s, j) => s.SessionIdleMinutes > j.Value.AccessTokenMinutes,
        "Security:SessionIdleMinutes must be longer than Jwt:AccessTokenMinutes, or active users are signed out.")
    .ValidateOnStart();
builder.Services.AddOptions<FileStorageOptions>()
    .Bind(builder.Configuration.GetSection(FileStorageOptions.Section))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddSingleton<FileStorage>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();
builder.Services.AddScoped<IPasswordHasher<User>, ConfiguredPasswordHasher>();
builder.Services.AddSingleton<TokenService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<OfficeTokenValidator>();
builder.Services.AddSingleton<CaseLookupLimiter>();
builder.Services.AddScoped<PublicAccessService>();
builder.Services.AddScoped<UserAdministrationService>();
builder.Services.AddScoped<PositionAdministrationService>();
builder.Services.AddScoped<RoleAdministrationService>();
builder.Services.AddScoped<OrganizationAdministrationService>();
builder.Services.AddScoped<SettingsAdministrationService>();
builder.Services.AddScoped<CaseTypeAdministrationService>();
builder.Services.AddScoped<RequiredFileAdministrationService>();
builder.Services.AddScoped<ServiceAreaAdministrationService>();
builder.Services.AddScoped<CaseService>();
builder.Services.AddScoped<PublicServiceCatalogService>();
builder.Services.AddScoped<PublicCaseService>();
builder.Services.AddSingleton<IPresignedUploadProvider, UnavailablePresignedUploadProvider>();
builder.Services.AddScoped<CaseQueueService>();
builder.Services.AddScoped<CaseAssignmentService>();
builder.Services.AddScoped<CaseWorkflowService>();

builder.Services.AddOptions<SmsOptions>()
    .Bind(builder.Configuration.GetSection(SmsOptions.Section))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddHttpClient<AfroMessageSmsGateway>(c => c.Timeout = TimeSpan.FromSeconds(20));
builder.Services.AddScoped<LogSmsGateway>();
builder.Services.AddScoped<ISmsGateway>(sp =>
    string.Equals(sp.GetRequiredService<IOptions<SmsOptions>>().Value.Provider, SmsProviders.AfroMessage, StringComparison.OrdinalIgnoreCase)
        ? sp.GetRequiredService<AfroMessageSmsGateway>()
        : sp.GetRequiredService<LogSmsGateway>());
builder.Services.AddScoped<SmsNotifier>();
builder.Services.AddScoped<SmsAdministrationService>();
builder.Services.AddHostedService<SmsDispatcher>();

var jwt = builder.Configuration.GetSection(JwtOptions.Section).Get<JwtOptions>() ?? new JwtOptions();
var security = builder.Configuration.GetSection(SecurityOptions.Section).Get<SecurityOptions>() ?? new SecurityOptions();
void ConfigureBearer(JwtBearerOptions o, string audience)
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidIssuer = jwt.Issuer,
        ValidAudience = audience,
        IssuerSigningKey = jwt.SigningKey(),
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
        NameClaimType = ClaimTypes.Name,
        RoleClaimType = ClaimTypes.Role,
        ClockSkew = TimeSpan.FromSeconds(security.TokenClockSkewSeconds),
    };
}
builder.Services.AddAuthentication(AuthSchemes.Office)
    .AddJwtBearer(AuthSchemes.Office, o =>
    {
        ConfigureBearer(o, jwt.OfficeAudience);
        o.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var validator = context.HttpContext.RequestServices.GetRequiredService<OfficeTokenValidator>();
                if (!await validator.IsValidAsync(context.Principal, context.HttpContext.RequestAborted))
                    context.Fail("The office account session is no longer valid.");
            },
        };
    })
    .AddJwtBearer(AuthSchemes.Public, o => ConfigureBearer(o, jwt.PublicAudience));

builder.Services.AddSingleton<IAuthorizationPolicyProvider, PermissionPolicyProvider>();
builder.Services.AddSingleton<IAuthorizationHandler, PermissionHandler>();
builder.Services.AddAuthorization(options =>
{
    // Secure by default: any endpoint without [AllowAnonymous] needs a signed-in employee.
    // A pending password change blocks everything except the SignedIn endpoints (/auth/me, /auth/change-password).
    options.FallbackPolicy = new AuthorizationPolicyBuilder(AuthSchemes.Office).RequireAuthenticatedUser()
        .RequireAssertion(ctx => !ctx.User.HasClaim(c => c.Type == AppClaims.MustChangePassword)).Build();
    options.AddPolicy(AuthPolicies.SignedIn, p => p.AddAuthenticationSchemes(AuthSchemes.Office).RequireAuthenticatedUser());
});

// Rate limits per client IP on the sign-in endpoints (brute force and case-number enumeration).
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = (ctx, ct) => new ValueTask(ctx.HttpContext.Response.WriteAsJsonAsync(
        ApiResponse<object>.Fail("Too many attempts. Please wait a moment and try again."), ct));

    RateLimitPartition<string> PerIp(HttpContext ctx, int limit) =>
        RateLimitPartition.GetFixedWindowLimiter(ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = limit, Window = TimeSpan.FromSeconds(security.RateLimitWindowSeconds) });

    options.AddPolicy(RateLimitPolicies.StaffSignIn, ctx => PerIp(ctx, security.StaffSignInRequestsPerWindow));
    options.AddPolicy(RateLimitPolicies.PublicVerify, ctx => PerIp(ctx, security.PublicVerifyRequestsPerWindow));
});

builder.Services.AddControllers()
    // Enums travel as names ("InProgress"), matching the client's shared enums.
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
    .ConfigureApiBehaviorOptions(options =>
{
    // Validation errors use the same ApiResponse envelope as everything else.
    options.InvalidModelStateResponseFactory = ctx => new BadRequestObjectResult(ApiResponse<object>.Fail(
        "One or more fields are invalid.",
        ctx.ModelState.Where(e => e.Value?.Errors.Count > 0)
            .ToDictionary(e => e.Key, e => e.Value!.Errors.Select(x => x.ErrorMessage).ToArray()),
        ctx.HttpContext.TraceIdentifier));
});
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi(options => options.AddDocumentTransformer((document, _, _) =>
{
    // Lets Swagger UI send the staff JWT via its "Authorize" button.
    document.Components ??= new OpenApiComponents();
    document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
    document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
    };
    document.Security ??= [];
    document.Security.Add(new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = [],
    });
    return Task.CompletedTask;
}));
var corsOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [];
if (corsOrigins.Length == 0 || corsOrigins.Any(origin => !IsCorsOrigin(origin)))
{
    throw new InvalidOperationException(
        "Configure Cors:Origins with one or more exact HTTP or HTTPS portal origins.");
}

const string corsPolicy = "AngularClient";
builder.Services.AddCors(options =>
{
    options.AddPolicy(corsPolicy, policy =>
        policy.WithOrigins(corsOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()); // needed for the refresh-token cookie
});

static bool IsCorsOrigin(string? origin)
{
    if (string.IsNullOrWhiteSpace(origin) || !Uri.TryCreate(origin, UriKind.Absolute, out var uri))
    {
        return false;
    }

    return (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
        && string.Equals(origin, uri.GetLeftPart(UriPartial.Authority), StringComparison.OrdinalIgnoreCase);
}

var app = builder.Build();

Permissions.Load(app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot"));

app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    // Swagger UI at /swagger. Development only; it is served before the strict CSP middleware below.
    app.UseSwaggerUI(options => options.SwaggerEndpoint("/openapi/v1.json", "PM Case Management API v1"));
    await DbSeeder.SeedAsync(app.Services);
}
else
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h.XContentTypeOptions = "nosniff";
    h.XFrameOptions = "DENY";
    h["Referrer-Policy"] = "no-referrer";
    h.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
    h.CacheControl = "no-store";
    await next();
});

app.UseCors(corsPolicy);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
