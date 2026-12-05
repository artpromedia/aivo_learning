# Handoff: Antigravity, lane B (store compliance, kid-safe surfaces, accessibility, staff surfaces)

You are one of two implementation agents. Claude Code is the lead and integrates your branch with Devin's. Read `SHARED-BRIEF.md` in this folder first; its rules override anything here. The findings, evidence and severity model are in `README.md` in this folder.

- **Branch:** `antigravity/mobile-launch-rt-store-design`
- **Base:** `origin/ccr-20a508a2-wsuxzw` at the commit that adds this folder
- **Do not:** open a PR, dispatch or re-run any workflow, run `eas`, push anywhere but your branch.

## Why this lane matters

The production binary has no privacy policy or terms link anywhere and its paywalls carry none of the subscription disclosures Apple and Google check for. A render error during launch leaves every user on a splash screen whose Retry does nothing. Several learner screens show children API paths, their own UUID, raw service errors, and a shop that takes coins for nothing. Staff screens mislabel or lose work. Fix these so the app can pass review and a child never sees adult or developer text.

## Your file lane

You own these files. Change nothing outside them except tests, the catalog namespaces listed, new components, and the Maestro flows you add.

- Store and legal: `apps/mobile/src/screens/Billing.tsx`, `src/components/onboarding/PlanStep.tsx`, `src/screens/Settings.tsx`, `src/screens/ClerkAuth.tsx`, `src/screens/Privacy.tsx`, `src/components/privacy/LearnerDeletion.tsx`, `src/screens/LinkRecovery.tsx`, `src/adultJourney/SignedInAdultInvitation.tsx`, `apps/mobile/eas.json` (the `env` blocks only)
- Launch and errors: `src/launch/**`, `src/components/ErrorBoundary.tsx`, `src/components/LearnerAppLayout.tsx`, and in `apps/mobile/App.tsx` the root `App` render only (the `LaunchCoordinator`/`ErrorBoundary` block near line 1198). Devin owns `LearnerApp` and `Shell` in the same file.
- Learner surfaces: `src/components/learner-stage/TodayTasks.tsx`, `src/screens/LearnerMyWork.tsx`, `src/screens/ClassworkItem.tsx`, `src/screens/HomeworkSession.tsx`, `src/components/homework/HomeworkSolutionRevealNative.tsx`, `src/screens/LearnerSurfaces.tsx`, `src/screens/LearnerDownloads.tsx`, `src/screens/Play.tsx`, `src/screens/WebHandoff.tsx`, `src/components/studio/LearningStudioHost.tsx`
- Accessibility and design system: `src/speak.ts`, `src/i18n.tsx` (locale hand-off to speech only), `src/components/lessonShell.tsx` (feedback banners and sheets; Devin owns `CompleteCard` in the same file), `src/components/lessonShellW2.tsx`, `src/components/lessonShellDomainSurfaces.tsx`, `src/components/LessonChat.tsx`, `src/components/LearnerBits.tsx`, `src/components/SwitchScan.tsx`, `src/components/NavChromeBits.tsx` (dialog only; do not change `useUnsavedChanges` semantics), `src/components/navchrome.tsx`, `src/components/stage/StageSceneNative.tsx`, `src/components/kindergarten/**`, `src/components/today/**`, `src/screens/ReviewCheck.tsx`, `src/screens/EntryCheck.tsx`, `src/screens/Tutors.tsx`, `src/tierTheme.ts`, `src/learnerProfile.tsx`, `packages/brand/**` contrast tests, `scripts/audit-design-tokens.mjs`
- Staff: `src/screens/LearnerWork.tsx`, `src/components/LearnerPicker.tsx`, `src/screens/TherapistNotes.tsx`, `TherapistSessions.tsx`, `CaregiverTasks.tsx`, `ProvisionLearner.tsx`, `TeacherAssignments.tsx`, `TeacherHome.tsx`, `TeacherQuizzes.tsx`, `TeacherTeachLive.tsx`, `TeacherWeekly.tsx`, `IepCreate.tsx`, `AccessScope.tsx`, `CaregiverExtras.tsx`, `packages/nav-registry/src/registry.test.ts`
- New components you create: `src/components/billing/SubscriptionDisclosure.tsx`, `src/components/LegalLinks.tsx`, `src/components/ParentalGate.tsx`, `src/lib/useAnnounce.ts`, `src/lib/minTarget.ts`, `src/lib/openExternal.ts`
- Catalog namespaces (all 10 locale files): `mobile.pages.billing`, `mobile.pages.settings`, `mobile.pages.privacy`, `mobile.components.errorBoundary`, `mobile.nav` (add `reviewQueue` only), `mobileStudio`, `scratchPadReview`, `mobile.pages.scopeGate`, the namespaces your listed screens already use, and new `mobile.legal.*`, `mobile.parentalGate.*` namespaces

Devin owns `Login.tsx`, `PinGate.tsx`, `PinPad.tsx`, `Onboarding.tsx`, `LearnerDetail.tsx`, `LearnerSetup.tsx`, `Complete.tsx`, `TutorStage.tsx`, `Calm.tsx`, `Quizzes.tsx`, `SpecialNeeds.tsx`, `LearnerProjectWorkspace.tsx`, `LearnerHeader.tsx`, `TutorSurfaceRenderer.tsx`, `AppContext.tsx`, `auth.ts`, `push.ts`, `familyDevice.ts`, `theme.ts` and the shared transport. If a fix needs one of those, write it under "Requests for the lead". Text arrows (`←`, `→`) are left for the lead's RT-35 sweep; do not convert them.

## Production configuration you are fixing for

`apps/mobile/eas.json` profile `production`: `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` unset (`accountEntryEnabled()` is false), `EXPO_PUBLIC_ACTIVATION_V2=false`, `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` unset, `EXPO_PUBLIC_AUTH_PROVIDER=dual`, `EXPO_PUBLIC_DISTRIBUTION=play`. iOS always uses StoreKit and never external checkout (`src/lib/distribution.ts`). Every fix must work with these values and with the `release/completeness` preview values (`EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true`, `EXPO_PUBLIC_ACTIVATION_V2=true`), because the launch configuration is a human decision (README, decision D1).

## Phase 1: store blockers and launch safety (P0)

### B1 · RT-06 · P0 · Paywalls lack the subscription disclosures App Review and Play check

**Evidence.**
- `Billing.tsx:1056` renders only `{consentCopy}`, which resolves to "I agree to the Terms & Conditions — my card will be charged {price}." (`apps/web/messages/en.json`, `mobile.pages.billing`). "Terms & Conditions" is plain text, not a link.
- Neither `Billing.tsx` nor `PlanStep.tsx` states that the plan renews automatically, how to cancel, or links Terms of Use (EULA) and Privacy Policy.
- The price in the consent line is the catalog `priceLabel` (`Billing.tsx:182-192`); the plan card shows the store price. They can differ outside the US.
- `PlanStep.tsx:592` and `:594` say "Card required now…" and "Cancel anytime … from Settings → Billing", which are wrong for an App Store or Play subscription.

**Required behaviour.** A shared `SubscriptionDisclosure` component, rendered next to every purchase button on both paywalls, on iOS and Android store rails:
- plan name, billing period and the store price (the same value the purchase sheet will show);
- that the subscription renews automatically unless cancelled at least 24 hours before the period ends, and is managed in App Store or Google Play account settings (platform-specific wording);
- if a free trial applies, its length and what happens when it ends;
- tappable Terms of Use and Privacy Policy links with `accessibilityRole="link"`.
On store rails the consent line uses the store price and never says "card". Keep the web (Stripe) rail wording only for the Android `direct` distribution, which is not the production profile.

Use the URLs the activation-v2 code already uses (`src/features/activation-v2/ActivationWelcome.tsx:17`, `:39`; `src/screens/AccountEntry.tsx:238`); import them from one constant rather than retyping. If those URLs differ from each other, stop and list them under "Requests for the lead".

**Tests.** Jest `src/__tests__/components/billing-paywall-disclosures.test.tsx`: Platform `ios` with StoreKit mocked, then `android` with Play mocked; assert the renewal text, both links, the store price in the consent line, and no "card". The same for `PlanStep`.

### B2 · RT-07 · P0 · No Privacy Policy or Terms link anywhere in the production binary

**Evidence.** The only policy URLs in `src` are behind flags that are off in production (`ActivationWelcome.tsx`, `AccountEntry.tsx`). The Clerk start and sign-up screens (`ClerkAuth.tsx:860-946`), `Settings.tsx` and `Privacy.tsx` have none.

**Required behaviour.** A `LegalLinks` component (Privacy Policy, Terms of Use) shown on the Clerk start and sign-up screens (before account creation), in `Settings` for every adult role, and in `Privacy`. Links open in the in-app browser through one helper (`src/lib/openExternal.ts`, see B9).

**Tests.** Jest `src/__tests__/components/legal-links.test.tsx` rendering `Settings` (parent, teacher, therapist, caregiver), `Privacy` and the Clerk start screen; each shows both links.

### B3 · RT-08 · P0 · A render error at launch leaves every user stuck on the splash screen

**Evidence.** The root `<ErrorBoundary>` (`App.tsx:1205`) sits inside `LaunchCoordinator` (`App.tsx:1198`). Until the destination lays out, the children view is hidden and untouchable (`LaunchCoordinator.tsx:48`, `pointerEvents={opened ? "auto" : "none"}`), and `opened` only becomes true from Shell's `onLayout` (`App.tsx:1052`). If `Shell` or `FocusDeviceAgentProvider` throws on first render, the boundary's fallback renders under the launch surface. After the timeout the launch surface shows Retry, which only bumps `attempt` (`LaunchCoordinator.tsx:38-43`); the boundary keeps its error state, so Shell never renders again. The boundary catches the error, so expo-updates' error recovery never sees a fatal crash and does not roll the update back.

**Required behaviour.**
- When the root boundary catches during launch, the launch surface shows its failed state immediately (call `setProblem("failed")` and `destinationLayout`, or render the fallback above the launch surface).
- Retry resets the boundary (key it on `attempt` or call its reset).
- The root fallback offers "Check for an update" that runs `Updates.checkForUpdateAsync()`, `fetchUpdateAsync()` and `reloadAsync()` when `Updates.isEnabled`, with a plain fallback when it is not. No new dependency: `expo-updates` is already installed.

**Tests.** Jest: `LaunchCoordinator > ErrorBoundary > child that throws once`; the failed state appears without waiting for the timeout, pressing `launch-retry` renders the child. Jest: the root fallback calls the update API when enabled.

## Phase 2: what a child sees (P1)

### B4 · RT-21 · P1 (P0 if D2 is yes) · Learner screens open the web with no grown-up check

**Evidence.** Learner Today "Help" calls `Linking.openURL(HELP_HREF)` (`TodayTasks.tsx:65`, buttons at `:109`, `:118`). The learner shell renders `LinkRecovery` (`App.tsx:322`), whose "Open on web" calls `Linking.openURL` (`LinkRecovery.tsx:57`). Classroom links open from `LearnerMyWork.tsx:368`, `:373` and `ClassworkItem.tsx:112`, `:166`. No parental gate exists outside activation v2.

**Required behaviour.** A `ParentalGate` component (an adult challenge a pre-reader cannot pass by chance, such as a multiplication question with typed answer; localized; accessible). Learner-role Help and LinkRecovery "Open on web" go through it. Classroom links set by a teacher go through it too unless the lead tells you otherwise (D2). Adult roles are not gated.

**Tests.** Jest `learner-external-link-gate.test.tsx`: in the learner role, pressing Help shows the gate and `openURL` is not called until it is passed; in the parent role there is no gate.

### B5 · RT-14 (Settings part) · P1 · Learners can reach "Change password"

**Evidence.** `Settings.tsx:373` shows the change-password row when `role === "learner"`. Devin is routing the learner drawer to `LearnerSetup`; you make `Settings` safe if a learner ever lands there.

**Required behaviour.** Hide the change-password, email, marketing and sessions sections for the learner role.

**Tests.** Jest: `Settings` with role `learner` renders none of those rows.

### B6 · RT-15 · P1 · The Play shop takes coins for items the child never sees

**Evidence.** `Play.tsx:46` holds ownership in local state only; `:61-66` shows "Couldn't buy" when the server answers "Item already owned" after a remount; `:124` disables free items so they can never be claimed; purchased items appear nowhere because the app never calls the inventory or equip endpoints. `:173` ranks siblings by `{e.totalXp} XP` and `:192` shows a day streak. `:149` shows raw `challengeType` and `status` enums.

**Required behaviour.** Until inventory and equip exist on mobile, hide the shop from learners (keep coin balance and challenges), or load ownership from the engagement inventory endpoint and show owned items as owned. Remove the sibling leaderboard and the streak tile from the learner view. Localize challenge type and status. Decision D6 may change the reward model; keep your change small.

**Tests.** Jest `play-shop.test.tsx`: no leaderboard or streak for a learner; no purchase path that spends coins on an item that cannot be shown; enums rendered through `t()`.

### B7 · RT-16 · P1 · Homework errors show raw service text and support codes

**Evidence.** `HomeworkSession.tsx:930` renders `startError.message ?? t("startError")`, and the transport's messages are English developer strings such as `Could not reach "learning-svc"`. `HomeworkSolutionRevealNative.tsx:175` renders `error.message`. The draft debounce (`HomeworkSession.tsx:617-657`) is cleared on unmount (`:396-404`) without flushing, so the last words typed are lost.

**Required behaviour.** Use `useErrorText`/`errorText(error, fallback)` in both files and show the support reference only behind "Tell a grown-up". Flush the pending draft on unmount.

**Tests.** Jest in `mobile-learner-auth-a/HomeworkSession.test.tsx`: a start failure never renders `error.message`; unmount within 300 ms of typing saves the draft.

### B8 · RT-17, RT-18, RT-19 · P1 · Developer screens and dead ends in the learner shell

**Evidence.**
- RT-17: `LearnerSurfaces.tsx:84` renders `savedThrough` with the learner id ("Saved through `/api/learn/surfaces/{learnerId}`."); `:70` and `:130` are engineering copy; the ink and geometry modes are text fields.
- RT-18: `LearnerDownloads.tsx:294` and `:334` show "Available in the Aivo app" inside the app with no Open action; `:329-330` shows "Try again" on a ready package; `:288` shows raw bytes; `:310`, `:315` and `:338` are hard-coded English.
- RT-19: Today can emit enrichment hrefs (`packages/stage-runtime/src/learner/today.ts:66-67`) that `routeParity.ts:91-94` maps to `web-handoff`. `WebHandoff` allows only staff routes, so a learner gets "This page can't be opened from the app", a disabled Open button and "Learner: {id}". Inferred: needs a plan that serves an enrichment task.

**Required behaviour.** Remove the developer copy and learner id from `LearnerSurfaces`; if real ink capture is not available, the lead may remove the destination from the learner drawer (say which in your report). In `LearnerDownloads`, hide the download action for learners until a player route exists, or show an honest "Saved for later" with no "Try again"; format sizes; move strings to the catalog. In `WebHandoff`, the learner role gets a child-safe card ("This one is on the computer. Ask a grown-up.") with "Back to Today" and never shows an id.

**Tests.** Jest: no rendered text in `LearnerSurfaces` contains `/api/` or the learner id; a ready download shows no "Try again" and a formatted size; `WebHandoff` in the learner role shows the child card and no id.

### B9 · RT-22, RT-23, RT-24 · P1 · iOS shows Android links and non-StoreKit unlocks; web links bounce back into the app

**Evidence.**
- RT-22: `Billing.tsx:1256` renders `SponsorVoucher` and `Billing.tsx:1005` and `PlanStep.tsx:585` render `FamilyTrialButton` on iOS; the trial is not a StoreKit introductory offer (guideline 3.1.1 risk; a reviewer judgement).
- RT-23: `LearnerDeletion.tsx:40-41` renders App Store and Google Play subscription links on every platform (guideline 2.3.10).
- RT-24 (inferred, needs device): `LinkRecovery.tsx:57` and `SignedInAdultInvitation.tsx:185` open paths the app claims as App Links, so Android routes them back into the app. `TeacherSyllabus.tsx:746-750` documents this and fixes it only there (`openHandoffBrowser`).

**Required behaviour.** On iOS, hide voucher entry and the non-StoreKit trial button (keep both on Android `direct` and web). Show only the current platform's store link. Move the `openHandoffBrowser` approach into `src/lib/openExternal.ts` and use it in `LinkRecovery`, `SignedInAdultInvitation` and your legal links; leave `TeacherSyllabus` to the lead.

**Tests.** Jest with Platform `ios`: no voucher field, no trial button, no "Google Play" text. Jest: `LinkRecovery` open-on-web uses the helper with a `browserPackage` on Android.

### B10 · RT-36 · P1 · The learner error screen is adult text with a Retry that loops

**Evidence.** The learner screen boundary (`LearnerAppLayout.tsx:31`) reuses the adult `ErrorFallback` (`ErrorBoundary.tsx:72-94`). Its only button re-renders the same tree (`:51`, `:83`), so a deterministic error loops. There is no Home action, and the copy promises "your work is saved as you go" whether or not that is true.

**Required behaviour.** A learner variant: a picture, a read-aloud button, a large "Back to Today" that calls `setScreen("home")`, and "Ask a grown-up". Drop the unconditional "saved" claim from both variants.

**Tests.** Jest: render the learner boundary with a throwing child; "Back to Today" navigates home; no "saved" text.

## Phase 3: accessibility and design (P1)

### B11 · RT-28 · P1 · VoiceOver hears nothing for lesson feedback

**Evidence.** Status updates use `accessibilityLiveRegion`, which iOS ignores; the correct and try-again banners are live regions only (`lessonShell.tsx:1642`, `:1652`). Only the agent status line announces on iOS (`lessonShell.tsx:1814-1816`). Nothing moves focus when the step changes.

**Required behaviour.** A `useAnnounce(text, key)` hook: live region on Android, `AccessibilityInfo.announceForAccessibility` on iOS. Apply it to the feedback banners and the session and offline chips. On a step change, move accessibility focus to the step prompt.

**Tests.** Jest with Platform `ios`: flipping the phase to right or wrong calls `announceForAccessibility` once.

### B12 · RT-29 · P1 · Read-aloud uses the device voice, not the app language

**Evidence.** `speak()` (`speak.ts:33-49`) sets `language` only when a caller passes one, and almost no caller does (lesson auto read-aloud through `useLessonSession`, the K stage, switch-scan labels, the LearnerHome greeting). Device impact is inferred.

**Required behaviour.** The locale provider sets a module-level speech locale; `speak` defaults `language` to it (BCP-47). When no voice exists for that language, show the existing `VoiceUnavailableNotice` instead of reading in the wrong voice.

**Tests.** Jest with mocked `expo-speech`: under locale `ar`, `speak("x")` passes an Arabic language tag; an explicit `lang` still wins.

### B13 · RT-31, RT-32, RT-33 · P1 · Small targets, unreadable amber text, unreachable controls for switch users

**Evidence.**
- RT-31: `BackToHome` is about 36 pt (`LearnerBits.tsx:28-29`); domain-task "Check" buttons about 35 pt and `btnSm` about 29 pt (`lessonShellDomainSurfaces.tsx:631`, `:633`); LessonChat close 34×34 (`LessonChat.tsx:291`); support-sheet close 40×40 (`lessonShellW2.tsx:1009`); stage theme dots 22×22 and read-aloud 40×40 (`StageSceneNative.tsx:811`, `:805`); switch-scan bar buttons about 38 pt (`SwitchScan.tsx:292`, `:294`). Only 15 of 241 files with pressables read `a11y.hitTarget`.
- RT-32: the early-tier accent `#FFB700` is used as text colour (for example `LearnerBits.tsx:22`, `Play.tsx:173-193`, the NavRail active label in `navchrome.tsx:277`) at about 1.7:1 on the learner background. The tier defaults to "early" for every learner (`learnerProfile.tsx:97`, `:106`); `tierForGrade()` (`tierTheme.ts:126`) is never called.
- RT-33: no `ScanTarget` in `kindergarten/KLessonStepNative.tsx`, `KStageNative.tsx`, `navchrome.tsx`, `today/*`, `lessonShellDomainSurfaces.tsx`, `ReviewCheck.tsx`, `EntryCheck.tsx`, `Tutors.tsx`. `NavGuardDialog` (`NavChromeBits.tsx:47`) has no `ScanModalScope`. The scan bar ignores the bottom inset (`SwitchScan.tsx:287`).

**Required behaviour.** A `minTarget(a11y)` helper returning `Math.max(TARGET.min, a11y.hitTarget)`, applied to the listed controls (with `hitSlop` where the visual must stay small). An `accentInk` per tier with at least 4.5:1 contrast for text; keep `#FFB700` for fills and stars; switch the text uses in your files to `accentInk`. Seed the tier from the learner's grade band. Add `ScanTarget` and `ScanModalScope` where listed and offset the scan bar by the bottom inset. Devin fixes the same issues in `TutorStage.tsx` and `LearnerHeader.tsx`; the lead applies `accentInk` in `Calm.tsx` and `Quizzes.tsx` after merge.

**Tests.** A pressable-size rule in `scripts/audit-design-tokens.mjs` (flag width, height or minHeight under 44 with no `hitSlop` in learner files) that passes on your branch. Extend `packages/brand` contrast tests for accent-as-text pairs. Jest: `LearnerProfileProvider` picks the tier from `gradeBand`; with scanning on, `KLessonStepNative` and the learner tab bar register scan targets.

### B14 · RT-37 · P1 · The keyboard covers the tutor chat input on iPhone (inferred, needs device)

**Evidence.** The phone `LessonChat` is a bottom sheet Modal (`LessonChat.tsx:225`, `:270-273`) with its input at the bottom (`:189`) and no keyboard avoidance; a Modal is outside the root `KeyboardProvider`.

**Required behaviour.** Use `KeyboardAvoidingView` (`behavior="padding"` on iOS) or `KeyboardStickyView` from `react-native-keyboard-controller` (already installed) inside the sheet.

**Tests.** Jest: the sheet renders its input inside the keyboard-aware wrapper. List the device check for the lead.

## Phase 4: staff surfaces (P1)

### B15 · RT-38 · P1 · The teacher "Review queue" menu row is labelled "Unavailable" and opens a dead screen

**Evidence.** `packages/nav-registry/src/registry.ts:312-313` declares `nativeLabelKey: "mobile.nav.reviewQueue"`, which does not exist in `apps/web/messages/en.json`; production renders the missing key as the "Unavailable" recovery copy. The row navigates to `web-handoff` with no intent (`src/nav.ts:39`, `navchrome.tsx`), so `WebHandoff.tsx:110-114` resolves an empty path, shows "unavailable" (`:207`) and disables Open (`:223`). `registry.test.ts:33` only checks keys are truthy.

**Required behaviour.** Add `mobile.nav.reviewQueue` to all 10 catalogs. Registry rows whose `mobileScreen` is `web-handoff` pass `{ canonicalPath: destination.route }` as their intent. Make the registry test assert that every `nativeLabelKey` resolves in `en.json`.

**Tests.** The registry test above; a `WebHandoff` null-intent case.

### B16 · RT-39 · P1 · "View work" shows the wrong learner's work to teachers and therapists

**Evidence.** `LearnerWork.tsx:26-27` reads the learner from `useGuardianLearners()`, which for non-caregivers lists the adult's own children (`LearnerPicker.tsx:83-86`). It never reads the learner the teacher or therapist opened (`LearnerDetail.tsx:192`, `:964`). `destinationContracts.ts:427-432` declares `consumes: ["learnerId"]`, but its evidence string (`"useApp("`) passes without the id being read.

**Required behaviour.** For teacher and therapist roles, use `intent.params.learnerId ?? detail` and call `getScratchPadHistory(id)` directly. Keep the current behaviour for parent and caregiver. Tighten the contract evidence to the code that reads the id.

**Tests.** Jest `LearnerWork.test.tsx`: teacher role with `detail` set calls `getScratchPadHistory` with that id.

### B17 · RT-40 · P1 · Caregivers are told "Not shared" while data loads or after an error

**Evidence.** `LearnerPicker.tsx:123-125` does not count the effective-permissions read as loading; `permitted` is false while that read is pending or failed (`:140-144`). `ScopeGate` (`:249-257`) then shows "Not shared". A failed grant list leaves the screen blank (`noAccess` needs a successful read).

**Required behaviour.** Expose the effective-permission and grant read states. `ScopeGate` shows loading while pending, an unavailable notice with Retry on error, and "Not shared" only after a successful read without the permission.

**Tests.** Jest `ScopeGate.test.tsx`: effective loading, effective error, grants error, success without permission.

### B18 · RT-41 (screens) and RT-42 · P1 · Staff work is unguarded and teachers are misled about assignments

**Evidence.**
- RT-41: `TherapistNotes.tsx:98` keeps drafts in component state with no `useUnsavedChanges`; the same for `TherapistSessions`, `CaregiverTasks` (observation draft) and `ProvisionLearner`. Devin is making guards fire on tab taps, sign-out and role switch.
- RT-42: grade assignments and their notes in `TeacherAssignments.tsx` are read only by the parent gradebook; the learner never sees them. Learner-visible assignment creation exists only on the web (D4).

**Required behaviour.** Register `useUnsavedChanges` in those four screens while a draft is non-empty. In `TeacherAssignments`, label grade records "Gradebook record (not sent to the student)" and notes "Visible to the family".

**Tests.** Jest per screen: a non-empty draft registers a guard; the labels render.

## Phase 5: P2 (only after phases 1 to 4)

Take these in order; one commit each; skip any that would take more than a short change and list it in your report.

1. `EXPO_PUBLIC_ENV=production` in the `production` and `production-focus-future` profiles of `eas.json` (RT-46). Before you add it, list every reader (`RecoveryCard.tsx:121`, `PlanStep.tsx:256`, `SchoolStep.tsx:795`, `buildInfo.ts:73`, `TherapistNotes.tsx:192`, `Settings.tsx:555`) in your report with the behaviour change for each. The lead also adds it to the OTA publish step.
2. Delete-account note for store subscribers (`Settings.tsx:569-640`) (RT-47).
3. Neutral iOS wording for web-managed subscriptions (`Billing.tsx:868`, `:1245`) (RT-48).
4. `LearningStudioHost.tsx:111-129`, `:889` hard-coded English labels, reached by the offline reserve lesson (`StudioSequence.tsx:137-139` forces `enabled`) (RT-49).
5. Staff confirmations: quiz question delete and unpublish (`TeacherQuizzes.tsx:595`, `:478`), End session (`TeacherTeachLive.tsx:123`), weekly plan withdraw (`TeacherWeekly.tsx:477`), IEP draft discard (`IepCreate.tsx:233-236`), final note (`TherapistNotes.tsx:312-314`), caregiver decline (`AccessScope.tsx:182-188`) (RT-50).
6. Teacher empty Home gets an "Add learner" action (`TeacherHome.tsx:192-193`) (RT-51).
7. Reduce-motion for slide-in modals (`lessonShellW2.tsx:528`, `:736`, `LessonChat.tsx:225`, `today/WhyThisSheet.tsx:52`) and `tablist` roles on the tab bar and rail (RT-52).
8. Learner `LearnerMyWork.tsx:109` no-op row; `ReviewCheck` retry; `EntryCheck` done-card "Back to Today" (RT-53).

## Requests you will probably need to make

- Devin's `LearnerHeader.tsx` and `TutorStage.tsx` for `accentInk` and `minTarget` adoption beyond what Devin's handoff covers.
- The lead for the `TeacherSyllabus.tsx` switch to `openExternal`.
- Decisions D2 (Kids Category), D4 (teacher assignment creation) and D6 (reward model) from `README.md`.

## Definition of done

- Every item you mark closed has a test that fails on base `fbbe8401` and passes on your branch.
- The verification block in `SHARED-BRIEF.md` passes with numbers at or above the baseline, including the new audit rule.
- All new copy exists in all 10 locales; non-English marked unreviewed in your report.
- `report-antigravity.md` is committed and pushed on your branch. No PR.
