# Gate B Proposal 1 — Support Intake (D18: CS-1, CS-2, CS-3)

**Status:** Gate B proposal (no product code, no migration applied).
**Owner decisions applied:** D18 Choices 1, 9, 10; `staff-journeys/production-settings.md` lines 1.1–1.5 (help-center Postgres & secrets adopted as a set, pending DevOps provisioning).

## 1. What the screen shows without it
- Help-center Contact Support writes to a local/in-memory store or drops requester fields, and `apps/help-center/src/lib/support.ts:232` fails to read `ticket.id` back from `admin-svc`.
- In-product help requests from parent/teacher/district users do not land in the single `admin-svc` support queue with account context.
- `/api/health` on `help-center` reports healthy even when durable support persistence is unconfigured.

## 2. Smallest option (recommended) vs alternatives
- **Option A (smallest, recommended):** Add one internal service-authenticated intake route `POST /api/admin-svc/internal/support/intake` on `admin-svc` accepting both help-center and in-product submissions, storing requester fields (`requester_email`, `requester_name`, `requester_role`, `source_request_id`, `topic`, `tenant_id`, `user_id`) via an additive migration on `support_tickets`, returning `{ ticket: { id, caseNumber } }`, and making `help-center` fail `/api/health` when `HELP_CENTER_DB_URL` / `ADMIN_SVC_URL` is missing in production.
- **Option B:** Keep separate help-center triage inbox and sync asynchronously via a background worker. Rejected: splits the queue (violates CS-12) and adds operational failure modes.

## 3. Schema changes (Gate B)
- Additive columns on `support_tickets` (`packages/db`): `requester_email text`, `requester_name text`, `requester_role text`, `source_channel text NOT NULL DEFAULT 'console'` (`'help_center' | 'in_product' | 'console'`), `source_request_id text`, `topic text`.
- Unique partial index on `(source_channel, source_request_id) WHERE source_request_id IS NOT NULL` for idempotent retry from `help-center` / web / mobile.

## 4. Routes, permissions, and refusal tests
| Route | Auth / Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `POST /api/admin-svc/internal/support/intake` | `x-service-token` (`INTERNAL_SERVICE_TOKEN`) + `x-internal-service` in `['help-center','web','family-svc']` | Tenant from verified caller context (nullable for unauthenticated help-center) | Missing/invalid service token -> `401`; untrusted `x-internal-service` -> `403`; duplicate `source_request_id` -> idempotent `200` returning existing `ticket.id`. |
| `GET /api/health` (`apps/help-center`) | Public liveness/readiness | Service-local | Production env without durable DB/admin-svc intake config -> `503` (CS-1). |

## 5. Audit, personal data, and PR fit
- **Audit:** `admin_audit_log` + `audit_events` (`support.ticket.intake_created`) in the same transaction as ticket insert, recording actor (`source_channel` or authenticated `userId`), role, target (`ticket:<id>`), tenant, reason (`topic`), timestamp, outcome.
- **Personal data:** `requester_email` and `requester_name` are personal data. Unmasked reads restricted to `PLATFORM_ADMIN`, `SUPPORT`, `CUSTOMER_CARE` (roles with `support:read`). Retention follows support case retention (24 months after closure; erased on DSAR).
- **Receipts & idempotency:** Not a money write; idempotent on `(source_channel, source_request_id)`.
- **Fit with open PRs:** Orthogonal to B1/B4/B5/B10d; feeds B10g (`support_tickets` is the single case anchor).
