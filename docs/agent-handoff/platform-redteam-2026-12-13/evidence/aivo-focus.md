# Aivo Focus: why it fails when code is pushed, and what it takes to fix it (D17)

Review of 2026-12-14. The code was read on the integration branch at `f0d3a7ffc`; no Focus file changed between that commit and `d43c8baff`. CI history runs from 2026-12-10 to 2026-12-14. The owner said Focus has been one of the key failures when pushing code, and asked for it to be fixed in design, function and end to end on web, iOS and Android.

| Review | File | Findings | P0 | P1 | P2 |
| --- | --- | --- | --- | --- | --- |
| CI, gates and failure history | `aivo-focus/ci.md` | FC-1 to FC-12 | 1 | 7 | 4 |
| Function on web, iOS and Android, with learner safety | `aivo-focus/function.md` | FF-01 to FF-21 | 5 | 11 | 5 |
| Screens and design | `aivo-focus/design.md` | FD-01 to FD-30 | 5 | 19 | 6 |
| **Total** | | **63** | **11** | **37** | **15** |

Four pairs are the same problem seen from two sides, and each is one piece of work:

- FF-01 and FC-1 (the lesson prerequisite);
- FF-02 and FD-02 (alerts);
- FF-03 and FD-01 (the parent row);
- FF-05 and FD-05 (the native emergency exit).

FF-06 and FC-6 (native code not compiled) are also one.

## The answer in short

1. **The lock is not what fails.**
   - **What fails:** the five staging Focus journeys need two fresh reviewed lessons. When the lesson reserve cannot stock them, converge fails on `lesson.servable`, the journeys skip, and the zero-skip assert turns `journey-evidence` red. `certify` is then skipped, so no staging-certified marker exists and Deploy — Production cannot start.
   - **How often:** this happened in 14 of the last 29 completed staging runs, every time because of the lesson, never because of a lock assertion.
   - **When a lesson opened:** all five lock journeys passed (run 1295, `48917717741`).
   - **Why Focus gets the blame:** the summary lists the five Focus journeys under one `lesson.servable` line and advises a re-run, so every red run looks like a Focus failure (FC-1, FC-9).
2. **Before merge, Focus is green but flaky.** The required lane `ui-journeys (focus-strict-lock)` inside `api-e2e` passed all 33 runs since 2026-12-10. In 11 of them a journey failed once and passed on Playwright's retry (FC-3).
   - **The cause is in the test:** the 60-second wait for the Focus start is armed before the page loads, and the prepare route is not warmed (`e2e/tests/ui/focus-strict-lock.ui.spec.ts:160-162`).
   - **Confirmed** in run `49115876004`: "1 flaky, 6 passed".
3. **Web works. iOS and Android have never been compiled by CI** (FF-06, FC-6).
   - **The build switches:** only the `development` and `production-focus-future` profiles turn on `AIVO_FOCUS_IOS` and `AIVO_LESSON_LOCK_ANDROID`, and no workflow builds either profile.
   - **Confirmed:** the Mobile E2E Android build logs "withLessonLock: skipped (AIVO_LESSON_LOCK_ANDROID is not 1)".
   - **Never run:** both Maestro Focus flows run in no lane, and no device certification run exists.
   - **Blocked outside Aivo:** Apple has not granted the Family Controls distribution entitlement (`docs/release/focus-external-requirements.json`).
4. **Adults and learners are told things that are not true.**
   - **Alerts:** "your grown-up is told if you leave", "We let your grown-up know" and strict "alerts you if they leave". The leave alert is computed only when someone reads the session, it lands as an IEP outbox row that only IEP screens list, there is no push, and email needs `EMAIL_WEBHOOK_URL`, which no committed manifest sets (FF-02, FD-02).
   - **The parent row:** "asked to unlock 0 ago" on every active session, with or without a request (FF-03, FD-01).
   - **Release roles:** the policy offers teachers and school or district admins, and every release route admits only a guardian (FF-04).
   - **The emergency exit:** the FAQ promises one that "needs no adult approval", and no learner screen can trigger it (FD-05).
   - **The Pad lesson lock:** "Lesson Lock on" when the native call returned unavailable, with a shared kiosk passcode the copy says does not exist (FD-04).
5. **A native lock, once built, would have no safe way out on the device.**
   - **No exit:** the emergency release is reachable only from a relaunch cover that a pinned or locked task does not show. The adult unlock and the recovery code have no screen. With the server down, only the deadline (up to 120 minutes) ends a managed lock (FF-05).
   - **No request:** on mobile, "Ask an adult" sends nothing (FF-07).
   - **No strict:** "Save and exit" ends a device lock with no adult (FF-08).
6. **Switch and gaze learners cannot operate the leave card** on web or mobile (FD-03). The card hides the Calm corner and Get my adult behind an extra tap, has no talk board (FF-14, FD-09), and shows a minutes countdown on the learner chip (FD-08).
7. **No Focus screen has an approved D1 sample** (FD-06).
   - **Screens:** 39 learner, adult, admin and public screens, of which 13 are built, 14 partial and 8 missing. Waiting, refused, timed out, ended and the parent's request inbox are among the missing.
   - **Adult screens:** they diverge from D1 (FD-19). Releasing a device session is one tap (FD-14).
   - **Mobile:** it lacks the policy editor and browser sessions (FF-10, FD-16).

## Every P0

| ID | Finding | Status |
| --- | --- | --- |
| FC-1 / FF-01 | `lesson.servable` failed in staging runs 1292, 1294, 1296 (both attempts) and 1297. Run 1297, job `151122845935`: "✗ converge FAILED — 1 alias(es): lesson.servable" and "FAIL: staging journey evidence is incomplete"; `certify` skipped | Verified (run and job read by the lead) |
| FF-02 / FD-02 | The alert copy is at `apps/web/messages/en.json:5558`, `:9618` and `:9620` at `d43c8baff`. `EMAIL_WEBHOOK_URL` is read only by `apps/web/src/server/services/iep/notify.ts:172-173`, and no file under `infra` sets it | Verified in code. Secrets not checked |
| FF-03 / FD-01 | `asked` falls back to 0 (`apps/web/src/components/parent/focus/FocusActiveSessionPanel.tsx:160`); the catalogue row always says "asked to unlock {ago} ago" | Verified |
| FF-04 | The default `releaseRoles` includes `teacher` and `district_admin` (`packages/focus-contract/src/policy.ts:97`); `scopeGuardianLearner` requires the caller in `guardianIds` (`apps/web/src/app/api/parent/learners/[learnerId]/focus/shared.ts:13-29`) | Verified |
| FF-05 / FD-05 | `emergencyRelease` has one caller, the relaunch cover (`apps/mobile/App.tsx:1062`); the FAQ answer (`en.json:18534` at `d43c8baff`) says the emergency exit needs no adult approval | Verified in code. Behaviour on a device not run |
| FD-03 | `GuardInterceptCard` renders through a portal and registers no learner access target; the mobile blocked card has no scan targets | Verified in code. Not run with a switch |
| FD-04 | `beginLesson` sets phase `locked` whatever `engage()` returns (`apps/mobile/src/lessonLock/lessonLockController.ts:104-105`); the override compares the device's `kiosk.exitPasscode` (`apps/web/src/server/services/devices/lock-sessions.ts:209-213`) | Verified in code. Reach in production needs an enrolled Pad; not confirmed |

One claim in the design review was corrected by the lead. It first said that Mobile E2E compiles the Android lock module. The build log it cited says the module was skipped.

## The live staging run

Deploy — Staging run 1298 (`49214606556`) is on `ef4731fa9`, the merge of PR #601, which carries the lead's fix for the lesson generation refusals behind `lesson.servable`. At 05:22 UTC on 2026-12-14 it was still deploying the backend. Its result decides whether the next release certifies before the Focus work below lands.

## What it takes

The shared brief `../aivo-focus/BRIEF.md` (D17) sets out the work.

- **Phase 0, fifteen items.** They separate Focus evidence from lesson supply, make the required lane stable, make every Focus statement true, give switch users the leave card, and add a CI job that compiles the native code without shipping it.
- **Phase A:** the samples, proposals and specifications.
- **Phase B:** native safety before any native build, then mobile parity and the adult surfaces.
- **Phase C:** device certification, then the owner decides, platform by platform, whether Focus returns to scope.

Focus stays out of store builds and off in production throughout.

## What must stay

Each review lists what must survive. In short:

- the zero-skip, fail-closed staging asserts;
- `lesson.servable` failing by name, with its refusal;
- the hermetic Focus lane inside `api-e2e`;
- the flag lockstep test, the scope-decision guard, the D8 manifest check, the Focus exclusion audit and the control-byte test;
- the honest native results (`verified` from an OS read, pinned never reported as locked);
- kill switches that govern new starts only;
- the strict 409 on the server;
- the browser unlock's confirmation;
- emergency help that never asks why and never fakes "sent";
- "Guard only" copy where that is all there is.
