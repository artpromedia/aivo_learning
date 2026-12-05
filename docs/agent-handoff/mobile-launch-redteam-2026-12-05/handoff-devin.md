# Handoff: Devin, lane A (learner loop, sign-in, learner data integrity)

You are one of two implementation agents. Claude Code is the lead and integrates your branch with Antigravity's. Read `SHARED-BRIEF.md` in this folder first; its rules override anything here. The findings, evidence and severity model are in `README.md` in this folder.

- **Branch:** `devin/mobile-launch-rt-learner-loop`
- **Base:** `origin/ccr-20a508a2-wsuxzw` at the commit that adds this folder
- **Do not:** open a PR, dispatch or re-run any workflow, run `eas`, push anywhere but your branch.

## Why this lane matters

A child on the production build today can finish a lesson and be congratulated as "Jordan" with a recap of a money problem they never did. They can lose access to their profile picker every time the app restarts while signed out. A mistyped PIN freezes the keypad. These are the first things an App Store reviewer and a new family will see. Fix them so the learner loop is complete and honest from the picker to the next lesson.

## Your file lane

You own these files. Change nothing outside them except tests, the catalog namespaces listed, and the Maestro flows you add.

- `apps/mobile/App.tsx`: the `LearnerApp` and `Shell` functions only. Antigravity owns the root `App` render (the `LaunchCoordinator`/`ErrorBoundary` block near line 1198). The lead owns `AdultApp`.
- `apps/mobile/src/AppContext.tsx`, `src/auth.ts`, `src/familyDevice.ts`, `src/push.ts`
- `apps/mobile/src/theme.ts`: `useResponsive` only (RT-34)
- `apps/mobile/src/screens/Login.tsx`, `PinGate.tsx`, `Onboarding.tsx`, `LearnerDetail.tsx`, `LearnerSetup.tsx`, `Complete.tsx`, `TutorStage.tsx`, `Calm.tsx`, `Quizzes.tsx`, `SpecialNeeds.tsx`, `LearnerProjectWorkspace.tsx`, `GuardianPinReset.tsx`
- `apps/mobile/src/components/PinPad.tsx`, `LearnerHeader.tsx`, `TutorSurfaceRenderer.tsx`, `lessonShell.tsx` (`CompleteCard` only; Antigravity edits the feedback banners in the same file), `apps/mobile/src/icons.tsx` (add glyphs only)
- `apps/mobile/src/lib/lastLessonRewards.ts`, `src/navigation/navState.ts` (only if a guard change needs it)
- `apps/web/src/lib/api/wire/transport.ts` and `base.ts` (RT-27 only; the web app shares them, so the change must be opt-in and leave web behaviour unchanged)
- `apps/web/src/server/services/special-needs/**` (service, a new sequence data file, tests), `apps/web/src/app/api/learn/special-needs/[learnerId]/route.ts`, `apps/web/src/components/learner/SpecialNeedsExperience.tsx` (only to keep it working with the code-based response), and the `SpecialNeedsData` types in `apps/web/src/lib/contracts/types.ts`
- Catalog namespaces (all 10 locale files): `mobile.learner.complete`, `mobile.pages.pinGate`, `mobile.components.pinPad`, `mobile.pages.login`, `mobile.accountEntry` (read-only reuse is fine), `mobile.pages.onboarding`, `mobile.pages.specialNeeds`, `learner.specialNeeds`, `learner.lesson`, the quiz namespace `Quizzes.tsx` already uses, the projects namespace `LearnerProjectWorkspace.tsx` already uses
- New Maestro flows under `apps/mobile/.maestro/flows/` named in the findings

Antigravity owns `Settings.tsx`, `Billing.tsx`, `ClerkAuth.tsx`, `LinkRecovery.tsx`, `LearnerMyWork.tsx`, `ClassworkItem.tsx`, `TodayTasks.tsx`, `HomeworkSession.tsx`, `LearnerDownloads.tsx`, `LearnerSurfaces.tsx`, `Play.tsx`, `WebHandoff.tsx`, `ErrorBoundary.tsx`, `src/launch/**`, `speak.ts`, `navchrome.tsx`, `LearnerBits.tsx`, the staff screens and the design-system files. If you need a change there, write it under "Requests for the lead". Text arrows (`←`, `→`) in your files are left for the lead's RT-35 sweep; do not convert them.

## Production configuration you are fixing for

`apps/mobile/eas.json` profile `production`: `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` unset (so `accountEntryEnabled()` is false), `EXPO_PUBLIC_ACTIVATION_V2=false`, `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` unset, `EXPO_PUBLIC_AUTH_PROVIDER=dual`. Server flag `AIVO_FEATURE_LEARNER_STAGE_V1` is `"false"` in both base configmaps, so most learners get the legacy completion path. Every fix must work with these values **and** with the `release/completeness` preview values (`EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true`, `EXPO_PUBLIC_ACTIVATION_V2=true`), because the launch configuration is still a human decision (README, decision D1).

## Work items, in priority order

### A1 · RT-01 · P0 · The completion screen invents a child and a lesson

**Evidence.** `Complete.tsx:56-59` reads `t.raw("recap")` and `t("title")`. In every locale, `apps/web/messages/*.json` key `mobile.learner.complete.title` is "Homework complete\nGreat work, Jordan!" and `recap` is a fixed list ("Solved the money word problem", "Used a number line", "Asked for a hint when needed"). The screen is reached from `TutorStage.tsx:1096` and `:1098` (`setScreen("complete")`) whenever `getLearnerStageEnabled()` is false, which is the production default and also the fallback on any fetch error (`apps/web/src/lib/api/learner-stage.ts:3-10`). `Complete.test.tsx` checks only for emoji. `learner-lesson-complete.yaml:449` checks only the testID.

**Required behaviour.**
- The title uses the learner's real first name (or no name, never a placeholder) and says "lesson" for a lesson and "homework" only for homework mode.
- The recap is built from the real session: the `SessionSummary` that `CompleteCard` already receives (stars, minutes, hints, breaks, scored/independent evidence) and the lesson goal if the session has one. If nothing real is available, show no recap card rather than invented lines.
- Carry what the screen needs through the route (extend `rememberLessonRewards`/`lastLessonRewards` or the navigation intent with the summary, session mode and learner name). Do not refetch.
- Delete the `title` and `recap` keys from all 10 locales and add neutral keys (for example `titleLesson`, `titleHomework` with a `{name}` parameter, and a no-name variant).

**Tests.** Jest: render `Complete` with a summary and assert no "Jordan", no "money", the real name, and lesson wording; render with homework mode and assert homework wording; render with no summary and assert no recap card. Extend `.maestro/flows/learner-lesson-complete.yaml` to assert the seeded learner's name (`${MAESTRO_LEARNER_NAME}`) and assert `Jordan` is not visible.

### A2 · RT-03 · P0 · A wrong PIN freezes the keypad

**Evidence.** `PinPad.tsx:22-27`: in fixed-length mode (production) the pad calls `onComplete` after four digits and never clears, and `press` ignores input once full. The delete key renders `Icon name="more"` (`PinPad.tsx:47-49`), which is a three-line menu glyph (`icons.tsx:28`). The lead reproduced this with a jest probe: after a refused PIN, four more key presses produced no second `onComplete` and the dots stayed full. The same pad sets the PIN in onboarding (`Onboarding.tsx:616-640`) with no confirmation entry.

**Required behaviour.**
- After `onComplete` settles (success or failure) the pad clears in both modes. Await the callback the way the variable branch already does; guard against double submit.
- On a refused PIN the dots shake or flash and the error is announced (`accessibilityLiveRegion` or `AccessibilityInfo.announceForAccessibility`).
- The delete key shows a backspace glyph (add `backspace` to `icons.tsx`) and keeps its localized label.
- Onboarding PIN creation asks for the PIN twice and refuses a mismatch with child-free adult copy.

**Tests.** Jest for `PinPad`: refused PIN then a second full entry calls `onComplete` twice with the two PINs; delete key uses the backspace icon. Jest for the onboarding PIN step: mismatch blocks `setLearnerPin`. Maestro: `learner-pin-wrong-then-right.yaml` (wrong PIN, error visible, correct PIN, Today visible).

### A3 · RT-09 · P0 · On an iPad, a learner can never sign out

**Evidence.** `LearnerHeader.tsx:49` hides the menu button when `tablet` is true, and that menu holds the only learner sign-out (`LearnerHeader.tsx:132`, testID `learner-sign-out`). `tablet` is `width >= 820` (`App.tsx:642`, `theme.ts:130`), which covers every current iPad in portrait except the mini. On tablets the learner rail's settings entry opens `LearnerSetup` (`packages/nav-registry/src/registry.ts:116`, `mobileScreen: "setup"`), which has no sign-out. Profiles with no navigation (pre-symbolic, non-verbal) get no rail either (`LearnerAppLayout.tsx:62`). `app.json` sets `supportsTablet: true`, so App Review can test on an iPad.

**Required behaviour.** A learner can sign out on every width and every profile. Keep the header menu (or an equivalent avatar menu) on tablets, and add a sign-out row to `LearnerSetup`. For profiles with no navigation, keep one adult-reachable exit (for example a long-press on the avatar that asks for the grown-up check the PIN flow already uses); describe your choice in the report. Do not add a sign-out a toddler can hit by accident.

**Tests.** Jest: render the learner shell at 1024×768 and find `learner-sign-out`; render `LearnerSetup` and find its sign-out. Maestro: add a tablet-width assertion to an existing learner sign-out flow if one exists, otherwise note the gap.

### A4 · RT-10 and RT-30 · P1 · Learners see English error text in every locale

**Evidence.**
- `auth.ts:785-789` builds English PIN messages ("That PIN didn't match — try again.", "Too many tries…", "No PIN set yet…"); the network errors at `auth.ts:684`, `:753`, `:779` and `:911` are English too. `Login.tsx:183` shows `r.message` whenever `accountEntryEnabled()` is false, which is the production value.
- `learnerSafeSessionErrorCopy` (`TutorStage.tsx:1737-1771`) returns four English title/body pairs, shown at `:826-828` and `:1369`.
- `TutorSurfaceRenderer.tsx:77-78` falls back to the English labels `"Yes"` and `"Not yet"`.

**Required behaviour.** Always map `r.status` to the existing `mobile.accountEntry` keys (`pinWrong`, `pinLocked`, `pinLockedUntil`, `pinMissing`, `pinOffline`, `pinRetry`), in both flag states. Keep `auth.ts` messages for logs only, or remove them. Move the TutorStage copy to `learner.lesson.session.safe.*` keys (return keys from the function and translate at the call site) and the two surface labels to catalog keys.

**Tests.** Jest on `Login` (or the extracted mapper) for 401, 404, 429 with and without `retryAfterSeconds`, and a network error, in both flag states, rendered under `es`. Jest on the TutorStage safe-error card under `es` asserting no English title.

### A5 · RT-02 · P0 · The learner picker forgets the family

**Evidence (two defects, one symptom).**
1. Family memory is written only at sign-in (`AppContext.tsx:786`, `:819`). A new parent signs in before creating a child, so the stored roster is empty. `Onboarding.tsx:425-428` finishes without refreshing it. Any child added later is missing too.
2. On any signed-out cold start, `App.tsx:1071` passes `initialFamily={hasSignedIn.current ? undefined : family}` where `family` comes from `resolveLaunchFamily()`, which returns `null` when no paired-parent key exists (`familyDevice.ts:146-149`). That key is written only by `pairFamilyDevice`, reachable only from `AccountSecurity`, which renders only when `accountEntryEnabled()` (`Settings.tsx:381`). With `initialFamily === null`, `Login.tsx:154-162` skips `loadDeviceFamily()`. The picker shows "Ask a grown-up to sign in on this device first" even though SecureStore holds the family.

**Required behaviour.**
- Refresh the remembered family (`rememberDeviceFamily(parentId)`) after a learner is created, after a PIN is set or reset, after a learner is deleted, and whenever the parent home reads the roster successfully. Also refresh on a parent session restore at cold start.
- When the device is not paired, the signed-out picker falls back to the remembered family (`loadDeviceFamily()`). Keep the paired-device behaviour for account-entry v2 exactly as it is.
- After the onboarding PIN step, offer a "Hand the device to {name}" action that opens `PinGate` for that learner (reuse the LearnerDetail PIN hand-off at `LearnerDetail.tsx:907-941`), alongside "Back to home".

**Tests.** Jest: picker shows a child created after sign-in (mock roster empty at sign-in, populated after create). Jest: `Shell`/`Login` with no paired key and a stored family renders the profile tiles on cold start. Maestro: `parent-first-run-handoff.yaml` (fresh account, onboarding to PIN, hand off, Today) and `learner-signin-after-relaunch.yaml` (parent signs in and out, `stopApp`, `launchApp` without `clearState`, learner tile visible). Existing helpers always `clearState`; do not change them, add new ones.

### A6 · RT-26 · P1 · No way to set or reset a PIN outside the last onboarding station

**Evidence.** `setLearnerPin` is called only at `Onboarding.tsx:625` and `GuardianPinReset.tsx:36`; `GuardianPinReset` renders only inside `AccountSecurity`, which production hides. Onboarding exits before the PIN station on "Save for later", unsupported grade bank, unavailable, or declined consent (`Onboarding.tsx:402`, `Baseline.tsx:341-351`).

**Required behaviour.** A parent can set or reset a learner's PIN from `LearnerDetail` in every flag state. Consider moving the PIN station directly after learner creation; if you do, keep the station order test green or update it with a note.

**Tests.** Jest: `LearnerDetail` shows the set/reset PIN action with entry v2 off; it calls `setLearnerPin` and refreshes the family memory.

### A7 · RT-04 · P0 · Special Needs practice is not launch quality: keep it and fix it

**Decision D3 (2026-12-05): Special Needs stays in the learner menu.** It is a core part of the product. Do not remove the destination; bring all four tabs (Reading, Speech, Focus, Feelings) to launch quality. This is the largest item in your lane; if you run short of time, finish the server changes and the Reading and Speech tabs first and report the rest as partial.

**Evidence (re-verified by the lead at `fbbe8401`).**
1. **Reading.** Every learner gets the same lesson: sound "/sh/", word "ship", letters sh-i-p, label "Reading · Orton-Gillingham L3" (`apps/web/src/server/services/special-needs/service.ts:48-55`). "Got it" is the child's own claim, yet each tap adds 4% to `brainStates.masteryLevels.reading` and publishes `EVENTS.MASTERY_UPDATED` (`service.ts:57-66`). Ten taps add 40%. The card shows "{pct}% to gate {gate}" (`SpecialNeeds.tsx:81`). The data promises "Hear: sound plays", but the mobile screen never plays a sound: there is no `speak` call in `SpecialNeeds.tsx`.
2. **Speech.** The server is honest: it writes no trial and returns `scoringAvailable: false` (`service.ts:92-95`, `:149-170`), and the web panel hides Record in that case (`apps/web/src/components/learner/SpecialNeedsExperience.tsx:132-152`). Mobile ignores the flag, always shows "Record trial" (`SpecialNeeds.tsx:121`), then shows "Speech trial saved." (`:65`).
3. **Focus.** The first read creates a "Book report, due Friday" plan with four invented steps for every learner (`service.ts:173-185`; `ensureEfPlan` runs inside `getSpecialNeeds`). A child with no book report is shown one, and a read writes a row.
4. **Feelings.** Check-ins are stored (`service.ts:213-218`), but no screen on web or mobile reads them; nothing calls engagement-svc `GET /api/engagement/sel/checkins/:learnerId`. A child who taps "Worried" or "Sad" gets a text reply and no adult ever sees it. The English label is the stored value.
5. **Copy and access.** The header reads "Dyslexia, speech, focus, and SEL supports sync with the learning backend." (`mobile.pages.specialNeeds.sub`). Server strings (skill label, speech feedback, Focus titles, Feelings replies) are English in every locale. The tabs have no selected state, and the controls are not `ScanTarget`s.

**Required behaviour.**
- **Server (`service.ts`, serves web and mobile).**
  - A learner's own "Got it" is practice evidence: write an audit or evidence row, never `brainStates.masteryLevels`, never `MASTERY_UPDATED`. When an adult in scope runs the session for the learner (`canParticipate` already allows teachers, therapists and guardians), record the attempt as observed evidence through the path the mastery scorer already reads. If no such path exists, keep it audit-only and say so in your report; do not invent a scorer.
  - Serve Reading items from a short ordered sequence (sound, word, letters, level) chosen by the learner's practice count, not one fixed word. Put the sequence in one data file next to `phonemes.ts`. Follow the Orton-Gillingham scope and sequence the service already describes (`PORT-NOTES.md`; levels L1 to L5 in `DYS_ADAPTS`) and keep "/sh/ ship" as the L3 item.
  - Stop creating a default Focus plan on read. Return no plan when no adult has created one. Treat existing rows that exactly match the old seed (title "Book report" with the four default steps) as no plan; do not delete data. Report how you detect them.
  - Return codes instead of English for the skill label, speech feedback, Feelings options and replies, and store Feelings as a stable code (`happy`, `calm`, `worried`, `sad`, `frustrated`, `tired`). Keep the response shape backward-compatible for the web panel or update the panel in the same commit.
- **Mobile (`SpecialNeeds.tsx`).**
  - Reading: tapping the word or a sound box reads it aloud with `speak`; add a "Hear it" button. Remove "% to gate" from the child view. Translate the skill label from its code.
  - Speech: respect `scoringAvailable` exactly as the web does. When it is false, the tab is a practice card (target word, placement cue, "Hear it" model) with no Record button and no "saved" message.
  - Focus: show the adult-made plan, or an empty state ("No plan yet. Your teacher or grown-up can add one.").
  - Feelings: localized labels from codes. For worried, sad, frustrated and tired, offer "Take a calm break" (navigates to `calm`) and "Tell a grown-up". Do not claim an adult was notified unless they were.
  - Replace the header copy with a child-facing line. Tabs get `accessibilityRole="tab"` and `accessibilityState={{ selected }}`; all controls meet `Math.max(TARGET.min, a11y.hitTarget)` and sit in `ScanTarget`.
- **Adults can see Feelings check-ins.** Show the learner's recent check-ins (code, localized label, time) on the parent's `LearnerDetail`. First confirm engagement-svc's read route is reachable from the app with the parent's token and returns only that parent's learners; if it is not, stop and describe what is missing under "Requests for the lead" rather than building a new endpoint. The therapist view is a request for the lead.

**Tests.**
- New web service test (`apps/web/src/server/services/special-needs/service.test.ts`): a learner self-tap with `correct=true` leaves `brain_states` unchanged and publishes no `MASTERY_UPDATED`; an adult-run attempt follows the evidence path you chose; `getSpecialNeeds` creates no `ef_plans` row; a seed-matching plan reads as no plan; Feelings stores a code. Keep `SpecialNeedsExperience.slp.test.tsx` green.
- Jest (`src/__tests__/screens/special-needs.test.tsx`): with `scoringAvailable: false`, no Record button and no "saved" text; tapping the word calls `speak`; no "%" or "gate" text; no "Book report" for a learner with no plan; "Worried" shows a calm-break action that navigates to `calm`; tabs expose selected state; nothing renders in English under `es`.
- Jest on `LearnerDetail`: recent check-ins render with localized labels.
- Maestro `learner-special-needs.yaml`: open from the drawer, visit each tab, tap "Hear it", pick "Worried", reach Calm.

### A8 · RT-05 · P0 · Reopening a project shows a blank editor and saving overwrites the work

**Evidence.** `LearnerProjectWorkspace.tsx:74` loads the current revision text, then the draft effect (`:76-83`) runs `setText("")` and `setText(draft ?? "")`, wiping it. `save` (`:89-91`) sends whatever the editor holds as the new current revision. The existing test only checks that some copy is absent.

**Required behaviour.** The editor shows the saved revision when no local draft exists. When a local draft exists and differs from the revision, ask the child to choose ("Keep my new changes" / "Use my saved work"). Never save an empty text over a non-empty revision without that choice.

**Tests.** Jest in `learning-experience.test.tsx`: reopening shows "Starting plan" (the fixture revision); a stored draft prompts the choice; saving after reopening without edits does not change the revision.

### A9 · RT-11 · P1 · After a lesson there is no Done, and Back starts another lesson

**Evidence.** Legacy `Complete` offers only "See my rewards" and "Take a calm break" (`Complete.tsx:118-119`). `setScreen("complete")` pushes on top of the `stage` entry, so header Back pops to `stage`, which remounts `TutorStage`; `useLessonSession` prepares a new lesson on mount (`apps/web/src/lib/lesson-shell/useLessonSession.ts:2072`).

**Required behaviour.** Completion replaces the `stage` entry (`navigate("complete", { mode: "replace", … })` or equivalent) so Back never re-enters the lesson. `Complete` gets a primary "Back to Today" action. The ceremony path (`CompletionCeremony` `onDone`) keeps working.

**Tests.** Node test on `navState` for the replace; jest on `Complete` for the Done action calling `navigate("home")`.

### A10 · RT-12 · P1 · Hardware Back mid-lesson leaves with no warning

**Evidence.** No `registerNavGuard` in `TutorStage.tsx` or `lessonShell.tsx`. `AppContext.tsx:529` maps hardware Back to `goBack`, which pops the stage. `useLessonSession` sends no pause on unmount. Guards are consulted only in `goBack`, not in `navigate`/`setScreen`, so tab and drawer taps also skip them (also affects `HomeworkSession`, see `README.md`).

**Required behaviour.**
- While a step is active, hardware/predictive Back and the shell back chevron open the existing end-early sheet (the same path as "Save and exit", `exitAndSave` at `TutorStage.tsx:524-548`). Do not block Back on the welcome step or after completion.
- Factor the guard loop in `goBack` (`AppContext.tsx:504-516`) into one `confirmLeave(then)` helper and call it from plain `navigate`/`setScreen` (tab, rail and drawer taps), from `logout` and from `switchRole`. Today `resetNav` (`:498-500`) drops every guard on sign-out and role switch, and `switchRole` deletes the IEP draft (`:919`), so a teacher's or therapist's unsaved work is lost with no prompt (RT-41). Antigravity adds `useUnsavedChanges` to the staff screens; your helper is what makes those guards fire on tabs and sign-out.
- Contextual pushes that are part of a guarded flow's own submit path must not trigger the guard; follow how `HomeworkSession` and `TeacherAssignments` already register and release theirs.

**Tests.** Jest: with a guard registered, `goBack`, a learner tab `navigate`, `logout` and `switchRole` all route to the confirm handler; with no guard they proceed. `TutorStage` registers its guard only while a step is active.

### A11 · RT-13 · P1 · Leaving a quiz loses every answer

**Evidence.** `Quizzes.tsx:161` keeps answers in state only; `:208` leaves without a prompt; `:188-195` submits nulls for skipped questions with no review and no `Idempotency-Key`. The family-svc route inserts a new attempt per submit (`services/family-svc/src/routes/teacher-quizzes.ts:1179+`).

**Required behaviour.** Persist answers per learner and quiz (AsyncStorage) and restore them; register an unsaved-changes guard while answers exist and no result is shown; add a review step that names unanswered questions before submit; send an `Idempotency-Key` (reuse `newIdempotencyKey`).

**Tests.** Jest in `quiz-take-intent.test.tsx`: Back with answers prompts; reopening restores answers; submit sends the header. Maestro: `learner-quiz-take-submit.yaml` to the result screen (no flow goes past "Submit quiz" today).

### A12 · RT-14 · P1 · The learner drawer opens the adult Settings screen

**Evidence.** `LearnerHeader.tsx:29` lists `settings`; `App.tsx:305` renders the adult `Settings` for it, which shows email edit, notification and marketing preferences, and sessions to a child. Its "Change password" (`Settings.tsx:373`) goes to a screen the learner shell does not have, so the child lands on Today.

**Required behaviour.** The learner drawer entry opens `LearnerSetup` (the registry's learner settings destination is `setup`). `App.tsx` LearnerApp maps `case "settings"` to `LearnerSetup` as its own comment says it should. The `Settings.tsx` change is Antigravity's (hide change-password for learners); do not edit that file.

**Tests.** Jest: the learner drawer Settings item renders `LearnerSetup`; LearnerApp `settings` renders `LearnerSetup`.

### A13 · RT-20 · P1 · Push tokens follow the wrong person on a shared device

**Evidence.** `AppContext.tsx:872-873` calls `authSignOut()` (which nulls the token synchronously, `auth.ts:958`) before `resetPushRegistration()`, so the DELETE in `push.ts:133-143` has no bearer token. `App.tsx:974` registers push for any `authRole`, including learners.

**Required behaviour.** De-register with the signed-in headers before the token is cleared (await it, with a short timeout so sign-out never hangs). Do not register push for learner sessions.

**Tests.** Node or jest: sign-out sends the DELETE with `Authorization`; `registerForPush` is not called when `authRole === "learner"`.

### A14 · RT-27 · P1 · A token that expires in the foreground is never refreshed

**Evidence.** `ensureFreshToken` runs only from the AppState "active" handler (`AppContext.tsx:715-742`) and two callers (`preparation/NativePreparation.tsx:36`, `discovery/client.ts:15`). The shared transport turns a 401 into `SVC_401` with no refresh (`apps/web/src/lib/api/wire/transport.ts`, read and write paths); it reads headers from `setAuthHeaderProvider` (`base.ts:33`). Access tokens last 15 minutes for adults and 2 hours for learners (`auth.ts:9`). The offline outbox replays with the same token.

**Required behaviour.** Add an optional `setUnauthorizedHandler` hook next to `setAuthHeaderProvider` in `base.ts`. When it is set and a request gets a 401, the transport awaits the handler once and retries the request once with fresh headers; with no handler set (the web app) behaviour is unchanged. Mobile wires it to `ensureFreshToken` (already single-flight). Also schedule a refresh about 60 seconds before `exp` while the app is in the foreground. A refresh that fails ends in the existing signed-out path, never a loop.

**Tests.** Jest or node on the transport: 401, refresh, 200 gives exactly one refresh and a success; 401, refresh fails gives `SVC_401` and no second retry; no handler set gives today's behaviour. Run the web suite for the transport (`cd apps/web && npx vitest run src/lib/api/wire`) and report the count.

### A15 · RT-34 · P1 · Phones in landscape get tablet chrome, and side insets are ignored

**Evidence.** `tablet` is decided on width alone (`App.tsx:642`, `theme.ts:130`, both `width >= 820`), so a phone in landscape (852 to 932 pt wide, about 393 pt tall) gets the nav rail and two-column layout. `sizeClassFor` uses 600/1024 and the learner stage uses 768. The signed-in root `SafeAreaView` pads only the top (`App.tsx:1101`, `edges={["top"]}`), so the notch covers content in landscape. Device impact is inferred.

**Required behaviour.** Decide tablet on the shorter side (for example `Math.min(width, height) >= 600`) in one exported helper and use it in both places. Pad `top`, `left` and `right` on the signed-in root. Update `apps/mobile/README.md` if it states a different breakpoint.

**Tests.** Node unit for the helper: 932×430 is a phone, 1024×768 and 820×1180 are tablets.

### A16 · RT-31 and RT-33 · P1 · Learner controls in your files are too small or unreachable by the scanner

**Evidence.** The TutorStage gate buttons are about 38 pt tall (`TutorStage.tsx:1778`, `paddingVertical: 10`); the LearnerHeader menu button is 42 pt (`LearnerHeader.tsx:147`). The LearnerHeader menu modal has no `ScanModalScope`, so the in-app switch scanner keeps cycling the hidden screen beneath it.

**Required behaviour.** Give these controls a minimum of `Math.max(TARGET.min, a11y.hitTarget)` (from `useLearnerProfile`), with `hitSlop` where the visual size must stay. Wrap the menu modal content in `ScanModalScope` and its items in `ScanTarget`. In `Quizzes.tsx`, which you are already changing for RT-13, wrap the answer choices and nav buttons in `ScanTarget` and replace the English `accessibilityLabel` values at `:263` with catalog keys (RT-59). Antigravity fixes the shared components; you fix only these files.

**Tests.** Jest style assertion on the gate button and menu button heights; jest with scanning on asserting the menu registers scan targets.

### A17 · P2 items (only if A1 to A16 are done)

- RT-54: Calm opened from a lesson (`TutorStage.tsx:588`) offers "Back to my lesson" in addition to "Return home" (`Calm.tsx:163-170`); pass `from=lesson` in the route intent.
- RT-55: `TutorStage.tsx:1023-1028` encodes SQL state, column and correlation id into testIDs. Keep the phase and code markers the Maestro recovery flow needs; drop `sqlstate` and `column`.

## Definition of done

- Every item you mark closed has a test that fails on base `fbbe8401` and passes on your branch.
- The verification block in `SHARED-BRIEF.md` passes with numbers at or above the baseline.
- All new copy exists in all 10 locales; non-English marked unreviewed in your report.
- `report-devin.md` is committed and pushed on your branch. No PR.
