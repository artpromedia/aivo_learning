-- Self-service intake. Parent and learner requests coexist and siblings have independent grace periods.
ALTER TABLE account_deletion_requests
  ADD COLUMN IF NOT EXISTS learner_id uuid,
  ADD COLUMN IF NOT EXISTS next_check_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS progress_code text,
  ADD COLUMN IF NOT EXISTS billing_receipt jsonb,
  ADD COLUMN IF NOT EXISTS receipt text,
  ADD COLUMN IF NOT EXISTS confirmation_email text,
  ADD COLUMN IF NOT EXISTS sla_alerted_at timestamptz,
  ADD COLUMN IF NOT EXISTS sla_overdue_alerted_at timestamptz;
--> statement-breakpoint
-- The identity subscriber must be able to erase the user's login while the
-- non-PII request id, receipt and authenticated status remain available.
ALTER TABLE account_deletion_requests DROP CONSTRAINT IF EXISTS account_deletion_requests_user_id_users_id_fk;
--> statement-breakpoint
DROP INDEX IF EXISTS account_deletion_open_per_user_unique;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS account_deletion_open_account ON account_deletion_requests(tenant_id,user_id)
  WHERE scope='account' AND status IN ('pending','processing','held');
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS account_deletion_open_learner ON account_deletion_requests(tenant_id,learner_id)
  WHERE scope='learner' AND status IN ('pending','processing','held');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS account_deletion_due ON account_deletion_requests(next_check_at,requested_at)
  WHERE status IN ('pending','processing','held');
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS family_deletion_subjects (
  request_id uuid NOT NULL REFERENCES account_deletion_requests(id),
  subject_id uuid NOT NULL,
  subject_type text NOT NULL CHECK (subject_type IN ('user','learner')),
  district_id text,
  identity_authorized_until timestamptz,
  owner_receipts jsonb NOT NULL DEFAULT '[]'::jsonb,
  dsar_id uuid UNIQUE REFERENCES dsar_requests(id),
  disposition text NOT NULL DEFAULT 'erase' CHECK(disposition IN ('erase','school_retained','transferred')),
  PRIMARY KEY(request_id,subject_id,subject_type)
);
--> statement-breakpoint
-- A queued erase is not a receipt for physical bytes. Store only opaque task
-- IDs; the existing media worker marks a task deleted and the scratch worker
-- removes its task after the private store confirms deletion.
CREATE TABLE IF NOT EXISTS family_deletion_objects (
 dsar_id uuid NOT NULL REFERENCES dsar_requests(id), queue text NOT NULL CHECK(queue IN ('media','scratch')),
 task_id uuid NOT NULL, confirmed_at timestamptz, PRIMARY KEY(dsar_id,queue,task_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS account_deletion_sla_alert ON account_deletion_requests(requested_at)
 WHERE sla_alerted_at IS NULL AND status IN ('pending','processing','held');
--> statement-breakpoint
-- Final identity receipt survives loss of the internal HTTP response after commit.
CREATE TABLE IF NOT EXISTS family_identity_erasure_receipts (
 dsar_id uuid PRIMARY KEY REFERENCES dsar_requests(id), tenant_id uuid NOT NULL,
 subject_id uuid NOT NULL, counts jsonb NOT NULL, confirmed_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- Storage drains also check holds that arrived after a task was queued.
CREATE FUNCTION family_object_erase_allowed(kind text, task uuid, tenant uuid) RETURNS boolean
LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('privacy-hold:' || tenant::text,0));
 RETURN NOT EXISTS (
   SELECT 1 FROM family_deletion_objects o JOIN family_deletion_subjects s ON s.dsar_id=o.dsar_id
   JOIN account_deletion_requests q ON q.id=s.request_id
   LEFT JOIN learners l ON l.id=s.subject_id AND s.subject_type='learner'
   JOIN legal_holds h ON h.tenant_id=q.tenant_id AND h.released_at IS NULL AND (h.expires_at IS NULL OR h.expires_at>now())
   WHERE o.queue=kind AND o.task_id=task AND q.tenant_id=tenant AND
     ((h.scope_type='tenant' AND h.scope_id=tenant::text) OR
      (h.scope_type='learner' AND h.scope_id=s.subject_id::text) OR
      (h.scope_type='district' AND h.scope_id IN (s.district_id,l.district_id)))
 );
END $$;

--> statement-breakpoint
-- The 0353 cross-platform privacy fence also covers new subject-keyed tables.
CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON family_deletion_subjects
 FOR EACH ROW EXECUTE FUNCTION aivo_check_privacy_fence();
--> statement-breakpoint
CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON family_identity_erasure_receipts
 FOR EACH ROW EXECUTE FUNCTION aivo_check_privacy_fence();
