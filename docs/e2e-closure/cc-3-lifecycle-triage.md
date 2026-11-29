# CC-3 phase 1: triage of the learner lifecycle inventory

Package CC-3, phase 1 only. Finding E2E-06. Acceptance step S15.
Base: `68fca8b2` (main, 2026-11-28). Written 2026-11-29 by Claude Code.

This note classifies every row of `packages/db/src/learner-lifecycle-inventory.ts`
that is still `review_required`. It changes no disposition and adds no export
or erase handler. The per-table result is in
`docs/e2e-closure/cc-3-lifecycle-triage.csv`.

## 1. Result in short

- The inventory has 375 rows at this base, 266 of them `review_required`. The
  team plan says 374 and 265; both are one short.
- The check the inventory header describes does not read the disposition. It
  refuses a learner's export or erasure when any inventory table that
  learning-svc does not itself cover holds a row for that learner, including
  tables the inventory marks as owned by another service. Section 3.
- 91 of the 266 tables already have some export or erase code in a service.
  Only 7 have both in one governed handler. 175 have none. Section 4.
- 101 rows are gated by a legal decision. For 64 of them no action is proposed.
  One decision gates 46 rows (special-education records). Section 6.
- Step S15 cannot pass on the seeded staging data as the code stands. The
  persona P5 child that S15 deletes is seeded with a `learner_parents` row and a
  `learner_plan_assignments` row, both `review_required`, and no service erases
  either. Verified locally with a synthetic learner of the same shape
  (section 3.3). Not run on staging.
- The phase 2 work does not fit one package. Section 7 proposes eleven.

## 2. Method

Mechanical, by `packages/db/scripts/learner-lifecycle-triage.ts`:

- `sql_table`, `learner_key_columns`: from the inventory.
- `schema_file`, columns, foreign keys: from the Drizzle schema
  (`getTableConfig`). `fk_to_learners` is the declared `ON DELETE` behaviour of
  the table's foreign key to `learners`.
- `writers`: files under `services/*/src`, `apps/*/src` and `packages/*/src`
  that insert into or update the table, found by the Drizzle call
  (`.insert(x)`, `.update(x)`), by raw SQL (`INSERT INTO`, `UPDATE ... SET`) or
  by a SQLAlchemy `__tablename__`. Tests, `dist`, `node_modules`, fixtures and
  the schema itself are excluded. A file that only deletes is not listed as a
  writer. A Drizzle identifier counts only in a file that imports `@aivo/db`.
- `populated_evidence`: a seed script that inserts the table
  (`packages/db/src/seed*.ts`, `scripts/**`, `services/*/scripts/**`), then the
  first inserting file. Every row ends with "needs a staging row count",
  because none of this proves rows exist.
- `confidence`: `verified` when the schema was read and a non-test writer was
  found; `inferred` when no writer was found, so the row rests on the table and
  column names.

By hand, in `packages/db/scripts/learner-lifecycle-triage.judgments.json`:

- `holds_personal_data`, `derived`, `proposed_owner`, `proposed_action`,
  `decision_needed`, `phase2_group`, `existing_lifecycle_code`, `note`.
- I read the column list of all 266 tables. I read these handlers in full:
  brain-svc, mastery-svc, recommendation-svc, iep-svc, identity-svc (both
  files), data-governance-svc `family-owner-erasure.ts`, `family-erasure.ts`,
  `family-owner-dispatch.ts`, `privacy-execution.ts`, learning-svc
  `learning-data-lifecycle.ts`. I read the delete and select statements of the
  integration-svc, comms-svc, family-svc, audit-svc, assessment-svc, billing-svc,
  tenant-svc and admin-svc handlers, not every line.
- 55 rows are marked `spot_checked`: for those I looked at the schema definition
  and the writing statement, line by line (section 9).

Limits of the method:

- apps/web is excluded from the writer scan on purpose. It keeps its own
  database and schema (`apps/web/src/server/db/schema`, 150 table definitions),
  never imports `@aivo/db`, and reuses many of the same export and table names
  (`apps/web/src/server/db/client.ts:113-121`). A match there is about the web
  database.
- A writer that reaches a table through a variable (for example the loop in
  `learning-data-lifecycle.ts`) is not found by the scan. I added those by
  hand where I read them.
- "Writer in a route file" means the file sits under `routes/`. I did not trace
  each route to a registered, reachable endpoint.
- I had no staging access. Nothing here states that a table is populated in
  staging except where the staging persona seed inserts it.

Reproduce:

```
pnpm --filter @aivo/db run triage:lifecycle               # rewrites the CSV and the SQL
pnpm --filter @aivo/db run triage:lifecycle -- --check    # fails if either is out of date
pnpm --filter @aivo/db run triage:lifecycle -- --summary  # prints the counts in section 5
```

## 3. What the existing check enforces today

The inventory header says: "implemented owners are explicit; review_required
blocks a populated class" (`learner-lifecycle-inventory.ts:1`). Four pieces of
code read the inventory. None of them reads the string `review_required`.

### 3.1 The four readers

1. **Unit test, shape only.**
   `packages/db/src/__tests__/learner-lifecycle-inventory.test.ts:5-26`. It
   lists every Drizzle table in `packages/db/src/schema` that has a column
   named `learner_id`, `learner_ids`, `child_id` or `student_id` (line 15) and
   requires that list to equal the inventory's export name, table name and key
   columns, in table-name order. It ignores the fourth element, the
   disposition. It needs no database. It runs in CI in the `verify-test-shard`
   job, shard `identity-svc` (`scripts/ci/test-shards.json:66`,
   `.github/workflows/ci.yml:750`), and again in `infra-integration`
   (`.github/workflows/ci.yml:3257-3258`), both through `pnpm --filter @aivo/db test`.

2. **Unit test, learning-svc claims only.**
   `services/learning-svc/tests/n5-learning-lifecycle.test.ts:94-115`. Every
   row whose disposition is exactly `learning-svc/export+erase` must be in
   learning-svc's own lists and have an export projection. No test does the
   same for `family-svc/...`, `identity-svc/...`, `assessment-svc/...`,
   `data-governance-svc/...` or `delete`.

3. **Runtime probe in learning-svc.**
   `services/learning-svc/src/services/learner-lifecycle-coverage.ts:8-50`,
   called from `learningData`
   (`services/learning-svc/src/services/learning-data-lifecycle.ts:197-206`),
   which is learning-svc's `/__governance/export` and `/__governance/erase`
   handler (`services/learning-svc/src/routes/governance.ts:5-10`). For every
   inventory row it builds `SELECT ... LIMIT 1` for the learner's ids, skipping
   only the tables learning-svc covers, `account_deletion_requests`,
   `iep_source_documents` and `iep_ingestions` (lines 20-22). If any probe
   finds a row it throws
   `learner_lifecycle_owner_review_required:<tables>` (lines 45-49) before
   anything is exported or deleted. The loop reads the key, the table name and
   the columns. It never reads the disposition.

4. **Operator privacy jobs in data-governance-svc.**
   `services/data-governance-svc/src/services/privacy-execution.ts:95-136`
   uses the inventory only to learn the subject columns of each table, and
   throws `privacy_schema_inventory_drift` when an inventory key is not a
   table (line 102). A job is marked `blocked` when a populated table is
   missing from an approved manifest in `privacy_execution_policies`
   (lines 328-347, 391-394). The inventory disposition plays no part.

### 3.2 What that amounts to

- Adding a learner-keyed table without an inventory row fails CI (reader 1).
  Adding it as `review_required` passes CI. Nothing fails when a new table has
  no owner. That is step 9 of the CC-3 prompt.
- At run time the gate is reader 3, and it is stricter than the header says:
  it blocks on every populated inventory table outside learning-svc's own
  set, whatever the disposition.
- Changing a row from `review_required` to an owner string changes nothing at
  run time. The row keeps blocking until its rows are gone when learning-svc
  is called.

### 3.3 Verified locally

Against a local PostgreSQL 16 with the full migration journal applied, with a
synthetic B2C family tenant, guardian and learner (script and output in the
hand-over note):

```
1. bare learner, export => ok
2. + learner_parents (review_required), erase => REFUSED learner_lifecycle_owner_review_required:learner_parents
3. + learner_plan_assignments (review_required), erase => REFUSED learner_lifecycle_owner_review_required:learner_parents,learner_plan_assignments
4. same state, export => REFUSED learner_lifecycle_owner_review_required:learner_parents,learner_plan_assignments
5. only grade_rollovers (inventory says identity-svc/export+erase), erase => REFUSED learner_lifecycle_owner_review_required:grade_rollovers
6. rows removed again, erase => ok
```

Line 5 is the important one. `grade_rollovers` has an owner in the inventory
and identity-svc does export and erase it, yet it blocks learning-svc.

### 3.4 What the check does not catch

1. **Dispositions are not verified.** Sixteen rows name an owner other than
   learning-svc. No test or runtime code ties those strings to a handler.
2. **Owned rows can deadlock a family deletion.** The family deletion
   orchestrator dispatches every owner except identity-svc first, and
   identity-svc only after all of them confirm
   (`services/data-governance-svc/src/services/family-erasure.ts:125-129, 174-180`).
   learning-svc is one of those earlier owners and refuses while a table that
   only identity-svc erases still has rows: `grade_rollovers`,
   `learner_provision_operations`, `consent_records`. A child's consent row is
   written with the child's user id
   (`services/identity-svc/src/routes/consent.ts:96`), which is one of the ids
   learning-svc probes. Inferred from the code and from line 5 above; the full
   orchestration was not run.
3. **Tables keyed by another column name.** The discovery list is four column
   names. Tables in `packages/db` that hold a learner key under another name
   are outside the inventory, for example `learner_pin_credentials`
   (`learner_user_id`), `lms_user_links` (`aivo_learner_id`), `sibling_links`
   and `learner_duplicate_candidates` (`learner_a_id`, `learner_b_id`),
   `pacing_application_receipts` (`pending_learner_ids`),
   `safety_hard_flag_queue` (`learner_id_hash`), `tenant_roster_enrollments`
   (`student_external_id`). So are tables keyed by the child's `user_id` or by
   `subject_id`. Some of these are erased by handlers today; the point is that
   the inventory cannot say so.
4. **Child tables without their own learner column.** 41 tables have a foreign
   key to an inventory table and no learner column, for example
   `assessment_responses`, `quiz_responses`, `planning_assistant_turns`,
   `holiday_learning_plan_items`, `iep_services`, `iep_signatures`,
   `learning_support_case_events`, `measurement_observations`. More exist
   without a declared foreign key, for example the scratch pad stroke and
   artifact tables. They are covered only where a handler names them.
5. **Stores outside `packages/db`.** The apps/web database, object storage
   (scratch pad images, lesson media, IEP source files, report files, export
   files), speech transcripts in S3, caches, and third-party processors are not
   in the inventory. Some have their own deletion code; the inventory does not
   represent them.
6. **An empty table never blocks.** A `review_required` table with no rows for
   the learner passes silently. The gap shows only when the first row is
   written, in production.
7. **Tenant scope.** The probe adds `tenant_id = <tenant>` when the table has
   that column (line 33). A learner's row under another tenant, or under a
   NULL tenant, is not seen. 56 of the 266 tables have no `tenant_id` column
   and are probed across tenants.
8. **Foreign key cascades.** 29 of the 266 tables are `ON DELETE CASCADE` from
   `learners`. When identity-svc deletes the learner row
   (`services/identity-svc/src/services/family-identity-erasure.ts`), those
   rows go without export and without a count in any receipt. 91 are
   `NO ACTION`, so a remaining row makes the learner delete fail.
9. **No success case in CI.** The DB-backed tests assert that a realistic
   learner is refused
   (`services/learning-svc/tests/lx-a01-connected-journey.integration.test.ts:469-480`,
   `lx-a20-learning-experience-lifecycle.integration.test.ts:263-275`). No
   test shows a realistic learner being exported or erased end to end.

## 4. Export and erase code that already exists

`existing_lifecycle_code` in the CSV records this per row. By count:

| Status                                                         | Rows |
| -------------------------------------------------------------- | ---- |
| No export or erase code found                                  | 175  |
| Erase code exists, no export                                   | 46   |
| Only the direct identity-svc delete routes (below)             | 17   |
| Export only, on the family-svc parent route, no governed erase | 14   |
| Export and erase code exists                                   | 7    |
| Erase code exists, export only on the family-svc parent route  | 5    |
| Handler refuses while rows exist                               | 2    |

By service:

- **integration-svc** exports and erases six of these tables
  (`services/integration-svc/src/routes/governance.ts`): `aac_sync_state`,
  `aac_vocabulary`, `external_learner_assignments`, `external_submissions`,
  `learner_instructional_queue`, `lms_passback_attempts`.
- **identity-svc** exports and erases `consent_records`
  (`routes/governance.ts`, `services/family-identity-erasure.ts`).
- **brain-svc** erases 25 (`services/brain-svc/src/brain_svc/routes/governance.py:27-54, 127-171`).
  It has no export, and it refuses a learner whose tenant is not `B2C_FAMILY`
  (lines 245-246).
- **mastery-svc** erases seven
  (`services/mastery-svc/src/mastery_svc/routes/governance.py:25-28`). No
  export. Family deletion requests only.
- **recommendation-svc** erases four, and the family-scope part of
  `learning_support_cases` (`services/recommendation-svc/src/routes/governance.ts`).
  No export.
- **comms-svc** erases four (`services/comms-svc/src/routes/governance.ts:181-205`).
  No export.
- **iep-svc** erases private family rows of `sped_agent_sessions`,
  `sped_agent_turns` and unreviewed `iep_drafts`
  (`services/iep-svc/src/routes/governance.ts`), and leaves school plans.
- **data-governance-svc** erases eight in its own process, under the owner
  names `tutor-svc`, `homework-svc` and `problem-session-svc`
  (`services/data-governance-svc/src/services/family-owner-erasure.ts:60-124`).
  Those three services have no governance route.
- **family-svc** exports 19 on the parent route
  `GET /api/family/data-export/:learnerId`
  (`services/family-svc/src/routes/data-export.ts`). It is a select-all outside
  the governance fan-out, a second export path next to `/__governance/export`.
- **audit-svc** refuses a family deletion while any audit row names the
  learner: `attributable_audit_evidence_retained`
  (`services/audit-svc/src/routes/governance.ts:43-60`). The code comment says
  there is no approved disposition for such rows. That is decision Q-AUDIT.

Services that write `review_required` tables and have no governance route at
all: engagement-svc (14 tables), tutor-svc, subject-brain-svc, reports-svc,
research-svc, homework-svc, problem-session-svc.

**A second deletion path.** identity-svc registers
`DELETE /api/auth/account` (`routes/auth.ts:4357`) and
`DELETE /api/auth/learner/:learnerId` (`routes/auth.ts:4423`). They call
`deleteLearnerCascade` and `deleteUserCascade` (`routes/auth.ts:293-372`),
which delete 39 learner-keyed tables, the learner row and the user's own rows at once: no export, no receipt, no
30-day withdrawal period, no legal-hold check, no object-store deletion, and
SQL built by string interpolation. 35 of the 266 triaged tables are in those
lists. I found no caller in `apps/web/src` or `apps/mobile/src`; the web and
mobile clients go through `/api/governance/family-deletion`
(`apps/web/src/server/services/compliance/governanceDeletion.ts:21`). The
routes are still registered. Rule 4 (one source of truth) applies; phase 2
should retire them or route them into the governed flow.

## 5. Summary counts

From `pnpm --filter @aivo/db run triage:lifecycle -- --summary`.

**By proposed action**

| Action                               | Rows |
| ------------------------------------ | ---- |
| export+erase                         | 127  |
| decision needed (no action proposed) | 64   |
| erase only                           | 62   |
| retain with a stated legal basis     | 9    |
| anonymize                            | 4    |

"Anonymize" here means removing the learner's id from a record that belongs to
someone else: `admin_classrooms` and `teacher_lesson_assignments` (remove the id
from `learner_ids`), `district_admin_invites` and `ai_usage_log` (clear the
learner column). The nine "retain" rows cite the published Delete-account
policy v1.3, section 3 (`apps/web/src/content/legal/delete-account.md:48-53`),
which names billing and tax records and security and audit logs as retained.
The policy gives no period, so all nine also carry a decision.

**By proposed owner**

| Owner               | Rows | Owner                                            | Rows   |
| ------------------- | ---- | ------------------------------------------------ | ------ |
| iep-svc             | 45   | mastery-svc                                      | 7      |
| family-svc          | 43   | tutor-svc                                        | 6      |
| assessment-svc      | 29   | recommendation-svc                               | 5      |
| brain-svc           | 24   | admin-svc                                        | 4      |
| data-governance-svc | 24   | comms-svc                                        | 4      |
| billing-svc         | 18   | homework-svc                                     | 3      |
| learning-svc        | 15   | subject-brain-svc                                | 3      |
| engagement-svc      | 14   | problem-session-svc                              | 2      |
| identity-svc        | 9    | audit-svc, reports-svc, research-svc, tenant-svc | 1 each |
| integration-svc     | 7    |                                                  |        |

The owner is the service that already erases the table where one does, and
otherwise the main writer. For 22 legacy `web_*` tables with no writer the
owner is data-governance-svc, as the place a clean-up would live; see CC-3I.
Where the writer and the existing eraser differ, the `note` column says so
(for example `learner_adaptive_profiles`: written by assessment-svc, erased by
brain-svc).

**By sensitivity** (read off the hand-written kind)

| Class                                                           | Rows |
| --------------------------------------------------------------- | ---- |
| Health, disability, special education, clinical or safeguarding | 78   |
| Consent, audit and other accountability evidence                | 14   |
| Adult contact data and relationship records                     | 9    |
| Billing                                                         | 13   |
| Education record                                                | 13   |
| Other learner data                                              | 100  |
| Derived or operational                                          | 39   |

All 266 hold personal data in the sense that every row is tied to a learner.
None is classified "no".

**Other counts**

|                                                        | Rows     |
| ------------------------------------------------------ | -------- |
| Derived (cache, outbox, ledger, snapshot, rollup, log) | 44       |
| A decision gates the row                               | 101      |
| of which no action is proposed                         | 64       |
| Confidence verified / inferred                         | 219 / 47 |
| Seeded in staging by the persona seed                  | 11       |
| Seeded by another seed script only                     | 10       |
| Insert found in a route file                           | 115      |
| Insert found in service code, route not traced         | 80       |
| Update only, no insert found                           | 4        |
| Only a test-helper route writes it                     | 1        |
| No writer or seed found                                | 45       |
| Spot-checked by hand                                   | 55       |

The eleven tables the staging persona seed inserts
(`services/identity-svc/scripts/staging-personas-seed.ts`):
`classroom_enrollments`, `iep_profiles`, `learner_caregivers`,
`learner_interest_signals`, `learner_parents`, `learner_plan_assignments`,
`learner_teachers`, `learner_therapists`, `sped_accommodations`,
`sped_iep_plans`, `sped_iep_versions`.

## 6. Decisions needed

### 6.1 One decision gates everything: D0

The legal decision sheet
(`docs/learning-experience/legal-decision-sheet-data-deletion.md`) proposes a
four-point rule: who can ask, the 30 and 90 day timing, what is kept, and legal
holds. It is unsigned in this repository, and
`docs/compliance/external-blockers.md` has no row 12 for it. Every
"export+erase" and "erase only" proposal in the CSV assumes that rule is
approved as written. In particular, on a school or district account every row
is deleted only on the school's instruction or at the end of the district
agreement. The published policy says the same in section 5.

The sheet also names nine records. All nine are still `review_required`, and
the CSV points each at its sheet row: `learner_profiles`, `brain_states`,
`learner_teachers`, `learner_caregivers`, `classroom_enrollments`,
`teacher_lesson_assignments`, `learner_plan_assignments`,
`notification_tasks`, `adaptive_event_outbox`.

### 6.2 Row-level questions

A row carries a question only when it does not fit D0 cleanly. An asterisk
means no action is proposed for that row.

| Id                | Question                                                                                                                                                                               | Rows    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Q-SPED            | For special-education records, who may order deletion (the parent, or only the school or district), is there a minimum retention period, and what may a parent export in the meantime? | 46\*    |
| Q-SPED-LEGACY     | On a school or district account, are these IEP rows deleted only on the school's instruction, and is there a minimum retention period?                                                 | 9       |
| Q-BILL            | How long are learner-linked billing records kept after the learner or account is deleted, and may the learner id be removed from them while they are kept?                             | 9       |
| Q-SCHOOL          | This record is written by school or district staff: is it deleted only on the school's instruction or at contract end, and is there a minimum retention period?                        | 8 (1\*) |
| Q-CONSENT         | After a child's data is deleted, must evidence that a parent gave or withdrew consent be kept, and if so which fields and for how long?                                                | 6\*     |
| Q-CORR            | Are scoring-correction and adjudication records deleted with the learner, or kept as accountability records, and for how long?                                                         | 4\*     |
| Q-SAFE            | Are moderation and safeguarding records about a learner kept after a deletion request, for how long and in what form?                                                                  | 3\*     |
| Q-AUDIT           | For audit rows that name a learner, what is the retention period, and on a deletion are they deleted, de-identified in place, or kept attributable until that period ends?             | 3 (2\*) |
| Q-OTHERS          | This record also holds another person's work or other children's data: is removing only this child's reference and keeping the rest the approved rule?                                 | 2       |
| Q-DSAR            | How long is the record of a deletion request kept as proof that it was handled, and which learner fields may it keep?                                                                  | 1\*     |
| Q-RESEARCH        | When a learner in an outcome-measurement study is deleted, is the pseudonymised participant row deleted, or kept de-identified under the study protocol?                               | 1\*     |
| sheet rows 1 to 9 | Is the rule the sheet proposes for this record approved?                                                                                                                               | 9       |

Notes for whoever takes these to Legal:

- **Q-SPED.** The schema already labels 42 `sped_*` tables with a default
  `data_classification` and `retention_class` (36 `iep_legal_record` /
  `legal_record_retention`, 6 `operational_aggregate` /
  `operational_retention`; `packages/iep-contracts/src/vocabulary.ts:495-509`).
  No code gives any class a period or a rule. iep-svc's own handler treats
  school plans as the school's and leaves them in place on a family request.
  The effect today: a family-tenant child with any `sped_*` row cannot be
  deleted, because learning-svc refuses and nothing erases those rows.
- **Q-CONSENT and Q-CORR.** For `consent_records`, `brain_profile_approvals`
  and `mastery_observation_adjudications` the existing handlers already delete
  the rows. The question is whether that is right. I did not change it.
- **Q-AUDIT.** `school_support_audit` is an audit table with
  `ON DELETE CASCADE` from `learners`: deleting the learner empties it.
- **Q-BILL** is the "one open number" of the decision sheet, widened from
  invoices to the per-learner billing tables.

## 7. Proposed split for phase 2

The work is about 266 tables across 22 owners, with 175 tables that have no
handler, and legal decisions on 101. One package cannot carry it. Proposed
packages, in order. Populated and high-sensitivity tables come first.

| Package   | Scope                                                                                                                                                                                                                                                                                                                                                                                        | Rows | Blocked on                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------------------------------------- |
| **CC-3Z** | The gate. Make reader 3 consult owners instead of blocking on every populated table; add a test per owner that ties its inventory strings to its handler (as reader 2 does for learning-svc); fix the identity-last deadlock for identity-owned tables; make CI fail when a new learner-keyed table has no owner (CC-3 step 9); retire or reroute the two direct identity-svc delete routes. | 0    | nothing                                 |
| **CC-3A** | Family access and invitations: family-svc and identity-svc relationship, invitation, access and roster rows, plus the parent IEP report bundles.                                                                                                                                                                                                                                             | 19   | D0                                      |
| **CC-3B** | Learner model: brain-svc, mastery-svc, recommendation-svc, subject-brain-svc. Erase exists for 34 of 38; add export, then decide the school-tenant path.                                                                                                                                                                                                                                     | 38   | D0                                      |
| **CC-3C** | assessment-svc: baseline, assessments, learning profile, and the legacy `iep_*` tables.                                                                                                                                                                                                                                                                                                      | 27   | D0; Q-SPED-LEGACY for 8                 |
| **CC-3G** | family-svc collaboration and settings: therapy notes and goals, observations, holiday plans, planning assistant, settings, gradebook and quizzes, school support.                                                                                                                                                                                                                            | 26   | D0; Q-SCHOOL for 4, Q-SPED-LEGACY for 1 |
| **CC-3J** | engagement-svc: a new governance subscriber and a new entry in the owner list.                                                                                                                                                                                                                                                                                                               | 14   | D0                                      |
| **CC-3F** | learning-svc remainder, tutor-svc, comms-svc, integration-svc, problem-session-svc, reports-svc. Half already have erase code.                                                                                                                                                                                                                                                               | 31   | D0                                      |
| **CC-3E** | billing-svc and the usage meters.                                                                                                                                                                                                                                                                                                                                                            | 19   | Q-BILL for 9                            |
| **CC-3D** | Special education: `sped_*` and the district IEP register.                                                                                                                                                                                                                                                                                                                                   | 47   | Q-SPED                                  |
| **CC-3H** | Accountability records: audit, moderation, corrections, consent, deletion requests, research.                                                                                                                                                                                                                                                                                                | 11   | their questions                         |
| **CC-3I** | Legacy and unwritten tables: 22 `web_*` tables and 12 others with no writer. First step is the row count. Zero rows in staging and production means a drop migration, not a handler.                                                                                                                                                                                                         | 34   | row counts                              |

Order and reasons:

1. **CC-3Z and CC-3A together.** Without CC-3Z, no later package can show a
   deletion completing, because an owner string does not unblock anything.
   CC-3A holds the rows that are seeded in staging and that block S15 today,
   and the family the review named that is still unowned. Add
   `learner_plan_assignments` from CC-3E to this first package: it is seeded
   for the P5 child, and it is row 7 of the decision sheet.
2. **CC-3B and CC-3C.** Highest sensitivity (disability signals, diagnoses,
   IEP content), populated through live routes. CC-3B is mostly "add export
   and register"; CC-3C is new handlers.
3. **CC-3G, CC-3J, CC-3F.** Populated, lower sensitivity on average, though
   CC-3G holds therapy notes and CC-3J holds `sel_checkins`.
4. **CC-3E, CC-3D, CC-3H** when their decisions arrive. Export can be built
   before the decision for CC-3D if Legal confirms what a parent may receive.
5. **CC-3I** as soon as the lead has the row counts.

Step 6 of the CC-3 prompt (one family deletion with a receipt, one complete
export) needs CC-3Z, CC-3A, CC-3B, CC-3C and the Q-AUDIT answer at least:
audit-svc refuses any learner who has an audit row.

### The families the review named

| Family                    | Table                                                       | Inventory today                         | Handler                                                                                           |
| ------------------------- | ----------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Adult invitations         | `adult_journey_invitations`                                 | `family-svc/export+erase` (line 85)     | exists: `services/family-svc/src/routes/governance.ts`, export near line 164, erase near line 379 |
| Memberships               | `adult_journey_memberships`                                 | `family-svc/export+erase` (line 86)     | exists, same file, near lines 178 and 384                                                         |
| Audit rows                | `adult_journey_audit`                                       | `family-svc/export+anonymize` (line 84) | exists, same file, near lines 235 and 431                                                         |
| Guardian contact requests | `adult_guardian_contact_requests`                           | `family-svc/export+erase` (line 83)     | exists, same file, near lines 151 and 374                                                         |
| Parent IEP report bundles | `parent_iep_report_bundles`, `parent_iep_report_deliveries` | `review_required` (lines 1028, 1034)    | none                                                                                              |

So four of the five are already marked as owned and have code. Two cautions.
No test ties those four inventory strings to the handler (section 3.4, item 1).
And because of section 3.2, those four tables still block learning-svc until
family-svc has erased them in the same fan-out; the retry is what makes that
work. The older tables that carry the same kind of data are all still
`review_required` and are in CC-3A: `access_invitations`,
`collaboration_invites`, `teacher_parent_invites`, `learner_parents`,
`learner_caregivers`, `learner_teachers`, `learner_therapists`,
`learner_access_grants`, `caseload_assignments`.

## 8. What the lead needs to run

`docs/e2e-closure/cc-3-lifecycle-rowcounts.sql`, against the staging platform
database, never production:

```
psql "$STAGING_PLATFORM_DATABASE_URL" -v ON_ERROR_STOP=1 --csv \
  -f docs/e2e-closure/cc-3-lifecycle-rowcounts.sql > cc-3-lifecycle-rowcounts.staging.csv
```

It runs in a read-only transaction and returns three results: whether the role
bypasses row-level security (it must, or populated tables report 0), a row
count and a learner-keyed row count for each of the 266 tables, and the tables
this database does not have. It selects no learner values. I ran it against a
local, empty, fully migrated PostgreSQL 16: it completed, found all 266 tables
and reported 0 rows for each.

What to do with the result:

- Any `CC-3I` table with rows moves out of the "drop it" plan and needs an
  owner.
- Any table with rows and `confidence = inferred` needs a second look at who
  writes it.
- The order inside each package should follow the counts.

The web database (apps/web) is a separate question and is not covered by this
SQL or by the inventory.

## 9. Rows checked by hand

For these 55 rows I read the schema definition and the writing statement:

access_invitations, learner_parents, learner_caregivers,
parent_iep_report_bundles, parent_iep_report_deliveries,
therapy_session_note_entries, school_support_audit, learner_settings,
contribution_acknowledgements (family-svc); consent_records,
classroom_enrollments, learner_district_releases, iep_records (identity-svc);
learner_profiles, parent_assessments, iep_documents,
baseline_item_response_logs (assessment-svc); brain_states,
brain_profile_approvals, learner_brain_profiles, causal_analyses (brain-svc);
mastery_observations (mastery-svc); learning_support_cases,
recommendation_follow_ups (recommendation-svc); sped_iep_plans,
sped_signatures, sped_agent_turns, sped_family_requests (iep-svc);
apple_transactions, learner_plan_assignments, learner_subscriptions
(billing-svc); learning_usage_sessions, homework_helper_usage_sessions
(packages/entitlement-runtime); sel_checkins, xp_events, lesson_plans
(engagement-svc); teacher_lesson_assignments, scratch_pad_sessions,
adaptive_event_outbox, web_mastery_maps (learning-svc); curriculum_uploads,
tutor_surface_operations (tutor-svc); notification_tasks, message_threads
(comms-svc); aac_vocabulary, lms_passback_attempts (integration-svc);
enterprise_audit_events (audit-svc); ai_usage_log, content_moderation_log,
admin_classrooms (admin-svc); report_runs (reports-svc);
measurement_participants (research-svc); problem_sessions
(problem-session-svc); learner_misconception_hypotheses (subject-brain-svc);
web_parent_learner_relationships (seed only).

What the checks changed:

- The first writer scan credited apps/web with writes to platform tables. The
  files import apps/web's own schema. Fixed in the script.
- Files that only delete (governance handlers, the direct delete routes) were
  counted as writers. They are now reported under existing lifecycle code.
- `iep_documents` has no writer because the write routes were retired and
  answer 410 (`services/assessment-svc/src/routes/iep.ts:1-17`).
- `ai_usage_log` is written only by a test-helper route.
- mastery-svc writes through SQLAlchemy models; the scan finds the model, and I
  confirmed the `db.add(...)` calls in `mastery_store.py` and
  `observation_intake.py`.

## 10. Assumptions and limits

- Assumed: D0 is approved as written. It is not signed in the repository.
- Assumed: the proposed owner follows existing erase code. Moving a table to
  the service that writes it is a choice for phase 2.
- Inferred, not run: the family deletion deadlock for identity-owned tables
  (section 3.4, item 2), and that S15 fails on staging for the P5 child. The
  probe refusal itself is verified locally.
- Not checked: the apps/web database, object stores, backups, analytics, and
  third-party processors.
- Not checked: whether each inserting file is reachable from a registered
  route in the deployed configuration.
- The 47 `inferred` rows rest on table and column names.
- The sensitivity classes are my reading of the columns, not a legal
  classification.
