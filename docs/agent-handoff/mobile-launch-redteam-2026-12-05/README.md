# Mobile launch red-team review, 2026-12-05

Scope: `apps/mobile` (Expo SDK 54, React Native 0.81) at commit `fbbe8401`, every role, with the learner journeys traced end to end. Claude Code led the review and wrote this report. Two implementation agents get the fixes: Devin (`handoff-devin.md`) and Antigravity (`handoff-antigravity.md`). Both follow `SHARED-BRIEF.md`. The lead's integration plan is `LEAD-INTEGRATION.md`.

## Verdict

**Not ready to launch.** Ten findings block launch. The learner loop has two holes. The completion screen invents a child named "Jordan" and a lesson they never did. A wrong PIN freezes the keypad. The learner profile picker also loses the family after every signed-out restart, and on an iPad a learner cannot sign out at all. On the store side, the paywalls lack the subscription disclosures and there is no privacy policy or terms link anywhere in the production binary. Two release-safety gaps could take the whole app down: a launch-time render error has no working recovery, and the OTA publish step would probably ship a bundle without the production sign-in settings. Two data-integrity bugs change a child's record: Special Needs self-taps raise reading mastery, and reopening a project overwrites the saved work. Special Needs is a core part of the product and stays in the learner menu (D3), so its four practice tabs must reach launch quality, not just lose the mastery bug.

None of these needs a native change. All except RT-45 (a workflow change) can ship in the JS bundle.

## Scope and method

- Five reviews ran in parallel: core learner loop (lead), learner surfaces, parent and store compliance, teacher/caregiver/therapist journeys, and design/accessibility/resilience. The lead re-read the code for every P0 and for each P1 that names a file and line. One P0 (RT-03) was reproduced with a throwaway jest probe.
- Baseline checks at `fbbe8401` all pass (see `SHARED-BRIEF.md`). They pass because they do not assert what a learner sees at completion, after a refused PIN, or on a cold start. RT-44 covers that gap.
- Nothing ran on a device, simulator or staging backend. Findings marked "inferred" depend on device or data behaviour that code reading cannot settle.

## Configuration this review assumes

The production EAS profile (`apps/mobile/eas.json`) sets `EXPO_PUBLIC_AUTH_PROVIDER=dual`, `EXPO_PUBLIC_DISTRIBUTION=play`, `EXPO_PUBLIC_ACTIVATION_V2=false` and leaves `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` and `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` unset. The server flag `AIVO_FEATURE_LEARNER_STAGE_V1` is `"false"` in both base configmaps (`infra/k8s/web/base/feature-flags-configmap.yaml:58`, `infra/k8s/base/enterprise/feature-flags-configmap.yaml:252`), with per-tenant overrides in identity-svc. The `release/completeness` preview turns account entry v2 and activation v2 on (`.github/workflows/mobile-e2e.yml:1394-1398`). Which of these ships is decision D1. The fixes are written to work under both.

## Learner journeys, end to end

| # | Journey | Status at `fbbe8401` | Blocking findings | Maestro coverage |
|---|---|---|---|---|
| 1 | Parent sets up a child, hands over the device, child picks their profile | Broken | RT-02, RT-09, RT-26 | None for first hand-off or sign-in after relaunch |
| 2 | Child signs in with a PIN | Broken after one wrong PIN | RT-03, RT-10 | Happy path only; no wrong-PIN retry |
| 3 | Today, start a lesson, work the steps, finish, go to the next thing | Broken at the end | RT-01, RT-11, RT-12, RT-30 | `learner-lesson-complete.yaml` asserts a testID, not the copy |
| 4 | Take a calm break and return | Works, returns home rather than to the lesson | RT-54 (P2) | None |
| 5 | Homework session | Works; raw errors on failure; last words can be lost | RT-16 | Partial |
| 6 | Take and submit a quiz | Works if never interrupted; answers lost on exit | RT-13 | No flow past "Submit quiz" |
| 7 | My work and projects | Data loss on reopen | RT-05 | None for projects |
| 8 | Rewards and Play | Misleading; coins spent on nothing | RT-15, RT-56 | None |
| 9 | Special Needs practice (Reading, Speech, Focus, Feelings) | Changes the child's mastery record; one fixed reading word; no sound; false "saved" on Speech; an invented book report on Focus; Feelings check-ins no adult can see | RT-04 | None |
| 10 | Downloads and offline | Dead end | RT-18 | None |
| 11 | Learner settings and sign-out | Adult screen on phones; no sign-out on tablets | RT-14, RT-09 | Phone sign-out only |
| 12 | Screen reader, switch, read-aloud, Arabic | Partial | RT-28, RT-29, RT-31, RT-32, RT-33, RT-35 | None |

A child can complete a lesson today, but only on a phone, on the first PIN attempt, with a profile the device happened to remember. Then they land on a screen with someone else's name and no way forward except Back, which starts another lesson.

## Findings register

IDs are stable labels, not ranks. Severity: **P0** blocks launch (store rejection, a child's data changed or lost, a whole journey broken, or a total outage risk). **P1** must be fixed before general availability or has a cheap workaround. **P2** is polish or a latent risk. Lane: D = Devin, A = Antigravity, L = lead.

### P0

| ID | Finding | Evidence (at `fbbe8401`) | Lane |
|---|---|---|---|
| RT-01 | The legacy completion screen shows "Homework complete / Great work, Jordan!" and a fixed recap ("Solved the money word problem"…) to every learner, in all 10 locales | `Complete.tsx:56-59` reads `mobile.learner.complete.title`/`recap`; reached from `TutorStage.tsx:1096`, `:1098` whenever learner stage v1 is off or its fetch fails (`apps/web/src/lib/api/learner-stage.ts:3-10`) | D |
| RT-02 | The signed-out profile picker is empty for a new family and after every cold start on a device that was not paired | Family memory is written only at sign-in (`AppContext.tsx:786`, `:819`); `resolveLaunchFamily` returns null without a paired key (`familyDevice.ts:146-149`), which only the hidden `AccountSecurity` writes; `Login.tsx:154-162` then skips `loadDeviceFamily()` | D |
| RT-03 | After a refused PIN the keypad ignores input; the delete key shows a menu icon | `PinPad.tsx:22-27` never clears in fixed-length mode; `:47-49` uses `Icon name="more"` (`icons.tsx:28`); reproduced with a jest probe | D |
| RT-04 | Special Needs practice is not launch quality. Each "Got it" self-tap adds 4% reading mastery and publishes `MASTERY_UPDATED`; every learner gets the same word ("ship") and never hears it; Speech says "saved" when nothing is saved; Focus invents a "Book report, due Friday" plan for every learner; Feelings check-ins are stored but no screen shows them to an adult | `apps/web/src/server/services/special-needs/service.ts:48-66`, `:149-185`, `:213-218`; `SpecialNeeds.tsx:65`, `:81`, `:89`, `:121`; web panel `SpecialNeedsExperience.tsx:132-152` already respects `scoringAvailable` | D |
| RT-05 | Reopening a project shows a blank editor; saving writes the blank over the child's work | `LearnerProjectWorkspace.tsx:74-91` | D |
| RT-06 | Paywalls have no auto-renew statement, no Terms of Use or Privacy link, "card" wording on store rails, and a catalog price that can differ from the store price | `Billing.tsx:182-192`, `:1056`; `PlanStep.tsx:592`, `:594` | A |
| RT-07 | No Privacy Policy or Terms link anywhere in the production binary | Policy URLs exist only in flag-off `ActivationWelcome.tsx:17`, `:39` and `AccountEntry.tsx:238` | A |
| RT-08 | A render error during launch hides the error card under the splash screen; Retry never resets the boundary; expo-updates never rolls back because the error is caught | `App.tsx:1198-1215`; `LaunchCoordinator.tsx:38-48` | A |
| RT-09 | On tablet widths (every iPad in portrait except the mini) a learner has no sign-out, so a shared iPad cannot switch children | `LearnerHeader.tsx:49`, `:132`; `App.tsx:642`; registry maps learner settings to `LearnerSetup` (`packages/nav-registry/src/registry.ts:116`), which has no sign-out; `app.json` `supportsTablet: true` | D |
| RT-45 | The OTA publish step sets only `EXPO_PUBLIC_API_URL`. Expo documents that `eas update` does not read the `env` block of an `eas.json` build profile, and the repo has no `.env`. An OTA from this workflow would likely bundle `authProviderMode() = "legacy"` (no Clerk), no Clerk key and no SMS flag. Installed apps would lose Clerk sign-in. Confirm whether an EAS environment on expo.dev supplies these values (D7) | `.github/workflows/mobile.yml:494-508`; `src/authProvider.ts:30-33`; `apps/mobile/eas.json` `production.env` | L |

### P1

| ID | Finding | Evidence | Lane |
|---|---|---|---|
| RT-10 | PIN errors are hard-coded English in production | `auth.ts:785-789`; `Login.tsx:183` | D |
| RT-11 | Legacy completion has no Done; Back re-enters the stage and prepares a new lesson | `Complete.tsx:118-119`; `useLessonSession.ts:2072` | D |
| RT-12 | Back mid-lesson leaves with no confirm or pause; guards run only in `goBack`, never on tab, drawer, sign-out or role switch | `AppContext.tsx:504-529`; no `registerNavGuard` in `TutorStage.tsx` | D |
| RT-13 | Quiz answers live only in memory; no review, no idempotency key | `Quizzes.tsx:161`, `:188-208` | D |
| RT-14 | The learner drawer opens adult Settings (email, marketing, sessions); "Change password" dead-ends | `LearnerHeader.tsx:29`; `App.tsx:305`; `Settings.tsx:373` | D, A |
| RT-15 | Play shop: coins spent on items never shown; free items unclaimable; owned items fail; sibling XP leaderboard and streak | `Play.tsx:46-192` | A |
| RT-16 | Homework shows raw service errors and support codes; the draft debounce is dropped on unmount | `HomeworkSession.tsx:396-404`, `:617-657`, `:930`; `HomeworkSolutionRevealNative.tsx:175` | A |
| RT-17 | Learner Surfaces shows an API path with the learner's id and engineering copy; "draw" modes are text fields | `LearnerSurfaces.tsx:70`, `:84`, `:130` | A |
| RT-18 | Downloads has no Open action, "Try again" on ready packages, raw bytes, English strings | `LearnerDownloads.tsx:288-338` | A |
| RT-19 | Enrichment tasks hand off to a staff-only WebHandoff that dead-ends and shows the learner id (inferred) | `routeParity.ts:91-94`; `packages/stage-runtime/src/learner/today.ts:66-67` | A |
| RT-20 | Push de-registration goes out without a token after sign-out; learners register push tokens | `AppContext.tsx:872-873`; `push.ts:133-143`; `App.tsx:974` | D |
| RT-21 | Learner Help, "Open on web" and classroom links leave the app with no grown-up check (P0 if D2 is yes) | `TodayTasks.tsx:65`; `LinkRecovery.tsx:57`; `LearnerMyWork.tsx:368`, `:373`; `ClassworkItem.tsx:112`, `:166` | A |
| RT-22 | iOS shows sponsor voucher entry and a non-StoreKit free trial (3.1.1 risk) | `Billing.tsx:1005`, `:1256`; `PlanStep.tsx:585` | A |
| RT-23 | iOS shows a Google Play link | `LearnerDeletion.tsx:40-41` | A |
| RT-24 | "Open on web" and invitation fallbacks bounce back into the app through its own App Links (inferred) | `LinkRecovery.tsx:57`; `SignedInAdultInvitation.tsx:185`; `TeacherSyllabus.tsx:746-750` | A |
| RT-25 | The Android merged manifest likely declares a media foreground service, a boot receiver and a device-admin receiver that the release docs say do not exist (inferred) | `expo-audio` and `expo-notifications` manifests; `modules/lesson-lock`; `docs/mobile-app/20-android-16-readiness.md:129` | L |
| RT-26 | A learner PIN can be set only at the last onboarding station; no set or reset elsewhere in production | `Onboarding.tsx:625`; `GuardianPinReset.tsx:36` behind `AccountSecurity` | D |
| RT-27 | Tokens are refreshed only on return to the foreground; a 401 is never refreshed and retried | `AppContext.tsx:715-742`; `apps/web/src/lib/api/wire/transport.ts` | D |
| RT-28 | VoiceOver hears no lesson feedback (live regions are Android-only) | `lessonShell.tsx:1642`, `:1652` | A |
| RT-29 | Read-aloud ignores the app language | `speak.ts:33-49` | A |
| RT-30 | Lesson error copy and two surface labels are hard-coded English | `TutorStage.tsx:1737-1771`; `TutorSurfaceRenderer.tsx:77-78` | D |
| RT-31 | Core learner controls are 22 to 42 pt and ignore the learner's own target size | `LearnerBits.tsx:28-29`; `lessonShellDomainSurfaces.tsx:631`, `:633`; `TutorStage.tsx:1778`; others in the Antigravity handoff | A, D |
| RT-32 | Amber accent used as text at about 1.7:1; every learner gets the youngest theme | `tierTheme.ts:39`, `:67`, `:126`; `learnerProfile.tsx:97`, `:106` | A, L |
| RT-33 | The in-app switch scanner cannot reach the K lesson, tab bar, Today, domain tasks or two modals | Files listed in the Antigravity handoff, B13 | A, D |
| RT-34 | Phones in landscape get tablet chrome; side insets ignored (inferred on device) | `App.tsx:642`, `:1101`; `theme.ts:130` | D |
| RT-35 | Text arrows (`←`, `→`) do not mirror in Arabic on 26 learner controls | `LearnerBits.tsx:22`, `Calm.tsx:182`, `Quizzes.tsx:132`, and others | L |
| RT-36 | The learner error screen is adult text whose only button repeats the crash | `LearnerAppLayout.tsx:31`; `ErrorBoundary.tsx:72-94` | A |
| RT-37 | The keyboard covers the tutor chat input on iPhone (inferred) | `LessonChat.tsx:189`, `:225`, `:270-273` | A |
| RT-38 | Teacher "Review queue" menu row reads "Unavailable" and opens a disabled handoff | `registry.ts:312-313`; `WebHandoff.tsx:110-114`, `:207`, `:223` | A |
| RT-39 | "View work" ignores the learner a teacher or therapist opened | `LearnerWork.tsx:26-27` | A |
| RT-40 | Caregivers see "Not shared" while data loads or after an error | `LearnerPicker.tsx:123-144`, `:249-257` | A |
| RT-41 | Therapist notes and other staff drafts are lost on tab, sign-out or role switch | `TherapistNotes.tsx:98`; `AppContext.tsx:498-500`, `:919` | D, A |
| RT-42 | Teachers cannot create learner-visible assignments on mobile, and gradebook notes reach the family, not the learner | `adaptiveAssignments.tsx:8-9`; `TeacherAssignments.tsx:575` | A, D4 |
| RT-43 | Mobile sign-up may hand off to the web when Clerk bot protection fires (inferred) | `ClerkAuth.tsx:369`, `:524`; `clerkErrors.ts:27-30` | L |
| RT-44 | Release-critical tests assert testIDs, not what the learner reads | `Complete.test.tsx`; `learner-lesson-complete.yaml:449` | L |

### P2

| ID | Finding | Lane |
|---|---|---|
| RT-46 | "Copy diagnostics" and backend SHAs visible in production: `EXPO_PUBLIC_ENV` is never set (`Settings.tsx:555`) | A, L |
| RT-47 | Delete-account card does not tell store subscribers to cancel in the store (`Settings.tsx:569-640`) | A |
| RT-48 | iOS users with a web subscription are told to change plan on the website (`Billing.tsx:868`, `:1245`) | A |
| RT-49 | Offline reserve lesson shows hard-coded English studio labels (`LearningStudioHost.tsx:111-129`, `:889`) | A |
| RT-50 | One-tap destructive staff actions (quiz delete and unpublish, end session, withdraw plan, discard IEP draft, file final note, decline access) | A |
| RT-51 | Teacher with no class has no next action on Home | A |
| RT-52 | Slide-in modals ignore reduce motion; tab bar and rail lack `tablist` | A |
| RT-53 | Silent no-ops: My work row, ReviewCheck without retry, EntryCheck done without next step; failed homework uploads disappear | A |
| RT-54 | Calm opened from a lesson offers only "Return home" (`Calm.tsx:163-170`) | D |
| RT-55 | Completion error testIDs carry SQL state and column (`TutorStage.tsx:1023-1028`) | D |
| RT-56 | Two reward systems: completion shows engagement XP and badges, Rewards shows recognition (D6) | D6 |
| RT-57 | Badges, Gradebook and Path have no in-app entry; legacy Classwork has no exit | L |
| RT-58 | Homework "Open original" sends a `file://` URI to `Linking` with no error handling; raw enums in recent lessons | L |
| RT-59 | Hard-coded English accessibility labels in Quizzes (`Quizzes.tsx:263`); LearnerVoice creates a goal per tap | D |
| RT-60 | Kindergarten lesson shows a blank screen for up to about 30 s on a stalled network (`TutorStage.tsx:1877`) | L |
| RT-61 | 328 of 543 learner font sizes below the 16 pt learner token; fixed-height text containers clip at large text; `badgeInk` and `successInk` pairs at about 3.8:1 | L |
| RT-62 | Staff polish: silent role-switch failure, caregiver Settings row opens Resources, AccessScope shows one learner and raw keys, staff see parent-only tabs, deep-link-only staff screens, no resend for failed guardian invite | L |
| RT-63 | Dead demo catalog keys with placeholder names (`mobile.avatarName.*`, `mobile.learner.home.greeting`, `mobile.invite.*`) | L |
| RT-64 | `audit:copy` misses English in `.ts` files, object literals and accessibility props | L |

## Decisions for humans

| ID | Decision | Why it matters |
|---|---|---|
| D1 | Which configuration ships: account entry v2, activation v2, unified studio, and the per-tenant learner stage v1 flag | Turning learner stage v1 on hides RT-01 for that tenant, but the fallback still runs whenever the flag fetch fails, so RT-01 must be fixed either way. Entry v2 changes PIN pad mode and the paired-device path in RT-02. |
| D2 | Apple Kids Category and Google Designed for Families: yes or no (`docs/release/store-submission-checklist.md`, still pending) | Yes makes RT-21 a P0 and needs parental gates on every link out and every purchase. |
| D3 | **Decided 2026-12-05: keep Special Needs in the learner menu and fix it to launch quality.** | It is a core part of the product. RT-04 now covers all four tabs, the server and an adult view of Feelings check-ins. |
| D9 | Who writes and signs off the Reading sequence and Speech targets (a reading specialist and a speech-language pathologist) | Devin will ship a short ordered sequence marked "needs specialist review". It must be reviewed before launch because it is intervention content for children with diagnosed needs. |
| D4 | Build learner-visible assignment creation on mobile, or label the gap and hand off to the web | RT-42. |
| D5 | Re-answer the age-rating and app-privacy questionnaires | The checklist says "Unrestricted web access = NO" and that the in-app browser only opens Clerk sign-in. `WebHandoff`, `TeacherSyllabus` and `SignedInAdultInvitation` now open web pages too. The review account is learner "Alex Review", who will see RT-01. |
| D6 | One reward model for learners: recognition only, or engagement XP and the shop as well | RT-15, RT-56. |
| D7 | Where OTA bundles get their production `EXPO_PUBLIC_*` values, and whether any production OTA has already been published from `mobile.yml` | RT-45. If one was published, installed apps may already be running without Clerk. |
| D8 | Whether the Lesson Lock device-admin receiver belongs in the Play build | RT-25; removing it is a native change and needs a store build. |

## Checked and fine

- The scenario toggle is `__DEV__`-gated (`navchrome.tsx:157`). Learner token refresh on foreground, learner sign-out on phones, and the locked-tutor "ask a grown-up" flow (no price shown) are sound. `LearnerHome` and `TodayGate` fallbacks hold.
- iOS uses StoreKit and never external checkout (`src/lib/distribution.ts`); Android defaults to the Play rail. Restore purchases is present. Account deletion calls a real API. Sign in with Apple is offered. No ad or analytics SDKs. iOS purpose strings are set. Focus is gated off in production.
- Staff data stays with the right adult: care-team membership is parent-only (`services/family-svc/src/routes/collaboration.ts`), the activity feed returns 403 to anyone but the parent, caregiver rosters come only from accepted grants, and sign-out and role switch clear navigation, caches and pending links. Every teacher, therapist and caregiver nav id resolves to a real screen except the review queue (RT-38). Teacher quizzes work end to end.
- RTL plumbing, icon mirroring and the Android locale restart work. All nine non-English catalogs have every English key. Every looping animation checks reduce motion. No unlabelled icon-only learner buttons. Tab bar roles and selected states are correct. Android back and predictive back are handled. Fatal errors still reach expo-updates (only caught ones do not, RT-08).

## What this review did not do

No device, simulator or staging runs; no Maestro runs; no merged Android manifest. Every "inferred" item needs one of those before it is closed. Non-English copy added by the agents will be machine translation and needs native review before launch.
