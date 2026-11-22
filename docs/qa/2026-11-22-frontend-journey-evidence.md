# Frontend Implementation & Regression Evidence — Parent, School & Learner Journeys

**Disposition:** `passed (fixture)` for automated web, mobile, token, typecheck, and static safety/parity gates in this environment. Live staging multi-role walkthrough screenshots and physical iOS/Android device builds are `device-proof-pending` (no staging credentials, running backend stack, or physical iOS/Android devices are attached to this VM).

**Merge note:** This records the incoming branch's original fixture results, not verification of the merged commit. The merge retains main's approved shared palette and shapes, full learner prompt, and phase track instead of the branch's palette and compact stage header described below.

## Provenance

- **Branch:** `claude/festive-sagan-acjzfh`
- **Audit base:** `1915c731c11388bd4f6ccb2b15505769e3090196`
- **Backend integration parent:** `1b43085a296f68befe03716eca8cfe4dec7ced0b` (see `docs/iep-platform/runbooks/2026-11-21-effective-version-and-family-release.md`)
- **Runtime toolchain:** Node `v22.23.5`, pnpm `10.26.1`, Vitest `2.1.9` (`apps/web`) / `4.1.9` (`packages/design-tokens`), Jest `~29.7.0` + `jest-expo` (`apps/mobile`).
- **Fixtures only:** All verified journeys use nonidentifying synthetic fixtures (`l1`, `l2`, `v1`, `v2`, synthetic redacted receipt IDs such as `rcpt-…999`). No production data, PII, or credentials appear in tests or artifacts.

---

## Executed Verification Commands & Results

| Check / Suite | Exact Command | Result |
|---|---|---|
| Design tokens build & tests | `pnpm --filter @aivo/design-tokens build && pnpm --filter @aivo/design-tokens test` | **Passed** — 8 files, 66/66 tests (WCAG AA/AAA contrast, warm/native parity, learner-stage tokens) |
| Brand tokens build & tests | `pnpm --filter @aivo/brand build && pnpm --filter @aivo/brand test` | **Passed** — `inclusive-warm`, `steady-signal`, `tier-themes` parity & contrast |
| Design-system CI gate | `pnpm ci:design-system` | **Passed** — exit 0 (single-sourced tokens, type/radius scales, no raw hex/palette on learner surfaces) |
| i18n call-site audit | `pnpm i18n:call-sites` | **Passed** — 1249 files scanned, 0 defects |
| Learner safety guard | `pnpm learner:safety` | **Passed** — 0 findings (`P0=0 P1=0 P2=0 P3=0`) |
| No fabricated read fallbacks | `pnpm no-fabricated-read-fallbacks` | **Passed** — 102 API files scanned, 0 findings |
| Mobile identity fail-closed | `pnpm mobile:identity-fail-closed` | **Passed** — 464 mobile files scanned, 0 findings |
| Mobile store identity contract | `pnpm mobile:store-identity` | **Passed** — 0 findings |
| Mobile/web parity | `pnpm check:mobile-web-parity` | **Passed** — 5 role groups verified |
| Route destination audit | `pnpm route:audit` | **Passed** — 381 web pages, 295 APIs, 346 mobile screens, 0 findings |
| Full `@aivo/web` TypeScript typecheck | `NODE_OPTIONS="--max-old-space-size=4096" pnpm --filter @aivo/web typecheck` | **Passed** — 0 errors |
| Full `apps/mobile` TypeScript typecheck & design audit | `(cd apps/mobile && NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck && npm run audit:design)` | **Passed** — 0 errors (`every adult surface uses the adult typeface`, `no raw colour literals`) |
| Combined Web Vitest regression suite | `pnpm --filter @aivo/web exec vitest run --maxWorkers=2 src/server/__tests__/iep-canonical-proxy-route.test.ts src/lib/api/iepCanonical.test.ts src/components/family-iep/ src/components/iep-canonical/__tests__/ src/components/iep-canonical/ProviderWorkspace.test.tsx src/components/iep-canonical/DistrictSpedCommandCenter.test.tsx src/components/iep-canonical/SchoolSpedWorkspaceCanonical.test.tsx src/components/iep-canonical/CaseManagerCenter.test.tsx src/components/iep-canonical/RecommendationReview.test.tsx src/components/iep-canonical/VersionBanner.test.tsx src/components/iep-canonical/EvidenceMap.test.tsx src/components/iep-canonical/LearnerOverviewCanonical.test.tsx src/components/staff-iep/ src/components/parent/views/ReportsView.entitlement.test.tsx src/components/assessment/__tests__/RoleAssessmentRunner.test.tsx src/components/parent/learning-profile/FamilyLearningProfileView.test.tsx src/app/profile-review/ src/components/team/ContributionMeta.test.tsx src/app/onboarding/baseline-adaptive/__tests__/ src/lib/onboarding/baseline-routing.test.ts src/lib/lesson-shell/__tests__/useStageSound.test.tsx src/lib/lesson-shell/__tests__/agentRefusals.test.tsx src/components/learner/lesson-shell/LessonStateScreen.test.tsx src/components/learner/lesson-shell/ChatDrawer.test.tsx src/components/learner/lesson-shell/LessonShellStageGaps.test.tsx src/components/learner/stage/LearnerStageFrame.test.tsx src/components/learner/stage/SpatialWorkspace.test.tsx src/components/learner/stage/InkPanel.test.tsx` | **Passed** — **69/69 files, 535/535 tests passed** |
| Mobile Jest RNTL regression suite | `(cd apps/mobile && npx jest --config jest.config.cjs src/__tests__/components/iep-canonical.test.tsx src/__tests__/components/parent-iep-family-actions.test.tsx src/__tests__/components/teacher-implementation.test.tsx src/__tests__/components/workspace-theme.test.tsx src/__tests__/components/LearnerStageFrame.test.tsx src/__tests__/components/lesson-shell-w2.test.tsx src/__tests__/screens/mobile-learner-auth-a/Baseline.test.tsx src/__tests__/components/learning-profile.test.tsx src/__tests__/components/d01-iep-exact-change.test.tsx)` | **Passed** — **9/9 suites, 133/133 tests passed** |
| Mobile targeted pure-Node contract suite | `(cd apps/mobile && node --experimental-strip-types --test src/__tests__/consent-binding-view.test.ts src/__tests__/iep-canonical-cache.test.ts src/__tests__/learning-profile-cache.test.ts src/__tests__/teacher-implementation.test.ts)` | **Passed** — **36/36 tests passed** |

---

## Affected Acceptance Matrix Rows & Scenario Coverage

| Matrix Row / Area | Status | API Operations & Readbacks Verified (Fixture) | Key Code & Regression Tests |
|---|---|---|---|
| **Design tokens, fonts & headers** | `passed (fixture)` | Paper `#FFFAF1`, white `#FFFFFF`, evergreen `#143F35`, muted `#425C52`, violet `#6836AA`, lavender `#E9DCFA`, sage `#D9E9D5`; Manrope headings + DM Sans body/controls (web vendored + native full weight map); desktop independent centered headings; phone own-row centered stage headings; `--learner-font-scale`, high contrast & reduced motion preserved. | `packages/design-tokens/tokens.json`, `packages/brand/`, `LearnerStageFrame.tsx`/`.native.tsx`, `LessonHeader.tsx`, `Topbar.tsx`, `lessonShellW2.tsx`, `App.tsx` |
| **IEP-01** (Effective version in force behind newer draft / scheduled replacement, parent package hash & receipt) | `passed (fixture)` | `GET /api/iep-canonical/family/:learnerId/overview`, `GET /api/iep-canonical/learners/:learnerId/export/parent-package` (forwards `x-iep-content-hash`, `x-export-receipt-id`, enforces `Cache-Control: no-store`). Displays `planStatus` (`in_force`, `lapsed`, `scheduled_only`, `none_in_force`, `no_plan`) and `scheduledVersion` separately; never labels `lapsed` as active; displays downloaded `contentHash` & redacted receipt ID (`…<tail>`). | `iep-canonical/[...path]/route.ts`, `iepCanonical.ts`, `parentPackageDownload.ts`, `FamilyHome.tsx`, `FamilyDocumentsHistory.tsx`, `FamilyIepCanonical.tsx`, `ParentIepReviewCanonical.tsx`, `parentPackageDownload.test.ts`, `family-gaps.test.tsx` |
| **IEP-02** (Released notices allowlist, unpublished drafts hidden, `delivery_failed` honest state) | `passed (fixture)` | Positive allowlist `isReleasedFamilyNotice` (`issued \| delivered \| viewed \| acknowledged \| delivery_failed` with `issuedAt != null`); unpublished drafts filtered out defensively on web & mobile; `delivery_failed` explains official notice remains available. | `iepCanonical.ts`, `familyHomeState.ts`, `FamilyDocumentsHistory.tsx`, `FamilyIepCanonical.tsx`, `ParentIepReviewCanonical.tsx`, `iepCanonical.test.ts` |
| **IEP-03** (Goal progress watermark, stale status, separate view-receipt vs acknowledgement/signature/consent, own-line signature readback) | `passed (fixture)` | `GET /api/iep-canonical/family/progress-reports/:id` (records `viewed` receipt), `POST /api/iep-canonical/progress-reports/:id/acknowledge` (content-hash bound), `GET /api/iep-canonical/versions/:id/family-signature-status`, `POST /api/iep-canonical/versions/:id/signatures` (post-submission readback verified in both `FamilySignature.tsx` and `FamilySignatureDone.tsx`). Renders `snapshotAsOf`, `latestObservationAt`, `snapshotStale`, and "No released progress yet". | `FamilyReleasedReports.tsx`, `FamilySignature.tsx`, `FamilySignatureDone.tsx`, `ParentIepFamilyActions.tsx`, `FamilyProgressExplanation.tsx`, `FamilyGoalExplanation.tsx` |
| **IEP-07** (District cohort suppression, purpose-audited drill-down, governance boundaries) | `passed (fixture)` | `GET /api/iep-canonical/district/:districtId/summary` (`reviewsDueIn30Days` cohort-suppressed), `GET /api/iep-canonical/schools/:schoolId/sped/caseload` with `x-support-reason` header on `IEP_SUPPORT_REASON_REQUIRED`. Keeps Invitations, Professional Assignments, and IEP Decision Rights distinct. | `DistrictSpedCommandCenter.tsx`, `SchoolSpedWorkspaceCanonical.tsx` + tests |
| **IEP-09** (Amendment lifecycle across Teacher, Provider, Case Manager, Family, Discovery & Tutor) | `passed (fixture)` | `GET /api/iep-canonical/teachers/me/implementation[/:learnerId]` (`scheduledVersion`, `scheduledAccommodations`, "What changed" diff, `appliesFromScheduledVersion` early acknowledgment, 409 refresh), `GET /api/iep-canonical/providers/me/services` (in-force vs scheduled prescriptions, `goalIds`, `makeupOfDeliveryId`, receipt ID), `GET /api/iep-canonical/learners/:learnerId/implementation` (Case Manager active + scheduled + draft versions together, missing acks, blockers, `set_effective_start` validation), tutor `409 iep_goal_removed_by_amendment` / `no_iep_version_in_force`. | `TeacherImplementationInbox.tsx`, `TeacherLearnerImplementation.tsx`, `ProviderWorkspace.tsx`, `IepCaseWorkspace.tsx`, `OverviewTab.tsx`, `PlanTab.tsx`, `VersionBanner.tsx`, `patch-editors.ts`, `TeacherImplementation.tsx` (mobile), `useLessonSession.ts`, `TutorStage.tsx` |
| **DISC-02 / DISC-03** (Parent setup & Discovery access merge, `503 access_context_unavailable`, snapshot fallback, themes, breaks, equivalent inputs, model outage) | `passed (fixture)` | `POST /api/baseline/:id/start` (`503 access_context_unavailable` retryable state, `accessContext.availability === "last_authorized_snapshot"` + `expiresAt`, independent `reducedMotion` & `reducedAudio`), `POST /api/baseline/:id/pause` (`finish_later` / `break`). Parent review/edit/resubmit of own observations; reported interests, communication preferences, access needs, `"unsure"` vs incomplete, conflicts with source & date; child theme + plain choice, on-demand break breather, AAC/switch/voice fallback, neutral skip (never wrong). | `RoleAssessmentRunner.tsx`, `FamilyLearningProfileView.tsx`, `ProfileReviewClient.tsx`, `ContributionMeta.tsx`, `AdaptiveBaselineRunner.tsx`, `baseline-new.ts`, `baseline-routing.ts`, `Baseline.tsx` (mobile) |
| **Learner Stage** (Studios, equal fractions, accessible equivalents, quiet-by-default, change-interest, model outage & generation-off contract) | `passed (fixture)` | Equal-fractions interactive "Align two equal wholes", place/revise pieces, live SR summary, and "Explain or show why they are equal"; `InkPanel` keyboard/switch builder equivalent; `useStageSound` quiet-by-default under `reducedAudio \|\| lowStimulation`; stage-level "Change interest / Plain view" control; typed `agentRefusal` & `ChatDrawer` outage/curated-mode handling; zero diagnosis, IEP excerpt, or presumed ability level on stage. | `SpatialWorkspace.tsx`, `InkPanel.tsx`, `useStageSound.ts`, `useLessonSession.ts`, `LessonShellClient.tsx`, `LessonStateScreen.tsx`, `ChatDrawer.tsx`, `TutorStage.tsx` |
| **Error states, Entitlement downgrade & Cache/Authority hygiene** | `passed (fixture)` | Separate states for no IEP, pending sharing, plan in force, replacement scheduled/under review, lapsed, no released progress, stale evidence, service unavailable (503), expired session (401 -> `/signin`), access revoked (403), retired (410), failed delivery. Immediate cache/draft purge on 403 & learner/role switch (`onCanonicalAccessDenied`, `RequestChangeWizard`, `FamilyAskAgent`, `FamilyIepCanonical`, `CanonicalIepRoute`, `AppContext`); 24h max TTL + `expiresAt` on mobile caches; foreground `AppState` revalidation; `authorityUnverified` reconnection gate for sensitive actions; wrong-child deep link denial without retry; `ReportsView` entitlement degradation keeping `/family/:id` IEP access intact. | `FamilyChrome.tsx`, `RequestChangeWizard.tsx`, `FamilyAskAgent.tsx`, `ReportsView.tsx`, `CanonicalIepRoute.tsx`, `iepCanonicalCache.ts`, `learningProfileCache.ts`, `AppContext.tsx`, `LearningProfile.tsx` |

---

## Explicitly Recorded Unsupported Native Workflows

Documented in `docs/mobile-parity-design/02-capability-matrix.md` and `docs/mobile-parity-design/03-exception-matrix.md` (`PE-01`):
- District SPED Command Center & cohort-suppressed district compliance summaries (`/admin/district/sped`)
- Compliance-pack legal review & approval (`/admin/district/sped/compliance-packs`)
- Canonical IEP migration dry-run, conflict resolution, apply & rollback (`/admin/district/sped/migrations`)
- School SPED case-manager assignment / bootstrap (`/admin/school/[schoolId]/sped`)
- Canonical IEP version activation, legal transition & PWN authoring/countersignature (`/staff/iep/[learnerId]/activate`, `/learners/[learnerId]/iep/pwn`)
- Canonical recommendation decision & apply saga (`/staff/iep/[learnerId]/recommendations`)
- Provider canonical service ledger & administrative reporting (`/providers/me/services`)

All remain web-only surfaces; mobile deep links to admin routes fail closed to `LinkRecovery` ("Open on web").

---

## Remaining Staging / Physical Device Proof (`device-proof-pending`)

The following items require provisioned staging credentials, live backend services, and physical iOS/Android test devices not present in this VM:
- Live signed-in browser & mobile screenshots for the same fixture child across two roles (Parent + Teacher/Case Manager) at desktop, small-width phone, and 200% text scale / Dynamic Type.
- Physical VoiceOver (iOS), TalkBack (Android), and external switch-control walkthrough recordings.
- Live end-to-end staging upgrade/downgrade billing webhook & live model-outage chaos exercise against deployed `assessment-svc` / `tutor-svc` / `iep-svc`.
