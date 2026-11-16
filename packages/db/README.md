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

## Staging reconciliation of the renumbered PreK/K and classroom-alignment migrations

Staging already ran the seven PreK/K migrations under their old tags
(`0388_quiz_submission_integrity` … `0395_k_lesson_sessions`, `when`
1792526404499–506, from `twf6vb-integration` @ c5287fc3), then main's tree
healed and migrated it to `0394_baseline_finalization_state`. The integrated
journal carries those seven bodies byte-identical as `0395`–`0401`, then the
five classroom-alignment migrations (`0402`–`0406`) and eight follow-ups
(`0407_math_surface_erasure_fence`, `0408_shadowed_constraint_reassert`,
`0409_hot_table_learner_indexes`, `0410_session_paging_grace_expiry_indexes`,
`0411_safety_hard_flag_queue`, `0412_tutor_addon_grace_provision`,
`0413_mastery_tables_restore_defaults`, `0414_team_seat_unique_live_only`).

`scripts/migrations/staging-reconcile-rehearsal.sh` rebuilds that history on a
local PostgreSQL (throwaway databases only), deploys the integrated tree
through the same preflight / backfill commands as `reusable-db-migrate.yml`,
and asserts the plan, data survival, schema equality with a fresh chain, a
no-op second deploy, and the production-like case. It exits non-zero on any
deviation; re-run it whenever the journal tail changes.

```bash
scripts/migrations/staging-reconcile-rehearsal.sh            # PG_ADMIN_URL, WORK_DIR, KEEP_DBS=1 optional
```

Operator sequence (Database Migrations workflow, from the commit on main):

| Env | Step | Expected |
|---|---|---|
| staging | `action=dry-run` | `plan: 7 bookkeeping row(s); heal=2 [0399_baseline_access_preferences_version, 0400_k_facilitator_observations]; migrator tail=13 [0402 … 0414]`, no `NOTE:` line, no `AMBIGUOUS STATE` |
| staging | `action=backfill-journal-heal` | `applied: 2 healed, 7 bookkeeping row(s) inserted; 13 migration(s) left for the migrator.` |
| staging | `action=migrate` | drift `0 bookkeeping row(s); heal=0 [-]; migrator tail=13 […]`, then `clean` at head 1794805195078 |
| production | `action=dry-run` | `0 bookkeeping row(s); heal=0 [-]; migrator tail=20 [0395 … 0414]` |
| production | `action=migrate` | `clean` (needs candidate evidence, backup proof, reviewer) |

Stop if staging's dry-run lists a classroom-alignment tag as a row or heal, a
PreK/K tag in the migrator tail, or a `NOTE:` naming
`0405_weekly_plan_objective_ids`; stop if production's shows any row or heal.
Stop on either environment if `0414_team_seat_unique_live_only` is anywhere
but the migrator tail.
`action=migrate` before the heal is refused by the drift gate (nothing runs).
The seven old-tag rows stay in staging's `drizzle.__drizzle_migrations`; they
match no journal `when`, so `db:migrate:down` refuses on staging until they are
re-tagged by a reviewed change.

Do not pre-create the `0409` or `0410` indexes out of band during this
deploy: with `0395`–`0408` still unrecorded, their evidence places the
data-only `0405` and `0408` below schema evidence, and the backfill refuses
(`UNPROVEN DATA-ONLY`) rather than assume they ran. `docs/devops/runbook-hot-indexes.md`
gives the order.

Staging and production carry nine indexes on `learner_teachers`,
`learner_caregivers` and `learner_therapists` that no migration created (read
from both catalogs on 2026-11-16). Four are unique and count removed seats,
which made a second invitation to a removed address fail; `0414` drops those
four, builds four that count live seats only (status `PENDING`, `ACCEPTED`,
`ACTIVE`, `SUSPENDED`) and builds `idx_learner_teachers_learner` and
`idx_learner_caregivers_learner`. Two of the indexes it builds exist on the
real databases already, so it drops and re-creates them: with a bare
`CREATE INDEX IF NOT EXISTS` the backfill tool would read the entry as partly
applied and heal it without running its `DROP INDEX` statements. The other
three (`learner_teachers_learner_id_idx`, `learner_caregivers_learner_id_idx`,
`idx_learner_therapists_learner`) are left alone and stay the one difference
between the real schemas and a migration-built one. The rehearsal gives its
staging-shaped and production-like databases the same nine indexes and checks
all of this. After `action=migrate`, check:

```sql
SELECT indexname FROM pg_indexes
 WHERE tablename IN ('learner_teachers', 'learner_caregivers') ORDER BY 1;
-- expect the four *_live_*_uq, the two idx_*_learner, the two *_learner_id_idx,
-- idx_learner_teachers_classroom and the two primary keys; no *_pending_email_uq
-- and no *_compound_idx
```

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
