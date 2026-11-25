DO $$ BEGIN
 LOCK TABLE comms_marketing_shared_mailboxes,comms_marketing_delivery_claims,staff_marketing_delivery_jobs,comms_marketing_endpoint_keys,comms_marketing_verified_addresses IN ACCESS EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM comms_marketing_shared_mailboxes) OR EXISTS(SELECT 1 FROM comms_marketing_delivery_claims) OR EXISTS(SELECT 1 FROM staff_marketing_delivery_jobs)
 OR EXISTS(SELECT 1 FROM comms_marketing_endpoint_keys) OR EXISTS(SELECT 1 FROM comms_marketing_verified_addresses)
 THEN RAISE EXCEPTION 'Marketing delivery custody exists. Retain history and roll forward.'; END IF;
 DROP TRIGGER comms_marketing_lock_suppression ON email_suppressions;
 DROP FUNCTION comms_marketing_suppression_lock();
 DROP TRIGGER comms_marketing_detect_shared ON comms_marketing_verified_addresses;
 DROP FUNCTION comms_marketing_resolve_mailbox_collision();
 DROP TABLE comms_marketing_shared_mailboxes;
 DROP FUNCTION comms_marketing_lock_shared_mailbox();
 DROP TABLE comms_marketing_delivery_claims,staff_marketing_delivery_jobs,comms_marketing_endpoint_keys,comms_marketing_verified_addresses;
 DROP FUNCTION comms_marketing_retire_only();
 DROP VIEW staff_marketing_review_intents;
END $$;
