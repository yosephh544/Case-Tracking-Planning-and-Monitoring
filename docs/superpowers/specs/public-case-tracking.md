# Public Portal SRS Implementation Spec

## Goal

Implement the public-facing portal and its public API surface from the supplied *SRS — Dynamic Case Management & Service Request System*, focusing on public service discovery/intake, verified tracking, and responding to employee information requests.

## Source requirements

- Section 3: FR-03 Service & Form Builder; FR-04 Accountless Client Intake & Tracking; FR-07 Notifications & SMS.
- Section 4: accountless public intake and the information-request/response lifecycle.
- Sections 6–7: public REST API catalog and public portal security.

## User decisions and boundaries

- Implement public client UI and public-use API endpoints now.
- Do not modify staff portal UI, staff-only API routes, or staff configuration workflows.
- The future staff portal will configure case types, workflow snapshots, dynamic fields, document requirements, allowed file types, and size limits. Public endpoints consume these records; they do not hard-code service types or request definitions.
- The public portal remains accountless and uses the existing case-number + National ID verification flow and short-lived case-scoped public token.
- Keep any unavailable SMS/object-storage integration explicit. Do not claim that a message was delivered or an upload completed unless the provider confirms it.

## Current-repository constraints

- The API currently exposes only public case verification. There is no public service catalog/intake, case workflow/subcase/event/request, attachment, or outbox API/model.
- Existing SMS templates are configurable, but no SMS gateway sender/worker is registered.
- No object-storage provider or pre-signed upload implementation exists.
- The public track page has a placeholder "Submit a request" tab and a status page with a fixed timeline.
- Staff-side case type, queue, and case detail UI are placeholders; do not change those client files or add staff management endpoints in this phase.

## Public API scope

Implement the SRS public routes, preserving the existing JWT verification boundary:

- `GET /api/v1/public/services`: return active external services and versioned public form/document metadata, public fee definitions, public status labels, and SLA targets supplied by staff configuration. Do not expose internal routing/unit data.
- `POST /api/v1/public/cases`: validate a public application against the selected service version, deduplicate/upsert the accountless client by National ID, create the case idempotently using `Idempotency-Key`, and return the case number and public tracking information.
- Existing `POST /api/v1/public/auth/verify`: keep as the National ID + case-number verification entry point.
- `GET /api/v1/public/cases/track`: require the public token and return current case status, public timeline, subcase/stage progress, and active information requests. Include the case's service code/version for scoped response-upload grants. Reject a case number that does not match the token claim.
- `POST /api/v1/public/cases/{caseNo}/respond`: require the public token, match `caseNo` to the token, validate the active information request, and persist submitted fields and uploaded-document references.
- `POST /api/v1/attachments/presign`: implement the public contract and validate service/request requirement, case scope, file type, and size. The endpoint must fail explicitly when no object-storage provider is configured; do not invent a fake signed URL.

## In scope

- Public catalog and dynamic external case intake using the active service definition and its published form schema.
- Case-number issuance, National ID deduplication, and idempotent public intake.
- Live verified case tracking, with dynamic public timeline and workflow/subcase state from backend records.
- Dynamic applicant response forms and document requirements for active employee information requests; required and optional rules are enforced server-side.
- Persist response events and transactional outbox records for the SRS notification events when configured. An outbox row is not a delivered SMS or visible staff notification.
- Add the API-side persistence/contracts the future staff portal needs to supply service definitions and information requests, without adding staff management APIs or UI.

## Out of scope / explicit integration gaps

- Staff portal configuration screens/APIs, employee case handling, assignment UI, and staff notification inbox.
- Choosing or implementing a vendor-specific object-storage adapter until the deployment provider is selected. Public presign calls report unavailable until configured.
- SMS gateway/OTP delivery worker. Keep the existing National ID verification path; enqueue required notification events and report delivery only after a real sender confirms it.
- Antivirus scanning integration until a scanner is selected. Files remain quarantined/unavailable until a successful scan result exists.
- Internal case creation, staff-only case endpoints, reports, and workflow execution/assignment engine.

## Acceptance criteria

1. The public client loads active service definitions and builds the intake form from the returned schema without hard-coded case types.
2. A valid public intake creates one case per idempotency key, links repeated National IDs to the existing accountless client, and returns a usable case number.
3. Verified tracking refreshes current status, public events, workflow/subcase progress, and active requests from the API rather than relying on a fixed four-step client timeline.
4. The applicant can submit only fields/documents declared by the active request. Required fields/documents are enforced server-side; optional ones remain optional.
5. A response is persisted once, adds a public event, and enqueues its notification event. The case returns to `InProgress` only when no active client request remains.
6. Pre-sign/upload calls reject unknown requirements, expired requests, invalid type/size, and token/case mismatch. No direct public file URL is returned.
7. Missing staff configuration, SMS delivery, storage provider, or malware scanner produces an explicit unavailable/error state, never a success-shaped fallback. Unscanned files are not accessible.
8. All public case reads/writes are scoped to the verified token's case and tenant. National ID/case-number lookup remains rate-limited and enumeration-resistant.
9. No staff UI files or staff-only API routes are changed or added.

## Dynamic form contract

Read and validate the published JSON Schema from the selected active service version. At minimum, the public renderer must support the schema controls already requested for the tracking response flow: `text`, `textarea`, `date`, `number`, `select`, and `checkbox`. Select values/options, required state, and validation rules come from the server schema; the API independently validates the submitted values. Do not accept undeclared properties.
