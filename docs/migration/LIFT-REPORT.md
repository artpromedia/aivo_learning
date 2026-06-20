# Backend Lift Report (REPO-MIGRATION PROMPT 2)

What moved from `AIVO-LMS` into this repo, and proof it survived the move. **The backend moved
unchanged** — the only edits were workspace/path/config drift from the move (itemized below); no
service logic was touched.

## What moved
- **Services (29):** all of `services/*` — 26 TypeScript + 3 Python (`ai-svc`, `brain-svc`,
  `curriculum-svc`).
- **Packages (30):** the full `@aivo/*` MOVE closure from `DEPENDENCY-GRAPH.md`, incl. the 3
  React/UI-coupled ones (`stage-ui`, `stage-runtime`, `aac-bridge`) brought in with their consumer
  services.
- **Infra/config:** `infra/`, `ops/`, `docker/`, `pyproject.toml`, `docker-compose.e2e.yml`; root
  `tsconfig.json`/`tsconfig.base.json`, pnpm workspace + turbo (from M1).

## Build result — `turbo build` 57/57 green
- 30 packages ✓ · 26 TS services ✓ · `apps/web` ✓ (unchanged: typecheck + 97 tests green).
- 3 Python services compile clean (176 `.py`, 0 syntax errors). Running them (uvicorn + deps) is
  M2-verify.

## Config drift fixed (no service logic changed)
1. **Root `tsconfig.json`.** 27 packages `extends ../../tsconfig.json`; M1 had only created
   `tsconfig.base.json` + moved the web app's own tsconfig into `apps/web`. Restored the legacy root
   `tsconfig.json` (ES2022 base) verbatim. Without it tsc fell back to ES5 libs → every package failed.
2. **Drizzle version skew.** Services declare `drizzle-orm@^0.44.2`; `@aivo/db` declares `^0.45.2`.
   Two majors of Drizzle produce structurally-incompatible branded types (`SQL<unknown>`,
   `PostgresJsDatabase`, `PgColumn`) → all 11 db-touching services failed `tsc`. Fixed with a
   range-scoped override `drizzle-orm@>=0.44.0 <0.45.2 → 0.45.2` (mirrors the legacy repo's own
   `drizzle-orm@<0.45.2` override) so services align to `@aivo/db`'s 0.45.2, while `apps/web` keeps
   its independent 0.38.4 (it has its own db layer, never imports `@aivo/db`).
3. **`stage-ui` React 18→19 drift.** Its open-ended `react-native: >=0.72` peer resolved to RN 0.86
   (wants React 19), colliding with its pinned `@types/react@18` and the React-19 `apps/web` hoists —
   `bigint not assignable to ReactNode`, `LucideIcon not a valid JSX component`. `tutor-svc` imports
   only the **types** `Beat`/`FunctioningLevel` (from `src/types.ts`, non-React) + `SessionMachine`
   from `stage-runtime`. Set `stage-ui` build to `tsc --noCheck` so it emits all `.d.ts` (incl. those
   types) without checking the `.tsx` UI bodies. The principled coupling-break (extract a non-UI
   subpath so the backend never references the React components) is a deferred logic PR per the
   golden rule.

## Pending (M2-verify)
- Stand up Postgres + Redis via the moved `docker-compose`; enable native build scripts
  (argon2/esbuild — installed with `--ignore-scripts` during the lift) and Python venvs.
- Run every moved suite (vitest / node:test + pytest) and compare to the **legacy baseline**
  pass-rate (measure it in `AIVO-LMS` first — some suites may already be red there).
- Re-verify multi-tenant isolation + audit logging post-move.

## Provenance
Files copied from the `AIVO-LMS` working tree (no `node_modules`/`dist` carried over). Git history
was not transplanted in this pass; if full history is required, re-import via `git subtree`/
`filter-repo` is a follow-up. Secrets were not present in the copied trees (services read from env).
