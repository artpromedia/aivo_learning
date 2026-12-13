# Proposal: row-level security for the scratch-pad tables (HW-DV1-2.6)

Status: proposal only. A migration needs the owner's approval (shared rule 9). Nothing here is built.

Line numbers cite `integration/platform-redteam-2026-12-13` at `9c35559d`.

## Today

- `packages/db/drizzle/0152_scratch_pad.sql` creates nine tables with no policy:
  - `scratch_pad_sessions`
  - `scratch_pad_pages`
  - `scratch_pad_strokes`
  - `scratch_pad_artifacts`
  - `scratch_pad_activity_links`
  - `scratch_pad_recognition_results`
  - `scratch_pad_feedback`
  - `scratch_pad_exports`
  - `scratch_pad_review_events`
- Every table has `tenant_id text NOT NULL`. Only sessions and review events have `learner_id`; the rest hang off `session_id`.
- Every one of these tables is read and written without a tenant context:
  - the learning-svc scratch-pad routes and the policy/receipt checks in `services/learning-svc/src/services/scratch-pad-policy.ts`;
  - the lesson answer route's receipt check (`lesson-shell.ts:8358`), inside its own transaction.
- Two places do set `app.tenant_id` before touching these tables:
  - learning-svc's lifecycle export/erase (`learning-data-lifecycle.ts`, `set_config('app.tenant_id', …, true)`);
  - data-governance-svc's family erasure (`family-owner-erasure.ts`).
- The repo convention (for example `0490_sped_behavior_records.sql:266-272`) is `ENABLE` + `FORCE ROW LEVEL SECURITY`, plus one policy per table: `USING/WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)`. On the `app_runtime` role (`packages/db/src/tenant-context.ts`), a query without a context sees zero rows.

## Proposed policies (migration `NNNN_scratch_pad_rls.sql`)

```sql
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'scratch_pad_sessions','scratch_pad_pages','scratch_pad_strokes','scratch_pad_artifacts',
    'scratch_pad_activity_links','scratch_pad_recognition_results','scratch_pad_feedback',
    'scratch_pad_exports','scratch_pad_review_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_tenant', t);
    -- tenant_id is text on these tables (0152), so compare as text.
    EXECUTE format(
      'CREATE POLICY %I ON %I USING ("tenant_id" = nullif(current_setting(''app.tenant_id'', true), '''')) '
      'WITH CHECK ("tenant_id" = nullif(current_setting(''app.tenant_id'', true), ''''))',
      t || '_tenant', t);
  END LOOP;
END $$;
```

- **Erasure fence.** Add the 0353 erasure fence trigger (`aivo_check_privacy_fence`) to `scratch_pad_sessions` and `scratch_pad_review_events`, the two tables keyed by learner, matching the other learner-keyed tables.
- **Down migration.** `DISABLE ROW LEVEL SECURITY`, then drop the nine policies and the two triggers.

Policies are tenant isolation only. Relationship access (HW-DV1-2.2) stays in the route, because it depends on grants, seats and caseloads, which a policy cannot read cheaply.

## Code that has to land first

Without these, FORCE RLS would make every pad route return nothing. This is why the migration is a separate, owner-approved step.

1. **learning-svc scratch-pad routes.**
   - Run each handler's database work inside `withTenantContext(db, access.tenantId, …)` once `requireScratchPadAccess` has resolved the learner.
   - Use the learner's tenant, not the caller's. A parent-invited professional can sit in another tenant: family collaboration is cross-tenant by design, see `tenant-context.ts`.
   - The `getSession` lookup that runs before access is known needs the session's tenant. Two options:
     - (a) a `SECURITY DEFINER` function `scratch_pad_session_tenant(id text) RETURNS text`;
     - (b) the caller passes `learnerId`, which the route resolves through `learners` first.
   - **Recommendation:** (a). It returns one tenant id and nothing else.
2. **Lesson answer route.** Set `app.tenant_id` to `scope.tenantId` inside the answer transaction before `verifyScratchPadReceiptInDb`.
3. **Retention sweep (HW-DV1-2.4).** It runs across tenants. One transaction per session, setting `app.tenant_id` to that session's tenant. The candidate list comes from a `SECURITY DEFINER` function that returns `(id, tenant_id)` for expired submitted sessions only.
4. **Tests.** A DB test as the `app_runtime` role:
   - no context sees zero rows;
   - tenant A's context cannot read or write tenant B's pad;
   - every route test still passes with RLS forced.

## Risks

- A missed call site fails closed: empty reads, and an RLS violation on write. It never leaks across tenants. A reviewer can find the call sites with `grep -rn scratchPad services/*/src`.
- tutor-svc reads only the bucket (`scratchPadKArtifactStore`), never these tables. data-governance-svc already sets the context.

## Decision for the owner

Approve migration `NNNN_scratch_pad_rls.sql` as above, after code items 1 to 4 land and pass with RLS forced in the test database.
