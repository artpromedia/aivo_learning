# @aivo/db

Drizzle schema, migrations, and seed scripts for the AIVO platform.

## Migrations

```bash
DATABASE_URL=postgres://… pnpm --filter @aivo/db run db:migrate
```

Migrations live in `drizzle/` and are journaled in `drizzle/meta/_journal.json`.
New migrations MUST be journaled (never applied out-of-band).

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
