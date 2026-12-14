# Aivo Focus: function audit, end to end (FF-)

Integration branch at `f0d3a7ffc`. The later commits up to `d43c8baff` change no Focus file or string. They add lines to the catalogues, so `apps/web/messages/en.json` line numbers here are about five lower than at `d43c8baff` (the strict option is now at `:5558`). All paths are repo-relative. CI claims name the run id and job.

Status words: **built**, **partial**, **missing**, **dead code**, **flag-off** (behind a flag or build switch that is off in production), **not compiled** (no CI job compiles it).

Production state, for every row below: web `AIVO_FEATURE_FOCUS_SESSIONS` is `"false"` (`infra/k8s/web/base/feature-flags-configmap.yaml:78`), on only in staging (`infra/k8s/web/overlays/staging/kustomization.yaml:139`); the three device-tier flags are off everywhere (`infra/helm/aivo-service/values-staging.yaml:119-121`). The mobile store profile sets `EXPO_PUBLIC_FOCUS_ENABLED: "false"` and no native switch (`apps/mobile/eas.json:48`), so every mobile Focus screen is hidden by `focusReleaseEnabled()` (`apps/mobile/src/lib/releaseScope.ts:29-48`).

## 1. Map

Rows are a step and a role (23 rows); columns are the platforms. "iOS" and "Android" share the JavaScript in `apps/mobile/src/focus`; the native column is the module that does the locking.

| # | Step | Role | Web | iOS | Android |
|---|---|---|---|---|---|
| 1 | Entitlement and plan | Parent | built, flag-off. Stripe checkout `apps/web/src/app/api/billing/checkout/session/route.ts:623-624`; billing-svc `services/billing-svc/src/routes/focus-addons.ts:4-8`, tenant gate `:296-306`; resolver `apps/web/src/server/services/focus/entitlement.ts:1-23` | partial, flag-off. Apple verify and restore `apps/mobile/src/screens/ParentFocus.tsx:196,226` | partial, flag-off. Google verify and restore `ParentFocus.tsx:204,234` |
| 1b | Entitlement | Platform admin | partial: read only, `services/admin-svc/src/routes/focus-ops.ts:398` | same | same |
| 2 | Turning Focus on | Parent | built, flag-off. `FocusPolicyCard`, `updateFocusPolicy` `apps/web/src/lib/api/index.ts:3125`; default off `packages/focus-contract/src/policy.ts:86-87` | missing: `ParentFocus.tsx` has no policy editor | missing: same |
| 2b | Turning Focus on | District admin | partial: fleet policy only, `apps/web/src/lib/api/focusAdmin.ts:213-217` (`DistrictDeviceConsole`) | n/a | n/a |
| 2c | Turning Focus on | Teacher | missing: no Focus code under `apps/web/src/app/teacher` or `apps/web/src/components/teacher` | missing | missing |
| 3 | Pairing a device | Parent | built, flag-off: mint and confirm under `apps/web/src/app/api/parent/learners/[learnerId]/focus/pairing/`. In production there is no device that can pair | partial, flag-off: `ParentFocus.tsx:551,568` | same |
| 3b | Pairing a device | Learner device | n/a (a browser session needs no pairing) | partial, flag-off: `apps/mobile/src/screens/FocusDeviceSetup.tsx:292-319` to `/api/devices/focus/pair` (`apps/mobile/src/focus/api.ts:40`, server `apps/web/src/app/api/devices/focus/pair/route.ts:51`). Family Controls authorization is native: not compiled | partial, flag-off; managed enroll `/api/devices/focus/enroll` (`apps/mobile/src/lessonLock/enrollmentCore.ts:70-85`); native not compiled |
| 4 | Choosing a policy (ordinary or strict) | Parent | built, flag-off: `browserLessonLock` `save_and_exit` or `strict` (`packages/focus-contract/src/policy.ts:21-22,78`) | missing: no strict. Only `requiredCapability`, `iosShieldsRequired`, `guidedAccess` (`policy.ts:54-61`) | missing: no strict. Only `screenPinningAllowed` (`policy.ts:58`) |
| 5 | Start from a lesson | Learner | built, flag-off: `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:454-459`; server `apps/web/src/server/services/focus/browserSessions.ts:378` | JS built, flag-off: `apps/mobile/src/focus/useProtectedSession.ts:115-128`, used by `TutorStage.tsx:578`, `Quizzes.tsx:202`, `Baseline.tsx:181`, `HomeworkSession.tsx:390`, `discovery/Player.tsx:379`. Shields `apps/mobile/modules/aivo-focus/ios/AivoFocusModule.swift:187-293`: not compiled | JS built, flag-off. `startLockTask` `apps/mobile/modules/lesson-lock/android/src/main/java/com/aivo/lessonlock/LessonLockModule.kt:442-447`: not compiled |
| 6 | Start remotely | Parent, teacher | missing: the device command set is release, policy refresh, reverify, quarantine (`packages/focus-contract/src/protocol.ts:141`); no start | missing | missing |
| 7 | Experience while locked | Learner | partial: guard card on Exit and on the break "End & save" only (`LessonShellClient.tsx:660-669`, `apps/web/src/components/learner/focus/GuardInterceptCard.tsx:105-161`). Tab close, back, address bar, in-app links are not stopped (`apps/web/src/lib/focus/useBrowserFocusSession.ts:22-25`) | partial, not compiled: in-app navigation guard (`apps/mobile/src/focus/focusGuard.ts:127-166`, wired at `FocusDeviceAgentProvider.tsx:837-852`); shields cover only apps the adult picked (`AivoFocusAppGroup.swift:140-146`); Single App Mode only on supervised devices (`AivoFocusModule.swift:521-540`) | partial, not compiled: lock task with device owner, else screen pinning with an unpin gesture (`LessonLockModule.kt:22-35`) |
| 8 | Learner asks to leave | Learner | partial: strict "Ask a grown-up to unlock" posts a release request (`browserSessions.ts:773-831`, throttle `:38`) | missing: "Ask an adult" reveals a hint and sends nothing (`apps/mobile/src/components/FocusSessionChrome.tsx:786-795`) | missing: same |
| 9 | Adult receives and answers | Parent | partial: Focus Center polls every 30 s while visible (`apps/web/src/components/parent/focus/FocusActiveSessionPanel.tsx:88,125-131`), "Unlock now" with a confirm (`:183,229`). In-app row only in IEP lists (`apps/web/src/app/api/iep/notifications/route.ts:11-31`, read by `ParentIepReview.tsx:309`, `CaregiverIepAdvisory.tsx:108`). No push. Email only if `EMAIL_WEBHOOK_URL` is set (`apps/web/src/server/services/iep/notify.ts:172-173`) | partial, flag-off: device release `ParentFocus.tsx:381-387`; browser sessions are not shown on mobile | same |
| 9b | Adult answers | Teacher, district admin | missing: both release routes scope to `guardianIds` (`apps/web/src/app/api/parent/learners/[learnerId]/focus/shared.ts:13-29`) | missing | missing |
| 9c | Adult answers | Platform admin | missing for browser sessions | partial: device release `focus-ops.ts:427-497` | partial: same |
| 10 | Ending the session | All | built: completion `browserSessions.ts:735`, ordinary learner exit and strict 409 `:675-704`, adult release `:833-896`, supersede | JS built: `apps/mobile/src/focus/focusSessionMachine.ts:1632-1698`; verify-after-clear `AivoFocusModule.swift:298-330`: not compiled | JS built; `stopLockTask` verified `LessonLockModule.kt:332`: not compiled |
| 11 | Timeouts and crashes | System | built: absolute server deadline, lazy expiry `browserSessions.ts:252`, 5 to 120 min (`policy.ts:114`) | not compiled: DeviceActivity cleanup, 15 min minimum interval (`AivoFocusModule.swift:222-231`) | not compiled: watchdog, inexact alarm, reconcile on create and resume (`LessonLockModule.kt:73-90`, `FocusExpiryReceiver.kt:21-31`) |
| 12 | App killed or device rebooted | System | built: `pagehide` beacon (`useBrowserFocusSession.ts:252-262`) to `/left`; stale after 90 s (`browserSessions.ts:45`) | not compiled: extension end callback | not compiled: persisted session; no `BOOT_COMPLETED` receiver (`lesson-lock/android/src/main/AndroidManifest.xml`); reconcile only at next app start |
| 13 | Network loss | System | built: guard keeps its local snapshot; request failure shows `unlockFailed` (`apps/web/messages/en.json:9616`) | JS built: transient queue (`api.ts:12-15`); recovery QR is online only and has no screen (`FocusDeviceAgentProvider.tsx:897-908`) | same |
| 14 | Analytics | Platform | dead code: the 24 `focus_*` events have no emitter outside tests (`packages/focus-contract/src/analytics.ts:7-31`); browser sessions write audit rows only | device sessions publish domain events (`apps/web/src/server/services/focus/sessions.ts:180,572`) | same |
| 15 | Adult's record afterwards | Parent | built, flag-off: last 10 browser sessions (`browserSessions.ts:915`) and device history card | partial, flag-off: `ParentFocus.tsx:352` | same |
| 15b | Record | Platform admin | missing: focus-ops reads device tables only (`focus-ops.ts:203-398`) | partial | partial |
| 16 | Native build and store exclusion | Lead | n/a | not compiled: `AIVO_FOCUS_IOS=1` only in `development` and `production-focus-future` (`eas.json:15,65`), which no workflow builds | not compiled: `AIVO_LESSON_LOCK_ANDROID=1` same (`eas.json:16,66`) |

**Which native API.** iOS: Screen Time FamilyControls, ManagedSettings and DeviceActivity (`AivoFocusModule.swift:1-6`), with three app extensions (`apps/mobile/plugins/withAivoFocus.js:64-96`); Guided Access is observed, and Single App Mode is requested through `UIAccessibility.requestGuidedAccessSession` (`AivoFocusModule.swift:521-540`). Android: lock task mode through `DevicePolicyManager` when the app is device owner, screen pinning otherwise; features `GLOBAL_ACTIONS` and `KEYGUARD` (`LessonLockModule.kt:799-801`). No device admin loopholes or accessibility service (`LessonLockModule.kt:92-95`).

**What the store-release exclusion does in code.** `withAivoFocus.js:250-300` refuses mixed flags and, unless both flags are on, adds no entitlement, no extension target and does not copy `expo-module.config.future.json` to the name autolinking reads (`:349-369`), so the Swift is never compiled. `withLessonLock.js:39-76` does the same for Android and deletes a stale active config. `modules/aivo-focus/index.ts:51` uses `requireOptionalNativeModule`, so JS sees "unavailable". The JS gate hides every screen (`apps/mobile/src/nav.ts:36`, `navigation/destinations.ts:39`, `App.tsx:302-304,502-503`, `Settings.tsx:694,711`, `Login.tsx:429`). Checks: `.github/workflows/mobile.yml:247` (`check-release-scope.mjs`), `.github/workflows/mobile-release.yml:405-424` (prebuild audit), `.github/workflows/mobile-e2e.yml:1820-1827` (Play manifest has no Lesson Lock).

## 2. Findings

### P0

**FF-01. A Focus-only fixture blocks every staging certification, so every release.**
- Wrong: `lesson.servable` was added only so the five Focus journeys get a reviewed lesson (`e2e/utils/focus-staging-prerequisites.ts:7`, `.github/workflows/deploy-staging.yml:796-806`). When the lesson reserve cannot be stocked, converge fails, the fixture lane fails, and `certify` is skipped (`deploy-staging.yml:1301` needs `journey-evidence`). Focus itself is out of scope for this release (`docs/release/focus-scope-decision.json`).
- Evidence: Deploy Staging run 49121565376 (#1297, `b0172b18a`), job `journey-evidence`: "✗ converge FAILED, 1 alias(es): lesson.servable" and "FAIL: staging journey evidence is incomplete"; the five Focus journeys skipped. Run 49077710190 (#1296), same job: lesson.servable failed with `lesson_generation_unavailable reason=ai_unreachable`. Run 48917717741 (#1295), same job: lesson.servable reused, all five Focus journeys passed. The lock passed whenever a lesson opened.
- Affects: every push to main that needs staging certification and production.
- Fix: make staging Focus evidence independent of live generation (an authored or pinned lesson, as the hermetic lane does), or scope `lesson.servable` so its failure fails only a lesson-pipeline check while Focus is out of scope. Do not weaken the lesson gate.
- Lane: Lead (workflow and fixture selection), Devin (reserve and authored fixture).

**FF-02. Adults and learners are told the other side is alerted; nothing alerts in real time.**
- Wrong: the adult's strict option says it "alerts you if they leave" (`apps/web/messages/en.json:5553`); the learner reads "your grown-up is told if you leave" (`:9613`) and, after asking, "We let your grown-up know" (`:9615`). In code: the leave alert is computed only when a guardian list or a learner reconcile reads the session (`browserSessions.ts:264-336`, called at `:652`, `:924`); a child who closes the tab and does not come back never reconciles, so the alert waits for the parent to open the Focus Center, where they would see it anyway. Both alerts become an in-app outbox row (`iep/notify.ts:139-156`) that only IEP screens list; there is no push on any Focus event (no push code under `apps/web/src/server/services/focus`); email needs `EMAIL_WEBHOOK_URL`, which no committed infra sets (not confirmed for secrets). "We let your grown-up know" shows when the row is queued (`GuardInterceptCard.tsx:122`, `browserSessions.ts:816-829`). A learner who taps "Get help now" (`LessonShellClient.tsx:679-688`) leaves the shell, stops heartbeats, and is later reported as "lesson tab was closed or left".
- Affects: parents, learners. Staging only today (flag-off).
- Fix: deliver Focus alerts through the parent notification surface and push (mobile parent) with a server sweep, or change the copy to what is true ("shown in your Focus Center"). Label a help request as help, not as leaving.
- Lane: Devin (delivery and sweep), Codex (copy), Antigravity (mobile push).

**FF-03. The parent row says the child asked to unlock when they did not.**
- Wrong: every active browser row renders "asked to unlock {ago} ago" with `ago = 0` when there was no request (`FocusActiveSessionPanel.tsx:160,168`; template `en.json` key `parent.focus.browser.row`). The base-commit test output recorded it: "strict · 25 min left · asked to unlock 0 ago" (`docs/agent-handoff/aivo-focus-2026-12-10/report-antigravity.md:53`).
- Affects: parents (staging).
- Fix: render the request clause only when `releaseRequestedAt` is set, with a unit.
- Lane: Codex.

**FF-04. The policy says teachers, caregivers and district admins can release; none of them can.**
- Wrong: "Who can release a session" offers Teacher and School or district admin (`en.json:5523-5529`, `FocusPolicyCard.tsx:233`; default roles `policy.ts:97`). Both release routes accept only a guardian (`focus/shared.ts:13-29`), and the web Focus Center is parent-only (`apps/web/src/app/parent/layout.tsx:9`). The release request goes to `guardianIds` only (`browserSessions.ts:816-829`). No teacher Focus screen exists on any platform. The device API maps teacher and district admin (`apps/web/src/server/services/focus/release.ts:120-135`), but no route reaches it.
- Affects: parents (false statement), teachers in class, caregivers on web.
- Fix: add teacher and district release surfaces with scoped routes, or remove those roles from the options until they exist.
- Lane: Devin (routes), Codex (screens), Lead (owner question Q2).

**FF-05. During a native lock there is no on-device way to end it early.**
- Wrong: the machine's `emergencyRelease` is "ALWAYS allowed, no adult auth" (`focusSessionMachine.ts:1673-1677`) and the guard says emergency bypasses it (`focusGuard.ts:16-21`). Its only caller is the relaunch cover (`App.tsx:1056-1064`), which a pinned or locked task does not show. In a session, "Get help now" only messages an adult (`FocusSessionChrome.tsx:600-638`). The local adult release, the recovery QR and retry have no screen (`FocusDeviceAgentProvider.tsx:893-914` define them; `git grep` finds no caller). With the server down, only the deadline (up to 120 min) ends a managed lock task. An emergency call relies on the Android keyguard (`LessonLockModule.kt:45-59`), not confirmed on a device.
- Affects: learners on managed Android and supervised iOS. Reach today is zero because nothing is compiled or shipped (FF-06).
- Fix: put an adult unlock (local sign-in, offline) and a learner emergency release in the in-session chrome before any native build; prove the emergency dial on hardware.
- Lane: Antigravity.

### P1

**FF-06. No CI job compiles the Swift or Kotlin, and no workflow can select a profile that would.**
- Evidence: the only profiles with the switches are `development` and `production-focus-future` (`eas.json:15-19,54-66`). `mobile-build.yml:38-42` offers `preview` and `internal` (`internal` is not in `eas.json`); `mobile.yml:96-99` offers `preview` and `production`; `mobile-e2e.yml:1668-1670` and `:3600-3602` prebuild without the switches. Mobile run 49115875974 job `validate` passed with job `build` skipped. Kotlin was last edited on 2026-12-10 (`ea67ce7c6`) and has not been compiled since D8 (`withLessonLock.js:4`). Gradle caches are committed (`apps/mobile/modules/lesson-lock/android/.gradle/`, 13 files). The iOS module has never been compiled by CI (not confirmed for local builds). All five device targets have no run (`docs/release/focus-certification-evidence.json`); Apple's distribution entitlement is not granted (`docs/release/focus-external-requirements.json`).
- Fix: a non-shipping compile job for both switches (macOS and Android SDK), on a schedule and on changes to the module paths.
- Lane: Lead.

**FF-07. On mobile, "Ask an adult" reaches no adult.** The blocked card only reveals text (`FocusSessionChrome.tsx:758-799`); the device protocol has no learner release request (`protocol.ts:139-176`). The hint says the adult can end Focus "from their own Aivo app" (`en.json:9610`), but the adult is never told. Fix: add a device release request to the contract and the card. Lane: Devin (contract, route), Antigravity (card).

**FF-08. On mobile, the learner ends a native lock with "Save and exit".** `exitAndSave` calls `focusSession.exit()` (`TutorStage.tsx:588-611`), which calls `endEarly` (`useProtectedSession.ts:135-144`), which settles `released` with no adult (`focusSessionMachine.ts:1638-1641`). Strict exists only for the browser. The parent picks "Turn on Focus" without being told that on a phone or tablet the child can end it from the lesson. Fix: apply the strict policy on devices (request, not exit) or say plainly that devices are always ordinary. Lane: Antigravity, Codex (copy).

**FF-09. Android pinning copy may overclaim, and contradicts itself.** The policy hint (`en.json:5520`) and the session claim "Pinned to Aivo, an adult can exit with this device's unlock" (`en.json:5338`) say only an adult can leave; the device card says it "can be exited with this device's own unlock gesture" (`en.json:5424`). Pinning has an unpin gesture (`LessonLockModule.kt:31-34`); whether the unlock is asked depends on a system setting the app neither sets nor reads. Not confirmed on a device. Fix: check on hardware and reword. Lane: Codex, Antigravity.

**FF-10. A mobile-only parent cannot run Focus.** No policy editor (turn on, choose mode) in `ParentFocus.tsx`; browser sessions and their requests are invisible on mobile. Fix: policy card and browser-session list in the mobile Focus Center. Lane: Antigravity, Codex.

**FF-11. No remote start on any platform** (`protocol.ts:141`). Sessions start only when the learner opens a protected activity. Lane: Lead (owner question Q1), then Devin.

**FF-12. Platform admin cannot see the only Focus that runs.** `focus-ops` reads device tables (`focus-ops.ts:203-398`); browser sessions, leave alerts and release requests are absent. Lane: Devin (admin-svc), Codex (platform admin).

**FF-13. Focus analytics are dead.** No emitter for the 24 `focus_*` events (`analytics.ts:7-31`); browser sessions publish no domain event, only audit rows. There is no rate for starts, releases, leaves or failed releases. Lane: Devin.

**FF-14. Learner Focus surfaces break the learner rules and hide the supports while open.** Guard card: 48 px targets, 16 px text, violet focus ring (`GuardInterceptCard.tsx:108,131,143,161`); the open dialog makes the shell inert, so the Calm corner, Get my adult and the Talk board need "Keep going" first, and `unlockFailed` says "use emergency help" with no such button in the card. `FocusStateCard.tsx`: 12 px text and 44 px buttons (`:202-264`), raw `#FECACA` (`:62,67`). Mobile: blocked card 48 px (`FocusSessionChrome.tsx:844-851`), status chip 28 px (`:805`). Fix: 64 px, 18 px, focus ring token, and Get help now inside both cards. Lane: Codex.

**FF-15. English text bypasses the catalogues.** Alert subject and body (`browserSessions.ts:327-328,824-825`), the "Browser lessons" heading (`FocusActiveSessionPanel.tsx:153`), the unavailable marketing page (`apps/web/src/app/(marketing)/focus/page.tsx:15-25`). The nine non-English Focus strings from 2026-12-10 are unreviewed machine translation (`report-antigravity.md:50,68,77`). Lane: Codex, Devin (server strings).

**FF-16. Tests miss the steps that matter most.** See section 6. Browser proof is Chromium only (`docs/release/focus-browser-matrix.json`, every lane `pending`); no test drives a tab close to a parent alert, a deadline expiry or the supports while locked; both Maestro flows are excluded (`apps/mobile/.maestro/flows/parent-focus-center.yaml` tag `post-v1`, `screen-certification/focus-device-setup.yaml` tag `flag-gated`; `apps/mobile/scripts/e2e-plan.mjs:96-97`). Lane: Antigravity.

### P2

- **FF-17.** Shield screen localised in 5 of 10 locales (`withAivoFocus.js:79-85`). Lane: Codex.
- **FF-18.** The browser reconcile does not send `browserContextId` (`apps/web/src/lib/api/index.ts:3206-3213`), so any holder of the session id clears `leftAt`. Lane: Antigravity.
- **FF-19.** Contract drift: the server issues only `focus_release` (`release.ts:250,261`) while devices handle four kinds (`apps/mobile/src/focus/agentCore.ts:204-216`); browser session wire and the `superseded` outcome live only in `apps/web/src/lib/api/wire/focus.ts`, not in `packages/focus-contract`; admin-svc writes `requestedRole: "platform_support"` (`focus-ops.ts:471`) that `releaseRoleFor` never maps (`release.ts:132`). Lane: Devin.
- **FF-20.** `leftAt` reads every leave and return audit row with no limit (`browserSessions.ts:186-202`) on each reconcile and poll. Lane: Devin.
- **FF-21.** `mobile.yml` push paths omit `packages/focus-contract/**` (`.github/workflows/mobile.yml:39-86`), so a contract change on main does not rerun the mobile drift test (PRs do, `:87-89`). Lane: Lead.

## 3. What strict really blocks

| Platform | Blocks | Does not block | What the adult is told |
|---|---|---|---|
| Web | the lesson's Exit and the break "End & save" (`LessonShellClient.tsx:660-669`); the server refuses the learner's terminal with 409 `STRICT_LOCKED` (`browserSessions.ts:693-704`) | closing the tab, back, address bar, new tab, links inside Aivo, Get help now | "leaving through the lesson needs a grown-up; can't stop the tab from closing, and alerts you if they leave" (`en.json:5553`). The first two parts are true; "alerts you" is not (FF-02) |
| iOS | no strict. With shields: the apps the adult chose; in-app navigation guard | Home, any app not chosen, Settings; "Save and exit" ends the session | "Require app shields" (`en.json:5521-5522`); nothing says the child can end it from the lesson (FF-08) |
| Android | no strict. Lock task (device owner) or pinning; in-app guard | the unpin gesture (pinning); "Save and exit" ends the lock | pinning copy (FF-09); nothing about "Save and exit" (FF-08) |

## 4. Contract between clients and services

- Protocol v2 on every side: `protocol.ts:33`, mobile mirror `apps/mobile/src/focus/contract.ts:740`, server `z.literal(FOCUS_PROTOCOL_VERSION)` in `apps/web/src/app/api/devices/focus/sync/route.ts:57`, `sessions/route.ts:15`, `sessions/terminal/route.ts:28`. Pairing v2: `pairing.ts:77`, `contract.ts:859`, `pair/route.ts:51`. Drift test: `apps/mobile/src/__tests__/focus-contract.test.ts:19-24`.
- All eight device paths in `apps/mobile/src/focus/api.ts:31-55` exist under `apps/web/src/app/api/devices/focus/`. Note the device services live in the web app; learning-svc and family-svc have no Focus code (`git grep`).
- Mismatches: FF-04 (roles), FF-07 (no learner request), FF-11 (no start), FF-19 (commands, browser wire, platform role).

## 5. Safety for this audience

| Question | Web | iOS | Android |
|---|---|---|---|
| Calm corner, Get my adult, Talk board while locked | reachable: Get help now pushes to `/learner/calm` without the guard (`LessonShellClient.tsx:679-688`); TalkBar stays in the shell (`:2116`); one extra tap while the guard card is open (FF-14). No component named "Talk board" exists in code; only the design samples use the name | Calm, accessibility and recovery screens are always allowed (`focusGuard.ts:70-83`); AAC quick words are in-lesson (`TutorStage.tsx:680`). Note `"emergency"` and `"focus-recovery"` have no screen in `App.tsx` | same as iOS |
| Emergency call on a phone | n/a | not confirmed; Single App Mode only on supervised devices | relies on the keyguard Emergency button (`LessonLockModule.kt:45-59`); not confirmed on a device |
| Adult never answers | lesson completion or the deadline ends it; tab close always works | deadline (DeviceActivity cleanup at 15 min or more) | deadline watchdog and alarm |
| Server down | start is skipped and learning continues; an active guard holds Exit until its local deadline | no on-device adult unlock (FF-05) | same; managed lock holds until the deadline |
| Pairing lost | n/a | recovery queue and adult recovery are unwired (FF-05) | same |
| Can a learner be stuck? | no | not while shields only cover chosen apps | yes, on a managed device with no network, until the deadline, with no adult able to unlock on the device (FF-05) |

## 6. Tests

| Step | Unit or integration | Playwright | Maestro | Native |
|---|---|---|---|---|
| Entitlement | `apps/web/src/server/__tests__/focus-entitlement.test.ts`, `apps/web/src/app/api/billing/checkout/__tests__/focus-checkout-gating.test.ts`, `services/billing-svc/tests/focus-addons.test.ts`, `packages/mobile-store-contract/tests/focus-addon.test.ts`, `apps/mobile/src/__tests__/screens/mobile-parent/ParentFocus.test.tsx` | none | none | none |
| Turn on, policy | `apps/web/src/server/__tests__/focus-policy.test.ts`; no `FocusPolicyCard` test | set by API in the hermetic spec | none | none |
| Pairing | `focus-pairing.test.ts`, `focus-pair-route.test.ts`, `packages/focus-contract/src/pairing.test.ts`, `focus-device-setup-model.test.ts`, `FocusDeviceSetup.test.tsx` | none | excluded (`focus-device-setup.yaml`) | none |
| Start, guard, ask, adult release, reload, second tab | `LessonShellFocusLifecycle.test.tsx`, `useBrowserFocusSession.test.ts`, `GuardInterceptCard.test.tsx`, `focus-browser-strict-lock.test.ts`, `browser-session-supersede.test.ts`; mobile `focus-machine.test.ts`, `focus-guard.test.ts`, `focus-adapter.test.ts` | `e2e/tests/ui/focus-strict-lock.ui.spec.ts`: 7 passed, E2E run 49208246428 job `ui-journeys (focus-strict-lock)`, Chromium; `e2e/tests/staging/focus-browser-strict-lock.spec.ts`: 5 passed in run 48917717741, skipped in 49121565376 | excluded (`parent-focus-center.yaml`) | none |
| Leave, presence, alert | `useBrowserFocusSessionPagehide.test.tsx`, `left-route.test.ts`, `browser-session-leave.test.ts`, `browser-session-presence.test.ts`, `FocusActiveSessionPanel.test.tsx` | none | none | none |
| Remote start, mobile ask to leave | none (missing features) | none | none | none |
| Timeouts, kill, reboot, offline | hook deadline and `offline_expiry` tests; mobile `focus-settlement*.test.ts`, `focus-agent.test.ts`, `lesson-lock-structured.test.ts` (JS only) | none | none | none |
| Analytics | none | none | none | none |
| Release scope and records | `release-scope.test.ts`, `aivo-focus-contract.test.ts`, `focus-native-control-bytes.test.ts`, `scripts/release/__tests__/check-focus-scope-decision.test.mjs`, `scripts/ci/__tests__/staging-focus-flag-lockstep.test.mjs`, `services/admin-svc/tests/focus-ops.test.ts` | none | none | none |

Mobile unit and component tests run in `.github/workflows/mobile.yml:190,207` (run 49115875974, job `validate`, success).

## 7. What must stay

- The honest native results: `verified` comes from an OS read after each call (`LessonLockModule.kt:37-43`), PINNED is never reported as LOCKED, shields are verified after clear (`AivoFocusModule.swift:292-330`).
- The never-gated rule: kill switches govern new starts only; settlement, expiry and release are never gated (`apps/web/src/server/services/focus/rollout.ts:10-14`).
- The release-scope switches and their four checks (section 1). Focus stays out of store builds until FF-05 and FF-06 are fixed.
- The strict 409 on the server, the adult-release confirm dialog, `superseded` history, and the seven hermetic browser journeys in the required E2E run.
- Emergency help that never asks why and never fakes "sent" (`FocusSessionChrome.tsx:564-688`); copy that says "Guard only" when that is all there is (`en.json:5511`).

## 8. Questions for the owner

- Q1. Should an adult be able to start Focus remotely, or only when the learner opens a lesson?
- Q2. Should teachers and district admins release Focus (then they need screens), or should those roles leave the policy?
- Q3. Should strict apply on phones and tablets (the learner must ask), or are devices always ordinary?
- Q4. While Focus is out of scope, may the five staging Focus journeys run on an authored lesson, or leave the certification gate, so a refused generated lesson stops blocking releases (FF-01)?

## 9. Counts

By severity: P0 5 (FF-01 to FF-05), P1 11 (FF-06 to FF-16), P2 5 (FF-17 to FF-21). Total 21.

By status, over the 69 map cells (23 rows by 3 platforms): built 10, partial 23, missing 17, dead code 1, not compiled 14 (a cell whose native part is not compiled counts as not compiled), n/a 4. Behind a flag off in production: all 10 built cells and every parent or learner partial cell; only the platform admin reads are not flagged.

## 10. Verdict per platform

**Web.** The browser lock works: a session starts with the lesson, strict blocks the lesson's Exit and the server refuses the learner's release, the parent sees the session, presence and history and can release it with a confirm, reload and second tabs settle correctly, and seven journeys prove it before merge on Chromium. What is missing: alerts that reach an adult (FF-02), a true request line (FF-03), the roles the policy promises (FF-04), platform admin visibility and analytics (FF-12, FF-13), learner-rule sizes and supports inside the card (FF-14), and Firefox and WebKit proof. Done means: real delivery or true copy, FF-03 and FF-04 fixed, staging evidence that does not depend on a generated lesson (FF-01), a tab-close-to-alert journey, and the browser matrix run.

**iOS.** The design is careful and the JavaScript is tested, but the Family Controls module has never been compiled by CI, Apple's distribution entitlement is not granted, and the shields flag is off everywhere. Even when built, it only shields the apps the adult picks; the learner can leave Aivo and can end the session with "Save and exit"; "Ask an adult" reaches no one; there is no on-device adult unlock. Done means: a CI compile, the entitlement, an in-session adult unlock and emergency release, a device release request, a mobile policy editor, honest copy about scope, and recorded runs on a dev-entitlement device.

**Android.** Lock task and pinning are implemented with good safety layers (native deadline, alarm, policy restore, keyguard kept), but no CI job has compiled the Kotlin since D8, nothing has run on hardware, and the three device flags are off. Without device owner it is pinning, which the child can leave; with device owner and no network, an adult cannot unlock on the device until the deadline. Done means: a CI compile and a `BOOT_COMPLETED` decision, FF-05 and FF-07 fixed, strict decided for devices (FF-08), true pinning copy, and the managed and standard Android certification runs in `docs/release/focus-certification-evidence.json`.
