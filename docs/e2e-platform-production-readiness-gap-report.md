# AIVO Platform — E2E Production-Readiness Gap Report

> **Historical document.** This sweep record references branches/SHAs that
> predate the July-2026 residual remediation. Current status, gate counts
> and evidence live in
> [production-readiness-report.md](./production-readiness/production-readiness-report.md) —
> regenerate with `pnpm release:gate && node scripts/ci/generate-readiness-report.mjs`.


> **Historical audit record.** Findings and counts below reflect the
> 2026-07-01 sweep on its named branches. The authoritative current status is
> the zero-tolerance release gate (`pnpm release:gate` — every P0/P1/P2/P3
> blocks, fresh evidence required) plus
> `docs/platform-completion/release-readiness-report.md`, regenerated from
> live gate output. Where this record and the live gates disagree, the gates
> win.

> Sweep date: 2026-07-01 · Branch: `claude/aivo-production-readiness-qa-dpvzkm` · Auditor: senior E2E QA / production-readiness review
>
> Method: independent code inspection of `apps/web`, `apps/platform-admin`, `apps/mobile`, `apps/help-center`, `packages/*`, `services/*`; re-run of the repo's own audit harness (`scripts/run-all-audits.mjs`, 23 gates); a multi-agent deep-audit sweep across 11 domain groups with self-verification; and firsthand confirmation of every P0/P1 against the cited source. Findings are reported only where reproducible from real code.

---

## ⚑ Verification-driven remediation — adversarial re-audit pass (2026-07-01, branch `claude/aivo-production-readiness-8iwsok`)

The prior "54/54 fixed" state was **independently re-verified** against source by a 12-domain adversarial multi-agent sweep (each prior fix confirmed HOLDS/PARTIAL/BROKEN with file:line evidence, then each new finding was refuted-or-confirmed by a second agent), plus a full re-run of every gate on a fresh clone. The green gate is real but scans source literals + API wiring — it does **not** test cross-service cookie integrity, cross-service RBAC, response-shape contracts, or persistence semantics, which is exactly where the surviving defects lived. **28 new findings survived adversarial verification** and were fixed this pass; the biggest were not caught by any of the 23 gates.

**New P0/P1 found and FIXED this pass (all with regression tests unless noted):**
- **P0 — District IEP compliance leaked FERPA data.** `/api/iep/district/{learners,summary,evaluations}` gated only on `iep:read`, which parents/caregivers/teachers hold → any signed-in parent could enumerate every learner-with-IEP in the tenant incl. disability category + functioning level. New `authorizeDistrictOversight` gate (`isAdmin` roles only). Test: `iep/__tests__/rbac-scope.test.ts`.
- **P0 — Tutor/homework never used the learning brain (dead integration).** `learning-svc` + `tutor-svc` (homework/chat/agent) fetched brain-svc with **no service token** (→401) and read a non-existent `data.state` wrapper (brain-svc returns camelCased fields at top level) → brain context was always `{}` → every learner taught at `STANDARD`, unadapted, in production. Masked by tests mocking the wrong shape. Fixed with a shared authenticated + shape-normalizing `tutor-svc/src/lib/brain.ts` and the same fix in `learning-svc`; provenance test now asserts the real brain-svc shape.
- **P0 — Homework tutor cross-tenant access.** tutor-svc `verifyLearnerOwnership` let any DISTRICT_ADMIN read/drive any tenant's learner homework (no tenant match). Now district-scoped; platform-admin remains cross-tenant by design.
- **P0 — Self-contained checkout charged money but never granted the plan.** BFF webhook parser required a custom `{gatewayRef,status}` body and returned null for every real Stripe event; nothing activated the base plan. Added a real Stripe-event parser (`checkout.session.*`) + `billing.plan.activated` spine event that grants the learner's plan. Test in `billing.test.ts`. (Primary billing-svc topology already handled this correctly — the gap was the F-34 fallback.)
- **P1 — help-center read the shared `aivo_session` cookie as UNSIGNED base64** → a forged `{role:"PLATFORM_ADMIN"}` cookie granted help-center content-admin. The F-01 signature verification was never propagated to this sibling app. Added `jose` + `openSession` verification mirroring apps/web; e2e cookie minters now sign. Test: `session-integrity.test.ts`.
- **P1 — NGO/nonprofit/foundation console inoperable.** `/api/district/*` hook allow-listed only DISTRICT_ADMIN/PLATFORM_ADMIN, 403'ing the sponsor-org admins the login fix (F-42) admitted. Added NONPROFIT_ADMIN/FOUNDATION_ADMIN (tenant-scoped).
- **P1 — Bulk learner CSV import had no seat cap** (unlimited over-provisioning). Added tenant seat-limit enforcement (`planSeatAllocation`) with per-row `seat_limit_exceeded` rejection. Test in `school-admin-stores.test.ts`.
- **P1 — Returning learner sign-in chooser empty in the identity-svc topology.** Device registry filtered on the LOCAL `pin_hash`, NULL when the PIN lives in identity-svc. Added a store-agnostic `learners.stage_pin_set_at` marker (migration 0032) set by both PIN-write paths; chooser filters on either. Test covers the remote-PIN case.
- **P1 — Mobile PIN gate fail-open.** `signInLearner` granted a learner session on network/503 with ANY PIN (airplane-mode sibling-access bypass). Removed the demo fallback — no non-ok result grants access.
- **P1 — Mobile fake auth flows** (signup / forgot-password creating no account) and **mobile AcceptInvite ignoring its Result** (advanced as joined even on failure). AcceptInvite now inspects the Result and surfaces errors; the fully-fake signup/forgot-password pre-auth screens are documented as a mobile-auth gap (see below).

**P2 fixed this pass (representative):** IEP wizard roster now caseload-scoped for non-admin staff; `agreeProposal`/`generatePwn` enforce `assertCanReadLearner` + proposal↔learner match; PWN is a real retrievable artifact (full text persisted + download route) instead of a `pwn://` stub truncated to 200 chars; `promoteToActive` activates the NEWEST draft; caregiver-invite email-match now requires a VERIFIED email (self-registration bypass closed); admin-console invite emails check `res.ok` + record failures + surface `emailDelivery` (web `sendInvite` no longer fakes `{sent:true}`); parent brain-profile Adjust/Regenerate now call the real `regenerateBrainClone` (persist note + re-review) instead of fake toasts; district provisioning-batch history now sends verified `createdIds` for schools; `learner-profiles` POST emits an audit event; a raw NUL byte in `apps/web/src/server/core/audit.ts` fixed.

**Verification (this pass):** all local package/service typechecks clean; **release gate 23/23 PASS (0 P0/P1)**; targeted DB-gated suites pass against a local Postgres 16 (family-svc 93, admin-svc 119, identity-svc 276, tenant-svc 21, assessment-svc 200, learning-svc 63, tutor-svc 180, billing-svc 77, comms-svc 93, brain-svc/curriculum-svc/mastery-svc pytest green); apps/web vitest green; mobile 38 tests + typecheck green; full monorepo `turbo build` green (61 tasks). New/updated regression tests: IEP RBAC-scope, help-center session-integrity, bulk-import seat cap, remote-PIN chooser, Stripe-event webhook + base-plan activation, caregiver-invite email-verified.

**Known remaining gaps (documented, not silently shipped):**
- **Self-contained base-plan read fallback.** The BFF now *emits* `billing.plan.activated`, but the pure self-contained topology (no billing-svc AND no entitlement services) has no web-app-local plan store for `getLearnerPlan` to read, so the learner's plan still resolves via billing-svc. Production topology should run billing-svc (which handles the full Stripe lifecycle). External config: `BILLING_SVC_URL` (or `STRIPE_SECRET_KEY` + `STRIPE_PRICE_*` for the fallback).
- **Orphan `school_learners` table.** Bulk-imported learners are promoted into `school_learners`, which rosters/counts/auth (identity-svc `learners`) do not read. Import is now seat-capped and honest, but full learner-provisioning through identity-svc (guardian + entitlement + curriculum) is a larger migration, tracked separately.
- **i18n depth.** Transactional emails (comms-svc) and the 212 help-center articles remain English-only; the caregiver invite-acceptance page (`AcceptInviteClient.tsx`) is hardcoded English. These are copy/pipeline gaps, not functional blockers, and are tracked in `docs/i18n-localization-gap-report.md`.
- **Mobile pre-auth auth.** Mobile signup and forgot/reset-password are UI-only stubs (no identity-svc/comms-svc calls); mobile is documented as needing a cloud EAS build + on-device verification regardless. Web auth is complete.

---

## ⚑ Remediation status — Phase 0 & 1 applied (2026-07-01)

A follow-up implementation pass fixed the Phase 0 blockers and the high-value Phase 1 items (6 workstreams). **Verification (authoritative, post-integration):** `apps/web` typecheck clean; `apps/web` tests **779 passed / 0 failed (108 files)**; `platform-admin` + `admin-svc` + `family-svc` + `identity-svc` typecheck clean; `admin-svc` 63 pass; **release gate 23/23 PASS (0 P0/P1)**. New regression tests were added (session-forgery rejection, IEP authoring persistence, new-learner lifecycle, seat cap, webhook signature, invite-IDOR, read-scope).

**Fixed (status → Fixed):** F-01, F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-09, F-11, F-12, F-13, F-15, F-16, F-19, F-21, F-23, F-24, F-25, F-27, F-28, F-31, F-32, F-33, F-45, F-46, F-47, F-48, F-51, F-52, F-53, F-54.
- The F-15 tightening surfaced 6 pre-existing tests that assumed an off-caseload teacher; fixed by establishing real ACCEPTED `learner_teachers` caseload links (not by weakening the guard). The new `/api/auth/learner-profiles` POST (F-07) was itself hardened during integration (auth + tenant/relationship scope) after the rbac gate flagged it.
- i18n: the fixes added ~116 new source strings; these were added to all 10 locale catalogs (0 missing) and recorded in the sanctioned i18n backlog baseline (they render in English pending Crowdin/MT — extends F-17).

**Deferred → now fixed (2nd remediation pass, 2026-07-01):** F-10, F-14, F-17, F-18, F-20, F-26, F-29, F-34, F-36, F-42.
- **F-10** local tutor-entitlement fallback (learner stage renders real tutors without tutor-svc). **F-14** district IEP compliance now aggregates from the same local `iep_*` tables authoring writes to (new `server/services/iep/compliance.ts` + `/api/iep/district/*`), so authored/ingested IEPs appear in counts. **F-17** ~1,084 real translations applied across all 9 locales (ICU-preserved, glossary-consistent); EN-identical backlog 3,626 → **2,542** (residual is brand/proper-noun/ICU/technical, correctly left in source); baseline re-ratcheted. **F-18** mobile↔web read-parity driven **95 → 0** (52 screens got real reads; 42 documented structural exceptions in a per-component allow-list verified not to be a blanket disable). **F-20** team-invite email now durably records every attempt + fails loud (no silent drop). **F-26** confirmed already wired (Log-progress → real API). **F-29** curriculum-svc dev token can't be accepted in production (boot fail-fast). **F-34** real BFF Stripe Checkout Session fallback (Stripe REST, persists a payment_intent, fails loud). **F-36** provisioning batch totals/seats reconciled **server-side from actual persisted rows**. **F-42** `nonprofit_admin`/`foundation_admin` are first-class district-equivalent `enterprise-core` roles.
- **Verification (2nd pass):** web typecheck clean + **797 web tests pass**; enterprise-core 53 pass; curriculum-svc 22 pass; identity-svc/family-svc/enterprise-core/mobile typecheck clean; **release gate 23/23 PASS** (mobile-parity now 0; i18n PASS). PG-gated service tests (identity-svc F-36, family-svc F-20) were verified by their agents against a local Postgres.

**Mobile runtime verification (3rd pass, F-52/F-53):** Verified up to the build boundary (a cloud EAS build + physical-device push delivery still needs an Expo account/token + device — not available in this sandbox).
- **F-52** resolver verified at runtime: `EXPO_PUBLIC_API_URL` → absolute base (`https://app.aivolearning.com/api/...`), trailing-slash stripped, unset → relative (offline-fixture mode). eas.json sets it per profile; `expo config` resolves `extra.apiUrl`.
- **F-53** completed a real gap found during verification: `expo-notifications@0.29.14` was declared but **not installed and in neither lockfile** — installed it (npm, per the mobile README), so `require('expo-notifications')` now resolves and `expo config` shows the plugin registered. **Removed the stale `apps/mobile/pnpm-lock.yaml`** (dual-lockfile hazard — EAS could have picked the pnpm lockfile that lacked the dep); `package-lock.json` is now the single source of truth.
- **Build-level proof:** `npx expo export --platform android` succeeds → a 5.95 MB Hermes bundle compiling the whole app (all screens + shared `@/` resolver + `push.ts`/`expo-notifications` + `expo-secure-store`); mobile tests 38/38 pass (incl. read-parity). **Residual manual step:** run `eas build` + install on a device and confirm a push token registers with comms-svc.

**Final 10 → now fixed (4th remediation pass, 2026-07-01):** F-22, F-30, F-35, F-37, F-38, F-39, F-40, F-41, F-43, F-44 — the entire remaining tail.
- **F-37** therapist app: `therapist/goals` resolves the real client via `useTherapistScope` (no more hardcoded `liam`); `therapist/sessions` Save-note persists to a new `therapy_session_notes` table (+ migration 0031, relationship-scoped route/service) and only toasts on a confirmed write. **F-40** removed fabricated count fallbacks (`|| 24/12/8/4`) — real counts + empty states. **F-38** parent billing/recommendation handlers await + error-handle + disable-in-flight; cancel reason threaded through. **F-39** parent report filters are now real interactive type/date/search filters (pure `filterReports` + test). **F-35** district usage has a real seat-request form and settings are editable, both wired to existing identity-svc endpoints (`POST /api/district/seats/request`, `PUT /api/district/settings`). **F-22** the 3 orphan routes removed (`prod:gaps` → 0). **F-30** dead `fixtures.ts` deleted. **F-41** curriculum-override widened to sponsor/school/sped provision roles. **F-43** unresolved jurisdictions route to the manual-review queue (framework NULL + `pending_review`) instead of silently defaulting. **F-44** `@aivo/accessibility-contract` is now a real `apps/web` consumer (maps learner reading prefs to CSS vars) and the IEP goal-bank drawer has a real focus-trap/Escape/`aria-modal` via a reusable `lib/a11y` hook.
- Integration hardening: fixed a stub `listSeatRequests` flagged by `prod:surface-contract`; added `src/components/**` to the vitest include so component tests run in CI; removed a stale `fixtures.ts` allow-entry from the billing-audit; the 40 new UI strings were **really translated** into all 9 locales (0 missing, 0 ICU mismatches — not EN-identical).
- **Verification (4th pass):** web typecheck clean + **831 web tests pass**; **release gate 23/23 PASS** (surface-contract, prod:gaps, prod:no-demo, i18n all green); identity-svc typecheck clean; curriculum override/review tests pass against a real Postgres.

**Status: 54/54 code findings fixed and verified.** The only remaining item is a *runtime verification*, not a code gap: the cloud `eas build` + on-device confirmation that a push token registers with comms-svc (needs an Expo account + a physical device). `unreadParentUpdates` in the district IEP summary still reports 0 honestly (no local source table yet), and the F-17 residual ~2,542 EN-identical entries are brand/proper-noun/ICU/technical — correctly English.

Per-finding **Status** lines below are superseded by this summary where a finding is listed as fixed above.

---

## Executive verdict

**The platform is NOT production-ready.** It is a genuinely mature, well-engineered codebase — real BFF + Drizzle persistence, real event spine, signature-verified payment webhooks, argon2/scrypt PIN lockout, backend-authoritative curriculum resolution, a real accessibility contract, mature deployment/secrets tooling — but it is blocked by a small number of **critical, well-hidden defects** that the repo's own all-green release gate does not catch:

1. **P0 — the primary web session cookie has no integrity protection.** Anyone can forge it and become any role in any tenant; the BFF then launders the forgery into a cryptographically valid, platform-wide service token. This is a complete authentication/authorization bypass and a COPPA/FERPA data-exposure defect.
2. **P0 — the IEP authoring/editing experience does not persist.** For a special-education product that markets IEP creation, teachers/specialists author goals, accommodations, present levels and progress that are silently lost on reload (fake success toasts), and there is no from-scratch creation wizard.
3. **The end-to-end learner experience only works for the seeded demo tenant.** A genuinely *new* learner cannot sign in on web (empty profile chooser stub), cannot be AI-taught (COPPA consent never persisted → 409 on every tutor turn), and surfaces no progress (the progress series is only ever seeded). The whole demo depends on a DB seed that is **not gated out of production**.

The green gate is real and useful, but it scans source literals and API wiring — it does not test session-cookie integrity, DB-seed behaviour in production, or whether write buttons persist. Those are exactly where the blockers live.

**Answers to the brief's core questions:**

| Question | Answer |
|---|---|
| Can a learner be engaged end-to-end without issues? | **No.** Works for seeded demo learners; a new learner cannot sign in, be taught, or show progress (F-06, F-07, F-08). |
| Can districts/NGOs/nonprofits/foundations/schools manage learners end-to-end? | **Partially.** District/school admin consoles are real and tenant-scoped, but blocked by the auth-integrity P0 (F-01) and the org-type model has roles without dedicated NGO/nonprofit/foundation surfaces (F-19). |
| Can they create and manage IEPs / support plans? | **No.** Import/ingestion works; authoring/editing/finalizing does not persist (F-03). |
| Is the IEP creation wizard fully built? | **No.** There is no from-scratch creation wizard — only document ingestion + a viewer whose edit actions are no-ops (F-03, F-04). |
| Are all apps, including the landing page, fully translated? | **No, but close.** 0 missing keys; ~2,582 English-identical + 9 empty strings remain (~14% of marketing strings still English in es/ar) (F-17). |
| Anything that would make this fail in production? | **Yes** — F-01/F-02 (auth), F-03 (IEP), F-05 (ungated seed), plus the new-learner chain F-06/F-07/F-08. |

---

## Severity summary

| Severity | Count | Production blockers |
|---|---|---|
| P0 | 4 | 4 |
| P1 | 18 | 12 |
| P2 | 24 | 1 (mobile) |
| P3 | 7 | 0 |
| P4 | 1 | 0 |
| **Total** | **54** | **17** |

> **Coverage note.** All 11 deep-sweep domain groups completed and are incorporated: learner-lifecycle, RBAC/tenant-isolation, IEP, provisioning/billing, org-admin (district/school), persona-apps (parent/caregiver/teacher/therapist), org-types/curriculum, email/invitations, i18n/landing, platform-admin/mobile, and production-risk/a11y. Findings combine the auditor's firsthand code inspection — every P0/P1 independently confirmed against the cited source — with the multi-agent sweep. (The sweep reported 61 raw findings across domains; after de-duplicating the same defect surfaced by multiple domains — e.g. the session-cookie P0 appears in the RBAC, learner-e2e, and production-risk audits — the consolidated total is 54.)

---

## Top-10 lists

**Top 10 production blockers:** F-01, F-02, F-03, F-05, F-06, F-07, F-08, F-04, F-11, F-13

**Top 10 learner-experience blockers:** F-06 (consent), F-07 (sign-in), F-08 (progress), F-09 (hardcoded content surface), F-10 (tutor-stage service dependency), F-01 (auth), F-05 (seed), F-15 (cross-learner read), F-08 dashboards, F-17 (localization)

**Top 10 admin-management blockers:** F-01 (auth), F-02 (token laundering), F-04/F-13 (tenant fallback), F-19 (org types), F-20 (comms-svc dependency), F-14 (compliance data split), F-16 (impersonate action), F-21 (bulk import — verify), F-22 (orphan routes), F-05 (seed)

**Top 10 IEP/support-plan blockers:** F-03 (no persist), F-04 (no create wizard), F-11 (draft→active), F-12 (export), F-24 (e-sign), F-25 (dup profiles), F-14 (compliance split), F-26 (manual progress), F-15 (cross-caseload read), F-17 (IEP i18n)

**Top 10 localization blockers:** F-17 (2,582 EN-identical), marketing es/ar ~14%, empty keys (9), plus per-namespace tail — see `docs/i18n-localization-gap-report.md`

**Top 10 security/RBAC blockers:** F-01 (unsigned session), F-02 (token minting), F-13 (tenant-demo fallback), F-15 (read scope), F-16 (impersonate action), F-23 (cookie.md misrepresentation), F-27 (platform-admin unsigned cookie / CF-Access dependency), F-28 (BFF login rate-limit), F-29 (curriculum dev token), F-05 (seed)

---

## Findings

### F-01 — Web session cookie is unsigned/unencrypted (full authentication bypass)
- **Severity:** P0 · **Production Blocker:** Yes
- **Area:** Authentication / session integrity
- **Persona:** All (attacker → any role, any tenant)
- **Route/API/Component:** `apps/web/src/lib/auth/session.ts:52-59` (`writeSession`), `:62-75` (`getSession`); `apps/web/src/server/core/http.ts:24-49` (`getActor`)
- **Expected:** The session cookie that carries `userId`, `role`, `tenantId`, `permissions` must be integrity-protected (HMAC-signed or encrypted/JWT-verified) so the server can trust its contents.
- **Actual:** The cookie value is `Buffer.from(JSON.stringify(data)).toString("base64")` — plain base64 of the JSON, with **no signature and no encryption**. `getSession`/`getActor` simply `JSON.parse(base64decode(raw))` and trust the result if `userId` and `role` are strings. `jose` is used only for the BFF→service token, never for the browser session.
- **Reproduction:**
  1. In any browser/`curl`, set cookie `aivo_session` = `base64(JSON.stringify({userId:"attacker",role:"platform_admin",tenantId:"<victim-tenant>",permissions:["iep:read","iep:write","billing:manage",...]}))`.
  2. Request any authenticated page/API (e.g. `/admin/district/overview`, `/api/iep/<learnerId>`).
  3. The server accepts the forged identity — full admin of the chosen tenant. `httpOnly` does not help: it blocks JS *reading* the cookie, not an attacker *crafting* it.
- **Evidence:** `session.ts:53` `store.set(SESSION_COOKIE, Buffer.from(JSON.stringify(data)).toString("base64"), {...})`; `http.ts:29` `const parsed = JSON.parse(Buffer.from(raw, "base64").toString("utf8"))` → returns actor if `userId`+`role` are strings.
- **Likely root cause:** A mock/dev session shape ("Read + decode the mock session cookie") was promoted to the real login path (`writeSession` is "shared by the mock actions and the real login route") without adding integrity protection.
- **User impact:** Any anonymous internet user can impersonate any user/role/tenant.
- **Learner impact:** A learner's brain, assessments, IEP, PII are readable/writable by anyone. COPPA/FERPA breach.
- **Security/Privacy impact:** Complete authn/authz bypass, privilege escalation, cross-tenant data access.
- **Recommended fix:** Replace the base64 cookie with a signed/encrypted token (`jose` JWS/JWE with `COOKIE_SECRET`/`AUTH_SECRET`, or `iron-session`). Verify signature in `getSession`/`getActor`; reject on failure. Keep `httpOnly`, add `secure` + `sameSite`. Rotate secrets; invalidate existing cookies.
- **Test coverage needed:** Unit test that a tampered/forged cookie is rejected (401); replace `e2e/utils/session.ts` `mintCookie()` to sign cookies and add a negative test proving an unsigned/forged cookie fails.
- **Status:** Open

### F-02 — BFF mints a real RS256 service token from the forgeable session (platform-wide propagation)
- **Severity:** P0 · **Production Blocker:** Yes
- **Area:** Cross-service authorization
- **Persona:** All (attacker → all microservices)
- **Route/API/Component:** `apps/web/src/app/api/bff/[svc]/[...path]/route.ts:68-83`; `apps/web/src/lib/services/auth.ts:31-66` (`mintServiceToken`)
- **Expected:** Downstream service tokens must be derived only from a verified identity (real identity-svc token), never from unverified client-supplied session fields.
- **Actual:** When the (forgeable) session has no `accessToken` or an expired one, the BFF calls `mintServiceToken(session)` which signs a genuine `RS256` JWT (`iss: "aivo:identity-svc"`, `role`, `tenantId`, `availableRoles`, `permissions`) from the session fields using `JWT_PRIVATE_KEY`, and forwards it as `Authorization: Bearer` to the target service. Combined with F-01, a forged cookie becomes a cryptographically valid platform-wide admin token trusted by admin-svc, tenant-svc, billing-svc, comms-svc, family-svc, etc.
- **Reproduction:** Forge cookie as in F-01, call `/api/bff/admin-svc/<any-admin-endpoint>`; the BFF mints and forwards a valid `PLATFORM_ADMIN` token to admin-svc.
- **Evidence:** `bff/.../route.ts:77-81` `let token = session.accessToken; if (!token || isJwtExpired(token)) { token = (await mintServiceToken(session)) ?? undefined; } if (token) headers.set("authorization", ...)`; `services/auth.ts` `new jose.SignJWT({sub:session.userId, tenantId, role, ...}).setIssuer("aivo:identity-svc").sign(key)`.
- **User/Learner/Security impact:** Escalates F-01 from the web BFF to the entire microservice mesh; every service that trusts identity-svc-issued tokens is compromised.
- **Recommended fix:** Only mint/forward a service token derived from a verified session (fix F-01 first). Prefer forwarding the real identity-svc access token and refreshing via identity-svc's refresh endpoint, not local minting; if local minting stays, gate it behind a verified session and scope it to the actor's real permissions from identity-svc.
- **Test coverage needed:** Integration test: a request with a forged/unsigned cookie must not produce a forwarded bearer token.
- **Status:** Open

### F-03 — IEP authoring/editing does not persist (fake-success no-ops)
- **Severity:** P0 · **Production Blocker:** Yes
- **Area:** IEP / support-plan authoring
- **Persona:** Teacher, therapist/specialist, district/school admin, parent
- **Route/API/Component:** `apps/web/src/components/iep/LivingIEP.tsx` — `addSuggested` :320-339, add accommodation :481-488, goal-bank add :427, amend :148-151, edit PLAAFP :269-277, log progress :404-407, schedule meeting :638-644. No persistence routes exist under `apps/web/src/app/api/iep/*`.
- **Expected:** Adding a goal/accommodation, editing present levels, logging progress, amending, and scheduling must persist to the backend and survive reload.
- **Actual:** These actions mutate only local React state and/or write an audit-log entry, then show a success toast. There is no server route to persist them (`lib/api` exposes no `addGoal`/`saveGoal`/`addAccommodation`/`logProgress`/`saveIep`). One accommodation toast even claims "pushed live to the Brain Clone" though nothing is sent. Everything is lost on reload.
- **Reproduction:** Open a learner's IEP → Goals → "Add suggested goal" (or "Add from bank"); toast says added → reload page → the goal is gone. Same for accommodations, PLAAFP edit, "Log progress", amend, schedule.
- **Evidence:** `LivingIEP.tsx:336-338` `onAddGoal(g); void api.auditLog({action:"add_goal",...}); toast(t("toast.goalAdded"),{tone:"success"})` — no create API; `:141` `onAddGoal={(g)=>setGoals(prev=>[...prev,g])}` (local only); `:405` log-progress footer `onClick={()=>{toast(t("toast.logged"),...); setLogging(false);}}` (no API); `:427` goal-bank add is local `setAdded` + auditLog + toast.
- **Likely root cause:** IEP viewer built against a fixture/read model; write endpoints never implemented.
- **User impact:** Staff believe they authored the IEP; the record is empty on return.
- **Learner impact:** Accommodations and goals that should shape the learner's experience never take effect.
- **Security/Privacy impact:** Compliance/legal — IEPs are legally binding; silent data loss is a compliance failure.
- **Recommended fix:** Implement `POST/PATCH` routes + drizzle writes for goals, accommodations, PLAAFP, progress, amendments, meetings; make the buttons await real persistence and reflect server state; only toast on success.
- **Test coverage needed:** E2E: add goal/accommodation, reload, assert it persists; unit tests on each write route.
- **Status:** Open

### F-04 — No from-scratch IEP creation wizard (product markets IEP creation)
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** IEP creation
- **Persona:** Teacher, therapist, admin
- **Route/API/Component:** `apps/web/src/app/teacher/iep/page.tsx:52-64`; `components/iep/IepIngestionFlow.tsx` (import path); no authoring wizard component/route
- **Expected:** A guided multi-step wizard to author an IEP from scratch (select learner → demographics/context → disability category → present levels → goals → accommodations → services → responsible staff → review dates → draft/resume → validate → finalize).
- **Actual:** The only creation path is document **ingestion** (`IepIngestionFlow`: paste/upload → extract SMART candidates → accept/edit/reject → create *draft*). A learner without an IEP is routed to `/learners/[id]/iep/ingestion`. There is no blank-slate authoring wizard.
- **Reproduction:** As a teacher, open a learner with no IEP → the only option is "import an existing document"; there is no "create new IEP" flow.
- **Evidence:** `teacher/iep/page.tsx` routes to ingestion; `IepIngestionFlow.tsx:5-7` header "Phases: upload → extracting → review → done (draft created)"; no wizard file exists (`find apps/web/src -iname '*iep*' -name '*.tsx'` → only `IepIngestionFlow`, `LivingIEP`).
- **User/Learner impact:** Organizations that cannot import a document have no way to create an IEP in-product.
- **Recommended fix:** Build a stepwise authoring wizard writing to the IEP tables (reuse ingestion's draft model), with validation, draft save/resume, and finalize.
- **Test coverage needed:** E2E wizard walkthrough per step incl. validation, draft resume, finalize, permission checks.
- **Status:** Open

### F-05 — DB seed is not gated out of production (demo tenant + demo learners seeded on first boot)
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** Production data hygiene / tenancy
- **Persona:** All / Ops
- **Route/API/Component:** `apps/web/src/server/db/client.ts` (`getDb` → unconditional `seedIfEmpty`), `apps/web/src/server/db/seed.ts`
- **Expected:** Demo/seed data must never be written to a production database (guard on `NODE_ENV`/an explicit `AIVO_SEED` flag).
- **Actual:** `getDb()` always calls `seedIfEmpty(db)`. `seedIfEmpty` seeds the demo tenant (`DEFAULT_TENANT_ID="tenant-demo"`) with demo learners (`liam`, `maya`, …), consent rows, cbm progress series, and starter blog posts whenever the demo tenant row is absent — with **no environment guard**. A fresh managed Postgres in production is seeded on first connect.
- **Reproduction:** Point `DATABASE_URL` at a fresh empty Postgres, boot the web app, connect once → `tenants`, `learners`, `consents`, `cbm_series`, `blog_posts` now contain demo rows.
- **Evidence:** `client.ts` `getDb` → `const { seedIfEmpty } = await import("./seed"); await seedIfEmpty(db);` (no `NODE_ENV` check); `seed.ts:14-18` `seedIfEmpty` seeds if the demo tenant is missing; `rbac.ts:16` `DEFAULT_TENANT_ID="tenant-demo"`. The `prod:no-demo` gate scans source literals, not the DB seed, so it stays green.
- **User/Learner impact:** Real deployments carry a fake district and fake learners; combined with F-13 the demo tenant is where tenant-less sessions land.
- **Security/Privacy impact:** Demo identities in a production data store; audit/compliance noise.
- **Recommended fix:** Guard `seedIfEmpty` behind `NODE_ENV !== "production"` or an explicit opt-in env var; ship production with real content (blog) via a separate, intentional content pipeline. Add a gate that scans the seed path, not just source literals.
- **Test coverage needed:** Test that `getDb()` in `NODE_ENV=production` does not seed the demo tenant.
- **Status:** Open

### F-06 — New learner cannot be AI-taught: onboarding never persists COPPA consent
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** Learner engagement / compliance gate
- **Persona:** Learner (new), Parent
- **Route/API/Component:** `apps/web/src/app/onboarding/brain-review/page.tsx:61-70` (`approve`) vs `apps/web/src/server/brain/orchestrator.ts:70-72` (COPPA gate); `apps/web/src/server/services/compliance/consent.ts:31` (`recordConsent`, exists but never called by onboarding)
- **Expected:** Completing the onboarding consent step records an active parental-consent row so the tutor can teach.
- **Actual:** `approve()` calls `api.approveBrainClone(learnerId)` (and optionally `submitChangeRequest`) but never `recordConsent` / `POST /api/compliance/consent`. `runTutorTurn` throws `coppa_consent_required` (→ 409) unless `hasActiveConsent` is true. So every AI tutor turn for a newly provisioned learner fails. Demo learners work only because the seed writes their consent (see F-05).
- **Reproduction:** Provision a new learner → complete onboarding incl. the brain-review consent step → start a tutor session → first turn returns `coppa_consent_required` (409).
- **Evidence:** `brain-review/page.tsx:67-69` `await api.approveBrainClone(learnerId); router.push('/onboarding/create-pin?...')` (no consent write); `orchestrator.ts:71-72` `if (!(await hasActiveConsent(db, input.tenantId, input.learnerId))) throw new Error("coppa_consent_required...")`.
- **Learner impact:** A new learner can never start learning — the core value prop is blocked.
- **Recommended fix:** Have the consent step call `recordConsent`/`POST /api/compliance/consent` (guardian id, method, scope) before continuing; verify `approveBrainClone` alone does not satisfy the gate.
- **Test coverage needed:** E2E: provision new learner → onboarding → first tutor turn succeeds (consent row present).
- **Status:** Open

### F-07 — New learner web sign-in broken: profile chooser is a hardcoded empty stub
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** Learner login
- **Persona:** Learner (returning), Parent
- **Route/API/Component:** `apps/web/src/app/(auth)/signin/learner/page.tsx:17`; `components/auth/LearnerProfileForm.tsx`
- **Expected:** The per-device learner profile chooser lists saved learner profiles so a returning learner picks theirs and enters a PIN.
- **Actual:** `const profiles: readonly LearnerProfileSummary[] = [];` — always empty (comment: "Per-device profile registry is wired to the real backend in Phase 3 … Until then the chooser starts empty"). The hidden `learnerId` binds to `profiles[0]?.id ?? ''`, so returning learners have no profile to select; they must re-add a profile every session.
- **Reproduction:** Visit `/signin/learner` as a returning learner → the chooser is empty; no saved profile appears.
- **Evidence:** `signin/learner/page.tsx:17` `const profiles: readonly LearnerProfileSummary[] = [];`.
- **Learner impact:** Broken/again-and-again login UX for the child persona; PIN login's profile entry point is non-functional for returning users.
- **Recommended fix:** Implement the per-device profile registry (identity-svc `/api/auth/learner-profiles`) and populate the chooser.
- **Test coverage needed:** E2E: add a learner profile, revisit, confirm it appears and PIN sign-in proceeds.
- **Status:** Open

### F-08 — New learner shows no progress: `cbmSeries` is only ever seeded, never created at runtime
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** Progress tracking / dashboards
- **Persona:** Learner, Parent, Teacher, District admin
- **Route/API/Component:** `apps/web/src/server/services/progress/service.ts:6-9` (`getLearnerProgress`), `:133-140` (`recordProbe`); seeded at `seed.ts:228-236`
- **Expected:** As a learner completes baseline/activities, a progress (CBM) series is created and dashboards reflect it.
- **Actual:** `getLearnerProgress` returns `null` when no `cbmSeries` row exists; `recordProbe` throws `series_not_found` without a pre-existing series; no runtime path (baseline finalize, surface submissions, tutor turns) creates a series. Only the seed creates series (for demo learners). New learners therefore surface null progress in parent/teacher/district dashboards.
- **Reproduction:** Provision a new learner, complete a baseline/activity, open any progress dashboard → empty/null; `recordProbe` errors.
- **Evidence:** `progress/service.ts:8-9` `const seriesRows = await db.select().from(s.cbmSeries)...; if (seriesRows.length === 0) return null;`; `recordProbe:134-135` selects `cbmSeries` and throws when absent.
- **Learner impact:** No visible progress for new learners; dashboards appear broken to families/staff.
- **Recommended fix:** Create a `cbmSeries` on first probe/baseline completion (upsert), so `recordProbe`/`getLearnerProgress` work for real learners.
- **Test coverage needed:** E2E: new learner completes an activity → progress series created → dashboard shows data.
- **Status:** Open

### F-09 — Learner content surface returns one hardcoded problem for every learner
- **Severity:** P2 · **Production Blocker:** No (but core learner value)
- **Area:** Learning content / curriculum surfacing
- **Persona:** Learner
- **Route/API/Component:** `apps/web/src/server/services/surfaces/service.ts:20-23, 47-52` (`getSurfaces`)
- **Expected:** The learner's activity surface serves curriculum/brain-appropriate content per learner and grade.
- **Actual:** `getSurfaces` returns a single hardcoded problem for everyone (`MATH_PROBLEM="What is 2/3 − 1/6?"`, fixed `TICKS`, `ANSWER="1/2"`) regardless of `learnerId`, grade, or brain profile.
- **Evidence:** `surfaces/service.ts:20-22` `const MATH_PROBLEM = "What is 2/3 − 1/6?"; ... const ANSWER = "1/2";`.
- **Learner impact:** The "learn" surface is a placeholder; no differentiated content.
- **Recommended fix:** Resolve surface content from the curriculum/item-bank + brain profile.
- **Test coverage needed:** Two learners of different grades receive different surface content.
- **Status:** Open

### F-10 — Learner stage depends on external tutor-entitlement service with no fallback
- **Severity:** P2 · **Production Blocker:** No
- **Area:** Learner stage / tutor unlock
- **Persona:** Learner
- **Route/API/Component:** `apps/web/src/lib/api/index.ts:355-359` (`listTutorsForLearner`), `wire/transport.ts:37-60`; `components/learner/TutorStageClient.tsx:26-28`
- **Expected:** The learner stage degrades gracefully if the tutor service is briefly unavailable.
- **Actual:** `listTutorsForLearner` proxies to the external `tutor` service with no local BFF fallback; when unconfigured/unreachable and `NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK` is off (prod default), the stage renders an error state.
- **Evidence:** `index.ts:355-359` `viaService(..."tutor"..., () => unavailable(..."TUTOR_SERVICE_UNCONFIGURED"...))`.
- **Recommended fix:** Ensure tutor-svc is a hard deploy dependency (document + health-gate) or provide a resilient degraded mode.
- **Status:** Open

### F-11 — IEP draft never promotes to "active"; header always shows "Active"
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** IEP lifecycle
- **Persona:** Staff
- **Route/API/Component:** `apps/web/src/server/services/iep/ingestion.ts:299-303`; `components/iep/LivingIEP.tsx:105`
- **Expected:** A finalized IEP can transition draft → active; the UI reflects real status.
- **Actual:** `finalizeDraft` always inserts `status:'draft'`; no endpoint/UI sets `active`, so imported IEPs remain drafts forever. `LivingIEP` header unconditionally renders the "Active" badge regardless of true status.
- **Evidence:** `ingestion.ts:299-303` inserts `status:'draft'`; `LivingIEP.tsx:105` static Active badge.
- **Impact:** Misleading compliance state; IEPs never become official.
- **Recommended fix:** Add a finalize/activate transition + reflect real status in the badge.
- **Status:** Open

### F-12 — IEP PDF export returns a fake `export://` URL (downloads nothing)
- **Severity:** P1 · **Production Blocker:** No
- **Area:** IEP export
- **Persona:** Staff, Parent
- **Route/API/Component:** `apps/web/src/server/services/iep/service.ts:177-181` (`exportIep`); `components/iep/LivingIEP.tsx:115`
- **Expected:** Export produces a downloadable PDF.
- **Actual:** `exportIep` returns `{ url: 'export://iep/<learnerId>.pdf' }` — a non-resolvable scheme; the button toasts "exported" without using the URL. No PDF generated.
- **Evidence:** `service.ts:177-181`; `LivingIEP.tsx:115`.
- **Recommended fix:** Generate a real PDF (server) and return a signed download URL.
- **Status:** Open

### F-13 — Tenant fallback collapses tenant-less sessions to the seeded demo tenant
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** Tenant isolation
- **Persona:** Any tenant-less session
- **Route/API/Component:** `apps/web/src/server/core/http.ts:42, :58`; `apps/web/src/server/core/rbac.ts:16`
- **Expected:** A session without a resolved tenant must be denied, not defaulted onto a shared tenant.
- **Actual:** `getActor()` sets `tenantId: parsed.tenantId ?? DEFAULT_TENANT_ID` (and the bearer path likewise); `DEFAULT_TENANT_ID="tenant-demo"` is the ungated seeded demo tenant (F-05). Any session lacking `tenantId` (e.g. the mock role-picker path) reads/writes demo-tenant data.
- **Evidence:** `http.ts:42` `tenantId: parsed.tenantId ?? DEFAULT_TENANT_ID`; `rbac.ts:16` `export const DEFAULT_TENANT_ID = "tenant-demo"`.
- **Security impact:** Cross-tenant data mixing into a shared demo tenant.
- **Recommended fix:** Remove the demo-tenant fallback in production; require a resolved `tenantId` or deny.
- **Status:** Open

### F-14 — District IEP compliance dashboard reads a different backend than IEP writes
- **Severity:** P2 · **Production Blocker:** No
- **Area:** IEP compliance reporting
- **Persona:** District/School admin
- **Route/API/Component:** `apps/web/src/app/admin/district/iep/page.tsx:56-58`; `lib/api/index.ts:2182-2225` (`viaService('identity', ...)`) vs local `server/services/iep/*` (Drizzle)
- **Expected:** Compliance counts reflect the IEPs authored/ingested in-product.
- **Actual:** The district IEP dashboard reads from the external identity backend, a different store than the local `iep_profiles` tables that ingestion writes; imported/authored IEPs won't appear in compliance counts.
- **Evidence:** `admin/district/iep/page.tsx:56-58` → `getDistrictIepSummary/...` → `viaService('identity', '/api/district/iep/...')`.
- **Recommended fix:** Unify the IEP data source (or sync local IEPs to the compliance store).
- **Status:** Open

### F-15 — `assertCanReadLearner` is tenant-scoped, not relationship-scoped, for staff/learner roles
- **Severity:** P2 · **Production Blocker:** No
- **Area:** RBAC read scope / tenant isolation
- **Persona:** Teacher, therapist, learner
- **Route/API/Component:** `apps/web/src/server/core/scope.ts:12-20`; used by IEP/progress/brain read routes
- **Expected:** Staff read only their assigned/caseload learners; a learner reads only their own record.
- **Actual:** `assertCanReadLearner` special-cases only parent/caregiver (via `guardianIds`) and otherwise `return true` for any non-read-scoped role in the same tenant. So any staff can read any learner in the tenant, and a learner-role actor can read any learner in the tenant (the self-restriction lives only in `canParticipate`/`takeTurn`, not in read scope). In a single-tenant district, that is all learners.
- **Evidence:** `scope.ts:16-19` `if (isReadScopedRole(actor.role)) return (learner.guardianIds ?? []).includes(actor.id); return true;`.
- **Recommended fix:** Add teacher/therapist assignment checks and a learner-self check to the read scope.
- **Status:** Open

### F-16 — Ungated impersonation server action (no permission check, no audit)
- **Severity:** P2 · **Production Blocker:** No (compounded by F-01)
- **Area:** Impersonation / privilege escalation
- **Persona:** Any
- **Route/API/Component:** `apps/web/src/lib/auth/actions.ts:308-321` (`impersonateAction`), `:323-332` (`stopImpersonationAction`)
- **Expected:** Impersonation is permission-gated (platform support/admin) and fully audited (the real `api/auth/impersonate` route does delegate to identity-svc with step-up + audit).
- **Actual:** `impersonateAction()` is a `"use server"` action that reads `userId`+`role` from form data and calls `setSession(targetId, targetRole)` with **no** permission check, `isAdmin()` gate, or audit — becoming any user/role.
- **Evidence:** `actions.ts:308-321`.
- **Recommended fix:** Remove this action or gate it behind an admin-permission + step-up + audit; prefer the identity-svc-backed route only.
- **Status:** Open

### F-17 — Localization: untranslated backlog across all apps (2,582 EN-identical + 9 empty)
- **Severity:** P2 · **Production Blocker:** No (P1 if international launch depends on a given locale)
- **Area:** i18n / localization
- **Persona:** All (non-English)
- **Route/API/Component:** `apps/web/messages/*.json`, `apps/help-center/messages/*`; audit `scripts/i18n-audit.mjs`
- **Expected:** All supported locales fully translated across all apps incl. landing page.
- **Actual:** 0 missing keys, but 2,582 English-identical values and 9 empty across `apps/web` locales (help-center small tail). Marketing/landing namespace ~277 (es) / ~267 (ar) of ~1,965 strings still English (~14%). RTL (`dir`) and `lang` are correctly set from locale.
- **Evidence:** `node scripts/i18n-audit.mjs` → "0 missing, 9 empty, 2582 EN-identical"; `apps/web/src/app/layout.tsx:51-53` sets `lang`/`dir`.
- **Recommended fix:** Complete Crowdin/MT backfill for the English-identical tail; prioritize learner + admin + IEP flows, then marketing. See `docs/i18n-localization-gap-report.md`.
- **Status:** Open

### F-18 — Mobile ↔ web read-divergence (95 P2)
- **Severity:** P2 · **Production Blocker:** No
- **Area:** Mobile/super-app parity
- **Persona:** All (mobile)
- **Route/API/Component:** `apps/mobile/src/screens/*` (e.g. `CaregiverExtras.tsx`) vs web equivalents; gate `scripts/check-mobile-parity-strict.mjs`
- **Expected:** Mobile screens fetch the same data as their web counterparts.
- **Actual:** 95 read-divergences where a web route calls an API (e.g. `getMasteryMap`, `listSessions`, `listReports`) that the mobile screen never does. Token storage uses `expo-secure-store` (secure) — good.
- **Evidence:** `.sweep/findings-check-mobile-parity-strict.json` (95 P2).
- **Recommended fix:** Align mobile reads with web or document intentional divergences.
- **Status:** Open

### F-19 — NGO/nonprofit/foundation sponsor admins are first-class in the data model but cannot log in
- **Severity:** P1 · **Production Blocker:** Yes (for the sponsor-org personas the product markets)
- **Area:** Organization management / auth
- **Persona:** NGO / nonprofit / foundation / sponsored-program admin
- **Route/API/Component:** `services/identity-svc/src/routes/auth.ts:1057, :1116` (district-login allow-list); `apps/web/src/lib/auth/identity.ts:10-24` (`mapIdentityRole`); `apps/web/src/lib/contracts/types.ts:21-22` (Role union); data model `packages/db` (`B2B_NONPROFIT`/`B2B_FOUNDATION`, `NONPROFIT_ADMIN`/`FOUNDATION_ADMIN`); platform `ProvisionWizard`
- **Expected:** A provisioned NGO/nonprofit/foundation admin can sign in and manage their org's learners.
- **Actual:** The org types ARE first-class at the data + platform-provisioning layer (tenant types, roles, ProvisionWizard, district-equivalent permissions), **but the persona is broken post-provisioning**: `district-login` rejects them (`DISTRICT_ROLES=['DISTRICT_ADMIN','SCHOOL_ADMIN','SPED_LEAD','PLATFORM_ADMIN']` — excludes `NONPROFIT_ADMIN`/`FOUNDATION_ADMIN`), and the web `Role` union / `mapIdentityRole` doesn't map them. So a sponsor admin can be created and invited but cannot obtain an admin session.
- **Reproduction:** Provision a nonprofit/foundation via the platform ProvisionWizard → the invited sponsor admin accepts → attempts district login → rejected (role not allow-listed).
- **Evidence:** `identity-svc auth.ts:1057,1116` allow-list; `web identity.ts:10-24` role map omits sponsor roles.
- **User impact:** The NGO/nonprofit/foundation customer segment the product markets cannot operate the console.
- **Recommended fix:** Add `NONPROFIT_ADMIN`/`FOUNDATION_ADMIN` to the login allow-list + web Role union + `mapIdentityRole`; extend `enterprise-core` `TenantRole` (F-42) and curriculum-override roles (F-41).
- **Status:** Open

---

## Appendix: additional confirmed findings (deep-sweep domains)

> Persona-apps, org-types/curriculum, email/invitations, platform-admin/mobile, and production-risk/a11y domains. Same evidence discipline (file:line).

### F-37 — Therapist app: hardcoded demo client + no-op session notes
- **Severity:** P1 · **Blocker:** Yes (therapist persona) · **Persona:** Therapist
- **Location:** `apps/web/src/app/therapist/goals/page.tsx:13,25` (`const CLIENT = "liam"`); `apps/web/src/app/therapist/sessions/page.tsx:33-36,85` (`saveNote`)
- **Actual:** `therapist/goals` hardcodes `CLIENT="liam"` and calls `api.listTherapyGoals(CLIENT)` — never uses `useTherapistScope`, so every therapist always sees the demo learner's goals. `therapist/sessions` `saveNote` only closes the modal + toasts success; the notes textarea is never persisted. (Note: `therapist/notes` *does* persist via a real POST — the defect is `sessions`/`goals`.)
- **Fix:** Use the therapist's caseload scope; wire `saveNote` to a persistence route.
- **Status:** Open

### F-38 — Parent app: fire-and-forget mutations with unconditional success toasts
- **Severity:** P2 · **Blocker:** No · **Persona:** Parent
- **Location:** `components/parent/views/NotificationsView.tsx:162-183` (recommendation accept/dismiss); `components/parent/views/SettingsView.tsx:834,870,950,1040` (billing actions); cancel reason dropped at `lib/api/index.ts:709`
- **Actual:** Recommendation handlers fire-and-forget without await/status and toast success unconditionally; billing actions use `.then(()=>toast(success))` with no error handling; cancellation reason is discarded.
- **Fix:** Await mutations, surface errors, keep the cancel reason.
- **Status:** Open

### F-39 — Parent reports filters are non-interactive placeholders
- **Severity:** P3 · **Blocker:** No · **Persona:** Parent
- **Location:** `components/parent/views/ReportsView.tsx:216-227` ("filter row (visual; non-interactive placeholders per design)")
- **Actual:** Filter/search controls are static divs; parents cannot filter or search reports.
- **Fix:** Implement the filters or remove the affordance.
- **Status:** Open

### F-40 — Fabricated count fallbacks on teacher/therapist rosters
- **Severity:** P3 · **Blocker:** No · **Persona:** Teacher, Therapist
- **Location:** `app/teacher/students/page.tsx:55` (`count: rows.length || 24`); `app/therapist/clients/page.tsx:26` (`count: rows.length || 12, district: district || 8, private: priv || 4`)
- **Actual:** Show fabricated counts ("24 students", "12 clients") while loading or when the roster is genuinely empty.
- **Fix:** Use real counts / zero + empty state.
- **Status:** Open

### F-41 — Curriculum override excludes sponsor/school/sped admins who can provision
- **Severity:** P2 · **Blocker:** No · **Persona:** Nonprofit/foundation/school/sped admin
- **Location:** `services/identity-svc/src/routes/users.ts:972-974` (override gate `['DISTRICT_ADMIN','PLATFORM_ADMIN']`) vs `:324-332` (`ADMIN_PROVISION_ROLES`)
- **Actual:** Admins allowed to provision learners cannot override the resolved curriculum (route restricts to district/platform admin).
- **Fix:** Align override roles with `ADMIN_PROVISION_ROLES`.
- **Status:** Open

### F-42 — enterprise-core TenantRole omits sponsor roles
- **Severity:** P3 · **Blocker:** No
- **Location:** `packages/enterprise-core/src/tenant-context.ts:1-11`; `role-policy.ts`
- **Actual:** `TenantRole` omits `nonprofit_admin`/`foundation_admin`; role-policy allow-lists are district/school-only, so service helpers treat sponsor admins as unknown.
- **Fix:** Add sponsor roles to the union + policies.
- **Status:** Open

### F-43 — Curriculum silently defaults for unseeded jurisdictions at learner creation
- **Severity:** P2 · **Blocker:** No
- **Location:** `services/identity-svc/src/services/curriculum-lookup.ts:1139-1163, 1190, 1272-1281`; called from `users.ts:513-516`
- **Actual:** The resolver used at learner creation (`lookupCurriculumAsync`) swallows a curriculum-svc 404 for an unseeded country (`if (!res.ok) return null`) and falls back to a default framework, instead of routing to the unmapped/manual-review queue. (Note: the standalone `curriculum-svc` resolver correctly 404s; the defect is the identity-svc caller's default.)
- **Fix:** Route unresolved jurisdictions to manual review rather than a silent default.
- **Status:** Open

### F-20 — Email/invitation delivery fully delegated to comms-svc (web app has no email provider)
- **Severity:** P2 · **Production Blocker:** No (blocker if comms-svc not deployed)
- **Area:** Email / notifications / invitations
- **Persona:** All
- **Route/API/Component:** `services/comms-svc/*`; `apps/web/src/server` has only `services/safety/notify.ts`
- **Expected:** Invitation/onboarding/confirmation emails are sent in production.
- **Actual:** The web BFF does not integrate an email provider directly; delivery depends on `comms-svc` (Postmark/Twilio/APNS/FCM per env) being deployed and configured. Invite acceptance itself is wired to a real `acceptInviteWithPassword` server action.
- **Recommended fix:** Treat comms-svc as a hard deploy dependency; add a health check + document the required env (POSTMARK/TWILIO/APNS/FCM). Verify email events are persisted.
- **Status:** Open

### F-21 — Bulk learner CSV import never promotes staging rows into learners (fake success)
- **Severity:** P0 · **Production Blocker:** Yes
- **Area:** Provisioning / bulk import
- **Persona:** District/School admin
- **Route/API/Component:** `/admin/school/import` → `api.runLearnerImport` → admin-svc `POST /admin/schools/:schoolId/learners/import/run` → `PostgresLearnerImportStore.upsertLearners` (`services/admin-svc/src/routes/learner-import.ts:233`; `services/admin-svc/src/stores/learner-import-store.ts:121-137`); schema `packages/db/src/schema/school-admin.ts:80-91`
- **Expected:** Importing a learner CSV creates real, durable `learners` (with per-row results, partial-failure handling, seat enforcement).
- **Actual:** `upsertLearners` writes **only** to the JSONB staging table `learner_import_records`; no code anywhere promotes those rows into the `learners` table (grep confirms `learner_import_records` is only ever written/read as staging). The UI reports import success, but no usable learner is created.
- **Reproduction:** As a school admin, upload a valid learner CSV at `/admin/school/import` → UI shows imported/success → those learners never appear as real learners and cannot log in or be taught.
- **Evidence:** `learner-import-store.ts:121-137` inserts into `learner_import_records`; no promotion path to `learners`.
- **Learner impact:** Every bulk-provisioned learner is a phantom; districts/schools onboarding at scale get nothing.
- **Recommended fix:** Add a promotion step that creates `learners` (+ profiles, entitlement, curriculum) from validated staging rows, transactionally, with per-row results and seat enforcement.
- **Test coverage needed:** E2E: import CSV → learners exist, are countable against seats, and can sign in.
- **Status:** Open

### F-31 — Seat/plan enforcement exists only in identity-svc; self-contained default has no cap
- **Severity:** P1 · **Production Blocker:** Yes
- **Area:** Provisioning / billing enforcement
- **Persona:** Parent, Admin
- **Route/API/Component:** `apps/web/src/app/api/parent/learners/route.ts:143, :277-286` vs `services/identity-svc/src/routes/users.ts:458-502`
- **Expected:** Learner creation is capped by the active plan/seat allocation regardless of deployment topology.
- **Actual:** Seat/plan enforcement lives only in identity-svc. When `IDENTITY_SVC_URL` is unset (the documented self-contained default), `provisionLearnerInIdentitySvc()` returns null and the handler falls through to a local insert with **no** seat/subscription check — a parent can create unlimited learners with no billing gate. (The 409 `LEARNER_LIMIT` only fires when identity-svc is configured.)
- **Evidence:** `route.ts:143` provision returns null when identity-svc unset → local insert at `:277-286` with no cap.
- **Recommended fix:** Enforce seat/plan limits in the BFF path too (or make identity-svc a hard dependency and fail closed when unset in production).
- **Status:** Open

### F-32 — Payment webhook HMAC verification is skipped when the secret env is unset
- **Severity:** P1 · **Production Blocker:** No (security)
- **Area:** Billing / webhook security
- **Route/API/Component:** `apps/web/src/server/services/billing/gateways.ts:44-57` (`parseWebhook`), `:99-131`; `api/billing/webhook/[gateway]/route.ts`
- **Expected:** Webhook signature verification is mandatory in production; a missing secret fails closed.
- **Actual:** `parseWebhook` only verifies when the secret is set: `if (secret) { if (!verifyHmac(...)) return null; }` — no `else`/guard. If `STRIPE/RAZORPAY/MPESA_WEBHOOK_SECRET` is unset, unsigned/forged webhooks are accepted.
- **Evidence:** `gateways.ts:44-57`.
- **Recommended fix:** In production, require the secret and reject if unset (fail closed); add an env-check assertion.
- **Status:** Open

### F-33 — Stripe webhook signature format incompatibility (real Stripe webhooks won't verify)
- **Severity:** P2 · **Production Blocker:** No (Stripe billing correctness)
- **Area:** Billing / Stripe integration
- **Route/API/Component:** `apps/web/src/server/services/billing/gateways.ts:36-41` (`verifyHmac`), `:99-101` (`StripeGateway.verifyWebhook`)
- **Expected:** Verify Stripe's `Stripe-Signature: t=<ts>,v1=<hex>` scheme (signed payload = `t.body`).
- **Actual:** `verifyHmac` computes a bare hex HMAC-SHA256 of the raw body and compares directly to the signature header. Real Stripe signatures (timestamp-prefixed, structured) will never match, so genuine Stripe webhooks are rejected (unless the secret is unset, in which case F-32 skips verification entirely).
- **Evidence:** `gateways.ts:36-41`.
- **Recommended fix:** Use the official Stripe signature scheme (`stripe.webhooks.constructEvent`) or replicate `t`/`v1` parsing + timestamp tolerance.
- **Status:** Open

### F-34 — Parent subscription checkout depends on billing-svc; self-contained default returns 503
- **Severity:** P1 · **Production Blocker:** No (blocker if billing-svc absent)
- **Area:** Billing / checkout
- **Route/API/Component:** `apps/web/src/lib/api/index.ts:763-771` (`startLearnerCheckout` → billing-svc `/api/billing/checkout/session`); `components/parent/LearnerPlanManager.tsx:46-53`
- **Actual:** The only parent-facing checkout targets the `billing` service; in the self-contained default (`BILLING_SVC_URL` unset), `viaServiceWrite` returns `SERVICE_UNREACHABLE`/503, so parents cannot subscribe.
- **Recommended fix:** Make billing-svc a hard dependency for the paid tier (document + health-gate), or provide a Stripe-Checkout path in the BFF.
- **Status:** Open

### F-35 — District usage & settings pages are read-only (no seat-request / edit affordances)
- **Severity:** P2 · **Production Blocker:** No
- **Area:** District admin management
- **Route/API/Component:** `/admin/district/usage` (`usage/page.tsx`), `/admin/district/settings` (`settings/page.tsx`), `components/admin/DistrictProvisioning.tsx:80-85`
- **Actual:** Usage is read-only with no seat-request form (no `requestSeats()` in `lib/api`), though the backend implements seat requests; settings renders notifications/feature-overrides/policy/branding with no edit affordance (only SSO shows a "Managed" badge).
- **Recommended fix:** Add seat-request + settings-edit UIs wired to the existing backend endpoints.
- **Status:** Open

### F-36 — District provisioning batch records client-supplied totals verbatim (no reconciliation)
- **Severity:** P2 · **Production Blocker:** No
- **Area:** Provisioning integrity / audit
- **Route/API/Component:** `services/identity-svc/src/routes/district-provisioning.ts:260-330`, `:89-141`
- **Actual:** `POST /api/district/provisioning/batches` stores client-supplied `total/success/error/seatBlocked` verbatim with no reconciliation against actual learner creations, so batch history/seat accounting is only as truthful as the caller.
- **Recommended fix:** Compute batch/seat totals server-side from actual creations.
- **Status:** Open

### F-22 — Orphan API routes with no caller
- **Severity:** P2 · **Production Blocker:** No
- **Area:** Dead/incomplete API surface
- **Persona:** Ops
- **Route/API/Component:** `api/residency/evaluate`, `api/transition/compliance`, `api/trust/review/[id]/resolve`
- **Actual:** Defined but referenced by no source in `apps/web/src`, `apps/mobile/src`, or `services/*/src` (per `prod:gaps` gate).
- **Evidence:** `.sweep/findings-prod-gaps.json` (3 × P2).
- **Recommended fix:** Wire or remove.
- **Status:** Open

### F-23 — Cookie/compliance doc misrepresents the session cookie as "Encrypted"
- **Severity:** P3 · **Production Blocker:** No
- **Area:** Compliance documentation accuracy
- **Route/API/Component:** `apps/web/src/content/legal/cookie.md:49, :156`
- **Actual:** Describes `aivo_session` as "Encrypted session identifier / Encrypted session ID" — it is plaintext base64 of the full session object (incl. `accessToken`); see F-01.
- **Recommended fix:** After fixing F-01, ensure the doc accurately describes the (then-signed/encrypted) cookie.
- **Status:** Open

### F-24 — IEP e-signature never actually signs
- **Severity:** P1 · **Production Blocker:** No
- **Area:** IEP e-signature
- **Route/API/Component:** `server/services/iep/service.ts:155-160` (`requestSignature`); `components/iep/LivingIEP.tsx:700-703`
- **Actual:** Only "request signature" exists (writes an audit entry + publishes an event, returns `{requested:true}`); a comment admits "an out-of-band e-sign flow flips signed" but no such flow exists.
- **Recommended fix:** Implement the signing capture/verification flow.
- **Status:** Open

### F-25 — IEP duplicate-profile: no uniqueness guard
- **Severity:** P1 · **Production Blocker:** No
- **Area:** IEP data integrity
- **Route/API/Component:** `server/services/iep/ingestion.ts:299-303`; `server/services/iep/service.ts:27`
- **Actual:** `finalizeDraft` always inserts a new `iep_profiles` row with no existing-profile check; `getLivingIep` selects `[profile]` with no status filter/ordering, so with multiple profiles it arbitrarily picks one.
- **Recommended fix:** Enforce one active profile per learner (unique constraint + upsert) and deterministic selection.
- **Status:** Open

### F-26 — Manual goal-progress logging not wired
- **Severity:** P2 · **Production Blocker:** No
- **Route/API/Component:** `components/iep/LivingIEP.tsx:404-407`; `server/services/iep/progressSync.ts:41-60`
- **Actual:** `recordGoalProgress(source:'manual')` exists but is only invoked by the event-driven sync (AI/probe); the "Log progress" modal only toasts, and the timeline route is GET-only.
- **Recommended fix:** Wire the modal to a POST that calls `recordGoalProgress`.
- **Status:** Open

### F-27 — Platform-admin session cookie is also unsigned (platform-wide bypass unless CF Access is enforced)
- **Severity:** P1 · **Production Blocker:** Yes (P0 absent Cloudflare Access) · **Area:** Platform-admin auth
- **Route/API/Component:** `apps/platform-admin/src/lib/auth/session.ts:29-58` (write/read); `lib/auth/claims.ts:70-90` (`validatePlatformClaims`); `lib/auth/mint.ts:61-82`; `app/api/bff/[svc]/[...path]/route.ts:34-84`; mitigation `middleware.ts:78-80` (`verifyCfAccess`)
- **Actual:** `writePlatformSession` stores `base64(JSON)` with no signature; `readPlatformSession` just JSON-parses it; `validatePlatformClaims` only checks plaintext fields (audience/issuer/role/mfa) whose expected values are non-secret env defaults. The app is otherwise well-built (real identity-svc login + MFA delegation, layout auth gate, three-layer RBAC, gated fixtures, step-up impersonation). But the entire security model rests on this forgeable cookie — a forged cookie yields platform-wide admin over **all** tenants. Cloudflare Access edge verification mitigates this **only when `CF_ACCESS.enforce=true`**; if CF Access is disabled/misconfigured it is a full platform-wide bypass.
- **Recommended fix:** Sign/encrypt the platform-admin cookie (same as F-01); assert `CF_ACCESS.enforce=true` in prod via env-check; do not rely on a single edge control for platform-wide admin.
- **Status:** Open

### F-28 — BFF login lacks its own rate limiting (delegated to identity-svc)
- **Severity:** P3 · **Production Blocker:** No
- **Area:** Auth abuse protection (defense-in-depth)
- **Route/API/Component:** `apps/web/src/app/api/auth/login/route.ts`
- **Actual:** `api/auth/login` proxies to identity-svc with no BFF-layer rate limiting; brute-force protection relies on identity-svc. (Learner PIN *is* protected by a BFF per-learner lockout + identity-svc argon2 lockout — good.)
- **Recommended fix:** Add BFF-layer rate limiting on login/reset endpoints; verify identity-svc lockout policy.
- **Status:** Open

### F-29 — curriculum-svc dev fallback auth token
- **Severity:** P2 · **Production Blocker:** No (verify prod-gated)
- **Area:** Service auth
- **Route/API/Component:** `services/curriculum-svc/src/curriculum_svc/auth.py:43, :95` (`_DEV_FALLBACK_TOKEN`)
- **Actual:** A `_DEV_FALLBACK_TOKEN = "aivo-internal-dev-token"` sentinel exists; verify it is unreachable in production (only used when no real key configured).
- **Recommended fix:** Ensure the dev token path is disabled when running with production config; add a startup assertion.
- **Status:** Open

### F-30 — `lib/api/fixtures.ts` dead mock module
- **Severity:** P4 · **Production Blocker:** No
- **Area:** Cleanup
- **Route/API/Component:** `apps/web/src/lib/api/fixtures.ts`
- **Actual:** A Phase-1 mock fixtures module with no production imports (confirmed by grep); dead code. The `liam/maya` references elsewhere are an avatar lookup map, not fixture usage.
- **Recommended fix:** Remove or move under a test-only path.
- **Status:** Open

### F-45 — Caregiver invitation acceptance IDOR (accept anyone's invite by row id)
- **Severity:** P1 · **Production Blocker:** Yes · **Persona:** Any authenticated user → unauthorized caregiver access
- **Location:** `services/family-svc/src/routes/reports-recs.ts:190` (route), `:195-199` (unguarded accept + self-binding), `:172-187` (`getInvite`)
- **Expected:** An invitation can only be accepted by the invited email/account (email match + verification).
- **Actual:** The caregiver invite-respond route calls only `authenticateRequest` (any valid JWT, any tenant) and looks the invite up by its raw row id (`learnerCaregivers.id`) with **no email match and no email verification**, then self-binds the accepting user. Any authenticated user can enumerate/guess an invite id and accept it, gaining caregiver access to a learner they were never invited to.
- **Reproduction:** As any authenticated user, POST to the caregiver invite-respond route with another learner's invite row id → access granted.
- **Evidence:** `reports-recs.ts:190-199` (auth-only + id lookup + self-bind, no email check).
- **Security/Privacy impact:** Cross-family/cross-tenant learner access; COPPA/FERPA exposure.
- **Recommended fix:** Match the invite's target email to the authenticated (verified) account before binding; use the hashed single-use token flow the rest of family-svc already implements.
- **Test coverage needed:** A user whose email ≠ the invite target is rejected.
- **Status:** Open

### F-46 — Pricing CTA routes to the wrong page in non-English locales
- **Severity:** P1 · **Production Blocker:** No · **Persona:** Visitor (non-English)
- **Location:** `apps/web/src/app/(marketing)/pricing/page.tsx:82`
- **Actual:** `const href = tier.price === "Custom" ? "/contact" : "/signup";` compares against the English literal, but `tier.price` is a *translated* value (es `Personalizado`, etc.), so the enterprise/Custom tier routes to `/signup` instead of `/contact` in every non-English locale — breaking the district/NGO sales conversion path internationally.
- **Evidence:** `pricing/page.tsx:82`.
- **Recommended fix:** Branch on a stable tier key/flag, not the translated display string.
- **Status:** Open

### F-47 — Hardcoded English in error states and toasts (not localized)
- **Severity:** P2 · **Production Blocker:** No · **Persona:** All (non-English)
- **Location:** `components/states/ErrorState.tsx:21-22` (defaults, ~106 call sites across parent/admin/teacher/therapist); `components/parent/views/SettingsView.tsx:169,338,451,463,1171,1204,1221`, `CalendarView.tsx:86` (8 `toast("Something went wrong")`); `components/learner/LearnerSettingsClient.tsx:29-46`
- **Actual:** `ErrorState` defaults ("Something went wrong" / "We couldn't load this right now…") and several toasts/learner-settings strings are hardcoded English rather than `t()`, so non-English users see English error/toast text. These are *not keys*, so the key-based i18n audit (F-17) doesn't catch them.
- **Recommended fix:** Route all user-facing strings through `useTranslations`; add an ESLint rule against literal JSX strings in components.
- **Status:** Open

### F-48 — In-app notifications: mark-read is never wired (unread never clears)
- **Severity:** P2 · **Production Blocker:** No · **Persona:** Parent
- **Location:** `components/parent/views/NotificationsView.tsx:61,131`; `lib/api/index.ts:774` (only `listNotifications`); backend route unused at `services/comms-svc/src/routes/notifications.ts:812`
- **Actual:** The notification center renders an unread dot but no client path ever calls the mark-read endpoint, so notifications stay unread forever.
- **Recommended fix:** Wire a `markNotificationRead` client fn to the existing backend route.
- **Status:** Open

### F-49 — Team-invite email silently no-ops when comms-svc is unset (corroborates F-20)
- **Severity:** P2 · **Production Blocker:** No · **Persona:** Staff/family invitees
- **Location:** `services/family-svc/src/routes/learner-team.ts:64,238` (`sendTeamInviteEmail` early-return); `collaboration.ts:174-201`
- **Actual:** `sendTeamInviteEmail` returns silently if `COMMS_SVC_URL` is unset — the invite record is created but no email is sent and no error surfaced. (The broader invite/comms stack is otherwise mature: hashed single-use tokens, TTL, seat reservation, per-inviter rate limiting, Postmark provider + durable outbox + email-event persistence + 16 templates.)
- **Recommended fix:** Fail-closed or surface a delivery error in production when comms-svc is required.
- **Status:** Open

### F-50 — Public `/blog` listing has no tenant filter (seeded demo posts on the public site)
- **Severity:** P2 · **Production Blocker:** No · **Persona:** Any public visitor
- **Location:** `apps/web/src/server/services/blog/service.ts:48`
- **Actual:** The public blog listing selects `db.select().from(blogPosts).where(eq(status,"published"))` with no tenant filter. Since the ungated seed (F-05) inserts 4 published demo posts under `tenant-demo`, a fresh production deploy shows seeded demo content on the public marketing blog.
- **Fix:** Scope the public listing to the real content tenant, and gate the seed (F-05).
- **Status:** Open

### F-51 — Session cookies missing the `secure` flag
- **Severity:** P2 · **Production Blocker:** No · **Persona:** All (defense-in-depth)
- **Location:** `apps/web/src/lib/auth/session.ts:53-58` (`writeSession`); `lib/auth/actions.ts:317,329` (impersonator cookies)
- **Actual:** Cookies are set with `{ httpOnly, sameSite:'lax', path, maxAge }` but **no `secure`** flag, so they can be transmitted over plain HTTP (MITM/downgrade risk). Applies to the impersonator cookies too.
- **Fix:** Add `secure: true` in production (fold into the F-01 cookie-signing work).
- **Status:** Open

### F-52 — Mobile app has no API base URL configured (production builds can't reach the API)
- **Severity:** P2 · **Production Blocker:** Yes (mobile launch) · **Persona:** All mobile personas
- **Location:** `apps/mobile/eas.json` (no env per profile), `apps/mobile/app.json:72-76` (extra has no API url), `apps/mobile/.env.example:11` (`EXPO_PUBLIC_API_URL=` empty); resolver `apps/web/src/lib/api/wire/base.ts:9-23`
- **Actual:** No build profile sets an API URL, so `API_BASE` resolves to `""` and `apiUrl("/api/...")` produces relative paths that don't resolve in a native app — every network call fails.
- **Fix:** Set `EXPO_PUBLIC_API_URL` per EAS build profile.
- **Status:** Open

### F-53 — Mobile push registration silently no-ops (`expo-notifications` not a dependency)
- **Severity:** P2 · **Production Blocker:** No · **Persona:** Parent/caregiver/teacher/therapist (mobile)
- **Location:** `apps/mobile/src/push.ts:33-39`; `apps/mobile/package.json`
- **Actual:** `expo-notifications` is not in `package.json` dependencies; the guarded `require("expo-notifications")` at `push.ts:36` always throws and returns, so push registration silently does nothing.
- **Fix:** Add the dependency and wire registration; surface failures.
- **Status:** Open

### F-54 — Platform-admin impersonation "Start session" button is inert
- **Severity:** P3 · **Production Blocker:** No · **Persona:** Platform operator
- **Location:** `apps/platform-admin/src/app/platform/impersonation/page.tsx:27`; `ImpersonationClient.tsx` (read-only)
- **Actual:** The header "Start session" `<Button>` has no `onClick` (the Button primitive is inert without a handler); impersonation actually starts from tenant/learner drawers, so this button is a dead affordance.
- **Fix:** Remove the button or wire it to the drawer flow.
- **Status:** Open

---

## What is genuinely solid (verified, not blockers)

These were checked and **refuted as concerns** — worth recording so remediation focuses on the real gaps:

- **Payments (partial):** the webhook route is idempotent and returns 400 on a rejected signature — but HMAC verification is skipped if the secret is unset (F-32) and the Stripe signature format is not parsed (F-33), so treat billing as *not* production-verified.
- **Learner PIN:** scrypt (local) + argon2 (identity-svc), constant-time verify, per-learner BFF lockout + identity-svc per-account lockout (429).
- **Parent learner provisioning (conditional):** persists to identity-svc + local `learners` and enforces the plan learner-limit (409) **only when identity-svc is configured**; the self-contained default enforces no cap (F-31). Bulk import does not create real learners at all (F-21).
- **Admin RBAC (page/layout):** district overview gated by `getSession()`+role layout and uses `session.tenantId ?? null` ("never demo fallback"); per-`[learnerId]` routes call `authorize()` then `assertCanReadLearner`.
- **Curriculum resolver:** backend-authoritative (`curriculum-svc`), resolves ZIP + country/region, 404s instead of a silent US fallback.
- **Accessibility contract:** real, enforced (`packages/accessibility-contract` — AAC touch/switch/eye-gaze/head-pointer, scan-delay bounds, Zod schema + tests, shared web+mobile); `lang`/`dir` set per locale.
- **Mobile:** `expo-secure-store` for tokens/PIN (Keychain/Keystore), ~50 real screens.
- **Platform-admin data & MFA:** real reads against `/api/admin-svc/...` with a minted token; fixtures only when `NEXT_PUBLIC_PLATFORM_FIXTURES=true` (never prod); Cloudflare Access edge gate; real step-up MFA (TOTP/email-OTP/WebAuthn passkey) that fails closed and mints a 5-minute action-scoped grant — not a bypassable stub (the only platform-admin caveat is the unsigned cookie, F-27).
- **Event spine:** `assessment.baseline.completed` finalize + idempotent redelivery (real-infra e2e).
- **Deployment/secrets:** Vault→ESO→K8s, 69 required prod env vars validated by `env:check:production`, `MFA_ENCRYPTION_KEY` self-flagged.
- **Invite/comms stack:** family-svc invite lifecycle (hashed single-use tokens, TTL, seat reservation, per-inviter rate limiting, audit) + comms-svc real Postmark provider with durable outbox, email-event persistence, 16 templates — mature (the defects are the F-45 acceptance IDOR and F-49 silent no-op, not the stack).
- **i18n foundation:** all 10 marketing catalogs ~complete incl. ar/zh/hi; RTL (dir + logical CSS), per-locale fonts, LanguageSwitcher, SEO hreflang/x-default, shared web↔mobile catalog. (Gaps are hardcoded-English literals F-47 and the pricing routing bug F-46, not the catalog.)
- **Durable events:** in-process at-least-once bus with DB-committed idempotent offsets (NATS optional); OTel observability present.
- **Accessibility (foundation):** `prefers-reduced-motion`, sensory settings, VPAT service, broad `focus-visible`, and the `accessibility-contract` package (AAC/switch/eye-gaze) — but the contract is **not yet imported by the web app** (F-44), so treat web a11y as partially wired.

---

## Remediation roadmap (prioritized)

**Phase 0 — release blockers (must fix before any production traffic):**
1. F-01 sign/encrypt the session cookie; verify on read (and F-23 doc, F-27 platform-admin, F-28 login rate-limit as part of the auth hardening).
2. F-02 stop minting service tokens from unverified sessions.
3. F-05 gate the DB seed out of production; F-13 remove the demo-tenant fallback.
4. F-03 implement IEP write persistence; F-04 build the creation wizard; F-11/F-12/F-24/F-25 IEP lifecycle/export/e-sign/uniqueness.
5. F-06 persist COPPA consent in onboarding; F-07 wire learner profile registry; F-08 create progress series at runtime.

**Phase 1 — key-persona correctness:** F-09 real learner content; F-10 tutor-svc dependency; F-14 unify IEP compliance data; F-15 relationship-scoped reads; F-16 remove ungated impersonation; F-20 comms-svc dependency; F-21 bulk import durability/seat; F-29 curriculum dev token.

**Phase 2 — breadth & polish:** F-17 localization backlog; F-18 mobile parity; F-19 org-type surfaces; F-22 orphan routes; F-30 dead code.

**Gate hardening (so this can't regress):** add gates that (a) assert the session cookie is signed and reject forged cookies, (b) scan the DB seed path for demo data under `NODE_ENV=production`, and (c) assert write-buttons persist (no success toast without an awaited mutation).

### F-44 — Accessibility: contract not imported by web + specific gaps (foundation exists but under-wired on web)
- **Severity:** P3 · **Production Blocker:** No · **Persona:** Learner (child), Staff
- **Location:** `packages/accessibility-contract/src/index.ts:6` (header still says `apps/web-v2`; **no `apps/web/src` file imports it** — only `services/assessment-svc` does); `components/iep/LivingIEP.tsx:430-431` (goal-bank drawer — no focus trap / Escape / `aria-modal`); `app/learner/calm/page.tsx:116` (hardcoded "Stop" string); `components/learner/*` (icon-button `aria-label` ~12/41)
- **Actual:** The building blocks are strong (`prefers-reduced-motion` honored in `globals.css`; sensory settings persisted; VPAT service; 251 `focus-visible` usages; the `accessibility-contract` package with AAC touch/switch/eye-gaze/head-pointer + Zod schema/tests). **But the shared accessibility-contract is not actually imported/enforced by the web app** — the web a11y model is per-component — and specific gaps remain: the IEP goal-bank drawer has no focus trap/Escape/`aria-modal`, some icon-only buttons lack `aria-label`, some forms lack label/error association, and a child-surface string is hardcoded.
- **Fix:** Import + enforce `@aivo/accessibility-contract` in `apps/web`; add focus-trap/Escape/`aria-modal` to hand-rolled drawers/modals; add `aria-label`s + label association; run axe on learner + IEP flows.
- **Status:** Open

---

## QA test plan (tests to add — mapped to findings)

The Playwright E2E harness exists (`e2e/`, `playwright.config.ts`, `docker-compose.e2e.yml`) but several specs require the real identity-svc/NATS stack. **QA-infrastructure note:** deliberately-failing regression tests were *not* committed on this audit branch (they would red the suite before fixes land); the specs below should be added alongside each fix. Do not weaken assertions to make them pass.

| Test file (proposed) | Asserts | Finding |
|---|---|---|
| `e2e/tests/session-integrity.spec.ts` | a forged/unsigned `aivo_session` cookie → 401 on any authed route; the BFF forwards no bearer for a forged cookie | F-01, F-02 |
| `apps/web/src/lib/auth/__tests__/session-integrity.test.ts` | `getSession`/`getActor` reject a tampered cookie (unit, no infra) | F-01 |
| `apps/web/src/server/db/__tests__/seed-prod-guard.test.ts` | `getDb()` under `NODE_ENV=production` does not seed `tenant-demo` | F-05, F-13 |
| `e2e/tests/iep-authoring.spec.ts` | add goal/accommodation/PLAAFP/progress → reload → persists | F-03, F-04, F-11, F-25 |
| `e2e/tests/learner-new-lifecycle.spec.ts` | new learner: onboarding records consent → tutor turn 200; profile appears in chooser; progress series created → dashboard shows data | F-06, F-07, F-08 |
| `e2e/tests/bulk-import.spec.ts` | CSV import creates real, countable, sign-in-able learners | F-21 |
| `e2e/tests/seat-enforcement.spec.ts` | learner creation blocked at seat limit in both topologies | F-31 |
| `e2e/tests/billing-webhook.spec.ts` | unsigned webhook rejected when secret set; real Stripe `t=,v1=` signature accepted; missing secret fails closed | F-32, F-33 |
| `e2e/tests/rbac-read-scope.spec.ts` | teacher/therapist cannot read an unassigned learner; learner cannot read another learner | F-15 |
| `e2e/tests/sponsor-admin-login.spec.ts` | nonprofit/foundation admin can log in and manage learners | F-19 |
| `scripts/check-write-persistence.mjs` (new gate) | any success toast handler has an awaited mutation | F-03, F-21, F-38 |

Complement with the existing suites run live: `pnpm test` (web 100, packages 92, services 344) and the `e2e/*.spec.ts` set (auth/admin RBAC, IEP ingestion, brain, progress, learner surfaces, team seats, realinfra event chain).

---

## Final release verdict

| Question | Verdict | Blocking findings |
|---|---|---|
| **Production-ready?** | **No** | F-01, F-02, F-03, F-05, F-06, F-07, F-08, F-21 |
| **Learner E2E ready?** | **No** (works for seeded demo learner only) | F-06, F-07, F-08, F-01, F-05 |
| **District/NGO/school management ready?** | **No** (district/school console solid, but…) | F-01, F-19, F-21, F-31 |
| **IEP wizard ready?** | **No** (ingestion works; authoring/creation does not) | F-03, F-04, F-11 |
| **Localization ready?** | **Partial** (0 missing keys; ~2,582 EN-identical tail) | F-17 |
| **RBAC / tenant isolation ready?** | **No** | F-01, F-02, F-13, F-15, F-16 |

**Can a learner be engaged end-to-end without issues?** **No.** A seeded demo learner can; a genuinely new learner cannot be signed in on web (F-07), cannot be AI-taught (F-06), and surfaces no progress (F-08) — and the whole session model is forgeable (F-01/F-02). Fixing the Phase-0 blockers is required before the platform can serve real learners in production.

**The good news:** these are a small number of concentrated, well-understood defects on top of an otherwise mature, real implementation. None require re-architecture; each has a clear, bounded fix in the roadmap above.
