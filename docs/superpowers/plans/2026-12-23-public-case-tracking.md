# Public Portal SRS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the SRS public service catalog, case intake, verified tracking, and applicant response endpoints with the public portal UI, without changing staff UI or staff-only APIs.

**Architecture:** Keep staff configuration and employee-facing endpoints out of scope. Add persistence/contracts for staff-configured service versions, case workflow progress, information requests, attachments, idempotency, and outbox events. Implement only public routes guarded by the existing public verification token, then connect the public portal to those route contracts. Storage and SMS integrations must report unavailable until real providers are configured.

**Tech Stack:** ASP.NET Core 10, EF Core SQL Server, xUnit/InMemory tests, Angular 22, existing shared form components and API service; use a maintained .NET JSON Schema validator for service form validation.

**Spec:** `docs/superpowers/specs/public-case-tracking.md` (derived from the user-supplied SRS, Sections 3–7)

## Global Constraints

- Do not modify staff-portal client UI, staff-only API routes, or staff configuration workflows.
- Public case reads/writes require `AuthSchemes.Public` and must scope every lookup/mutation to the token's `case_id` and tenant; retain the existing rate limiter for accountless verification.
- Use only active staff-configured service schemas, fields, allowed file types, byte limits, required flags, and request definitions; reject missing/invalid configuration.
- No public file URLs or unauthenticated document access. Never claim a pre-signed URL, upload, SMS, or notification was delivered unless a real provider confirms it.
- Public intake and applicant responses require `Idempotency-Key`; identical retries replay the original result, while changed response payloads conflict.
- Persist case/request/event/outbox data; surface persistence/provider errors explicitly.

## Review Focus

- Public token for case A attempts to track/respond to case B — reject without exposing B's data.
- Intake retry reuses an `Idempotency-Key` with changed data, or another client uses that key — return deterministic conflict/previous result without duplicate cases.
- Service is inactive/version changes between catalog load and submit — reject rather than validating against a different form version.
- Required field omitted, undeclared property supplied, invalid schema value, required document absent, or optional document absent — reject only violations of configured rules.
- Unknown/expired info request, file type/size mismatch, invalid/missing storage config, or outbox write failure — no success-shaped response and no partial case mutation.

---

### Task 1: Persist SRS public domain and contracts

**Files:**
- Create: `PM_Case_Managemnt_API\Models\Case\ServiceDefinition.cs`
- Create: `PM_Case_Managemnt_API\Models\Case\CaseWorkflow.cs`
- Create: `PM_Case_Managemnt_API\Models\Case\ClientUpdateRequest.cs`
- Create: `PM_Case_Managemnt_API\Models\Case\ClientUpdateRequest.cs` (contains `ClientUpdateRequest` and `ClientUpdateSubmission`)
- Create: `PM_Case_Managemnt_API\Models\Case\Attachment.cs`
- Create: `PM_Case_Managemnt_API\Models\Common\OutboxEvent.cs`
- Create: `PM_Case_Managemnt_API\Models\Case\PublicIdempotencyRecord.cs`
- Modify: `PM_Case_Managemnt_API\Models\Case\CaseRecord.cs`
- Modify: `PM_Case_Managemnt_API\Data\AppDbContext.cs`
- Create: `PM_Case_Managemnt_API\Migrations\<timestamp>_PublicPortalSrs.cs`
- Modify: `PM_Case_Managemnt_API\Migrations\AppDbContextModelSnapshot.cs`
- Test: `PM_Case_Managemnt_API.Tests\PublicPortalServiceTests.cs`

**Interfaces:**
- `ServiceDefinition` is versioned and marks whether it is active/external; it stores the JSON Schema, public metadata, document requirements, and workflow-definition reference read by the public catalog.
- `CaseWorkflow.cs` persists immutable workflow snapshots, ordered stages/subcases, and append-only case events with a public-visibility flag.
- `CaseRecord` stores the selected service version, submitted form snapshot, workflow snapshot reference, and SLA due date so later staff edits do not rewrite in-flight public cases.
- `ClientUpdateRequest` stores active field/document requirements; submissions store validated values and attachment metadata.
- `Attachment` stores generated object key, original safe display name, declared/detected media type, byte size, checksum, and scan state—not file bytes. Unscanned files remain unavailable.
- Idempotency records are unique by tenant plus key; outbox events are append-only and committed with the case mutation.

- [x] **Step 1: Write failing persistence tests** named `GetServices_ReturnsOnlyActiveExternalVersionsAndPublicFields`, `CreateCase_SnapshotsServiceVersionAndDeduplicatesClient`, `CreateCase_ReusesIdempotencyKeyWithoutDuplicate`, and `GetTrack_ExcludesStaffOnlyEvents`.
- [x] **Step 2: Run `dotnet test PM_Case_Managemnt_API.Tests --filter FullyQualifiedName~PublicPortalServiceTests`** and confirm the new cases fail before implementation.
- [x] **Step 3: Add the described entities, EF relationships/indexes, and migration** while preserving existing cases and enum values.
- [x] **Step 4: Test that staff-only event fields and attachment storage keys are not in public projections.**
- [x] **Step 5: Run focused tests and inspect the generated migration** for FK, unique/index, and delete behavior.

### Task 2: Implement SRS public APIs

**Files:**
- Create: `PM_Case_Managemnt_API\DTOS\Case\PublicCaseDtos.cs`
- Create: `PM_Case_Managemnt_API\Controllers\Case\PublicServicesController.cs`
- Create: `PM_Case_Managemnt_API\Controllers\Case\PublicCasesController.cs`
- Create: `PM_Case_Managemnt_API\Controllers\Case\PublicAttachmentsController.cs`
- Create: `PM_Case_Managemnt_API\Services\CaseMGMT\PublicCaseService.cs`
- Create: `PM_Case_Managemnt_API\Services\CaseMGMT\PublicServiceCatalogService.cs`
- Create: `PM_Case_Managemnt_API\Services\Common\IPresignedUploadProvider.cs`
- Modify: `PM_Case_Managemnt_API\Program.cs`
- Modify: `PM_Case_Managemnt_API.Tests\PublicPortalServiceTests.cs`
- Modify: `PM_Case_Managemnt_API\PM_Case_Managemnt_API.csproj`

**Interfaces:**
- `GET /api/v1/public/services` reads active external service versions and public form/document metadata.
- `POST /api/v1/public/cases` validates the selected schema/version, upserts a client by tenant/National ID, creates case + initial events/outbox atomically, enforces `Idempotency-Key`, and returns the case number.
- Existing `POST /api/v1/public/auth/verify` remains the only National ID/case-number verification entry point.
- `GET /api/v1/public/cases/track?caseNumber=...` and `POST /api/v1/public/cases/{caseNo}/respond` require `AuthSchemes.Public`; route/query case numbers must match the signed `case_id`/`case_number` claims.
- `POST /api/v1/attachments/presign` accepts only declared requirement/file metadata. Intake uploads use a short-lived grant bound to the active service version and document requirement; response uploads also require the case-scoped public token. `IPresignedUploadProvider` is configured by deployment; return an explicit service-unavailable error if no provider/scanner exists.
- Response completion closes only that request, appends a public case event, and returns the case to `InProgress` only when no active applicant requests remain.

- [x] **Step 1: Write failing API/service tests** named `Track_RejectsCaseNumberThatDiffersFromPublicToken`, `CreateCase_QueuesNotificationOutboxTransactionally`, `Respond_RequiresActiveRequestAndConfiguredRequiredFields`, `Respond_CompletesCaseOnlyWhenNoOpenRequestsRemain`, and `Presign_RejectsFilesOutsideRequirementAndReturns503WithoutProvider`.
- [x] **Step 2: Run focused API tests** and confirm invalid, unauthorized, stale, and duplicate cases fail.
- [x] **Step 3: Implement DTOs, public controllers/services, JSON Schema validation, and provider port**; do not add staff-only routes.
- [x] **Step 4: Test absent object-storage/SMS/scanner paths** and ensure APIs return explicit unavailable/queued states rather than fabricated URLs, unscanned file access, or delivery confirmations.
- [x] **Step 5: Run `dotnet test PM_Case_Managemnt_API.Tests`** and `dotnet build PM_Case_Managemnt_API`.

### Task 3: Connect the public portal to public APIs

**Files:**
- Create: `PM_Case_Managemnt_CLIENT\src\app\shared\models\public-case.models.ts`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\auth\public-access.service.ts`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\http-interceptors\auth.interceptor.ts`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\shared\services\api.service.ts`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\pages\public\case-status\case-status.component.ts`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\pages\public\track\track.component.html`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\pages\public\track\track.component.ts`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\pages\public\track\track.component.css`
- Test: `PM_Case_Managemnt_CLIENT\src\app\pages\public\case-status\case-status.component.spec.ts`
- Test: `PM_Case_Managemnt_CLIENT\src\app\pages\public\track\track.component.spec.ts`

**Interfaces:**
- `PublicAccessService` exposes typed methods for `GET /v1/public/services`, `POST /v1/public/cases`, existing verify, `GET /v1/public/cases/track`, and response/presign operations.
- Keep the public JWT in memory only. On 401/expiry, clear case data and return to the tracking verification form.
- The existing track page's tab becomes functional service intake; tracking uses the current verification path, then renders the dynamic public case view and active requests.
- Dynamic form controls/constraints and document accept/size text come from the API; unavailable presign/SMS states are presented explicitly.

- [x] **Step 1: Add UI tests** named `TrackComponent_RendersSchemaDrivenServices`, `CaseStatus_RendersVariablePublicTimelineAndSubcases`, `ResponseForm_EnforcesConfiguredRequiredFieldsAndDocuments`, and `TrackComponent_ShowsStorageUnavailableWithoutDroppingFormValues`.
- [x] **Step 2: Run targeted component tests** and confirm fixed timeline/placeholder intake fail those cases.
- [x] **Step 3: Add typed models/API methods** matching Task 2 and preserve the existing in-memory public-token behavior.
- [x] **Step 4: Implement catalog, intake, verified tracking, and response screens** without touching staff portal components/routes.
- [x] **Step 5: Test refresh after submission and verify failed API calls preserve unsent form values.**

### Task 4: Verify SRS public boundary and regression safety

**Files:**
- Test: `PM_Case_Managemnt_API.Tests\PublicPortalServiceTests.cs`
- Test: `PM_Case_Managemnt_CLIENT\src\app\pages\public\case-status\case-status.component.spec.ts`
- No staff-portal client files and no staff-only API routes may be added or modified.

**Interfaces:**
- API and frontend DTOs must use the same JSON property names, enum spellings, idempotency header, and upload requirement IDs established in Tasks 2 and 3.
- Staff service definitions and information requests are read-only inputs from later staff workflows; missing data must result in empty catalog/requests or an explicit unavailable state, never default forms.
- A retry after a response was saved but its HTTP result was lost reuses the same key; changed data under that key returns 409 and creates no second submission.

- [x] **Step 1: Exercise a representative SRS service** with dynamic required fields/documents, two workflow subcases, and a public timeline.
- [x] **Step 2: Exercise duplicate intake, expired request, mismatched public token, missing service configuration, and unavailable SMS/storage provider paths.**
- [x] **Step 3: Run `npm run build:public`, `npm run build:staff`, `dotnet test PM_Case_Managemnt_API.Tests`, and `dotnet build PM_Case_Managemnt_API`.**
- [x] **Step 4: Inspect changed paths** and confirm no staff portal UI or staff-only endpoint/controller changed.

### Task 5: Close public security and response-retry regressions

**Files:**
- Modify: `PM_Case_Managemnt_API\Services\Common\PublicAccessService.cs`
- Modify: `PM_Case_Managemnt_API\Helpers\Security\Hashing.cs`
- Modify: `PM_Case_Managemnt_API\Models\Case\ClientUpdateRequest.cs`
- Modify: `PM_Case_Managemnt_API\Data\AppDbContext.cs`
- Modify: `PM_Case_Managemnt_API\Services\CaseMGMT\PublicCaseService.cs`
- Modify: `PM_Case_Managemnt_API\Controllers\Case\PublicCasesController.cs`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\auth\public-access.service.ts`
- Modify: `PM_Case_Managemnt_CLIENT\src\app\pages\public\case-status\case-status.component.ts`
- Test: `PM_Case_Managemnt_API.Tests\SessionSecurityTests.cs`
- Test: `PM_Case_Managemnt_API.Tests\PublicPortalServiceTests.cs`
- Test: `PM_Case_Managemnt_CLIENT\src\app\pages\public\case-status\case-status.component.spec.ts`
- Create: `PM_Case_Managemnt_API\Migrations\<timestamp>_PublicResponseIdempotency.cs`

**Interfaces:**
- Public verification returns summaries only for external cases; fixed-time National ID comparisons accept different input lengths safely.
- `POST /api/v1/public/cases/{caseNo}/respond` accepts a required `Idempotency-Key`, replays identical submissions, and returns conflict for changed payloads or an already-completed request.
- The client generates one UUID per active request and retains it across retries; it discards the key after refresh confirms that request is no longer active.

- [x] **Step 1: Add regression tests** for internal-case verification, unequal-length National IDs, missing response key, identical retry replay, and changed-payload conflict.
- [x] **Step 2: Implement the public case-source filter, safe constant-time hash comparison, and response idempotency persistence/API contract.**
- [x] **Step 3: Keep one client key per active response request and verify it is reused on retry.**
- [x] **Step 4: Generate the EF migration and verify `dotnet ef migrations has-pending-model-changes` reports no pending changes.**
- [x] **Step 5: Run focused and full API tests/build, focused UI tests, and both production portal builds.**
