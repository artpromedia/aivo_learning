# Stage 1 Completeness Audit Report & Build-or-Remove Triage

- **Branch:** `release/completeness` (Draft PR [#505](https://github.com/artpromedia/aivo_learning/pull/505))
- **Audit date:** November 26, 2026
- **Integrated sources:** `main` (`20433c258`), `codex/auth-launch-access` (`5736d281e`), `fix/lesson-prepare-compatibility` (`8531f4608`)
- **Runtime configuration verified:** `NODE_ENV=production`, `AIVO_AUTH_ENTRY_V2=true`, `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true`, `EXPO_PUBLIC_ACTIVATION_V2=true`, `AUTH_PROVIDER=dual`, `NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK=false` (fixture fallbacks strictly disabled)
- **Machine-readable ledgers & evidence:**
  - Full 618-row screen ledger: `docs/qa/completeness/LEDGER.csv`
  - Complete route/service inventory (1a): `docs/qa/completeness/inventory.json`
  - Static stub/placeholder/501 scan (1b): `docs/qa/completeness/static-scan.json`
  - Live Playwright crawl & Stage 1e evidence (1c/1d/1e): `docs/qa/completeness/web-crawl-evidence.json`
  - Stage 0 sign-in receipts: `docs/qa/completeness/stage0-evidence.json`
  - Staging workforce OIDC guide: `docs/qa/completeness/workforce-oidc-setup.md`

> **Hard Gate:** No product code has been modified in Stage 1. Implementation (Stage 2/3) waits for owner approval (`"approved"`) of the Build-or-Remove Triage in Section 6.

---

## 1. Executive Summary (All 5 Apps, 618 Screens, 327 API Routes, 32 Services)

| App | Platform | Total | Complete | Redirect | Gated (Prod 404) | Partial | Broken | Unverified |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `apps/web` | web | 394 | 347 | 20 | 6 | 12 | 2 | 7 |
| `apps/mobile` | iOS, Android | 118 | 0 | 0 | 0 | 1 | 0 | 117 |
| `apps/platform-admin` | web | 84 | 1 | 1 | 0 | 0 | 0 | 82 |
| `apps/shop` | web | 7 | 5 | 0 | 0 | 2 | 0 | 0 |
| `apps/help-center` | web | 15 | 14 | 0 | 1 | 0 | 0 | 0 |
| **Total** | | **618** | **367** | **21** | **7** | **15** | **2** | **206** |

### Live Crawl Headline Metrics (`web-crawl-evidence.json`)

- **426 web routes crawled live** in headless Chromium against production `next start` / `standalone/server.js` builds with 11 real backend microservices (`identity`, `family`, `learning`, `admin`, `billing`, `reports`, `engagement`, `comms`, `tenant`, `status-page`, `data-governance`) and local PostgreSQL + Redis.
- **0** HTTP 5xx page responses, **0** HTTP 500 API errors, **0** dead `href="#"` links, **0** broken images (`naturalWidth === 0`).
- **2 live Broken screens caught:**
  1. `apps/web /admin/district/scim` throws **Minified React error #418** (hydration mismatch) in production.
  2. `apps/web /assessment/[learnerId]` lacks a learner-role rejection guard (`page.tsx:31` falls back non-assessor sessions to `role="caregiver"`), causing a signed-in child learner to render `"Something went wrong"`.
- **1 Blocker auth-routing bug caught in Stage 0 live sign-in:**
  - `secondParent` (co-parent) signs in via real V2 Clerk + `/api/auth/clerk/session` (`HTTP 200`), but `services/identity-svc/src/routes/clerk-exchange.ts:245-248` queries only `learners.parent_id = user.id` and ignores `learner_parents`. Consequently every co-parent gets `contexts.learners = []`, `onboarding.state = "parent_onboarding"`, and is misrouted to `/welcome` instead of `/parent/home` (or `/context`).
- **Grade-band parity (Grade 2 K-5 `Leo Rivera` vs Grade 9 9-12 `Nadia Rivera`):** Both signed in via full browser V2 `/signin/learner` keypad flow and rendered `/learner`, `/learner/homework`, and `/learner/rewards` with HTTP 200 and zero JS/API errors.
- **5 routes surfaced HTTP 503** exclusively because 3 optional microservices (`assessment-svc`, `integration-svc`, `tutor-svc`) were not booted in the Stage 0 11-service runner; they degrade truthfully without fixture fallbacks.

---

## 2. Stage 1e — States, i18n / RTL, Responsive Viewport & Accessibility Checks

All **11/11** automated Stage 1e probes in `web-crawl-evidence.json` passed:

| Probe | Result | Observed Details |
| --- | --- | --- |
| `/ar/signin` | PASS | HTTP 200, `<html dir="rtl" lang="ar">`, Arabic glyphs rendered |
| `/ar/how-it-works` | PASS | HTTP 200, `<html dir="rtl" lang="ar">`, Arabic glyphs rendered (`2215` chars) |
| `/es/signin` | PASS | HTTP 200, `<html dir="ltr" lang="es">`, Spanish copy rendered |
| `/es/how-it-works` | PASS | HTTP 200, `<html dir="ltr" lang="es">`, Spanish copy rendered |
| Mobile `390x844` overflow (`7` core screens across `web`, `shop`, `help-center`) | PASS (7/7) | `0px` horizontal overflow and `0` images missing `alt` across `/signin`, `/parent/home`, `/learner`, `/teacher`, `/admin`, `shop /`, `help-center /` |

**Concrete i18n / WCAG findings discovered:**
1. **Missing `<main>` landmark on `/signin`:** V2 `AccessEntry` renders with `hasMainLandmark: false` (WCAG 1.3.1 / 2.4.1 landmark gap).
2. **Hardcoded English strings bypassing `next-intl` on 5 authenticated workspace pages:**
   - `apps/web/src/app/parent/home/page.tsx:49` (`"Choose a learner workspace"`)
   - `apps/web/src/app/caregiver/page.tsx:12` (`"Choose a care workspace"`, `"My school support assignments"`)
   - `apps/web/src/app/therapist/page.tsx:12` (`"Choose a therapy workspace"`, `"My school support assignments"`)
   - `apps/web/src/app/teacher/page.tsx:15` (`"Review teaching workspaces and roster"`, `"My school support assignments"`)
   - `apps/web/src/app/teacher/students/page.tsx:47` (`"Choose a learner workspace"`)
3. **Orphaned legacy i18n key across all 10 locales:** `auth.password.noPassword` remains in all 10 `apps/web/messages/*.json` files after passwordless legacy changes.

---

## 3. Stage 1f — Store Listings, Help Center & Public Claims vs. Reality

| Claim & Location | Current Product Reality | Gap Severity |
| --- | --- | --- |
| **App Store & Play Store advertise SMS / phone sign-in:** `apps/mobile/store/appstore/LISTING.md:54,133`, `apps/mobile/store/playstore/LISTING.md:73` ("sign-in with phone… phone (SMS code)") | `docs/auth/account-entry-v2-release.md:16` explicitly disables hosted phone sign-in, signup, and recovery when V2 account entry is ON (`/signin/phone` redirects to `/signin?adult=1`). | **Blocker** (store review rejection / user-misleading claim) |
| **Store listings promise "export or delete data anytime":** `appstore/LISTING.md:95-96,103`, `playstore/LISTING.md:41,45` | 1. `packages/db/src/learner-lifecycle-inventory.ts` has **276 tables** marked `"review_required"` (including `adult_journey_audit`, `adult_journey_invitations`, `adult_journey_memberships`).<br>2. On mobile, `apps/mobile/src/screens/Privacy.tsx:69` calls `api.exportLearnerData(id)` and **discards the returned payload** without writing a file or opening a share sheet.<br>3. Per-learner erase is admin-only (`data-rights/route.ts:82-85`); parents have a 30-day account-deletion *request* flow, not instant per-learner deletion. | **Major** |
| **Shop policy pages show prelaunch draft banners:** `apps/shop/src/app/policies/[slug]/page.tsx:8`, `apps/shop/src/app/help/page.tsx:6` | Production `apps/shop` renders `<DraftPolicyNotice />` ("Prelaunch policy status" / "Draft updated 27 October 2026" / "Proposed launch policy highlights") on live `/help/` and `/policies/*` pages. | **Minor** |

---

## 4. Stage 1g — Reconciliation with Existing Audits & Ledgers

| Existing Audit / Ledger | Reconciliation on `release/completeness` |
| --- | --- |
| `docs/curriculum/k12-7/grade-learner-coverage.md` | Still records `0/224` passed across web/iOS/Android (`Static source/registry inventory only; no authenticated live serving comparison, executed journey, or learner evidence recorded`). Must only be updated in Stage 4 with real candidate-bound receipts. |
| `docs/mobile-stub-placeholder-noop-audit.md` (`STB-01`..`STB-10`) | Verified fixed on current HEAD: `InviteSheet.tsx` deleted (`STB-05`), `push.ts` now wires `addNotificationResponseReceivedListener` & `getLastNotificationResponseAsync` (`STB-01`), `useData.ts` now gates the 260ms delay behind `__DEV__` (`STB-08`), `AppContext.loginLearner` removed (`STB-07`), `StandardPage` removed from `App.tsx` (`STB-04`/`STB-09`). **Still open:** `apps/mobile/src/screens/Privacy.tsx:69` export discard, and `apps/mobile` native runtime verification on iOS & Android. |
| `docs/admin-control-panel-gap-audit.md` | Previous P0/P1 wiring gaps (`pilot.create`, `getPilots()`, `createWebhook`, `runJob`, charts/KPIs) are implemented on `main`. Live authenticated verification of all 82 staff screens remains `Unverified (workforce SSO not configured)` until the staging workforce OIDC IdP is provisioned per `docs/qa/completeness/workforce-oidc-setup.md`. |
| `docs/agentic-tutor-stub-audit.md` & `docs/adaptive-tutor-lesson-shell-gap-audit.md` | Confirmed no stubbed lesson content in production paths. **Still open in `services/learning-svc`:** 7 `TODO(contract-import)` markers in `grounding-gates.ts`, `grounding-receipt.ts`, and `language-context.ts`; `packages/content-variants/src/server/policy.ts` still ships only English literacy option A (`targetLanguage: "en"`). |
| `apps/web/src/app/api/brain/[learnerId]/changes/[changeId]/ack/route.ts` | Confirmed live **HTTP 501 `NOT_IMPLEMENTED`** ("Structural change records are not served yet") waiting on `brain-svc` BC-04 durable structural change records. |
| `services/assessment-svc/src/services/prelearner-authority.ts` | Confirmed **3 typed stubs** (`SchoolTeamPort`, `DistrictCoordinatorPort`, `ExternalAssessmentDeliveryPort` out-of-app email/SMS delivery) and `services/assessment-svc/src/routes/prelearner.ts:81` `501` mapping. |
| `docs/qa/completeness/PROGRESS.md` (sponsor facilitator) | Confirmed **no `community-facilitator` entitlement exists** anywhere in `@aivo/security`, `identity-svc`, or `family-svc`. Logged as triage item `CMP10` (`Design needed`) rather than inventing an entitlement. |
| `docs/auth/mobile-launch/preview-verification.json` & `apps/mobile/App.tsx` | Verified `apps/mobile/App.tsx` loads extra Google fonts inside `onOpened` (after splash release), `app.json` configures `expo-splash-screen` `#FBFAFE` with 5 static editorial fonts, and `SLOW_LAUNCH_MS = 1500` (no 1.9s artificial hold). Still requires real iOS + Android device/simulator verification. |

---

## 5. Stage 1i — Feature Flag Matrix & Client/Service Version Compatibility

### 5a. Launch Feature Flag Matrix (ON vs. OFF)

| Flag | Launch Value | Behavior / Screens Active when **ON (`true`)** | Behavior / Screens Active when **OFF (`false`)** |
| --- | --- | --- | --- |
| `AIVO_AUTH_ENTRY_V2` (`accessEntryEnabled()`, web + `identity-svc` + `platform-admin`) | `true` | - `/signin` renders V2 `AccessEntry` (email-first discovery)<br>- `/signin/email`, `/signin/password`, `/signin/phone`, `/signin/phone/verify`, `/signin/sso` redirect to `/signin?adult=1`<br>- `/forgot-password` redirects to `/signin?adult=1&recovery=1`<br>- `/signin/learner` requires adult device sign-out handoff + signed `aivo_paired_profiles` cookie<br>- `/signin/verify` & `/signin/recovery` run `emailOnly=true` (SMS disabled)<br>- `/invite/[token]` renders `AccessInvitation`<br>- `apps/platform-admin` `/api/auth/login` rejects password login (`HTTP 403`) and enforces workforce OIDC SSO<br>- `/api/account/recovery-contact/*` & `/api/auth/invitations/context` active | - `/signin` renders legacy `UnifiedStart` / `ClerkAuth` multi-channel entry (including phone/SMS)<br>- `/signin/email`, `/signin/password`, `/signin/phone`, `/signin/phone/verify`, `/signin/sso`, `/forgot-password` render legacy standalone forms<br>- `/signin/learner` uses unsigned `aivo_learner_profiles` cookie without handoff gate<br>- `/invite/[token]` renders legacy invite acceptance<br>- `apps/platform-admin` `/api/auth/login` accepts password login (non-V2 posture)<br>- `/api/account/recovery-contact/*` and `/api/auth/invitations/context` return `404` |
| `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` (`accountEntryEnabled()`, mobile) | `true` | - `Login.tsx` renders V2 `AccountEntry` & `AccountInvitation` with `pairedDeviceFamily()`<br>- `Settings.tsx` hides legacy `change-password` row for adults and mounts `AccountSecurity`<br>- `PinGate.tsx` enables variable-length PIN, speech prompt, and adult help<br>- `AppContext.tsx` routes parent onboarding to `activation` (implicitly enables Activation V2) and non-consumer roles to `WorkspaceHandoff`<br>- `nativePasskeys.ts` enabled when `EXPO_PUBLIC_CLERK_PASSKEY_DOMAIN` is set | - `Login.tsx` renders legacy `ClerkAuth` / `AuthScreens` (`Signup`, `ForgotPassword`, `ResetPassword`) and `loadDeviceFamily()`<br>- `Settings.tsx` shows legacy `ChangePassword` screen<br>- `PinGate.tsx` uses fixed-length PIN without V2 adult-help CTA<br>- `AppContext.tsx` routes parent onboarding to legacy `Onboarding` unless `EXPO_PUBLIC_ACTIVATION_V2=true` |
| `EXPO_PUBLIC_ACTIVATION_V2` (`activationV2Enabled()`, mobile) | `true` | - `App.tsx` launches `ActivationWelcome` when signed out and routes new parents to `activation` flow<br>- `ParentHome.tsx:561` shows V2 activation prompts<br>- `Privacy.tsx:242` exposes per-learner `third_party_ai` consent toggle (`setAiProcessingConsent`) | - `App.tsx` launches `Login` directly when signed out and routes new parents to legacy `Onboarding` (unless `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true`)<br>- `ParentHome.tsx` shows legacy onboarding strip<br>- `Privacy.tsx` hides per-learner third-party AI consent toggle |

### 5b. Client / Service Version Compatibility Matrix (`fix/lesson-prepare-compatibility`)

| Client Version | Backend `learning-svc` Version | Verified Behavior | Test Evidence |
| --- | --- | --- | --- |
| **New client (`release/completeness` incl. `855bd12ce`)** | **New `learning-svc`** | Sends modern `prepareLesson` payload with typed `evidenceForm` negotiation; full structured lesson shell. | `apps/web/src/lib/api/__tests__/lesson-shell-legacy-prepare.test.ts` & `profile-visibility.test.ts` (40/40 PASS) |
| **New client (`release/completeness` incl. `855bd12ce`)** | **Older `learning-svc`** (rejecting new evidence-form fields) | Automatically negotiates / downgrades `evidenceForm` on prepare without failing the lesson launch; profile visibility stays backward-compatible. | `lesson-shell-legacy-prepare.test.ts` (PASS), `apps/mobile/src/__tests__/e2e-plan.test.ts` (59/59 PASS, iOS lesson journey triggered on shared lesson-client edits) |
| **Older mobile client** | **New `learning-svc`** | Legacy beat runner (`services/learning-svc/src/services/stageplan-builder.ts`) remains supported against existing endpoints. | Verified in `docs/agentic-tutor-stub-audit.md` |

---

## 6. Stage 1j — Build-or-Remove Triage (Awaiting Owner Approval)

| ID | Severity | Decision | Area / Screens / Files | Defect Summary & Evidence | Target Phase |
| --- | --- | --- | --- | --- | --- |
| **CMP1** | **Blocker** | **Fix** | `services/identity-svc/src/routes/clerk-exchange.ts:245-248`, `apps/web /welcome` | Co-parents (`secondParent`) are linked via `learner_parents`, not `learners.parent_id`. `buildContexts()` queries only `learners.parent_id`, returning `learners: []` and `onboarding.state: "parent_onboarding"`, misrouting every co-parent to `/welcome` on sign-in. Fix: union `learners.parent_id` with active `learner_parents` rows (and add regression test). | Phase 1 |
| **CMP2** | **Blocker** | **Fix** | `apps/web/src/app/admin/district/scim/page.tsx` | Live production crawl caught uncaught **`Minified React error #418`** (hydration mismatch) on `/admin/district/scim`. Diagnose and fix SSR/CSR mismatch and verify 0 pageerrors live. | Phase 1 |
| **CMP3** | **Blocker** | **Fix** | `apps/mobile/store/appstore/LISTING.md:54,133`, `apps/mobile/store/playstore/LISTING.md:73` | Store listings advertise phone/SMS sign-in while launch flag `AIVO_AUTH_ENTRY_V2=true` disables phone sign-in/signup/reset. Align store listings with V2 email + OAuth + learner PIN reality and truthful data-rights wording. | Phase 1 |
| **CMP4** | **Major** | **Fix** | `apps/web/src/app/assessment/[learnerId]/page.tsx:31` | Adult invited-assessor route falls back non-assessor roles (including `learner`) to `role="caregiver"` instead of redirecting to `roleHome(session.role)`, causing a child learner to hit `"Something went wrong"`. Enforce adult assessor role guard server-side. | Phase 2 |
| **CMP5** | **Major** | **Fix** | `apps/mobile/src/screens/Privacy.tsx:69` | `onExport` calls `api.exportLearnerData(id)` and discards the returned JSON record without writing a file or opening `expo-sharing` / native share sheet. Implement file export + share sheet matching web `downloadJson`. | Phase 2 |
| **CMP6** | **Major** | **Build / Fix** | `apps/web/src/app/api/brain/[learnerId]/changes/[changeId]/ack/route.ts:51` | Returns HTTP `501 NOT_IMPLEMENTED` for structural brain-profile change acknowledgements. Either implement durable ack persistence (`brain_profile_change_acks`) or remove `requiresAck` dead UI affordances cleanly. | Phase 2 |
| **CMP7** | **Major** | **Build / Verify** | `scripts/qa/completeness/local-stack.mjs`, `apps/web` (`/learner/classwork/[itemId]`, `/learner/homework/[assignmentId]`, `/learner/setup`, `/learner/work`, `/parent/learners/[learnerId]/memories`) | 5 web screens returned HTTP `503` locally because `assessment-svc`, `integration-svc`, and `tutor-svc` were not started in the 11-service runner. Boot those 3 services locally and re-verify all 5 screens end to end (and verify `services/assessment-svc/src/services/prelearner-authority.ts` typed stubs). | Phase 2 |
| **CMP8** | **Major** | **Build** | `packages/db/src/learner-lifecycle-inventory.ts` (276 `"review_required"` tables, incl. `adult_journey_*`) | Complete DSAR export/erasure classification and implementation for learner-scoped tables (starting with `adult_journey_audit`, `adult_journey_invitations`, `adult_journey_memberships`) so privacy/data-rights commitments match reality. | Phase 2 |
| **CMP9** | **Major** | **Fix** | `services/assessment-svc/src/services/prelearner-authority.ts:51,69,73` | Wire out-of-app email/SMS `ExternalAssessmentDeliveryPort` through `comms-svc` outbox (or explicitly scope in-app-only with truthful UI copy) and resolve school-team / coordinator stubs. | Phase 2 |
| **CMP10** | **Major** | **Design needed** | Sponsor organization `community_facilitator` role (`packages/security`, `identity-svc`, `family-svc`, `apps/web`, `apps/mobile`) | No `community-facilitator` entitlement or screen exists anywhere in the platform yet. Needs Stage 2 UX/RBAC design decision (build entitlement + minimal facilitator workspace vs. explicitly descope from v1 launch). | Stage 2 Design |
| **CMP11** | **Minor** | **Fix** | `apps/web/src/app/{parent/home,caregiver,therapist,teacher,teacher/students}/page.tsx` | Replace hardcoded English `<AdultWorkspaceEntry>` strings (`"Choose a ... workspace"`, `"My school support assignments"`) with `next-intl` translations across all 10 locales. | Phase 3 |
| **CMP12** | **Minor** | **Fix** | `apps/web/src/app/(auth)/signin/page.tsx` / V2 `AccessEntry` | Wrap V2 sign-in screen in a semantic `<main>` landmark (`hasMainLandmark: false` in Stage 1e mobile viewport check). | Phase 3 |
| **CMP13** | **Minor** | **Fix** | `apps/shop/src/app/help/page.tsx`, `apps/shop/src/app/policies/[slug]/page.tsx`, `apps/shop/src/lib/shop-policies.ts` | Replace prelaunch `<DraftPolicyNotice />` ("Draft updated 27 October 2026" / "Proposed launch policy highlights") with finalized launch policy copy or gate draft banner out of production. | Phase 3 |
| **CMP14** | **Minor** | **Remove** | `apps/help-center/src/app/e2e-render-error/page.tsx`, `apps/web/messages/*.json` (`auth.password.noPassword`) | Remove dead/unused `auth.password.noPassword` key across all 10 locales; confirm whether `apps/help-center /e2e-render-error` (and prod-404 `/design-system*`, `/learner/studio-preview`, `/admin/district/whole-learner-content`) should remain prod-gated or be removed. | Phase 3 |
| **CMP15** | **Minor** | **Fix** | `services/learning-svc/src/services/{grounding-gates,grounding-receipt,language-context}.ts` | Resolve the 7 `TODO(contract-import)` markers by importing canonical types from `@aivo/aivo-intelligence-contracts` / `@aivo/i18n-contract`. | Phase 3 |
| **CMP16** | **Minor** | **Decision (Defer or Build)** | `packages/content-variants/src/server/policy.ts` | Currently ships English-only literacy option A (`targetLanguage: "en"`). Confirm whether non-English literacy content variants are post-launch or in scope for Stage 3. | Phase 3 |
| **CMP17** | **External Gate** | **Verify once IdP ready** | `apps/platform-admin` (82 authenticated staff screens, 8 workforce roles) | All 82 authenticated staff screens remain `Unverified (workforce SSO not configured)`. Follow `docs/qa/completeness/workforce-oidc-setup.md` to provision a staging workforce OIDC IdP, then verify real SSO callback + role-appropriate data for all 8 staff roles. | Phase 4 |
| **CMP18** | **External Gate** | **Verify on hosted CI / device** | `apps/mobile` (117 runtime-unverified screens, incl. `AccountEntry`, `AccountInvitation`, native splash/fonts) | Local Linux VM cannot run iOS Simulator or Android Emulator, and EAS Workflows is unconfigured. Once PR #504 run `45857872219` clears shared staging, dispatch `.github/workflows/mobile-e2e.yml` on the exact `release/completeness` SHA for both iOS and Android with `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true` and `EXPO_PUBLIC_ACTIVATION_V2=true`. | Phase 4 |

---

## 7. Approval Requested Before Stage 2 / Stage 3

Reply **`approved`** (with any adjustments to Decisions on `CMP1`–`CMP18`, especially **`CMP10`** `community_facilitator`, **`CMP14`** prod-gated dev/test routes, and **`CMP16`** non-English literacy variants) to proceed to Stage 2 (clickable HTML design preview for `Design needed` items) and Stage 3 (phased remediation on `release/completeness`, Blockers first).
