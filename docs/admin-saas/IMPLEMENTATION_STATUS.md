# AIVO SaaS repair — development status

This is an implementation-in-progress record, not a SaaS readiness certificate.
The uploaded scope remains **81 staff pages, 15 staff handlers, 68 customer pages,
36 capability workstreams and 30 acceptance scenarios**. Restoring source files
does not close a route, workflow, or acceptance scenario.

## Implemented in this change

- Separate staff preview at `/control-plane/`, preserving the original staff
  session name, audience, role checks, MFA handlers and service BFF allowlist.
  Customer administration remains in the customer app. Production staff HTML
  and API enforce the staff host allowlist and configured Cloudflare Access.
  The shared preview host is a development-only arrangement.
- Original identity, admin and billing services run on internal loopback ports.
  Service owners, original schemas, jobs and policies were retained.
- All 388 original database migrations were replayed into an isolated
  `aivo_platform` schema. Existing `public` customer/BFF tables were not
  converted, replaced or deleted. The restoration script is development-only,
  resumable and refuses production. It is not a deploy/startup hook.
- A shared service-side authority check rejects platform access when its
  canonical login session is missing/expired, its user is deactivated, or its
  current role/tenant differs from the signed token. Staff cookie reads also
  revalidate with identity; an old signed cookie alone is insufficient.
- The legacy create-team-member route refuses internal/platform roles and
  directs callers to managed operator invitations instead.
- Finalized/unpaid invoice notifications do not grant paid subscription or
  Focus state. Only paid event types with a paid invoice count as settlement.
  Missing provider `paid_at` remains null. A paid invoice cannot be overwritten
  by an out-of-order open/failure notification.
- An unconfigured/failed provider plan change returns a typed failure or
  reconciliation-required state before local plan/seat updates or success audit.
  A provider-backed subscription without a configured target price is refused.
- Support PATCH validates the resulting resolution state, clears resolution
  when reopening, checks assignee eligibility, detects concurrent updates,
  and commits its update, audit and timeline together.
- Staff list adapters recognize actual `rows`, `accounts` and `jobs` envelopes.
  Missing billing measurements remain unknown, not zero. Job identity,
  schedule and freshness use the service's scheduler fields.
- Provisioning no longer silently creates a pilot for a subscription selection.
  Unsupported direct subscription creation is explicitly disabled and linked to
  the governed deal path. This is a safety fix, **not completion** of subscription
  onboarding. Pilot receipts display durable returned identifiers.

## Evidence so far

- Frontend production build: passed.
- API production bundle build: passed.
- Existing customer/API migration smoke tests: 10 passed after updating the
  invalid-login expectation for the now-restored identity service.
- SaaS regression tests: 4 passed, covering payment classification, truthful
  DTO missingness, support resulting-state rules, and actual canonical DB
  revocation/support PATCH behavior. Test fixture changes roll back.
- Identity, admin and billing health endpoints respond. This proves basic
  process/database availability, not dependent-provider readiness.
- Staff invalid-credential submission reaches real identity and is refused.
- Staff browser regression: passed for sign-in, invalid credentials,
  signed-out private deep-link redirection, private loader denial and mobile
  overflow. The async loading fallback and accidental browser crypto dependency
  found during this check were repaired.
- Full authenticated operator journeys and provider sandbox transactions have
  **not** been run. No privileged session was forged to bypass those checks.

## Still open — do not mark the archive complete

- First authorized staff account and a usable MFA delivery/enrollment path.
  No fake staff identity, known-password operator seed, or MFA bypass was added.
- Payments/email/provider sandbox connections, other domain services,
  production service orchestration and production secret/host configuration.
- Complete authority convergence for delegated grants, SCIM and all legacy
  customer mutation aliases; the current-session check is only one defense.
- Full onboarding/subscription intent, partial-result recovery and idempotency.
- Full tenant/campus lifecycle, import scope, IEP dependency and scale fixes.
- True fleet-wide aggregates/pagination, multi-currency revenue provenance,
  financial period reconciliation, cross-invoice projection ordering, and
  complete enterprise deal/refund/coupon/grant state machines.
- Governed export filters/snapshots/review/release and durable download access;
  privacy owner execution, retention/legal holds and source coverage.
- Runtime flag/config consumers and CAS, overlapping incident resolution and
  durable notifications. Existing in-memory development alert delivery is
  **not** durable completion evidence.
- All advertised intelligence/content/device source integrations, complete
  route/action accessibility, localization, responsive and role journey matrix.
- Every remaining acceptance scenario and restart/retry/concurrency/provider
  failure/release-readback evidence required by the uploaded contract.

The original CSVs and audit evidence are preserved alongside this document.
The generated `Current_*` CSVs retain every original row and mark partial
coverage explicitly. They must not be interpreted as full acceptance passes.

## Authority repair batch — partial implementation, not task completion

Detailed command/evidence/blocker mapping:
[`Evidence_Notes/authority-repair.md`](Evidence_Notes/authority-repair.md).

- Native UUID-backed customer sessions now receive the same live session/user
  checks as staff. Switched workspaces validate their active membership and
  role rather than being mistaken for home-tenant sessions. Claimed additional
  roles are intersected with current tenant-bound role rows; historical
  extra-role records cannot cross the staff/customer boundary.
- SCIM user creation, replacement, patch and deactivation commit their audit
  with the user change. PUT/PATCH lock and compare the authorized user version.
  Authority-changing writes revoke native login sessions; changed emails lose
  their old verification. Shared roster writers reject internal staff and
  non-provisionable account collisions, including parent/learner accounts.
- SCIM checks token expiration, scheduled revocation and resource scope.
  Pathless PatchOps and enterprise role attributes are parsed before writing.
  Unsupported operations/attributes and malformed filters are refused instead
  of silently succeeding or broadening the query. User pages have stable ID
  ordering and count-only requests are supported.
- Legacy generic user mutation aliases cannot update/deactivate/reactivate/reset
  internal staff. Customer aliases return explicit safe DTOs and commit
  mutation/session invalidation/audit together. Role and tenant moves are
  refused pending the governed reconciliation flow; **this refusal is a
  safety repair, not completed role or tenant migration**. Customer password
  resets force rotation; reactivation now requires step-up.
- Additional-role writes commit audit and session invalidation together,
  serialize with identity changes, and avoid duplicate writes/audits on replay.
  Granting internal staff roles through the additional-role alias is refused.
  Delegated permission grants/revocations also commit their audit atomically,
  serialize duplicate grants, and preserve the original revocation receipt.

Evidence: `admin-saas-authority.test.ts` plus `admin-saas-regression.test.ts`
ran together: **9 tests passed, 0 skipped**. They exercise canonical development
database transactions and actual in-process service handlers. They are not
browser, external IdP, provider, production, or full acceptance evidence.
All fixture transactions roll back; no real customer billing/deletion was used.

The identity service TypeScript check was attempted and **did not pass**:
the imported workspace has conflicting Drizzle type versions and unresolved
Fastify/pdf-parse declarations. Passing runtime regressions do not waive this
compilation blocker.

Still open in this authority workstream: older sid-less and external identity
sessions, native-session validation in unrestored services, full
suspension/released-family convergence, assignment/ownership/verification
reconciliation for identity moves, complete school import/batch policies,
SCIM group atomicity, scoped grant/role UI and all real authenticated
step-up/retry/concurrency/browser acceptance. Other commerce, fleet, export,
privacy, operations, integration and UI workstreams listed above are unchanged
and remain open. The required **36 capability and 30 acceptance rows** are
retained; none is promoted to a complete acceptance pass by this batch.

## Commands

```sh
# Development database only; never run against production:
node imported-packages/db/scripts/restore-development.mjs

# Managed workflows:
# artifacts/aivo: web
# artifacts/platform-admin: web
# artifacts/api-server: API Server
# platform-services

pnpm --filter @workspace/scripts exec tsx --test src/admin-saas-regression.test.ts
pnpm --filter @workspace/scripts exec tsx --test src/admin-saas-authority.test.ts src/admin-saas-regression.test.ts
node --test scripts/src/migration-smoke.test.mjs
pnpm --filter @workspace/scripts exec node src/staff-browser-smoke.mjs
```

Development signing material is derived/generated at application runtime from
the existing secret and stored only in ignored local runtime storage. The
production guards do not allow these development defaults. Never print, copy
into documentation, or commit the generated keys.
