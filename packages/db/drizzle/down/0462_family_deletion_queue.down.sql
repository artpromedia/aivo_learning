-- Refuse to discard a running family workflow or an issued privacy receipt.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM family_deletion_subjects) OR EXISTS (SELECT 1 FROM family_deletion_objects)
    OR EXISTS (SELECT 1 FROM family_identity_erasure_receipts)
    OR EXISTS (SELECT 1 FROM account_deletion_requests
                WHERE learner_id IS NOT NULL OR billing_receipt IS NOT NULL OR receipt IS NOT NULL OR status='held')
 THEN RAISE EXCEPTION 'Active family deletion evidence must be preserved before rollback'; END IF;
END $$;
DROP FUNCTION family_object_erase_allowed(text,uuid,uuid);
DROP TABLE family_deletion_objects, family_identity_erasure_receipts, family_deletion_subjects;
DROP INDEX IF EXISTS account_deletion_sla_alert, account_deletion_due, account_deletion_open_account, account_deletion_open_learner;
ALTER TABLE account_deletion_requests DROP COLUMN learner_id,DROP COLUMN next_check_at,DROP COLUMN progress_code,
 DROP COLUMN billing_receipt,DROP COLUMN receipt,DROP COLUMN confirmation_email,DROP COLUMN sla_alerted_at,DROP COLUMN sla_overdue_alerted_at;
CREATE UNIQUE INDEX account_deletion_open_per_user_unique ON account_deletion_requests(user_id) WHERE status IN ('pending','processing');
ALTER TABLE account_deletion_requests ADD CONSTRAINT account_deletion_requests_user_id_users_id_fk
 FOREIGN KEY(user_id) REFERENCES users(id);
