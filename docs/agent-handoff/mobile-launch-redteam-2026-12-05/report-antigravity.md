# Lane B Implementation Report (Store Compliance, Kid-Safe Surfaces, Accessibility, Staff Surfaces)

## 1. Branch and Commits

- **Branch:** `antigravity/mobile-launch-rt-store-design`
- **Base commits merged:**
  - `origin/main` at `fbbe8401c4e34951fc89774167b51206725e58b2`
  - `origin/ccr-20a508a2-wsuxzw` at `70385d3562d34b10c7f81b14dc907525f54c25b0`
  - `origin/ccr-586d77dd-r9ib4p` at `ea67918b08511df1e258c0987131b80232935051`
- **Code Head SHA (prior to committing this report update):** `55cba927` (includes Lane B's A5/RT-02 family-memory refresh in `LearnerDeletion.tsx` and `Privacy.tsx`)

---

## 2. Per-Finding Summary

### Phase 1: Store Blockers & Launch Safety (P0)

#### B1 · RT-06 · P0 — Paywall subscription disclosures
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/billing/SubscriptionDisclosure.tsx`: new component displaying plan name, store-localized price + billing period, free-trial renewal terms (when applicable), platform-specific auto-renewal & cancellation terms (Apple vs Google), and interactive Terms of Use & Privacy Policy links.
  - `apps/mobile/src/screens/Billing.tsx`: wired `<SubscriptionDisclosure>` into paywall/confirmation flows and switched store-rail consent copy to use the store-localized price (`consentStoreWithPrice` / `consentStoreTrialWithPrice` / `consentStoreDefault`) rather than catalog `priceLabel`.
  - `apps/mobile/src/components/onboarding/PlanStep.tsx`: added `<SubscriptionDisclosure>` alongside paid-plan checkout.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.pages.billing.disclosure*` and `consentStore*` keys (non-English strings are unreviewed machine translations).
- **Proving tests:** `apps/mobile/src/__tests__/components/billing-paywall-disclosures.test.tsx`, `billing-storekit.test.tsx`, `billing-play.test.tsx`.
- **Not verified:** Live StoreKit / Google Play Billing sheet presentation on physical devices.

#### B2 · RT-07 · P0 — Privacy Policy and Terms of Use links
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/lib/openExternal.ts`: centralized external-browser helper with Android Custom Tabs `browserPackage` selection so App-Link-claimed URLs open in the browser rather than looping back into the app.
  - `apps/mobile/src/components/LegalLinks.tsx`: reusable Terms of Use and Privacy Policy links (`LEGAL_URLS` pointing to `https://app.aivolearning.com/terms` and `https://app.aivolearning.com/privacy`), opened via `openExternal`.
  - `apps/mobile/src/screens/ClerkAuth.tsx`: rendered `<LegalLinks>` on the sign-in / account screen.
  - `apps/mobile/src/screens/Settings.tsx`: rendered `<LegalLinks>` card in Settings (and fixed pre-existing array-lookup bug in `parent.settings.notifPrefs.rows` using `tn.raw`).
  - `apps/mobile/src/screens/Privacy.tsx`: rendered `<LegalLinks>` on the Privacy screen.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.legal.*` namespace.
- **Proving tests:** `apps/mobile/src/__tests__/components/legal-links.test.tsx`, `apps/mobile/src/__tests__/screens/mobile-parent/Privacy.test.tsx`, `Settings.test.tsx`.
- **Not verified:** Real-device Custom Tabs / SFSafariViewController behavior.

#### B3 · RT-08 · P0 — Launch render error recovery
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/ErrorBoundary.tsx`: invokes `onLaunchCrash` / `LaunchCoordinator` failure immediately on root catch, resets error state cleanly when the `attempt` prop increments, drops the unconditional "work is saved" claim, and adds a guarded `expo-updates` check (`checkForUpdateAsync` -> `fetchUpdateAsync` -> `reloadAsync` when `Updates.isEnabled`, with plain localized notices otherwise).
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.components.errorBoundary.{checkUpdate,checkingUpdate,updateUpToDate,updateUnavailable,updateError}` and updated `body`.
- **Proving tests:** `apps/mobile/src/__tests__/components/launch-error-recovery.test.tsx`, `apps/mobile/src/__tests__/launch-coordinator.test.ts`.
- **Not verified:** Live OTA reload against a real EAS update channel.

### Phase 2: Kid-Safe Surfaces & Store Compliance (P1)

#### B4 · RT-21 · P1 — Parental gate on learner external links
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/ParentalGate.tsx`: multiplication parental-gate modal wrapped in `ScanModalScope` with `ScanTarget` controls, wrong-answer feedback that regenerates the prompt, and cancel support.
  - `apps/mobile/src/components/learner-stage/TodayTasks.tsx`, `apps/mobile/src/components/today/TodayTasksEntry.tsx`, `apps/mobile/src/screens/LinkRecovery.tsx`, `apps/mobile/src/screens/LearnerMyWork.tsx`, `apps/mobile/src/screens/ClassworkItem.tsx`: routed learner-initiated external links through `<ParentalGate>` and `openExternal`.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.parentalGate.*` namespace.
- **Proving tests:** `apps/mobile/src/__tests__/components/learner-external-link-gate.test.tsx`, `apps/mobile/src/__tests__/components/TodayTasks.test.tsx`.
- **Not verified:** On-device browser launch after solving the gate.

#### B5 · RT-14 · P1 — Safe learner Settings screen
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/Settings.tsx`: gated adult account controls (email, password, marketing preferences, sessions/sign-out-other-devices, connected accounts, account deletion) off for `role === "learner"`, keeping sign-out-this-device and learner-safe preferences.
- **Proving tests:** `apps/mobile/src/__tests__/components/learner-settings-safe.test.tsx`.
- **Not verified:** None.

#### B6 · RT-15 · P1 — Play screen kid-safe cleanup and localized enums
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/Play.tsx`: removed shop, leaderboard, and streak tabs/sections for learners; mapped challenge types and statuses through `mobile.pages.play.challengeTypes.*` and `challengeStatuses.*`; wrapped tabs and quest rows in `ScanTarget`.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.pages.play.challengeTypes.*` and `challengeStatuses.*`.
- **Proving tests:** `apps/mobile/src/__tests__/components/play-shop.test.tsx`.
- **Not verified:** None.

#### B7 · RT-16 · P1 — Learner-safe homework errors and unmount draft flush
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/HomeworkSession.tsx`: routed error copy through `useErrorText`, gated `supportRef` behind an expandable `"Tell a grown-up"` control, and flushed pending draft writes on unmount.
  - `apps/mobile/src/components/homework/HomeworkSolutionRevealNative.tsx`: routed errors through `useErrorText` and gated `supportRef` behind `"Tell a grown-up"`.
  - `apps/mobile/src/__tests__/screens/mobile-learner-auth-a/testSupport.tsx`: exported `useSupportRefText` in the shared test mock.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.pages.homeworkSession.{tellGrownUp,hideGrownUpDetails}` and `homeworkSolutionReveal.tellGrownUp`.
- **Proving tests:** `apps/mobile/src/__tests__/screens/mobile-learner-auth-a/HomeworkSession.test.tsx`, `apps/mobile/src/__tests__/components/homework-solution-reveal.test.tsx`.
- **Not verified:** None.

#### B8 · RT-17, RT-18, RT-19 · P1 — Sanitized LearnerSurfaces, LearnerDownloads, and WebHandoff
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/LearnerSurfaces.tsx` & catalogs: replaced developer copy (`/api/learn/surfaces/{learnerId}`, technical subtitle/notes) with child-friendly copy.
  - `apps/mobile/src/screens/LearnerDownloads.tsx` & catalogs: formatted sizes via `formatBytes`, relabeled ready state to `"Saved for later"`, removed misleading `"Try again"` action on ready items, and localized offline clock/verify/storage notices.
  - `apps/mobile/src/screens/WebHandoff.tsx` & catalogs: rendered child-safe `"This one is on the computer. Ask a grown-up."` card with `"Back to Today"` when `role === "learner"` (no URLs or browser buttons).
- **Proving tests:** `apps/mobile/src/__tests__/components/learner-surfaces-downloads-handoff.test.tsx`, `learning-experience.test.tsx`, `WebHandoff.test.tsx`.
- **Not verified:** None.

#### B9 · RT-22, RT-23, RT-24 · P1 — Platform store compliance and App Link browser handoff
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/Billing.tsx` & `apps/mobile/src/components/onboarding/PlanStep.tsx`: hid `SponsorVoucher` and non-StoreKit `FamilyTrialButton` on iOS while keeping both on Android/web.
  - `apps/mobile/src/components/privacy/LearnerDeletion.tsx` & `apps/mobile/src/screens/Privacy.tsx`: rendered only the active platform's store subscription link (no Google Play link on iOS, no App Store link on Android), and wired `rememberDeviceFamily(parentUserId)` after successful deletion request or withdrawal (closing the Lane B half of A5 / RT-02 that Devin could not reach from Lane A).
  - `apps/mobile/src/screens/LinkRecovery.tsx` & `apps/mobile/src/adultJourney/SignedInAdultInvitation.tsx`: switched web handoff links to `openExternal` with explicit Android Custom Tabs `browserPackage`.
- **Proving tests:** `apps/mobile/src/__tests__/components/ios-store-compliance-and-handoff.test.tsx`, `learner-deletion.test.tsx`, `signed-in-adult-invitation.test.tsx`, `billing-subjects.test.tsx`.
- **Not verified:** On-device Android App Links verification (RT-24; see Requests for the lead).

#### B10 · RT-36 · P1 — Learner error boundary variant
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/ErrorBoundary.tsx` & `apps/mobile/src/components/LearnerAppLayout.tsx`: added `variant="learner"` fallback with calm illustration badge, read-aloud button, large `"Back to Today"` action navigating home (`setScreen("home")`), `"Ask a grown-up"` toggleable hint, `ScanTarget` wrappers, and no unconditional "saved" claim.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.components.errorBoundary.learner*` keys.
- **Proving tests:** `apps/mobile/src/__tests__/components/learner-error-boundary.test.tsx`.
- **Not verified:** None.

### Phase 3: Accessibility & Design (P1)

#### B11 · RT-28 · P1 — VoiceOver announcements and step focus
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/lib/useAnnounce.ts`: cross-platform announcement hook (`AccessibilityInfo.announceForAccessibility` on iOS; live region on Android).
  - `apps/mobile/src/components/lessonShell.tsx` & `apps/mobile/src/components/lessonShellW2.tsx`: applied `useAnnounce` to feedback banners and `SessionChip`, and moved accessibility focus (`setAccessibilityFocus`) to `PromptCard` on step text changes.
- **Proving tests:** `apps/mobile/src/__tests__/components/lesson-voiceover-announce.test.tsx`.
- **Not verified:** Live VoiceOver speech cadence on iOS hardware.

#### B12 · RT-29 · P1 — Read-aloud speech locale and missing-voice notice
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/speak.ts`: added module-level speech locale (`setSpeechLocale`, BCP-47 mapping), default `language` on `speak()`, voice-availability detection, and missing-voice subscriber hook.
  - `apps/mobile/src/i18n.tsx`: wired `LocaleProvider` to call `setSpeechLocale?.(locale)` on locale changes.
  - `apps/mobile/src/components/LearnerAppLayout.tsx`: displayed `VoiceUnavailableNotice` when the requested speech language has no installed device voice.
- **Proving tests:** `apps/mobile/src/__tests__/components/speak-locale.test.tsx`.
- **Not verified:** Physical device voice-pack enumeration across all 10 languages (RT-29; see Requests for the lead).

#### B13 · RT-31, RT-32, RT-33 · P1 — Hit targets, accessible `accentInk`, grade-seeded tier, switch scanning
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/lib/minTarget.ts`: added `minTarget(a11y)` returning `Math.max(TARGET.min, a11y.hitTarget)`.
  - `apps/mobile/src/tierTheme.ts` & `packages/brand/src/contrast-guard.test.ts`: added high-contrast `accentInk` per tier (`early: #854D0E`, `middle: #FFB700`, `high: #6D28D9`) and extended contrast-guard tests to verify >=4.5:1 across all surfaces.
  - `apps/mobile/src/learnerProfile.tsx`: seeded `tierId` via `tierForGrade()` from `gradeBand` prop, `currentUser.gradeBand`, or `api.getLearner`.
  - `apps/mobile/src/components/LearnerBits.tsx`, `SwitchScan.tsx`, `NavChromeBits.tsx`, `navchrome.tsx`, `stage/StageSceneNative.tsx`, `lessonShellDomainSurfaces.tsx`, `kindergarten/KLessonStepNative.tsx`, `kindergarten/KStageNative.tsx`, `today/TodayScreen.tsx`, `today/TodayPlanCard.tsx`, `today/WhyThisSheet.tsx`, `screens/ReviewCheck.tsx`, `screens/EntryCheck.tsx`, `screens/Tutors.tsx`: enforced `minTarget` / >=44pt targets (or `hitSlop` on 22x22 stage dots), applied `accentInk` for text uses, added `ScanTarget` / `ScanModalScope` coverage, and applied bottom safe-area inset offset to `ScanControlBar`.
  - `apps/mobile/scripts/audit-design-tokens.mjs`: added learner Pressable >=44pt hit-target audit rule.
- **Proving tests:** `apps/mobile/src/__tests__/components/learner-tier-targets-scan.test.tsx`, `packages/brand/src/contrast-guard.test.ts`, `npm run audit:design`.
- **Not verified:** Physical Switch Control / Switch Access hardware traversal.

#### B14 · RT-37 · P1 — Keyboard avoidance in phone `LessonChat` modal
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/LessonChat.tsx`: wrapped phone sheet modal contents in `KeyboardAvoidingView` (`behavior="padding"` on iOS), respected `a11y?.reduceMotion`, and enlarged close button to >=44pt.
- **Proving tests:** `apps/mobile/src/__tests__/components/lesson-chat-keyboard.test.tsx`.
- **Not verified:** Real iPhone software keyboard height check (RT-37; see Requests for the lead).

### Phase 4: Staff Surfaces (P1)

#### B15 · RT-38 · P1 — Teacher "Review queue" nav label and web-handoff intent
- **Status:** Closed
- **Changes:**
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.nav.reviewQueue` (`"Review queue"`).
  - `apps/mobile/src/components/navchrome.tsx`: built a typed `navIntent({ canonicalPath: dest.route, role, screen: "web-handoff" })` for `web-handoff` nav items (omitting options when undefined so non-handoff callers keep 1-arg `navigate(id)`).
  - `packages/nav-registry/src/registry.test.ts`: added assertion verifying every `nativeLabelKey` resolves to a non-empty string in `apps/web/messages/en.json`.
- **Proving tests:** `apps/mobile/src/__tests__/components/nav-review-queue-handoff.test.tsx`, `packages/nav-registry/src/registry.test.ts`.
- **Not verified:** None.

#### B16 · RT-39 · P1 — Teacher/therapist "View work" learner scoping
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/LearnerWork.tsx`: for `teacher` and `therapist` roles, resolved target learner from `intent?.params?.learnerId ?? detailLearnerId` (handling both `DetailRef` and string fallback) and queried `api.getScratchPadHistory(targetLearnerId)` directly; preserved parent/caregiver picker behavior.
  - `apps/mobile/src/navigation/destinationContracts.ts`: tightened `LearnerWork` contract evidence to `["intent.params?.learnerId", "detail", "getScratchPadHistory("]`.
- **Proving tests:** `apps/mobile/src/__tests__/screens/LearnerWork.test.tsx`, `apps/mobile/src/__tests__/screens/mobile-parent/LearnerWork.test.tsx`.
- **Not verified:** None.

#### B17 · RT-40 · P1 — Caregiver `ScopeGate` loading/error vs confirmed-denied states
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/LearnerPicker.tsx`: exposed `grantsError`, `effectiveLoading`, `effectiveError`, and `retry` from `useGuardianLearners`; included `effectiveLoading` in `loading`; updated `ScopeGate` to show loading while pending, unavailable + Retry on error, and `"Not shared"` only after a confirmed read without permission.
  - `apps/mobile/src/screens/CaregiverExtras.tsx`: passed `grantsError`, `effectiveLoading`, `effectiveError`, and `onRetry={retry}` into `ScopeGate`.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.pages.scopeGate.{loadingTitle,loadingBody,unavailableTitle,unavailableBody,retry}`.
- **Proving tests:** `apps/mobile/src/__tests__/components/ScopeGate.test.tsx`.
- **Not verified:** None.

#### B18 · RT-41 & RT-42 · P1 — Staff unsaved-draft guards and gradebook assignment clarity
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/TherapistNotes.tsx`, `TherapistSessions.tsx`, `CaregiverTasks.tsx`, `ProvisionLearner.tsx`: registered `useUnsavedChanges` while drafts/forms are non-empty.
  - `apps/mobile/src/screens/TeacherAssignments.tsx`: rendered `"Gradebook record (not sent to the student)"` badge and `"Visible to the family"` note label.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added unsaved-draft messages and `mobile.pages.teacherAssignments.{gradebookRecordBadge,notesFamilyVisibility}`.
- **Proving tests:** `apps/mobile/src/__tests__/components/staff-unsaved-guards-and-assignments.test.tsx`.
- **Not verified:** None.

### Phase 5: P2 Items (RT-46 through RT-53)

#### P2-1 · RT-46 — `EXPO_PUBLIC_ENV=production` in production EAS profiles
- **Status:** Closed
- **Changes:**
  - `apps/mobile/eas.json`: added `"EXPO_PUBLIC_ENV": "production"` to `build.production.env` and `build["production-focus-future"].env`.
- **Audit of all 6 `EXPO_PUBLIC_ENV` readers (behavior change when set to `"production"`):**
  1. `apps/mobile/src/components/RecoveryCard.tsx:121` — `kind === "fixture-unavailable"` now returns `null` instead of rendering the staging test-seed diagnostic card.
  2. `apps/mobile/src/components/onboarding/PlanStep.tsx:257` — `setFreeErrorRef` resolves to `null`, suppressing the raw backend support reference line on free-plan start failure.
  3. `apps/mobile/src/components/onboarding/SchoolStep.tsx:795` — suppresses the `confirmErrorRef` support reference line on school confirmation errors.
  4. `apps/mobile/src/buildInfo.ts:73` — `envChannel` resolves to `"production"` instead of `""`.
  5. `apps/mobile/src/screens/TherapistNotes.tsx:195` — suppresses the service `requestId` (`therapist-note-error-ref`) diagnostic line on note save failure.
  6. `apps/mobile/src/screens/Settings.tsx:578` — hides the `"Copy diagnostics"` button (`settings-about-copy-diagnostics`) in the About AIVO card.
- **Proving test:** `apps/mobile/src/__tests__/eas-production-env.test.ts`.
- **Not verified:** OTA publish step (lead owns adding `EXPO_PUBLIC_ENV=production` to the OTA publish workflow).

#### P2-2 · RT-47 — Store subscription cancellation note on Delete account
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/Settings.tsx`: rendered `delete-account-store-note` in `DeleteAccountCard` explaining that account deletion does not cancel App Store / Google Play subscriptions.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.pages.settings.deleteAccount.storeSubscriptionNote`.
- **Proving test:** `apps/mobile/src/__tests__/components/delete-account-store-note.test.tsx`.

#### P2-3 · RT-48 — Neutral iOS wording for externally managed subscriptions
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/Billing.tsx`: switched all 4 `manageOnWebNamed` sites on iOS (`changePlan`, `manageSubscription`, subscription status hint, learner downgrade hint) to neutral `manageExistingExternalIos` wording with no website URL or external directive.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added `mobile.pages.billing.manageExistingExternalIos`.
- **Proving test:** `apps/mobile/src/__tests__/components/billing-ios-neutral-web-sub.test.tsx`.

#### P2-4 · RT-49 — Localize `LearningStudioHost` theme badges, progress, and media labels
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/studio/LearningStudioHost.tsx`: replaced hard-coded English theme badges (`"Learning Studio"`, `"Kindergarten Studio"`, `"Homework Studio"`), progress strings, and media labels (`"Lesson audio"`, `"Lesson video"`, `"Captions"`) with the existing 10-locale `mobile.learningStudio.*` catalog keys.
- **Proving test:** `apps/mobile/src/__tests__/components/learning-studio-i18n.test.tsx`, `LearningStudioHost.test.tsx`.

#### P2-5 · RT-50 — Confirmations for destructive/final staff actions
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/TeacherQuizzes.tsx`: added inline confirmation before unpublishing a published quiz and before deleting a quiz question.
  - `apps/mobile/src/screens/TeacherTeachLive.tsx`: added inline confirmation before sending `end_session`.
  - `apps/mobile/src/screens/TeacherWeekly.tsx`: added inline confirmation before calling `withdrawWeeklyPlan`.
  - `apps/mobile/src/screens/IepCreate.tsx`: added inline confirmation before discarding a saved local draft.
  - `apps/mobile/src/screens/TherapistNotes.tsx`: added two-tap inline confirmation (`armFile`) with warning + Cancel before filing a final clinical note or amendment (preserving `testID="therapist-file-note"`).
  - `apps/mobile/src/screens/AccessScope.tsx`: added inline confirmation before declining a pending caregiver/therapist invitation.
  - `apps/web/messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`: added confirmation copy keys across all 10 locales.
- **Proving tests:** `apps/mobile/src/__tests__/components/staff-action-confirmations.test.tsx`, `therapist-notes-file.test.tsx`.
- **Note for lead:** See Request #1 below regarding `apps/mobile/.maestro/flows/therapist-journey.yaml`.

#### P2-6 · RT-51 — Teacher empty Home "Add learner" action
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/TeacherHome.tsx`: added `"Add learner"` `MobileButton` (`testID="teacher-home-empty-add-learner"`) inside the empty-class card navigating to `"provision"`.
- **Proving test:** `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/TeacherHome.test.tsx`.

#### P2-7 · RT-52 — Reduce-motion modals and `tablist` roles
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/components/lessonShellW2.tsx`, `LessonChat.tsx`, `today/WhyThisSheet.tsx`: set `animationType={a11y?.reduceMotion ? "none" : "slide"}` on slide-in modals.
  - `apps/mobile/src/components/navchrome.tsx`: added `accessibilityRole="tablist"` on `BottomTabs`, `LearnerTabBar`, and `NavRail`.
- **Proving test:** `apps/mobile/src/__tests__/components/reduce-motion-and-tablist.test.tsx`.

#### P2-8 · RT-53 — `LearnerMyWork` dead row, `ReviewCheck` retry, `EntryCheck` done-card exit
- **Status:** Closed
- **Changes:**
  - `apps/mobile/src/screens/LearnerMyWork.tsx`: classwork rows with `href === "/learner/work"` now route `alternateUrl` through the parental gate if present, or render disabled (`accessibilityRole="text"`, `ScanTarget enabled={false}`) instead of acting as a no-op button.
  - `apps/mobile/src/screens/ReviewCheck.tsx`: added `"Retry"` (`mobileFoundation.retry`) load-retry action to the unavailable `RecoveryCard`.
  - `apps/mobile/src/screens/EntryCheck.tsx`: added `"Back to Today"` (`testID="entry-check-back-today"`) button on the completed/skipped done card resetting navigation to `"home"`.
- **Proving test:** `apps/mobile/src/__tests__/components/learner-work-review-entry-polish.test.tsx`.

---

## 3. Verification Commands & Exact Counts

All checks were run after merging `origin/main` (`fbbe8401`), `origin/ccr-20a508a2-wsuxzw` (`70385d35`), and `origin/ccr-586d77dd-r9ib4p` (`ea67918b`):

| Check | Command | Result |
|---|---|---|
| Typecheck | `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | exit 0 |
| Lint | `npm run lint` | 0 errors, 31 warnings (0 new errors, 0 new warnings in touched files) |
| Node unit tests | `npm test` | **1561 tests, 1561 pass, 0 fail** (baseline: 1560) |
| Component tests (shard 1/3) | `npx jest --config jest.config.cjs --shard=1/3 --maxWorkers=2` + re-run of 3 fixed suites | **125 suites, 1172 tests, all pass** |
| Component tests (shard 2/3) | `npx jest --config jest.config.cjs --shard=2/3 --maxWorkers=2` + re-run of 2 fixed suites | **124 suites, 1175 tests, all pass** |
| Component tests (shard 3/3) | `npx jest --config jest.config.cjs --shard=3/3 --maxWorkers=2` + re-run of 1 fixed suite | **124 suites, 1936 tests, all pass** |
| **Component tests (combined)** | All 3 shards (100% of Jest suites) | **373 suites, 4283 tests, 4283 pass, 0 fail** (baseline: 350 suites / 4214 tests) |
| Copy audit | `npm run audit:copy` | pass (`no hardcoded user-visible copy in apps/mobile`) |
| Design audit | `npm run audit:design` | pass (adult typeface, no raw colour literals, new learner Pressable >=44pt floor) |
| E2E static audit | `npm run audit:e2e` | pass (312 asserted strings matched English catalog; Maestro transport tags OK) |
| OTA bundle export | `ulimit -n 65536; CI=1 npx expo export --platform {ios,android,web} --output-dir "$(mktemp -d)"` | pass (all 3 platforms exported cleanly; `--platform all` concurrently hit container `EMFILE` at 92.9%, sequential per-platform with `ulimit -n 65536` exited 0 for `ios`, `android`, and `web`) |
| Brand contrast tests | `pnpm --filter @aivo/brand test` | 7 files, 85 passed, 0 fail |
| Nav registry tests | `pnpm --filter @aivo/nav-registry test` | 1 file, 23 passed, 0 fail |

*(Note: `pyyaml` was installed into the local VM Python environment so the pre-existing `lesson-walk-sim.test.ts` could parse Maestro YAML files.)*

---

## 4. Shared-File Hunks (Quoted Verbatim)

No edits were made to `apps/mobile/App.tsx`, `apps/mobile/src/AppContext.tsx`, or `apps/mobile/.maestro/**`.

### `apps/mobile/src/navigation/destinationContracts.ts`
```diff
@@ -429,7 +429,7 @@ export const DESTINATION_CONTRACTS: readonly DestinationContract[] = [
     optionalQuery: [],
     fragments: [],
     subviews: [],
-    evidence: ["useApp("],
+    evidence: ["intent.params?.learnerId", "detail", "getScratchPadHistory("],
   },
   {
     component: "LearnerSessionReview",
```

### `packages/brand/src/contrast-guard.test.ts`
```diff
@@ -85,13 +85,20 @@ describe("shadeHex", () => {
 });
 
 describe("tier theme contrast", () => {
+  const ACCENT_INK_BY_TIER = {
+    EARLY: "#854D0E",
+    MIDDLE: "#FFB700",
+    HIGH: "#6D28D9",
+  } as const;
+
   for (const [variant, data] of [
     ["classic", TIER_THEME_DATA],
     ["warm", TIER_THEME_DATA_WARM],
   ] as const) {
     for (const tier of ["EARLY", "MIDDLE", "HIGH"] as const) {
-      it(`${variant} ${tier} text and primary colors retain their contrast`, () => {
-        const { colors } = data[tier];
+      it(`${variant} ${tier} text, primary, and accent-as-text colors retain their contrast`, () => {
+        const { colors, mobile } = data[tier];
+        const accentInk = ACCENT_INK_BY_TIER[tier];
         expect(contrastRatio(colors.text, colors.bg)).toBeGreaterThanOrEqual(4.5);
         expect(contrastRatio(colors.text, colors.surfaceAlt)).toBeGreaterThanOrEqual(4.5);
         expect(contrastRatio(colors.textSoft, colors.surface)).toBeGreaterThanOrEqual(4.5);
@@ -99,6 +106,11 @@ describe("tier theme contrast", () => {
         if (colors.primarySoft.startsWith("#")) {
           expect(contrastRatio(colors.primary, colors.primarySoft)).toBeGreaterThanOrEqual(3);
         }
+        // Accent-as-text pairs (RT-32): tab bar active label and tier accentInk on all surfaces.
+        expect(contrastRatio(mobile.tabBarActive, mobile.tabBar)).toBeGreaterThanOrEqual(4.5);
+        expect(contrastRatio(accentInk, colors.bg)).toBeGreaterThanOrEqual(4.5);
+        expect(contrastRatio(accentInk, colors.surface)).toBeGreaterThanOrEqual(4.5);
+        expect(contrastRatio(accentInk, colors.surfaceAlt)).toBeGreaterThanOrEqual(4.5);
       });
     }
   }
```

### `packages/nav-registry/src/registry.test.ts`
```diff
@@ -1,3 +1,5 @@
+import { readFileSync } from "node:fs";
+import { resolve } from "node:path";
 import { describe, expect, it } from "vitest";
 import {
   NAV_REGISTRY,
@@ -18,6 +20,15 @@ import {
 
 const ROLES: NavRole[] = ["learner", "parent", "teacher", "therapist", "caregiver"];
 
+function lookupCatalog(catalog: Record<string, unknown>, dottedKey: string): unknown {
+  return dottedKey.split(".").reduce<unknown>((acc, part) => {
+    if (acc && typeof acc === "object" && part in (acc as Record<string, unknown>)) {
+      return (acc as Record<string, unknown>)[part];
+    }
+    return undefined;
+  }, catalog);
+}
+
 describe("registry shape", () => {
   it("has a unique id per role", () => {
     for (const role of ROLES) {
@@ -34,6 +45,20 @@ describe("registry shape", () => {
     }
   });
 
+  it("resolves every nativeLabelKey in apps/web/messages/en.json (RT-38)", () => {
+    const enPath = resolve(__dirname, "../../../apps/web/messages/en.json");
+    const en = JSON.parse(readFileSync(enPath, "utf8")) as Record<string, unknown>;
+    for (const role of ROLES) {
+      for (const dest of nativeDestinations(role)) {
+        const value = lookupCatalog(en, dest.nativeLabelKey);
+        expect(
+          typeof value === "string" && value.trim().length > 0,
+          `${role}/${dest.id} nativeLabelKey "${dest.nativeLabelKey}" missing in apps/web/messages/en.json`,
+        ).toBe(true);
+      }
+    }
+  });
+
   it("keeps every phone tab at priority 0", () => {
     for (const destination of NAV_REGISTRY) {
       if (destination.phoneTab !== null) expect(destination.priority, destination.id).toBe(0);
```

### `apps/web/messages/en.json` (mirrored across `ar, de, es, fr, hi, ja, ko, pt, zh` as unreviewed machine translations)
```diff
@@ -11946,7 +11946,10 @@
         "missingWeek": "The goals came through fine — only the week is missing. Which week does this plan cover?",
         "missingWeekLabel": "Week this plan covers",
         "saveWeek": "Save the week",
-        "failed": "That didn't save. Nothing changed — try again."
+        "failed": "That didn't save. Nothing changed — try again.",
+        "confirmWithdraw": "Withdraw this weekly plan?",
+        "confirmWithdrawBtn": "Confirm withdraw",
+        "cancel": "Cancel"
       },
@@ -22955,7 +22958,8 @@
       "badgeLabel": "{label}, {count} new",
       "classroomSync": "Classroom",
       "classwork": "Classwork",
-      "work": "My work"
+      "work": "My work",
+      "reviewQueue": "Review queue"
     },
@@ -24449,7 +24453,19 @@
-        "playOffersUnavailable": "Google Play plan options haven't loaded yet. Try again in a moment."
+        "playOffersUnavailable": "Google Play plan options haven't loaded yet. Try again in a moment.",
+        "disclosurePeriodMonth": "month",
+        "disclosurePeriodYear": "year",
+        "disclosurePlanWithPrice": "{plan} — {price} per {period}.",
+        "disclosurePlanLoading": "{plan} — billed per {period}.",
+        "disclosureTrialWithPrice": "Includes a {days}-day free trial. When the trial ends, your subscription automatically renews at {price} per {period} unless you cancel beforehand.",
+        "disclosureTrialNoPrice": "Includes a {days}-day free trial. When the trial ends, your subscription automatically renews each {period} at the store price unless you cancel beforehand.",
+        "disclosureAutoRenewApple": "Subscription renews automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in App Store account settings.",
+        "disclosureAutoRenewGoogle": "Subscription renews automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in Google Play account settings.",
+        "consentStoreWithPrice": "I agree to the Terms of Use and Privacy Policy and to subscribe for {price} per month, renewing automatically until cancelled.",
+        "consentStoreTrialWithPrice": "I agree to the Terms of Use and Privacy Policy — after my {days}-day free trial ends, my subscription will renew at {price} per month unless cancelled.",
+        "consentStoreDefault": "I agree to the Terms of Use and Privacy Policy and to the auto-renewing subscription terms shown above.",
+        "manageExistingExternalIos": "This subscription is managed outside the App Store. Use the service where you originally subscribed to make changes."
       },
@@ -24596,7 +24612,10 @@
-        "nameUnavailable": "Name unavailable"
+        "nameUnavailable": "Name unavailable",
+        "confirmDecline": "Decline this invitation? The family will need to send a new invite to grant access.",
+        "confirmDeclineBtn": "Confirm decline",
+        "cancel": "Cancel"
       },
@@ -24800,28 +24819,29 @@
-        "students": "Students"
+        "students": "Students",
+        "unsavedDraft": "Your new learner form hasn't been submitted."
       },
       "learnerSurfaces": {
         "title": "Work surfaces",
-        "sub": "Input parity for touch, keyboard, switch, eye-gaze, and voice capture.",
+        "sub": "Draw, write, or solve math right here.",
-        "savedThrough": "Saved through `/api/learn/surfaces/{learnerId}`.",
+        "savedThrough": "Your work is saved to your notebook.",
-        "methodsEnabled": "Methods enabled for this learner.",
-        "note": "Each save returns an accessibility description and scoring signal when the backend can evaluate it.",
+        "methodsEnabled": "Ways you can answer:",
+        "note": "You can use touch, typing, or a switch to share your work.",
@@ -25074,7 +25094,8 @@
-          "openSettings": "Request account deletion in Settings"
+          "openSettings": "Request account deletion in Settings",
+          "storeSubscriptionNote": "Deleting your account does not cancel subscriptions purchased through the App Store or Google Play. Cancel your subscription in your device's subscription settings to stop future renewals."
         },
@@ -25101,7 +25122,23 @@
-        "lbNoteGrow": "It's not about winning — keep growing at your own pace!"
+        "lbNoteGrow": "It's not about winning — keep growing at your own pace!",
+        "challengeTypes": { "daily": "Daily", "weekly": "Weekly", "subject": "Subject", "practice": "Practice", "quest": "Quest", "default": "Challenge" },
+        "challengeStatuses": { "active": "Active", "in_progress": "In progress", "completed": "Done", "available": "Ready", "expired": "Ended", "default": "Open" }
       },
@@ -25313,7 +25350,9 @@
-        "grade": "Grade"
+        "grade": "Grade",
+        "gradebookRecordBadge": "Gradebook record (not sent to the student)",
+        "notesFamilyVisibility": "Visible to the family"
       },
@@ -25375,7 +25414,8 @@
-        "learnerMismatch": "This note was written for a different learner than the session belongs to. Nothing was saved."
+        "learnerMismatch": "This note was written for a different learner than the session belongs to. Nothing was saved.",
+        "unsavedDraft": "Your session note draft hasn't been saved."
       },
@@ -25573,7 +25613,12 @@
-        "learnerMismatch": "This note was written for a different learner than the session belongs to. Nothing was saved."
+        "learnerMismatch": "This note was written for a different learner than the session belongs to. Nothing was saved.",
+        "unsavedDraft": "Your session note draft hasn't been saved.",
+        "confirmFileNoteWarning": "Filing locks this note in the session record. Later changes require an amendment.",
+        "confirmFileNote": "Confirm file note",
+        "confirmFileAmendment": "Confirm file amendment",
+        "cancel": "Cancel"
       },
@@ -25706,7 +25751,10 @@
-        "checkingImpact": "Checking…"
+        "checkingImpact": "Checking…",
+        "unpublishConfirm": "Confirm unpublish",
+        "unpublishWarning": "Unpublishing removes this quiz from learners until you publish it again.",
+        "deleteQuestionConfirm": "Confirm delete"
       },
@@ -25845,7 +25893,12 @@
+        "loadingTitle": "Checking access…",
+        "loadingBody": "Loading what has been shared with you.",
+        "unavailableTitle": "Couldn't check access",
+        "unavailableBody": "We couldn't load your sharing settings right now. Try again in a moment.",
+        "retry": "Try again"
       },
@@ -25937,7 +25990,9 @@
+        "tellGrownUp": "Tell a grown-up",
+        "hideGrownUpDetails": "Hide grown-up details"
       },
@@ -26061,7 +26116,8 @@
+        "unsavedObservation": "Your observation draft hasn't been sent."
       },
@@ -26083,7 +26139,10 @@
+        "learnerTitle": "This one is on the computer",
+        "learnerBody": "This one is on the computer. Ask a grown-up.",
+        "learnerBackToToday": "Back to Today"
       },
@@ -26211,8 +26270,19 @@
-        "body": "Don't worry — your work is saved as you go. Let's try that again.",
+        "body": "Something unexpected happened. Please try again.",
+        "checkUpdate": "Check for an update",
+        "checkingUpdate": "Checking for an update…",
+        "updateUpToDate": "You already have the latest version.",
+        "updateUnavailable": "Updates aren't available in this build. Try again or reopen the app.",
+        "updateError": "Couldn't check for updates right now. Please try again.",
+        "learnerTitle": "Oops! That didn't work.",
+        "learnerBody": "Let's head back to Today, or ask a grown-up for help.",
+        "learnerBackToToday": "Back to Today",
+        "learnerAskGrownUp": "Ask a grown-up",
+        "learnerAskGrownUpHint": "Show this screen to a parent, teacher, or grown-up so they can help.",
+        "learnerReadAloud": "Read aloud"
       },
@@ -26530,6 +26600,22 @@
+    "legal": { "title": "Legal & policies", "sub": "Review our Terms of Use and Privacy Policy.", "termsOfUse": "Terms of Use", "privacyPolicy": "Privacy Policy" },
+    "parentalGate": { "title": "Ask a grown-up", "subtitle": "A grown-up needs to answer this question before opening a web link.", "question": "What is {a} × {b}?", "inputLabel": "Answer", "inputPlaceholder": "Type the number", "wrongAnswer": "That wasn't right. Try a new question.", "continue": "Continue", "cancel": "Cancel" }
@@ -26941,7 +27027,10 @@
+      "confirmDiscardDraft": "Discard this saved draft? Unsaved progress will be removed.",
+      "confirmDiscardBtn": "Confirm discard",
+      "cancel": "Cancel"
     },
@@ -34153,7 +34242,10 @@
+      "confirmEndSession": "End this live class session for all learners?",
+      "confirmEndSessionBtn": "Confirm end session",
+      "cancel": "Cancel"
     },
@@ -34181,7 +34273,11 @@
+      "savedForLater": "Saved for later",
+      "clockCheck": "Check your device date and time settings, then reconnect.",
+      "verifyUnavailable": "Can't verify downloads on this build yet.",
+      "storageInsufficient": "Not enough free storage for this download. Free up space and try again."
     }
@@ -37263,7 +37359,8 @@
+    "tellGrownUp": "Tell a grown-up"
   },
```

---

## 5. Requests for the Lead

1. **Maestro `therapist-journey.yaml` update for RT-50:** `apps/mobile/.maestro/flows/therapist-journey.yaml:132` taps `therapist-file-note` once and waits for `therapist-note-saved`. With RT-50 two-tap confirmation on final note filing, add a second `- tapOn: { id: "therapist-file-note" }` after line 132 (and update `e2e-flow-contracts.test.ts` if desired) before the next staging nightly run.
2. **Switch `TeacherSyllabus.tsx` to `openExternal` (RT-24):** `apps/mobile/src/screens/TeacherSyllabus.tsx:746-750` can now replace its local `openHandoffBrowser` with `openExternal` from `apps/mobile/src/lib/openExternal.ts`.
3. **Cross-lane `accentInk` and `minTarget` adoption (RT-31 / RT-32):** Apply `theme.accentInk` and `minTarget(a11y)` in `LearnerHeader.tsx`, `TutorStage.tsx`, `Calm.tsx`, and `Quizzes.tsx`.
4. **Fix 2 out-of-lane stage controls <44pt and widen audit regex:** `apps/mobile/src/components/stage/CodeGridNative.tsx:296` (`c.planChip`, `width: 42`) and `apps/mobile/src/components/stage/InkCanvasNative.tsx:187` (`s.startOver`, `minHeight: 42`) are outside Lane B. `scripts/audit-design-tokens.mjs` currently checks `stage/StageSceneNative.tsx`; once those two controls are raised to `>=44`, widen the audit pattern to `stage/`.
5. **Propagate `ScopeGate` error/retry props to remaining callers (RT-40):** `RoleReports.tsx`, `ParentSessions.tsx`, `ParentNotifications.tsx`, `GuardianProgress.tsx`, `ParentSuggestions.tsx`, and `Resources.tsx` already benefit from `loading` including `effectiveLoading`, and should also pass `grantsError`, `effectiveLoading`, `effectiveError`, and `onRetry={retry}` to `<ScopeGate>` so they render the Retry card on error.
6. **Legal URL alignment:** `LEGAL_URLS` in `src/components/LegalLinks.tsx` points to `https://app.aivolearning.com/{privacy,terms}` (matching `ActivationWelcome.tsx` and `docs/mobile-app/21-store-review-package.md`), whereas `AccountEntry.tsx:238` uses `apiUrl("/legal/privacy")` and store listings (`apps/mobile/store/**/LISTING.md`, `scripts/lint-store-copy.mjs`) use `https://aivolearning.com/{privacy,terms}`. Confirm canonical host or ensure redirects exist across all three.
7. **Optional `route` field on `NavItem` (`src/nav.ts`):** `navchrome.tsx` currently looks up `dest.route` from `nativeDestinations(...)` to avoid editing `src/nav.ts`; carrying `route?: string` directly on `NavItem` would simplify `navOptionsFor`.
8. **OTA publish workflow (`EXPO_PUBLIC_ENV=production`):** Add `EXPO_PUBLIC_ENV=production` to the OTA publish job in `.github/workflows/mobile.yml` (RT-46).
9. **Product decisions:** D2 (Kids Category), D4 (teacher assignment creation), D6 (reward model), and whether `LearnerSurfaces` should remain exposed in the learner drawer.
10. **On-device verification checklist:**
    - **RT-24 (Android):** Open `LinkRecovery`, `SignedInAdultInvitation`, and `LegalLinks` on Android with App Links verified to confirm Custom Tabs opens instead of looping back into the app.
    - **RT-29 (iOS/Android):** Switch app locale to non-English (e.g., `ar`, `ja`, `hi`) on a device without that voice pack installed to verify `VoiceUnavailableNotice` appears and installed languages speak in the matching voice.
    - **RT-37 (iPhone):** Open `LessonChat` on an iPhone and focus the text input to verify the keyboard does not occlude the composer.
11. **Cross-branch compatibility note (checked against `origin/devin/mobile-launch-rt-learner-loop` at `480768fab`):**
    - Zero overlapping source files and zero real key conflicts across `apps/web/messages/*.json` (only `learning-experience.test.tsx` overlaps in separate test cases).
    - Remaining Lane A / lead-owned items still open after `480768fab` (left untouched to preserve strict Lane B boundaries): `Quizzes.tsx` `ScanTarget` wrappers and hard-coded English `accessibilityLabel` (`"correct"`/`"incorrect"` at line 311, RT-59 / A16); `TutorStage.tsx`/`LearnerHeader.tsx` using `minTarget(a11y)` instead of fixed `48` (A16); `src/components/mobile-learner-auth-b/index.tsx:78` `width >= 820` check (RT-34); and planner-registered Maestro flows (`learner-special-needs.yaml`, `learner-quiz-take-submit.yaml`, `learner-signin-after-relaunch.yaml`, `parent-first-run-handoff.yaml`).

---

## 6. New Gaps Found

1. **Pre-existing `Settings.tsx` i18n array bug (fixed on this branch):** `parent.settings.notifPrefs.rows` in `apps/web/messages/*.json` is an array; `Settings.tsx` previously called `tn("rows.0.label")`, which threw under `i18n-resolve.ts`. Fixed by reading `tn.raw("rows")`.
2. **Out-of-lane 42pt stage Pressables (not fixed — outside Lane B):** `src/components/stage/CodeGridNative.tsx:296` (`width: 42`) and `src/components/stage/InkCanvasNative.tsx:187` (`minHeight: 42`). Logged under Requests for the lead.
3. **Unreviewed machine translations:** All new strings added to the 9 non-English catalogs (`ar, de, es, fr, hi, ja, ko, pt, zh`) in `apps/web/messages/*.json` are unreviewed machine translations and should receive native speaker review prior to store launch.
