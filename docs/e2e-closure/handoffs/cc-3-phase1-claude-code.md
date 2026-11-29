# Hand-over: CC-3 phase 1 (lifecycle triage), Claude Code

2026-11-29. For the lead (Antigravity). Phase 1 only. Phase 2 (steps 5 to 9 of
the CC-3 prompt) is not started.

## Branch and commits

- Branch: `worktree-agent-a7fbd60e69985ad3a` (a local worktree branch; not
  pushed, no pull request). The lead may rename it to `wip/claude-code/cc-3`.
- Base: `68fca8b2` (main, 2026-11-28).
- `958beab3` docs(e2e-closure): CC-3 phase 1 lifecycle triage
- This note is the commit after it.

One thing to know about the branch. The worktree was created from a stale local
`main` (`d0942817`, 2026-11-23), which has neither
`docs/redteam-handoff-2026-11-27.md` nor the current inventory. The branch had
no commits of its own, so I moved it to `68fca8b2` with
`git reset --hard 68fca8b2` before starting. Nothing was lost. The local `main`
ref in that clone is still at `d0942817`.

## Findings and acceptance steps

- Finding: E2E-06. Not closed; a finding is closed only by the lead's receipt.
- Acceptance step: S15 (P5 downgrades, cancels and deletes one child). Phase 1
  advances it only by showing what blocks it. See "What I found" below.
- Rules 2 and 8 of the shared context were the working rules: find what
  exists, separate verified from inferred.

## What is in the branch

| File                                                          | What it is                                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `docs/e2e-closure/cc-3-lifecycle-triage.md`                   | Method, what the existing check enforces and misses, counts, decisions, phase 2 split |
| `docs/e2e-closure/cc-3-lifecycle-triage.csv`                  | One row per `review_required` table (266 rows, 17 columns)                            |
| `docs/e2e-closure/cc-3-lifecycle-rowcounts.sql`               | Read-only row counts for staging                                                      |
| `packages/db/scripts/learner-lifecycle-triage.ts`             | Generator for the CSV and the SQL; `--check`, `--summary`, `--facts`                  |
| `packages/db/scripts/learner-lifecycle-triage.judgments.json` | The hand-written columns, keyed by export name                                        |
| `packages/db/src/__tests__/learner-lifecycle-triage.test.ts`  | The CSV must cover exactly the `review_required` rows                                 |
| `packages/db/package.json`                                    | One new script: `triage:lifecycle`                                                    |

Not changed: `learner-lifecycle-inventory.ts`, any disposition, any handler,
any production or staging configuration, any workflow.

The CSV has the twelve columns of the brief and five more: `schema_file`,
`fk_to_learners`, `existing_lifecycle_code`, `note`, `spot_checked`.
`proposed_action` has a fifth value, `decision needed`, for rows where
proposing an action would mean inventing a legal basis.

## What I found

Counts (from `--summary`):

- 375 inventory rows, 266 `review_required`. The team plan says 374 and 265.
- Proposed action: export+erase 127, decision needed 64, erase only 62, retain
  with a stated legal basis 9, anonymize 4.
- A legal question gates 101 rows. Q-SPED alone gates 46.
- Existing code: 175 tables have no export or erase code; 46 have erase and no
  export; 7 have both; 14 are exported only by the family-svc parent route; 17
  are touched only by two direct delete routes in identity-svc.
- Confidence: 219 verified, 47 inferred. 55 rows spot-checked by hand.

Three findings that change how phase 2 should be planned:

1. **The gate does not read the disposition.** learning-svc refuses a learner's
   export or erasure when any inventory table outside its own set has a row,
   including tables the inventory marks as owned by another service. Changing a
   row to an owner string changes nothing at run time. Verified locally (below).
2. **S15 is blocked on the seeded data.** The P5 child is seeded with
   `learner_parents` and `learner_plan_assignments`
   (`services/identity-svc/scripts/staging-personas-seed.ts:258, 358`). No
   service erases either. Verified locally with a synthetic learner of that
   shape; not run on staging.
3. **Four of the five families the review named are already owned.**
   `adult_journey_invitations`, `adult_journey_memberships`,
   `adult_journey_audit` and `adult_guardian_contact_requests` are marked
   `family-svc/...` and family-svc has the code. Only the parent IEP report
   bundles (two tables) have nothing. The older relationship tables
   (`learner_parents`, `learner_caregivers`, `learner_teachers`,
   `access_invitations` and others) are the real gap.

Also reported, outside the triage itself:

- identity-svc registers `DELETE /api/auth/account` and
  `DELETE /api/auth/learner/:learnerId` (`routes/auth.ts:4357, 4423`), which
  delete 39 tables and the learner row at once with no export, receipt,
  waiting period or legal-hold check, using SQL built by string interpolation.
  I found no web or mobile caller. This is a second deletion path (rule 4).
- audit-svc refuses a family deletion while any audit row names the learner
  (`attributable_audit_evidence_retained`,
  `services/audit-svc/src/routes/governance.ts:60`). That needs a legal answer
  before any full deletion can produce a receipt.
- apps/web has its own database with learner tables. It is not in the
  inventory and not in this triage.

## Tests run locally, with output

Environment: Node 22, pnpm 10, `pnpm install --frozen-lockfile --prefer-offline`
(exit 0). No Docker daemon. A local PostgreSQL 16.15 was available; I created a
throwaway database `cc3_triage`, applied the migration journal with
`pnpm --filter @aivo/db run db:migrate` (exit 0), and dropped it afterwards.

**1. The inventory test and the new triage test**

```
$ pnpm --filter @aivo/db exec vitest run src/__tests__/learner-lifecycle-inventory.test.ts \
    src/__tests__/learner-lifecycle-triage.test.ts --reporter=verbose

 ✓ |db| src/__tests__/learner-lifecycle-triage.test.ts > CC-3 the lifecycle triage covers exactly the review_required inventory rows 36ms
 ✓ |db| src/__tests__/learner-lifecycle-triage.test.ts > CC-3 every triage row carries an owner, a known action and, where a decision gates it, the question 113ms
 ✓ |db| src/__tests__/learner-lifecycle-inventory.test.ts > N5 every learner key has a classification or an explicit blocking review disposition 78ms

 Test Files  2 passed (2)
      Tests  3 passed (3)
```

Negative check: with the last CSV row removed the first triage test fails
(`expected [ ..., …(264) ] to deeply equal [ ..., …(265) ]`, `- "xpEvents"`).
The CSV was restored and `--check` passed again.

**2. The generator**

```
$ pnpm --filter @aivo/db run triage:lifecycle
wrote docs/e2e-closure/cc-3-lifecycle-triage.csv (266 rows) and docs/e2e-closure/cc-3-lifecycle-rowcounts.sql

$ pnpm --filter @aivo/db run triage:lifecycle -- --check
up to date: docs/e2e-closure/cc-3-lifecycle-triage.csv, docs/e2e-closure/cc-3-lifecycle-rowcounts.sql
```

**3. Type check of packages/db** (the new test is inside its `include`)

```
$ cd packages/db && npx tsc --noEmit -p .
(no output, exit 0)
```

**4. The whole packages/db suite**

```
$ cd packages/db && npx vitest run
 Test Files  1 failed | 33 passed | 12 skipped (46)
      Tests  205 passed | 232 skipped (437)
```

The one failure is `learning-migration-compatibility.integration.test.ts`:
`Error: Could not find a working container runtime strategy`. It starts a
Postgres container and this machine has no Docker daemon. It is not related to
this change. The 12 skipped files are database-gated and ran without
`AIVO_TEST_DATABASE_URL`.

**5. The existing learning-svc lifecycle test, against the local database**

```
$ cd services/learning-svc && DATABASE_URL=postgres://<user>:<password>@127.0.0.1:5432/cc3_triage \
    npx tsx --test tests/n5-learning-lifecycle.test.ts 2>&1 | grep -E "^(ok|not ok|# )"
# Subtest: N5 adult subjects have empty learning data; unknown, child and wrong-tenant aliases still require resolution
ok 1 - N5 adult subjects have empty learning data; unknown, child and wrong-tenant aliases still require resolution
# Subtest: T15 every FK child of owned session/outcome parents has an explicit lifecycle disposition
ok 2 - T15 every FK child of owned session/outcome parents has an explicit lifecycle disposition
# Subtest: N5 every learning-svc inventory class is exported/erased here with a reviewed projection
ok 3 - N5 every learning-svc inventory class is exported/erased here with a reviewed projection
# Subtest: T15 real FK export/erase resolves aliases, blocks unowned files and rolls back midway database failure
ok 4 - T15 real FK export/erase resolves aliases, blocks unowned files and rolls back midway database failure
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

Not skipped: with `DATABASE_URL` set the two database-gated tests ran.

**6. A scratch probe of the runtime check** (script in the appendix; not
committed; synthetic rows; local database only)

```
1. bare learner, export => ok {"homework_assignment_versions":0,"lesson_content":0,"lesson_session_explainers"
2. + learner_parents (review_required), erase => REFUSED learner_lifecycle_owner_review_required:learner_parents
3. + learner_plan_assignments (review_required), erase => REFUSED learner_lifecycle_owner_review_required:learner_parents,learner_plan_assignments
4. same state, export => REFUSED learner_lifecycle_owner_review_required:learner_parents,learner_plan_assignments
5. only grade_rollovers (inventory says identity-svc/export+erase), erase => REFUSED learner_lifecycle_owner_review_required:grade_rollovers
6. rows removed again, erase => ok {"homework_assignment_versions":0,"lesson_content":0,"lesson_session_explainers"
```

**7. The row-count SQL, against the local, empty, migrated database**

```
$ psql <local cc3_triage> -v ON_ERROR_STOP=1 --csv -f docs/e2e-closure/cc-3-lifecycle-rowcounts.sql
BEGIN
SET
current_user,bypass
cc3_triage,t
sql_table,row_count,learner_keyed_rows
aac_sync_state,0,0
aac_vocabulary,0,0
... (266 rows, all 0,0)
missing_table
ROLLBACK
```

Exit 0. All 266 tables exist after the migration journal; none is missing.

**8. Doc hygiene**

```
$ node scripts/check-doc-hygiene.mjs
check-doc-hygiene — 21 governed canonical docs checked
PASS — 0 findings (P0:0 P1:0 P2:0 P3:0)
```

Not run: `pnpm --filter @aivo/learning-svc test` as a whole, the
db-certification legs, any GitHub workflow, anything against staging.

## What the lead must run

1. **Row counts on staging** (read-only; never production):

   ```
   psql "$STAGING_PLATFORM_DATABASE_URL" -v ON_ERROR_STOP=1 --csv \
     -f docs/e2e-closure/cc-3-lifecycle-rowcounts.sql > cc-3-lifecycle-rowcounts.staging.csv
   ```

   The first result must show `bypass = t`. If it shows `f`, row-level security
   will hide rows and the counts are not usable. The output has table names and
   counts only. Please attach it to the CC-3 thread: it decides the order inside
   each phase 2 package, and it decides whether the 34 `CC-3I` tables can be
   dropped instead of handled.

2. **CI.** The new test runs wherever `pnpm --filter @aivo/db test` runs: the
   `verify-test-shard` job, shard `identity-svc`
   (`scripts/ci/test-shards.json:66`), and `infra-integration`
   (`.github/workflows/ci.yml:3257-3258`). No workflow file was changed. To run
   it alone:

   ```
   pnpm --filter @aivo/db exec vitest run src/__tests__/learner-lifecycle-triage.test.ts
   ```

3. **Optional, on the candidate, to confirm finding 2.** Start the S15 deletion
   for the P5 child and read the owner receipts in
   `family_deletion_subjects.owner_receipts`. I expect learning-svc to report
   `learner_lifecycle_owner_review_required:learner_parents,learner_plan_assignments`.
   This is an expectation from the code and the local probe, not a result.

No UI was changed, so there are no screenshots and no accessibility result.

## How this affects other packages

- Anyone who adds a learner-keyed table as `review_required`, or gives a
  `review_required` row a real owner, will now fail
  `learner-lifecycle-triage.test.ts` until the triage is updated: edit
  `packages/db/scripts/learner-lifecycle-triage.judgments.json`, then run
  `pnpm --filter @aivo/db run triage:lifecycle`. That is the intended effect.
- `--check` is not part of the test. The writer scan would otherwise fail
  unrelated pull requests whenever a service gains a new writing file. Run
  `--check` before phase 2 starts.
- CX-4 needs nothing from phase 1. The manifest entry for family deletion and
  export comes with phase 2, step 8.

## Open questions

For the owner or Legal (details in section 6 of the triage note):

1. Is the four-point rule of
   `docs/learning-experience/legal-decision-sheet-data-deletion.md` approved,
   with its nine records? It is unsigned in the repository. Everything else
   assumes it.
2. Q-SPED: who may order deletion of special-education records, is there a
   minimum retention period, and what may a parent export meanwhile? 46 rows.
3. Q-AUDIT: retention period and disposition for audit rows that name a
   learner. Until this is answered, audit-svc refuses every family deletion
   for a learner with an audit row.
4. Q-BILL: the retention period for billing records, and whether the learner
   id may be removed from them.
5. Q-CONSENT: must consent evidence outlive the child's data? The current
   handlers delete it.
6. Q-SCHOOL, Q-CORR, Q-SAFE, Q-OTHERS, Q-DSAR, Q-RESEARCH: 19 rows together.

For the lead:

7. Do you accept the eleven-package split in section 7, with CC-3Z (the gate)
   and CC-3A (family access) first?
8. Should the two direct identity-svc delete routes be retired in CC-3Z, or is
   something still calling them from outside this repository?
9. Is the apps/web database in scope for CC-3? It has its own learner tables
   and its own deletion code (`apps/web/src/server/services/compliance/`), and
   the inventory does not cover it.
10. Should the proposed owner follow the service that already erases a table
    (what the CSV does), or the service that writes it? They differ for about
    ten tables, all noted in the CSV.

## What I could not do

- No staging access: no row counts. Every row says "needs a staging row
  count".
- I did not trace each writing file to a registered route in the deployed
  configuration.
- I did not run the family deletion orchestration end to end. The deadlock for
  identity-owned tables and the S15 block are inferred from the code and from
  the local probe of learning-svc alone.
- I did not check object stores, backups, analytics exports or third-party
  processors.
- I read eight of the governance handlers only at their delete and select
  statements (named in section 2 of the triage note).
- 47 rows are `inferred`: no writer was found, so they rest on table and
  column names.
- The team plan file `docs/e2e-closure/TEAM-PLAN-2026-11-29.md` and
  `docs/e2e-closure/PROGRESS.md` are not in the repository at this base. I
  worked from the copy of the plan I was given.

## Appendix: the scratch probe

Run from `services/learning-svc` with a local `DATABASE_URL`. It refuses any
host other than 127.0.0.1. It was deleted from the worktree after the run.

```ts
import { randomUUID } from "node:crypto";
import * as s from "@aivo/db";
import { sql } from "drizzle-orm";
import { learningData } from "../src/services/learning-data-lifecycle.js";

const url = process.env.DATABASE_URL!;
if (!/@127\.0\.0\.1[:/]/.test(url)) throw new Error("local database only");
const db = s.createDb(url);
const [tenant] = await db
  .insert(s.tenants)
  .values({ name: "CC-3 probe synthetic", type: "B2C_FAMILY" } as any)
  .returning();
const [parent] = await db
  .insert(s.users)
  .values({
    tenantId: tenant.id,
    role: "PARENT",
    name: "Synthetic Guardian",
    email: `${randomUUID()}@test.local`,
  } as any)
  .returning();
const [kid] = await db
  .insert(s.users)
  .values({
    tenantId: tenant.id,
    role: "LEARNER",
    name: "Synthetic Learner",
    email: `${randomUUID()}@test.local`,
  } as any)
  .returning();
const [learner] = await db
  .insert(s.learners)
  .values({
    tenantId: tenant.id,
    userId: kid.id,
    parentId: parent.id,
    name: "Synthetic Learner",
  } as any)
  .returning();
const subject = { subjectId: learner.id, tenantId: tenant.id };
const attempt = async (label: string, erase: boolean) =>
  console.log(
    label,
    "=>",
    await learningData(db, subject, erase).then(
      (r: any) => "ok " + JSON.stringify(r.counts).slice(0, 80),
      (e: Error) => "REFUSED " + e.message,
    ),
  );

await attempt("1. bare learner, export", false);
await db.execute(sql`INSERT INTO learner_parents (tenant_id, learner_id, user_id, parent_email, is_primary, source, status, accepted_at)
  VALUES (${tenant.id}::uuid, ${learner.id}::uuid, ${parent.id}::uuid, ${parent.email}, true, 'primary_parent', 'ACTIVE', now())`);
await attempt("2. + learner_parents (review_required), erase", true);
await db.execute(sql`INSERT INTO learner_plan_assignments (learner_id, account_owner_id, tenant_id, plan_id, plan_version, status, effective_at)
  VALUES (${learner.id}::uuid, ${parent.id}::uuid, ${tenant.id}::uuid, 'premium', 'probe', 'active', now())`);
await attempt("3. + learner_plan_assignments (review_required), erase", true);
await attempt("4. same state, export", false);
await db.execute(
  sql`DELETE FROM learner_plan_assignments WHERE learner_id = ${learner.id}::uuid`,
);
await db.execute(
  sql`DELETE FROM learner_parents WHERE learner_id = ${learner.id}::uuid`,
);
await db.execute(sql`INSERT INTO grade_rollovers (learner_id, tenant_id, school_year, from_grade, to_grade)
  VALUES (${learner.id}::uuid, ${tenant.id}::uuid, '2026-27', '6', '7')`);
await attempt(
  "5. only grade_rollovers (inventory says identity-svc/export+erase), erase",
  true,
);
await db.execute(
  sql`DELETE FROM grade_rollovers WHERE learner_id = ${learner.id}::uuid`,
);
await attempt("6. rows removed again, erase", true);
await db.execute(sql`DELETE FROM learners WHERE id = ${learner.id}::uuid`);
await db.execute(sql`DELETE FROM users WHERE tenant_id = ${tenant.id}::uuid`);
await db.execute(sql`DELETE FROM tenants WHERE id = ${tenant.id}::uuid`);
await (db as any).$client?.end?.();
```
