# design/e2e-state-contracts — implementation ledger

Workstream from `design_handoff_e2e_state_contracts/` (ten contract docs +
five boards): explicit semantic state for the adaptive lesson shell, tutor
catalog/entitlement, invitation/auth lifecycle, teacher shell, and launch
normalization — asserted by stable ids + `data-state`, never display copy.
No rebrand, no navigation redesign.

## What landed (per doc-10 §D sequence)

1. **`packages/ui-state-contracts`** (new, workspace pkg): per-surface unions,
   the doc-09 id registries (`LESSON_IDS`, `TUTOR_IDS`, `AUTH_IDS`,
   `TEACHER_IDS`), and the shared pure logic — `deriveLessonShellUiState`
   (ONE derivation for web `data-state` and mobile `testID`),
   `uiStateForPrepareStatus`, `stepCounterAllowed`/`lessonStarted` (W1),
   `entitlementOrLocked` (fail closed), `ctaKindFor`, `gateStateForProbe` +
   enumeration-safe set, `areaStateForError` (403 ≠ 5xx), `deleteGateMode`,
   `normalizeLaunchState` (S5, 9 rows) + `launchDecisionEvent`. 21 unit tests.
   Consumption: web via `workspace:*`; mobile via babel/tsconfig alias.
   Mobile's node-runner battery resolves no aliases, so
   `apps/mobile/src/lib/lessonShellSemantics.ts` is the derivation's
   dependency-free twin, pinned byte-identical over the ENTIRE input space
   (~46k cases) by `lesson-shell-semantics.test.ts` — the same pattern as
   `recovery-kind-parity`.

2. **Lesson shell.** Web `LessonShellClient` mounts the constant
   `lesson-shell-root[data-state]` + exactly one `lesson-root-<state>` per
   render (display:contents wrappers — zero layout change), the single
   `lesson-live` region, and **Invariant W1**: the step counter
   (`lesson-step-counter`) no longer exists in the DOM on the welcome step
   (it previously rendered there — the exact run-33433327407 trap). Gate
   cards got roles + CTA ids (`lesson-gate-*`, `lesson-resume-*`); controls
   got `lesson-start/-next/-exit`, `lesson-break-resume`,
   `lesson-complete-*`, `lesson-support-*`, `lesson-speak-record`,
   `lesson-move-done`, `lesson-roadmap`; the mid-lesson offline strip carries
   `lesson-reconnect-banner`. Mobile `TutorStage` adopted the same grammar
   (`lesson-root-<state>` inside `lesson-shell-root`; speech/movement/
   reflection split from step kind; `reconnecting` from the shared hook's
   online mirror), and `StageRoadmap` gained the W1 `started` gate — the
   `lesson-step-counter` anchor and the tablet "Stage n of N" numerals no
   longer exist on welcome. Maestro `learner-lesson-complete` now waits
   `lesson-root-welcome`, asserts the counter ABSENT, starts, waits
   `lesson-root-step`. New Playwright suite
   `lesson-shell-state-contract.ui.spec.ts` (W1 count-0→count-1, single
   mounted root, id-addressed resume); the three lesson-opening UI helpers
   dropped their `/keep going/i` copy waits for ids.

3. **Tutor catalog.** `StagesClient`: `tutors-root-<state>` +
   `data-state` (loading/unavailable/empty/ready), `tutors-retry`,
   `tutors-card-<slug>` on every card + exactly one
   `tutors-card-<slug>-unlocked/-locked` (mobile-parity ids), continue CTA =
   `lesson-start-cta[data-cta-kind="continue"]`. `TutorPreviewClient`:
   **fail-open bug fixed** (a tutor missing from the entitlement payload
   rendered the full unlocked preview; now locked), state roots
   `tutor-preview-loading/-ready/-locked/-lock-race`, `preview-locked-ask`,
   `lesson-start-cta` with `data-cta-kind` derived through the shared
   `ctaKindFor` from real reads, and a REAL lock-race: entitlements
   revalidate on window focus; an unlocked-then-locked flip renders the
   banner state (focused, `tutor_lock_race_shown`), never the Start CTA.
   New `tutor-entitlement-states.ui.spec.ts` proves the 14-card
   exactly-one-state contract and that a locked tutor's tree contains NO
   `lesson-start-cta` node.

4. **Invitation/auth (mobile).** `auth-invite-back-to-sign-in` now exists in
   the probing branch too (every branch, always last).
   `auth-invite-accepted` + `-continue` landed as a real server-confirmed
   confirmation state in `AcceptInvite`. `restoreSession` distinguishes
   corrupt persisted state from absent → one-time
   `auth-persistence-cleared-note` on sign-in (nothing else wiped).
   Sign-out gained the `auth-signout-progress` scrim (local teardown is
   awaited; a user is never trapped signed-in). New i18n keys shipped in all
   ten locales.

5. **Teacher shell.** New `TeacherStateRegion` renders
   `teacher-<area>-root-<state>` + `data-state` with the 403→`denied`
   (no retry) / 5xx→`unavailable` (retry) split — reads already carried
   `SVC_403` in `error.code`, so no transport change was needed — and makes
   `ready` exclusive (stale rows can no longer co-render beside an error).
   Applied to quizzes, assignments, gradebook. Delete flow:
   `teacher-quiz-delete-dialog` with the full `data-state` machine
   (impact-loading/blocked/confirmable/armed/regated/forbidden/deleting —
   armed/deleting merged inside `DestructiveDialog`), ids for
   confirm/type/blocked/regated, `teacher-quiz-deleted-banner`. Create form:
   `teacher-quiz-form-dialog` (`form|saving|save-failed` — failure now
   renders INLINE with values preserved instead of a toast), field/footer
   ids, and a dirty guard (existing `useUnsavedGuard` +
   `UnsavedGuardDialog`, now carrying the `teacher-form-discard-*` ids,
   `alertdialog` role). Rows: `teacher-quiz-row[data-id][data-status]` +
   `teacher-quiz-row-menu`; `teacher-quizzes-new`. `teacher-parity.ui.spec`
   rewired from 18 `getByText` to 6 (state selections now ride ids).

6. **Launch normalizer.** `normalizeLaunchState` (pure, 9-row table-tested in
   the package) is now evaluated on the REAL inputs at the signed-in launch
   conclusions in `AppContext` and emitted as the `launch_decision`
   breadcrumb (navTelemetry vocabulary extended). A mobile conformance suite
   pins the normalizer to the behaviors the session-lifecycle A–H tests
   enforce on the real `AppProvider`, plus the hold-disposition premise and
   token-free breadcrumbs.

7. **Registry + gates.** `ci/ui-contract-ids.json` (the doc-09 registry as
   landed; `ci/components.json` is the deploy-component registry with a
   closed schema, so the id registry lives beside it) enforced by
   `ui-contract-registry.test.ts` (presence per platform, parity pairs,
   grammar). `e2e/copy-selector-baseline.json` +
   `copy-selector-ratchet.test.mjs`: `getByText` is forbidden outside the
   grandfathered admin/district/plane counts, which may only shrink
   (138 → 126 in this change).

## Deviations from the handoff (deliberate, with reasons)

- **`ci/components.json`** has `additionalProperties:false` and drives the
  build matrix/deploys — registering testids there would break its schema
  and consumers. The id registry is `ci/ui-contract-ids.json`.
- **Reconnecting (web)** rides the existing offline banner + editable step
  (`lesson-reconnect-banner`, `data-state="reconnecting"`); the hook has no
  transport-retry machinery, so `lesson-reconnect-retry` (manual retry after
  10 s) is NOT implemented — answers already queue durably and flush on
  reconnect.
- **`error-terminal`** is reachable only for schema-invalid responses (resume
  offer without facts, completion without summary, in-step invariant break);
  the hook has no session-expired/invalid-script codes to split further.
- **Mobile pending-invite banner** (`auth-invite-pending-banner`): the app
  deliberately renders the full `AcceptInvite` surface when a signed-in
  launch holds an invite (invite-precedence, pinned by tests). The queued
  banner contradicts that shipped, tested precedence — not implemented; the
  normalizer still reports `queuedInvite` for observability.
- **`auth-signout-failed-note`**: mobile sign-out is local teardown + Clerk
  callback only; there is no server-revoke result to report on. No note.
- **SR copy matrix (doc 02 SR column) and Storybook/VRT inventories
  (doc 10 §B/§C)**: not landed — the SR lines are new copy ×10 locales and
  the repo has no Storybook; the VRT frame set builds on the ids landed
  here. The roles/live-region semantics per state DID land.
- **Teacher small-screen sheet** (`teacher-sheet`): forms keep the existing
  Modal at all sizes (AssignmentEditModal already bottom-sheets via CSS);
  no container swap was built. Inner ids are size-independent, as required.
- **Grade-editor copy asserts** (6 remaining `getByText` in
  `teacher-parity.ui.spec.ts`): they assert category-editor validation and
  max-points notes — surfaces doc 09 defines no ids for. Grandfathered in
  the ratchet; converting them means extending the registry first.
- **`partial`/`retrying` catalog states**: unreachable on web — the
  entitlement adapter always emits all 14 tutors and `useResult` has no
  refetch-with-content phase. The unions carry them for the platforms that
  can reach them; nothing renders a state it cannot be in.

## Verification (this container)

- `packages/ui-state-contracts`: 21/21.
- Mobile battery: 864 pass / 7 pre-existing environmental failures
  (`packages/focus-contract/dist` build artifact + `expo/metro-config`,
  absent here) — including the ~46k-case lesson-shell parity suite, the
  launch conformance suite, the registry gate (6/6), invite-gate pins (9/9),
  e2e-coverage (11/11).
- `scripts/ci` ratchet 2/2; Maestro flow audit clean (258 strings matched,
  auth-door policy holds); workflow validators pass; all edited web/mobile
  files transpile clean (full `tsc`/vitest need node_modules — CI runs them).
