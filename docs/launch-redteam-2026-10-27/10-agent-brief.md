# Shared brief for implementation agents (AIVO launch red-team fixes)

You are implementing ONE backend fix prompt from `docs/launch-redteam-2026-10-27/03-backend-prompts/` in the AIVO monorepo. The prompt file is your spec. The gap register (`docs/launch-redteam-2026-10-27/02-gap-register.md`) has the evidence. Read your prompt file fully before starting, then read the "Files to read first" it lists. Verify every claim in the prompt against the code before changing anything; if the code differs from the prompt, follow the code's reality, do the safe equivalent, and say so in your report.

## Environment setup (do this first, in your worktree)

0. Your worktree may have been created from `main`, which is behind the integration branch. Before anything else run `git merge --ff-only claude/bold-archimedes-6wmlu8` (it is a local branch in the same repository). If that fails because you already committed, run `git merge claude/bold-archimedes-6wmlu8` and resolve. Your work must be based on the integration branch.
1. `pnpm install --frozen-lockfile --ignore-scripts` (fast; the pnpm store is shared). If your prompt is B18 and you change dependencies, use `pnpm install` without `--frozen-lockfile` after editing package.json.
2. `pnpm turbo build --filter="./packages/*"` (about 80 s). Workspace packages must be built or service tests fail with "Failed to resolve entry for package @aivo/...".
3. Postgres 16 is running at `127.0.0.1:5432`, user `postgres`, password `postgres`, `max_connections=500`. Create YOUR OWN databases with a unique prefix of your prompt id, for example:
   `PGPASSWORD=postgres createdb -h 127.0.0.1 -U postgres aivo_b02_main`
   Never drop or reuse another prompt's database. Never touch `aivo_baseline`.
4. Migrate: `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_<id>_main pnpm --filter @aivo/db run db:migrate` (if the first run exits non-zero after building, run it again; the second run is the real result).
5. assessment-svc suites need the item banks: with the same `DATABASE_URL`, run `pnpm assessment:bank:import` then `pnpm assessment:bank:import:v2`.
6. Redis is running at `127.0.0.1:6379` (use DB index equal to your prompt number, e.g. `redis://127.0.0.1:6379/2`, to avoid collisions).
7. Python services: use the prebuilt Python 3.11 venvs, never system python: `/home/user/venvs/ai-svc/bin/python -m pytest -q` (also `mastery-svc`, `curriculum-svc`, `brain-svc`). Run from the service directory. If you need another Python service venv, create it with `uv venv -p /usr/bin/python3.11 /home/user/venvs/<svc>` and `VIRTUAL_ENV=/home/user/venvs/<svc> uv pip install -r requirements-dev.txt -r requirements.txt pytest`.

## Known baseline failures (not yours to fix)

- assessment-svc: 3 tests fail on the untouched tree (storage delete/tombstone tests: "N5 a historical review tombstone completes…", "T13 storage errors retain a durable locator…", "N5 actual subscriber exports live held document metadata…"). Everything else passes after the bank imports.
- If you find another suite failing on the untouched tree, prove it with `git stash` (or by checking out the base commit in a temp dir) and report it; do not "fix" unrelated tests.

## Do not run (port collisions with other agents running in parallel)

Do NOT run `pnpm e2e:golden-journey`, `pnpm e2e:iep-canonical`, `pnpm e2e:fullstack`, `pnpm e2e:plane`, or any Playwright suite that starts servers on fixed ports, unless your prompt is B19. The lead will run them sequentially at integration. Where your prompt lists them under verification, write "deferred to integration" in your report. Unit and service suites are fine.

## Rules

- Stay inside your prompt's scope. Do not fix other prompts' gaps even if you see them; list them under "new gaps" in your report.
- Match surrounding code style. Comments only for constraints the code cannot show.
- Migrations: next free number in the chain you touch; additive; reviewed down file; `pnpm db:check:down` must pass. If two prompts could pick the same migration number, use the number and expect the lead to renumber at merge; say which number you used.
- No new dependencies unless the prompt allows it.
- Do not edit `docs/launch-redteam-2026-10-27/CHANGES.md`. Instead write your change summary to `docs/launch-redteam-2026-10-27/changes/<PROMPT_ID>.md` (create the folder if needed). Sections: Changed, Not changed and why, Contract changes (exact request/response shapes, copy-pasteable), Tests run with pass/fail counts, Deferred verification, New gaps found.
- Commit your work on your worktree branch with a Conventional Commit message (commitlint is enforced: `type(scope): subject`, lower-case subject, under 100 chars header). End the commit message body with exactly these two lines:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01FAamTz48BNT8d46wTT6uqP`
  Do NOT push. Do NOT include any model identifier anywhere else.
- Before committing, run your prompt's verification commands (minus the deferred e2e) and the typecheck for every package you touched. Commit only when they pass, or when the only failures are proven baseline failures.

## Report back (your final message)

1. Branch name and commit SHA(s).
2. What changed (files), what did not and why.
3. Exact contract changes (shapes) that frontend or other services depend on.
4. Verification run with counts; what was deferred.
5. New gaps discovered.
6. Migration numbers used.
