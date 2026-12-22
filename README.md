# PM and Case Management

Initial .NET 10 API and Angular client foundation.

## Run locally

Create your local secrets file (git ignores it), then set `Jwt:Key` (32+ random characters):

```powershell
Copy-Item PM_Case_Managemnt_API/appsettings.Local.example.json PM_Case_Managemnt_API/appsettings.Local.json
```

Start the API:

```powershell
dotnet run --project PM_Case_Managemnt_API
```

Requires SQL Server. The Development connection string in
`PM_Case_Managemnt_API/appsettings.Development.json` uses `localhost` with Windows authentication;
change it if your instance differs. In Development the API applies migrations and seeds an empty database on start. Seed values,
including the development administrator password, are defined in `Data/SeedOptions.cs`.

- Office portal: `admin` / `Admin@12345`
- Public portal: `UTL-2026-000001` / `ID-12345678`

For any other environment set `ConnectionStrings__DefaultConnection` and `Jwt__Key` (32+ characters)
as environment variables, and apply pending migrations with `dotnet ef database update`
before deploying. The latest migration adds `Users.AuthVersion` for immediate invalidation of staff
access tokens when account status, role assignments, or role permissions change.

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

## Configuration

Don't hardcode values that differ between environments or that someone may want to change:

- API: `appsettings.json` holds token lifetimes (`Jwt`) and the password hashing, session, lockout and rate limits (`Security`).
  Environment variables override them, for example `Security__LockoutMinutes=30`. Startup fails if one is missing.
- API: field lengths and input formats are in `Helpers/FieldLimits.cs`; the client mirrors them in
  `src/app/shared/limits.ts`, along with page sizes and placeholder examples. Change both together.
- Client: URLs, ports and the app name are in `src/environments/`.

## Production client builds

The production address and ports are in `PM_Case_Managemnt_CLIENT/src/environments/production-host.ts`;
the allowed portal origins are in `PM_Case_Managemnt_API/appsettings.Production.json`. Keep the two and
the IIS bindings in step:

| Site | Address |
| --- | --- |
| Public portal | `http://196.190.251.194:4210` |
| Staff portal | `http://196.190.251.194:4211` |
| API | `http://196.190.251.194:5163` |

**Temporary:** `Security:RefreshCookieRequiresHttps` is `false` in `appsettings.Production.json` because the server runs on plain HTTP, where sign-ins and sessions can be captured on the network; set it back to `true` as soon as HTTPS is set up.

Run from `PM_Case_Managemnt_CLIENT`:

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
  the rotating refresh token is an HttpOnly, SameSite=Strict cookie. By default five failed attempts lock
  the account for 15 minutes (`Security` settings), and a replayed refresh token signs the user out everywhere.
  A session ends after 60 minutes without use (`SessionIdleMinutes`) or 12 hours in total (`SessionMaxHours`).
  Signing out also cancels access tokens already issued. Two tabs refreshing within `RefreshReuseGraceSeconds`
  are not treated as a replay.
- **Public portal** (`/track`): no account. Case Number + National ID returns a 30-minute token that
  only works on `/api/v1/public/*` endpoints for that case.
  After five wrong IDs for a case number, lookups of that case pause for 15 minutes (`PublicLookup*` settings).

## Shared building blocks

API: `ApiResponse<T>` envelope, `PagedRequest`/`PagedResult<T>` + `ToPagedResultAsync()`, shared enums
(`Models/Common/Enums.cs`), `BaseEntity`/`TenantEntity` (rowversion concurrency, tenant query filters),
`[HasPermission(Permissions.X)]`, `ICurrentUser` (tenant, org scope), global error handler,
rate limiting and security headers. Every endpoint requires a signed-in employee unless marked
`[AllowAnonymous]`.

Client: `ApiService` (unwraps `ApiResponse`), `SharedModule` components (`app-form-field`,
`app-button`, `app-alert`, `app-pagination`, `app-brand`), shared enums/models, `authInterceptor`,
and `officeAuthGuard` (add `data: { permission }` to a route to require a permission).

## Staff administration

The private staff portal has a responsive overview plus employee, organization-unit, and
role/permission pages. These pages are permission-gated in Angular and re-authorized by the API:

- `user.view` lists scoped employee accounts; `user.manage` creates accounts, updates details,
  changes status, and assigns only roles whose permissions the caller already has.
- `org_unit.manage` lists and edits units in the caller's subtree. New units must be children of
  an in-scope parent; moving or deleting units is intentionally unsupported.
- `role.manage` creates and edits tenant roles. A caller can only grant permissions present on
  their own account, and roles with broader access are not exposed for editing.

- `user.manage` can also reset a password (the user must choose a new one at next sign-in) and
  clear a lockout caused by five failed sign-ins. New accounts must change their password too; until
  they do, the API allows only `/auth/me` and `/auth/change-password`.
- `sms_template.manage` edits the SMS text for each case event (FR-07). Only the placeholders
  `{case_number}`, `{status}`, `{service_name}`, `{customer_name}` and `{due_date}` are accepted.
- `tenant.manage` edits organization settings (name, SMS sender ID).
- `audit.view` reads the audit log (FR-08). Every insert, update and delete made through the API is
  recorded with who, when, from which IP, and old/new values (password hashes, National IDs and phone numbers masked). A database
  trigger rejects UPDATE and DELETE on `AuditLogs`.

The configuration routes are `/api/v1/admin/{sms-templates,tenant,audit-logs}`. Staff tokens carry
`user_id`, `scope` (the org unit paths the user may act in), `perm` and, while a password change is
pending, `must_change_password`.

The API routes are under `/api/v1/users` and `/api/v1/admin/{org-units,roles}`. User passwords
continue to be SHA-256 digests in transit and are stored by the API with its existing PBKDF2
hasher. Status or access changes revoke refresh tokens; access tokens already issued
stop working at once.

Mobile functionality is not implemented yet.
