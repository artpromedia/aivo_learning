# Devin Report: One Product (D15) — Phase 0 & Phase A

**Lane:** `devin`
**Branch:** `integration/platform-redteam-2026-12-13`
**Date:** 2026-12-14

---

## 1. Phase 0: Stop the harm (shipped & pushed)

Every Phase 0 item has a hermetic Vitest test that failed on the base commit and passes with the committed fix. No schema migrations or new runtime dependencies were added.

### S1 — RoleDenied loop & provisionable support roles (`ED-1`, `ED-2`) — commit `c943c117a`
- **Root cause:** `roleHome` sent `paraprofessional → /teacher` and `counselor`, `case_manager → /therapist`, while those layouts admit only `teacher` / `therapist` and `RoleDenied` linked straight back to `roleHome(user.role)` (infinite loop). `INTERVENER` and `SCHOOL_NURSE` are provisionable in `identity-svc` (`district.ts`) but missing from `ROLE_MAP`, throwing a hard-coded English error.
- **Changes:**
  - Extracted single source of truth `DISTRICT_PROVISIONABLE_ROLES` in `services/identity-svc/src/lib/provisionable-roles.ts` (imported by `services/identity-svc/src/routes/district.ts`).
  - Added `roleHomeAdmitsRole` and `roleDeniedAreaKey` in `apps/web/src/lib/auth/roles.ts` (without changing who is admitted anywhere — waits for BRIEF §8 item 7).
  - Updated `apps/web/src/components/shell/RoleDenied.tsx` so refused support roles never get a link back into the refusing area; renders translated area-named "not set up" copy, Sign out (or Back to sign in), and `mailto:support@aivolearning.com`.
  - Updated `apps/web/src/lib/auth/identity.ts`, `apps/web/src/lib/auth/actions.ts`, `apps/web/src/lib/auth/role-not-setup-notice.ts`, `apps/web/src/app/api/auth/clerk/session/route.ts`, and `apps/web/src/app/(auth)/signin/workspace-not-set-up/page.tsx` so `INTERVENER` and `SCHOOL_NURSE` return structured `role_not_enabled` (403) with no customer session and render the same translated not-set-up page.
  - Added 5 keys under `auth.denied` in all 10 locale files (`apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`).
  - Updated `docs/journey-inventory.json` (`pnpm journeys:inventory:write` → `PASS: 0 finding(s)`).
- **Hermetic test:** `apps/web/src/lib/auth/__tests__/s1-provisionable-roles.test.ts` (imports `DISTRICT_PROVISIONABLE_ROLES` directly; 5 failed on base → 12/12 passed after fix). Existing auth tests: 76/76 passed.

### S3 — Separate failed reads from empty on family & educator screens (`FA-5`, `ED-19`) — commit `85560ef3f`
- **Root cause:** `SETUP_DEGRADE_CODES` in `apps/web/src/lib/api/index.ts` included `"SERVICE_UNREACHABLE"`, and `getIEPForLearner` turned `502`/`503`/`SERVICE_UNREACHABLE` into `{ status: "success", data: empty }`.
- **Reads that now report `status: "error"` separately from empty on `502 SERVICE_UNREACHABLE` (and `502`/`503` IEP outages) — list for Codex:**
  1. `getLearnerEngagement` (`lib/api/index.ts`)
  2. `getLearnerRewards` (`lib/api/index.ts`)
  3. `getMasteryMap` (`lib/api/index.ts`)
  4. `getBrainProfile` (`lib/api/index.ts`)
  5. `listLessonRuns` (`lib/api/index.ts`)
  6. `getLearnerDashboard` (`lib/api/index.ts`)
  7. `getIEPForLearner` (`lib/api/index.ts` — `502`, `503`, `SERVICE_UNREACHABLE`)
  8. `listReports` (`lib/api/index.ts`)
  9. `listRecommendations` (`lib/api/index.ts`)
  10. `listTeamMembers` (`lib/api/index.ts`)
  11. `listContributions` (`lib/api/index.ts`)
  12. `listSessions` (`lib/api/index.ts`)
  13. `listCalendarEvents` (`lib/api/index.ts`)
  14. `getActivityFeed` (`lib/api/index.ts`)
  - Verified educator reads (`getTeacherKpis`, `listStudentsForTeacher`, `getTeacherReportKpis`, `listTeacherReports`, `listTeacherRoster`, `getTherapistKpis`, `listCaseload`, `listTherapyGoals`, `listTherapySessions`, `listTherapistReports`) also report `status: "error"` on `502 SERVICE_UNREACHABLE` and `status: "success"` on `200 []`.
- **Hermetic test:** `apps/web/src/lib/api/__tests__/s3-read-failure-vs-empty.test.ts` (14 failed on base → 50/50 passed after fix). Combined with `parent-home-degrade.test.ts`, `c01-probe-iep-denial.test.ts`, `c01-list-surfaces-web.test.ts`: 81/81 passed.

### S7 — District sign-in error preservation & parent Clerk security panel (`AU-2`, `AU-9`) — commit `5f7aa1cf5`
- **Changes:**
  - `apps/web/src/lib/auth/actions.ts`: `door === "district"` redirects failures to `/signin/district?error=...&role=district_admin`.
  - `apps/web/src/components/auth/DistrictSigninForm.tsx` & `apps/web/src/app/(auth)/signin/district/page.tsx`: added hidden `door="district"`, read `error` from `searchParams`, and render translated `role="alert"` error banner.
  - `apps/web/src/app/(auth)/signin/page.tsx`: treated `error` or `role` query params as adult intent so `/signin` never redirects a failed adult sign-in to `/signin/learner`.
  - `apps/web/src/app/parent/settings/page.tsx` & `apps/web/src/components/parent/views/SettingsView.tsx`: when `clerkWebEnabled() && session?.provider === "clerk"`, the Security tab renders `<SecurityCenter accessV2={accessV2} guardian />` instead of the legacy identity-svc password/TOTP form.
- **Hermetic test:** `apps/web/src/lib/auth/__tests__/s7-district-signin-and-parent-security.test.ts` (5 failed on base → 5/5 passed after fix).

### S5 — Require reason & audit record on accommodation switch-off (`IA-2`) — commit `e16f92cc9`
- **Changes (zero migration):**
  - `apps/web/src/server/services/iep/service.ts`: `toggleAccommodation` rejects `enabled === false` without a non-empty `reason` (`accommodation_disable_reason_required`) and records `reason`, `actorId`/`changedBy`, `actorRole`, and `changedAt` in both `iep_revisions` and `audit_events`.
  - `apps/web/src/app/api/iep/[learnerId]/accommodation/[accommodationId]/route.ts`: returns HTTP 400 `REASON_REQUIRED` when `enabled === false` and `reason` is missing/blank.
  - `apps/web/src/lib/api/index.ts`: `toggleIepAccommodation` accepts optional `reason?: string`.
- **Hermetic test:** `apps/web/src/server/services/iep/__tests__/s5-accommodation-disable-reason.test.ts` (2 failed on base → 3/3 passed after fix). `authoring.test.ts`: 18/18 passed.

---

## 2. Phase A: Maps, specifications, and Gate B proposals (no product code)

All Phase A deliverables are written and pushed:
1. **Role and route map:** `one-product/role-map.md` (`4256055e6`) — all 25 `identity-svc` roles (including sponsor and platform roles), web/mobile destinations, IEP/assessment/learner-record powers, `permissions.csv` comparison, contradictions (`IA-14`, `IA-15`, `ED-1`, `ED-2`), orphan routes (`ED-3`, `AU-9`, `AU-3`), and per-support-role proposals for BRIEF §8 item 7.
2. **Data inventory:** `one-product/data-inventory.md` — every figure and list on family homes, educator homes, and learner record; verified FA-5 (`loadLessonRuns` in `services/family-svc/src/routes/engagement.ts:435-441` returns `LIMIT 20` with **no 30-day filter**); flagged unsupported 4-level / single-overall-level figures for Codex.
3. **IEP plane map:** `one-product/iep-planes.md` — legacy vs. canonical routes, cutover 410 behavior, mobile parity (`IA-10`), UI claims vs. DV2-1/DV2-2 (`IA-1`, `IA-3`), section version checks (`IA-13`), AI-origin retention (`IA-12`), consent/signature/PWN languages (`IA-4`, `IA-24`), and canonical production cutover checklist (BRIEF §8 item 27).
4. **Documents proposal:** `one-product/documents.md` — current email/PDF audit (`email-layout.ts`, `reports-svc/src/runners/pdf.ts`, `download.ts` WinAnsi bug), `@aivo/design-tokens/document` constants plan, server-side localized PDFs with embedded Unicode fonts (BRIEF §8 item 28), role-specific email copy (`AU-14`), and Clerk-owned email/SMS boundaries.
5. **Gate B proposals (not built; awaiting owner approval):**
   - `proposal-d15-iep-section-version.md` (`IA-13`)
   - `proposal-d15-iep-ai-origin.md` (`IA-12`, item 24)
   - `proposal-d15-support-level-vocabulary.md` (`IA-11`, item 25)
   - `proposal-d15-learner-picture.md` (`AU-10`)
   - `proposal-d15-therapy-session-record.md` (`ED-4`, item 12)
   - `proposal-d15-role-admission.md` (item 7)
6. **Fixture plan:** `one-product/fixture-plan.md` — deterministic, production-refused fixture controller covering populated, empty, partial, failed, not-measured, and not-enabled states.

---

## 3. Verification summary

| Check | Result |
|---|---|
| `pnpm turbo build --filter="./packages/*"` | **62/62 passed** |
| `pnpm journeys:inventory:write` | **PASS: 0 findings** (408 routes, 794 controls) |
| `pnpm --filter @aivo/identity-svc exec tsc --noEmit` | **0 errors** |
| `s1-provisionable-roles.test.ts` + `identity-login.test.ts` + `route-guard.test.ts` + `clerk-session-gate.test.ts` | **76/76 passed** |
| `s3-read-failure-vs-empty.test.ts` + `parent-home-degrade.test.ts` + `c01-probe-iep-denial.test.ts` + `c01-list-surfaces-web.test.ts` | **81/81 passed** |
| `s7-district-signin-and-parent-security.test.ts` | **5/5 passed** |
| `s5-accommodation-disable-reason.test.ts` + `authoring.test.ts` | **21/21 passed** |

**Status:** Phase 0 and Phase A complete.

---

## 4. Phase B — Area 2 (Access) landed for Codex (2026-12-16)

- **AU-21 (Session-ended returnTo & status notice):**
  - Exported `sanitizeReturnTo` and `buildExpiredSigninUrl` in `apps/web/src/lib/auth/session.ts` and updated `requireRole()` to read `x-aivo-pathname` (forwarded by `middleware.ts`) and redirect unauthenticated/expired requests to `/signin?reason=expired&returnTo=<safePath>` (open redirects and auth-loop paths `/signin*`, `/signout*`, `/api/*` are stripped while keeping `reason=expired`).
  - Updated `apps/web/src/app/(auth)/signin/page.tsx` so `?reason=expired` is treated as adult intent (never redirected to `/signin/learner`) and forwarded to `AccessEntry` as `sessionExpired={reason === "expired"}`; `AccessEntry` initializes its info `<Banner>` from `common.states.sessionTimeoutBody`.
- **AU-3 (One recovery path per credential):**
  - Updated `DistrictSigninForm.tsx` and `SigninForm.tsx` to link "Forgot password" to `/forgot-password?credential=identity`.
  - Updated `apps/web/src/app/(auth)/forgot-password/page.tsx` so bare `/forgot-password` continues redirecting to Clerk V2 recovery (`/signin?adult=1&recovery=1`), while `?credential=identity` serves `ForgotForm` (`/api/auth/forgot-password` → `identity-svc`).
  - Updated `apps/web/src/app/(auth)/reset-password/page.tsx` so `identity-svc` reset links with `?token=<non-empty>` render `ResetPasswordView` even in dual mode, while bare `/reset-password` redirects to Clerk V2 recovery.
- **Role homes & sign-in per provisionable role:** Already covered by `s1-provisionable-roles.test.ts` (20/20), `b3-d15-picture-and-roles.test.ts` (4/4), and `e7-paraprofessional-readonly-list.test.ts` (4/4).
- **Contract & tests for Codex:** `apps/web/src/lib/auth/__tests__/d15-area2-access-recovery-session.test.ts` (**7/7 PASS**); full `apps/web/src/lib/auth/__tests__/` (**346/346 PASS** across 31 files); `pnpm --filter ./apps/web run typecheck` **exit 0**. Codex's Area 2 access screens can now consume `?reason=expired&returnTo=...` and `/forgot-password?credential=identity`.

---

## 5. Phase B — Area 6 (Public site) landed for Codex (2026-12-16)

- **Governed public-site reads (`apps/web/src/lib/marketing/public-site-reads.ts`):**
  - `PUBLIC_BRAND_NAME = "Aivo Learning"` (B1.13).
  - `readGovernedPublicClaim(claimId, { now?, enforceReviewDate? })` reads `@aivo/public-claims-registry` verbatim through `mayRender()`, returning `{ status: "available", text, disclosure, figures, verifiedAt, nextReviewAt, pastReview }` or `{ status: "unavailable", reason: "missing" | "not_renderable" | "past_review" }` (never renders withdrawn `efficacy-metrics`/`testimonials`, and supports strict MT-5 `enforceReviewDate` exclusion).
  - `readPublicPilotSummary({ now?, enforceReviewDate? })` reads Choice 15 `pilot-summary` verbatim with its 4-week series and mandatory non-independent caveats.
  - `readPublicFamilyExperiences(channel = "marketing_web")` enforces Choice 16 via `projectFamilyExperiences` + `assertPublicationSafety` (keeps unverified composite quotes unpublished with `parentAccounts: []` and `parentAccountsStatus.state = "awaiting_verified_records"`).
- **Contract & tests for Codex:** `apps/web/src/lib/marketing/__tests__/d15-area6-public-site-reads.test.ts` (**5/5 PASS**); `pnpm --filter ./apps/web run typecheck` **exit 0**. Codex's Area 6 public-site screens can now import directly from `@/lib/marketing/public-site-reads`.

---

## 6. Phase B — Area 7 (Documents) landed for Codex (2026-12-16)

- **Email documents (`services/comms-svc/src/lib/document-layout.ts`, MT-13, B1.13, B1.28):**
  - Derived `DOCUMENT_TOKENS` from `packages/design-tokens/src/generated/tokens.css:5-24` (`#F9F8FE` page, `#FFFFFF` surface, `#F1F0F6` soft, `#E4E0EC` line, `#28233F` ink, `#5D5671` muted), brand name `"Aivo Learning"` (never `"AIVO"`), and all 10 locales in `DOCUMENT_LOCALE_SPECS` (Inter + Noto Sans SC/JP/KR/Arabic/Devanagari + `dir="rtl"` for `ar`).
  - `renderSignInCodeDocument`: rejects missing/invalid 6-digit codes with `mfa_code_missing_or_invalid` (no `000000` fallback), groups `3 + 3` LTR, keeps the code out of `subject` and `preheader`, and preserves plain-text parity.
  - `renderInvitationDocument`: keeps learner details out of subject/HTML/text, validates `https://` `acceptUrl`, explains opening grants no access, and uses ink CTA (`>= 44px`).
  - `renderReportReadyDocument`: keeps learner names and results inside the signed-in workspace, preserves incomplete-evidence and practice-vs-school notes, and validates `https://` `reportUrl`.
  - Existing `email-layout.ts` / `branded-templates.test.ts` left intact while the Area 7 switch is off.
- **Progress report HTML/PDF (`services/reports-svc/src/runners/pdf.ts`, MT-15, FA-6, IA-28):**
  - Updated `renderReportHtml` to default to `"Aivo Learning"` (never `"AIVO"`), D1 ink `#28233F`, Inter + Noto script font stacks, `lang`/`dir` (`rtl` for `ar`), and accessible logo `alt`.
  - Exported `buildProgressReportFilename()` producing learner-name-free `progress-YYYY-MM-DD.pdf`.
  - Kept HTML fallback explicitly typed as `text/html; charset=utf-8` (never labeled `application/pdf`).
- **Family IEP copy (Choice 20):** Untouched — no route added and no delivery changed.
- **Tests:** `services/comms-svc/tests/d15-area7-documents.test.ts` + `branded-templates.test.ts` (**10/10 PASS**, `tsc --noEmit` 0 errors); `services/reports-svc` (`d15-area7-documents.test.ts` + whole suite, `tsc --noEmit` 0 errors).
