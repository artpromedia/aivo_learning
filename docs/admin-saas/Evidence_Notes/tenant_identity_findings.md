# Tenant, identity and access lifecycle audit

Pinned source: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY@0d620ed2113c6ceb23440757a7a759c1f07dd343` (root tree `5e6d69199c43fbff231028c842fe3878d6f512dd`). Audit date: 2026-11-09. Sources were fetched through the GitHub connector at this exact ref. Current fetched sources and per-subtree manifests are under `platform-admin-audit/tenant-source/`.

All 70 fetched source/test files were independently Git-blob-hash matched against the corresponding current subtree manifest; 70/70 match. The verification ledger is `platform-admin-audit/source_blob_verification.csv`. This is a source review, not a production penetration test or deployment certification. No external accounts, invites, configuration, or repository files were changed. DB-backed suites and browser journeys were inspected but not executed. An implemented handler, a committed test, and an observed deployed success are separate evidence levels.

## Existing functionality that must be preserved

| Journey | Current authority chain and persistence |
|---|---|
| Platform tenant directory and profile | `apps/platform-admin/src/app/platform/tenants/TenantsClient.tsx:151` requests the keyset directory through the platform BFF. `services/admin-svc/src/routes/platform.ts:2013` enforces TenantRead and queries `tenants`; details proxy identity. Profile PATCH at `:2139` writes `tenants`. |
| Suspend/reactivate and seat override | Platform API helpers at `apps/platform-admin/src/lib/platform-api/index.ts:42` call real admin routes. `services/admin-svc/src/routes/platform.ts:2069`, `:2105`, and `:2247` update `tenants` with capability gates; suspend and seat changes additionally require named fresh step-up grants. |
| Provision organization and first administrator | `ProvisionWizard.tsx:109` → `platform-api/index.ts:117` → `identity/api/admin/pilots`. `services/identity-svc/src/routes/pilots.ts:62` creates a real tenant, delegates pilot entitlement to billing, audits, then creates a hashed invitation through `src/lib/district-onboarding.ts`. This is implemented; see gaps below about engagement intent and recovery. |
| Managed platform operator access | `AccessClient.tsx` uses runtime-validated directory/action contracts in `operator-lifecycle.ts`. `services/identity-svc/src/routes/staff-v1.ts:529` registers real operations, not a proposed-only stub despite older frontend header prose. The shared live actor guard is `staff.ts:58`; operations use `runAdminOperation` (`staff-v1.ts:614`, `:947`) for transaction, audit/outbox and durable receipts. Self, last-admin and privileged-seat restrictions exist (`:276`). Suspension and role change delete sessions (`:697`, `:719`, `:736`). |
| Customer school directory/create/detail | `apps/web/src/app/admin/district/schools/page.tsx:98` calls the real create API. `services/identity-svc/src/routes/district.ts:524`, `:585`, `:636` read/create/detail real `schools` with verified tenant constraints. Update exists at `:701`; UI completeness is narrower, as noted below. |
| District/school revocation | District staff deactivation at `identity/src/routes/district.ts:1701` and school teacher deactivation at `src/routes/school.ts:875` use durable admin operation transactions and session deletion. Do not replace these with another ad hoc implementation. |
| School/teacher CSV import | `apps/web/src/components/admin/CsvBulkImport.tsx:126` calls real validate/run APIs; `admin-svc/src/routes/staff-school-import.ts:145` onward writes schools, invitations, existing staff and assignments. Validation/error downloads, idempotent matching, hashed invites and email outcome counters exist. Their authorization/target protections need repair. |
| SSO | `identity/src/routes/org-sso.ts:453` onward reads/writes `district_settings.sso_config`; secrets use an encryption envelope; TXT verification performs DNS; OIDC testing performs discovery; enforcement is step-up gated and consulted at password login. `:237` explicitly documents that the dry-run is configuration/discovery, not a real IdP sign-in. A live IdP E2E sign-in remains unobserved. |
| SCIM | `identity/src/routes/scim.ts:237` hashes the supplied token, loads the live non-revoked `scim_tokens` row and binds its tenant; scoped Users/Groups handlers and child-role protections exist. POST delegates canonical roster upsert, DELETE delegates soft deactivation. It is not a placeholder API. |
| Login/refresh tenant suspension | `identity/src/lib/released-family.ts:145` is a DB-derived tenant access decision with the explicitly defined released-family exception. `routes/auth.ts:1068`, `:1607`, `:1986`, `:2273`, `:3249`, `:4086` consult it across login, refresh, PIN, invitation and workspace switching. Avoid claiming suspended tenants can simply log in/refresh normally. |

Two hierarchy stores exist: identity/customer admin reads `schools` (FK to `tenants`), while tenant-svc topology uses `tenant_service_districts`, `tenant_service_schools` and roster staging tables (`tenant-svc/src/persistence.ts:3`; `routes/districts.ts:81`; `routes/schools.ts:63`). Both have real DB paths and row-level tenant checks. Source inspection here does not establish a universal synchronization contract between these stores. Do not call the production database path an in-memory stub: the Map branches are explicit optional-DB dev/test paths.

## Verified gaps and repair requirements

### TI01 — P1: live revocation is enforced on the staff plane but not the common platform authority path

The strong live guard at `identity/src/routes/staff.ts:76` reads the current account role/deactivatedAt and, for a sid-bound token, its unexpired session row. It rejects stale role, suspended account and deleted sessions. However, `admin-svc/src/lib/namespace-guards.ts:36` and `src/lib/auth.ts:44`, plus `identity/src/lib/platform-authz.ts:29`, only call shared JWT verification and evaluate embedded role/permission claims. `packages/security/src/index.ts:441` verifies signature, issuer, expiry, token family and special impersonation rules; ordinary JWTs do not get a live account/session lookup there.

The platform cookie reader only opens the sealed cookie (`apps/platform-admin/src/lib/auth/session.ts:58`); claim validation is structural audience/issuer/role/MFA checking (`claims.ts:85`). `mint.ts:114` re-mints the cookie's role, permissions and original sid without asking identity for current authority. Thus deletion of session rows by the managed lifecycle does not itself make an already-issued ordinary token fail the inspected tenant reads and low-risk mutations, and the valid platform cookie can re-mint stale claims. High-risk step-up and live staff endpoints are separate guards and must not be described as universally bypassed.

SCIM PUT/PATCH change primary role/deactivatedAt directly (`scim.ts:448`, `:475`, `:518`, `:567`), and shared roster DELETE only sets deactivatedAt (`services/roster-core.ts:173`). These paths also do not revoke session rows locally.

- Backend: factor the existing live staff authority decision into an authoritative shared service/guard used for every platform capability decision, tenant-sensitive customer decision and token renewal. Bind user, session, current role/permissions or authorization revision, acting tenant and membership. Fail closed when authority cannot be confirmed. Define revocation behavior for Clerk-backed session IDs. Reconcile SCIM, additional-role changes, legacy edits, role changes and tenant moves through the same invalidation policy.
- Frontend: on AUTHORITY_REVOKED/permission revision change, clear sensitive cached results, stop automatic retries, terminate the affected surface and require fresh authorized sign-in or workspace selection. Never continue from stale cookie claims.
- Integration: log in as real operator A, issue token/cookie, suspend/change role/revoke sessions using operator B, then use A's original bearer and A's BFF after original token expiry against tenant directory, tenant PATCH, operator directory and allowed platform reads. Require denial before data/mutation. Include scope/membership changes and a different browser session. Test the existing approved released-family exception separately.

### TI02 — P1: registered legacy admin routes bypass the managed operator lifecycle

`services/identity-svc/src/routes/admin.ts:975` registers POST `/api/admin/create-team-member` with only `users.manage` capability checking (`:977`), without step-up. Its schema includes PLATFORM_ADMIN (`:994`), and the handler inserts the requested role (`:1044`), returning a temporary password (`:1078`). It does not invoke the canonical managed operator restrictions, forced credential change, operation receipt or invitation outbox.

PUT `/api/admin/users/:id` (`:318`) requires step-up but assigns body role/tenantId/email directly (`:335`) without managed last-admin, privileged-seat, assignable-role, version, tenant-membership/school relationship or session invalidation handling. DELETE (`:372`) only deactivates the row; reset-password (`:466`) writes a new passwordHash and returns a plaintext temporary credential (`:506`) without the newer forced-change/session deletion path.

These routes remain registered (`identity/src/index.ts:468`). The platform-admin BFF allowlist does not expose these generic writes; that reduces UI exposure but does not remove the direct registered backend contract. This is not evidence the Access UI itself uses the weak route.

- Backend: remove/deprecate these mutation routes with a typed refusal or delegate them to the canonical identity operation domain. Make PLATFORM_ADMIN/privileged bootstrap a separate explicitly authorized policy. Require operation-specific fresh step-up, server-computed action eligibility, expected revision, reason, safe DTO, forced first credential establishment, durable audit/outbox/receipt and session invalidation for every reachable alias. Tenant moves must be explicit migrations with membership, school, roster and ownership reconciliation, not a single users.tenant_id assignment.
- Frontend: use the canonical managed contracts everywhere; show unavailable/deprecated actions explicitly and link to the supported access workflow. Never display or retain temporary credentials.
- Integration: enumerate all registered user/staff/create-team-member/role/reset aliases and prove identical denials for self-lockout, last admin, privileged seat, unsupported target role, changed target version, cross-tenant school/membership, revoked actor and replay. Confirm old endpoints cannot mint a PLATFORM_ADMIN seat using only a general users.manage bearer.

### TI03 — P1: generic user update returns credential-bearing database columns

PUT `/api/admin/users/:id` uses unrestricted `.returning()` (`identity/src/routes/admin.ts:348`) and returns the row (`:368`). The DB row includes `passwordHash`, `totpSecretEncrypted`, MFA lock state and provider identifiers (`packages/db/src/schema/users.ts:16`). `identity/src/routes/schemas.ts:75` uses a passthrough response, and its common helper allows additional properties (`:1`). Unlike the selected-field GET detail, this mutation can serialize credential material to an authorized admin client. No live response was requested during this audit.

- Backend: return an explicit safe DTO with an allowlist/strict response serializer; never include password hashes, TOTP ciphertext, provider IDs, credential/reset/invite secrets or internal counters. Apply the same rule to every identity mutation.
- Frontend: avoid persisting raw user responses; use the typed safe DTO.
- Integration: update a seeded user containing non-null passwordHash/TOTP/provider data and assert those fields are absent from raw HTTP JSON and logs, including error/receipt paths.

### TI04 — P1: CSV imports bypass school scope and target account type protections

`admin-svc/src/routes/staff-school-import.ts:38` admits SCHOOL_ADMIN. The effective scope is only the caller's tenant (`:106`). School imports update any school matched by tenant/name (`:181`), with no campus constraint. Teacher import resolves all tenant schools (`:249`), selects any user by tenant/email (`:270`), then unconditionally writes that account's primary role to TEACHER/SPED_LEAD and possibly schoolId (`:276`), adding an assignment. It does not check that the existing account is eligible staff, that the actor manages that campus, or that a referenced school is authorized. This can re-role a same-tenant child, parent or admin account and permits a school administrator to target a sibling campus. It bypasses the explicit child/family role-conflict protections in `identity/src/services/roster-core.ts:57`.

- Backend: derive both tenant and managed-school scope from live authority. Restrict school creation/organization-wide changes to district authority. Resolve target account type before any update; forbid child/family/admin re-roling through teacher import. Use canonical staff provisioning/assignment APIs, preserving multi-school assignments and explicit primary-school semantics. Recheck permissions at execution, not only preview. Use durable idempotency/batch receipts and per-row atomic operations.
- Frontend: show the server-resolved tenant and campus; prohibit ungranted school choices; surface row-specific role conflict/forbidden school results; do not offer organization-wide import to school-scoped actors.
- Integration: school A admin imports school B name/email, parent email, learner email, district admin email and another tenant's email. All unauthorized changes must leave users/schools/assignments/sessions unchanged. Include self-demotion and last-admin targets, preview/run authority changes and replay.

### TI05 — P1/P2: provisioning intent and partial-success recovery do not survive E2E

The wizard offers `pilot | subscription` (`ProvisionWizard.tsx:14`, `:197`) and reviews the chosen label (`:275`), but the submitted input omits engagement (`:109`) and always calls createPilot (`:118`). The real backend always writes `settings.pilot` (`identity/src/routes/pilots.ts:135`) and calls `/api/billing/internal/pilots/provision` (`:148`). Selecting Subscription therefore still creates a pilot; only the default duration changes.

After entitlement succeeds, the backend writes audit and creates/sends the invite (`pilots.ts:185`). If invite email dispatch fails, it honestly returns 502 with committed district/invite IDs and resend guidance (`:220`). The generic frontend mutation client discards these structured resources on errors (`platform-api/client.ts:80`, `:140`), and the wizard only shows a generic error (`ProvisionWizard.tsx:121`). It cannot navigate to or reconcile the provisioned tenant/invite. createPilot does not supply the optional idempotency key accepted by the generic client. A separate HTTP billing call plus compensating delete is not a cross-service transaction; timeout/unknown-outcome behavior must be verified, not called atomic because a frontend comment says so.

Success next-step links point to relative `/admin/district/schools/import` and `/admin/district/teachers/import` (`ProvisionWizard.tsx:162`). Those routes belong to apps/web and do not exist in the current platform-admin route tree; no audience/session handoff is present in this code.

- Backend: use explicit engagement and commercial-authorization contracts, or remove unsupported Subscription selection until the existing sales/order fulfillment flow is used. Return/re-read a durable operation with separate tenant, entitlement, invitation and delivery states; support same-key replay after lost response, timeout and email failure. Do not compensate an unknown billing success by guessing.
- Frontend: preserve committed/partial/unknown states and operation identifiers; offer view tenant, resend invitation and reconcile actions; never imply no tenant exists merely because email failed. Retain the key until receipt recovery. Route customer import through the approved customer origin and audited handoff or show an actionable onboarding instruction with actual supported destination.
- Integration: pilot versus subscription selection must persist the intended lifecycle; inject loss after billing commit, audit failure, invite failure, network loss after server commit, duplicate clicks and browser reload. Require one tenant/entitlement/invitation and truthful recovery. Test every result-page link from the platform-admin host.

### TI06 — P2: several mutations commit state before separate audit/history writes

Tenant suspend/reactivate/PATCH/seat override update `tenants` before calling appendAudit (`admin-svc/src/routes/platform.ts:2081`, `:2113`, `:2164`, `:2266`). A later audit failure cannot roll the preceding write back. Role grants/revokes similarly write then audit (`identity/src/routes/user-roles.ts:195`, `:239`). SCIM audit is explicitly swallowed after mutations (`identity/src/routes/scim.ts:67`, `:93`). CSV loops commit rows before a terminal audit (`staff-school-import.ts:179`, `:206`, `:263`, `:346`), and the browser best-effort records only school import history after success (`apps/web/src/components/admin/CsvBulkImport.tsx:134`), which is lost on response loss/tab close.

- Backend: reuse the existing runAdminOperation pattern for committed mutation + immutable audit + durable outbox/receipt within one DB transaction. Preserve external-delivery state separately. Store batch row outcomes server-side as work completes; never depend on a browser's follow-up POST to create authoritative execution history. Add expected versions for concurrent tenant settings/seat/state writes. Define validated reason requirements server-side.
- Frontend: distinguish committed/pending/failed/unknown receipts; retry with the same key, reconcile by operation ID and show per-row partial outcomes.
- Integration: inject audit/outbox/history failure and crash between mutation phases; assert transactional rollback or a recoverable durable state, a consistent receipt and no duplicate delivery. Include concurrent edit/seat cap/suspension and replay.

### TI07 — P2: tenant read models invent or conflate commercial facts; seats silently truncate at scale

The tenant API aliases `tenants.licensingTier` as `plan` (`admin-svc/src/routes/platform.ts:2030`), even though the DB documents this as B2C_PARENT_PAY/B2B_SEAT_LICENSED rather than subscription plan (`packages/db/src/schema/tenants.ts:8`). Frontend adapters map B2C_FAMILY and unknown types to district, null seats to 0 and unknown status to active (`TenantsClient.tsx:40`; duplicated server adapter `platform-api/server.ts:493`). The drawer substitutes Enterprise when plan is missing (`TenantDrawer.tsx:47`, `:107`). These are real placeholder claims in an otherwise wired UI: null seatLimit is explicitly unlimited in the DB (`tenants.ts:16`).

The seat endpoint uses `LIMIT 1000` without pagination/truncation metadata and computes totals only over that limited list (`platform.ts:2197`, `:2231`). It can present partial fleet totals as complete when the B2B tenant count exceeds 1000.

- Backend: separate organization type, licensing model, subscription plan/status, cap source and nullable/unlimited seat semantics; return source freshness and explicit unavailable states. Paginate seat rows and compute true aggregate totals independently, or label bounded results.
- Frontend: preserve family/unknown/unavailable/nullable states; show actual contract plan when known, no Enterprise fallback; show Unlimited separately from zero; expose truncation/pagination and data provenance.
- Integration: seed family, nonprofit, foundation, district, null plan, null seatLimit, zero cap, unexpected status and >1000 tenants; compare raw response, grid, drawer and fleet totals. No fabricated labels or zero substitution.

### TI08 — P2: supported school update/status mutation lacks a completed journey on the audited school screens

`identity/src/routes/district.ts:701` supports scoped PUT of school details and status, with SchoolWrite gating. The current schools page provides Add/Import/navigation (`apps/web/src/app/admin/district/schools/page.tsx:129`), and detail is read-only (`schools/[id]/page.tsx:65`). No edit/inactivate/restore control is wired on these audited pages. This is a bounded UI completeness finding, not proof no other administration route exists. Tenant deletion/archive is not established as an advertised contract in this review; suspension/reactivation already exist and must not be mislabeled missing.

- Backend: define supported school active/inactive/archive/restore lifecycle, validation, linked learner/staff/classroom behavior, seat/account effects, audit and reversible restoration. Do not infer that a freeform status string already delivers safe archival.
- Frontend: wire the existing update path for permitted profile fields and implement the approved lifecycle actions with affected-record preview, reason, pending/conflict/error and durable receipt states.
- Integration: authorized district editor updates profile, inactivates and restores school; denied school/other-tenant actor cannot mutate; verify directory/detail/staff/learner/class views and roster synchronization retain consistent status semantics.

## Evidence and test limits

Inspected current committed tests:
- `services/identity-svc/tests/p5-staff-v1.test.ts:102`: directory/invitation/action-grant/receipt lifecycle; session deletion asserted at `:251`; it does not demonstrate revoked bearer refusal on unrelated admin-svc tenant routes.
- `services/identity-svc/tests/platform-staff-lifecycle.test.ts:280`: self/privileged-seat restrictions on managed paths.
- `services/admin-svc/tests/tenant-update.test.ts:39`: rename and audit happy path; auth/invalid inputs at `:75`; no injected audit failure/concurrent expected-version test in this file.
- `services/admin-svc/tests/staff-school-import.test.ts:77`: missing-token/non-admin denial and district happy-path/idempotent import; no sibling-school or child/parent/admin target collision exercised in the inspected file.
- `apps/platform-admin/src/app/api/bff/[svc]/[...path]/__tests__/bff-session-expiry.test.ts:4`: mocks the session reader/minter; proves remint behavior and step-up forwarding, not DB revocation freshness.
- `services/identity-svc/tests/scim-users.test.ts`: SCIM lifecycle contract checks exist, with additional conformance suites in the current manifest; their existence is not evidence a live external IdP/SCIM tenant succeeded.

These DB-backed tests skip without DATABASE_URL; they were not run in this source-only audit. Cross-service/browser acceptance should use disposable seeded tenants and real service boundaries, inspect persistence and authority denial, and retain receipts/log evidence. No test should send live customer invitations.

## Recommended implementation order

1. TI01–TI04: close shared authority and alternate-path/DTO/import target gaps across all registered aliases.
2. TI05–TI06: complete intent, operation durability, delivery truth and recovery.
3. TI07–TI08: finish honest read models, scale behavior, school editing and lifecycle UI.
4. Run the negative authorization and fault-injection journeys through the actual platform/customer origins, BFFs, service processes and disposable DB; report blocked/unverified separately from passed.

