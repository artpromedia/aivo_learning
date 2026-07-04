# End-to-End Certification

The promise, as an executable claim: **a Grade-4-enrolled learner reading at
Grade 2 is taught Grade-4 objectives, presented at Grade-2 access level,
with support that fades — and every step of that is persisted data.**

This document records what was actually executed, on what, with what result.
Nothing here is credited on prompt text or type definitions.

## The canonical scenario, traced through real data

Executed against local PostgreSQL 16 (`aivo_test`), migrations through
`0151_adaptive_learning_core.sql`.

### 1. Intake (dynamic assessment → profile)

`services/assessment-svc/test/adaptive-profile-writer.test.ts` +
live round-trip on Postgres:

- independent run: θ = −0.6 in math vs enrolled grade 4 ⇒
  `currentIndependentLevel = "2"`;
- supported retest: 3 of 4 missed items answered correctly with support ⇒
  boost ⇒ `currentSupportedLevel = "3"`;
- `targetGrade = "4"` — unchanged by any of the above;
- persisted as `learner_adaptive_profiles` v1; re-finalize appended v2
  without touching v1 (append-only verified).

Phase integrity verified: an answer marked `supported` during the
independent phase — or an unmarked answer during the retest phase — is
rejected with `wrong_phase` (`services/assessment-svc/test/baseline-session.test.ts`,
`packages/adaptive-baseline/src/__tests__/supported-retest.test.ts`).
θ before and after the retest pass is bit-identical (frozen).

### 2. Lessons (planner → persisted adaptation)

`services/learning-svc/tests/golden-path-adaptive.test.ts`, run against real
Postgres, produced and verified:

- **21 rows** in `adaptive_lesson_plans` — every lesson-mode prepare flowed
  through `planAdaptiveLesson`; target standard and access plan persisted
  per lesson;
- **31 rows** in `adaptive_explainability_events` — including the literal
  parent-facing summary "This lesson teaches the grade-4 objective …
  written at a grade-2 reading level";
- **11 rows** in `adaptive_mastery_evidence` — including
  `mastered_with_support` at `support_level = 2`; bridge-skill rows carry
  `standard_code = null` (a prerequisite never credits the standard).

### 3. Surfaces (persisted data → adult eyes)

`services/learning-svc/tests/adaptive-routes.test.ts` (DB-gated, 4/4):

- explainability feed returns the persisted audience summaries, newest
  first, tenant-scoped (401 / 403 / 404 negative paths verified);
- progress-to-grade-level aggregates each skill ONCE by its latest outcome
  (emerging → mastered counts once, in its current bucket);
- access-plan resolves live through the planner (422 when the grade context
  is unresolvable — never a guessed default).

Web: `AdaptationExplainabilityCard` renders those APIs on the parent
learner page (all 9 locales; quiet-surface on unwired topologies).

## Suite results (at certification)

| Suite | Result |
|---|---|
| `@aivo/pedagogy` (resolvers + negative tests) | 28/28 |
| `@aivo/adaptive-baseline` (incl. 11 supported-retest) | green |
| `@aivo/assessment-svc` (incl. 13 profile-writer) | 213/213 |
| `@aivo/learning-svc` (incl. golden-path + 4 adaptive routes) | green, fail 0 |
| `@aivo/web` | 966/966 |
| ai-svc (access-plan block + compliance gate) | 38 new tests green; 29 pre-existing async-import failures are baseline, not introduced |

## Negative guarantees under test

- No input lowers the curriculum target (placement, accommodations, AAC,
  functioning level, frustration).
- AAC / switch / eye-gaze / partner-assisted response modes never lower the
  language band and are never read as comprehension.
- A diagnosis label is not an input to any resolver.
- Supported answers cannot contaminate θ (both smuggling directions
  rejected).
- Bridge skills cannot credit the target standard.
- Access-signal failures classify as `access_barrier`, never low ability.
- An unresolvable enrolled grade aborts profile writing / returns 422 —
  targets are never guessed.

## CI no-bypass gates

`scripts/check-adaptive-no-bypass.mjs` (wired in `.github/workflows/ci.yml`)
fails the build if: any lesson path stops flowing through
`planAdaptiveLesson` / `persistAdaptiveLessonPlan` / `persistMasteryEvidence`;
the never-lower construction weakens; the two-axis leveling instruction or
forced skill code disappears; or the canonical-scenario / negative tests are
removed. The golden-path test runs against real Postgres in CI.

## How to re-certify locally

```bash
service postgresql start
export DATABASE_URL=postgres://aivo:aivo@127.0.0.1:5432/aivo_test
pnpm --filter @aivo/db run db:migrate
pnpm --filter @aivo/pedagogy test
pnpm --filter @aivo/adaptive-baseline test
pnpm --filter @aivo/assessment-svc test
pnpm --filter @aivo/learning-svc test        # includes the golden path
pnpm --filter @aivo/web test
node scripts/check-adaptive-no-bypass.mjs
```

## Not yet certified (honest scope)

- Mobile learner path (bypasses the adaptive lesson shell — gap matrix R19).
- Teacher surface (persisted teacher-facing data has no renderer — R12).
- A browser-driven E2E of the supported-retest UI (backend serves support
  prompts; the web baseline client does not render them yet — R01).
