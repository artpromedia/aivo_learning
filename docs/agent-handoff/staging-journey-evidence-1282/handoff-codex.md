# Handoff: Codex (JE-1, lesson-shell prepare in learning-svc)

You are one of three implementation agents. Claude Code is the lead. Read `SHARED-BRIEF.md` first; its rules override anything here. Evidence is in `README.md`, section JE-1.

- **Branch:** the shared integration branch `integration/staging-1282-journey-evidence` (see `SHARED-BRIEF.md`, "One integration branch"). No branch of your own on the remote.
- **Commit trailer:** `Lane: codex`
- **Do not:** open a PR, start or re-run any GitHub Actions workflow, run anything against staging, force-push, or push to any ref except the integration branch.

## Why this lane matters

On staging, and on any tenant that serves generated lessons only, a learner who starts a lesson can get a 503 for two reasons that are both ours: the fresh generation is cut off at 8 seconds even when nothing is stored to fall back on, and a stored reserve lesson has never been through the red-team review, so it can be rejected at the moment the learner opens it. The Focus lock journeys (5 required staging journeys) sit behind this and have failed on three consecutive runs. Fix the product path. Do not change the staging spec, the fixture controller or any gate.

## Your file lane

- `services/learning-svc/src/services/lesson-reserve.ts`
- `services/learning-svc/src/services/served-lesson-gate.ts` (only to expose the review for reuse at fill time; do not change its verdict logic or thresholds)
- `services/learning-svc/src/routes/lesson-shell.ts`: the prepare path only (about lines 3450-3470, 4870-4910, 5190-5400, 6620-6730)
- `services/learning-svc/src/services/prepare-operation.ts` (only if C2 needs it)
- `services/learning-svc/src/lib/metrics.ts` (new counters only)
- `services/learning-svc/tests/**`
- `apps/web/src/lib/lesson-shell/**` and `apps/web/src/lib/api/lesson-shell.ts` only if a response shape changes, and then keep existing shapes valid

Out of lane: `e2e/**`, `scripts/**`, `infra/**`, `.github/**`, `services/learning-svc/src/services/redteam-review-agent.ts`.

## Work items, in priority order

### C1 · Review reserve lessons before they are stored

**Evidence.** `fillShellReserve` (`lesson-reserve.ts`, about 1207-1330) generates up to three lessons, runs `resolveLeveledTemplate` and inserts the rows. The file has no red-team call. The review runs at serve time (`lesson-shell.ts`, about 6631), and a rejection withdraws the row and answers `503 lesson_gate_failed` (about 6640-6728).

**Required behaviour.**
- A reserve row becomes claimable only after the same served-lesson gate that runs at serve time has passed it, including the red-team review. Reuse the existing gate function; do not write a second reviewer or a lighter one.
- The verdict is stored so that the serve-time gate resolves it from cache for the same content digest and does not call the reviewer again for an unchanged row.
- A lesson the reviewer rejects at fill time is never stored as ready. Record the refusal with the existing reserve events and a counter, and continue with the next candidate within the fill's existing bounds.
- Commit each passed row as it passes. Today all rows of one fill appear only when the last one finishes.
- Rows already in the table with no stored verdict must not be served as if reviewed. State in your report how they are handled (re-reviewed on next fill, or invalidated).

**Tests.** Extend `tests/lesson-reserve.integration.test.ts` (and `tests/lesson-reserve-studio.integration.test.ts` if the studio path shares the fill): a rejected candidate is not claimable; a passed candidate is claimed and served with a cached verdict and zero reviewer calls at serve time; a partial fill leaves the passed rows claimable.

### C2 · Do not refuse at 8 seconds when nothing is stored

**Evidence.** `lesson-shell.ts:5217-5233` races the generation against `lessonFreshDeadlineMs()` (default 8000, `lesson-reserve.ts:141-158`) whether or not a reserve row exists. The empty-cell path at about 4877-4909 already awaits the generation when no ready row exists.

**Required behaviour.**
- When the first claim finds no row, the prepare continues under the existing interactive budget and the existing `202 preparing` reconcile contract (`prepare-operation.ts:27-31`), and answers `ready` when the generation and its gate pass. The 8-second deadline keeps its purpose: it bounds the wait only when a stored lesson can be served in its place.
- No change to the hard upper bound a learner can wait, and no change to the default of `LESSON_FRESH_DEADLINE_MS`.
- The web stage and the mobile stage already handle `202 preparing`. Confirm that with the existing tests (`apps/web/src/lib/api/__tests__/lesson-shell-prepare-recovery.test.ts`) and add a case if the path you now exercise is uncovered.

**Tests.** `tests/lesson-shell-prepare-recovery.integration.test.ts`: with an empty reserve and a generation that takes longer than the fresh deadline but less than the interactive budget, the prepare ends `ready`; with a stocked reserve and a slow generation, the reserve row is served at the deadline as today.

### C3 · A rejected lesson does not end the prepare while budget remains

**Evidence.** A serve-time rejection answers 503 at once (`lesson-shell.ts`, about 6640-6728). With C1 in place this should be rare; it remains reachable for a fresh generation.

**Required behaviour.** On a content rejection, try the next reviewed reserve row if one exists; otherwise regenerate once and review again, inside the same prepare operation and the same budget. If the budget ends first, answer the existing typed 503. Bound the attempts explicitly and emit a metric per attempt. Never serve unreviewed or rejected content.

**Tests.** First candidate rejected and second passes: `ready`. All candidates rejected: the existing `lesson_gate_failed` refusal with unchanged shape.

### C4 · "Start fresh" keeps the saved lesson until the new one is ready

**Evidence.** `lesson-shell.ts:3458-3466` marks the resumable session `ABANDONED` before the new prepare can fail.

**Required behaviour.** The saved session is abandoned only once the new session is persisted. After a refusal the learner can still resume. Keep the `lesson_abandoned` event with `reason: "start_fresh"`, emitted at the new point.

**Tests.** Start fresh with a failing generation: the earlier session is still resumable on the next prepare.

### C5 · Report, do not build: a readable reserve depth

The lead will add a fixture-controller prerequisite that proves a reviewed lesson is ready for a given learner and tutor before the Focus spec runs. In your report, name the existing read (route, auth, response field) that exposes ready reviewed depth for one learner, tutor and plan, or state that none exists and propose the smallest read-only route. Do not add it without the lead's reply.

## Verification

```bash
pnpm --filter @aivo/learning-svc typecheck
pnpm --filter @aivo/learning-svc test          # needs Postgres; see docs/ci/run-ci-locally.md
pnpm --filter @aivo/web exec vitest run src/lib/api/__tests__ src/lib/lesson-shell
```

Confirm the package names from each `package.json` before running. Report counts for the base and for your commits.

## What a correct fix predicts on staging

The Focus `beforeAll` prepare for `learner.alpha`/`nova` answers `ready`, either from a reviewed reserve row (`verdictSource` cache hit) or after a `202 preparing` reconcile. `fresh_deadline_exceeded` no longer appears when the reserve is empty. If the next run still shows `lesson_gate_failed` with `verdict=rejected(fresh_review)`, C1 or C3 is incomplete.

## Update 2026-12-08: one more filler behaviour to carry

A separate session fixed one thing in the filler on branch `ccr-ecadec0d-o88v9d`, commit `783c4cb0`. It conflicts with your commits in `lesson-reserve.ts` and its test, so it is not on the integration branch. Read it with `git fetch origin ccr-ecadec0d-o88v9d && git show 783c4cb0`, then carry the behaviour in your own structure:

- After a refusal that another draft could change (quality, grounding, schema, a cached rejected row, and now your fill-time review), the filler asks for another draft of the same school day instead of ending the fill.
- The fill tolerates a small fixed number of refusals (that commit uses 2) and then stops.
- It stops at once on a reason no draft can change: `flag_off`, `required_sources_missing`, `ai_unreachable`.
- A refused draft is never stored, each refusal is counted by the existing metric, and the log line says whether another draft is asked for.
- Its test is "one gate refusal does not end the fill" in `lesson-reserve.integration.test.ts`. Port it.

If your commits already do this, say so in your report with the test that proves it.

What run 1282 showed for JE-1, from that session's reading of the logs: the fixture controller's converge consumed learner alpha's only stored lesson, the background refill stopped at its first gate refusal, and the Focus stage then generated fresh past `LESSON_FRESH_DEADLINE_MS`. Check this against your own reading before relying on it.
