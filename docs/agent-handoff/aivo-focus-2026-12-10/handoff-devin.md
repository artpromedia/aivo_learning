# Handoff: Devin (evidence for the lock before merge, the staging spec, native source)

You are one of two implementation agents. Claude Code is the lead and the only agent that pushes. Read `SHARED-BRIEF.md` first; its rules override anything here. Evidence is in `README.md`, sections F-2, F-3 and F-5.

- **Local branch:** `focus/devin` from the lead branch `claude/trusting-ramanujan-euqnvk` at the commit named in `lead-status.md` ("Base for the lanes"). It is `main` at `05f14d46` plus the lead's first commits, which touch this spec.
- **Commit trailer:** `Lane: devin`
- **Delivery:** `focus-devin-<n>.patch` (see `SHARED-BRIEF.md`). Deliver after D-1; the lead needs it first.
- **Do not:** push, open a pull request, start any workflow, run anything against staging.

## Why this lane matters

The only browser test of the strict lock runs on staging after a deploy, and it has not reached its first lock assertion since 2026-12-04, because the generated lesson it opens keeps being refused. The lock needs evidence that exists before merge and does not depend on a model. The staging spec stays as the end-to-end proof and must say clearly which prerequisite failed.

## Your file lane

- `e2e/tests/ui/focus-strict-lock.ui.spec.ts` (new) and helpers under `e2e/utils/focus-*.ts`
- `e2e/tests/staging/focus-browser-strict-lock.spec.ts`
- `e2e/fixtures/staging-journeys.expected.json` (Focus titles only, and only if a title changes)
- `apps/web/src/lib/focus/useBrowserFocusSession.test.ts`
- `apps/web/src/components/learner/lesson-shell/LessonShellFocusLifecycle.test.tsx`
- `apps/mobile/modules/lesson-lock/android/**`
- `apps/mobile/src/__tests__/lesson-lock-structured.test.ts` and a new test beside it

Out of lane: all web product source (Antigravity or the lead), `services/**`, `scripts/**` (lead), `e2e/playwright*.config.ts` (lead; request the project entry you need), `infra/**`, `.github/**`.

## Work items, in priority order

### D-1 · A browser journey of the lock that runs before merge

Write `e2e/tests/ui/focus-strict-lock.ui.spec.ts`. Read `e2e/README.md` and two existing `e2e/tests/ui/*.ui.spec.ts` files first and use the same harness, sign-in helpers and lesson source they use. The lesson must come from whatever the hermetic stack already serves without a model call (an authored or seeded lesson). If the hermetic stack cannot open a lesson shell for a learner at all, stop and report exactly what is missing; do not mock `/api/learn/focus/**` in the browser, because those routes are what this test exists to exercise.

Journeys, each independent (no serial block, each opens its own lesson and its own Focus session):

1. Strict mode: Exit shows the guard card with "ask a grown-up" and no save-and-exit (`focus-guard-card`, `focus-guard-ask-unlock`, `focus-guard-save-exit`).
2. Strict mode: the learner terminal answers 409 `STRICT_LOCKED` and the parent still lists the session as active.
3. A release request notifies once and the second is throttled.
4. The parent releases; on the tab's next reconcile (dispatch `visibilitychange`, no reload) the card comes down and Exit leaves the lesson.
5. Save-and-exit mode: the card offers save-and-exit and the session settles.
6. A reload in strict mode: the tab is bound to an active session afterwards, and the predecessor, if replaced, is recorded as agreed in D-4.
7. A second tab for the same lesson: the newer tab owns the session and the older one reports the conflict (the `BroadcastChannel` claim in `useBrowserFocusSession.ts`).

Entitlement, policy and the rollout flag are set through the local stack's own configuration and seed, never by patching product code. List the environment and seed you needed under "Requests for the lead": the lead wires the Playwright project and the CI job.

Proof: show at least one journey failing when the corresponding server rule is broken locally (for example, make the terminal accept a strict release, run, revert). Describe it in your report; do not commit the mutation.

### D-2 · Hook lifecycle tests

`apps/web/src/lib/focus/useBrowserFocusSession.test.ts:32-58` covers pure functions only. Add tests of the hook with fake timers and a mocked `@/lib/api`: start on a session id; a typed denial leaves learning unprotected and blocks nothing; reconcile on `visibilitychange`, `pageshow` and `online`; adopting "expired while you slept"; the local deadline timer; the `BroadcastChannel` claim and the `conflicted` state; no reconcile while hidden. Do not change the hook. A defect you find goes under "Requests for the lead" with a failing test marked as such in the report, not committed as a failing test.

### D-3 · The staging spec names the failed prerequisite

In `e2e/tests/staging/focus-browser-strict-lock.spec.ts`:

- Replace the hardcoded `TUTOR_SLUG = "nova"` (line 23) with the tutor the fixture manifest resolves. The lead adds a `lesson.servable` alias for the web lane that carries `tutorSlug` in its resolved ids, and selects it in the workflow. Read it with `resolvedId`, as lines 514-515 do for the learner. Refuse to run when the alias is not verified, the same way `hasVerifiedFocusEntitlement` (lines 81-87) refuses for the entitlement: the journeys then fail by name on the missing prerequisite. The alias is built and is named exactly `lesson.servable` (`e2e/fixtures/schema.ts`, `scripts/ops/staging-fixture-controller-core.mts`); its `resolvedIds` carry `tutorSlug` and `learnerId`. The lead's commits also added `role=` to `describeRefusal` and `lessonRole` to `driftFamiliesOf` in this spec; keep both.
- A setup failure caused by the lesson prepare currently reports under the first journey's title, "strict mode shows an unlock request…". Keep the title, and prefix the error message of every prepare failure in `openFreshLesson` and `reloadShell` with `lesson prerequisite, not the Focus lock:`. The assert step prints the first line of the error, so the run summary will say which system failed.
- Do not change a timeout, add a retry, or split the serial block. The journeys act on one session by design.

Hermetic proof: extend `e2e/utils/prepare-outcome.test.ts` or add a `node --test` file for any helper you extract. `npx playwright test --list --project=staging-fixture-chromium` must still list 20 tests in 4 files with the five Focus titles unchanged.

### D-4 · Tests follow the supersede contract (D2)

Antigravity changes a same-tab supersede from `outcome: "released"` to `outcome: "superseded"` (`SHARED-BRIEF.md`, "Where the lanes meet"). Update the staging spec's assertion at lines 609-615 and its comment at 594-601, and the matching expectation in `LessonShellFocusLifecycle.test.tsx` if it has one. Until the server change is merged the staging spec must accept exactly the new value; the lead merges both lanes into one pull request, so there is no window where staging has one without the other.

### D-5 · Kotlin source that can compile

`apps/mobile/modules/lesson-lock/android/src/main/java/com/aivo/lessonlock/FocusSessionStore.kt:212` has a raw NUL byte inside the string literal passed to `joinToString`. Replace it with an escaped separator (`"\u0000"` if a NUL separator is intended, otherwise a newline) and find where the value is parsed back. The audit found `priorLockTaskPackages` is written (line 212) and removed (line 286) and never read. Either read it where the prior lock-task packages are restored, or remove the write; decide from `LessonLockModule.kt` and say which in your report.

Then scan every file under `apps/mobile/modules/lesson-lock/android` and `apps/mobile/modules/aivo-focus/ios` for bytes below 0x20 other than tab, newline and carriage return, and add a `node --test` or jest test that fails if one appears. If you have an Android SDK, compile the module and report the result; if not, say so. The lead adds the CI compile job.

## Verification

Baseline first, then after each item:

```bash
node --test e2e/utils/*.test.ts
NODE_OPTIONS=--max-old-space-size=4096 pnpm --dir e2e typecheck
(cd e2e && npx playwright test --list --project=staging-fixture-chromium)
pnpm --filter @aivo/web exec vitest run src/lib/focus src/components/learner/lesson-shell/LessonShellFocusLifecycle.test.tsx
pnpm --filter @aivo/mobile test -- lesson-lock focus
```

Plus the command that runs your new UI spec locally, written out in full in your report so the lead can repeat it.

## What "done" looks like

A pull request that breaks the strict lock fails a browser test before merge, with no model call involved. The staging Focus journeys read their tutor from the manifest and a refused lesson is reported as a lesson prerequisite. The Kotlin file has no control bytes and a test keeps it that way.
