# 06. Database schema and migration plan

## New tables

All defined in `packages/db/src/schema/learner-access-grants.ts` and created
by migration `packages/db/drizzle/0130_learner_access_grants.sql`.

### `learner_access_grants`
- `id` (uuid PK)
- `tenant_id`, `learner_id`, `granted_by`, `user_id` (uuid FKs)
- `relationship` (`caregiver`, `district_therapist`, `parent_invited_therapist`,
  `district_teacher`, `parent_invited_teacher`, `guardian`)
- `invitation_source` (`parent_invited`, `district`, `sso_rostered`,
  `platform_seeded`)
- `status` (`DRAFT`, `PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED`,
  `CANCELLED`, `SUSPENDED`, `REVOKED`)
- `preset` (nullable)
- `organization_id`, `school_id` (nullable, for DT scope)
- `status_reason`, `effective_at`, `expires_at`,
  `suspended_at`, `revoked_at`, `revoked_by`
- `legacy_invite_id` (nullable; FK to `learner_caregivers`/`learner_therapists` row backfilled on accept)
- `consent_record_id` (nullable, FK to `consent_records`)
- `created_at`, `updated_at`
- Unique index on `(user_id, learner_id, relationship, invitation_source)`
  WHERE `status IN ('PENDING','ACCEPTED','SUSPENDED')` — prevents duplicate
  active grants of the same relationship+source for one (user, learner).

### `access_grant_permissions`
- `id` (uuid PK)
- `grant_id` (FK, cascade)
- `permission_key` (catalogue key)
- `sensitive_category` (nullable; categories defined in
  `@aivo/security/learner-permissions`)
- `granted_by`, `granted_at`
- Unique index `(grant_id, permission_key)` — one row per granted key.

### `access_invitations`
- `id` (uuid PK)
- `tenant_id`, `learner_id`, `invited_by`, `recipient_user_id` (FKs)
- `relationship`, `invitation_source`, `preset`, `permissions` (jsonb)
- `recipient_email` (normalized lowercase), `recipient_phone` (E.164)
- `status` (`DRAFT`, `PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED`,
  `CANCELLED`)
- `token_hash` (SHA-256 hex of single-use token), `public_ref`,
  `expires_at`, `accepted_at`, `declined_at`, `cancelled_at`
- `grant_id` (FK; set on accept)
- Unique index `(token_hash)` — single-use enforcement.

### `caseload_assignments`
- `id` (uuid PK)
- `tenant_id`, `therapist_user_id`, `learner_id`, `organization_id`,
  `school_id`
- `status` (`active`, `paused`, `ended`)
- `assigned_by`, `assigned_at`, `ended_at`
- Unique index on `(therapist_user_id, learner_id, organization_id)`
  WHERE `status='active'` — one active assignment per
  (therapist, learner, org).

### `relationship_status_history`
- Append-only ledger of every `learner_access_grants.status` transition.
- Drives the parent UI "Recent activity" tab and the per-grant history page.

### `access_revocations`
- Append-only record of suspend/restore/revoke actions with actor + reason.

## Modified tables

- `learner_caregivers`: add `source` (default `'parent_invited'`),
  `suspended_at`.
- `learner_therapists`: add `source`, `suspended_at`.
- `learner_teachers`: add `suspended_at` (the `source` column already
  exists from migration `0128_learner_teacher_source.sql`).

## RLS

The new tables inherit the same RLS policy template used by
`learner_teachers`/`learner_caregivers`/`learner_therapists`: rows are
visible inside the matching tenant context, and `app.user_id`-keyed
collaboration policies extend visibility to the cross-tenant accepted-team
case (mirrors `policy.granted` decisions). Concretely:

```sql
ALTER TABLE learner_access_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY lag_tenant_isolation ON learner_access_grants
  USING (tenant_id::text = current_setting('app.tenant_id', true));
CREATE POLICY lag_cross_tenant_read ON learner_access_grants
  USING (user_id::text = current_setting('app.user_id', true));
```

These are part of the next RLS-policy migration (slated for the same
PR that lands this work in staging).

## Backfill

On migration apply, a one-off job:

1. Reads every `ACCEPTED` `learner_caregivers` row.
2. Inserts a matching `learner_access_grants` row with
   `relationship='caregiver'`, `invitation_source='parent_invited'`,
   `status='ACCEPTED'`, `effective_at=accepted_at`,
   `legacy_invite_id=learner_caregivers.id`.
3. Expands the legacy `permissions` jsonb into per-key
   `access_grant_permissions` rows (defaults from the catalogue when the
   jsonb is empty).
4. Repeats for `learner_therapists` (relationship resolves from
   `source` — parent-invited or district).

The backfill is idempotent (`ON CONFLICT (uniq_lag_active_relationship)`).
