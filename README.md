# PM and Case Management

Initial .NET 10 API and Angular client foundation.

## Run locally

Start the API:

```powershell
dotnet run --project PM_Case_Managemnt_API
```

Requires SQL Server. The Development connection string in
`PM_Case_Managemnt_API/appsettings.Development.json` uses `localhost` with Windows authentication;
change it if your instance differs. In Development the API applies migrations and seeds on start:

- Office portal: username `admin`, password `Admin@12345`
- Public portal: case `UTL-2026-000001`, National ID `ID-12345678`

For any other environment set `ConnectionStrings__DefaultConnection` and `Jwt__Key` (32+ characters)
as environment variables or user-secrets, and run `dotnet ef database update` before deploying.

The API listens at `http://localhost:5163`; its health endpoint is
`http://localhost:5163/api/health`.

In separate terminals, start both Angular portals:

```powershell
cd PM_Case_Managemnt_CLIENT
npm install
npm run start:public
```

```powershell
cd PM_Case_Managemnt_CLIENT
npm run start:staff
```

The public customer portal runs at `http://localhost:4200`; the private employee
portal runs at `http://localhost:4201`. Both use the same Angular workspace.

The Development API configuration explicitly allows these two origins. For
Staging and Production, configure exact portal origins as environment variables
on the API host, for example:

```text
Cors__Origins__0=https://cases.example.com
Cors__Origins__1=https://staff.example.com
```

Use the real scheme, host, and port for each portal (no trailing slash or wildcard),
then restart the API. Startup fails with a clear error if an environment has no
valid CORS origins configured. Credentialed auth requests require exact origins.

## Production client builds

Before building, replace `example.com` in
`PM_Case_Managemnt_CLIENT/src/environments/environment.public.ts` and
`environment.employees.ts` with your production API and public portal hostnames.
Then run from `PM_Case_Managemnt_CLIENT`:

```powershell
npm run build:public
npm run build:staff
```

Deploy `dist/public` to the public IIS site and `dist/employees`
to the employee IIS site. These are separate static builds; they do not choose
or listen on IIS ports. Configure the IIS bindings, HTTPS certificates, and
Angular route fallback separately. Add the deployed portal origins to the API's
`Cors:Origins` setting before restarting the API.

## Authentication

- **Office portal** (`/office`): username + password. The browser sends only a SHA-256 digest of the
  password; the API stores a PBKDF2 hash of that digest. Access tokens (JWT, 15 min) are kept in memory;
  the rotating refresh token is an HttpOnly, SameSite=Strict cookie. Five failed attempts lock the
  account for 15 minutes, and a replayed refresh token signs the user out everywhere.
- **Public portal** (`/track`): no account. Case Number + National ID returns a 30-minute token that
  only works on `/api/v1/public/*` endpoints for that case.

## Shared building blocks

API: `ApiResponse<T>` envelope, `PagedRequest`/`PagedResult<T>` + `ToPagedResultAsync()`, shared enums
(`Models/Common/Enums.cs`), `BaseEntity`/`TenantEntity` (rowversion concurrency, tenant query filters),
`[HasPermission(Permissions.X)]`, `ICurrentUser` (tenant, org scope), global error handler,
rate limiting and security headers. Every endpoint requires a signed-in employee unless marked
`[AllowAnonymous]`.

Client: `ApiService` (unwraps `ApiResponse`), `SharedModule` components (`app-form-field`,
`app-button`, `app-alert`, `app-pagination`, `app-brand`), shared enums/models, `authInterceptor`,
and `officeAuthGuard` (add `data: { permission }` to a route to require a permission).

Mobile functionality is not implemented yet.
