# Relationship-Limit Migration

How the per-learner care-team seat model is rolled out over existing data
without removing anyone's access. Migration file:
`packages/db/drizzle/0135_learner_relationship_limits.sql` (additive +
idempotent).

## What the migration does

1. **`learner_parents`** — new canonical parent/co-parent seat ledger.
2. **Seat columns** on `learner_teachers` / `learner_caregivers` /
   `learner_therapists`: `source` (caregivers/therapists; teachers already had
   it), `counts_toward_plan`, `plan_id_at_creation`, `enterprise_contract_id`,
   `suspended_at`, `revoked_at`.
3. **`learner_upgrade_requests`** — `requested_role`,
   `requested_relationship_source`, `current_limit`, `current_count`; `reason`
   widened to `varchar(48)` for the `relationship_*_limit_reached` codes.
4. **`enterprise_contracts`** — `collaboration_limits_provisioned` +
   `parents_per_learner` / `caregivers_per_learner` /
   `parent_invited_therapists_per_learner` /
   `parent_invited_teachers_per_learner` /
   `district_assigned_teachers` / `district_assigned_therapists` +
   `allow_*_invitations`, plus `contract_version`.
5. **Backfill** — one `ACTIVE`, `is_primary = true`, `source =
   'primary_parent'` row per learner from `learners.parent_id` (guarded by
   `NOT EXISTS` + the partial unique index, so it is safe to re-run).
6. **Status normalization** — folds legacy `CANCELED` → `CANCELLED`.

For learners created **after** the migration, the primary-parent row is
materialized lazily and idempotently by `ensurePrimaryParentSeat` (called at
the start of every entitlement resolution), so the primary parent always
counts even if the learner-creation flow has not yet been updated to insert
it. The system therefore never relies solely on `learners.parent_id` for
counting or authorization.

## Backfilled fields

| Field | Backfill rule |
|---|---|
| primary parent relationship | inserted from `learners.parent_id` |
| `source` | `parent_invited` for existing role rows; `primary_parent` for the backfilled parent |
| `counts_toward_plan` | `true` by default; set `false` for known district/school rows (see below) |
| `plan_id_at_creation` | left `NULL` for historical rows (interpret via the assignment history) |
| canonical `status` | normalized in place |
| invitation `expires_at` | already present on pending rows; future invites always set it |

> **District/school rows.** Existing `learner_teachers.source = 'district'`
> rows already exist; the resolver excludes them from consumer counting via
> `isFamilyManagedSource`. To make counting independent of source-string drift,
> run the optional reconcile to also set `counts_toward_plan = false` on
> org-assigned rows:
>
> ```sql
> UPDATE learner_teachers   SET counts_toward_plan = false WHERE source IN ('district','school','sso_rostered');
> UPDATE learner_therapists SET counts_toward_plan = false WHERE source IN ('district','school','sso_rostered');
> ```

## Existing-customer overage report

Run **before** enforcing limits to find learners whose current family-managed
relationships exceed their plan's new caps. (Counts only seat-consuming,
family-managed rows.)

```sql
WITH plan AS (
  SELECT lpa.learner_id,
         lpa.plan_id,
         CASE lpa.plan_id
           WHEN 'free'    THEN 1 WHEN 'pro' THEN 1 WHEN 'premium' THEN 2 ELSE NULL END AS parent_lim,
         CASE lpa.plan_id
           WHEN 'free'    THEN 0 WHEN 'pro' THEN 1 WHEN 'premium' THEN 2 ELSE NULL END AS care_lim,
         CASE lpa.plan_id
           WHEN 'free'    THEN 0 WHEN 'pro' THEN 1 WHEN 'premium' THEN 2 ELSE NULL END AS ther_lim,
         CASE lpa.plan_id
           WHEN 'free'    THEN 0 WHEN 'pro' THEN 1 WHEN 'premium' THEN 2 ELSE NULL END AS teach_lim
  FROM learner_plan_assignments lpa
  WHERE lpa.status IN ('active','trialing','grace','past_due')
),
seat AS (
  SELECT l.id AS learner_id,
    (SELECT count(*) FROM learner_parents p
       WHERE p.learner_id = l.id AND p.counts_toward_plan
         AND p.status IN ('PENDING','ACCEPTED','ACTIVE','SUSPENDED')) AS parents,
    (SELECT count(*) FROM learner_caregivers c
       WHERE c.learner_id = l.id AND c.counts_toward_plan AND c.source IN ('parent_invited','family_invitation')
         AND c.status IN ('PENDING','ACCEPTED','ACTIVE','SUSPENDED')) AS caregivers,
    (SELECT count(*) FROM learner_therapists t
       WHERE t.learner_id = l.id AND t.counts_toward_plan AND t.source IN ('parent_invited','family_invitation')
         AND t.status IN ('PENDING','ACCEPTED','ACTIVE','SUSPENDED')) AS therapists,
    (SELECT count(*) FROM learner_teachers te
       WHERE te.learner_id = l.id AND te.counts_toward_plan AND te.source IN ('parent_invited','family_invitation')
         AND te.status IN ('PENDING','ACCEPTED','ACTIVE','SUSPENDED')) AS teachers
  FROM learners l
)
SELECT s.learner_id, COALESCE(p.plan_id,'free') AS plan,
       s.parents, p.parent_lim, s.caregivers, p.care_lim,
       s.therapists, p.ther_lim, s.teachers, p.teach_lim,
       (p.parent_lim IS NOT NULL AND s.parents    > p.parent_lim) AS parents_over,
       (p.care_lim   IS NOT NULL AND s.caregivers > p.care_lim)   AS caregivers_over,
       (p.ther_lim   IS NOT NULL AND s.therapists > p.ther_lim)   AS therapists_over,
       (p.teach_lim  IS NOT NULL AND s.teachers   > p.teach_lim)  AS teachers_over
FROM seat s LEFT JOIN plan p USING (learner_id)
WHERE (p.parent_lim IS NOT NULL AND s.parents    > p.parent_lim)
   OR (p.care_lim   IS NOT NULL AND s.caregivers > p.care_lim)
   OR (p.ther_lim   IS NOT NULL AND s.therapists > p.ther_lim)
   OR (p.teach_lim  IS NOT NULL AND s.teachers   > p.teach_lim);
```

Columns map directly to the required migration-report fields: `learner_id`,
plan, per-role counts, per-role over-limit flags, and (joined) relationship
sources. `recommended_migration_action` is derived from the over flags
(grandfather → ask the parent to choose → suspend the rest at the period end).

## Transition strategy (no abrupt removal)

1. **Audit** with the report above; do not enforce yet.
2. **Grandfather** existing over-limit learners through a defined date
   (temporary overage state).
3. Before enforcement, prompt the primary parent to choose which relationships
   to retain (`GET /downgrade-impact` → `POST /downgrade-selections`).
4. Relationships above the new limit become **`SUSPENDED`** (reason: plan
   limit) — never deleted. User accounts, historical contributions, messages,
   assessment provenance, notes, progress, and audit records are preserved.
5. **Enterprise** tenants: require authorized org staff to resolve over-limit
   assignments before a contract reduction takes effect, or apply the
   contract's documented fallback policy.
6. Communicate to customers before enforcement.

## Rollback

The migration is additive; rollback is dropping `learner_parents` and the
added columns. Because no data is destroyed (suspensions are soft), reverting
enforcement is a config change (stop calling `withSeatReservation`), not a
data migration.
