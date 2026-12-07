# Devin report — mobile launch red-team fixes (2026-12-05)

## 1. Branch and SHAs

- Branch: `devin/mobile-launch-rt-learner-loop`
- Base: `ea67918b0ef0` on `ccr-586d77dd-r9ib4p` (contains `main` at `fbbe8401c`). On top of it, in order: the lead's three handoff docs commits (`620cde95`, `c2846cfd`, `70385d35`, replayed), then my commits. I started at `620cde95` and moved to `70385d35`. After the user asked, I rebased onto `ccr-586d77dd-r9ib4p`; the rebase had no conflicts.
- Head: the commit that adds this report (see `git log -1` on the branch; the code head before the report is `74ae621f7651512af6bab259ee82869f8d955044`)
- No PR opened. No workflow runs, no staging writes, no EAS/OTA.

## 2. Per finding

| ID | Status | Proof |
|---|---|---|
| A1 RT-01 | closed | `screens/mobile-learner-auth-a/Complete.recap.test.tsx`; Maestro `learner-lesson-complete.yaml` asserts learner name, `Jordan` not visible |
| A2 RT-03 | closed | `components/pin-pad-retry.test.tsx` (clear after refusal, retry, announce, backspace icon, onboarding confirm) |
| A3 RT-09 | closed | `components/recognition-header-d6.test.tsx` (tablet sign-out), `components/learner-setup-mb1.test.tsx` (setup sign-out) |
| A4 RT-10/RT-30 | closed | `learner-pin-error-copy.test.ts`, `login-pin-error-locale.test.ts`, `components/lesson-shell-w2.test.tsx` (Spanish safe-error, no English literals) |
| A5 RT-02 | partial | `components/family-memory-refresh.test.tsx`, `family-picker-fallback.test.ts`; no new Maestro flow (see Not verified) |
| A6 RT-26 | closed | `screens/mobile-parent/LearnerDetail.test.tsx` (entry v2 off, PIN set + family refresh) |
| A7 RT-04 | partial | web `services/special-needs/service.test.ts` (6), `__tests__/special-needs.test.ts` (8), `SpecialNeedsExperience.slp.test.tsx` (2); mobile `screens/special-needs.test.tsx` (7). service adds 3 recent-check-in tests; mobile `mobile-parent/learner-detail-feelings.test.tsx` (2). No Maestro flow (see Requests) |
| A8 RT-05 | closed | `components/learning-experience.test.tsx`: 3 RT-05 tests (fail on base, pass on branch); the existing remount-draft test now picks "Keep my new changes" |
| A9 RT-11 | closed | `Complete.recap.test.tsx` (Back to Today), TutorStage navigates `complete` with `mode: "replace"` |
| A10 RT-12 | closed | `components/session-navigation-lifecycle.test.tsx` (RT-12 describe: goBack, tab navigate, setScreen, logout, switchRole → confirm; none without a guard; onBlocked), `tutor-stage-nav-guard-rt12.test.ts` |
| A11 RT-13 | closed (no Maestro) | `components/quiz-take-intent.test.tsx`: 3 RT-13 tests (fail on base, pass on branch) |
| A12 RT-14 | closed | `learner-shell-rt14-rt20.test.ts` (LearnerApp `settings` → `LearnerSetup`; drawer item id `settings` routes there) |
| A13 RT-20 | closed | `components/push-signout-rt20.test.tsx` (DELETE carries the signing-out Authorization; bounded), `learner-shell-rt14-rt20.test.ts` (no learner registration) |
| A14 RT-27 | closed | web `src/lib/api/wire/__tests__/transport.test.ts` RT-27 describe (4 tests) |
| A15 RT-34 | closed | `tablet-size-rt34.test.ts`; `learner-shell-rt14-rt20.test.ts` (top/left/right edges) |
| A16 RT-31/33 | partial | `learner-hit-targets-rt31.test.ts` (source contract, not a rendered height) |
| A17 RT-54/55 | closed | `components/calm-hub-d5.test.tsx` (2 RT-54 tests); `components/lesson-shell-w2.test.tsx` emergency-help and P04 tests now assert the calm intent and that no sqlstate/column ids exist |

### Changed files by finding

- **A1/A9**: `src/lib/lastLessonRewards.ts` scoped `LessonCompletionRecap`; `src/screens/TutorStage.tsx` `goToComplete` stores real summary/name/mode/goal and navigates `complete` with `mode: "replace"`; `src/screens/Complete.tsx` real name or none, lesson vs homework title, recap only from real data, `complete-back-to-today`; fabricated `title`/`recap` completion keys removed from all 10 catalogs.
- **A2**: `src/components/PinPad.tsx` clears after every submit, `false` return = refusal (announced, `auth-pin-dot-refused`), new `backspace` icon (`src/icons.tsx`, RTL-mirrored); `src/screens/PinGate.tsx` `onUnlock` may return boolean; `src/screens/Onboarding.tsx` enter + confirm PIN (`onboarding-pin-first/confirm/mismatch`).
- **A3**: `src/components/LearnerHeader.tsx` menu shown on every width (48pt), `learner-sign-out` labelled; `src/screens/LearnerSetup.tsx` `learner-setup-sign-out`.
- **A4**: `src/lib/learnerPinErrorCopy.ts` status → catalog key; `src/screens/Login.tsx` always uses it (flag on and off); `TutorStage.tsx` `learnerSafeSessionErrorCopy` returns `learner.lesson.session.safe.*` keys; `src/components/TutorSurfaceRenderer.tsx` default `choiceYes`/`choiceNotYet`.
- **A5**: `src/familyDevice.ts` `storeDeviceFamily`; refresh after onboarding create + PIN save (`Onboarding.tsx`), PIN reset (`GuardianPinReset.tsx`), parent roster read (`ParentHome.tsx`), cold parent restore (`AppContext.tsx`); unpaired cold start passes `undefined` so Login reads `loadDeviceFamily()` (`App.tsx`); onboarding saved screen with "Hand the device to {name}" → `PinGate` and "Back to home".
- **A6**: `src/screens/LearnerDetail.tsx` parent-only `learner-detail-pin` (`GuardianPinReset` with `defaultOpen={false}`), independent of flags.
- **A8**: `LearnerProjectWorkspace.tsx` no longer clears the editor when it reads the draft. It keeps the saved revision text in a ref. A stored draft that differs from it shows `project-draft-choice` ("Keep my new changes" / "Use my saved work"; the second deletes the draft). `save` refuses while that choice is open, does nothing when the text equals the saved revision (`projects.nothingToSave`), and never saves blank text over non-empty work (`projects.emptyNotSaved`).
- **A11**: `Quizzes.tsx` TakeQuiz keeps answers in AsyncStorage under `aivo:quiz-answers:{userId}:{quizId}`, restores them, and clears them after a graded submit. While answers exist and no result is shown, it registers the `quiz-take` nav guard: hardware Back, tabs and sign-out open the in-screen `quiz-leave-confirm`, and the in-screen Back does too. Submit first shows `quiz-review` naming unanswered question numbers ("Go back and answer" / "Submit anyway"). The submit sends one `Idempotency-Key` (`newIdempotencyKey`), kept across retries and renewed after success; family-svc already enforces it. Shared change: `apps/web/src/lib/api/index.ts` `submitQuiz` gains an optional `opts.idempotencyKey`. `learner-quiz-take-submit.yaml` was not added (same planner-mapping reason as Special Needs).
- **A17**: Emergency help in TutorStage releases the lesson guard, then `navigate("calm", { intent: navIntent({ … query: { from: "lesson" } }) })`. Without the release it would have hit my RT-12 guard. Calm shows `calm-back-to-lesson` ("Back to my lesson", `goBack()`, falling back to `stage`) above Return home. TutorStage drops the `lesson-complete-error-sqlstate-*` and `-column-*` wrappers and keeps the phase, code, ref and stage ids.
- **A7**: `apps/web/src/server/services/special-needs/reading-sequence.ts` new L1–L5 sequence (8 items, `/sh/ ship` at L3), served by the count of correct practice audit rows (3 per item); `service.ts`: learner self-tap is `evidence: "practice"`, an adult-run attempt is `evidence: "observed"`. Both are audit-only because no scorer input exists for special-needs evidence (only IEP recommendation `evidenceRefs`). `brain_states` and `MASTERY_UPDATED` are never touched. Reads no longer create a Focus plan; `isOldSeedPlan` treats `title === "Book report" && dueLabel === "due Friday"` with exactly the four old step titles in order (any done state) as no plan, without deleting it. Feelings are stored as codes (`happy|calm|worried|sad|frustrated|tired`), legacy labels are mapped, unknown values are refused. `skillCode`/`level`/`messageCode`/`SelOption.code` are added while the English fields stay for compatibility; `contracts/types.ts` makes `ef: EfPlan | null`; the web panel handles a null plan (`learner.specialNeeds.ef.empty`) and picks by code. Mobile `SpecialNeeds.tsx`: word, sound boxes and "Hear it" call `speak`; level tag from the code; no "%"/gate; Speech without scoring is a practice card (Hear it, no Record, no "saved"); placement cue shown only in English (server English); Focus empty state; Feelings labels from codes, and for worried/sad/frustrated/tired it offers "Take a calm break" (`navigate("calm")`) and "Tell a grown-up", which only says to find an adult and claims no notification. Parent view (lead addendum): `getSpecialNeeds` adds `recentCheckins: { code, at }[]` (14 days, newest first, at most 30) only when the caller is not the learner. It is optional, so `SpecialNeedsExperience.tsx` is unaffected, and it is served by the existing `/api/learn/special-needs/[learnerId]` route with no engagement-svc call. `LearnerDetail` (parent) shows `RecentFeelingsCard` with localized labels and an empty state. Tabs use `role=tab` + `selected`; controls are `Math.max(TARGET.min, a11y.hitTarget)` and wrapped in `ScanTarget`.
- **A10**: `src/AppContext.tsx` `leaveBlocked`/`confirmLeave` used by `goBack`, plain `navigate`, `setScreen`, `logout`, `switchRole`; `registerNavGuard(id, guard, onBlocked?)`; TutorStage guard while a non-welcome step is active opens `exitAndSave`, released before its own exits.
- **A12**: `App.tsx` LearnerApp `case "settings"` → `LearnerSetup`.
- **A13**: `src/push.ts` `resetPushRegistration()` captures headers synchronously, returns a promise bounded at 2.5s; `AppContext.tsx` awaits it before `authSignOut()`; `App.tsx` skips `registerForPush` for learners.
- **A14**: `apps/web/src/lib/api/wire/base.ts` `setUnauthorizedHandler`; `transport.ts` `fetchWithAuthRetry` (one refresh, one retry, read + write); `src/auth.ts` installs `refreshAccessToken` as the handler, exports `accessTokenExpiresAt`; `AppContext.tsx` schedules a refresh 60s before `exp` while foregrounded, re-armed only on success.
- **A15**: `src/lib/tabletSize.ts` `isTabletSize` (shorter side ≥ 768; see Requests), used by `theme.ts` and `App.tsx`; signed-in root `edges={["top","left","right"]}`.
- **A16**: TutorStage `gateBtn`/`gateBtnSecondary` `minHeight: Math.max(TARGET.min, 48)`; LearnerHeader menu wrapped in `ScanModalScope`, items + sign-out in `ScanTarget`.

### Not verified

- No device or simulator run; no Maestro execution (syntax/audit only).
- A5: deletion refresh not wired — no learner-deletion path exists in the mobile files in my lane. `parent-first-run-handoff.yaml` not written (needs a fresh signup = staging write); the onboarding handoff has no dedicated jest test. I wrote a relaunch flow (`learner-signin-after-relaunch.yaml`) and then removed it: an unmapped, unmeasured flow fails 32 planner/shard contract tests in `npm test`. Adding it needs a journey-group mapping, a duration baseline and an account-language declaration, which belong to the lead's e2e lane.
- A16: `Quizzes.tsx` ScanTarget/labels not done (tied to A11); heights asserted from source, not layout; uses `TARGET.min`/48 rather than the learner profile `a11y.hitTarget`.
- A10: TutorStage guard proven by a source contract test, not a rendered lesson.
- A7: SLP `feedback` and Focus step titles/time/energy are still server English. Feedback is empty today because no trials are written; Focus text is adult-entered. The placement cue is hidden outside English.
- Non-English copy in all 9 non-English catalogs is unreviewed machine-quality translation.
- Branch tests were written after the fix; I did not re-run each one against `fbbe8401` to prove it fails there.

## 3. Commands and results (at the code head, local only; no CI, Maestro, EAS or staging)

Root packages were built first (`pnpm -r --filter "./packages/**" build`), because `dist` is gitignored.

| Command (in `apps/mobile`) | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0: 0 errors, 31 warnings (same count as base; none in touched lines) |
| `npm test` | 1572 tests, 1572 pass, 0 fail (base: 1560) |
| `npm run test:components` | 356 suites, 4249 tests, all pass (base: 4214) |
| `npm run audit:copy` | pass |
| `npm run audit:design` | pass |
| `npm run audit:e2e` | pass: 312 asserted strings matched, 127 pattern assertions not machine-checkable, transport tags OK |
| `npx expo export --platform all --output-dir "$(mktemp -d)"` | pass |
| `node scripts/check-mobile-parity-strict.mjs --json` (repo root) | 0 findings |
| web: `npx vitest run src/server/services/special-needs src/server/__tests__/special-needs.test.ts src/components/learner/SpecialNeedsExperience.slp.test.tsx src/lib/api/wire` |  Test Files 7 passed (7); Tests 47 passed (47); |

Shared file outside the listed categories: `scripts/check-mobile-parity-strict.mjs` gains one per-component allowlist entry, `LearnerDetail:api.getSpecialNeeds`. Remove it when the web parent page reads `recentCheckins`.

## 4. Shared-file hunks (verbatim, `git diff origin/ccr-586d77dd-r9ib4p..74ae621f7651512af6bab259ee82869f8d955044`)

`packages/**`: untouched.

### `apps/mobile/App.tsx`

```diff
diff --git a/apps/mobile/App.tsx b/apps/mobile/App.tsx
index 82b5f8ad6..2f30f10c3 100644
--- a/apps/mobile/App.tsx
+++ b/apps/mobile/App.tsx
@@ -27,7 +27,7 @@ import { ClerkProvider } from "@clerk/expo";
 import { tokenCache as clerkTokenCache } from "@clerk/expo/token-cache";
 import { clerkEnabled, clerkPublishableKey, pushSignInLinkHint } from "@mobile/authProvider";
 import { ClerkSessionBridge } from "@mobile/components/ClerkBridge";
-import { ACTIVE_WORKSPACE_THEME, C } from "@mobile/theme";
+import { ACTIVE_WORKSPACE_THEME, C, isTabletSize } from "@mobile/theme";
 import { syncWorkspaceTheme } from "@mobile/workspaceThemeSync";
 import { AppProvider, useApp } from "@mobile/AppContext";
 import { replayPendingLink, takePendingInviteHold } from "@mobile/pendingLink";
@@ -302,7 +302,8 @@ function LearnerApp({ tablet }: { tablet: boolean }) {
     case "focus-device-setup":
       body = focusReleaseEnabled() ? <FocusDeviceSetup onDone={() => setScreen("home")} /> : <TodayGate tablet={tablet} />;
       break;
-    case "settings": body = <Settings tablet={tablet} />; break;
+    // RT-14: a learner never sees the adult Settings screen.
+    case "settings": body = <LearnerSetup tablet={tablet} />; break;
     case "special-needs": body = <SpecialNeeds tablet={tablet} />; break;
     case "surfaces": body = <LearnerSurfaces tablet={tablet} />; break;
     case "stage": case "tutor": {
@@ -638,8 +639,8 @@ function Shell() {
   const closePreparationLink = React.useCallback(()=>setPreparationLink(null),[setPreparationLink]);
   const { authRole, screen, launchSession, launchNavigationReady, restartSignIn, setPendingInviteToken, setPendingResetToken, navigate, pendingDeepLink, setPendingDeepLink, pendingInviteToken, interceptNav, signingOut } = useApp();
   const tLogin = useTranslations("mobile.pages.login");
-  const { width } = useWindowDimensions();
-  const tablet = width >= 820;
+  const { width, height } = useWindowDimensions();
+  const tablet = isTabletSize(width, height);
   type ReadState = "pending" | "ready" | "failed";
   const [family, setFamily] = React.useState<DeviceFamily | null>(null);
   const [familyRead, setFamilyRead] = React.useState<ReadState>("pending");
@@ -971,7 +972,8 @@ function Shell() {
   // Register for push once signed in (best-effort, degrades if the native module
   // or permission is unavailable). Notification taps deep-link via the handler above.
   React.useEffect(() => {
-    if (opened && authRole) void registerForPush();
+    // RT-20: a learner session never registers this device for push.
+    if (opened && authRole && authRole !== "learner") void registerForPush();
   }, [opened, authRole]);
 
   // First-party funnel (privacy pack: docs/privacy/product-analytics.md):
@@ -1068,7 +1070,7 @@ function Shell() {
         <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1 }}>
           {pendingDeepLink?.segments[0]==="adult-workspace" && !pendingInviteToken && !guestAuth
             ? <GuestAdultWorkspace initial={nativeWorkspaceRoute(pendingDeepLink.query)} onAuthenticate={authenticateGuest}/>
-            : <Login initialView={guestAuth??"signin"} initialFamily={forceAdult || guestAuth ? null : hasSignedIn.current ? undefined : family} forceAdultEntry={forceAdult || !!guestAuth}/>}
+            : <Login initialView={guestAuth??"signin"} initialFamily={forceAdult || guestAuth ? null : hasSignedIn.current ? undefined : family ?? undefined} forceAdultEntry={forceAdult || !!guestAuth}/>}
         </SafeAreaView>
         {/* Sign-out lifecycle (doc 04): the scrim covers the transition while
             the local teardown runs, so nothing is tappable mid-sign-out. */}
@@ -1098,7 +1100,7 @@ function Shell() {
     // of 8: Add learner", while the flow was still waiting on chrome that was
     // never going to render. A success assertion must not encode which
     // destination a fixture's onboarding state happens to select.
-    <PreparationLinkDispatch.Provider value={path=>handleLink(path,"internal_link")}><SafeAreaView edges={["top"]} testID="auth-signed-in-root" style={{ flex: 1, backgroundColor: authRole === "learner" ? C.bg : C.slateSurface }}>
+    <PreparationLinkDispatch.Provider value={path=>handleLink(path,"internal_link")}><SafeAreaView edges={["top", "left", "right"]} testID="auth-signed-in-root" style={{ flex: 1, backgroundColor: authRole === "learner" ? C.bg : C.slateSurface }}>
       {/* Account-locale reconciliation runs the moment ANY authenticated shell mounts -
           not on the first Settings visit. Sign-in immediately applies a stored account
           preference (server wins) or promotes a pre-sign-in anonymous choice once as
```

### `apps/mobile/src/AppContext.tsx`

```diff
diff --git a/apps/mobile/src/AppContext.tsx b/apps/mobile/src/AppContext.tsx
index 9a522b22b..a8ea06830 100644
--- a/apps/mobile/src/AppContext.tsx
+++ b/apps/mobile/src/AppContext.tsx
@@ -5,7 +5,7 @@ import AsyncStorage from "@react-native-async-storage/async-storage";
 import * as SecureStore from "expo-secure-store";
 import type { Role } from "@mobile/shared";
 import { useLaunch } from "./launch/launchContext";
-import { signIn as authSignIn, verifyMfa as authVerifyMfa, pinLogin as authPinLogin, signOut as authSignOut, restoreSession, whenClerkReady, consumePersistenceCleared, ensureFreshToken, setActiveRole as authSetActiveRole, currentActiveRole, acceptInviteWithPassword as authAcceptInvite, type AuthUser, type SignInResult, type AcceptInviteResult } from "@mobile/auth";
+import { signIn as authSignIn, verifyMfa as authVerifyMfa, pinLogin as authPinLogin, signOut as authSignOut, restoreSession, whenClerkReady, consumePersistenceCleared, ensureFreshToken, accessTokenExpiresAt, setActiveRole as authSetActiveRole, currentActiveRole, acceptInviteWithPassword as authAcceptInvite, type AuthUser, type SignInResult, type AcceptInviteResult } from "@mobile/auth";
 import { todayHintCache } from "@mobile/lib/todayCache";
 import { purgeNativeStageJournals } from "@mobile/lib/stageJournalStorage";
 import { rememberDeviceFamily } from "@mobile/familyDevice";
@@ -169,7 +169,9 @@ interface AppState {
    * (including Android hardware back) hands that message to the confirm
    * handler instead of discarding the edit silently.
    */
-  registerNavGuard: (id: string, guard: () => string | null) => () => void;
+  /** `onBlocked`, when given, replaces the shared confirm sheet for this
+   *  guard (e.g. the lesson's own end-early sheet). */
+  registerNavGuard: (id: string, guard: () => string | null, onBlocked?: (proceed: () => void) => void) => () => void;
   /** Set by the shell: shows the "discard changes?" prompt for a blocked back. */
   setNavConfirm: (fn: ((message: string, proceed: () => void) => void) | null) => void;
   /**
@@ -377,6 +379,45 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
   // ordering (handoff §01.3 / Prompt 3 defect 1).
   const authority = React.useRef(new SessionNavAuthority());
 
+  // Unsaved-work guards. A screen registers a predicate; a blocked back is
+  // handed to the shell's confirm handler rather than dropping the edit.
+  const guards = React.useRef(new Map<string, { guard: () => string | null; onBlocked?: (proceed: () => void) => void }>());
+  const navConfirm = React.useRef<((message: string, proceed: () => void) => void) | null>(null);
+  const registerNavGuard = React.useCallback((id: string, guard: () => string | null, onBlocked?: (proceed: () => void) => void) => {
+    const entry = { guard, onBlocked };
+    guards.current.set(id, entry);
+    return () => { if (guards.current.get(id) === entry) guards.current.delete(id); };
+  }, []);
+  // RT-12: ONE leave check for back, tab/rail/drawer taps, sign-out and role
+  // switch. A fired guard asks first and runs `then` only on confirm; the
+  // confirmed `then` runs with guards bypassed so it cannot re-prompt.
+  // Without a confirm handler mounted we refuse rather than drop the edit.
+  const leaveConfirmed = React.useRef(false);
+  /** True when a guard fired: `then` now waits for the confirm. */
+  const leaveBlocked = React.useCallback((then: () => void): boolean => {
+    if (leaveConfirmed.current) return false;
+    for (const { guard, onBlocked } of guards.current.values()) {
+      const message = guard();
+      if (!message) continue;
+      const proceed = () => {
+        leaveConfirmed.current = true;
+        try { then(); } finally { leaveConfirmed.current = false; }
+      };
+      if (onBlocked) onBlocked(proceed);
+      else navConfirm.current?.(message, proceed);
+      return true;
+    }
+    return false;
+  }, []);
+  const confirmLeave = React.useCallback((then: () => void): boolean => {
+    if (leaveBlocked(then)) return false;
+    then();
+    return true;
+  }, [leaveBlocked]);
+  const setNavConfirm = React.useCallback((fn: ((message: string, proceed: () => void) => void) | null) => {
+    navConfirm.current = fn;
+  }, []);
+
   const navigate = React.useCallback(
     (target: string, options: NavigateOptions = {}) => {
       // Routed intents (deep links, push taps) declare their source; plain
@@ -398,6 +439,7 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
         }
         return;
       }
+      if (kind === "navigate" && leaveBlocked(() => navigate(target, options))) return;
       authority.current.noteExplicitNavigation();
       if (options.intent) {
         emitNavEvent("route_intent_applied", { source: options.intent.source, screen: target });
@@ -412,7 +454,8 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
         return next;
       });
     },
-    [topLevel, interceptNav],
+    // eslint-disable-next-line react-hooks/exhaustive-deps -- `navigate` re-enters itself only after confirm
+    [topLevel, interceptNav, leaveBlocked],
   );
 
   const replayParkedRoutedIntent = React.useCallback(() => {
@@ -433,13 +476,15 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
   const setScreen = React.useCallback(
     (target: string) => {
       if (!interceptNav({ kind: "navigate", targetScreen: target })) return;
-      authority.current.noteExplicitNavigation();
-      setNav((prev) => {
-        const top = currentEntry(prev);
-        return navigateIn(prev, target, topLevel, { detail: top.detail, stageTutor: top.stageTutor });
+      confirmLeave(() => {
+        authority.current.noteExplicitNavigation();
+        setNav((prev) => {
+          const top = currentEntry(prev);
+          return navigateIn(prev, target, topLevel, { detail: top.detail, stageTutor: top.stageTutor });
+        });
       });
     },
-    [topLevel, interceptNav],
+    [topLevel, interceptNav, confirmLeave],
   );
 
   const setDetail = React.useCallback((d: DetailRef | null) => {
@@ -473,18 +518,6 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
     });
   }, []);
 
-  // Unsaved-work guards. A screen registers a predicate; a blocked back is
-  // handed to the shell's confirm handler rather than dropping the edit.
-  const guards = React.useRef(new Map<string, () => string | null>());
-  const navConfirm = React.useRef<((message: string, proceed: () => void) => void) | null>(null);
-  const registerNavGuard = React.useCallback((id: string, guard: () => string | null) => {
-    guards.current.set(id, guard);
-    return () => { guards.current.delete(id); };
-  }, []);
-  const setNavConfirm = React.useCallback((fn: ((message: string, proceed: () => void) => void) | null) => {
-    navConfirm.current = fn;
-  }, []);
-
   const popNow = React.useCallback(() => {
     authority.current.noteExplicitNavigation();
     setNav((prev) => goBackIn(prev) ?? prev);
@@ -509,18 +542,9 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
     const popped = goBackIn(nav);
     const backTarget = popped ? currentEntry(popped).screen : null;
     if (!interceptNav({ kind: "back", targetScreen: backTarget })) return true;
-    for (const guard of guards.current.values()) {
-      const message = guard();
-      if (message) {
-        // A guard fired: ask, then pop only on confirm. Without a confirm
-        // handler mounted we refuse rather than silently discarding the edit.
-        navConfirm.current?.(message, popNow);
-        return true;
-      }
-    }
-    popNow();
+    confirmLeave(popNow);
     return true;
-  }, [nav, popNow, interceptNav]);
+  }, [nav, popNow, interceptNav, confirmLeave]);
 
   // Android hardware back. Returning true consumes the press; returning false
   // at the root lets the OS close the app, which is the behaviour users expect.
@@ -635,6 +659,8 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
         authority.current.beginSession("cold_restore");
         setCurrentUser(u);
         setAuthRole(currentActiveRole() ?? u.role);
+        // RT-02: a restored parent session refreshes the learner picker's family.
+        if (u.role === "parent") void rememberDeviceFamily(u.userId);
       }
       setLaunchSession("ready");
     }).catch(() => { if (alive) setLaunchSession("storage"); });
@@ -712,35 +738,58 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
   // instead of letting a dead session silently fail every write with 401s.
   // "stale" (offline / transient refresh failure) keeps the session readable
   // but flags `authorityUnverified` so sensitive writes require reconnection.
+  const applyFreshness = React.useCallback((status: Awaited<ReturnType<typeof ensureFreshToken>>) => {
+    if (status === "stale") {
+      setAuthorityUnverified(true);
+      return;
+    }
+    if (status === "fresh" || status === "refreshed") {
+      setAuthorityUnverified(false);
+      return;
+    }
+    if (status === "signed-out") {
+      setAuthorityUnverified(false);
+      // Session-expiry routing is interceptable (Phase 13): while a Focus
+      // session is protected, dropping a learner to Login mid-activity is
+      // blocked; the next foreground re-checks and completes the drop
+      // once the protected session has ended. Tokens are already cleared
+      // by the auth layer either way — nothing here extends a session.
+      if (!interceptNav({ kind: "session_expiry", targetScreen: null })) return;
+      authority.current.endSession();
+      setCurrentUser(null); setAuthRole(null);
+    }
+  }, [interceptNav]);
   React.useEffect(() => {
     const sub = RNAppState.addEventListener("change", (state) => {
       if (state !== "active") return;
-      void ensureFreshToken().then((status) => {
-        if (status === "stale") {
-          setAuthorityUnverified(true);
-          return;
-        }
-        if (status === "fresh" || status === "refreshed") {
-          setAuthorityUnverified(false);
-          return;
-        }
-        if (status === "signed-out") {
-          setAuthorityUnverified(false);
-          // Session-expiry routing is interceptable (Phase 13): while a Focus
-          // session is protected, dropping a learner to Login mid-activity is
-          // blocked; the next foreground re-checks and completes the drop
-          // once the protected session has ended. Tokens are already cleared
-          // by the auth layer either way — nothing here extends a session.
-          if (!interceptNav({ kind: "session_expiry", targetScreen: null })) return;
-          authority.current.endSession();
-          setCurrentUser(null); setAuthRole(null);
-        }
-      }).catch(() => {
+      void ensureFreshToken().then(applyFreshness).catch(() => {
         setAuthorityUnverified(true);
       });
     });
     return () => sub.remove();
-  }, [interceptNav]);
+  }, [applyFreshness]);
+  // RT-27: a token that expires while the app stays in the foreground is
+  // refreshed ~60s before `exp`. Only a successful refresh re-arms the timer,
+  // so a failed refresh ends in the paths above and never loops.
+  const signedInUserId = currentUser?.userId ?? null;
+  React.useEffect(() => {
+    if (!signedInUserId) return;
+    let timer: ReturnType<typeof setTimeout> | null = null;
+    let live = true;
+    const arm = () => {
+      const exp = accessTokenExpiresAt();
+      if (!live || exp === null) return;
+      timer = setTimeout(() => {
+        if (!live || RNAppState.currentState !== "active") return;
+        void ensureFreshToken().then((status) => {
+          applyFreshness(status);
+          if (status === "fresh" || status === "refreshed") arm();
+        }).catch(() => setAuthorityUnverified(true));
+      }, Math.max(5_000, exp - Date.now() - 60_000));
+    };
+    arm();
+    return () => { live = false; if (timer) clearTimeout(timer); };
+  }, [signedInUserId, applyFreshness]);
 
   // P04: replay the durable outbox — a finished lesson's write-ahead
   // completion intent included — as soon as a signed-in session exists, not
@@ -843,7 +892,7 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
     // surfaced to the screen so PIN verification is never bypassed.
     return res;
   }, [resetNav]);
-  const logout = React.useCallback(() => {
+  const doLogout = React.useCallback(() => {
     if (!interceptNav({ kind: "logout", targetScreen: null })) return;
     // Invalidate the signed-out user+role's persisted trail (and ONLY that
     // key — never a global wipe): the next sign-in on this device, by the same
@@ -869,8 +918,10 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
     // the token deletion below.
     void beginSignOutTeardown();
     setDurableAccount(null);
-    void authSignOut().finally(() => setSigningOut(false));
-    resetPushRegistration(); setCurrentUser(null); setAuthRole(null); resetNav(); resetLearnerSelection();
+    // RT-20: de-register push with the signed-in headers BEFORE the token is
+    // cleared (bounded inside resetPushRegistration).
+    void resetPushRegistration().then(() => authSignOut()).finally(() => setSigningOut(false));
+    setCurrentUser(null); setAuthRole(null); resetNav(); resetLearnerSelection();
     // A held link must never apply to the next user (handoff §01.1): drop the
     // in-memory route hold and both persisted holds. The in-memory INVITE
     // token deliberately survives — the account-mismatch "Switch account"
@@ -880,6 +931,8 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
     void clearPendingLink();
     void clearPendingInviteToken();
   }, [resetNav, interceptNav, currentUser?.userId, authRole, resetLearnerSelection]);
+  // RT-12/RT-41: unsaved work asks before a sign-out drops it.
+  const logout = React.useCallback(() => { confirmLeave(doLogout); }, [confirmLeave, doLogout]);
 
   const acceptPasswordInvite = React.useCallback(async (token: string, password: string) => {
     const r = await authAcceptInvite(token, password);
@@ -904,7 +957,7 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
     () => currentUser?.availableRoles ?? (authRole ? [authRole] : []),
     [currentUser, authRole],
   );
-  const switchRole = React.useCallback(async (r: Role) => {
+  const doSwitchRole = React.useCallback(async (r: Role) => {
     if (r === authRole) return;
     if (!interceptNav({ kind: "role_switch", targetScreen: null })) return;
     const ok = await authSetActiveRole(r, availableRoles);
@@ -931,6 +984,12 @@ export function AppProvider({ children }: { children: React.ReactNode }) {
       void clearPendingInviteToken();
     }
   }, [authRole, availableRoles, currentUser, resetNav, interceptNav, resetLearnerSelection]);
+  // RT-12/RT-41: a role switch deletes the IEP draft, so unsaved work asks first.
+  const switchRole = React.useCallback((r: Role) => new Promise<void>((resolve) => {
+    if (r === authRole) { resolve(); return; }
+    const proceeded = confirmLeave(() => { void doSwitchRole(r).finally(resolve); });
+    if (!proceeded) resolve();
+  }), [authRole, confirmLeave, doSwitchRole]);
 
   const launchNavigationReady = !authRole || (!!currentUser && resolvedNav === navStateKey(currentUser.userId, authRole) && resolvedLearner === currentUser.userId);
   const value = React.useMemo<AppState>(
```

### `apps/mobile/.maestro`

```diff
diff --git a/apps/mobile/.maestro/flows/learner-lesson-complete.yaml b/apps/mobile/.maestro/flows/learner-lesson-complete.yaml
index aa8868222..e0d98701f 100644
--- a/apps/mobile/.maestro/flows/learner-lesson-complete.yaml
+++ b/apps/mobile/.maestro/flows/learner-lesson-complete.yaml
@@ -466,3 +466,13 @@ tags:
     direction: DOWN
     timeout: 20000
 - assertVisible: "Here's what you worked through"
+# RT-01: the celebration names the signed-in learner and never the old
+# placeholder child; RT-11: the primary exit is "Back to Today".
+- assertVisible: ".*${MAESTRO_LEARNER_NAME}.*"
+- assertNotVisible: ".*Jordan.*"
+- assertVisible:
+    id: "complete-back-to-today"
+- tapOn:
+    id: "complete-back-to-today"
+- assertNotVisible:
+    id: "learner-session-complete"
```

### `apps/web/messages`

```diff
diff --git a/apps/web/messages/ar.json b/apps/web/messages/ar.json
index 60f1a89a1..ae31e11b7 100644
--- a/apps/web/messages/ar.json
+++ b/apps/web/messages/ar.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "هامش مضمّن",
         "energyBody": "ابدأ بخطوة قليلة الجهد إن كنت متعباً — الزخم يتراكم.",
         "energyTitle": "فحص الطاقة",
-        "sub": "تبدو المهام الكبيرة أصغر عند تقسيمها. حقّق واحدة متى كنت مستعداً — بلا مؤقّت."
+        "sub": "تبدو المهام الكبيرة أصغر عند تقسيمها. حقّق واحدة متى كنت مستعداً — بلا مؤقّت.",
+        "empty": "لا توجد خطة بعد. يمكن لمعلمك أو لشخص بالغ إضافة واحدة."
       },
       "sel": {
         "sub": "لا توجد إجابة خاطئة. اختر ما يناسبك.",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "التنبيهات المنخفضة متوقّفة",
         "returnLesson": "العودة إلى درسي",
         "returnHome": "العودة إلى الرئيسية",
-        "offline": "أنت غير متصل. كل أداة هنا تعمل رغم ذلك."
+        "offline": "أنت غير متصل. كل أداة هنا تعمل رغم ذلك.",
+        "backToLesson": "العودة إلى درسي"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "خطأ",
         "savedNote": "يُحفظ أولًا بأول.",
         "notSavedNote": "لم يُحفظ بعد. إجاباتك على هذه الشاشة فقط."
-      }
+      },
+      "leaveTitle": "هل تريد مغادرة هذا الاختبار؟ ستبقى إجاباتك محفوظة على هذا الجهاز.",
+      "keepGoing": "تابع",
+      "leaveQuiz": "غادر الاختبار",
+      "reviewUnanswered": "لم تُجب بعد عن السؤال {list}.",
+      "answerThem": "ارجع وأجب",
+      "submitAnyway": "أرسل على أي حال"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "هذا الدرس غير جاهز بعد. عملك محفوظ. اختر شيئًا آخر الآن.",
           "readyTitle": "يمكنك بدء أحد هذه الآن",
           "start": "ابدأ {subject}"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "هذا النشاط ليس في قائمتك الآن",
+            "body": "تم تحديث خطة تعلّمك. ارجع إلى الصفحة الرئيسية لتختار نشاطك التالي."
+          },
+          "iepGoalRemoved": {
+            "title": "تم تحديث مسار تعلّمك",
+            "body": "تم استبدال هذا النشاط بخطوة أحدث. ارجع إلى الصفحة الرئيسية لتكمل."
+          },
+          "noIepInForce": {
+            "title": "نشاطك التالي قيد التحضير",
+            "body": "عد بعد قليل أو ارجع إلى الصفحة الرئيسية لتختار نشاطًا آخر."
+          },
+          "profileUnavailable": {
+            "title": "استراحة قصيرة",
+            "body": "تم حفظ مكانك. حاول مرة أخرى بعد لحظة."
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "جهّزه شخص بالغ · اطلب من شخص بالغ تغييره",
         "askFailed": "لم يصل هذا الطلب. يمكنك المحاولة مرة أخرى.",
         "cancelFailed": "تعذّر علينا إلغاء هذا الطلب الآن."
-      }
+      },
+      "signOut": "تسجيل الخروج"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "خذ استراحة هادئة",
-        "recap": [
-          "حللت مسألة كلامية عن النقود",
-          "استخدمت خط الأعداد",
-          "طلبت تلميحاً عند الحاجة"
-        ],
         "recapTitle": "إليك ما أنجزته",
         "seeRewards": "عرض مكافآتي",
         "sub": "أظهرت تركيزاً ومثابرة اليوم.",
-        "title": "اكتمل الواجب\nعمل رائع يا Jordan!",
         "growth": "نموّ",
         "starsEarned": "حصلت على {stars} نجوم ⭐",
         "levelSuffix": "  ·  المستوى {level}",
         "newBadge": "🏅 شارة جديدة: {names}",
-        "newBadges": "🏅 شارات جديدة: {names}"
+        "newBadges": "🏅 شارات جديدة: {names}",
+        "titleLesson": "اكتمل الدرس",
+        "titleLessonNamed": "اكتمل الدرس\nعمل رائع يا {name}!",
+        "titleHomework": "اكتمل الواجب",
+        "titleHomeworkNamed": "اكتمل الواجب\nعمل رائع يا {name}!",
+        "backToToday": "العودة إلى اليوم",
+        "recapGoal": "تدرّبت على: {goal}",
+        "recapIndependent": "أجبت {solo} من {total} بنفسك",
+        "recapMinutes": "{count, plural, one {دقيقة واحدة من التعلّم} other {# دقائق من التعلّم}}",
+        "recapHints": "{count, plural, one {استخدمت تلميحًا واحدًا} other {استخدمت # تلميحات}}",
+        "recapNoHints": "أنجزته دون أي تلميح",
+        "recapBreaks": "{count, plural, one {أخذت استراحة واحدة} other {أخذت # استراحات}}"
       },
       "home": {
         "calm": "هدوء",
@@ -23469,7 +23501,9 @@
         "progressStale": "آخر قياس قبل أكثر من {days} يومًا — تحتاج إلى مراجعة",
         "sessionsNoReview": "{done} من {total} جلسات · لا يوجد تاريخ مراجعة مُسجَّل",
         "sessionsNoTotal": "{done} جلسات مُنجَزة · المراجعة التالية {review}",
-        "sessionsNoTotalNoReview": "{done} جلسات مُنجَزة · لا يوجد تاريخ مراجعة مُسجَّل"
+        "sessionsNoTotalNoReview": "{done} جلسات مُنجَزة · لا يوجد تاريخ مراجعة مُسجَّل",
+        "feelingsTitle": "المشاعر الأخيرة",
+        "feelingsEmpty": "لا توجد تسجيلات للمشاعر في آخر 14 يومًا."
       },
       "brainCloneWatch": {
         "confHigh": "ثقة عالية",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "تعذّر حفظ محاولة الدعم هذه.",
         "title": "أدوات دعم التعلّم",
-        "sub": "تتزامن أدوات دعم عسر القراءة والنطق والتركيز والتعلّم الاجتماعي العاطفي مع الواجهة الخلفية للتعلّم.",
+        "sub": "تدرّب على القراءة والكلام والتركيز والمشاعر.",
         "dyslexia": "القراءة",
         "slp": "النطق",
         "ef": "التركيز",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "تم حفظ محاولة النطق.",
         "focusStepUpdated": "تم تحديث خطوة التركيز.",
         "emotionCheckInSaved": "تم حفظ تسجيل الحالة «{emotion}».",
-        "masteryToGate": "{pct}% للوصول إلى المستوى {gate}",
         "blend": "ادمج {sound}",
         "gotIt": "فهمت",
         "practiceAgain": "تدرّب مرة أخرى",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "تم تسجيل {trials} محاولة",
         "recordTrial": "تسجيل محاولة",
         "ok": "تم",
-        "howAreYouFeeling": "كيف تشعر؟"
+        "howAreYouFeeling": "كيف تشعر؟",
+        "speechUnavailable": "تمارين الكلام لا تستطيع حفظ المحاولات بعد. واصل التدرّب بصوت عالٍ!",
+        "skillLevel": "القراءة · المستوى {level}",
+        "hearIt": "استمع",
+        "focusEmpty": "لا توجد خطة بعد. يمكن لمعلمك أو لشخص بالغ إضافة واحدة.",
+        "calmBreak": "خذ استراحة هادئة",
+        "tellGrownUp": "أخبر شخصًا بالغًا",
+        "tellGrownUpBody": "ابحث عن شخص بالغ تثق به وأخبره بما تشعر به.",
+        "messageCalming": "شكرًا لأنك أخبرتني. لا بأس أن تشعر بذلك.",
+        "messagePositive": "شكرًا لأنك أخبرتني بشعورك!",
+        "speechPractice": "استمع، ثم قلها بصوت عالٍ.",
+        "feeling": {
+          "happy": "سعيد",
+          "calm": "هادئ",
+          "worried": "قلق",
+          "sad": "حزين",
+          "frustrated": "محبط",
+          "tired": "متعب"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "المنطقة التعليمية",
@@ -23968,7 +24019,12 @@
           "continue": "متابعة",
           "skip": "ليس لديّ واحد / تخطّي الآن"
         },
-        "continueToPlan": "المتابعة لاختيار خطة"
+        "continueToPlan": "المتابعة لاختيار خطة",
+        "pinConfirm": "أدخل الرمز نفسه مرة أخرى لتأكيده لـ {who}.",
+        "pinMismatch": "الرمزان غير متطابقين. أدخل رمزًا جديدًا ثم أكّده.",
+        "pinSaved": "رمز {who} جاهز.",
+        "handOff": "سلّم الجهاز إلى {who}",
+        "backHome": "العودة إلى الرئيسية"
       },
       "homework": {
         "genericError": "حسنًا، لم ينجح ذلك — لنجرّب مرة أخرى.",
@@ -25061,7 +25117,8 @@
         "tryAgain": "حاول مرة أخرى"
       },
       "pinPad": {
-        "delete": "حذف"
+        "delete": "حذف",
+        "refused": "لم ينجح هذا الرمز. حاول مرة أخرى."
       },
       "switchScan": {
         "scanning": "المسح · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "قل إجابتك أو اكتبها",
         "typeAnswer": "اكتب إجابتك",
-        "submit": "إرسال"
+        "submit": "إرسال",
+        "choiceYes": "نعم",
+        "choiceNotYet": "ليس بعد"
       },
       "learnerHeader": {
         "safeSpace": "مساحة آمنة",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, one {مراجعة واحدة لم تُحتسب بعد} other {# مراجعات لم تُحتسب بعد}}",
         "note": "يعرض كل هدف عمله المُراجَع فقط. إنهاء المشروع لا يعني تحقّق كل الأهداف."
-      }
+      },
+      "draftChoiceTitle": "لديك تغييرات لم تُحفظ بعد.",
+      "keepDraft": "احتفظ بتغييراتي الجديدة",
+      "useSaved": "استخدم عملي المحفوظ",
+      "nothingToSave": "لا يوجد شيء جديد لحفظه بعد.",
+      "emptyNotSaved": "اكتب شيئًا أولًا. عملك المحفوظ ما زال هنا."
     },
     "voice": {
       "goalSaveFailed": "لم نتمكن من حفظ هدفك بعد.",
diff --git a/apps/web/messages/de.json b/apps/web/messages/de.json
index be230adaf..3787e3adf 100644
--- a/apps/web/messages/de.json
+++ b/apps/web/messages/de.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "Puffer eingebaut",
         "energyBody": "Starte mit einem energiearmen Schritt, wenn du müde bist – die Dynamik baut sich auf.",
         "energyTitle": "Energie-Check",
-        "sub": "Große Aufgaben fühlen sich in Häppchen kleiner an. Hake eine ab, wann immer du bereit bist – kein Timer."
+        "sub": "Große Aufgaben fühlen sich in Häppchen kleiner an. Hake eine ab, wann immer du bereit bist – kein Timer.",
+        "empty": "Noch kein Plan. Deine Lehrkraft oder ein Erwachsener kann einen anlegen."
       },
       "sel": {
         "sub": "Es gibt keine falsche Antwort. Wähle die, die passt.",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "Reizarm aus",
         "returnLesson": "Zurück zu meiner Lektion",
         "returnHome": "Zurück zur Startseite",
-        "offline": "Du bist offline. Jedes Werkzeug hier funktioniert trotzdem."
+        "offline": "Du bist offline. Jedes Werkzeug hier funktioniert trotzdem.",
+        "backToLesson": "Zurück zu meiner Lektion"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "Falsch",
         "savedNote": "Wird laufend gespeichert.",
         "notSavedNote": "Noch nicht gespeichert. Deine Antworten sind nur auf diesem Bildschirm."
-      }
+      },
+      "leaveTitle": "Dieses Quiz verlassen? Deine Antworten bleiben auf diesem Gerät gespeichert.",
+      "keepGoing": "Weitermachen",
+      "leaveQuiz": "Quiz verlassen",
+      "reviewUnanswered": "Du hast Frage {list} noch nicht beantwortet.",
+      "answerThem": "Zurück und antworten",
+      "submitAnyway": "Trotzdem abgeben"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "Diese Lektion ist noch nicht bereit. Deine Arbeit ist gespeichert. Wähle fürs Erste etwas anderes.",
           "readyTitle": "Damit kannst du jetzt anfangen",
           "start": "{subject} starten"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "Diese Aufgabe ist gerade nicht auf deiner Liste",
+            "body": "Dein Lernplan wurde geändert. Geh zurück zum Start und such dir die nächste Aufgabe aus."
+          },
+          "iepGoalRemoved": {
+            "title": "Dein Lernweg wurde geändert",
+            "body": "Diese Aufgabe wurde durch einen neuen Schritt ersetzt. Geh zurück zum Start, um weiterzumachen."
+          },
+          "noIepInForce": {
+            "title": "Deine nächste Aufgabe wird vorbereitet",
+            "body": "Schau gleich noch einmal vorbei oder such dir am Start eine andere Aufgabe aus."
+          },
+          "profileUnavailable": {
+            "title": "Kurze Pause",
+            "body": "Deine Stelle ist gespeichert. Versuch es gleich noch einmal."
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "Von einem Erwachsenen eingerichtet · bitte einen Erwachsenen, es zu ändern",
         "askFailed": "Diese Anfrage ist nicht angekommen. Du kannst es noch mal versuchen.",
         "cancelFailed": "Wir konnten diese Anfrage gerade nicht zurücknehmen."
-      }
+      },
+      "signOut": "Abmelden"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "Mach eine ruhige Pause",
-        "recap": [
-          "Die Textaufgabe zum Geld gelöst",
-          "Einen Zahlenstrahl verwendet",
-          "Bei Bedarf um einen Tipp gebeten"
-        ],
         "recapTitle": "Das hast du geschafft",
         "seeRewards": "Meine Belohnungen ansehen",
         "sub": "Du hast heute Konzentration und Ausdauer gezeigt.",
-        "title": "Hausaufgabe erledigt\nTolle Arbeit, Jordan!",
         "growth": "Fortschritt",
         "starsEarned": "+{stars} Sterne verdient ⭐",
         "levelSuffix": "  ·  Stufe {level}",
         "newBadge": "🏅 Neues Abzeichen: {names}",
-        "newBadges": "🏅 Neue Abzeichen: {names}"
+        "newBadges": "🏅 Neue Abzeichen: {names}",
+        "titleLesson": "Lektion geschafft",
+        "titleLessonNamed": "Lektion geschafft\nTolle Arbeit, {name}!",
+        "titleHomework": "Hausaufgabe erledigt",
+        "titleHomeworkNamed": "Hausaufgabe erledigt\nTolle Arbeit, {name}!",
+        "backToToday": "Zurück zu Heute",
+        "recapGoal": "Geübt: {goal}",
+        "recapIndependent": "{solo} von {total} allein geschafft",
+        "recapMinutes": "{count, plural, one {# Minute gelernt} other {# Minuten gelernt}}",
+        "recapHints": "{count, plural, one {# Tipp benutzt} other {# Tipps benutzt}}",
+        "recapNoHints": "Ganz ohne Tipps geschafft",
+        "recapBreaks": "{count, plural, one {# Pause gemacht} other {# Pausen gemacht}}"
       },
       "home": {
         "calm": "Ruhe",
@@ -23469,7 +23501,9 @@
         "progressStale": "Letzte Messung vor über {days} Tagen – Überprüfung fällig",
         "sessionsNoReview": "{done} von {total} Sitzungen · kein Überprüfungstermin erfasst",
         "sessionsNoTotal": "{done} Sitzungen bearbeitet · nächste Überprüfung {review}",
-        "sessionsNoTotalNoReview": "{done} Sitzungen bearbeitet · kein Überprüfungstermin erfasst"
+        "sessionsNoTotalNoReview": "{done} Sitzungen bearbeitet · kein Überprüfungstermin erfasst",
+        "feelingsTitle": "Gefühle zuletzt",
+        "feelingsEmpty": "Keine Gefühls-Check-ins in den letzten 14 Tagen."
       },
       "brainCloneWatch": {
         "confHigh": "Hohe Zuverlässigkeit",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "Dieser Unterstützungsversuch konnte nicht gespeichert werden.",
         "title": "Lernhilfen",
-        "sub": "Hilfen für Legasthenie, Sprache, Konzentration und soziales-emotionales Lernen werden mit dem Lern-Backend synchronisiert.",
+        "sub": "Übe Lesen, Sprechen, Konzentration und Gefühle.",
         "dyslexia": "Lesen",
         "slp": "Sprache",
         "ef": "Konzentration",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "Sprechversuch gespeichert.",
         "focusStepUpdated": "Konzentrationsschritt aktualisiert.",
         "emotionCheckInSaved": "Check-in „{emotion}“ gespeichert.",
-        "masteryToGate": "{pct}% bis Stufe {gate}",
         "blend": "Verbinde {sound}",
         "gotIt": "Verstanden",
         "practiceAgain": "Noch einmal üben",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "{trials} Versuche erfasst",
         "recordTrial": "Versuch erfassen",
         "ok": "OK",
-        "howAreYouFeeling": "Wie fühlst du dich?"
+        "howAreYouFeeling": "Wie fühlst du dich?",
+        "speechUnavailable": "Die Sprechübung kann Versuche noch nicht speichern. Übe weiter laut!",
+        "skillLevel": "Lesen · Stufe {level}",
+        "hearIt": "Anhören",
+        "focusEmpty": "Noch kein Plan. Deine Lehrkraft oder ein Erwachsener kann einen anlegen.",
+        "calmBreak": "Eine ruhige Pause machen",
+        "tellGrownUp": "Einem Erwachsenen sagen",
+        "tellGrownUpBody": "Such dir einen Erwachsenen, dem du vertraust, und erzähl, wie du dich fühlst.",
+        "messageCalming": "Danke, dass du es mir sagst. Es ist okay, sich so zu fühlen.",
+        "messagePositive": "Danke, dass du es mir sagst!",
+        "speechPractice": "Hör zu und sag es dann laut.",
+        "feeling": {
+          "happy": "Fröhlich",
+          "calm": "Ruhig",
+          "worried": "Besorgt",
+          "sad": "Traurig",
+          "frustrated": "Frustriert",
+          "tired": "Müde"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "Bezirk",
@@ -23968,7 +24019,12 @@
           "continue": "Weiter",
           "skip": "Ich habe keins / vorerst überspringen"
         },
-        "continueToPlan": "Weiter zur Tarifauswahl"
+        "continueToPlan": "Weiter zur Tarifauswahl",
+        "pinConfirm": "Geben Sie dieselbe PIN noch einmal ein, um sie für {who} zu bestätigen.",
+        "pinMismatch": "Die beiden PINs stimmen nicht überein. Geben Sie eine neue PIN ein und bestätigen Sie sie.",
+        "pinSaved": "Die PIN von {who} ist bereit.",
+        "handOff": "Gerät an {who} übergeben",
+        "backHome": "Zurück zur Startseite"
       },
       "homework": {
         "genericError": "Hmm, das hat nicht geklappt – versuchen wir es noch mal.",
@@ -25061,7 +25117,8 @@
         "tryAgain": "Erneut versuchen"
       },
       "pinPad": {
-        "delete": "Löschen"
+        "delete": "Löschen",
+        "refused": "Diese PIN hat nicht geklappt. Versuch es noch einmal."
       },
       "switchScan": {
         "scanning": "Abtasten · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "Antwort sagen oder tippen",
         "typeAnswer": "Antwort eingeben",
-        "submit": "Absenden"
+        "submit": "Absenden",
+        "choiceYes": "Ja",
+        "choiceNotYet": "Noch nicht"
       },
       "learnerHeader": {
         "safeSpace": "Sicherer Raum",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, one {# Bewertung zählt noch nicht} other {# Bewertungen zählen noch nicht}}",
         "note": "Jedes Ziel zeigt nur seine eigene bewertete Arbeit. Ein fertiges Projekt heißt nicht, dass alle Ziele erreicht sind."
-      }
+      },
+      "draftChoiceTitle": "Du hast Änderungen, die noch nicht gespeichert sind.",
+      "keepDraft": "Meine neuen Änderungen behalten",
+      "useSaved": "Meine gespeicherte Arbeit verwenden",
+      "nothingToSave": "Noch nichts Neues zum Speichern.",
+      "emptyNotSaved": "Schreib zuerst etwas. Deine gespeicherte Arbeit ist noch da."
     },
     "voice": {
       "goalSaveFailed": "Dein Ziel konnte noch nicht gespeichert werden.",
diff --git a/apps/web/messages/en.json b/apps/web/messages/en.json
index a26298fa2..154342918 100644
--- a/apps/web/messages/en.json
+++ b/apps/web/messages/en.json
@@ -6816,7 +6816,8 @@
         "lowStimOff": "Low-stimulation off",
         "returnLesson": "Back to my lesson",
         "returnHome": "Back to home",
-        "offline": "You're offline. Every tool here still works."
+        "offline": "You're offline. Every tool here still works.",
+        "backToLesson": "Back to my lesson"
       },
       "tools": {
         "breathe": {
@@ -7036,7 +7037,8 @@
         "energyTitle": "Energy check",
         "energyBody": "Start with a low-energy step if youre tired, momentum builds.",
         "bufferTitle": "Buffer built in",
-        "bufferBody": "A 1-day cushion is added before the real deadline, so a hard day never means a missed one."
+        "bufferBody": "A 1-day cushion is added before the real deadline, so a hard day never means a missed one.",
+        "empty": "No plan yet. Your teacher or grown-up can add one."
       },
       "sel": {
         "tag": "Feelings · SEL",
@@ -7144,7 +7146,13 @@
         "falseLabel": "False",
         "savedNote": "Saved as you go.",
         "notSavedNote": "Not saved yet. Your answers are on this screen only."
-      }
+      },
+      "leaveTitle": "Leave this quiz? Your answers stay saved on this device.",
+      "keepGoing": "Keep going",
+      "leaveQuiz": "Leave quiz",
+      "reviewUnanswered": "You have not answered question {list} yet.",
+      "answerThem": "Go back and answer",
+      "submitAnyway": "Submit anyway"
     },
     "lesson": {
       "servingPaused": {
@@ -8058,6 +8066,24 @@
           "notReady": "This lesson isn't ready yet. Your work is saved. Pick something else for now.",
           "readyTitle": "You can start one of these now",
           "start": "Start {subject}"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "This activity isn't on your list right now",
+            "body": "Your learning plan was updated. Head back home to pick your next activity."
+          },
+          "iepGoalRemoved": {
+            "title": "Your learning path was updated",
+            "body": "This activity has been replaced with a newer step. Head back home to continue."
+          },
+          "noIepInForce": {
+            "title": "Your next activity is getting ready",
+            "body": "Check back in a little while or head home to pick another activity."
+          },
+          "profileUnavailable": {
+            "title": "Taking a quick pause",
+            "body": "Your place is saved. Try again in a moment."
+          }
         }
       },
       "bridge": {
@@ -10005,7 +10031,8 @@
         "adultSetBody": "Set up by an adult · ask an adult to change it",
         "askFailed": "That ask did not go through. You can try again.",
         "cancelFailed": "We could not cancel that ask just now."
-      }
+      },
+      "signOut": "Sign out"
     },
     "recognition": {
       "ceremony": {
@@ -23055,21 +23082,26 @@
         }
       },
       "complete": {
-        "title": "Homework complete\nGreat work, Jordan!",
         "sub": "You showed focus and persistence today.",
         "recapTitle": "Here's what you worked through",
-        "recap": [
-          "Solved the money word problem",
-          "Used a number line",
-          "Asked for a hint when needed"
-        ],
         "seeRewards": "See my rewards",
         "calmBreak": "Take a calm break",
         "growth": "growth",
         "starsEarned": "+{stars} stars earned ⭐",
         "levelSuffix": "  ·  Level {level}",
         "newBadge": "🏅 New badge: {names}",
-        "newBadges": "🏅 New badges: {names}"
+        "newBadges": "🏅 New badges: {names}",
+        "titleLesson": "Lesson complete",
+        "titleLessonNamed": "Lesson complete\nGreat work, {name}!",
+        "titleHomework": "Homework complete",
+        "titleHomeworkNamed": "Homework complete\nGreat work, {name}!",
+        "backToToday": "Back to Today",
+        "recapGoal": "Worked on: {goal}",
+        "recapIndependent": "Got {solo} of {total} on your own",
+        "recapMinutes": "{count, plural, one {# minute of learning} other {# minutes of learning}}",
+        "recapHints": "{count, plural, one {Used # hint} other {Used # hints}}",
+        "recapNoHints": "Did it with no hints",
+        "recapBreaks": "{count, plural, one {Took # break} other {Took # breaks}}"
       },
       "calm": {
         "title": "Take a calm moment",
@@ -24677,7 +24709,9 @@
         "progressStale": "Last measured over {days} days ago — due for review",
         "sessionsNoReview": "{done} of {total} sessions · no review date recorded",
         "sessionsNoTotal": "{done} sessions worked · next review {review}",
-        "sessionsNoTotalNoReview": "{done} sessions worked · no review date recorded"
+        "sessionsNoTotalNoReview": "{done} sessions worked · no review date recorded",
+        "feelingsTitle": "Recent feelings",
+        "feelingsEmpty": "No feelings check-ins in the last 14 days."
       },
       "brainInsights": {
         "title": "Learning insights",
@@ -24923,7 +24957,7 @@
       "specialNeeds": {
         "saveError": "Could not save that support attempt.",
         "title": "Learning supports",
-        "sub": "Dyslexia, speech, focus, and SEL supports sync with the learning backend.",
+        "sub": "Practice reading, speech, focus and feelings.",
         "dyslexia": "Reading",
         "slp": "Speech",
         "ef": "Focus",
@@ -24933,7 +24967,6 @@
         "speechTrialSaved": "Speech trial saved.",
         "focusStepUpdated": "Focus step updated.",
         "emotionCheckInSaved": "{emotion} check-in saved.",
-        "masteryToGate": "{pct}% to gate {gate}",
         "blend": "Blend {sound}",
         "gotIt": "Got it",
         "practiceAgain": "Practice again",
@@ -24941,7 +24974,25 @@
         "trialsRecorded": "{trials} trials recorded",
         "recordTrial": "Record trial",
         "ok": "OK",
-        "howAreYouFeeling": "How are you feeling?"
+        "howAreYouFeeling": "How are you feeling?",
+        "speechUnavailable": "Speech practice can't save tries yet. Keep practising out loud!",
+        "skillLevel": "Reading · Level {level}",
+        "hearIt": "Hear it",
+        "focusEmpty": "No plan yet. Your teacher or grown-up can add one.",
+        "calmBreak": "Take a calm break",
+        "tellGrownUp": "Tell a grown-up",
+        "tellGrownUpBody": "Find a grown-up you trust and tell them how you feel.",
+        "messageCalming": "Thank you for telling me. It's okay to feel that way.",
+        "messagePositive": "Thanks for checking in!",
+        "speechPractice": "Listen, then say it out loud.",
+        "feeling": {
+          "happy": "Happy",
+          "calm": "Calm",
+          "worried": "Worried",
+          "sad": "Sad",
+          "frustrated": "Frustrated",
+          "tired": "Tired"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "District",
@@ -25217,7 +25268,12 @@
           "continue": "Continue",
           "skip": "I don't have one / skip for now"
         },
-        "continueToPlan": "Continue to choose a plan"
+        "continueToPlan": "Continue to choose a plan",
+        "pinConfirm": "Enter the same PIN again to confirm it for {who}.",
+        "pinMismatch": "The two PINs didn't match. Enter a new PIN, then confirm it.",
+        "pinSaved": "{who}'s PIN is ready.",
+        "handOff": "Hand the device to {who}",
+        "backHome": "Back to home"
       },
       "homework": {
         "genericError": "Hmm, that didn't work — let's try again.",
@@ -26215,7 +26271,8 @@
         "tryAgain": "Try again"
       },
       "pinPad": {
-        "delete": "Delete"
+        "delete": "Delete",
+        "refused": "That PIN didn't work. Try again."
       },
       "switchScan": {
         "scanning": "Scanning · {index}/{total}",
@@ -26228,7 +26285,9 @@
       "tutorSurface": {
         "sayOrType": "Say or type your answer",
         "typeAnswer": "Type your answer",
-        "submit": "Submit"
+        "submit": "Submit",
+        "choiceYes": "Yes",
+        "choiceNotYet": "Not yet"
       },
       "learnerHeader": {
         "safeSpace": "Safe Space",
@@ -33829,7 +33888,12 @@
         },
         "notCounted": "{count, plural, one {# review isn't counted yet} other {# reviews aren't counted yet}}",
         "note": "Each goal shows only its own reviewed work. Finishing the project doesn't mean every goal is met."
-      }
+      },
+      "draftChoiceTitle": "You have changes that are not saved yet.",
+      "keepDraft": "Keep my new changes",
+      "useSaved": "Use my saved work",
+      "nothingToSave": "Nothing new to save yet.",
+      "emptyNotSaved": "Write something first. Your saved work is still here."
     },
     "voice": {
       "goalSaveFailed": "We couldn’t save your goal yet.",
diff --git a/apps/web/messages/es.json b/apps/web/messages/es.json
index 0598abf54..30aae3bc4 100644
--- a/apps/web/messages/es.json
+++ b/apps/web/messages/es.json
@@ -2791,7 +2791,8 @@
         "bufferTitle": "Margen incorporado",
         "energyBody": "Si estás cansado, empieza con un paso de poca energía: el impulso se va creando.",
         "energyTitle": "Chequeo de energía",
-        "sub": "Las tareas grandes se sienten más pequeñas en partes. Marca una cuando estés listo: sin temporizador."
+        "sub": "Las tareas grandes se sienten más pequeñas en partes. Marca una cuando estés listo: sin temporizador.",
+        "empty": "Aún no hay plan. Tu maestro o un adulto puede crear uno."
       },
       "sel": {
         "sub": "No hay respuestas incorrectas. Elige la que mejor te encaje.",
@@ -2829,7 +2830,8 @@
         "lowStimOff": "Modo tranquilo desactivado",
         "returnLesson": "Volver a mi lección",
         "returnHome": "Volver al inicio",
-        "offline": "Estás sin conexión. Todas las herramientas de aquí siguen funcionando."
+        "offline": "Estás sin conexión. Todas las herramientas de aquí siguen funcionando.",
+        "backToLesson": "Volver a mi lección"
       },
       "tools": {
         "breathe": {
@@ -3118,7 +3120,13 @@
         "falseLabel": "Falso",
         "savedNote": "Se guarda mientras avanzas.",
         "notSavedNote": "Todavía no se guarda. Tus respuestas están solo en esta pantalla."
-      }
+      },
+      "leaveTitle": "¿Salir de este cuestionario? Tus respuestas quedan guardadas en este dispositivo.",
+      "keepGoing": "Seguir",
+      "leaveQuiz": "Salir del cuestionario",
+      "reviewUnanswered": "Aún no respondiste la pregunta {list}.",
+      "answerThem": "Volver y responder",
+      "submitAnyway": "Enviar de todos modos"
     },
     "lesson": {
       "servingPaused": {
@@ -4032,6 +4040,24 @@
           "notReady": "Esta lección aún no está lista. Tu trabajo está guardado. Elige otra cosa por ahora.",
           "readyTitle": "Puedes empezar una de estas ahora",
           "start": "Empezar {subject}"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "Esta actividad no está en tu lista ahora",
+            "body": "Tu plan de aprendizaje cambió. Vuelve al inicio para elegir tu próxima actividad."
+          },
+          "iepGoalRemoved": {
+            "title": "Tu camino de aprendizaje cambió",
+            "body": "Esta actividad se cambió por un paso nuevo. Vuelve al inicio para seguir."
+          },
+          "noIepInForce": {
+            "title": "Tu próxima actividad se está preparando",
+            "body": "Vuelve en un rato o ve al inicio para elegir otra actividad."
+          },
+          "profileUnavailable": {
+            "title": "Una pausa rápida",
+            "body": "Guardamos tu lugar. Inténtalo de nuevo en un momento."
+          }
         }
       },
       "bridge": {
@@ -5979,7 +6005,8 @@
         "adultSetBody": "Lo configuró una persona adulta · pídele que lo cambie",
         "askFailed": "Esa petición no llegó. Puedes intentarlo de nuevo.",
         "cancelFailed": "No pudimos cancelar esa petición ahora."
-      }
+      },
+      "signOut": "Cerrar sesión"
     },
     "recognition": {
       "ceremony": {
@@ -21930,20 +21957,25 @@
       },
       "complete": {
         "calmBreak": "Tómate un descanso tranquilo",
-        "recap": [
-          "Resolviste el problema de matemáticas sobre dinero",
-          "Usaste una recta numérica",
-          "Pediste una pista cuando la necesitabas"
-        ],
         "recapTitle": "Esto es lo que lograste",
         "seeRewards": "Ver mis recompensas",
         "sub": "Hoy mostraste concentración y constancia.",
-        "title": "Tarea completada\n¡Buen trabajo, Jordan!",
         "growth": "progreso",
         "starsEarned": "+{stars} estrellas ganadas ⭐",
         "levelSuffix": "  ·  Nivel {level}",
         "newBadge": "🏅 Nueva insignia: {names}",
-        "newBadges": "🏅 Nuevas insignias: {names}"
+        "newBadges": "🏅 Nuevas insignias: {names}",
+        "titleLesson": "Lección completada",
+        "titleLessonNamed": "Lección completada\n¡Buen trabajo, {name}!",
+        "titleHomework": "Tarea completada",
+        "titleHomeworkNamed": "Tarea completada\n¡Buen trabajo, {name}!",
+        "backToToday": "Volver a Hoy",
+        "recapGoal": "Practicaste: {goal}",
+        "recapIndependent": "Hiciste {solo} de {total} por tu cuenta",
+        "recapMinutes": "{count, plural, one {# minuto de aprendizaje} other {# minutos de aprendizaje}}",
+        "recapHints": "{count, plural, one {Usaste # pista} other {Usaste # pistas}}",
+        "recapNoHints": "Lo hiciste sin pistas",
+        "recapBreaks": "{count, plural, one {Tomaste # descanso} other {Tomaste # descansos}}"
       },
       "home": {
         "calm": "Calma",
@@ -23523,7 +23555,9 @@
         "progressStale": "Última medición hace más de {days} días: toca revisar",
         "sessionsNoReview": "{done} de {total} sesiones · sin fecha de revisión registrada",
         "sessionsNoTotal": "{done} sesiones trabajadas · próxima revisión {review}",
-        "sessionsNoTotalNoReview": "{done} sesiones trabajadas · sin fecha de revisión registrada"
+        "sessionsNoTotalNoReview": "{done} sesiones trabajadas · sin fecha de revisión registrada",
+        "feelingsTitle": "Sentimientos recientes",
+        "feelingsEmpty": "Sin registros de sentimientos en los últimos 14 días."
       },
       "brainCloneWatch": {
         "confHigh": "Confianza alta",
@@ -23728,7 +23762,7 @@
       "specialNeeds": {
         "saveError": "No se pudo guardar ese intento de apoyo.",
         "title": "Apoyos de aprendizaje",
-        "sub": "Los apoyos de dislexia, habla, concentración y SEL se sincronizan con el backend de aprendizaje.",
+        "sub": "Practica lectura, habla, concentración y sentimientos.",
         "dyslexia": "Lectura",
         "slp": "Habla",
         "ef": "Concentración",
@@ -23738,7 +23772,6 @@
         "speechTrialSaved": "Ensayo de habla guardado.",
         "focusStepUpdated": "Paso de concentración actualizado.",
         "emotionCheckInSaved": "Registro de {emotion} guardado.",
-        "masteryToGate": "{pct}% para el nivel {gate}",
         "blend": "Combina {sound}",
         "gotIt": "¡Lo tengo!",
         "practiceAgain": "Practicar de nuevo",
@@ -23746,7 +23779,25 @@
         "trialsRecorded": "{trials} ensayos registrados",
         "recordTrial": "Registrar ensayo",
         "ok": "Listo",
-        "howAreYouFeeling": "¿Cómo te sientes?"
+        "howAreYouFeeling": "¿Cómo te sientes?",
+        "speechUnavailable": "La práctica del habla todavía no puede guardar intentos. ¡Sigue practicando en voz alta!",
+        "skillLevel": "Lectura · Nivel {level}",
+        "hearIt": "Escuchar",
+        "focusEmpty": "Aún no hay plan. Tu maestro o un adulto puede crear uno.",
+        "calmBreak": "Tomar una pausa tranquila",
+        "tellGrownUp": "Decírselo a un adulto",
+        "tellGrownUpBody": "Busca a un adulto de confianza y cuéntale cómo te sientes.",
+        "messageCalming": "Gracias por contármelo. Está bien sentirse así.",
+        "messagePositive": "¡Gracias por contarme cómo estás!",
+        "speechPractice": "Escucha y luego dilo en voz alta.",
+        "feeling": {
+          "happy": "Feliz",
+          "calm": "Tranquilo",
+          "worried": "Preocupado",
+          "sad": "Triste",
+          "frustrated": "Frustrado",
+          "tired": "Cansado"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "Distrito",
@@ -24022,7 +24073,12 @@
           "continue": "Continuar",
           "skip": "No tengo uno / omitir por ahora"
         },
-        "continueToPlan": "Continuar para elegir un plan"
+        "continueToPlan": "Continuar para elegir un plan",
+        "pinConfirm": "Vuelve a introducir el mismo PIN para confirmarlo para {who}.",
+        "pinMismatch": "Los dos PIN no coinciden. Introduce un PIN nuevo y luego confírmalo.",
+        "pinSaved": "El PIN de {who} está listo.",
+        "handOff": "Dale el dispositivo a {who}",
+        "backHome": "Volver al inicio"
       },
       "homework": {
         "genericError": "Mmm, eso no funcionó. ¡Intentémoslo de nuevo!",
@@ -25115,7 +25171,8 @@
         "tryAgain": "Reintentar"
       },
       "pinPad": {
-        "delete": "Borrar"
+        "delete": "Borrar",
+        "refused": "Ese PIN no funcionó. Inténtalo de nuevo."
       },
       "switchScan": {
         "scanning": "Escaneando · {index}/{total}",
@@ -25128,7 +25185,9 @@
       "tutorSurface": {
         "sayOrType": "Di o escribe tu respuesta",
         "typeAnswer": "Escribe tu respuesta",
-        "submit": "Enviar"
+        "submit": "Enviar",
+        "choiceYes": "Sí",
+        "choiceNotYet": "Todavía no"
       },
       "learnerHeader": {
         "safeSpace": "Espacio seguro",
@@ -33831,7 +33890,12 @@
         },
         "notCounted": "{count, plural, one {# revisión aún no cuenta} other {# revisiones aún no cuentan}}",
         "note": "Cada objetivo muestra solo su propio trabajo revisado. Terminar el proyecto no significa que se lograron todos los objetivos."
-      }
+      },
+      "draftChoiceTitle": "Tienes cambios que aún no se han guardado.",
+      "keepDraft": "Quedarme con mis cambios nuevos",
+      "useSaved": "Usar mi trabajo guardado",
+      "nothingToSave": "Todavía no hay nada nuevo que guardar.",
+      "emptyNotSaved": "Escribe algo primero. Tu trabajo guardado sigue aquí."
     },
     "voice": {
       "goalSaveFailed": "Aún no pudimos guardar tu objetivo.",
diff --git a/apps/web/messages/fr.json b/apps/web/messages/fr.json
index 83dfdf946..f57706303 100644
--- a/apps/web/messages/fr.json
+++ b/apps/web/messages/fr.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "Marge intégrée",
         "energyBody": "Commence par une étape peu exigeante si tu es fatigué — l'élan se construit.",
         "energyTitle": "Bilan d'énergie",
-        "sub": "Les grandes tâches paraissent plus petites en morceaux. Coche-en une quand tu te sens prêt — pas de minuteur."
+        "sub": "Les grandes tâches paraissent plus petites en morceaux. Coche-en une quand tu te sens prêt — pas de minuteur.",
+        "empty": "Pas encore de plan. Ton enseignant ou un adulte peut en créer un."
       },
       "sel": {
         "sub": "Il n'y a pas de mauvaise réponse. Choisis celle qui te convient.",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "Mode apaisé désactivé",
         "returnLesson": "Retour à ma leçon",
         "returnHome": "Retour à l'accueil",
-        "offline": "Tu es hors ligne. Tous les outils ici fonctionnent quand même."
+        "offline": "Tu es hors ligne. Tous les outils ici fonctionnent quand même.",
+        "backToLesson": "Retour à ma leçon"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "Faux",
         "savedNote": "Enregistré au fur et à mesure.",
         "notSavedNote": "Pas encore enregistré. Tes réponses sont seulement sur cet écran."
-      }
+      },
+      "leaveTitle": "Quitter ce quiz ? Tes réponses restent enregistrées sur cet appareil.",
+      "keepGoing": "Continuer",
+      "leaveQuiz": "Quitter le quiz",
+      "reviewUnanswered": "Tu n'as pas encore répondu à la question {list}.",
+      "answerThem": "Revenir et répondre",
+      "submitAnyway": "Envoyer quand même"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "Cette leçon n’est pas encore prête. Ton travail est enregistré. Choisis autre chose pour l’instant.",
           "readyTitle": "Tu peux commencer l’une de celles-ci maintenant",
           "start": "Commencer {subject}"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "Cette activité n’est pas sur ta liste pour l’instant",
+            "body": "Ton plan a changé. Retourne à l’accueil pour choisir ta prochaine activité."
+          },
+          "iepGoalRemoved": {
+            "title": "Ton parcours a changé",
+            "body": "Cette activité a été remplacée par une nouvelle étape. Retourne à l’accueil pour continuer."
+          },
+          "noIepInForce": {
+            "title": "Ta prochaine activité se prépare",
+            "body": "Reviens un peu plus tard ou retourne à l’accueil pour choisir une autre activité."
+          },
+          "profileUnavailable": {
+            "title": "Petite pause",
+            "body": "Ta place est gardée. Réessaie dans un instant."
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "Configuré par un adulte · demande à un adulte pour le changer",
         "askFailed": "Cette demande n'est pas passée. Tu peux réessayer.",
         "cancelFailed": "Nous n'avons pas pu annuler cette demande pour l'instant."
-      }
+      },
+      "signOut": "Se déconnecter"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "Faire une pause au calme",
-        "recap": [
-          "Résolu le problème d'argent",
-          "Utilisé une droite numérique",
-          "Demandé un indice quand il le fallait"
-        ],
         "recapTitle": "Voici ce que tu as accompli",
         "seeRewards": "Voir mes récompenses",
         "sub": "Tu as fait preuve de concentration et de persévérance aujourd'hui.",
-        "title": "Devoirs terminés\nBeau travail, Jordan !",
         "growth": "progression",
         "starsEarned": "+{stars} étoiles gagnées ⭐",
         "levelSuffix": "  ·  Niveau {level}",
         "newBadge": "🏅 Nouveau badge : {names}",
-        "newBadges": "🏅 Nouveaux badges : {names}"
+        "newBadges": "🏅 Nouveaux badges : {names}",
+        "titleLesson": "Leçon terminée",
+        "titleLessonNamed": "Leçon terminée\nBeau travail, {name} !",
+        "titleHomework": "Devoirs terminés",
+        "titleHomeworkNamed": "Devoirs terminés\nBeau travail, {name} !",
+        "backToToday": "Retour à Aujourd’hui",
+        "recapGoal": "Tu as travaillé : {goal}",
+        "recapIndependent": "{solo} sur {total} réussis tout seul",
+        "recapMinutes": "{count, plural, one {# minute d’apprentissage} other {# minutes d’apprentissage}}",
+        "recapHints": "{count, plural, one {# indice utilisé} other {# indices utilisés}}",
+        "recapNoHints": "Fait sans aucun indice",
+        "recapBreaks": "{count, plural, one {# pause prise} other {# pauses prises}}"
       },
       "home": {
         "calm": "Calme",
@@ -23469,7 +23501,9 @@
         "progressStale": "Dernière mesure il y a plus de {days} jours — à revoir",
         "sessionsNoReview": "{done} sur {total} séances · aucune date de revue enregistrée",
         "sessionsNoTotal": "{done} séances travaillées · prochaine revue {review}",
-        "sessionsNoTotalNoReview": "{done} séances travaillées · aucune date de revue enregistrée"
+        "sessionsNoTotalNoReview": "{done} séances travaillées · aucune date de revue enregistrée",
+        "feelingsTitle": "Émotions récentes",
+        "feelingsEmpty": "Aucun relevé d'émotion ces 14 derniers jours."
       },
       "brainCloneWatch": {
         "confHigh": "Confiance élevée",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "Impossible d'enregistrer cette tentative de soutien.",
         "title": "Aides à l'apprentissage",
-        "sub": "Les aides pour la dyslexie, la parole, la concentration et l'apprentissage socio-émotionnel se synchronisent avec le backend d'apprentissage.",
+        "sub": "Entraîne-toi à lire, parler, te concentrer et dire ce que tu ressens.",
         "dyslexia": "Lecture",
         "slp": "Parole",
         "ef": "Concentration",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "Essai de parole enregistré.",
         "focusStepUpdated": "Étape de concentration mise à jour.",
         "emotionCheckInSaved": "Bilan « {emotion} » enregistré.",
-        "masteryToGate": "{pct}% jusqu'au palier {gate}",
         "blend": "Assemble {sound}",
         "gotIt": "Compris",
         "practiceAgain": "S'entraîner encore",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "{trials} essais enregistrés",
         "recordTrial": "Enregistrer l'essai",
         "ok": "OK",
-        "howAreYouFeeling": "Comment te sens-tu ?"
+        "howAreYouFeeling": "Comment te sens-tu ?",
+        "speechUnavailable": "L’entraînement à la parole ne peut pas encore enregistrer tes essais. Continue à t’entraîner à voix haute !",
+        "skillLevel": "Lecture · Niveau {level}",
+        "hearIt": "Écouter",
+        "focusEmpty": "Pas encore de plan. Ton enseignant ou un adulte peut en créer un.",
+        "calmBreak": "Faire une pause calme",
+        "tellGrownUp": "Le dire à un adulte",
+        "tellGrownUpBody": "Trouve un adulte de confiance et dis-lui ce que tu ressens.",
+        "messageCalming": "Merci de me l'avoir dit. C'est normal de ressentir ça.",
+        "messagePositive": "Merci de m'avoir dit comment tu vas !",
+        "speechPractice": "Écoute, puis dis-le à voix haute.",
+        "feeling": {
+          "happy": "Content",
+          "calm": "Calme",
+          "worried": "Inquiet",
+          "sad": "Triste",
+          "frustrated": "Frustré",
+          "tired": "Fatigué"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "Secteur",
@@ -23968,7 +24019,12 @@
           "continue": "Continuer",
           "skip": "Je n'en ai pas / passer pour l'instant"
         },
-        "continueToPlan": "Continuer vers le choix du forfait"
+        "continueToPlan": "Continuer vers le choix du forfait",
+        "pinConfirm": "Saisissez à nouveau le même code pour le confirmer pour {who}.",
+        "pinMismatch": "Les deux codes ne correspondent pas. Saisissez un nouveau code, puis confirmez-le.",
+        "pinSaved": "Le code de {who} est prêt.",
+        "handOff": "Donner l’appareil à {who}",
+        "backHome": "Retour à l’accueil"
       },
       "homework": {
         "genericError": "Hmm, ça n’a pas marché — réessayons.",
@@ -25061,7 +25117,8 @@
         "tryAgain": "Réessayer"
       },
       "pinPad": {
-        "delete": "Supprimer"
+        "delete": "Supprimer",
+        "refused": "Ce code n’a pas marché. Réessaie."
       },
       "switchScan": {
         "scanning": "Balayage · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "Dites ou saisissez votre réponse",
         "typeAnswer": "Saisissez votre réponse",
-        "submit": "Envoyer"
+        "submit": "Envoyer",
+        "choiceYes": "Oui",
+        "choiceNotYet": "Pas encore"
       },
       "learnerHeader": {
         "safeSpace": "Espace sûr",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, one {# évaluation n’est pas encore comptée} other {# évaluations ne sont pas encore comptées}}",
         "note": "Chaque objectif ne montre que son propre travail évalué. Finir le projet ne veut pas dire que tous les objectifs sont atteints."
-      }
+      },
+      "draftChoiceTitle": "Tu as des modifications qui ne sont pas encore enregistrées.",
+      "keepDraft": "Garder mes nouvelles modifications",
+      "useSaved": "Utiliser mon travail enregistré",
+      "nothingToSave": "Rien de nouveau à enregistrer pour l'instant.",
+      "emptyNotSaved": "Écris quelque chose d'abord. Ton travail enregistré est toujours là."
     },
     "voice": {
       "goalSaveFailed": "Nous n’avons pas encore pu enregistrer ton objectif.",
diff --git a/apps/web/messages/hi.json b/apps/web/messages/hi.json
index bc680f94d..08898fa96 100644
--- a/apps/web/messages/hi.json
+++ b/apps/web/messages/hi.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "बफ़र अंतर्निहित",
         "energyBody": "अगर थके हो तो कम-ऊर्जा वाले चरण से शुरू करो — गति बनती जाती है।",
         "energyTitle": "ऊर्जा जाँच",
-        "sub": "बड़े कार्य टुकड़ों में छोटे लगते हैं। जब भी तैयार हो, एक पर निशान लगाओ — कोई टाइमर नहीं।"
+        "sub": "बड़े कार्य टुकड़ों में छोटे लगते हैं। जब भी तैयार हो, एक पर निशान लगाओ — कोई टाइमर नहीं।",
+        "empty": "अभी कोई योजना नहीं है। तुम्हारे शिक्षक या कोई बड़ा इसे जोड़ सकते हैं।"
       },
       "sel": {
         "sub": "कोई गलत उत्तर नहीं है। वह चुनो जो सही बैठता है।",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "कम-उत्तेजना बंद",
         "returnLesson": "मेरे पाठ पर वापस",
         "returnHome": "होम पर वापस",
-        "offline": "तुम ऑफ़लाइन हो। यहाँ का हर साधन फिर भी काम करता है।"
+        "offline": "तुम ऑफ़लाइन हो। यहाँ का हर साधन फिर भी काम करता है।",
+        "backToLesson": "मेरे पाठ पर वापस"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "गलत",
         "savedNote": "चलते-चलते सहेजा जाता है।",
         "notSavedNote": "अभी सहेजा नहीं गया। तुम्हारे जवाब सिर्फ इसी स्क्रीन पर हैं।"
-      }
+      },
+      "leaveTitle": "यह क्विज़ छोड़ना है? तुम्हारे जवाब इस डिवाइस पर सहेजे रहेंगे।",
+      "keepGoing": "जारी रखो",
+      "leaveQuiz": "क्विज़ छोड़ो",
+      "reviewUnanswered": "तुमने अभी प्रश्न {list} का जवाब नहीं दिया है।",
+      "answerThem": "वापस जाकर जवाब दो",
+      "submitAnyway": "फिर भी जमा करो"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "यह पाठ अभी तैयार नहीं है। तुम्हारा काम सुरक्षित है। अभी के लिए कुछ और चुनो।",
           "readyTitle": "तुम इनमें से कोई एक अभी शुरू कर सकते हो",
           "start": "{subject} शुरू करो"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "यह गतिविधि अभी आपकी सूची में नहीं है",
+            "body": "आपकी सीखने की योजना बदल गई है। अगली गतिविधि चुनने के लिए होम पर वापस जाएँ।"
+          },
+          "iepGoalRemoved": {
+            "title": "आपका सीखने का रास्ता बदल गया है",
+            "body": "इस गतिविधि की जगह एक नया कदम आ गया है। आगे बढ़ने के लिए होम पर वापस जाएँ।"
+          },
+          "noIepInForce": {
+            "title": "आपकी अगली गतिविधि तैयार हो रही है",
+            "body": "थोड़ी देर बाद देखें या दूसरी गतिविधि चुनने के लिए होम पर जाएँ।"
+          },
+          "profileUnavailable": {
+            "title": "छोटा सा ब्रेक",
+            "body": "आपकी जगह सेव है। थोड़ी देर में फिर से कोशिश करें।"
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "एक बड़े ने सेट किया · बदलने के लिए किसी बड़े से कहो",
         "askFailed": "वह पूछना पहुँचा नहीं। तुम फिर से कोशिश कर सकते हो।",
         "cancelFailed": "हम वह पूछना अभी रद्द नहीं कर पाए।"
-      }
+      },
+      "signOut": "साइन आउट करें"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "एक शांत विराम लें",
-        "recap": [
-          "पैसे वाली शब्द-समस्या हल की",
-          "एक संख्या रेखा का उपयोग किया",
-          "ज़रूरत पड़ने पर संकेत माँगा"
-        ],
         "recapTitle": "आपने जो पूरा किया, वह यहाँ है",
         "seeRewards": "मेरे पुरस्कार देखें",
         "sub": "आपने आज एकाग्रता और लगन दिखाई।",
-        "title": "होमवर्क पूरा हुआ\nबहुत बढ़िया काम, Jordan!",
         "growth": "प्रगति",
         "starsEarned": "+{stars} सितारे मिले ⭐",
         "levelSuffix": "  ·  स्तर {level}",
         "newBadge": "🏅 नया बैज: {names}",
-        "newBadges": "🏅 नए बैज: {names}"
+        "newBadges": "🏅 नए बैज: {names}",
+        "titleLesson": "पाठ पूरा हुआ",
+        "titleLessonNamed": "पाठ पूरा हुआ\nबहुत बढ़िया काम, {name}!",
+        "titleHomework": "होमवर्क पूरा हुआ",
+        "titleHomeworkNamed": "होमवर्क पूरा हुआ\nबहुत बढ़िया काम, {name}!",
+        "backToToday": "आज पर वापस जाएँ",
+        "recapGoal": "आपने अभ्यास किया: {goal}",
+        "recapIndependent": "{total} में से {solo} खुद से किए",
+        "recapMinutes": "{count, plural, one {# मिनट सीखा} other {# मिनट सीखा}}",
+        "recapHints": "{count, plural, one {# संकेत लिया} other {# संकेत लिए}}",
+        "recapNoHints": "बिना किसी संकेत के किया",
+        "recapBreaks": "{count, plural, one {# ब्रेक लिया} other {# ब्रेक लिए}}"
       },
       "home": {
         "calm": "शांत",
@@ -23469,7 +23501,9 @@
         "progressStale": "अंतिम माप {days} दिन से अधिक पुराना — समीक्षा आवश्यक",
         "sessionsNoReview": "{total} में से {done} सत्र · कोई समीक्षा तिथि दर्ज नहीं",
         "sessionsNoTotal": "{done} सत्र किए गए · अगली समीक्षा {review}",
-        "sessionsNoTotalNoReview": "{done} सत्र किए गए · कोई समीक्षा तिथि दर्ज नहीं"
+        "sessionsNoTotalNoReview": "{done} सत्र किए गए · कोई समीक्षा तिथि दर्ज नहीं",
+        "feelingsTitle": "हाल की भावनाएँ",
+        "feelingsEmpty": "पिछले 14 दिनों में कोई भावना चेक-इन नहीं।"
       },
       "brainCloneWatch": {
         "confHigh": "उच्च विश्वास",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "उस सहायता प्रयास को सहेजा नहीं जा सका।",
         "title": "सीखने में सहायता",
-        "sub": "डिस्लेक्सिया, वाणी, ध्यान और SEL सहायता, सीखने के बैकएंड के साथ सिंक होती हैं।",
+        "sub": "पढ़ना, बोलना, ध्यान और भावनाओं का अभ्यास करें।",
         "dyslexia": "पठन",
         "slp": "वाणी",
         "ef": "ध्यान",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "वाणी परीक्षण सहेजा गया।",
         "focusStepUpdated": "ध्यान चरण अपडेट किया गया।",
         "emotionCheckInSaved": "{emotion} चेक-इन सहेजा गया।",
-        "masteryToGate": "स्तर {gate} तक {pct}%",
         "blend": "{sound} को मिलाएँ",
         "gotIt": "समझ गया",
         "practiceAgain": "फिर से अभ्यास करें",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "{trials} परीक्षण दर्ज किए गए",
         "recordTrial": "परीक्षण दर्ज करें",
         "ok": "ठीक",
-        "howAreYouFeeling": "आप कैसा महसूस कर रहे हैं?"
+        "howAreYouFeeling": "आप कैसा महसूस कर रहे हैं?",
+        "speechUnavailable": "बोलने का अभ्यास अभी कोशिशें सेव नहीं कर सकता। ज़ोर से अभ्यास करते रहें!",
+        "skillLevel": "पढ़ना · स्तर {level}",
+        "hearIt": "सुनो",
+        "focusEmpty": "अभी कोई योजना नहीं है। तुम्हारे शिक्षक या कोई बड़ा इसे जोड़ सकते हैं।",
+        "calmBreak": "शांत ब्रेक लो",
+        "tellGrownUp": "किसी बड़े को बताओ",
+        "tellGrownUpBody": "किसी भरोसेमंद बड़े को ढूँढो और बताओ कि तुम कैसा महसूस कर रहे हो।",
+        "messageCalming": "बताने के लिए धन्यवाद। ऐसा महसूस करना ठीक है।",
+        "messagePositive": "बताने के लिए धन्यवाद!",
+        "speechPractice": "सुनो, फिर ज़ोर से बोलो।",
+        "feeling": {
+          "happy": "खुश",
+          "calm": "शांत",
+          "worried": "चिंतित",
+          "sad": "उदास",
+          "frustrated": "परेशान",
+          "tired": "थका हुआ"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "ज़िला",
@@ -23968,7 +24019,12 @@
           "continue": "जारी रखें",
           "skip": "मेरे पास नहीं है / अभी के लिए छोड़ें"
         },
-        "continueToPlan": "योजना चुनने के लिए आगे बढ़ें"
+        "continueToPlan": "योजना चुनने के लिए आगे बढ़ें",
+        "pinConfirm": "{who} के लिए पुष्टि करने हेतु वही पिन फिर से दर्ज करें।",
+        "pinMismatch": "दोनों पिन मेल नहीं खाते। नया पिन दर्ज करें, फिर उसकी पुष्टि करें।",
+        "pinSaved": "{who} का पिन तैयार है।",
+        "handOff": "डिवाइस {who} को दें",
+        "backHome": "होम पर वापस जाएँ"
       },
       "homework": {
         "genericError": "हम्म, यह काम नहीं आया — चलो फिर से कोशिश करें।",
@@ -25061,7 +25117,8 @@
         "tryAgain": "फिर कोशिश करें"
       },
       "pinPad": {
-        "delete": "मिटाएँ"
+        "delete": "मिटाएँ",
+        "refused": "यह पिन काम नहीं किया। फिर से कोशिश करें।"
       },
       "switchScan": {
         "scanning": "स्कैनिंग · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "अपना उत्तर बोलें या टाइप करें",
         "typeAnswer": "अपना उत्तर टाइप करें",
-        "submit": "सबमिट करें"
+        "submit": "सबमिट करें",
+        "choiceYes": "हाँ",
+        "choiceNotYet": "अभी नहीं"
       },
       "learnerHeader": {
         "safeSpace": "सुरक्षित स्थान",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, one {# समीक्षा अभी गिनी नहीं गई} other {# समीक्षाएँ अभी गिनी नहीं गईं}}",
         "note": "हर लक्ष्य सिर्फ़ अपना जाँचा गया काम दिखाता है। प्रोजेक्ट पूरा होने का मतलब यह नहीं कि सारे लक्ष्य पूरे हो गए।"
-      }
+      },
+      "draftChoiceTitle": "तुम्हारे कुछ बदलाव अभी सहेजे नहीं गए हैं।",
+      "keepDraft": "मेरे नए बदलाव रखो",
+      "useSaved": "मेरा सहेजा हुआ काम इस्तेमाल करो",
+      "nothingToSave": "अभी सहेजने के लिए कुछ नया नहीं है।",
+      "emptyNotSaved": "पहले कुछ लिखो। तुम्हारा सहेजा हुआ काम अभी भी यहाँ है।"
     },
     "voice": {
       "goalSaveFailed": "आपका लक्ष्य अभी सहेज नहीं पाए।",
diff --git a/apps/web/messages/ja.json b/apps/web/messages/ja.json
index 4fb77331b..f9716b0cc 100644
--- a/apps/web/messages/ja.json
+++ b/apps/web/messages/ja.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "よゆうを組み込み済み",
         "energyBody": "つかれているときは、かるいステップから始めよう — だんだんちょうしが出てくるよ。",
         "energyTitle": "エネルギーチェック",
-        "sub": "大きなしごとも、こまかく分ければ小さく感じるよ。じゅんびができたら、ひとつずつチェックしてね — タイマーはなし。"
+        "sub": "大きなしごとも、こまかく分ければ小さく感じるよ。じゅんびができたら、ひとつずつチェックしてね — タイマーはなし。",
+        "empty": "まだ けいかくは ありません。せんせいか おとなの ひとが つくれます。"
       },
       "sel": {
         "sub": "まちがった答えはないよ。じぶんにあうものをえらんでね。",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "低刺激モード オフ",
         "returnLesson": "レッスンにもどる",
         "returnHome": "ホームにもどる",
-        "offline": "オフラインだよ。ここのツールはぜんぶ使えるよ。"
+        "offline": "オフラインだよ。ここのツールはぜんぶ使えるよ。",
+        "backToLesson": "レッスンに もどる"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "× ちがう",
         "savedNote": "進むたびに保存しているよ。",
         "notSavedNote": "まだ保存できていないよ。答えはこの画面だけにあるよ。"
-      }
+      },
+      "leaveTitle": "このクイズを やめますか？こたえは この そうちに ほぞんされます。",
+      "keepGoing": "つづける",
+      "leaveQuiz": "クイズを やめる",
+      "reviewUnanswered": "もんだい {list} に まだ こたえて いません。",
+      "answerThem": "もどって こたえる",
+      "submitAnyway": "このまま だす"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "このレッスンはまだ準備ができていません。学習内容は保存されています。今はほかのものを選んでください。",
           "readyTitle": "今すぐ始められるもの",
           "start": "{subject}を始める"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "このかつどうは今リストにありません",
+            "body": "学習プランが新しくなりました。ホームにもどって次のかつどうをえらんでね。"
+          },
+          "iepGoalRemoved": {
+            "title": "学習のみちが新しくなりました",
+            "body": "このかつどうは新しいステップにかわりました。ホームにもどってつづけてね。"
+          },
+          "noIepInForce": {
+            "title": "次のかつどうをじゅんびしています",
+            "body": "少したってからもう一度見るか、ホームで別のかつどうをえらんでね。"
+          },
+          "profileUnavailable": {
+            "title": "ちょっとひとやすみ",
+            "body": "どこまでやったかは保存されています。少ししてからもう一度ためしてね。"
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "おとなの人が設定したよ · 変えたいときはおとなの人に聞いてね",
         "askFailed": "お願いが届かなかったよ。もういちどやってみてね。",
         "cancelFailed": "そのお願いをいま取り消せませんでした。"
-      }
+      },
+      "signOut": "サインアウト"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "ひと息つこう",
-        "recap": [
-          "お金の文章題を解いた",
-          "数直線を使った",
-          "必要なときにヒントを求めた"
-        ],
         "recapTitle": "今日取り組んだこと",
         "seeRewards": "ごほうびを見る",
         "sub": "今日は集中して、最後までやり抜いたね。",
-        "title": "宿題が完了\nよくがんばったね、Jordan！",
         "growth": "せいちょう",
         "starsEarned": "スター +{stars} こ ⭐",
         "levelSuffix": "  ·  レベル {level}",
         "newBadge": "🏅 あたらしいバッジ：{names}",
-        "newBadges": "🏅 あたらしいバッジ：{names}"
+        "newBadges": "🏅 あたらしいバッジ：{names}",
+        "titleLesson": "レッスン完了",
+        "titleLessonNamed": "レッスン完了\nよくがんばったね、{name}！",
+        "titleHomework": "宿題が完了",
+        "titleHomeworkNamed": "宿題が完了\nよくがんばったね、{name}！",
+        "backToToday": "今日にもどる",
+        "recapGoal": "取り組んだこと：{goal}",
+        "recapIndependent": "{total}問中{solo}問を自分でできた",
+        "recapMinutes": "{count, plural, other {#分間 学習した}}",
+        "recapHints": "{count, plural, other {ヒントを#回使った}}",
+        "recapNoHints": "ヒントなしでできた",
+        "recapBreaks": "{count, plural, other {休けいを#回とった}}"
       },
       "home": {
         "calm": "おだやか",
@@ -23469,7 +23501,9 @@
         "progressStale": "最終測定から {days} 日以上経過 — 見直しが必要です",
         "sessionsNoReview": "{total} セッション中 {done} · レビュー日は未記録",
         "sessionsNoTotal": "{done} セッション実施 · 次回レビュー {review}",
-        "sessionsNoTotalNoReview": "{done} セッション実施 · レビュー日は未記録"
+        "sessionsNoTotalNoReview": "{done} セッション実施 · レビュー日は未記録",
+        "feelingsTitle": "さいきんの きもち",
+        "feelingsEmpty": "この14日間、きもちの記録はありません。"
       },
       "brainCloneWatch": {
         "confHigh": "高い信頼度",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "そのサポートの試行を保存できませんでした。",
         "title": "学習サポート",
-        "sub": "ディスレクシア、発話、集中、SEL のサポートは学習バックエンドと同期します。",
+        "sub": "読む・話す・集中・気持ちの練習をしよう。",
         "dyslexia": "読み",
         "slp": "発話",
         "ef": "集中",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "発話のトライアルを保存しました。",
         "focusStepUpdated": "集中ステップを更新しました。",
         "emotionCheckInSaved": "「{emotion}」のチェックインを保存しました。",
-        "masteryToGate": "ゲート{gate}まで {pct}%",
         "blend": "{sound} をブレンドしよう",
         "gotIt": "できた",
         "practiceAgain": "もう一度練習",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "{trials} 回のトライアルを記録",
         "recordTrial": "トライアルを記録",
         "ok": "完了",
-        "howAreYouFeeling": "今の気持ちはどう？"
+        "howAreYouFeeling": "今の気持ちはどう？",
+        "speechUnavailable": "話す練習はまだ記録をのこせません。声に出して練習をつづけよう！",
+        "skillLevel": "よみ · レベル {level}",
+        "hearIt": "きく",
+        "focusEmpty": "まだ けいかくは ありません。せんせいか おとなの ひとが つくれます。",
+        "calmBreak": "おちつく きゅうけいを する",
+        "tellGrownUp": "おとなに はなす",
+        "tellGrownUpBody": "しんらい できる おとなを みつけて、きもちを はなそう。",
+        "messageCalming": "おしえてくれて ありがとう。そう かんじても いいんだよ。",
+        "messagePositive": "おしえてくれて ありがとう！",
+        "speechPractice": "きいてから、こえに だして いってみよう。",
+        "feeling": {
+          "happy": "うれしい",
+          "calm": "おだやか",
+          "worried": "しんぱい",
+          "sad": "かなしい",
+          "frustrated": "イライラ",
+          "tired": "つかれた"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "学区",
@@ -23968,7 +24019,12 @@
           "continue": "続ける",
           "skip": "持っていない／今はスキップ"
         },
-        "continueToPlan": "プラン選択に進む"
+        "continueToPlan": "プラン選択に進む",
+        "pinConfirm": "{who}のPINを確認するため、同じPINをもう一度入力してください。",
+        "pinMismatch": "2つのPINが一致しません。新しいPINを入力してから、もう一度確認してください。",
+        "pinSaved": "{who}のPINの準備ができました。",
+        "handOff": "端末を{who}にわたす",
+        "backHome": "ホームにもどる"
       },
       "homework": {
         "genericError": "うーん、うまくいきませんでした。もう一度試してみましょう。",
@@ -25061,7 +25117,8 @@
         "tryAgain": "再試行"
       },
       "pinPad": {
-        "delete": "削除"
+        "delete": "削除",
+        "refused": "そのPINはちがいました。もう一度ためしてね。"
       },
       "switchScan": {
         "scanning": "スキャン中 · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "答えを話すか入力してください",
         "typeAnswer": "答えを入力してください",
-        "submit": "送信"
+        "submit": "送信",
+        "choiceYes": "はい",
+        "choiceNotYet": "まだ"
       },
       "learnerHeader": {
         "safeSpace": "セーフスペース",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, other {# 件の確認はまだ数えられていません}}",
         "note": "各目標は、その目標について確認された作品だけを示します。プロジェクトを終えても、すべての目標を達成したことにはなりません。"
-      }
+      },
+      "draftChoiceTitle": "まだ ほぞんして いない へんこうが あります。",
+      "keepDraft": "あたらしい へんこうを のこす",
+      "useSaved": "ほぞんした さくひんを つかう",
+      "nothingToSave": "まだ ほぞんする あたらしい ものは ありません。",
+      "emptyNotSaved": "まず なにか かいてね。ほぞんした さくひんは ここに あります。"
     },
     "voice": {
       "goalSaveFailed": "目標をまだ保存できませんでした。",
diff --git a/apps/web/messages/ko.json b/apps/web/messages/ko.json
index b9a8712f7..94920d4f4 100644
--- a/apps/web/messages/ko.json
+++ b/apps/web/messages/ko.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "여유 시간 포함",
         "energyBody": "피곤하면 에너지가 적게 드는 단계부터 시작하세요 — 점점 탄력이 붙어요.",
         "energyTitle": "에너지 체크",
-        "sub": "큰 일도 나누면 작게 느껴져요. 준비되면 하나씩 체크하세요 — 타이머는 없어요."
+        "sub": "큰 일도 나누면 작게 느껴져요. 준비되면 하나씩 체크하세요 — 타이머는 없어요.",
+        "empty": "아직 계획이 없어요. 선생님이나 어른이 만들어 줄 수 있어요."
       },
       "sel": {
         "sub": "틀린 답은 없어요. 맞는 것을 골라 보세요.",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "자극 줄이기 꺼짐",
         "returnLesson": "내 수업으로 돌아가기",
         "returnHome": "홈으로 돌아가기",
-        "offline": "지금 오프라인이에요. 여기 있는 도구는 모두 그대로 돼요."
+        "offline": "지금 오프라인이에요. 여기 있는 도구는 모두 그대로 돼요.",
+        "backToLesson": "내 수업으로 돌아가기"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "거짓",
         "savedNote": "풀면서 자동으로 저장돼요.",
         "notSavedNote": "아직 저장되지 않았어요. 답이 이 화면에만 있어요."
-      }
+      },
+      "leaveTitle": "이 퀴즈를 나갈까요? 답은 이 기기에 저장돼 있어요.",
+      "keepGoing": "계속하기",
+      "leaveQuiz": "퀴즈 나가기",
+      "reviewUnanswered": "아직 {list}번 문제에 답하지 않았어요.",
+      "answerThem": "돌아가서 답하기",
+      "submitAnyway": "그래도 제출하기"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "이 수업은 아직 준비되지 않았어요. 학습 내용은 저장되어 있어요. 지금은 다른 것을 골라 보세요.",
           "readyTitle": "지금 바로 시작할 수 있어요",
           "start": "{subject} 시작하기"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "이 활동은 지금 목록에 없어요",
+            "body": "학습 계획이 바뀌었어요. 홈으로 돌아가서 다음 활동을 골라 보세요."
+          },
+          "iepGoalRemoved": {
+            "title": "학습 길이 바뀌었어요",
+            "body": "이 활동은 새 단계로 바뀌었어요. 홈으로 돌아가서 계속하세요."
+          },
+          "noIepInForce": {
+            "title": "다음 활동을 준비하고 있어요",
+            "body": "조금 뒤에 다시 보거나 홈에서 다른 활동을 골라 보세요."
+          },
+          "profileUnavailable": {
+            "title": "잠깐 쉬어요",
+            "body": "하던 곳은 저장되어 있어요. 잠시 후에 다시 해 보세요."
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "어른이 설정했어요 · 바꾸려면 어른에게 부탁해요",
         "askFailed": "요청이 가지 않았어요. 다시 해 볼 수 있어요.",
         "cancelFailed": "지금은 그 요청을 취소하지 못했어요."
-      }
+      },
+      "signOut": "로그아웃"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "차분히 쉬어 가기",
-        "recap": [
-          "돈 관련 문장제 문제를 풀었어요",
-          "수직선을 사용했어요",
-          "필요할 때 힌트를 요청했어요"
-        ],
         "recapTitle": "오늘 해낸 것들이에요",
         "seeRewards": "내 보상 보기",
         "sub": "오늘 집중력과 끈기를 보여 줬어요.",
-        "title": "숙제 완료\n정말 잘했어, Jordan!",
         "growth": "성장",
         "starsEarned": "별 +{stars}개 획득 ⭐",
         "levelSuffix": "  ·  레벨 {level}",
         "newBadge": "🏅 새 배지: {names}",
-        "newBadges": "🏅 새 배지: {names}"
+        "newBadges": "🏅 새 배지: {names}",
+        "titleLesson": "레슨 완료",
+        "titleLessonNamed": "레슨 완료\n정말 잘했어, {name}!",
+        "titleHomework": "숙제 완료",
+        "titleHomeworkNamed": "숙제 완료\n정말 잘했어, {name}!",
+        "backToToday": "오늘로 돌아가기",
+        "recapGoal": "연습한 내용: {goal}",
+        "recapIndependent": "{total}개 중 {solo}개를 혼자 해냈어요",
+        "recapMinutes": "{count, plural, other {#분 동안 배웠어요}}",
+        "recapHints": "{count, plural, other {힌트를 #번 썼어요}}",
+        "recapNoHints": "힌트 없이 해냈어요",
+        "recapBreaks": "{count, plural, other {휴식을 #번 했어요}}"
       },
       "home": {
         "calm": "차분히",
@@ -23469,7 +23501,9 @@
         "progressStale": "마지막 측정 후 {days}일 이상 경과 — 검토가 필요합니다",
         "sessionsNoReview": "{total}개 세션 중 {done}개 · 검토 날짜 미기록",
         "sessionsNoTotal": "{done}개 세션 진행 · 다음 검토 {review}",
-        "sessionsNoTotalNoReview": "{done}개 세션 진행 · 검토 날짜 미기록"
+        "sessionsNoTotalNoReview": "{done}개 세션 진행 · 검토 날짜 미기록",
+        "feelingsTitle": "최근 기분",
+        "feelingsEmpty": "최근 14일 동안 기분 기록이 없어요."
       },
       "brainCloneWatch": {
         "confHigh": "높은 신뢰도",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "해당 지원 시도를 저장할 수 없습니다.",
         "title": "학습 지원",
-        "sub": "난독증, 언어, 집중, SEL 지원이 학습 백엔드와 동기화됩니다.",
+        "sub": "읽기, 말하기, 집중, 감정을 연습해요.",
         "dyslexia": "읽기",
         "slp": "언어",
         "ef": "집중",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "언어 시도가 저장되었습니다.",
         "focusStepUpdated": "집중 단계가 업데이트되었습니다.",
         "emotionCheckInSaved": "{emotion} 체크인이 저장되었습니다.",
-        "masteryToGate": "{gate} 관문까지 {pct}%",
         "blend": "{sound} 소리 합치기",
         "gotIt": "알겠어요",
         "practiceAgain": "다시 연습하기",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "{trials}회 시도 기록됨",
         "recordTrial": "시도 기록하기",
         "ok": "완료",
-        "howAreYouFeeling": "지금 기분이 어때요?"
+        "howAreYouFeeling": "지금 기분이 어때요?",
+        "speechUnavailable": "말하기 연습은 아직 시도를 저장할 수 없어요. 소리 내어 계속 연습해요!",
+        "skillLevel": "읽기 · 레벨 {level}",
+        "hearIt": "듣기",
+        "focusEmpty": "아직 계획이 없어요. 선생님이나 어른이 만들어 줄 수 있어요.",
+        "calmBreak": "차분한 휴식하기",
+        "tellGrownUp": "어른에게 말하기",
+        "tellGrownUpBody": "믿을 수 있는 어른을 찾아 기분을 이야기해 보세요.",
+        "messageCalming": "말해 줘서 고마워요. 그렇게 느껴도 괜찮아요.",
+        "messagePositive": "말해 줘서 고마워요!",
+        "speechPractice": "듣고 나서 소리 내어 말해 보세요.",
+        "feeling": {
+          "happy": "기뻐요",
+          "calm": "차분해요",
+          "worried": "걱정돼요",
+          "sad": "슬퍼요",
+          "frustrated": "답답해요",
+          "tired": "피곤해요"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "교육구",
@@ -23968,7 +24019,12 @@
           "continue": "계속하기",
           "skip": "해당 기록이 없음 / 지금은 건너뛰기"
         },
-        "continueToPlan": "플랜 선택으로 계속"
+        "continueToPlan": "플랜 선택으로 계속",
+        "pinConfirm": "{who}의 PIN을 확인하려면 같은 PIN을 한 번 더 입력하세요.",
+        "pinMismatch": "두 PIN이 일치하지 않습니다. 새 PIN을 입력한 뒤 다시 확인하세요.",
+        "pinSaved": "{who}의 PIN이 준비되었어요.",
+        "handOff": "{who}에게 기기 건네기",
+        "backHome": "홈으로 돌아가기"
       },
       "homework": {
         "genericError": "음, 잘 안 됐어요. 다시 해 볼까요.",
@@ -25061,7 +25117,8 @@
         "tryAgain": "다시 시도"
       },
       "pinPad": {
-        "delete": "삭제"
+        "delete": "삭제",
+        "refused": "그 PIN이 맞지 않아요. 다시 해 보세요."
       },
       "switchScan": {
         "scanning": "스캔 중 · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "답을 말하거나 입력하세요",
         "typeAnswer": "답을 입력하세요",
-        "submit": "제출"
+        "submit": "제출",
+        "choiceYes": "네",
+        "choiceNotYet": "아직이요"
       },
       "learnerHeader": {
         "safeSpace": "안전한 공간",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, other {검토 #건은 아직 반영되지 않았습니다}}",
         "note": "각 목표는 그 목표에 대해 검토된 작업만 보여 줍니다. 프로젝트를 끝냈다고 모든 목표를 달성한 것은 아닙니다."
-      }
+      },
+      "draftChoiceTitle": "아직 저장하지 않은 변경 사항이 있어요.",
+      "keepDraft": "새로 바꾼 내용 유지하기",
+      "useSaved": "저장한 작업 사용하기",
+      "nothingToSave": "아직 새로 저장할 내용이 없어요.",
+      "emptyNotSaved": "먼저 무언가를 써 주세요. 저장한 작업은 그대로 있어요."
     },
     "voice": {
       "goalSaveFailed": "아직 목표를 저장하지 못했어요.",
diff --git a/apps/web/messages/pt.json b/apps/web/messages/pt.json
index 47d589bce..8e796056a 100644
--- a/apps/web/messages/pt.json
+++ b/apps/web/messages/pt.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "Folga embutida",
         "energyBody": "Comece com um passo de baixa energia se estiver cansado — o ânimo vai crescendo.",
         "energyTitle": "Verificação de energia",
-        "sub": "Tarefas grandes parecem menores em pedacinhos. Marque uma como concluída quando quiser — sem cronômetro."
+        "sub": "Tarefas grandes parecem menores em pedacinhos. Marque uma como concluída quando quiser — sem cronômetro.",
+        "empty": "Ainda não há plano. Seu professor ou um adulto pode criar um."
       },
       "sel": {
         "sub": "Não há resposta errada. Escolha a que combina com você.",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "Modo tranquilo desligado",
         "returnLesson": "Voltar para minha aula",
         "returnHome": "Voltar para o início",
-        "offline": "Você está offline. Todas as ferramentas daqui ainda funcionam."
+        "offline": "Você está offline. Todas as ferramentas daqui ainda funcionam.",
+        "backToLesson": "Voltar para minha lição"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "Falso",
         "savedNote": "Salvo enquanto você responde.",
         "notSavedNote": "Ainda não foi salvo. Suas respostas estão só nesta tela."
-      }
+      },
+      "leaveTitle": "Sair deste quiz? Suas respostas ficam salvas neste aparelho.",
+      "keepGoing": "Continuar",
+      "leaveQuiz": "Sair do quiz",
+      "reviewUnanswered": "Você ainda não respondeu à pergunta {list}.",
+      "answerThem": "Voltar e responder",
+      "submitAnyway": "Enviar mesmo assim"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "Esta lição ainda não está pronta. Seu trabalho está salvo. Escolha outra coisa por enquanto.",
           "readyTitle": "Você pode começar uma destas agora",
           "start": "Começar {subject}"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "Esta atividade não está na sua lista agora",
+            "body": "Seu plano de estudos mudou. Volte ao início para escolher a próxima atividade."
+          },
+          "iepGoalRemoved": {
+            "title": "Seu caminho de estudos mudou",
+            "body": "Esta atividade foi trocada por um passo novo. Volte ao início para continuar."
+          },
+          "noIepInForce": {
+            "title": "Sua próxima atividade está sendo preparada",
+            "body": "Volte daqui a pouco ou vá ao início para escolher outra atividade."
+          },
+          "profileUnavailable": {
+            "title": "Uma pausa rápida",
+            "body": "Seu lugar está salvo. Tente de novo daqui a pouco."
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "Configurado por um adulto · peça a um adulto para mudar",
         "askFailed": "Esse pedido não foi enviado. Você pode tentar de novo.",
         "cancelFailed": "Não conseguimos cancelar esse pedido agora."
-      }
+      },
+      "signOut": "Sair"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "Faça uma pausa para se acalmar",
-        "recap": [
-          "Resolveu o problema com palavras sobre dinheiro",
-          "Usou uma reta numérica",
-          "Pediu uma dica quando precisou"
-        ],
         "recapTitle": "Veja o que você concluiu",
         "seeRewards": "Ver minhas recompensas",
         "sub": "Você mostrou foco e persistência hoje.",
-        "title": "Lição de casa concluída\nÓtimo trabalho, Jordan!",
         "growth": "progresso",
         "starsEarned": "+{stars} estrelas ganhas ⭐",
         "levelSuffix": "  ·  Nível {level}",
         "newBadge": "🏅 Nova medalha: {names}",
-        "newBadges": "🏅 Novas medalhas: {names}"
+        "newBadges": "🏅 Novas medalhas: {names}",
+        "titleLesson": "Aula concluída",
+        "titleLessonNamed": "Aula concluída\nÓtimo trabalho, {name}!",
+        "titleHomework": "Lição de casa concluída",
+        "titleHomeworkNamed": "Lição de casa concluída\nÓtimo trabalho, {name}!",
+        "backToToday": "Voltar para Hoje",
+        "recapGoal": "Você praticou: {goal}",
+        "recapIndependent": "Acertou {solo} de {total} sozinho",
+        "recapMinutes": "{count, plural, one {# minuto de aprendizado} other {# minutos de aprendizado}}",
+        "recapHints": "{count, plural, one {Usou # dica} other {Usou # dicas}}",
+        "recapNoHints": "Fez sem nenhuma dica",
+        "recapBreaks": "{count, plural, one {Fez # pausa} other {Fez # pausas}}"
       },
       "home": {
         "calm": "Calma",
@@ -23469,7 +23501,9 @@
         "progressStale": "Última medição há mais de {days} dias — revisão pendente",
         "sessionsNoReview": "{done} de {total} sessões · sem data de revisão registada",
         "sessionsNoTotal": "{done} sessões trabalhadas · próxima revisão {review}",
-        "sessionsNoTotalNoReview": "{done} sessões trabalhadas · sem data de revisão registada"
+        "sessionsNoTotalNoReview": "{done} sessões trabalhadas · sem data de revisão registada",
+        "feelingsTitle": "Sentimentos recentes",
+        "feelingsEmpty": "Nenhum registro de sentimentos nos últimos 14 dias."
       },
       "brainCloneWatch": {
         "confHigh": "Confiança alta",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "Não foi possível salvar essa tentativa de apoio.",
         "title": "Apoios de aprendizagem",
-        "sub": "Os apoios de dislexia, fala, foco e SEL sincronizam com o backend de aprendizagem.",
+        "sub": "Pratique leitura, fala, foco e sentimentos.",
         "dyslexia": "Leitura",
         "slp": "Fala",
         "ef": "Foco",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "Tentativa de fala salva.",
         "focusStepUpdated": "Etapa de foco atualizada.",
         "emotionCheckInSaved": "Check-in de {emotion} salvo.",
-        "masteryToGate": "{pct}% para o nível {gate}",
         "blend": "Junte {sound}",
         "gotIt": "Entendi",
         "practiceAgain": "Praticar de novo",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "{trials} tentativas registradas",
         "recordTrial": "Registrar tentativa",
         "ok": "OK",
-        "howAreYouFeeling": "Como você está se sentindo?"
+        "howAreYouFeeling": "Como você está se sentindo?",
+        "speechUnavailable": "A prática de fala ainda não consegue salvar tentativas. Continue praticando em voz alta!",
+        "skillLevel": "Leitura · Nível {level}",
+        "hearIt": "Ouvir",
+        "focusEmpty": "Ainda não há plano. Seu professor ou um adulto pode criar um.",
+        "calmBreak": "Fazer uma pausa calma",
+        "tellGrownUp": "Contar a um adulto",
+        "tellGrownUpBody": "Procure um adulto de confiança e conte como você se sente.",
+        "messageCalming": "Obrigado por me contar. Tudo bem se sentir assim.",
+        "messagePositive": "Obrigado por contar como você está!",
+        "speechPractice": "Ouça e depois diga em voz alta.",
+        "feeling": {
+          "happy": "Feliz",
+          "calm": "Calmo",
+          "worried": "Preocupado",
+          "sad": "Triste",
+          "frustrated": "Frustrado",
+          "tired": "Cansado"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "Distrito",
@@ -23968,7 +24019,12 @@
           "continue": "Continuar",
           "skip": "Não tenho um / pular por enquanto"
         },
-        "continueToPlan": "Continuar para escolher um plano"
+        "continueToPlan": "Continuar para escolher um plano",
+        "pinConfirm": "Digite o mesmo PIN novamente para confirmá-lo para {who}.",
+        "pinMismatch": "Os dois PINs não coincidem. Digite um novo PIN e confirme-o.",
+        "pinSaved": "O PIN de {who} está pronto.",
+        "handOff": "Entregar o aparelho para {who}",
+        "backHome": "Voltar ao início"
       },
       "homework": {
         "genericError": "Hmm, isso não funcionou — vamos tentar de novo.",
@@ -25061,7 +25117,8 @@
         "tryAgain": "Tentar de novo"
       },
       "pinPad": {
-        "delete": "Apagar"
+        "delete": "Apagar",
+        "refused": "Esse PIN não funcionou. Tente de novo."
       },
       "switchScan": {
         "scanning": "Varredura · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "Fale ou digite sua resposta",
         "typeAnswer": "Digite sua resposta",
-        "submit": "Enviar"
+        "submit": "Enviar",
+        "choiceYes": "Sim",
+        "choiceNotYet": "Ainda não"
       },
       "learnerHeader": {
         "safeSpace": "Espaço seguro",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, one {# avaliação ainda não conta} other {# avaliações ainda não contam}}",
         "note": "Cada objetivo mostra só o seu próprio trabalho avaliado. Terminar o projeto não significa que todos os objetivos foram alcançados."
-      }
+      },
+      "draftChoiceTitle": "Você tem mudanças que ainda não foram salvas.",
+      "keepDraft": "Manter minhas mudanças novas",
+      "useSaved": "Usar meu trabalho salvo",
+      "nothingToSave": "Ainda não há nada novo para salvar.",
+      "emptyNotSaved": "Escreva algo primeiro. Seu trabalho salvo continua aqui."
     },
     "voice": {
       "goalSaveFailed": "Ainda não foi possível salvar sua meta.",
diff --git a/apps/web/messages/zh.json b/apps/web/messages/zh.json
index c284d00ed..f870a8b9e 100644
--- a/apps/web/messages/zh.json
+++ b/apps/web/messages/zh.json
@@ -2737,7 +2737,8 @@
         "bufferTitle": "内置缓冲",
         "energyBody": "如果累了，就从一个轻松的步骤开始——动力会慢慢积累起来。",
         "energyTitle": "精力检查",
-        "sub": "大任务拆成小块就没那么吓人了。准备好了随时勾掉一个——不计时。"
+        "sub": "大任务拆成小块就没那么吓人了。准备好了随时勾掉一个——不计时。",
+        "empty": "还没有计划。你的老师或大人可以添加一个。"
       },
       "sel": {
         "sub": "没有错误答案。选一个适合你的就好。",
@@ -2775,7 +2776,8 @@
         "lowStimOff": "低刺激已关",
         "returnLesson": "回到我的课",
         "returnHome": "回到主页",
-        "offline": "你现在离线。这里的每个工具都还能用。"
+        "offline": "你现在离线。这里的每个工具都还能用。",
+        "backToLesson": "回到我的课"
       },
       "tools": {
         "breathe": {
@@ -3064,7 +3066,13 @@
         "falseLabel": "错",
         "savedNote": "边做边保存。",
         "notSavedNote": "还没保存。你的答案只在这个屏幕上。"
-      }
+      },
+      "leaveTitle": "要离开这个测验吗？你的答案会保存在这台设备上。",
+      "keepGoing": "继续",
+      "leaveQuiz": "离开测验",
+      "reviewUnanswered": "你还没有回答第 {list} 题。",
+      "answerThem": "回去作答",
+      "submitAnyway": "仍然提交"
     },
     "lesson": {
       "servingPaused": {
@@ -3978,6 +3986,24 @@
           "notReady": "这节课还没准备好。你的学习内容已保存，先选别的吧。",
           "readyTitle": "你现在可以开始其中一个",
           "start": "开始{subject}"
+        },
+        "safe": {
+          "iepGoalInactive": {
+            "title": "这个活动现在不在你的列表里",
+            "body": "你的学习计划更新了。回到首页选下一个活动吧。"
+          },
+          "iepGoalRemoved": {
+            "title": "你的学习路线更新了",
+            "body": "这个活动换成了新的一步。回到首页继续吧。"
+          },
+          "noIepInForce": {
+            "title": "你的下一个活动正在准备",
+            "body": "过一会儿再来看看，或者回到首页选别的活动。"
+          },
+          "profileUnavailable": {
+            "title": "休息一下",
+            "body": "你的进度已保存。稍后再试一次。"
+          }
         }
       },
       "bridge": {
@@ -5925,7 +5951,8 @@
         "adultSetBody": "由大人设置 · 想改就问问大人",
         "askFailed": "这次请求没发出去。可以再试一次。",
         "cancelFailed": "暂时没能取消这次请求。"
-      }
+      },
+      "signOut": "退出登录"
     },
     "recognition": {
       "ceremony": {
@@ -21876,20 +21903,25 @@
       },
       "complete": {
         "calmBreak": "休息一下，放松片刻",
-        "recap": [
-          "解出了关于钱的应用题",
-          "使用了数轴",
-          "需要时主动请求提示"
-        ],
         "recapTitle": "这是你完成的内容",
         "seeRewards": "查看我的奖励",
         "sub": "你今天展现了专注和坚持。",
-        "title": "作业完成\n做得很棒，Jordan！",
         "growth": "成长",
         "starsEarned": "获得 +{stars} 颗星 ⭐",
         "levelSuffix": "  ·  等级 {level}",
         "newBadge": "🏅 新徽章：{names}",
-        "newBadges": "🏅 新徽章：{names}"
+        "newBadges": "🏅 新徽章：{names}",
+        "titleLesson": "课程完成",
+        "titleLessonNamed": "课程完成\n做得很棒，{name}！",
+        "titleHomework": "作业完成",
+        "titleHomeworkNamed": "作业完成\n做得很棒，{name}！",
+        "backToToday": "返回今天",
+        "recapGoal": "练习内容：{goal}",
+        "recapIndependent": "{total} 题中独立完成 {solo} 题",
+        "recapMinutes": "{count, plural, other {学习了 # 分钟}}",
+        "recapHints": "{count, plural, other {用了 # 次提示}}",
+        "recapNoHints": "没用提示就完成了",
+        "recapBreaks": "{count, plural, other {休息了 # 次}}"
       },
       "home": {
         "calm": "平静",
@@ -23469,7 +23501,9 @@
         "progressStale": "上次测量距今超过 {days} 天，需要复核",
         "sessionsNoReview": "{total} 次会话中的 {done} 次 · 未记录复查日期",
         "sessionsNoTotal": "已进行 {done} 次会话 · 下次复查 {review}",
-        "sessionsNoTotalNoReview": "已进行 {done} 次会话 · 未记录复查日期"
+        "sessionsNoTotalNoReview": "已进行 {done} 次会话 · 未记录复查日期",
+        "feelingsTitle": "最近的心情",
+        "feelingsEmpty": "过去 14 天没有心情记录。"
       },
       "brainCloneWatch": {
         "confHigh": "高置信度",
@@ -23674,7 +23708,7 @@
       "specialNeeds": {
         "saveError": "无法保存该辅助尝试。",
         "title": "学习支持",
-        "sub": "阅读障碍、言语、专注力和社会情感学习支持会与学习后端同步。",
+        "sub": "练习阅读、说话、专注和表达感受。",
         "dyslexia": "阅读",
         "slp": "言语",
         "ef": "专注",
@@ -23684,7 +23718,6 @@
         "speechTrialSaved": "言语练习已保存。",
         "focusStepUpdated": "专注步骤已更新。",
         "emotionCheckInSaved": "“{emotion}”签到已保存。",
-        "masteryToGate": "距离{gate}关卡还有 {pct}%",
         "blend": "拼读 {sound}",
         "gotIt": "学会了",
         "practiceAgain": "再练一次",
@@ -23692,7 +23725,25 @@
         "trialsRecorded": "已记录 {trials} 次练习",
         "recordTrial": "记录练习",
         "ok": "完成",
-        "howAreYouFeeling": "你现在感觉怎么样？"
+        "howAreYouFeeling": "你现在感觉怎么样？",
+        "speechUnavailable": "说话练习暂时还不能保存尝试。继续大声练习吧！",
+        "skillLevel": "阅读 · 第 {level} 级",
+        "hearIt": "听一听",
+        "focusEmpty": "还没有计划。你的老师或大人可以添加一个。",
+        "calmBreak": "休息一下，平静一会儿",
+        "tellGrownUp": "告诉大人",
+        "tellGrownUpBody": "找一个你信任的大人，告诉他你的感受。",
+        "messageCalming": "谢谢你告诉我。有这种感觉没关系。",
+        "messagePositive": "谢谢你告诉我！",
+        "speechPractice": "先听，再大声说出来。",
+        "feeling": {
+          "happy": "开心",
+          "calm": "平静",
+          "worried": "担心",
+          "sad": "难过",
+          "frustrated": "沮丧",
+          "tired": "累了"
+        }
       },
       "teacherHome": {
         "sourceDistrict": "学区",
@@ -23968,7 +24019,12 @@
           "continue": "继续",
           "skip": "我没有 / 暂时跳过"
         },
-        "continueToPlan": "继续选择方案"
+        "continueToPlan": "继续选择方案",
+        "pinConfirm": "请再次输入相同的 PIN，为 {who} 确认。",
+        "pinMismatch": "两次输入的 PIN 不一致。请输入新的 PIN，然后再次确认。",
+        "pinSaved": "{who} 的 PIN 已设置好。",
+        "handOff": "把设备交给 {who}",
+        "backHome": "返回首页"
       },
       "homework": {
         "genericError": "嗯,好像不太顺利——我们再试一次吧。",
@@ -25061,7 +25117,8 @@
         "tryAgain": "重试"
       },
       "pinPad": {
-        "delete": "删除"
+        "delete": "删除",
+        "refused": "这个 PIN 不对，再试一次。"
       },
       "switchScan": {
         "scanning": "扫描中 · {index}/{total}",
@@ -25074,7 +25131,9 @@
       "tutorSurface": {
         "sayOrType": "说出或输入你的答案",
         "typeAnswer": "输入你的答案",
-        "submit": "提交"
+        "submit": "提交",
+        "choiceYes": "是",
+        "choiceNotYet": "还没有"
       },
       "learnerHeader": {
         "safeSpace": "安全空间",
@@ -33777,7 +33836,12 @@
         },
         "notCounted": "{count, plural, other {# 条评审暂未计入}}",
         "note": "每个目标只显示针对它评审过的作品。完成项目并不代表所有目标都已达成。"
-      }
+      },
+      "draftChoiceTitle": "你有还没保存的修改。",
+      "keepDraft": "保留我的新修改",
+      "useSaved": "使用我保存的作品",
+      "nothingToSave": "还没有新的内容可以保存。",
+      "emptyNotSaved": "先写点什么吧。你保存的作品还在这里。"
     },
     "voice": {
       "goalSaveFailed": "暂时无法保存你的目标。",
```


## 5. Requests for the lead

- **Cross-lane edits I made because the handoff required them:** `apps/web/src/lib/api/wire/base.ts` + `transport.ts` (A14), `apps/web/src/server/services/special-needs/service.ts` + its test (A7). Please check them against Antigravity's web changes.
- **`registerNavGuard` signature:** now takes an optional third `onBlocked(proceed)`. Antigravity's `useUnsavedChanges` does not need it; existing two-argument calls are unchanged.
- **Maestro flows for RT-04 and RT-13** (`learner-special-needs.yaml`, `learner-quiz-take-submit.yaml`): please add them with the e2e planner mapping. Testids to drive: `special-needs-tab-*`, `special-needs-hear-it`, `feeling-worried`, `feelings-calm-break`; `quiz-take-submit`, `quiz-review-submit`, `quiz-leave-confirm`.
- **Therapist Feelings view:** read `recentCheckins` from the same `GET /api/learn/special-needs/[learnerId]` (adult callers only). The mobile parent card is `RecentFeelingsCard` in `LearnerDetail.tsx`.
- **Maestro `learner-special-needs.yaml` not added:** a new flow must be mapped in the e2e planner (journey group, measured duration, account language), or 30+ `npm test` planner contracts fail (I hit this with the relaunch flow).
- **RT-34 threshold:** the prompt suggested `>= 600`. With 600, RN's default jest window (750×1334) becomes a tablet and breaks `TeacherSyllabusReview.test.tsx` (SC24, SC03). I used `Math.min(w, h) >= 768`, which matches the learner stage breakpoint and every example (932×430 phone, 1024×768 and 820×1180 tablet). iPad mini portrait (744) keeps phone chrome, as it did on base.
- **Push on sign-out** now delays `authSignOut()` by up to 2.5s on a hung DELETE. Local state still clears at once.

## 6. New gaps found, not fixed

- Feelings check-ins live in two stores: the web app's `sel_checkins` (`apps/web/src/server/db/migrations/0007_learn_interventions.sql`, written by Special Needs, read by `recentCheckins`) and engagement-svc's `sel_checkins` (`packages/db/drizzle/0002_goofy_malice.sql`). I did not unify them, per the addendum.

- `src/components/mobile-learner-auth-b/index.tsx:78` still decides `wide` on `width >= 820` (RT-34 pattern, outside my lane).
- The 401 handler also fires on a step-up 401 from an access mutation (one extra refresh before `STEP_UP_REQUIRED` returns). This is harmless but wasteful.
- `audit:copy` still passes with English `accessibilityLabel` values in `Quizzes.tsx` (RT-59). Not fixed.
- `GuardianPinReset` re-runs its open effect whenever `t` changes identity. Production `useTranslations` is stable; test mocks that build a new translator on each render will loop. I fixed this in `LearnerDetail.test.tsx`.
- `Complete.tsx` always shows a hints line ("no hints") once a completion exists, even when the other recap fields are empty.
