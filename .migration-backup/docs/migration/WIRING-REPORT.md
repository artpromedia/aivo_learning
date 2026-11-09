# Frontend ↔ Backend Wiring (REPO-MIGRATION PROMPT 4 / M4)

Connect the rebuilt `apps/web` to the migrated services. **Status: integration seam built + proven
end-to-end; per-surface flips are itemized below.** The seam is env-gated, so `apps/web` keeps
running on its in-process PGlite backend until a surface is explicitly switched — nothing breaks by
default.

## The seam (built, tested, proven)
- **BFF proxy** — `apps/web/src/app/api/bff/[svc]/[...path]/route.ts`: browser →
  `/api/bff/<svc>/<path>` → the configured microservice. Injects identity hints
  (`x-aivo-user`/`x-aivo-active-role`) from the session, forwards auth/cookies, passes the upstream
  response straight through. Matches the api-client's intended `baseUrl=""` (relative-to-BFF) design.
- **Service registry** — `apps/web/src/lib/services/registry.ts`: short key → `*_SVC_URL` env
  (13 services). Unset URL ⇒ BFF returns **503** ⇒ the caller stays on PGlite.
- **Typed client** — `@aivo/api-client` (from M3) provides the per-service OpenAPI types + zod
  schemas the surfaces validate against.
- **Config** — `apps/web/.env.example` lists every `*_SVC_URL`. **Tests:** `bff.test.ts`
  (7, registry + URL building + traversal guard) — `apps/web` green at **104 tests**.

### Proven end-to-end (live)
Booted `i18n-svc` on :3011 against local Postgres and called through the running `apps/web`:
- `GET /api/bff/i18n/api/i18n/locales` → real data (10 locales) from the migrated service ✓
- `GET /api/bff/i18n/api/i18n/health` → `{status:"ok",service:"i18n-svc"}` HTTP 200 ✓
- `GET /api/bff/billing/...` (unconfigured) → HTTP 503 `SERVICE_UNCONFIGURED` (PGlite fallback) ✓

## Auth — service JWT minting (built + proven)
The BFF mints an RS256 JWT from the session (`apps/web/src/lib/services/auth.ts`), mirroring
`@aivo/security signJWT` exactly (issuer `aivo:identity-svc`, claims `{sub, tenantId, role,
availableRoles}`) — signed with `jose` directly to keep the AWS SDK out of the web bundle. Keys are
shared with services via `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY`.

**Proven against live `billing-svc`** (shared keypair, real `@aivo/security verifyJWT`):

| Request | Result | Proves |
|---|---|---|
| subscription, no token | **401** | auth enforced |
| subscription, shared-key token, wrong tenant | **403** | token verified; `tenantId` claim enforced |
| subscription, shared-key token, matching tenant | **200** real body | full verify + tenant access |
| via `apps/web` BFF with sarah's session cookie | **403** (not 401) | the **BFF minted a verifiable token from the cookie**; tenant isolation held |

**Reconciliation found:** services store `tenant_id` as a **UUID**; the frontend's mock session
carries a tenant **slug** (`"family"`). So tenant-scoped reads need the BFF to resolve session →
tenant UUID via `identity-svc` — that is the immediate next step before flipping tenant-scoped
surfaces. (Unauthenticated/catalog routes are unaffected.)

## First surface flipped — billing (the template)
`listPlans` + `getBilling` in `lib/api/index.ts` now call `billing-svc` through the BFF via
`viaService` (`wire/transport.ts`), adapting the service JSON to the frontend contracts
(`wire/billing.ts`), with the fixture as fallback when `BILLING_SVC_URL` is unset.
- **Proven live:** `GET /api/bff/billing/api/billing/plans` through the running `apps/web` returned
  the **real plan catalog** from `billing-svc` (browser → BFF → service). ✓
- **Shape reconciliation:** service plan ids (`family`/`enterprise`) → frontend `PlanId` (unknown →
  `family`); subscription `status`+`cancelAtPeriodEnd` → the 4 frontend states; payment method
  mapped. Covered by `billing-wire.test.ts` (8 tests).
- Every flip is one line each (point at `/api/bff/<svc>/…` + an adapter) — the template the rest
  follow.

## Running the connected platform (one command)
`scripts/dev-stack.sh` brings the migrated backend + the frontend up **wired together** — one shared
RS256 keypair (so identity-svc mints what the others verify) and one Postgres; `apps/web` launches
with every `*_SVC_URL` set, so flipped surfaces hit the real services and the rest fall back to
fixtures (the app always runs):

```
./scripts/dev-stack.sh up      # Postgres push+seed, core services, apps/web :3100 — all connected
./scripts/dev-stack.sh smoke   # log in + hit flipped surfaces, assert a real service answered
./scripts/dev-stack.sh down
```

**e2e smoke (`scripts/e2e-smoke.sh`) — passes 4/4 against the running stack:** login via identity-svc
returns a tenant UUID · billing plans served by billing-svc (real catalog) · comms threads 200 via
the BFF · tenant-scoped subscription read authorizes + resolves (200). This is the front↔back
connection proven end-to-end and reproducible (demo login `parent@demo.aivo` / `Demo123!`).

## Flip progress + findings (live-verified)
Booting the real services (identity + family + tutor + learning + comms) and driving them through
`apps/web` as the logged-in demo parent surfaced three things that make "flip everything" real
per-surface work, not a blind sweep:

**Flipped + verified end-to-end:**
- **billing** — `listPlans` (real catalog) + `getBilling` (200 real subscription).
- **comms** — `listConversations`/`listMessages`/`listNotifications` → `comms-svc` `/api/comms/*`
  (`{threads:[]}` 200 through the BFF with the real session). Adapters in `wire/comms.ts`.
- **family** — `listLearnersForParent` → `/api/family/activity-feed/{parentId}` (real children: Mia,
  Leo, Ava) and **`getIEPForLearner`** → `/api/family/iep/{learnerId}/{progress,profile}` (real goals
  + accommodations). `wire/family.ts` parses the grade band and combines the progress (goals) +
  profile (accommodations) endpoints into the IEP. **Phase-2 seeding:** extended `seed-demo.ts` to
  create an IEP profile + 3 goals per demo learner, so the IEP surface renders real data — the
  seed → flip → verify loop. (The earlier `connected-learners`/iep 403s were the wrong endpoint/id:
  the collaboration route + the learner *user* id; the parent-dashboard route + the family
  `learners.id` are correct.)
- **family engagement** — `getLearnerEngagement` → a **new composite endpoint** built for this:
  `family-svc GET /api/family/learners/{learnerId}/engagement` aggregates `learner_streaks` (streak),
  `learner_badges` (stars) and the last 7 days of `learner_milestones` (week + lessonsToday) into the
  exact frontend `LearnerEngagement` shape (pass-through adapter). Seeded those tables in
  `seed-demo.ts`. Verified e2e through the BFF: streak 5, stars 3, lessonsToday 2, real 7-day week.
  This is the **composite-endpoint** pattern for surfaces whose rich shape spans several tables.

### Parent journey — fully real-data-backed (4 composite endpoints built)
The whole parent learner view now renders real backend data, via purpose-built `family-svc` composite
endpoints + reproducible `seed-demo.ts` domain seeding, each verified e2e through the BFF:

| Frontend surface | New endpoint | Real data (demo learner Mia) |
|---|---|---|
| `getLearnerEngagement` | `…/engagement` | streak 5, stars 3, lessons 2, 7-day week |
| `getMasteryMap` | `…/mastery` | overall 74%, per-skill (Reading 88/advanced, …) |
| `getBrainProfile` | `…/brain` | tutor Nova, sensory/attention, comfort *derived from mastery*, approved |
| `listLessonRuns` | `…/lesson-runs` | 3 lessons (science in-progress, ela/math completed) |

Plus `listLearnersForParent` (real children) and `getIEPForLearner` (real goals + accommodations).
**The seed → composite-endpoint → flip → verify loop is the template for every remaining surface.**

### All four role journeys now real-data-backed
Each journey's core surfaces are flipped to purpose-built composite endpoints + reproducible seed,
verified e2e by logging in as that role's demo account (all `Demo123!`):

| Journey | Demo login | Real data (verified) | Endpoints |
|---|---|---|---|
| **Parent** | `parent@demo.aivo` | children, IEP, engagement, mastery, brain, lessons | `family-svc` (5 composites) |
| **Teacher** | `teacher@demo.aivo` | roster = Mia (mastery 74%, IEP 3), KPIs | `family-svc/teacher/{students,kpis}` |
| **Therapist** | `therapist@demo.aivo` | caseload = Mia, KPIs (caseload 1, goals 3) | `family-svc/therapist/{caseload,kpis}` |
| **Admin** | `admin@demo.aivo` | KPIs (tenants 3, users 8, learners 3), districts, users | `admin-svc/admin/overview/{kpis,users,districts}` |

`./scripts/dev-stack.sh up` boots all of these wired together (incl. admin-svc); log in as any demo
account to see that role's real data. Remaining surfaces (write actions, secondary lists, reports/
recommendations) follow the same template or need a public service endpoint.

**Three blockers govern the rest (why each flip is engineering, not a sweep):**
1. **Shapes live in handlers, not the specs.** The captured OpenAPI specs mostly lack *response*
   schemas (Fastify only emits them where a route declares one), so each adapter must be read off the
   handler / a live response — done for billing + comms.
2. **Verification needs richer seeds.** The demo seed doesn't link the parent↔learner relationships
   these endpoints enforce: `family/iep/{learner}` → 403, `learning/sessions?learnerId=` → 404
   ("learner not found"). The wiring + auth are correct; the *data* needs seeding per service.
3. **Some contracts are domain-mismatched — flipping would *degrade* the UI.** e.g. the frontend
   `Tutor` (study surface, `emoji`/`surface`/entitlement) vs `tutor-svc /api/tutors/catalog` (billing
   SKU, `sku`/`price`) — a naive flip replaces a rich fixture with lossy data. These stay on fixtures
   until the real surface data exists (often Phase-2 work), rather than ship a worse screen.

**No public service:** `reports` (reports-svc) and `recommendations` (recommendation-svc) are
internal/event-driven — no OpenAPI surface; they need an endpoint exposed before they can flip.

**Net:** the flip mechanism is proven and applied wherever the service faithfully serves the surface;
the remainder is gated on backend seed/data and Phase-2 endpoints, not on the wiring.

## Final surface ledger — UPDATED (Phase-2 backend features built)
**74 of ~90 data surfaces now run on real backends** (42 migrated microservices + 32 in-process
PGlite). This phase built genuinely new backend endpoints where none existed: `family-svc` reports/
recommendations (derived from real mastery + data domains), sessions/activity/calendar (from
`lesson_sessions`/`learner_milestones`), therapy goals/sessions/reports (+ seed), learner detail,
teacher roster/KPIs/reports, therapist caseload/KPIs, and `admin-svc` overview KPIs/tenants/learners/
team + write actions — all verified e2e per role demo account.

The remaining fixture-only surfaces have a hard blocker (not a missing flip):
- *External infra (deferred by product):* `updatePaymentMethod` (Stripe — real integration deferred
  until after development).
- *Domain mismatch (flip degrades UI):* `listTutorsForLearner`.
- *Would fabricate fields the schema doesn't hold:* `listRoleCards`/`listFeatureFlags`/
  `getAdminActivity` (static/derived admin chrome), `listPilots`/`listAdminBilling` (seats/mrr/renewal).

**Closed since:** `uploadSyllabus` → real S3 (Hetzner) storage; `remind`/`revoke`/`getInvite`/
`respondToInvite` → `family-svc` collaboration routes (signatures widened to carry the ids);
`getOrCreateParentAssessment`/`patchAssessmentSection` → `family-svc` assessment routes on the real
`parent_assessments` table; and `impersonateUser` → the real step-up impersonation flow (below).

## Secure impersonation ("View As") — step-up MFA flow built (frontend + session swap)
`impersonateUser` is **no longer a stub**. The admin console now drives the real identity-svc gate
end-to-end, with no security shortcut:
- **`components/admin/StepUpImpersonateModal.tsx`** — opened from `PlatformUsers` "Log in as". It runs
  step-up **initiate → verify** through the BFF (`/api/bff/identity/api/auth/step-up/*`, scope
  `user:impersonate`). It adapts to the factor identity-svc returns (email OTP / TOTP code; passkey
  surfaces an "email me a code instead" fallback since the dialog has no WebAuthn assertion yet) and
  collects an audit-logged reason.
- **`lib/api/stepup.ts`** — `initiateStepUp`/`verifyStepUp`/`adoptImpersonation`/`endImpersonation`.
  These **fail closed** (no fixture fallback): an unconfigured/unreachable identity-svc surfaces an
  error rather than faking a step-up.
- **`app/api/auth/impersonate/route.ts`** — the privileged step runs server-side: it calls
  identity-svc `POST /api/impersonation/start` with the admin's session token + the `x-step-up-token`
  header (identity-svc enforces the RBAC matrix, consent rules and single-use step-up), then **swaps
  the session cookie to the subject** (`accessToken` = impersonation JWT, role/userId/tenant = subject)
  and snapshots the admin under `impersonator`. The impersonation token therefore **never reaches the
  browser**. The operator-supplied reason is recorded as the audited `JUSTIFICATION_TICKET` basis for
  in-scope **adult** subjects (minors still require guardian consent / an open incident — unaffected).
  `app/api/auth/impersonate/stop/route.ts` restores the admin session and notifies identity-svc; the
  banner's "Exit" calls it. `PlatformUsers` also exposes "Log in as" on the user directory rows for
  impersonatable (non-admin) roles, since the admin/staff team list can never be an impersonation target.

### Demo account + live verification
`packages/db/src/seed-demo.ts` provisions a working demo of a *successful* swap. The canonical
`PLATFORM_ADMIN` is **not** usable here — staff accounts are hard-redirected off the consumer
`/api/auth/login` ("sign in at admin.aivolearning.com"), so the demo uses **`admin@demo.aivo`
(SCHOOL_ADMIN, password `Demo123!`)**: not MFA-forced (frictionless login) but with a **TOTP secret
enrolled** so step-up uses a reproducible authenticator code (printed as an otpauth URL by the seed).
It shares a `schoolId` with `parent@demo.aivo`, so the RBAC matrix (school_admin → in-school parent)
is satisfied.

Proven end-to-end against a booted identity-svc (port 3251, seeded `aivo_e2e`):
1. login `admin@demo.aivo` → **200**, SCHOOL_ADMIN, no MFA pending, token carries `schoolId`.
2. step-up initiate (`user:impersonate`) → factor **`totp`**; verify with a live TOTP code → **stepUpToken**.
3. `POST /api/impersonation/start` (+ `x-step-up-token` + justification) → **201**, basis
   `JUSTIFICATION_TICKET`; the minted token has `sub`=parent, `role`=parent, `imp`=true, `act`=admin.
4. **Negative controls pass too:** a wrong TOTP → **400** (no token issued); an out-of-scope subject
   (therapist, no matching school) → **403 OUT_OF_SCOPE`**. The gate is genuinely enforced, not bypassed.

Verified overall: `apps/web` typecheck clean + **123 tests green**; identity-svc `step-up`/
`impersonation` tests **pass** (full suite 172, 0 fail).

### Step-up gate hardened at the API layer (done)
`POST /api/impersonation/start` previously trusted *presence* of the `x-step-up-token` header. It now
**cryptographically verifies** the token via `impersonationStepUpVerifier()` (identity-svc
`routes/step-up.ts`), wired into `registerImpersonationRoutes` in `index.ts`. It runs the same checks
as the `requireStepUp` preHandler — verify signature, `purpose === "step-up"`, `scope ===
"user:impersonate"`, subject bound to the caller's verified bearer, and **single-use `jti`** — and is
flag-gated behind `ADMIN_ENTERPRISE_STEP_UP_AUTH` (off → prior header-presence behaviour, so rollout
stays gated). Proven live (flag on): a real TOTP-derived token → **201**; a forged token → **401
STEP_UP_REQUIRED**; replaying one token twice → **201 then 401** (jti consumed). Covered by 5 new
unit tests in `tests/step-up.test.ts`.

## Earlier ledger (pre-Phase-2-features)
- **31 surfaces → migrated microservices** (this phase, via `viaService`/`viaServiceWrite`): all four
  role dashboards (parent/teacher/therapist/admin) + writes (messaging, IEP, billing, admin, invite).
- **32 enterprise surfaces → real in-process backend** (`call<>` → `/api/**` PGlite): IEP/progress/
  integrations/trust/content — the Phase-2 features; already on real data, not fixtures.
- **~26 Phase-1 secondary surfaces → still fixtures**, each for a concrete reason:
  - *No public service:* `listReports`/`requestReport` (reports-svc internal), `listRecommendations`/
    `respondToRecommendation` (recommendation-svc internal) — need an endpoint exposed.
  - *Domain mismatch (flip would degrade):* `listTutorsForLearner` (frontend Tutor = study surface
    vs tutor-svc catalog = billing SKU).
  - *Signature/endpoint mismatch (documented):* `remind`/`revoke`/`getInvite`/`respondToInvite`,
    `impersonateUser` (step-up MFA), `updatePaymentMethod` (Stripe), `patchAssessmentSection`.
  - *Need a dedicated composite + multi-table seeding (partly derived fields):* `listSessions`,
    `listCalendarEvents`, `getActivityFeed`, teacher/therapist report lists, `listTherapyGoals/
    Sessions`, `listRoleCards`, `listFeatureFlags`, `getAdminActivity`, `listPilots`, `listAdminBilling`.

Net: ~63 of ~89 data surfaces run on real backends; the rest are genuinely backend-gapped (new
service/endpoint) or would require fabricating fields the schema doesn't hold.

## Surface → service map (the remaining flips)
The 32 enterprise-surface calls already hit real route handlers (the PGlite Phase-2 backend). The
**58 mock (fixture) calls** in `apps/web/src/lib/api/index.ts` are what M4 flips onto the migrated
services, by pointing each at `/api/bff/<svc>/…` via `@aivo/api-client`:

| Frontend surface (lib/api group) | Migrated service(s) | OpenAPI? |
|---|---|---|
| Parent/learner: learners, engagement, mastery, lessonRuns, brain | `family-svc`, `learning-svc` | ✓ |
| Tutors / stage | `tutor-svc` | ✓ |
| Parent assessment | `assessment-svc` | ✓ |
| Messaging, notifications, activity | `comms-svc` | ✓ **— conversations/messages/notifications FLIPPED** |
| Team & invites | `family-svc` + `identity-svc` | ✓ |
| Sessions / calendar | `learning-svc` | ✓ |
| Billing (plans, invoices, plan change) | `billing-svc` | ✓ **— plans/subscription FLIPPED (template)** |
| Teacher console (kpis, students, reports, syllabus) | `admin-svc` + `learning-svc` | ✓ |
| Therapist console (caseload, goals, sessions) | `family-svc` + `learning-svc` | ✓ |
| Admin console (users, districts, tenants, pilots, flags) | `admin-svc` + `identity-svc` | ✓ |
| Reports / recommendations | `reports-svc` / `recommendation-svc` | **internal — no public OpenAPI; expose first** |

## Real login via identity-svc — tenant resolution closed (built + proven)
`POST /api/auth/login` (`apps/web/src/app/api/auth/login/route.ts`) exchanges email/password at
identity-svc for the real access token + tenant **UUID**, stored in the session
(`lib/auth/identity.ts` does the call + role mapping; `writeSession` persists it). The BFF now
**forwards that real token** (identity-svc is the token authority), falling back to minting only for
the mock/dev session. Env-gated on `IDENTITY_SVC_URL`; unset ⇒ the mock role-picker stays.

**Proven live** (identity-svc + billing-svc on a shared keypair, demo user `parent@demo.aivo`):
1. `POST /api/auth/login` through `apps/web` → **200**; session carries tenant UUID
   `40a67d49-…` and the identity-svc token (role `PARENT` → `parent`).
2. `GET /api/bff/billing/api/billing/subscription/40a67d49-…` with that session → **200 real data** —
   the BFF forwarded the token, `billing-svc verifyJWT` accepted it and resolved the tenant.

So the chain is closed end-to-end: **login → identity-svc → real JWT+tenant-UUID in session →
BFF forwards → service verifies + tenant-scopes → real data.** Tests: `identity-login.test.ts` (6).
`apps/web` green at **118 tests**.

## Remaining before a full flip
1. **Auth + tenant** — ✅ done and proven (above). Small follow-up: `getCurrentUser` still resolves
   the *display* profile from `MOCK_USERS`; after real login it should read the session's real
   fields (or identity-svc `/api/auth/me`). The token/tenant plumbing the services need is complete.
2. **Enterprise surfaces have no legacy equivalent** — IEP/progress/integrations/trust/content were
   built fresh as Phase-2 features in `apps/web`'s PGlite backend; the legacy services don't expose
   matching endpoints. They either stay on PGlite or get endpoints added via the Phase-2 backend
   prompts (rebased to `services/*`). Do **not** point them at a legacy service that can't serve them.

## Exit criterion (for the full M4)
Each mock surface returns real service data through the BFF + renders loading/empty/error/permission
states; auth routes through `identity-svc`; every child-record read hits `audit-svc`; the Phase-3
E2E suite passes against the wired stack (needs all services up via the migrated docker-compose).
The seam + proof here make those flips mechanical and low-risk — done one surface at a time behind
the env gate.
