# Adaptive Lesson Shell — Verification Run

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Command log for the lesson-shell delivery. Environment: repo container,
> Node 22.22.2 / pnpm 10.26.1 / Python 3.11.15, local PostgreSQL 16 at
> `postgresql://aivo@127.0.0.1:55432/aivo_test` (migrated via `db:migrate`,
> including `0148_lesson_shell`).

| Command | Result | Errors | Fixes applied | Final status |
|---|---|---|---|---|
| `pnpm --filter @aivo/lesson-shell test` (vitest) | 43/43 passed | — | — | ✅ |
| `pnpm --filter @aivo/lesson-shell exec tsc --noEmit` | clean | — | — | ✅ |
| `pnpm --filter @aivo/db run db:migrate` (local PG16) | applied through `0148_lesson_shell` | — | — | ✅ |
| `pnpm --filter @aivo/learning-svc test` (with `DATABASE_URL`) | 94/94 passed (incl. 10 new lesson-shell integration tests) | 1st run: seed used wrong learner columns; summaries route serialized `[]` as `{}` | test seed matched repo fixtures; array response schema on the summaries route | ✅ |
| `python -m pytest services/brain-svc/tests` (venv per requirements.txt + pytest-asyncio) | 233/233 passed (incl. 22 new adaptation-profile tests) | first local run missed `pytest-asyncio` (env-only) | installed into the QA venv | ✅ |
| `ruff check` (new brain-svc files) | All checks passed | — | — | ✅ |
| `ruff format --check` (brain-svc) | new files match repo status quo | 30/38 pre-existing brain-svc files are not format-clean; ruff format is documented non-blocking (root `pyproject.toml`) | none (matching surrounding style) | ⚠️ repo-wide pre-existing, non-blocking |
| `pnpm --filter @aivo/web exec tsc --noEmit` | clean | Fastify-style typed replies needed 400/409 declared | response schemas declared | ✅ |
| `pnpm --filter @aivo/web test` (vitest, 129 files) | 961/961 passed | i18n coverage: 67 orphan `learner.stage.t.*` keys in 9 locales; one unit test asserted the removed demo block | dead demo strings removed from all locales; test updated to assert the removal | ✅ |
| `npx playwright test` (full e2e suite, PGlite topology) | 60 passed / 21 skipped (realinfra) / 0 failed — incl. the 6 new lesson-shell specs (18 tests) | parent/caregiver summary reads 403'd: seeded `guardianIds` lacked the sign-in user ids | seed now includes `ppl-sarah`/`ppl-lee` as guardians | ✅ |
| `node scripts/check-mobile-web-parity.mjs` | passed (5 role groups) | — | — | ✅ |
| `node scripts/check-lessonrun-audit.mjs` | PASS (0 findings, 1984 files) | — | audit taught the lesson-shell lifecycle tokens | ✅ |
| `pnpm --filter @aivo/api-client test` | 13/13 passed (schema pinning unaffected — new routes additive) | — | — | ✅ |
| `pnpm turbo typecheck` | passed (all workspaces) | — | — | ✅ |
| `pnpm turbo lint` | passed (exit 0, all workspaces) | — | — | ✅ |
| `pnpm turbo test` | passed (exit 0, all workspaces; DB-backed suites additionally run green against the local PG16 — see learning-svc row) | — | — | ✅ |
| `pnpm turbo build` | see below | | | |
| `pnpm release:gate` | 23/23 gates passed, 0 P0/P1 findings, 0 execution errors | — | lessonrun-audit taught the shell lifecycle tokens (see its row) | ✅ |

(The table above is updated as the battery completes; the four pending rows
are filled in the same run before this branch's final push.)

## Known environmental caveats

- `@aivo/db` package tests use Testcontainers; no Docker daemon runs in this
  container, so those suites skip/fail environmentally here and run in CI.
- The default e2e suite runs the in-process (PGlite) topology; the
  learning-svc routes are covered by the DB-backed integration suite, and the
  realinfra compose job covers the cross-service event chain in CI.
