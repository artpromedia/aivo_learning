# Unit coverage gate (measured ratchet)

## Why this exists

CI runs the full test suite via `pnpm turbo test`, but that command has **no
coverage threshold** — it passes even at 0% coverage. A suite can rot (dead
tests, deleted assertions, new untested code) without CI noticing.

This gate adds an **enforced, measured coverage floor** for the packages whose
coverage we have actually measured. It is **additive**: `pnpm turbo test` still
runs the whole suite unchanged; the gate runs the coverage-enabled vitest for the
gated packages and **fails the build if coverage regresses below a measured
floor**.

Every floor in this gate is backed by a real `vitest run --coverage` measurement
(v8 provider) taken on **2026-06-28**. No floor is a blind / aspirational number.

## What is gated today

| Package | Provider | Measured baseline (2026-06-28) | Enforced floor |
|---|---|---|---|
| `@aivo/events` | v8 | Statements 100% (8/8), Branches 100% (2/2), Functions 100% (2/2), Lines 100% (8/8) | stmts 95 / branches 90 / funcs 95 / lines 95 |
| `@aivo/homework-svc` | v8 | Statements 56.79% (305/537), Branches 49.76% (214/430), Functions 60.41% (58/96), Lines 59.83% (283/473) | stmts 55 / branches 48 / funcs 58 / lines 58 |

Floors are pinned **just below** the measured numbers so the gate passes today
and can only be **raised**. They live in each package's `vitest.config.ts` under
`test.coverage.thresholds`, alongside a comment recording the baseline.

### Notes on the baselines

- **`@aivo/events`** is almost entirely TypeScript type declarations and `const`
  literal arrays, which the compiler erases — so the v8 instrument only sees the
  handful of runtime helpers (`idempotencyKeyFor`, `isLearningEventType`, the
  event-builder factories). The runtime surface is tiny (8 statements), so a
  single uncovered branch is a large percentage swing. That is intentional: any
  new runtime branch/function in this package must ship with a test.
- **`@aivo/homework-svc`** has a real, sizeable surface (537 statements across
  routes, OCR pipeline, session store, services). 55 tests cover the OCR
  orchestrator, focus monitor, step engine, profile adapter and event helpers
  well; `uploads.ts`, `homework-ocr.ts`, `session-store.ts` and the
  `self-regulation-recommender` are the obvious next targets to raise the floor.

## What is NOT gated yet, and why

- **`apps/web`** — measured but **deliberately not gated this run**. Two reasons:
  1. The suite is very large (multi-minute, dozens of integration/e2e/route
     suites that boot in-process Postgres). Adding it to the fast CI gate would
     materially slow the green-gate.
  2. At the time of measurement it had **failing tests** in the web spine
     (`can()` permission tests, i18n catalog coverage tests) which are owned by a
     different workstream. A coverage gate on a red suite is meaningless. Once
     the web spine is green and the suite is split/sharded, add `@aivo/web` to
     `GATED_PACKAGES` in `scripts/ci/coverage-gate.sh` with a measured floor.
- **Other `packages/*` and `services/*`** — not yet measured for a stable
  baseline. Only packages with a measured, reproducible number get a floor; we
  never set a blind threshold.

## How to measure locally

Per gated package (this is exactly what CI runs — the threshold lives in the
package's `vitest.config.ts`, so no extra flags are needed):

```bash
pnpm --filter @aivo/events       exec vitest run --coverage
pnpm --filter @aivo/homework-svc exec vitest run --coverage
```

Run the whole gate (all gated packages, fails on any regression):

```bash
pnpm coverage:gate
# -> bash scripts/ci/coverage-gate.sh
```

To re-measure a fresh baseline (e.g. before raising a floor), temporarily zero
the thresholds so vitest reports without failing:

```bash
cd services/homework-svc
./node_modules/.bin/vitest run --coverage \
  --coverage.thresholds.lines=0 --coverage.thresholds.statements=0 \
  --coverage.thresholds.functions=0 --coverage.thresholds.branches=0
```

> The coverage `include`/`exclude` scope is declared in each package's
> `vitest.config.ts`. Keep that scope identical when re-measuring, or the
> denominator (and therefore the percentage) will shift.

## Ratchet policy

1. **Floors only go up.** When a package's tests improve, re-measure and raise
   the floor in its `vitest.config.ts` to just below the new number. Never lower
   a floor to make a red build pass — fix the tests instead.
2. **New runtime code must keep the package above its floor.** If a PR drops
   coverage below the floor, the `Unit coverage gate` CI step fails; add tests
   (or, rarely and with justification, narrow the measured surface).
3. **Adding a package to the gate** requires a measured baseline: measure it,
   pin `coverage.thresholds` just below the measurement in its
   `vitest.config.ts`, then add its name to `GATED_PACKAGES` in
   `scripts/ci/coverage-gate.sh`. Update the table above.
4. Floors are a *floor*, not a target — they exist to prevent regressions, not to
   cap ambition. Raising them as the suite matures is the whole point.

## Where it runs in CI

`.github/workflows/ci.yml` → job `verify-test` (a dependency of the required
`verify` check) → step **"Unit coverage gate (measured floor — events,
homework-svc)"**. Since 2026-11-15 the unit suites themselves run in the
parallel `verify-test-shard` jobs; `verify-test` is their fan-in, builds the
gated packages' dependencies and runs `pnpm coverage:gate`. It does not replace
or remove any suite.

## Files that own this gate

- `scripts/ci/coverage-gate.sh` — the gate runner (list of gated packages).
- `packages/events/vitest.config.ts` — events floor + baseline comment.
- `services/homework-svc/vitest.config.ts` — homework-svc floor + baseline comment.
- `.github/workflows/ci.yml` — the `Unit coverage gate` CI step.
- root `package.json` — the `coverage:gate` script.
