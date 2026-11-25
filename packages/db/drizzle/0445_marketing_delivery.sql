-- Positive contact and machine endpoint bindings are commissioned by the comms custodian.
-- No staff route provisions these bindings. Rotation of a key or address gets a new reference.
-- An identity reviewer can see the exact release terms, never the member manifest or addresses.
CREATE VIEW staff_marketing_review_intents AS
 SELECT id,maker_id,action_id,action_hash,scope_key,purpose,channel,region,campaign_ref,campaign_version,
   endpoint_ref,endpoint_version,fields,format,member_count,window_start,window_end,expires_at
 FROM staff_marketing_snapshots;
--> statement-breakpoint
REVOKE ALL ON staff_marketing_review_intents FROM PUBLIC;
--> statement-breakpoint
CREATE TABLE comms_marketing_endpoint_keys (
  key_ref uuid PRIMARY KEY,
  endpoint_ref uuid NOT NULL REFERENCES staff_marketing_endpoints(id),
  public_key_pem text NOT NULL CHECK (length(public_key_pem) BETWEEN 80 AND 1024 AND
    regexp_replace(public_key_pem,'[[:space:]]','','g') ~ '^-----BEGINPUBLICKEY-----MCowBQYDK2VwAyEA[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=-----ENDPUBLICKEY-----$'),
  attestation_ref uuid NOT NULL, active_from timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL CHECK (expires_at > active_from), revoked_at timestamptz
);
--> statement-breakpoint
-- One Ed25519 SPKI represents one destination custody chain, regardless of line endings.
CREATE UNIQUE INDEX comms_marketing_one_receiver_per_key ON comms_marketing_endpoint_keys
 ((regexp_replace(public_key_pem,'[[:space:]]','','g')));
--> statement-breakpoint
CREATE TABLE comms_marketing_verified_addresses (
  handle uuid PRIMARY KEY, adult_ref uuid NOT NULL, address text,
  attestation_ref uuid NOT NULL, verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  valid_until timestamptz NOT NULL CHECK (valid_until > verified_at), retired_at timestamptz,
  CHECK ((retired_at IS NULL AND address IS NOT NULL AND length(address) BETWEEN 3 AND 254
    AND address ~ '^[!-~]+$' AND address ~ '^[^@,;"<>[:space:]]+@[A-Za-z0-9.-]+$')
    OR (retired_at IS NOT NULL AND address IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX comms_marketing_exclusive_live_mailbox ON comms_marketing_verified_addresses(lower(address))
 WHERE retired_at IS NULL;
--> statement-breakpoint
CREATE FUNCTION comms_marketing_retire_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='comms_marketing_endpoint_keys' THEN
  IF (to_jsonb(NEW)-'revoked_at')=(to_jsonb(OLD)-'revoked_at') AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN RETURN NEW; END IF;
 ELSE
  IF (to_jsonb(NEW)-ARRAY['retired_at','address'])=(to_jsonb(OLD)-ARRAY['retired_at','address'])
    AND OLD.retired_at IS NULL AND NEW.retired_at IS NOT NULL AND NEW.address IS NULL THEN RETURN NEW; END IF;
 END IF;
 RAISE EXCEPTION 'Replace a changed marketing binding with a fresh reference' USING ERRCODE='55000';
END $$;
--> statement-breakpoint
CREATE TRIGGER comms_marketing_key_retire BEFORE UPDATE ON comms_marketing_endpoint_keys FOR EACH ROW EXECUTE FUNCTION comms_marketing_retire_only();
--> statement-breakpoint
CREATE TRIGGER comms_marketing_address_retire BEFORE UPDATE ON comms_marketing_verified_addresses FOR EACH ROW EXECUTE FUNCTION comms_marketing_retire_only();
--> statement-breakpoint
CREATE TRIGGER comms_marketing_keys_keep_ref BEFORE DELETE OR TRUNCATE ON comms_marketing_endpoint_keys FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
CREATE TRIGGER comms_marketing_addresses_keep_ref BEFORE DELETE OR TRUNCATE ON comms_marketing_verified_addresses FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
-- A comms custodian can explicitly record a shared/ambiguous mailbox using only its
-- normalized hash. Its prior bindings become unusable even if they reference separate adult IDs and handles.
CREATE TABLE comms_marketing_shared_mailboxes (
 address_hash text PRIMARY KEY CHECK(address_hash ~ '^[0-9a-f]{64}$'), evidence_ref uuid NOT NULL,
 detected_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE FUNCTION comms_marketing_lock_shared_mailbox() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.address_hash,4510)); RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER comms_marketing_shared_lock BEFORE INSERT ON comms_marketing_shared_mailboxes FOR EACH ROW EXECUTE FUNCTION comms_marketing_lock_shared_mailbox();
--> statement-breakpoint
CREATE TRIGGER comms_marketing_shared_hold BEFORE UPDATE OR DELETE OR TRUNCATE ON comms_marketing_shared_mailboxes FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
CREATE FUNCTION comms_marketing_resolve_mailbox_collision() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE mailbox_hash text; other public.comms_marketing_verified_addresses;
BEGIN
 IF NEW.retired_at IS NOT NULL OR NEW.address IS NULL THEN RETURN NEW; END IF;
 mailbox_hash:=encode(sha256(convert_to(lower(trim(NEW.address)),'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended(mailbox_hash,4510));
 SELECT * INTO other FROM public.comms_marketing_verified_addresses
   WHERE lower(address)=lower(NEW.address) AND retired_at IS NULL LIMIT 1 FOR UPDATE;
 IF FOUND AND other.adult_ref<>NEW.adult_ref THEN
   INSERT INTO public.comms_marketing_shared_mailboxes(address_hash,evidence_ref)
     VALUES(mailbox_hash,NEW.attestation_ref) ON CONFLICT DO NOTHING;
   UPDATE public.comms_marketing_verified_addresses SET address=NULL,retired_at=clock_timestamp() WHERE handle=other.handle;
 END IF;
 IF EXISTS (SELECT 1 FROM public.comms_marketing_shared_mailboxes WHERE address_hash=mailbox_hash) THEN
   -- Commit the conflict as an ineligible binding; an exception would roll back knowledge of the conflict.
   NEW.address:=NULL; NEW.retired_at:=clock_timestamp();
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER comms_marketing_detect_shared BEFORE INSERT ON comms_marketing_verified_addresses FOR EACH ROW EXECUTE FUNCTION comms_marketing_resolve_mailbox_collision();
--> statement-breakpoint
CREATE TABLE staff_marketing_delivery_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), snapshot_id uuid NOT NULL UNIQUE REFERENCES staff_marketing_snapshots(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE TABLE comms_marketing_delivery_claims (
 job_id uuid PRIMARY KEY REFERENCES staff_marketing_delivery_jobs(id), endpoint_ref uuid NOT NULL REFERENCES staff_marketing_endpoints(id),
 key_ref uuid NOT NULL REFERENCES comms_marketing_endpoint_keys(key_ref), nonce uuid NOT NULL,
 receipt_ref uuid NOT NULL UNIQUE, claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(key_ref,nonce)
);
--> statement-breakpoint
CREATE TRIGGER staff_marketing_jobs_sealed BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_marketing_delivery_jobs FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
CREATE TRIGGER comms_marketing_claims_sealed BEFORE UPDATE OR DELETE OR TRUNCATE ON comms_marketing_delivery_claims FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
-- Serialize a last-mile disclosure with a concurrent new unsubscribe for exactly the same mailbox.
-- All suppression writers (webhooks and one-click requests) pass through this trigger.
CREATE FUNCTION comms_marketing_suppression_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(OLD.address_hash,4510)); RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' AND NEW.address_hash IS DISTINCT FROM OLD.address_hash THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(least(NEW.address_hash,OLD.address_hash),4510));
   PERFORM pg_advisory_xact_lock(hashtextextended(greatest(NEW.address_hash,OLD.address_hash),4510));
 ELSE
   PERFORM pg_advisory_xact_lock(hashtextextended(NEW.address_hash,4510));
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER comms_marketing_lock_suppression BEFORE INSERT OR UPDATE OR DELETE ON email_suppressions FOR EACH ROW EXECUTE FUNCTION comms_marketing_suppression_lock();
--> statement-breakpoint
REVOKE ALL ON comms_marketing_shared_mailboxes,comms_marketing_verified_addresses,comms_marketing_endpoint_keys,staff_marketing_delivery_jobs,comms_marketing_delivery_claims FROM PUBLIC;
