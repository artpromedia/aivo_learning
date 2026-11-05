# RLS runtime role plan (SEC-3)

Red team 4 November 2026, SEC-3 "data isolation and hygiene", first bullet:
row-level security must actually protect tenants. This note is the plan for
the whole rollout and the record of slice 1, which ships with it.

Slice 1 is migration `packages/db/drizzle/0382_rls_runtime_role_slice1.sql`,
the slice list `packages/db/rls/runtime-role-slices.json`, and the isolation
proof in `scripts/ci/db-certification.mjs`. It changes nothing for a service
that connects as the table owner, which today is every service in
production.

## 1. Where things stand

Measured on a fresh database built from the packages/db journal (head 0382):

- `public` has 821 tables. 443 have a `tenant_id` column: 336 `uuid`, 95
  `text`, 12 `varchar`, and 81 of the 443 are nullable.
- 26 of the 383 journaled migrations enable row-level security. 116 tables
  have it enabled (112 of them have a `tenant_id`). **No table uses FORCE.**
- Every service connects with `DATABASE_URL`, which is the database owner.
  In production that role is CNPG's `aivo_app`
  (`infra/terraform/modules/postgres-cnpg`). It owns the database, runs the
  migrations, and is not a superuser. Without FORCE, a table's owner skips
  all of its policies. So in production RLS protects no tenant from any
  service.
- `app_runtime` was created by 0106 as a LOGIN role with NOBYPASSRLS. It
  holds DML on every table through 0106's blanket grant and default
  privileges. Only two things log in as it: family-svc in the e2e compose
  stack, and the CI certification legs (`provision-runtime-role`).
- `packages/db/src/tenant-context.ts` is the supported way to set the tenant.
  `withTenantContext()` runs `SET LOCAL app.tenant_id`, plus `app.user_id`
  when given, inside a transaction. family-svc calls it in 13 places. Other
  code sets the same setting with `set_config('app.tenant_id', $1, true)`:
  data-governance-svc privacy execution, learning-svc data lifecycle,
  identity-svc provision operations, and the comms-svc thread context.
- In CI and in the e2e stack the owner is a superuser (`postgres`, `aivo`).
  Superusers skip RLS even with FORCE, so no existing test can observe what
  FORCE does. Production is the only place it would bite.

## 2. Target design

### Roles

| Role                | Kind                                    | Rights                                                                                                                                                          | Used by                                                                                                                                               |
| ------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aivo_app` (owner)  | LOGIN                                   | owns the schema; DDL                                                                                                                                            | migrations (`migrations.yml`), seeds, and during the rollout only, services not yet moved                                                             |
| `app_runtime`       | NOLOGIN group role                      | `USAGE` on `public`; `SELECT, INSERT, UPDATE, DELETE` only; never `TRUNCATE` (it skips RLS), `REFERENCES` or `TRIGGER`; owns nothing; `NOSUPERUSER NOBYPASSRLS` | the privileges every runtime login inherits                                                                                                           |
| `aivo_rt_<service>` | LOGIN, `INHERIT`, `IN ROLE app_runtime` | nothing of its own                                                                                                                                              | one per service, for request traffic (`DATABASE_RUNTIME_URL`)                                                                                         |
| `app_platform_jobs` | NOLOGIN group role                      | DML on the tables a job needs, plus explicit per-table policies `TO app_platform_jobs` (read-only where possible); never `BYPASSRLS`                            | cross-tenant jobs: outbox drains, the whole-learner share drain, tenant enumeration in consent reconciliation, platform-admin reads, district rollups |
| `aivo_job_<job>`    | LOGIN, `IN ROLE app_platform_jobs`      | nothing of its own                                                                                                                                              | one per job                                                                                                                                           |

Tenant policies are created without `TO`, which means they apply to PUBLIC.
They bind every role that is not the owner, not a superuser and not
BYPASSRLS, so they bind each member login. Membership in `app_runtime`
grants privileges, not visibility. Nothing is ever given `BYPASSRLS`; 0382
refuses to run if `app_runtime` has it.

`app_runtime` keeps the LOGIN attribute from 0106 for now. CI's
certification legs and the e2e stack still log in as it directly, and the
production migration role has no `CREATEROLE` to change it. The attribute
goes once those two use per-service logins (slice 2). That step belongs to
the operator, not to a migration.

### Connection strings

- `DATABASE_URL` keeps owner rights and is for migrations and seeds only once
  a service has moved.
- `DATABASE_RUNTIME_URL` is the service's own `aivo_rt_<service>` login and
  carries all request traffic. During the rollout a service reads
  `DATABASE_RUNTIME_URL ?? DATABASE_URL`. Once a service has moved, its
  production boot contract refuses to start without `DATABASE_RUNTIME_URL`.
  It also refuses one whose role is a superuser, has BYPASSRLS, or owns a
  table, using the queries `collectPrerequisites()` already runs for the
  certification.
- The secret lives at the Vault path `aivo-<env>/runtime-db/<service>`
  (property `DATABASE_RUNTIME_URL`). ESO delivers it into that service's own
  values file only, following SEC-2's secret scoping. It is never put in the
  shared `aivo-common-env`.

### The tenant setting, per transaction

- Use `withTenantContext(db, tenantId, fn, { userId })`. Code already inside
  a transaction uses `SELECT set_config('app.tenant_id', $1, true)` with a
  bind parameter. The third argument, `true`, makes the setting last only
  for the transaction.
- Never use a session-level `SET`. On a pooled connection it would leak to
  the next request.
- Policies compare
  `tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`.
  When the setting was never set, or was left as `''` by an earlier
  `SET LOCAL` on the same pooled connection, the comparison is NULL. Every
  row is then hidden, rather than the query failing on `''::uuid`. The brief
  wrote the bare `current_setting(...)::uuid`. The NULLIF form is the repo's
  existing convention (0106, 0222), and the certification depends on it for
  its "nothing without a tenant" case.
- A read that is cross-tenant by design uses a policy keyed on
  `app.user_id`, never a bypass. The precedent is
  `learners_collaboration_read`, which grants read access to learners in
  another tenant through an ACCEPTED care-team link.
- Tables whose `tenant_id` is `text` or `varchar` (107 of them) get a policy
  that matches that column type. This is decided table by table in their
  own slices.

## 3. Slice 1 (this change)

### What 0382 does

1. Creates `app_runtime` NOLOGIN if it is missing. 0106 has already created
   it on every database that ran the journal.
2. Stops the migration if `app_runtime` is a superuser, has BYPASSRLS, or
   owns a table in `public`. Any of those would make every policy useless.
3. Re-grants exactly DML on the slice tables and revokes `TRUNCATE`,
   `REFERENCES` and `TRIGGER` from them.
4. Adds the standard tenant policy, for USING and for WITH CHECK, to the
   three slice tables that had none: `learner_profile_acknowledgements`,
   `tenant_student_data_consent` and `iep_evaluations`.
5. Rewrites the `whole_learner_share_requests` policy from 0381. That
   policy compared `tenant_id::text`, which prevents use of the tenant_id
   indexes; the new one compares uuids. For any well-formed tenant id it
   admits the same rows.

### Tables certified in slice 1

| Table                              | Category         | Policy from                                       | FORCE               |
| ---------------------------------- | ---------------- | ------------------------------------------------- | ------------------- |
| `learners`                         | learners         | 0106 (tenant, plus `learners_collaboration_read`) | off (see section 4) |
| `learner_profile_acknowledgements` | learner profiles | 0382                                              | off                 |
| `tenant_student_data_consent`      | consent          | 0382                                              | off                 |
| `sped_consents`                    | consent (IEP)    | 0222                                              | off                 |
| `sped_iep_plans`                   | IEP              | 0222                                              | off                 |
| `sped_goals`                       | IEP goals        | 0222                                              | off                 |
| `iep_evaluations`                  | IEP              | 0382                                              | off                 |
| `whole_learner_share_requests`     | whole learner    | 0381, rewritten as uuid in 0382                   | off                 |

### The isolation proof

Every certification leg whose manifest `runtimeRole` names
`packages/db/rls/runtime-role-slices.json` runs the proof after its suites.
Today those are family-svc and iep-svc. The proof runs over that leg's
`app_runtime` login, in one transaction that is always rolled back:

- `SET LOCAL ROLE app_runtime` and `row_security = on`. It records
  `current_user`, `session_user`, `rolsuper` and `rolbypassrls`.
- For each of tenants B and A, it sets that tenant, then seeds that tenant's
  fixture rows and one row per slice table. A policy that refuses a write
  into the same tenant fails here, so the proof can never pass vacuously.
- In tenant A's context it requires the following. Tenant A's own row is
  visible. Tenant B's seeded row, and any row carrying tenant B's id, are
  not. An INSERT with tenant B's id is refused with SQLSTATE `42501`;
  another refusal, such as a unique key, proves nothing and fails. An UPDATE
  that moves tenant A's row to tenant B is refused with `42501`. An UPDATE
  or DELETE of tenant B's row reaches 0 rows. Any write the database accepts
  is undone at once.
- With the setting cleared to `''`, the whole table reads as 0 rows.
- From the catalog it requires RLS on, `relforcerowsecurity` equal to the
  spec's `force` (so drift in either direction fails), `app_runtime` owning
  nothing, and exactly DML.

The attestation records these facts and outcomes per table, under
`rlsIsolation`. It never records fixture ids. To run the proof locally on a
throwaway database, with no suites:

```bash
DATABASE_URL=postgres://postgres@127.0.0.1:5432/scratch pnpm --filter @aivo/db run db:migrate
# over a runtime login (provision-runtime-role --disposable-cluster), or, without one, via SET ROLE:
AIVO_RLS_RUNTIME_DATABASE_URL=… DATABASE_URL=… \
  node scripts/ci/db-certification.mjs rls-isolation --service family-svc [--out iso.json]
```

On a database at 0381, the proof FAILS with 21 failures, all of them on
`learner_profile_acknowledgements`, `tenant_student_data_consent` and
`iep_evaluations`. For those tables, tenant A's context reads tenant B's row,
the cross-tenant INSERT and UPDATE are accepted, and two rows are visible
with no tenant set. (On `tenant_student_data_consent` the INSERT is refused
only by the primary key, `23505`, which the check rejects as proof.) After
0382 it PASSES on all 8 tables, both over a login and via SET ROLE. After
0382's down migration it fails again with the same 21 failures, and passes
once 0382 is re-applied. `packages/db/src/__tests__/rls-runtime-role-slice1.db.test.ts`
pins the migration itself: it has 5 failures without 0382 and passes with
it.

## 4. FORCE: none in slice 1, and why

FORCE makes a table's policies bind its owner too. In production the owner
is `aivo_app`, which every service still uses. None of the slice tables has
owner-connection accessors that set the tenant on every path. Applying FORCE
in a migration would take effect at the next deploy, before any service had
moved: those reads would return zero rows and those writes would fail with
`42501`. No test catches this, because every test and e2e owner is a
superuser. A table is therefore FORCEd in the slice that moves its last
accessor still on the owner connection. The spec then flips `force` for that
table, and the certification and the static check in the self-test hold
both sides to it.

| Table                                           | Blocking accessors on the owner connection, without the tenant setting (production)                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `learners`                                      | read across nearly every service: identity-svc, family-svc (most of its 88 `from(learners)` reads are outside its 13 `withTenantContext` calls), tutor-, learning-, assessment-, brain-, billing-, admin-svc and others. It is FORCEd last.                                                                                                                                                                 |
| `learner_profile_acknowledgements`              | assessment-svc `src/routes/family-learning-profile.ts`                                                                                                                                                                                                                                                                                                                                                      |
| `tenant_student_data_consent`                   | identity-svc `src/routes/internal-lms.ts`, `src/services/roster-core.ts`; integration-svc `src/lti/assignment-binding.ts`, `src/passback/links.ts`; tenant-svc `src/routes/lms-consent.ts`                                                                                                                                                                                                                  |
| `sped_consents`, `sped_iep_plans`, `sped_goals` | iep-svc: a plain `createDb(DATABASE_URL)`, with no tenant context on any path                                                                                                                                                                                                                                                                                                                               |
| `iep_evaluations`                               | assessment-svc `src/routes/iep-evaluations.ts`, `src/routes/iep-authoring.ts`; identity-svc `src/routes/district.ts`; admin-svc `src/routes/iep.ts` (platform admin, cross-tenant, so it needs `app_platform_jobs` or a platform policy)                                                                                                                                                                    |
| `whole_learner_share_requests`                  | learning-svc `src/services/whole-learner-share.ts`: the request path, and `deliverWholeLearnerShareRow`. The outbox drain runs it for every tenant's rows, and it reads and updates the request by id with no tenant set, so it must set the tenant from the outbox row or run on `app_platform_jobs`. Also `src/services/learning-export-fields.ts`. `learning-data-lifecycle.ts` already sets the tenant. |

Owner-side code paths to recheck before each FORCE:

- **Migrations that move data.** An `UPDATE … FROM` or a backfill on a
  forced table updates zero rows unless it sets the tenant for each tenant
  or runs as a role with an explicit policy. 0291's
  `UPDATE message_threads … FROM learners` is the pattern. From the first
  FORCE on, data migrations on forced tables run tenant by tenant.
- **Seeds** (`db:seed:*`, `seed-*.ts`). They run as the owner without the
  setting. They are fine where the owner is a superuser (local, e2e
  `SEED_DATABASE_URL`). A seed run against staging must set the tenant for
  each tenant it seeds.
- **Data-governance.** `services/privacy-execution.ts` and its route set the
  tenant per job, which is fine. `services/consent-reconciliation.ts` reads
  `consents` and `speech_buddy_consents` one tenant at a time, filtering on
  `tenant_id` without setting the tenant. It must set the tenant for each
  tenant it reconciles before either table is FORCEd. The job enumerates
  tenants, and that enumeration is what goes to `app_platform_jobs`.
- **SECURITY DEFINER functions** run as their owner, so FORCE binds them
  too. Today the only one is `aivo_check_privacy_fence()`, and it reads only
  `privacy_erasure_fences` and `privacy_execution_jobs`. Re-run this audit
  before each FORCE.
- **Cascading deletes and FK checks.** These skip RLS by design, so erasing a
  learner still cascades.
- **The certification.** Before the first FORCE slice, add a leg case that
  migrates as a non-superuser owner, as CNPG does in production. That case
  proves FORCE binds the owner and that the slice's owner-side jobs still
  work.

## 5. Named by the brief but deferred

| Table                                             | tenant_id          | Why not in slice 1                                                                                                                                                                                                                              | Slice                    |
| ------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `learner_profiles`                                | uuid               | family-svc `src/routes/recommendation-effects.ts` updates it with no tenant context. family-svc runs as `app_runtime` in the e2e stack, so RLS would turn the rebaseline write into a silent 0-row no-op there.                                 | 2 (family-svc)           |
| `domain_item_responses` (whole-learner responses) | uuid               | family-svc `src/lib/teacher-today.ts` reads it outside any tenant context on `app_runtime`, so the teacher review queue would empty in e2e                                                                                                      | 2, then 5 (learning-svc) |
| `speech_buddy_consents`                           | uuid               | family-svc `src/routes/speech-buddy-consent.ts` reads, inserts and updates outside any tenant context, so its INSERT would be refused in e2e. data-governance `consent-reconciliation.ts` reads it tenant by tenant without setting the tenant. | 2                        |
| `consents`                                        | uuid, **nullable** | Rows with a NULL tenant would disappear for every runtime role. What a NULL-tenant consent means has to be decided first; the slice does not guess.                                                                                             | data-governance slice    |
| `message_threads`                                 | uuid               | Cross-tenant by design: 0291 records `learner_tenant_id` because a care-team member can open a thread from another tenant. A plain `tenant_id` policy would hide legitimate threads, so it needs a participant policy keyed on `app.user_id`.   | 6 (comms-svc)            |

These tables have **no `tenant_id` column**. They are noted here and no
policy has been guessed for them:

- `consent_records`
- `iep_documents` and `iep_goals`, plus the rest of the legacy `iep_*`
  family: `iep_amendments`, `iep_comments`, `iep_present_levels`,
  `iep_profiles`, `iep_progress_notes`, `iep_progress_reports`,
  `iep_revisions`, `iep_services`, `iep_signatures`, `iep_team_members`,
  `iep_parent_share_links`, `iep_review_reminders`, `iep_records`
- `messages` and `message_thread_participants`

Each one either derives its tenant through a join (the `classrooms` and
`classroom_enrollments` precedent in 0106) or gains a backfilled `tenant_id`.
That choice is made in its own slice.

**Safety events and escalations.** The platform database has no such table.
`safety_notifications` and `safety_counters` are in apps/web's own database,
built from its own journal (`apps/web/src/server/db/migrations`), and
`web_safety_policy_versions` has no `tenant_id`. apps/web connects as its
database's owner, so it needs its own runtime role. That work is outside
this slice, which does not touch apps/.

**Service migration folders.** These are `services/*/src/db/migrations` and
`services/mastery-svc/migrations`. They hold mirrored or staged DDL; the
billing-svc README and the mastery-svc header say so. The packages/db
journal owns these schemas, and the folders are verified separately by
`verify-sql-migrations-cycle.mjs`. None of them changes in slice 1.

## 6. Order of slices

1. **Slice 1 (this change).** Role invariants, DML-only grants, three new
   tenant policies, the uuid form of the whole-learner policy, and the
   isolation proof on every leg that has a runtime role.
2. **Per-service logins and family-svc.** Add a packages/db helper that
   opens the runtime connection and checks its role at boot. The operator
   creates `aivo_rt_family_svc` and the CI and e2e logins; then
   `ALTER ROLE app_runtime NOLOGIN`. Thread the tenant context through
   family-svc's remaining unscoped paths, including the three above. Then
   enable RLS on `learner_profiles`, `domain_item_responses` and
   `speech_buddy_consents`. Then move family-svc to `DATABASE_RUNTIME_URL`,
   in staging first, then production.
3. **iep-svc.** Move to the runtime role, then FORCE `sped_*`. Add the
   certification case with a non-superuser owner.
4. **assessment-svc, identity-svc, tenant-svc and integration-svc.** FORCE
   `learner_profile_acknowledgements`, `iep_evaluations` and
   `tenant_student_data_consent`. admin-svc's cross-tenant IEP reads move to
   `app_platform_jobs` or a platform policy.
5. **learning-svc**, with its drain workers on `app_platform_jobs`. FORCE
   `whole_learner_share_requests` and `domain_item_responses`.
6. **comms-svc.** Participant policies on `message_threads` and `messages`.
7. **The remaining services**, table family by table family. `learners` is
   FORCEd last, once no reader remains on the owner connection.

Each service's cutover follows the same checklist. List its tables from the
inventory. Thread `withTenantContext` (or the `set_config` form) through
every path. Move its cross-tenant jobs to `app_platform_jobs` with explicit
policies. Add its tables to the spec. Run its suites on the runtime login.
Switch `DATABASE_RUNTIME_URL` in staging, watch it, then switch production.
Only then FORCE its tables, in a migration of their own.

## 7. Operator steps

None of these steps is performed by this change. Run each one per
environment, staging before production, as a role that has `CREATEROLE`
(the CNPG superuser). Never run them from a migration.

```sql
-- one login per service; the password goes in as a SCRAM verifier
-- (psql \password, or the verifier db-certification.mjs scramVerifier() builds)
CREATE ROLE aivo_rt_family_svc LOGIN INHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION
  CONNECTION LIMIT 40 IN ROLE app_runtime;
\password aivo_rt_family_svc
ALTER ROLE aivo_rt_family_svc SET row_security = on;

-- check the login: neither a superuser nor BYPASSRLS, member of app_runtime, owns nothing
SELECT r.rolname, r.rolsuper, r.rolbypassrls, pg_has_role(r.oid, 'app_runtime', 'MEMBER') AS member
  FROM pg_roles r WHERE r.rolname = 'aivo_rt_family_svc';
SELECT count(*) FROM pg_class WHERE relowner = 'aivo_rt_family_svc'::regrole;  -- must be 0
```

1. Store
   `DATABASE_RUNTIME_URL=postgres://aivo_rt_family_svc:<password>@<cluster>-rw.<namespace>.svc.cluster.local:5432/<db>?sslmode=require`
   at the Vault path `aivo-<env>/runtime-db/family-svc`. Map it with ESO
   into family-svc's own values file. Leave `DATABASE_URL` unchanged.
2. In **staging only**, confirm the isolation over the new login:
   `AIVO_RLS_RUNTIME_DATABASE_URL=<that URL> DATABASE_URL=<owner URL> node scripts/ci/db-certification.mjs rls-isolation --service family-svc`.
   It writes only inside a transaction it rolls back. Do not run it against
   production.
3. Deploy the service build that reads `DATABASE_RUNTIME_URL` (slice 2),
   then watch error rates and empty-result rates.
4. When CI and e2e use per-service logins, run
   `ALTER ROLE app_runtime NOLOGIN`.

## 8. Rollback

- **Slice 1.** Run `pnpm --filter @aivo/db run db:migrate:down -- --steps 1`.
  In production, use `scripts/migrations/migration-preflight.sh` with
  `ROLLBACK_APPROVED=1`. This restores the 0381 whole-learner policy word
  for word and disables RLS on the three new tables. It keeps the DML grants
  (revoking them would strip what 0106 granted). It does not grant back
  `TRUNCATE`, which would let the runtime role wipe every tenant. No rows
  are lost. Revert the spec with it, or the certification reports the
  rolled-back tables, as intended. Owners never saw the policies, so a
  rollback is only needed if an `app_runtime` session breaks. None of the
  three tables is touched by family-svc.
- **A service cutover.** Remove `DATABASE_RUNTIME_URL` from that service's
  values and redeploy. The service falls back to `DATABASE_URL`, and no
  schema changes.
- **A FORCE slice.** Its down migration runs `NO FORCE ROW LEVEL SECURITY`,
  one table family per migration, so the rollback stays narrow.
- **Never "fix" an outage by giving `app_runtime` or a service login
  `BYPASSRLS`.** Migration 0382 stops a migration run if `app_runtime` has
  it, and the certification fails a leg whose runtime role has it.

## Appendix A: tenant tables by owning service

This covers every table in `public` that has a `tenant_id` column (443), on
the packages/db journal at 0382. It was generated from the catalog:

```sql
SELECT c.relname, i.data_type, i.is_nullable, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN information_schema.columns i ON i.table_schema = 'public' AND i.table_name = c.relname AND i.column_name = 'tenant_id'
 WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY 1;
```

The "owning service" is a heuristic. It is the service or app with the most
non-test source files that name the table or its drizzle symbol; the next
four are listed under "Also used by". Read it as a starting point for each
slice, not as an authority. "(no service accessor)" means only packages/db,
scripts or SQL reference the table. apps/web's own database is not included.

| Owning service        |  Tables | With RLS |
| --------------------- | ------: | -------: |
| learning-svc          |      78 |        8 |
| iep-svc               |      50 |       48 |
| family-svc            |      48 |        2 |
| apps/web              |      39 |        5 |
| assessment-svc        |      21 |        7 |
| integration-svc       |      20 |       11 |
| identity-svc          |      19 |        4 |
| admin-svc             |      17 |        0 |
| billing-svc           |      17 |        1 |
| data-governance-svc   |       9 |        2 |
| tutor-svc             |       9 |        2 |
| brain-svc             |       8 |        0 |
| recommendation-svc    |       8 |        0 |
| mastery-svc           |       5 |        0 |
| comms-svc             |       4 |        0 |
| ai-svc                |       3 |        0 |
| apps/platform-admin   |       3 |        0 |
| engagement-svc        |       3 |        0 |
| reports-svc           |       3 |        0 |
| responsible-ai-svc    |       3 |        0 |
| subject-brain-svc     |       3 |        0 |
| audit-svc             |       2 |        0 |
| research-svc          |       2 |        0 |
| alerts-proxy-svc      |       1 |        0 |
| apps/mobile           |       1 |        0 |
| curriculum-svc        |       1 |        0 |
| problem-session-svc   |       1 |        0 |
| speech-eval-svc       |       1 |        0 |
| status-page-svc       |       1 |        0 |
| tenant-svc            |       1 |        1 |
| (no service accessor) |      62 |       21 |
| **total**             | **443** |  **112** |

#### learning-svc (78)

| Table                                 | tenant_id | RLS | Also used by                                              |
| ------------------------------------- | --------- | --- | --------------------------------------------------------- |
| `access_barrier_events`               | varchar   | off | assessment-svc                                            |
| `adaptive_event_outbox`               | uuid null | off | identity-svc, admin-svc, apps/web, brain-svc, +2          |
| `adaptive_explainability_events`      | uuid      | off | apps/web                                                  |
| `adaptive_lesson_plans`               | uuid      | off | tutor-svc                                                 |
| `adaptive_mastery_evidence`           | uuid      | off | recommendation-svc, brain-svc, admin-svc, family-svc      |
| `adaptive_next_action_decisions`      | uuid      | off |                                                           |
| `adaptive_policy_outcomes`            | uuid      | off | recommendation-svc                                        |
| `assignment_completion_ledger`        | uuid      | off | family-svc                                                |
| `classroom_co_teachers`               | uuid      | off | tutor-svc                                                 |
| `classroom_help_requests`             | uuid      | off |                                                           |
| `classroom_session_commands`          | uuid      | off |                                                           |
| `classroom_session_participants`      | uuid      | off |                                                           |
| `co_learning_events`                  | uuid      | off |                                                           |
| `co_learning_followups`               | uuid      | off |                                                           |
| `co_learning_sessions`                | uuid      | off |                                                           |
| `concept_coverage_requests`           | uuid      | off |                                                           |
| `content_variant_requests`            | uuid null | off |                                                           |
| `decision_settlement_receipts`        | uuid      | off |                                                           |
| `domain_item_responses`               | uuid      | off | family-svc                                                |
| `entry_check_evidence`                | uuid      | off |                                                           |
| `entry_check_sessions`                | uuid      | off |                                                           |
| `evidence_adjudications`              | uuid null | off | apps/platform-admin                                       |
| `generated_lesson_plans`              | text      | on  |                                                           |
| `gradebook_entries`                   | uuid      | off | family-svc, tutor-svc, admin-svc, apps/platform-admin, +1 |
| `homework_intakes`                    | uuid      | off | tutor-svc                                                 |
| `instructional_group_members`         | uuid      | off |                                                           |
| `instructional_groups`                | uuid      | off |                                                           |
| `learner_media_deletion_tasks`        | uuid      | off |                                                           |
| `learner_portfolio_entries`           | uuid      | off | family-svc                                                |
| `learner_portfolio_shares`            | uuid      | off |                                                           |
| `learner_prerequisite_frontiers`      | uuid      | off |                                                           |
| `learner_project_artifact_revisions`  | uuid      | off | family-svc                                                |
| `learner_project_artifacts`           | uuid      | off |                                                           |
| `learner_project_feedback`            | uuid      | off |                                                           |
| `learner_project_media`               | uuid      | off |                                                           |
| `learner_project_milestones`          | uuid      | off | family-svc                                                |
| `learner_project_rubric_reviews`      | uuid      | off |                                                           |
| `learner_project_suggestions`         | uuid      | off |                                                           |
| `learner_projects`                    | uuid      | off | family-svc                                                |
| `learner_standards`                   | text      | off |                                                           |
| `learning_correction_impact_records`  | uuid null | off |                                                           |
| `learning_correction_incidents`       | uuid null | off | admin-svc                                                 |
| `learning_correction_receipts`        | uuid null | off |                                                           |
| `learning_paths`                      | uuid      | off | brain-svc, identity-svc                                   |
| `learning_usage_sessions`             | uuid null | off |                                                           |
| `lesson_explainer_daily_quota`        | varchar   | off |                                                           |
| `lesson_explainer_events`             | uuid      | off |                                                           |
| `lesson_explainer_render_quota`       | varchar   | off |                                                           |
| `lesson_explainer_serve_receipts`     | varchar   | off |                                                           |
| `lesson_interactions`                 | text      | on  |                                                           |
| `lesson_parent_summaries`             | text      | on  |                                                           |
| `lesson_preparation_requests`         | uuid      | off |                                                           |
| `lesson_readiness_subscriptions`      | uuid      | off | comms-svc                                                 |
| `lesson_representation_requests`      | uuid      | on  |                                                           |
| `lesson_session_explainers`           | uuid      | off |                                                           |
| `lesson_session_explanation_requests` | uuid      | off |                                                           |
| `lesson_session_summaries`            | uuid      | off | apps/web                                                  |
| `lesson_sessions`                     | uuid      | off | family-svc, apps/web, apps/platform-admin, admin-svc, +6  |
| `lesson_shell_events`                 | uuid      | off | tutor-svc, apps/web                                       |
| `lesson_shell_plan_revisions`         | uuid      | off |                                                           |
| `lesson_support_decisions`            | uuid      | off |                                                           |
| `mastery_observations`                | uuid null | off | mastery-svc, apps/web, data-governance-svc, research-svc  |
| `offline_package_grants`              | uuid      | off |                                                           |
| `offline_reconciliation_ops`          | uuid      | off |                                                           |
| `scratch_pad_activity_links`          | text      | off |                                                           |
| `scratch_pad_exports`                 | text      | off |                                                           |
| `teacher_lesson_assignments`          | uuid      | on  | family-svc, admin-svc, apps/web                           |
| `teacher_objective_pins`              | uuid      | off |                                                           |
| `tutor_agent_decisions`               | uuid      | off | tutor-svc                                                 |
| `tutor_agent_effects`                 | uuid      | off | tutor-svc                                                 |
| `tutor_agent_outcomes`                | uuid      | off | tutor-svc                                                 |
| `tutor_outcome_receipt_claims`        | uuid      | off | tutor-svc                                                 |
| `tutor_outcome_records`               | uuid      | off | tutor-svc                                                 |
| `tutor_served_surfaces`               | uuid      | off | tutor-svc                                                 |
| `tutor_session_evidence`              | uuid      | off | tutor-svc                                                 |
| `web_mastery_maps`                    | text      | on  |                                                           |
| `web_skill_masteries`                 | text      | on  |                                                           |
| `whole_learner_share_requests`        | uuid      | on  |                                                           |

#### iep-svc (50)

| Table                                  | tenant_id | RLS | Also used by           |
| -------------------------------------- | --------- | --- | ---------------------- |
| `sped_accommodations`                  | uuid      | on  | family-svc             |
| `sped_agent_sessions`                  | uuid      | on  |                        |
| `sped_agent_turns`                     | uuid      | on  |                        |
| `sped_apply_sagas`                     | uuid      | on  |                        |
| `sped_assessment_participation`        | uuid      | on  |                        |
| `sped_assistive_technology`            | uuid      | on  |                        |
| `sped_behavior_supports`               | uuid      | on  |                        |
| `sped_compliance_packs`                | uuid      | on  |                        |
| `sped_compliance_results`              | uuid      | on  |                        |
| `sped_consents`                        | uuid      | on  | apps/web               |
| `sped_esy_decisions`                   | uuid      | on  |                        |
| `sped_excusals`                        | uuid      | on  | apps/web               |
| `sped_family_request_events`           | uuid      | off |                        |
| `sped_family_requests`                 | uuid      | off |                        |
| `sped_goal_observations`               | uuid      | on  | apps/web               |
| `sped_goals`                           | uuid      | on  | apps/web               |
| `sped_id_mappings`                     | uuid      | on  |                        |
| `sped_idea_events`                     | uuid      | on  |                        |
| `sped_iep_plans`                       | uuid      | on  | apps/web               |
| `sped_iep_versions`                    | uuid      | on  | apps/web               |
| `sped_implementation_blockers`         | uuid      | on  |                        |
| `sped_implementation_responsibilities` | uuid      | on  |                        |
| `sped_lifecycle_transitions`           | uuid      | on  |                        |
| `sped_measurement_plans`               | uuid      | on  | apps/web               |
| `sped_meeting_participants`            | uuid      | on  | apps/web               |
| `sped_meetings`                        | uuid      | on  | apps/web               |
| `sped_migration_conflicts`             | uuid      | on  |                        |
| `sped_migration_receipts`              | uuid      | on  |                        |
| `sped_migration_runs`                  | uuid      | on  |                        |
| `sped_modifications`                   | uuid      | on  |                        |
| `sped_notices`                         | uuid      | on  |                        |
| `sped_objectives`                      | uuid      | on  |                        |
| `sped_outbox`                          | uuid      | on  |                        |
| `sped_parent_participation_attempts`   | uuid      | on  |                        |
| `sped_placements`                      | uuid      | on  |                        |
| `sped_present_levels`                  | uuid      | on  | apps/web               |
| `sped_prior_written_notices`           | uuid      | on  | apps/web               |
| `sped_progress_reports`                | uuid      | on  |                        |
| `sped_progress_snapshots`              | uuid      | on  |                        |
| `sped_recommendation_decisions`        | uuid      | on  |                        |
| `sped_recommendations`                 | uuid      | on  | apps/web               |
| `sped_service_deliveries`              | uuid      | on  | apps/web               |
| `sped_service_prescriptions`           | uuid      | on  | apps/web               |
| `sped_signatures`                      | uuid      | on  | apps/web               |
| `sped_special_factors`                 | uuid      | on  |                        |
| `sped_supplementary_aids`              | uuid      | on  |                        |
| `sped_tasks`                           | uuid      | on  | family-svc             |
| `sped_team_memberships`                | uuid      | on  | apps/web, identity-svc |
| `sped_transition_plans`                | uuid      | on  | apps/web               |
| `sped_transportation`                  | uuid      | on  |                        |

#### family-svc (48)

| Table                              | tenant_id | RLS | Also used by                                                 |
| ---------------------------------- | --------- | --- | ------------------------------------------------------------ |
| `access_invitations`               | uuid      | off | identity-svc, admin-svc                                      |
| `access_revocations`               | uuid      | off | identity-svc                                                 |
| `accommodation_change_requests`    | uuid      | off |                                                              |
| `brain_recommendations`            | uuid      | off | apps/web, brain-svc, admin-svc, identity-svc, +1             |
| `care_support_evidence`            | uuid      | on  | learning-svc                                                 |
| `caregiver_observations`           | uuid      | off | assessment-svc, ai-svc, apps/web, recommendation-svc, +3     |
| `contribution_acknowledgements`    | text      | off |                                                              |
| `contribution_submission_versions` | uuid      | off |                                                              |
| `curriculum_assignments`           | uuid null | off | integration-svc, brain-svc, identity-svc, iep-svc, +2        |
| `curriculum_documents`             | uuid null | off | identity-svc                                                 |
| `curriculum_parse_jobs`            | uuid null | off | identity-svc                                                 |
| `curriculum_requests`              | uuid null | off |                                                              |
| `curriculum_versions`              | uuid null | off | integration-svc, brain-svc, identity-svc, recommendation-svc |
| `e2e_fixture_leases`               | uuid      | off |                                                              |
| `goal_progress_measurements`       | uuid      | off |                                                              |
| `grade_assignments`                | uuid      | off | apps/web                                                     |
| `holiday_learning_plans`           | uuid null | off | learning-svc                                                 |
| `holiday_learning_preferences`     | uuid null | off | learning-svc                                                 |
| `holiday_learning_progress_events` | uuid null | off |                                                              |
| `language_cascade_batches`         | uuid null | off | learning-svc                                                 |
| `learner_access_grants`            | uuid      | off | identity-svc, learning-svc, ai-svc, comms-svc, +1            |
| `learner_brain_profiles`           | text      | on  | admin-svc, brain-svc                                         |
| `learner_caregivers`               | uuid      | off | assessment-svc, identity-svc, comms-svc, ai-svc, +3          |
| `learner_interest_controls`        | uuid      | off | tutor-svc                                                    |
| `learner_parents`                  | uuid      | off | assessment-svc, identity-svc, learning-svc, apps/web, +6     |
| `learner_record_links`             | uuid      | off |                                                              |
| `learner_reflections`              | uuid      | off | learning-svc                                                 |
| `learner_support_card_revisions`   | uuid      | off | learning-svc                                                 |
| `learner_teachers`                 | uuid      | off | apps/web, assessment-svc, identity-svc, learning-svc, +5     |
| `learner_therapists`               | uuid      | off | assessment-svc, identity-svc, comms-svc, learning-svc, +4    |
| `learner_voice_goals`              | uuid      | off | learning-svc                                                 |
| `learner_voice_review_items`       | uuid      | off | learning-svc                                                 |
| `learner_voice_shares`             | uuid      | off | learning-svc                                                 |
| `planning_assistant_sessions`      | uuid null | off |                                                              |
| `quiz_questions`                   | uuid      | off |                                                              |
| `quiz_responses`                   | uuid      | off |                                                              |
| `quiz_submissions`                 | uuid      | off |                                                              |
| `role_task_requests`               | uuid      | off | apps/mobile, apps/web                                        |
| `rubric_assessment_dimensions`     | uuid      | off |                                                              |
| `syllabus_uploads`                 | uuid null | off | apps/web                                                     |
| `teacher_insights`                 | uuid      | off |                                                              |
| `teacher_parent_invites`           | uuid      | off | comms-svc, identity-svc                                      |
| `teacher_quizzes`                  | uuid      | off | apps/mobile                                                  |
| `therapy_goals`                    | uuid      | off | ai-svc, apps/web, assessment-svc, identity-svc               |
| `therapy_session_note_entries`     | uuid      | off | apps/web                                                     |
| `therapy_sessions`                 | uuid      | off | apps/web, identity-svc, iep-svc                              |
| `web_calendar_events`              | text      | off |                                                              |
| `weekly_plans`                     | uuid      | off | learning-svc                                                 |

#### apps/web (39)

| Table                              | tenant_id | RLS | Also used by                                                     |
| ---------------------------------- | --------- | --- | ---------------------------------------------------------------- |
| `account_deletion_requests`        | uuid      | off | identity-svc                                                     |
| `admin_saved_views`                | uuid      | off | identity-svc                                                     |
| `badges`                           | uuid      | off | apps/platform-admin, apps/mobile, family-svc, engagement-svc, +5 |
| `baseline_policy_exceptions`       | uuid      | off | assessment-svc                                                   |
| `brain_profile_parent_corrections` | text      | off | family-svc                                                       |
| `brain_states`                     | uuid      | off | brain-svc, family-svc, learning-svc, assessment-svc, +6          |
| `cbm_probes`                       | text      | off | learning-svc                                                     |
| `cbm_series`                       | text      | off | learning-svc                                                     |
| `challenges`                       | uuid null | off | assessment-svc, engagement-svc, tutor-svc, ai-svc, +4            |
| `classroom_live_sessions`          | uuid      | off | learning-svc                                                     |
| `classrooms`                       | uuid      | on  | family-svc, integration-svc, admin-svc, identity-svc, +8         |
| `consents`                         | uuid null | off | iep-svc, brain-svc, data-governance-svc, family-svc, +9          |
| `decision_traces`                  | text      | off | learning-svc                                                     |
| `focus_addon_events`               | uuid      | off | billing-svc                                                      |
| `grade_categories`                 | uuid      | off | family-svc                                                       |
| `grade_scores`                     | uuid      | off | family-svc, learning-svc                                         |
| `iep_ingestions`                   | uuid null | off | assessment-svc, iep-svc, learning-svc                            |
| `learner_plan_assignments`         | uuid      | off | billing-svc, family-svc                                          |
| `learners`                         | uuid      | on  | family-svc, apps/mobile, learning-svc, tutor-svc, +25            |
| `lesson_runs`                      | text      | on  | apps/mobile, admin-svc, family-svc, learning-svc, +3             |
| `school_admin_assignments`         | uuid      | off | identity-svc, iep-svc, admin-svc                                 |
| `school_tenant_aliases`            | uuid      | off | admin-svc, identity-svc                                          |
| `schools`                          | uuid      | on  | admin-svc, identity-svc, apps/help-center, integration-svc, +10  |
| `scim_tokens`                      | uuid      | off | admin-svc, identity-svc                                          |
| `scratch_pad_artifacts`            | text      | off | learning-svc                                                     |
| `scratch_pad_feedback`             | text      | off | learning-svc                                                     |
| `scratch_pad_pages`                | text      | off | learning-svc                                                     |
| `scratch_pad_recognition_results`  | text      | off | learning-svc                                                     |
| `scratch_pad_review_events`        | text      | off | learning-svc                                                     |
| `scratch_pad_sessions`             | text      | off | learning-svc                                                     |
| `scratch_pad_strokes`              | text      | off | learning-svc                                                     |
| `sped_agent_drafts`                | uuid      | on  | iep-svc                                                          |
| `standard_alignments`              | text      | off | learning-svc                                                     |
| `surface_submissions`              | text      | off | learning-svc, iep-svc                                            |
| `token_usage`                      | uuid      | off | identity-svc                                                     |
| `transition_plans`                 | uuid      | off | iep-svc, family-svc, identity-svc                                |
| `tutor_memories`                   | uuid      | off | apps/mobile, learning-svc, admin-svc, tutor-svc                  |
| `user_language_preferences`        | uuid null | off | family-svc, identity-svc, learning-svc                           |
| `web_handoffs`                     | uuid      | off | family-svc                                                       |

#### assessment-svc (21)

| Table                              | tenant_id | RLS | Also used by                                          |
| ---------------------------------- | --------- | --- | ----------------------------------------------------- |
| `adaptive_baseline_sessions`       | uuid      | off | brain-svc                                             |
| `assessment_attempts`              | uuid      | off | brain-svc, identity-svc                               |
| `assessment_bundle_snapshots`      | uuid      | off |                                                       |
| `assessment_evidence`              | uuid      | off | iep-svc                                               |
| `baseline_generated_items`         | uuid      | on  | ai-svc, data-governance-svc                           |
| `baseline_item_audits`             | uuid null | off |                                                       |
| `baseline_policy_templates`        | uuid      | on  |                                                       |
| `baseline_readiness_snapshots`     | uuid      | on  |                                                       |
| `baseline_requirement_sets`        | uuid      | on  |                                                       |
| `brain_clone_job_events`           | text      | off | brain-svc                                             |
| `iep_evaluations`                  | uuid      | on  | identity-svc, admin-svc                               |
| `iep_ingestion_items`              | uuid null | off | apps/web, iep-svc                                     |
| `iep_source_documents`             | uuid null | off | data-governance-svc, iep-svc, learning-svc            |
| `learner_adaptive_profiles`        | uuid      | off | learning-svc, brain-svc, apps/web, recommendation-svc |
| `learner_interest_signals`         | uuid      | off | family-svc, tutor-svc                                 |
| `learner_profile_acknowledgements` | uuid      | on  |                                                       |
| `learner_profiles`                 | uuid      | off | apps/web, learning-svc, brain-svc, engagement-svc, +3 |
| `parent_assessments`               | uuid      | off | family-svc, brain-svc, apps/web, identity-svc         |
| `teacher_assessments`              | uuid      | off | family-svc, brain-svc, comms-svc                      |
| `therapist_assessments`            | uuid      | off | ai-svc, family-svc, brain-svc, comms-svc, +1          |
| `web_parent_assessments`           | text      | on  |                                                       |

#### integration-svc (20)

| Table                                    | tenant_id | RLS | Also used by                                         |
| ---------------------------------------- | --------- | --- | ---------------------------------------------------- |
| `external_classwork_attachments`         | uuid      | on  |                                                      |
| `external_classwork_items`               | uuid      | on  | apps/web, brain-svc, family-svc, homework-svc, +1    |
| `external_content_alignments`            | uuid      | on  | brain-svc, family-svc, homework-svc                  |
| `external_course_mappings`               | uuid      | on  | family-svc                                           |
| `external_courses`                       | uuid      | on  | family-svc, homework-svc                             |
| `external_learner_assignments`           | uuid      | on  | apps/web, brain-svc, family-svc, homework-svc, +1    |
| `external_submissions`                   | uuid      | on  |                                                      |
| `external_topics`                        | uuid      | on  |                                                      |
| `idempotency_keys`                       | text      | off | admin-svc, family-svc, identity-svc, billing-svc, +3 |
| `integration_connections`                | uuid      | off | admin-svc, apps/web, brain-svc, family-svc           |
| `integration_event_dedup`                | uuid null | off |                                                      |
| `integration_notification_registrations` | uuid      | on  |                                                      |
| `integration_oauth_transactions`         | uuid      | off |                                                      |
| `integration_sync_cursors`               | uuid      | on  |                                                      |
| `learner_instructional_queue`            | uuid      | on  | homework-svc                                         |
| `lms_assignments`                        | uuid      | off |                                                      |
| `lms_course_links`                       | uuid      | off | tenant-svc                                           |
| `lms_passback_attempts`                  | uuid      | off |                                                      |
| `lms_user_links`                         | uuid      | off | identity-svc                                         |
| `lti_platforms`                          | uuid      | off | apps/web, tenant-svc                                 |

#### identity-svc (19)

| Table                          | tenant_id | RLS | Also used by                                                |
| ------------------------------ | --------- | --- | ----------------------------------------------------------- |
| `audit_events`                 | uuid null | off | family-svc, billing-svc, data-governance-svc, apps/web, +16 |
| `collaboration_invites`        | uuid      | off |                                                             |
| `curriculum_sources`           | uuid null | off | brain-svc, family-svc, integration-svc                      |
| `delegated_admin_grants`       | uuid      | off |                                                             |
| `district_activity_log`        | uuid      | off | admin-svc, apps/web                                         |
| `district_admin_invites`       | uuid      | off | admin-svc, apps/web                                         |
| `district_settings`            | uuid      | off | apps/web, learning-svc, admin-svc, recommendation-svc, +3   |
| `identity_links`               | uuid null | off |                                                             |
| `impersonation_sessions`       | uuid null | off |                                                             |
| `learner_district_releases`    | uuid      | on  |                                                             |
| `learner_provision_operations` | uuid      | on  |                                                             |
| `provisioning_batches`         | uuid      | off |                                                             |
| `roster_entity_links`          | uuid      | off | tenant-svc                                                  |
| `scim_unmapped_groups`         | uuid      | off | admin-svc                                                   |
| `seat_requests`                | uuid      | off | apps/web                                                    |
| `tenant_memberships`           | uuid      | off | apps/web                                                    |
| `tenant_student_data_consent`  | uuid      | on  | integration-svc, tenant-svc                                 |
| `user_roles`                   | uuid      | off |                                                             |
| `users`                        | uuid null | on  | apps/web, family-svc, integration-svc, admin-svc, +19       |

#### admin-svc (17)

| Table                                 | tenant_id | RLS | Also used by                                                         |
| ------------------------------------- | --------- | --- | -------------------------------------------------------------------- |
| `admin_audit_log`                     | uuid null | off | identity-svc, apps/web, data-governance-svc, apps/platform-admin, +2 |
| `api_keys`                            | uuid null | off |                                                                      |
| `baseline_item_response_logs`         | varchar   | off |                                                                      |
| `caseload_assignments`                | uuid      | off | apps/web, family-svc, ai-svc, comms-svc, +4                          |
| `content_moderation_log`              | uuid null | off |                                                                      |
| `content_sufficiency_scopes`          | uuid null | off |                                                                      |
| `district_adaptive_daily`             | uuid      | off | apps/web                                                             |
| `district_compliance_controls`        | uuid      | off |                                                                      |
| `district_compliance_evidence`        | uuid      | off |                                                                      |
| `district_compliance_score_snapshots` | uuid      | off |                                                                      |
| `district_mastery_daily`              | uuid      | off | apps/web                                                             |
| `district_overview_snapshots`         | uuid      | off |                                                                      |
| `enterprise_contracts`                | uuid      | off | billing-svc, family-svc                                              |
| `operation_receipts`                  | uuid null | off | audit-svc, family-svc, billing-svc, identity-svc, +1                 |
| `pilot_programs`                      | uuid      | off |                                                                      |
| `pronunciation_overrides`             | uuid null | off |                                                                      |
| `web_tenant_settings`                 | text      | off |                                                                      |

#### billing-svc (17)

| Table                           | tenant_id | RLS | Also used by                                                     |
| ------------------------------- | --------- | --- | ---------------------------------------------------------------- |
| `apple_transactions`            | uuid      | off |                                                                  |
| `billing_adjustment_cases`      | uuid null | off |                                                                  |
| `billing_coupon_redemptions`    | uuid null | off | apps/platform-admin                                              |
| `billing_discount_reservations` | uuid null | off |                                                                  |
| `enterprise_seat_assignments`   | uuid null | off |                                                                  |
| `focus_addon_subscriptions`     | uuid      | off | apps/platform-admin, admin-svc, apps/web                         |
| `google_play_transactions`      | uuid      | off |                                                                  |
| `household_billing_accounts`    | uuid null | off |                                                                  |
| `invoices`                      | uuid      | off | apps/mobile, apps/web, apps/help-center, apps/platform-admin, +2 |
| `invoices_cache`                | uuid      | off |                                                                  |
| `learner_upgrade_requests`      | uuid      | off | family-svc                                                       |
| `learner_weekly_usage`          | uuid null | off |                                                                  |
| `seat_pools`                    | uuid      | off | admin-svc, identity-svc                                          |
| `subscriptions`                 | uuid      | off | apps/web, apps/platform-admin, admin-svc, apps/mobile, +9        |
| `tutor_subscriptions`           | uuid      | off | tutor-svc, apps/mobile, identity-svc, learning-svc               |
| `web_learner_profiles`          | text      | on  | identity-svc, learning-svc                                       |
| `webhooks`                      | uuid null | off | apps/platform-admin, apps/web, identity-svc, admin-svc, +2       |

#### data-governance-svc (9)

| Table                    | tenant_id | RLS | Also used by        |
| ------------------------ | --------- | --- | ------------------- |
| `dsar_export_artifacts`  | uuid null | off |                     |
| `dsar_requests`          | uuid null | off |                     |
| `export_jobs`            | uuid null | off |                     |
| `legal_holds`            | uuid      | off | apps/platform-admin |
| `privacy_erasure_fences` | uuid      | on  |                     |
| `privacy_execution_jobs` | uuid      | on  |                     |
| `problem_sessions`       | uuid      | off | problem-session-svc |
| `retention_policies`     | uuid null | off |                     |
| `speech_buddy_consents`  | uuid      | off | family-svc          |

#### tutor-svc (9)

| Table                      | tenant_id | RLS | Also used by                                         |
| -------------------------- | --------- | --- | ---------------------------------------------------- |
| `curriculum_uploads`       | uuid null | off | brain-svc, family-svc, identity-svc                  |
| `ef_session_outcomes`      | uuid      | off | family-svc                                           |
| `ef_task_breakdowns`       | uuid      | off |                                                      |
| `learner_theme_uses`       | uuid      | on  |                                                      |
| `tutor_decision_traces`    | uuid      | off | learning-svc, apps/web                               |
| `tutor_learning_plans`     | uuid      | off | learning-svc                                         |
| `tutor_scoring_receipts`   | uuid      | off | learning-svc                                         |
| `tutor_sessions`           | uuid      | off | learning-svc, apps/web, family-svc, identity-svc, +3 |
| `tutor_surface_operations` | uuid      | on  |                                                      |

#### brain-svc (8)

| Table                         | tenant_id | RLS | Also used by                                              |
| ----------------------------- | --------- | --- | --------------------------------------------------------- |
| `brain_clone_jobs`            | text      | off | assessment-svc                                            |
| `brain_insights`              | uuid null | off | family-svc, apps/mobile, identity-svc, recommendation-svc |
| `brain_profile_approvals`     | text      | off | family-svc                                                |
| `brain_profile_changes`       | text      | off | assessment-svc, family-svc, apps/web, comms-svc           |
| `brain_state_commands`        | uuid      | off | identity-svc, learning-svc, recommendation-svc            |
| `learner_pacing_plans`        | uuid      | off | admin-svc                                                 |
| `pacing_curriculum_event_log` | uuid null | off |                                                           |
| `school_calendars`            | uuid      | off | family-svc, learning-svc, admin-svc, integration-svc      |

#### recommendation-svc (8)

| Table                                | tenant_id | RLS | Also used by                                            |
| ------------------------------------ | --------- | --- | ------------------------------------------------------- |
| `learner_observed_state_checkpoints` | uuid      | off | learning-svc                                            |
| `learning_support_cases`             | uuid      | off | admin-svc                                               |
| `main_brain_findings`                | uuid      | off | admin-svc, apps/platform-admin, learning-svc            |
| `notification_tasks`                 | uuid      | off | admin-svc, family-svc, apps/web, assessment-svc, +3     |
| `observation_corroborations`         | uuid null | off |                                                         |
| `profile_recommendations_v2`         | uuid      | off | apps/web, brain-svc, admin-svc, apps/platform-admin, +1 |
| `recommendation_engagements`         | uuid null | off |                                                         |
| `support_reviewer_availability`      | uuid      | off |                                                         |

#### mastery-svc (5)

| Table                               | tenant_id | RLS | Also used by                                                         |
| ----------------------------------- | --------- | --- | -------------------------------------------------------------------- |
| `learner_skill_mastery`             | uuid null | off | learning-svc, recommendation-svc, admin-svc, apps/platform-admin, +4 |
| `learner_skill_mastery_recomputes`  | uuid null | off |                                                                      |
| `learner_skill_memory`              | uuid null | off | learning-svc                                                         |
| `mastery_observation_adjudications` | uuid null | off | learning-svc                                                         |
| `shadow_model_estimates`            | uuid      | off | learning-svc                                                         |

#### comms-svc (4)

| Table                          | tenant_id | RLS | Also used by                                             |
| ------------------------------ | --------- | --- | -------------------------------------------------------- |
| `email_outbox`                 | uuid null | off | family-svc, apps/platform-admin, admin-svc, apps/web, +1 |
| `message_threads`              | uuid      | off |                                                          |
| `relationship_status_history`  | uuid      | off | family-svc, identity-svc                                 |
| `web_notification_preferences` | text      | off |                                                          |

#### ai-svc (3)

| Table                     | tenant_id    | RLS | Also used by |
| ------------------------- | ------------ | --- | ------------ |
| `ai_routing_receipts`     | varchar null | off | billing-svc  |
| `ai_routing_review_queue` | varchar      | off |              |
| `ai_tenant_budget_ledger` | varchar      | off | billing-svc  |

#### apps/platform-admin (3)

| Table                        | tenant_id | RLS | Also used by              |
| ---------------------------- | --------- | --- | ------------------------- |
| `mastery_observation_intake` | uuid null | off | learning-svc, mastery-svc |
| `school_deployments`         | uuid      | off | admin-svc                 |
| `support_tickets`            | uuid null | off | admin-svc, family-svc     |

#### engagement-svc (3)

| Table          | tenant_id | RLS | Also used by             |
| -------------- | --------- | --- | ------------------------ |
| `lesson_plans` | uuid null | off | identity-svc             |
| `xp_events`    | uuid      | off | family-svc, identity-svc |
| `xp_policies`  | uuid null | off |                          |

#### reports-svc (3)

| Table                | tenant_id    | RLS | Also used by |
| -------------------- | ------------ | --- | ------------ |
| `report_daily_quota` | varchar      | off |              |
| `report_runs`        | varchar null | off |              |
| `report_schedules`   | varchar null | off |              |

#### responsible-ai-svc (3)

| Table                  | tenant_id | RLS | Also used by |
| ---------------------- | --------- | --- | ------------ |
| `rai_incidents`        | text null | off |              |
| `rai_optouts`          | text      | off |              |
| `rai_usage_aggregates` | text      | off |              |

#### subject-brain-svc (3)

| Table                                     | tenant_id | RLS | Also used by |
| ----------------------------------------- | --------- | --- | ------------ |
| `learner_misconception_evidence`          | uuid      | off |              |
| `learner_misconception_hypotheses`        | uuid      | off | learning-svc |
| `learner_misconception_hypothesis_events` | uuid      | off |              |

#### audit-svc (2)

| Table                     | tenant_id | RLS | Also used by |
| ------------------------- | --------- | --- | ------------ |
| `audit_events_v2`         | uuid null | off | apps/web     |
| `enterprise_audit_events` | uuid null | off |              |

#### research-svc (2)

| Table                      | tenant_id | RLS | Also used by |
| -------------------------- | --------- | --- | ------------ |
| `measurement_participants` | uuid      | off |              |
| `measurement_protocols`    | uuid null | off |              |

#### alerts-proxy-svc (1)

| Table             | tenant_id | RLS | Also used by |
| ----------------- | --------- | --- | ------------ |
| `slo_definitions` | text null | off |              |

#### apps/mobile (1)

| Table              | tenant_id | RLS | Also used by           |
| ------------------ | --------- | --- | ---------------------- |
| `offline_packages` | uuid null | off | learning-svc, apps/web |

#### curriculum-svc (1)

| Table           | tenant_id | RLS | Also used by                    |
| --------------- | --------- | --- | ------------------------------- |
| `content_packs` | uuid null | off | admin-svc, brain-svc, tutor-svc |

#### problem-session-svc (1)

| Table                    | tenant_id | RLS | Also used by |
| ------------------------ | --------- | --- | ------------ |
| `problem_session_events` | uuid      | off |              |

#### speech-eval-svc (1)

| Table                  | tenant_id | RLS | Also used by |
| ---------------------- | --------- | --- | ------------ |
| `speech_eval_attempts` | uuid null | off |              |

#### status-page-svc (1)

| Table                | tenant_id    | RLS | Also used by |
| -------------------- | ------------ | --- | ------------ |
| `status_subscribers` | varchar null | off |              |

#### tenant-svc (1)

| Table                      | tenant_id | RLS | Also used by    |
| -------------------------- | --------- | --- | --------------- |
| `tenant_service_districts` | uuid      | on  | integration-svc |

#### (no service accessor) (62)

| Table                               | tenant_id | RLS | Also used by |
| ----------------------------------- | --------- | --- | ------------ |
| `adaptive_baseline_session_dedupes` | uuid      | off |              |
| `brain_profile_conflicts`           | text      | off |              |
| `brain_profile_decisions`           | text      | off |              |
| `brain_profile_evidence`            | text      | off |              |
| `brain_profile_sources`             | text      | off |              |
| `iep_drafts`                        | uuid null | off |              |
| `learner_language_change_requests`  | uuid null | off |              |
| `moderation_policies`               | uuid null | off |              |
| `term_syllabi`                      | uuid null | off |              |
| `web_age_gate_records`              | text      | on  |              |
| `web_ai_budgets`                    | text      | off |              |
| `web_ai_cost_events`                | text      | off |              |
| `web_ai_generation_jobs`            | text      | off |              |
| `web_audio_assets`                  | text      | off |              |
| `web_audio_cache_entries`           | text      | off |              |
| `web_audit_logs`                    | text null | off |              |
| `web_baseline_assessments`          | text      | on  |              |
| `web_baseline_attempts`             | text      | on  |              |
| `web_baseline_telemetry`            | text      | on  |              |
| `web_billing_accounts`              | text      | off |              |
| `web_blocked_generations`           | text      | off |              |
| `web_calm_sessions`                 | text      | off |              |
| `web_child_profile_disclosures`     | text      | off |              |
| `web_classrooms`                    | text      | on  |              |
| `web_collaborator_insights`         | text      | on  |              |
| `web_collaborator_members`          | text      | on  |              |
| `web_consent_records`               | text      | on  |              |
| `web_courses`                       | text      | off |              |
| `web_digest_schedules`              | text      | off |              |
| `web_disclosure_logs`               | text      | off |              |
| `web_enrollments`                   | text      | on  |              |
| `web_homework_help_sessions`        | text      | off |              |
| `web_homework_input_audits`         | text      | off |              |
| `web_human_review_cases`            | text      | off |              |
| `web_iep_ai_drafts`                 | text      | on  |              |
| `web_iep_doc_access_logs`           | text      | off |              |
| `web_iep_documents`                 | text      | on  |              |
| `web_learner_badges`                | text      | off |              |
| `web_learner_engagement`            | text      | off |              |
| `web_learner_sensory_profiles`      | text      | off |              |
| `web_learner_voice_preferences`     | text      | off |              |
| `web_learning_paths`                | text      | on  |              |
| `web_lesson_sync_states`            | text      | off |              |
| `web_mastery_snapshots`             | text      | on  |              |
| `web_memberships`                   | text      | off |              |
| `web_moderation_events`             | text      | off |              |
| `web_notifications`                 | text      | on  |              |
| `web_parent_learner_relationships`  | text      | on  |              |
| `web_pronunciation_overrides`       | text      | off |              |
| `web_quest_progress`                | text      | on  |              |
| `web_read_aloud_usage_events`       | text      | off |              |
| `web_review_schedules`              | text      | on  |              |
| `web_roster_import_jobs`            | text      | off |              |
| `web_schools`                       | text      | on  |              |
| `web_sis_connections`               | text      | off |              |
| `web_support_tickets`               | text      | off |              |
| `web_teacher_assessments`           | text      | on  |              |
| `web_teacher_assignments`           | text      | on  |              |
| `web_therapist_assessments`         | text      | on  |              |
| `web_tts_generation_jobs`           | text      | off |              |
| `web_tutor_response_audits`         | text      | off |              |
| `web_users`                         | text null | off |              |
