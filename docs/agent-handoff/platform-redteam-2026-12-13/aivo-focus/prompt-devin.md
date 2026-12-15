# Prompt for Devin: the services, contract and lesson supply behind Aivo Focus (D17)

Hand this whole file to Devin.

---

You are Devin on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner said Aivo Focus, the lesson lock, has been one of the key failures when pushing code. They want it fixed in design, in function and end to end on web, iOS and Android.

**Your part.** You own:

- the Focus services and routes;
- the Focus contract;
- alert delivery;
- the lesson reserve and the fixture lesson aliases that Focus evidence depends on.

Codex designs the screens; Antigravity owns mobile, the native modules and the tests. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `aivo-focus/BRIEF.md` in the same folder
3. `evidence/aivo-focus.md`, then:
   - in `evidence/aivo-focus/ci.md`: FC-1, FC-2 and FC-11, and section 3 (what changed since 2026-12-10);
   - in `function.md`: FF-01, FF-02, FF-04, FF-07, FF-11 to FF-13, FF-15, FF-19 and FF-20, with sections 4 and 5;
   - in `design.md`: FD-02, FD-04, FD-11, FD-15, FD-17, FD-18, FD-21 and FD-22.
4. `DECISIONS.md` D15 and D17, and `docs/release/focus-scope-decision.json`
5. The code:
   - **Web services:** `apps/web/src/server/services/focus/**` (`browserSessions.ts`, `release.ts`, `sessions.ts`, `policy`, `rollout.ts`), `apps/web/src/app/api/**/focus/**`, `apps/web/src/server/services/iep/notify.ts`, `apps/web/src/server/services/devices/lock-sessions.ts`;
   - **Contract:** `packages/focus-contract/src/**`, and the browser wire in `apps/web/src/lib/api/wire/focus.ts`;
   - **Admin:** `services/admin-svc/src/routes/focus-ops.ts`;
   - **Lesson supply:** `services/learning-svc/src/services/lesson-reserve.ts`;
   - **Fixtures:** `scripts/ops/staging-fixture-controller-core.mts` (the `lesson.servable` and `lesson.pinned_alpha` aliases) and `e2e/fixtures/required-state.yaml`.

If the `aivo-focus` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Anything that returns from the release comes first (DV1-6b, run 1298), then your open D0 items and your D15 and D16 Phase 0. F1 and F2 below are release work if run 1298 fails on `lesson.servable`: the lead will tell you.

## Why Focus depends on you

**Release evidence.** Every red staging run since 1292 is red because the Focus journeys' lesson prerequisite could not claim two reviewed lessons for the fixture learner's cell. It was not the lock (FC-1). The existing pinned alias hard-codes a 4.NF objective while the fixture learner has been on other cells (`staging-fixture-controller-core.mts:5192`). One rejected draft ends a reserve fill as terminal `ai_unreachable` (FC-2).

**False statements.** The other Focus screens make claims your services cannot back:

- an alert that reaches no one in real time (FF-02);
- release roles that no route admits (FF-04);
- a Pad lock that reports "locked" and checks a shared passcode (FD-04).

**What is missing.** Mobile cannot ask to leave (FF-07). Platform admin cannot see browser sessions (FF-12). Focus events are never emitted (FF-13).

## Phase 0: stop the harm (no gate needed)

Each item needs a test that fails on the base.

- **F1, the alias (FC-1, FF-01).** Make a pinned, reviewed lesson alias that follows the fixture learner's current cell, for any objective. Either change `lesson.pinned_alpha` or add an alias beside it.
  - It writes only reviewed lessons, with no raw deletes and no mastery writes, as the existing alias does.
  - It says by name when no reviewed lesson exists for the cell.
  - `lesson.servable` keeps its rule and its floor. The lead selects the new alias, and Antigravity's staging spec reads it.
- **F2 (FC-2).** In `services/learning-svc/src/services/lesson-reserve.ts:154-162`, a draft that ai-svc rejected ends a fill as a retryable refusal, within `RESERVE_FILL_MAX_REFUSALS`. Only a real outage stays terminal `ai_unreachable`.
  - First confirm how an ai-svc validation rejection reaches learning-svc today, and write it down. The CI review could not confirm it without service logs.
  - The gate does not change.
- **F5, contract half (FF-04).** The default `releaseRoles` (`packages/focus-contract/src/policy.ts:97`) lists only roles that a release route admits today. Stored policies keep their values. The server ignores, and the screen does not offer, a role no route serves until the owner answers choice 4.
- **F6, the help label (FF-02).** A learner who taps Get help now is recorded as asking for help, not as having left. Today they leave the shell, heartbeats stop, and the parent later reads "lesson tab was closed or left".

## Phase A: proposals and plan (no product code)

1. **Gate B proposals.** For anything that needs a migration, a new route, a changed contract or a change to who may release, write `proposal-d17-<topic>.md`. Put the smallest option first, and say what the screen shows without it. Expected topics:
   - **Alert delivery (FF-02, FD-02, choice 11):**
     - a server sweep that finds left sessions and new requests within a minute;
     - delivery to the parent workspace's notification list (not only the IEP outbox);
     - push to the parent app through the existing push path, or a named new one for the lead to approve;
     - email when the family turns it on, and who runs the email relay.
   - **Release roles (FF-04, FD-15, choices 4 and 8):** class-scoped teacher release during the school day; caregiver release when the parent's policy names caregivers; "not yet" as an adult answer, with what the learner is told (choice 7).
   - **The device release request (FF-07):** a learner request on the device protocol, its throttle, and how the adult's answer reaches the device.
   - **The contract in one place (FF-19):** move the browser session wire and the `superseded` outcome into `packages/focus-contract`; align the device command kinds; map `platform_support`.
   - **Platform admin reads of browser sessions, leave alerts and release requests (FF-12, FD-21).**
   - **Focus events (FF-13):** starts, releases, leaves, failed releases and requests, with no learner identifiers in the counters.
   - **The Pad override (FD-04, choice 9):** an adult's own sign-in on the device, replacing `kiosk.exitPasscode`.
   - **Remote start (FF-11, choice 5):** write it only so the owner sees its cost; build nothing.
2. **Fixture plan.** Say how the hermetic lanes get deterministic Focus data for every state: no adult on file, request throttled, left, superseded, offline expiry, released, not yet. Say what the staging test tenant needs. Use the smallest mechanism a production build refuses (SHARED-BRIEF rule 5).
3. **Server strings.** List every Focus string the server writes (`browserSessions.ts:264-338`, `:773-830`; `services/comms-svc` Focus templates), with the key it should become (FF-15, FD-18).

Commit, write the Phase A section of `report-devin-aivo-focus.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build (after the gate)

Land your part of each BRIEF step before Codex starts it. Focus flags stay as they are.

1. **Learner surfaces.** The states the samples show come from the server: waiting, not yet, released, ended, no adult on file. Today the session wire maps only engaged and released (`apps/web/src/app/api/learn/focus/session/route.ts:123-141`).
2. **Parent Focus Center.**
   - Alert delivery as approved.
   - The request inbox read and the "not yet" answer.
   - A last-confirmed time on every live row (FD-17).
   - Server strings as keys in ten locales.
   - Bound the leave read (FF-20).
3. **Release roles** as the owner decided, each with its scoped route and tests. A teacher outside the class, a caregiver the policy does not name, and an adult in another tenant are each refused.
4. **The device request** on the contract and the route, with the drift test updated on both sides.
5. **Platform admin and analytics:** the browser session reads in admin-svc, and the Focus events.
6. **The Pad override** as approved, and `lessonLockController` told the real mode by the server's session record (with Antigravity).

**Authorisation.** Every new or changed route keeps the tenant, guardian or class scope it has today, and a test proves the refusal outside it. Kill switches keep governing new starts only. Settlement, expiry and release are never gated (`rollout.ts:10-14`).

Every item needs a hermetic test that fails on the base and passes with your commits. Run the checks under "Verification" in `handoff-devin.md`, add the Phase B section to your report with exact pass and fail counts, push and stop.

## Not yours in this work

- **Codex:** components, CSS and catalogue copy for screens.
- **Antigravity:** mobile code, the native modules, web behaviour and the Playwright and Maestro tests.
- **Lead:** workflows, fixture selection, leases, flags, build profiles, the claims registry and the launch ledger.

You add a message key only for a string your code owns, in all ten locale files, without reordering the file.

## You are done when

- A red staging run says whether lesson supply or the lock failed.
- Every alert a Focus screen promises reaches the adult, within a minute.
- Every role the policy offers can release, inside its scope, and no other can.
- Platform admin sees every kind of Focus session.
