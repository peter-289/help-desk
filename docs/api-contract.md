# Helpdesk API Contract

Status: frontend contract as consumed by `src/api/http` for FE-1. The frontend speaks only to
`HelpdeskApi` (`src/api/ports/index.ts`) and maps wire DTOs to camelCase domain types inside
`src/api/http`. Wire DTOs live only in `src/api/http/dto.ts` and mappers in `src/api/http/mappers.ts`.

Every endpoint below is marked **final** (backend M5 route table, may be built against) or
**provisional** (backend M6 to M8, reconcile before go-live; see `docs/backend-change-requests.md`).

## Conventions

- **Base URL:** `VITE_API_BASE_URL` (for example `http://localhost:8000`). All paths below are relative
  to that base.
- **Wire encoding:** JSON with `snake_case` field names. Instants are ISO-8601 UTC strings with
  milliseconds (for example `2026-06-15T10:00:00.000Z`). The adapter maps them to camelCase domain
  objects; unknown response fields are ignored and missing required fields raise `ApiError` `kind: 'parse'`.
- **Headers sent by the frontend:**
  - `Accept: application/json, application/problem+json`
  - `Content-Type: application/json` when a request has a JSON body (signed upload requests carry the
    file MIME type instead).
  - `X-Request-ID`: client-generated id matching `^[A-Za-z0-9._-]{8,64}$`; echoed back in the success
    response header when provided, otherwise the client keeps its generated id.
  - `Authorization: Bearer <access token>` from in-memory state only (never persistent storage, cookies,
    URL or logs). Present on authenticated routes and on `/v1/auth/password/change`,
    `/v1/auth/logout`, `/v1/auth/logout-all`, `/v1/auth/step-up`, `/v1/auth/sessions*`.
  - `X-Helpdesk-Client: web` and `credentials: 'include'` only on `/v1/auth/*` calls (the refresh cookie
    is HttpOnly, `SameSite=Strict`, `Secure`, path `/v1/auth`). All other calls use `credentials: 'omit'`
    and never send the cookie.
  - `Idempotency-Key`: required on `POST /v1/tickets` and `POST /v1/tickets/{id}/follow-up`. Replaying
    the same key returns the original ticket.
- **Pagination:** keyset pagination via query `cursor` and `limit`; responses are
  `{ "items": [...], "next_cursor": string | null }`. `next_cursor` is `null` on the final page.
- **Concurrency:** lifecycle mutations send `expected_version` (the `version` last read by the client).
  A stale version returns `409` with problem type `urn:helpdesk:problem:conflict`.
- **Errors:** all failures use `application/problem+json` with `type`, `title`, `detail`, optional
  `request_id` and optional `errors[{ loc, type, msg }]` for validation failures. The adapter maps them
  to `ApiError` (`kind: 'http' | 'network' | 'timeout' | 'aborted' | 'parse' | 'step_up'`, `status`,
  `problemType`, `title`, `detail`, `requestId`, `retryAfterS`, `fieldErrors`, `retryable`). Response
  bodies other than the parsed problem, request bodies and tokens are never included in errors.
- **Problem type slugs (provisional list, BCR-8):** `unauthenticated`, `forbidden`, `not-found`,
  `conflict`, `validation`, `slot-unavailable`, `rate-limited`, `unavailable`, `refresh-in-progress`,
  `step-up-required` (also signalled by `WWW-Authenticate: Bearer error="insufficient_user_authentication"`
  on `401`).
- **Token refresh:** on `401` from a non-auth route the adapter performs a single-flight
  `POST /v1/auth/refresh` (shared by concurrent requests, serialized across tabs with Web Locks when
  available), then retries the original request once. Refresh `401` emits `signed_out('expired')`.
  Refresh `409 refresh-in-progress` waits `Retry-After` capped at 2 seconds and retries up to 2 times,
  then signs out. Step-up `401` becomes `kind: 'step_up'` and is never retried.
- **Timeout/cancellation:** every request has a deadline (`AbortSignal.timeout`, combined with the caller
  signal). Caller abort produces `kind: 'aborted'`; deadline expiry produces `kind: 'timeout'`. Network
  failures produce `kind: 'network'`. None of these leak request content.
- **Rate limiting / availability:** `429` may carry `Retry-After` (seconds or HTTP date), exposed as
  `retryAfterS`; `503`/`504` are marked `retryable: true`.
- **Attachment upload flow (provisional, BCR-6):** `POST /v1/tickets/{id}/attachments` creates a pending
  attachment record and returns `{ attachment, upload_url, upload_method }`; the client uploads directly
  to `upload_url` without an `Authorization` header; the client polls `GET /v1/attachments/{id}` until
  `scan_status` leaves `pending` (or the retry budget is exhausted, returning the latest status).

## Auth and account

| Method | Path | Availability | Auth | Request body / query | Response (2xx) |
|---|---|---|---|---|---|
| POST | `/v1/auth/register` | final | none | `{ display_name, email, password, department }` | `201 { user_id, email, requires_verification }` |
| POST | `/v1/auth/verify-email` | final | none | `{ token }` | `204` |
| POST | `/v1/auth/resend-verification` | final | none | `{ email }` | `204` |
| POST | `/v1/auth/login` | final | none | `{ email, password }` | `{ kind: "authenticated", principal, access_token, expires_at }` or `{ kind: "mfa_required", challenge_token }` or `{ kind: "mfa_enrollment_required", challenge_token }` |
| POST | `/v1/auth/refresh` | final | refresh cookie | `{}` | `{ access_token, expires_at }`; may return `409 refresh-in-progress` |
| POST | `/v1/auth/mfa/verify` | final | none (challenge token) | `{ challenge_token, code }` | `{ principal, access_token, expires_at }` |
| POST | `/v1/auth/mfa/enroll/start` | final | none (challenge token) | `{ challenge_token }` | `{ secret, otpauth_url, recovery_codes[] }` |
| POST | `/v1/auth/mfa/enroll/confirm` | final | none (challenge token) | `{ challenge_token, code }` | `{ principal, access_token, expires_at }` |
| POST | `/v1/auth/logout` | final | bearer | empty | `204`; clears refresh cookie |
| POST | `/v1/auth/logout-all` | final | bearer | empty | `204`; revokes all sessions and clears cookie |
| POST | `/v1/auth/password/forgot` | final | none | `{ email }` | `204` (uniform response; no account enumeration) |
| POST | `/v1/auth/password/reset` | final | none | `{ token, password }` | `204` |
| POST | `/v1/auth/password/change` | final | bearer | `{ current_password, new_password }` | `204` |
| POST | `/v1/auth/step-up` | final | bearer | `{ code }` | `{ principal }` with refreshed `mfa_verified_at` |
| GET | `/v1/auth/sessions` | final | bearer | — | `{ items: Session[] }` (`id, user_id, created_at, last_seen_at, user_agent, ip_address, current`) |
| DELETE | `/v1/auth/sessions/{id}` | final | bearer (step-up) | — | `204` |
| GET | `/v1/users/me` | final | bearer | — | `{ id, email, display_name, roles[], permissions[], department, active, email_verified, mfa_enabled, mfa_verified_at, timezone, created_at, updated_at }` |
| PATCH | `/v1/users/me` | final | bearer | `{ display_name, department, timezone }` | same shape as `GET /v1/users/me` |

`Principal` fields mapped from `/v1/users/me`: `id`, `email`, `display_name`, `roles[]`,
`permissions[]`, `mfa_enabled`, `mfa_verified_at`, `email_verified`, `timezone` (BCR-1).

## Tickets, comments, attachments and solutions

| Method | Path | Availability | Auth | Request body / query | Response (2xx) |
|---|---|---|---|---|---|
| GET | `/v1/tickets` | provisional | bearer | query: `scope` (`mine`/`queue`/`all`), `status`, `q`, `priority`, `category_id`, `cursor`, `limit`, `sort` | `Page<TicketSummary>` |
| POST | `/v1/tickets` | provisional | bearer | `+ Idempotency-Key`; `{ title, description, priority, category_id }` | `201 Ticket` |
| GET | `/v1/tickets/{id}` | provisional | bearer (scoped) | — | `TicketDetail` (`ticket, requester, assignee, category, events[], comments[], attachments[], solution_versions[], appointment, linked_tickets[]`) |
| GET | `/v1/tickets/{id}/events` | provisional | bearer (scoped) | — | `{ items: TicketEvent[] }` |
| POST | `/v1/tickets/{id}/claim` | provisional | bearer | `{ expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/assign` | provisional | bearer (step-up) | `{ assignee_id, expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/start` | provisional | bearer | `{ expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/classify` | provisional | bearer | `{ complexity, category_id, expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/resolve` | provisional | bearer | `{ expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/confirm` | provisional | bearer | `{ expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/still-broken` | provisional | bearer | `{ expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/reopen` | provisional | bearer | `{ expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/cancel` | provisional | bearer | `{ reason, expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/link` | provisional | bearer | `{ parent_ticket_id, expected_version }` | `Ticket` |
| POST | `/v1/tickets/{id}/follow-up` | provisional | bearer | `+ Idempotency-Key`; `{ title, description, priority, category_id }` | `201 Ticket` |
| POST | `/v1/tickets/bulk-reassign` | provisional | bearer (admin, step-up) | `{ ticket_ids[], assignee_id }` | `Ticket[]` |
| GET | `/v1/tickets/{id}/comments` | provisional | bearer (scoped) | — | `{ items: Comment[] }` (internal notes omitted for requesters) |
| POST | `/v1/tickets/{id}/comments` | provisional | bearer | `{ body, internal }` (`internal` requires staff permission) | `Comment` |
| GET | `/v1/tickets/{id}/attachments` | provisional | bearer (scoped) | — | `Attachment[]` |
| POST | `/v1/tickets/{id}/attachments` | provisional | bearer | `{ name, size, mime_type }` | `{ attachment, upload_url, upload_method? }` (`upload_method` defaults to `PUT`) |
| PUT | signed `upload_url` | provisional | signed URL, no bearer | raw file bytes, `Content-Type: <mime_type>` | `2xx` (body ignored) |
| GET | `/v1/attachments/{id}` | provisional | bearer (scoped) | — | `Attachment` (`scan_status`: `pending`/`clean`/`infected`/`failed`) |
| GET | `/v1/tickets/{id}/solution` | provisional | bearer (scoped) | — | `{ versions: SolutionVersion[] }` |
| PUT | `/v1/tickets/{id}/solution` | provisional | bearer (staff) | `{ steps: string[], expected_version }` | `TicketDetail` |
| PUT | `/v1/tickets/{id}/solution/progress` | provisional | bearer (requester/owner) | `{ version, step_id, completed }` | `SolutionVersion` |

`Ticket` includes `version` and optional `allowed_actions[]` (BCR-3). `TicketSummary` fields:
`id, number, title, status, priority, complexity, category_id, category_name, requester_id,
requester_name, assignee_id, assignee_name, created_at, updated_at, version`. `TicketEvent` fields:
`id, ticket_id, type, actor_id, at, message, data?`.

## Appointments, categories, metrics, admin and notifications

| Method | Path | Availability | Auth | Request body / query | Response (2xx) |
|---|---|---|---|---|---|
| GET | `/v1/appointments` | provisional | bearer (scoped) | query: `scope` (`upcoming`/`past`/`all`) | `Appointment[]` |
| POST | `/v1/tickets/{id}/appointments` | provisional | bearer | `{ slots: [{ start, end }], expected_version }` | `Appointment` |
| POST | `/v1/appointments/counter` | provisional | bearer | `{ ticket_id, slots: [{ start, end }], expected_version }` | `Appointment` (increments `rounds`) |
| POST | `/v1/tickets/{id}/appointments/accept` | provisional | bearer | `{ slot_id, expected_version }` | `Appointment` (`confirmed`) |
| POST | `/v1/tickets/{id}/appointments/outcome` | provisional | bearer | `{ outcome, note?, expected_version }` | `Appointment` (`completed`/`no_show`) |
| POST | `/v1/appointments/{id}/cancel` | provisional | bearer | `{ reason? }` | `Appointment` (`cancelled`) |
| GET | `/v1/categories` | provisional | bearer | — | `{ items: CategoryNode[] }` (recursive `children[]`) |
| POST | `/v1/categories` | provisional | bearer (admin) | `{ name, parent_id }` | `201 Category` |
| PATCH | `/v1/categories/{id}` | provisional | bearer (admin) | `{ name?, parent_id?, active?, order?, expected_version? }` | `Category` |
| GET | `/v1/admin/metrics/dashboard` | provisional | bearer (admin) | query: `days` (default 30, accepts 30/90) | `DashboardMetrics` (BCR-4) |
| GET | `/v1/admin/users` | provisional | bearer (admin, step-up) | query: `q`, `cursor`, `limit` | `Page<User>` |
| PATCH | `/v1/admin/users/{id}` | provisional | bearer (admin, step-up) | `{ roles?, active? }` | `User` |
| GET | `/v1/admin/audit` | provisional | bearer (admin, step-up) | query: `q`, `actor_id`, `resource_type`, `from`, `to`, `cursor`, `limit` | `Page<AuditEntry>` |
| POST | `/v1/admin/audit/verify` | provisional | bearer (admin, step-up) | empty | `{ valid, checked_entries, verified_at, broken_at?, message }` |
| GET | `/v1/notifications` | provisional | bearer | query: `unread_only`, `cursor`, `limit` | `Page<Notification>` |
| PUT | `/v1/notifications/{id}/read` | provisional | bearer | empty | `Notification` |
| PUT | `/v1/notifications/read-all` | provisional | bearer | empty | `204` |
| GET | `/v1/notifications/preferences` | provisional | bearer | — | `{ email_updates, in_app_updates, appointment_reminders }` |
| PUT | `/v1/notifications/preferences` | provisional | bearer | same shape | same shape |

`Appointment` fields: `id, ticket_id, status, rounds, slots[], selected_slot_id, scheduled_start,
scheduled_end, created_by, created_at, updated_at, outcome_note`. `SlotProposal`: `id, start, end,
proposed_by, status`. `DashboardMetrics` shape is documented in `src/api/http/dto.ts`
(`dashboardMetricsSchema`) and recorded in BCR-4.

## Security and visibility assumptions

- Requesters see only their own tickets; helpers see assigned and unassigned tickets; admins see all.
  Out-of-scope resources return `404 not-found`, not `403`.
- Requesters never receive internal comments or internal timeline events; the adapter enforces nothing
  beyond sending the token, and the backend/mock must filter.
- Step-up (`POST /v1/auth/step-up`) is required for `role:assign`, `user:manage`, `audit:read` and
  `session:revoke:any`; the backend signals a missing step-up with `401` plus
  `WWW-Authenticate: Bearer error="insufficient_user_authentication"`.
- The refresh cookie requires the frontend and API to share a registrable domain (BCR-10) and CORS must
  allow the headers and expose `Retry-After` and `X-Request-ID` for the exact frontend origin (BCR-7).
