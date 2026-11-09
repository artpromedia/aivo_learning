# @aivo/db

Drizzle schema, migrations, and seed scripts for the AIVO platform.

## Migrations

```bash
DATABASE_URL=postgres://… pnpm --filter @aivo/db run db:migrate
```

Migrations live in `drizzle/` and are journaled in `drizzle/meta/_journal.json`.
New migrations MUST be journaled (never applied out-of-band).

## Rollback (down migrations)

Every migration has a reviewed companion in `drizzle/down/<tag>.down.sql`
(hand-written files: `migrations/down/<name>.down.sql`). Full runbook:
[docs/devops/db-rollback-runbook.md](../../docs/devops/db-rollback-runbook.md).

```bash
# roll back the last N migrations (transaction per step; updates
# drizzle.__drizzle_migrations so db:migrate re-applies cleanly)
DATABASE_URL=postgres://… pnpm --filter @aivo/db run db:migrate:down -- --steps N [--dry-run]

# production: go through the preflight wrapper instead (backup proof +
# ROLLBACK_APPROVED=1 + advisory lock + audit record)
ROLLBACK_STEPS=N scripts/migrations/migration-preflight.sh --env production --action rollback

# regenerate down files after adding a migration, then hand-review the new one
pnpm --filter @aivo/db run db:generate:down

# CI gate: fails if any journal entry (or hand-written migration) lacks a down file
pnpm --filter @aivo/db run db:check:down

# upgrade → rollback(K) → upgrade-again harness against throwaway databases
scripts/migrations/test-migration-reversibility.sh 5     # or: pnpm run db:verify:reversibility (root)
```

**Every new migration must ship with a reviewed `.down.sql`** — `db:check:down`
enforces the file's existence in CI; the review is yours. Operations that
cannot be reversed mechanically carry an explicit `-- IRREVERSIBLE: … Restore
path: …` note; the registry of all of them lives in the runbook.

## Seeds

All seed scripts read `DATABASE_URL` and are safe to run against a freshly
migrated database. Each is idempotent (re-running is a no-op once seeded).

| Command | Produces |
|---|---|
| `db:seed` | Minimal base: one platform admin. |
| `db:seed:demo` | One parent + 3 learners with IEP/engagement. |
| `db:seed:pilots` | Standalone pilot programs. |
| `db:seed:district` | Large district demo (multi-school, hundreds of learners). |
| `db:seed:enterprise` | **§22 enterprise QA fixture** (see below). |
| `db:seed:quests` | Quest/engagement content. |

### Enterprise QA fixture (`db:seed:enterprise`)

The exact local/staging QA dataset the implementation spec (§22) calls for:

```bash
DATABASE_URL=postgres://… pnpm --filter @aivo/db run db:seed:enterprise
```

Creates:

- **1 platform admin** (`qa-platform-admin@aivo.dev`)
- **1 parent + 3 learners** (B2C family, `qa-parent@aivo.dev`) with an **active subscription**
- **1 district + 2 schools** (`QA District (§22)`, seat cap 50, seat pool, active subscription)
- **5 SPED teachers, 4 learners each** — a 20-learner caseload roster (`learner_teachers`)
- **1 nonprofit sponsor org** (`B2B_NONPROFIT`) + a **nonprofit admin** (`NONPROFIT_ADMIN`)
- an **active pilot** and an **expiring pilot** (subscription ending in ~5 days)
- **pending invitations** (a district-admin invite + a teacher invite)
- a **failed email event** (dead-lettered row in `email_outbox`)
- **curriculum mappings at every granularity** — country default, state, city, ZIP, district, school (`curriculum_jurisdictions`)

Seed users share the documented QA password (`AivoQa!2026`, stored as a sha256
hash to match the legacy demo seeds); real authentication goes through
identity-svc. The seed bails early if its sentinel curriculum jurisdiction
(`qa-us-default`) already exists, so it never double-seeds.
