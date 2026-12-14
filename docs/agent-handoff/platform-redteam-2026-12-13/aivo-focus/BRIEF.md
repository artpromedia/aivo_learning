# Aivo Focus: shared brief (D17)

For Codex, Devin, Antigravity and the lead. Read this, then your own prompt in this folder. `../SHARED-BRIEF.md` still applies in full. Where Focus screens sit inside the D15 workspaces, D15's rules apply too.

## 1. What the owner asked

On 2026-12-14 the owner said that Aivo Focus has been one of the key failures when pushing code. The owner asked for three things:

- an investigation of Focus;
- a way to make sure it is fixed in design, in function and end to end on web, iOS and Android;
- prompts for the agents, with Claude Code as the integration agent.

**What Aivo Focus is.** Focus is the lesson lock. An adult turns it on, and the learner then stays in the lesson until it ends, or until an adult releases it. It has three parts:

- **Web:** a browser lock, with an ordinary mode and a strict mode.
- **iOS:** Screen Time shields.
- **Android:** lock task mode or screen pinning.

The other pieces are device pairing, policies, entitlement and billing, a release request, a parent Focus Center and platform admin views.

**Where it stands.** On 2026-12-11 the owner approved Focus as out of scope for the current release (`docs/release/focus-scope-decision.json`). Production flags are off, and store builds leave the native modules out.

**The review.** It is in `../evidence/aivo-focus.md`, with three detailed reviews in `../evidence/aivo-focus/`:

- FC: CI, gates and the failure history;
- FF: function, step by step, on each platform, with learner safety;
- FD: screens and design.

## 2. What is wrong today

1. **Focus is named on every red staging run, but the lock is not what fails.**
   - **What fails:** the five staging Focus journeys need two fresh reviewed lessons, through the fixture alias `lesson.servable`. When the lesson reserve cannot stock them, converge fails, the journeys skip, and the zero-skip assert turns `journey-evidence` red. That skips `certify`, so no build reaches production (FC-1, FF-01).
   - **How often:** this happened in 14 of the last 29 completed staging runs.
   - **What passes:** core 16 of 16, contract 5 of 5, Clerk 21 of 21. When a lesson opened, the five lock journeys passed (run 1295).
2. **The Focus check required before merge is flaky.** In 11 of its 33 green runs since 2026-12-10, a journey passed only on Playwright's retry. The cause is in the test, not the lock: the wait for the Focus start is armed before the page loads (FC-3).
3. **Adults and learners are told things that are not true** (FF-02 to FF-04).
   - **Alerts:** strict says the parent is alerted if the learner leaves, and the learner is told "We let your grown-up know". Nothing alerts in real time. The leave alert is computed only when someone reads the session, and it lands as a row that only IEP screens list. There is no push, and email needs a setting no environment has.
   - **The parent row:** it says the child "asked to unlock 0 ago" when no request exists.
   - **Release roles:** the policy offers release by teachers and school or district admins, but every release route admits only a guardian.
4. **Web works. iOS and Android have never been compiled by CI.**
   - **Native code:** the Swift and Kotlin modules are built by no workflow, and no profile a workflow can select turns them on (FF-06, FC-6).
   - **Device testing:** both Maestro Focus flows run in no lane. No device certification run exists. Apple has not granted the Family Controls distribution entitlement.
5. **Once compiled, a native lock has no safe way out on the device.**
   - **No exit:** the emergency release is reachable only from a relaunch cover that a pinned or locked task does not show. The adult unlock, recovery code and retry have no screen (FF-05). The FAQ still promises an emergency exit that "needs no adult approval" (FD-05).
   - **No request:** on mobile, "Ask an adult" reaches no adult (FF-07).
   - **No strict:** on devices "Save and exit" ends the lock with no adult, and the parent is not told (FF-08).
6. **A parent with only a phone cannot run Focus.** Mobile has no policy editor, and does not show browser sessions or their requests (FF-10).
7. **No Focus screen has an approved design, and the learner cards break the learner rules** (FD-06 to FD-13).
   - **Samples:** none of the 39 Focus screens has a D1 sample. The only drawings predate D1.
   - **Learner cards:** 48 px targets, 12 to 16 px text, a violet focus ring, and a minutes countdown on the chip. While a card is open, the Calm corner and Get my adult need an extra tap, and the card has no talk board (FF-14, FD-07 to FD-09).
   - **Missing states:** there is no waiting, refused, timed out or ended state, and no symbol-first variant for every functioning level (FD-11, FD-12).
   - **Switch and gaze:** these learners cannot operate the leave card on web or mobile, although the product promises switch scanning is never blocked (FD-03).
   - **The Pad lesson lock:** it says "Lesson Lock on" when the native lock did not engage. Its teacher override uses one shared kiosk passcode, while the copy says there is none (FD-04).
   - **Adult screens:** they diverge from D1, and releasing a device session is one tap (FD-14, FD-19).
   - **Language:** some English bypasses the catalogues (FF-15, FD-18).

## 3. The target

### 3.1 Evidence that names the right thing

- A red run says what broke. A lesson supply failure fails as a lesson supply failure, by name, and a Focus failure fails as a Focus failure.
- The Focus journeys run on a pinned, reviewed lesson for the fixture learner's current cell, so the lock is tested whether or not generation is healthy that hour. `lesson.servable` stays selected and keeps failing by name; no gate is weakened.
- The check required before merge passes without retries, and covers every promise strict makes, including the tab-close alert.
- The native modules compile in CI on every change to them, in a job that ships nothing.

### 3.2 Every statement true

- An alert is said to reach the adult only when it does.
- A request is shown only when one exists.
- A role is offered for release only when it has a screen and a route.
- On a device, the parent is told exactly what the lock blocks and what it does not.

### 3.3 Safe for this audience, on every platform

- A learner can always reach the Calm corner, Get my adult and the talk board, in one tap, with the lock on.
- On a device under a native lock:
  - an adult can unlock it on the device, offline;
  - the learner has an emergency release;
  - an emergency call works.

  This is proven on hardware before any native build ships.
- Asking to leave reaches an adult on every platform.
- No learner is stuck: with no adult and no network, the deadline ends the lock, and the learner is told when.

### 3.4 One design

- **Learner Focus surfaces** follow the learner rules (D10 to D13):
  - 64 px targets, 18 px text, the focus ring token;
  - no countdown, only a calm "Focus is on";
  - Get my adult, the Calm corner and the talk board on every card;
  - a state for each moment: asked, waiting, not yet, released, ended, offline;
  - a symbol-first variant for every functioning level;
  - switch and gaze access to every control.
- **Adult Focus surfaces** live in the D15 workspaces: in the D15 family shell (Home, Progress, Plan, Messages, with an account menu), placed as choice 15 decides, and any teacher surface the owner approves (choice 4). They include a request inbox with approve and not yet, a last-confirmed time on every live row, and a confirmation on every release.
- **Platform admin** sees browser sessions as well as devices.
- **Everything** is in ten locales, on web and mobile, matching approved samples.

### 3.5 Parity

| Platform | Done means |
| --- | --- |
| Web | Every step works and is tested in the required lane on Chromium. Firefox and WebKit are run for the browser matrix |
| iOS | Compiled in CI, safe on the device, certified on a development-entitlement device. Ships only when Apple grants distribution and the owner approves |
| Android | Compiled in CI, safe on the device, certified on a managed and a standard device. Ships only with the owner's approval |

## 4. Rules for this work

1. **Gates as in D15.**
   - Phase 0 uses existing tokens and needs no gate.
   - Visual changes wait for the owner's approval of the samples.
   - A contract, schema or route change, or a change to who may release, waits for Gate B or the owner's answer in section 8.
2. **Focus stays out of the store builds and off in production** until the owner brings it back into scope. The scope decision, its guard, the D8 manifest check, the Focus exclusion audit and the control-byte test stay as they are.
3. **No gate is weakened.** Nothing removes a journey, lowers a floor to make a run pass, lengthens a wait, adds a retry or re-runs a failed job to get green. Fixing a test's own timing is allowed, with no timeout raised.
4. **Flags are the lead's.** `AIVO_FEATURE_FOCUS_SESSIONS`, the three device-tier flags, the build switches `AIVO_FOCUS_IOS` and `AIVO_LESSON_LOCK_ANDROID`, and `EXPO_PUBLIC_FOCUS_ENABLED` change only by the lead's commit. In production they change only with the owner's approval.
5. **Native safety before native builds.** No profile that turns on a native module is built for a device outside CI until section 3.3 holds and a test proves it.
6. **No new runtime dependency** (SHARED-BRIEF rule 9). A push service for parent alerts needs the lead's approval first.
7. **Honesty first.** A rebuilt screen that drops an honest state ("Guard only", "Not verified on this device") is rejected.

## 5. Who does what

| Agent | Owns in this work |
| --- | --- |
| Codex | Samples in `design/samples/2026-12-focus/**`, under the D15 sample rules (official logo embedded, logo gate). After the gate: the visual layer and catalogue copy of every Focus surface: `apps/web/src/components/learner/focus/**`, the Focus parts of `components/learner/lesson-shell/**`, `components/parent/focus/**`, the Focus policy card, the platform admin Focus views, `apps/web/src/app/(marketing)/focus/**`, and the mobile Focus screens' copy and look (`ParentFocus.tsx`, `FocusDeviceSetup.tsx`, `FocusSessionChrome.tsx`, the shield screen strings) |
| Devin | The Focus services in `apps/web/src/server/services/focus/**` and `apps/web/src/app/api/**/focus/**`, the contract in `packages/focus-contract`, billing-svc Focus add-ons, admin-svc `focus-ops`, alert delivery, the lesson reserve in learning-svc and its fill reasons, and the fixture controller's lesson aliases (`scripts/ops/staging-fixture-controller-core.mts`, `e2e/fixtures/required-state.yaml`) |
| Antigravity | `apps/mobile/src/focus/**`, `apps/mobile/src/lessonLock/**`, the native modules (`apps/mobile/modules/aivo-focus`, `apps/mobile/modules/lesson-lock`) and their config plugins, mobile routing for Focus, web Focus behaviour (`apps/web/src/lib/focus/**`, the guard, focus and keyboard), and the tests: `e2e/tests/ui/focus-strict-lock.ui.spec.ts`, `e2e/tests/staging/focus-browser-strict-lock.spec.ts`, the Focus Maestro flows, the native module tests |
| Lead | Workflows (`deploy-staging.yml`, `e2e.yml`, `mobile*.yml`), the native compile job, fixture leases and selection, the flags and build profiles, the scope records and launch ledger, the device lane, the owner gate, integration, pull requests and release |

## 6. Phases and gates

| Phase | Codex | Devin | Antigravity | Lead |
| --- | --- | --- | --- | --- |
| **0 · Stop the harm** (now) | F4, F5 and F6 screens; F9, F13, F15 | F1 alias, F2, F5 default, F6 help label | F3, F1 spec, F8, F12, F14, F15 on mobile | F1 selection, F7, F10, F11, F13 claims, F16 |
| **A · Design, maps, specification** (no product code) | Samples for every Focus surface, learner and adult, web and mobile, four widths and Arabic | Alert delivery, release roles, device request, contract and analytics proposals; fixture plan | Native safety specification; interaction specification; parity map; test plan, including hardware | The native compile job; the device lane plan; put the samples and choices on the gate page |
| **Gate (owner)** | | | | The samples and the choices in section 8. Gate B for each contract change |
| **B · Build** (in this order) | 1 learner surfaces, 2 parent Focus Center on web and mobile, 3 platform admin, 4 marketing page | Data and routes for each step, ahead of Codex | Native safety first, then mobile parity, device request, strict on devices as decided; the tests | Integration after each step; native builds in CI only |
| **C · Verify** | Fixes | Fixes | The device certification runs on the lead's device lane; browser matrix | Staging evidence; the owner decides whether Focus returns to scope, platform by platform |

### Phase 0 items

| Item | Finding | Owner | What |
| --- | --- | --- | --- |
| F1 | FC-1, FF-01 | Devin (alias), Antigravity (spec), Lead (selection) | A pinned, reviewed lesson alias for the fixture learner's current cell, any objective, written only from reviewed lessons. The staging Focus spec reads it instead of `lesson.servable`. `lesson.servable` stays selected and required, and its floor is set by the owner's answer to choice 2, not by the Focus lane. `lesson.pinned_alpha` exists but hard-codes a 4.NF objective prefix; make it follow the current cell or replace it |
| F2 | FC-2 | Devin | A draft that ai-svc rejected ends a reserve fill as a retryable refusal, within `RESERVE_FILL_MAX_REFUSALS`, not as terminal `ai_unreachable` (`services/learning-svc/src/services/lesson-reserve.ts:154-162`). The gate is unchanged |
| F3 | FC-3 | Antigravity | Journey 1 starts its Focus-start wait when the lesson shell is visible, with the spec's own bounded helper; the warm-up includes the prepare route; journey 6 gets the same fix. No timeout is raised and no retry is added. Then 10 consecutive local runs with retries off pass |
| F4 | FF-03 | Codex | The parent row shows the request clause only when `releaseRequestedAt` is set, with a unit, in ten locales |
| F5 | FF-04 | Codex (card), Devin (default) | The policy offers only the release roles that have a route and a screen today. The contract default stops listing teacher and district admin until the owner answers choice 4. Stored policies keep their values |
| F6 | FF-02 | Codex (copy), Devin (help label) | Until delivery exists, the strict option, the learner's strict body and "We let your grown-up know" say what is true, for example "shown in your Focus Center". A learner who taps Get help now is recorded as asking for help, not as leaving |
| F7 | FC-9 | Lead | When a skipped journey's prerequisite alias failed, the red summary names the alias and its refusal as the class. It does not list the journeys as the failure, and does not advise a re-run |
| F8 | FC-5 | Antigravity | An eighth journey in the required lane closes the learner tab and asserts that the parent row turns "Left the lesson" and that one notice is queued |
| F9 | FF-14, FD-09 | Codex | Get help now (to the Calm corner) and Get my adult appear inside the guard card and the Focus state card, so the supports are one tap away while a card is open. "Use emergency help" in `unlockFailed` points to a button that exists |
| F10 | FC-7 | Lead | Mobile lanes lease `learner.alpha.focus` only when a Focus flow is selected. Done on the integration branch in `43b5b257f`; on `main` since 2026-12-14 as `74d11e4ef` (pull request #602) |
| F11 | FC-6, FF-06 | Lead | A non-shipping job compiles the Swift and Kotlin modules with both switches on, on a schedule and on changes under `apps/mobile/modules/**` and `apps/mobile/plugins/**`. The two comments that say the Maestro Focus flows run against `production-focus-future` are corrected (Antigravity) |
| F12 | FD-03 | Antigravity | Every action on the web guard card is registered as a learner access target, and the mobile blocked card gets the scan bar and scan targets. A switch-only Playwright test and a Maestro test press each action |
| F13 | FD-05, FD-04, FF-09, FD-17 | Codex (copy), Lead (claims) | Claims say what is true until the feature exists: the FAQ's emergency exit, "no shared master passcode", and the two pinning sentences that contradict each other. Focus marketing claims enter the public claims registry (FD-29) |
| F14 | FD-04 | Antigravity | The Pad lesson lock pill and modal show the mode the native call returned, or "could not lock", never "locked" when it is unavailable. The Maestro assertion changes in the same commit |
| F15 | FD-14 | Codex, Antigravity | Releasing a device session asks for confirmation, naming the learner and the device, on web and mobile, as the browser unlock already does |
| F16 | FC-13 | Lead | A cancelled Mobile E2E run starts no device work: the device gates read `!cancelled()`, iOS still runs when Android fails, and only the jobs that take no lease and must report keep `always()`. Added after Deploy — Staging 1298. Done on the integration branch in `35894415d`; on `main` since 2026-12-14 as `e5fefc3c1` (pull request #602). Deploy — Staging 1299 passed on that `main` (`7eaba0228`); it cancelled no Mobile E2E run, so the cancelled-run path is still unseen on a live run |

## 7. Done means

- [ ] Every Phase 0 item has a test that fails on the base and passes after the fix.
- [ ] A staging run where generation fails for the learner's cell fails by naming `lesson.servable`. The five Focus journeys still run on the pinned lesson, and pass.
- [ ] The required Focus lane passes 20 consecutive CI runs with no journey needing a retry.
- [ ] No Focus screen says an adult is alerted, a request exists or a role can release unless it is true, and a test pins each rule.
- [ ] Both native modules compile in CI on every change to them.
- [ ] On hardware, for iOS and Android:
  - an adult unlocks offline;
  - the learner's emergency release works;
  - an emergency call connects to the test number the lead provides;
  - asking to leave reaches the parent;
  - the deadline ends the lock with no network.
- [ ] Every Focus surface matches an approved sample, in ten locales, on web and mobile, and a switch-only user can operate every learner Focus control.
- [ ] Platform admin sees browser sessions; Focus events are counted.
- [ ] No gate was weakened, and Focus stayed out of store builds and off in production throughout.

## 8. Open choices for the owner

The lead asks these at the gate, recommendation first, and records each answer in `../DECISIONS.md` D17.

**Release evidence**

1. **The staging Focus journeys while Focus is out of scope.** Recommended: keep them required for staging certification, on the pinned lesson (F1), so the lock stays proven without generation deciding the release.
2. **How much reserve depth blocks a release.** The floor of 2 claimable lessons was set because the Focus lane opened two fresh lessons. Recommended: once F1 lands, size `lesson.servable` to what a learner needs, a served next lesson for the fixture learner's cell, and keep it required and named.
3. **Pinning a reviewed lesson for the fixture learner.** Recommended: yes, for any objective the learner is on, written only from reviewed lessons.

**Who can do what**

4. **Who may release a Focus session.** Recommended: parents now, and caregivers when the parent's policy names them (choice 8). A teacher may release for learners in their class during the school day, once a class-scoped screen exists. District admins set fleet policy and do not release single sessions.
5. **Remote start.** Recommended: not now. Focus starts when the learner opens a lesson.
6. **Strict on phones and tablets.** Recommended: on a managed device, strict means the learner asks and an adult releases. Until that is built, the parent is told plainly that on a phone or tablet the learner can end Focus from the lesson.

7. **Answering "not yet".** Recommended: yes. The learner sees a calm "Your grown-up says not yet. Keep going", with Get my adult and the Calm corner still there.
8. **Caregivers.** V2's permission table says caregivers never see family Focus settings (`design_handoff_aivo_studio_v15/Prototype/adult/permissions.csv:52`), but the mobile app lets them into the Focus Center. Recommended: follow V2. Caregivers do not see Focus settings. A caregiver may release a session only if the parent's policy names caregivers, and then sees only that session.
9. **The Pad override.** Recommended: replace the shared kiosk passcode with an adult's own sign-in on the device, and open the prompt only from an adult gesture.

**Safety and alerts**

10. **The native emergency exit.** It needs sign-off from a clinical or safety lead before any claim is made. Recommended: a learner can always end a native lock to reach help, with no adult approval. The parent is told at once, and the lock does not come back until the next lesson.
11. **How an adult is alerted.** Recommended: an in-app notification in the parent workspace and a push to the parent app, sent by a server sweep within a minute of the leave or request. Email when the family turns it on.
12. **Countdowns.** Recommended: confirm that no learner Focus surface shows minutes left, as D10 to D13 already say. Adults still see the time left.

**Shipping**

13. **The launch ledger's Focus block.** Recommended: the lead dispatches it with an empty evidence input, so the certificate records Focus as not applicable from the committed decision.
14. **The order in which Focus returns to scope.** Recommended:
   1. web first, since it works;
   2. Android on managed devices after its certification runs;
   3. iOS after Apple grants the distribution entitlement and its runs pass.

   Each step needs the owner's approval.

**Placement**

15. **Where Focus sits in the parent shell.** D15 gives families four destinations and does not place Focus. Recommended:
    - Focus settings, devices and pairing in the account menu, beside Billing and plan;
    - a live session or an open request on Home, under things to decide;
    - Focus alerts in Messages.

## 9. Reports

Each agent appends to its own report at the end of each phase: `report-codex-aivo-focus.md`, `report-devin-aivo-focus.md`, `report-antigravity-aivo-focus.md` in the handoff folder. Use the headings in `../SHARED-BRIEF.md`. State what was checked and what was not, with the command, run id or screenshot that shows it.
