---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Parent App — Phase 2 & 3 status and remaining-work plan

This tracks the production-readiness phases for the B2C parent/care-team flow.
Phase 0 (security) and Phase 1 (gating + lifecycle UI) are complete. This doc
records what landed in Phase 2/3 and gives a concrete, codebase-grounded plan
for the items that are architecture-level and intentionally deferred.

## Done in Phase 2/3

- **Link provenance + RBAC invariant.** `learner_teachers.source`
  (`parent_invited` | `district`, migration `0128`) makes "a parent-invited
  teacher never gains classroom/district scope" an explicit, tested property.
  See `services/family-svc/src/routes/collaboration.ts` (set at invite-create
  and teacher→parent accept) and the invariant test in
  `services/family-svc/test/collaboration.test.ts`.
- **Accept/decline notifications.** When an invitee responds, the inviting
  parent gets an inbox notification (`notifyParentOfInviteResponse`).
- **Invite deep link.** Real `/accept-invite?token=…&email=…` page
  (`apps/web/src/app/accept-invite/`), token-bound, with an open-redirect-safe
  sign-in round-trip (`returnTo` in `signInWithRole`).
- **Report viewer/download.** Parent report PDFs now contain real mastery / IEP
  / lesson content (`ReportsView.buildReportLines`).
- **Per-tenant invite quota (Phase 3 slice).** `checkInviteRateLimit` now
  enforces a tenant-wide ceiling above the per-user limit, with pure-function
  unit tests (`services/family-svc/test/invite-rate-limit.test.ts`).
- **Dashboard aggregation (Phase 1 carryover).** `GET /api/family/learners/:id/dashboard`
  collapses the home's three reads into one.

## Remaining — plan

### 1. OpenAPI completeness (mechanical, ~1–2 days)

Services already generate OpenAPI from Fastify route schemas via
`@fastify/swagger` (served at `/docs`). The gap is **coverage**: many routes
(e.g. the engagement/mastery/lesson-runs/dashboard reads in
`engagement.ts`) are registered without a `{ schema }`, so they're absent or
under-described in the generated spec.

Concrete steps:
1. Attach a `schema` (params + response) to every parent-flow route. The
   `schemas.ts` pattern already used by `parent-dashboard.ts` is the template.
2. Add a CI gate: boot each service, fetch `/docs/json`, and fail if any
   registered route is missing from the spec or lacks a response schema. This
   converts coverage from a convention into an enforced invariant (mirrors the
   `check:schema-drift` guard for DB migrations).
3. Snapshot the generated spec into `packages/api-client/openapi/` and generate
   a typed client, so the web/mobile adapters consume a contract instead of
   hand-written URL strings.

### 2. Central API gateway (architecture; do when service count/traffic warrants)

Today each service authenticates independently and the web BFF
(`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`) is the de-facto gateway
for browser traffic only. Mobile and service-to-service traffic bypass it.

Proposal: a single ingress gateway that owns auth verification, rate limiting,
per-tenant quotas, and request logging/tracing — so those concerns live in one
audited choke-point rather than being re-implemented per service.

- **Options.** A managed gateway (Kong / Envoy / APISIX) if we want
  off-the-shelf plugins, or a thin Fastify gateway if we want to reuse the
  existing `@aivo/security` token logic. Given the codebase is already
  Fastify + a shared security package, a thin Fastify gateway is the
  lower-friction first step.
- **Incremental migration.** Front `family-svc` first (highest B2C traffic),
  move the per-tenant invite quota out of `collaboration.ts` and into the
  gateway as a general per-tenant limiter, then onboard the other services.
  No big-bang cutover.

### 3. Caching (architecture; pairs with the gateway)

Two layers, in priority order:

1. **Server-side read-through cache** for hot, derive-heavy reads — the
   dashboard aggregate, mastery, and reports. A shared Redis read-through keyed
   by `(learnerId, domain)` with a short TTL (30–60s) and explicit invalidation
   on the relevant writes (lesson completion, mastery update, IEP change). This
   is the real win and is best added behind/at the gateway.
2. **HTTP caching for the browser.** Note that the web BFF currently forwards
   only `content-type` from upstream responses (it strips `cache-control`). To
   let the browser cache per-user reads (e.g. the dashboard aggregate with
   `cache-control: private, max-age=30`), the BFF must forward `cache-control`.
   That's a small, additive change but it alters shared proxy behavior, so it
   should ship deliberately alongside the endpoints that opt in — not as a
   blanket flip.

### 4. Multi-gateway billing (conditional — only if expanding beyond the US)

`billing-svc` is single-gateway (Stripe). Non-US expansion would require
porting the multi-gateway abstraction from `aivo-platform`. This is gated on a
product decision about target markets and is not needed for US launch; defer
until that decision is made.
