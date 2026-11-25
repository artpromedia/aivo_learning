-- These governance records are maintained by independently authorized consent,
-- campaign and destination owners. No rights or contacts are seeded or inferred.
CREATE TABLE staff_marketing_campaigns (
  id uuid PRIMARY KEY,
  scope_key text NOT NULL CHECK (scope_key ~ '^[A-Za-z0-9_.:/-]{1,120}$'),
  purpose text NOT NULL CHECK (purpose ~ '^[a-z][a-z0-9_-]{0,63}$'),
  channel text NOT NULL CHECK (channel='email'),
  region text NOT NULL CHECK (region ~ '^[a-zA-Z0-9_-]{1,48}$'),
  active boolean NOT NULL DEFAULT false,
  valid_until timestamptz NOT NULL,
  authority_ref uuid NOT NULL,
  version bigint NOT NULL DEFAULT 1 CHECK (version>0)
);
--> statement-breakpoint
CREATE TABLE staff_marketing_endpoints (
  id uuid PRIMARY KEY,
  scope_key text NOT NULL CHECK(scope_key ~ '^[A-Za-z0-9_.:/-]{1,120}$'),
  purpose text NOT NULL CHECK(purpose ~ '^[a-z][a-z0-9_-]{0,63}$'),
  channel text NOT NULL CHECK(channel='email'),
  region text NOT NULL CHECK(region ~ '^[a-zA-Z0-9_-]{1,48}$'),
  key_ref uuid NOT NULL, authority_ref uuid NOT NULL,
  active boolean NOT NULL DEFAULT false, valid_until timestamptz NOT NULL,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0)
);
--> statement-breakpoint
-- One row per current decision, including withdrawals. Direct-to-consumer adult
-- marketing opt-in and purpose-specific processing authority are separate facts.
-- Addresses live only in comms. A handle identifies one verified exclusive endpoint.
CREATE TABLE staff_marketing_consents (
  id uuid PRIMARY KEY, adult_ref uuid NOT NULL, scope_key text NOT NULL,
  purpose text NOT NULL, channel text NOT NULL CHECK(channel='email'), region text NOT NULL,
  contact_handle uuid NOT NULL, policy_version text NOT NULL CHECK(policy_version ~ '^[A-Za-z0-9_.-]{1,64}$'),
  provenance text NOT NULL CHECK(provenance IN ('consumer_marketing','school','family_membership','unknown')),
  verified_adult boolean NOT NULL DEFAULT false, affirmative boolean NOT NULL DEFAULT false,
  contractual_permission boolean NOT NULL DEFAULT false, exclusive_contact boolean NOT NULL DEFAULT false,
  consent_at timestamptz NOT NULL, valid_until timestamptz NOT NULL, withdrawn_at timestamptz,
  evidence_ref uuid NOT NULL, authority_ref uuid NOT NULL,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  UNIQUE(adult_ref,scope_key,purpose,channel,region)
);
--> statement-breakpoint
CREATE INDEX staff_marketing_consent_audience
 ON staff_marketing_consents(scope_key,purpose,channel,region,id);
--> statement-breakpoint
CREATE FUNCTION staff_marketing_advance_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'Evidence identity is immutable'; END IF;
 NEW.version:=OLD.version+1;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER staff_marketing_campaign_revision BEFORE UPDATE ON staff_marketing_campaigns
 FOR EACH ROW EXECUTE FUNCTION staff_marketing_advance_version();
--> statement-breakpoint
CREATE TRIGGER staff_marketing_endpoint_revision BEFORE UPDATE ON staff_marketing_endpoints
 FOR EACH ROW EXECUTE FUNCTION staff_marketing_advance_version();
--> statement-breakpoint
CREATE TRIGGER staff_marketing_consent_revision BEFORE UPDATE ON staff_marketing_consents
 FOR EACH ROW EXECUTE FUNCTION staff_marketing_advance_version();
--> statement-breakpoint
CREATE FUNCTION staff_marketing_block_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable evidence: append a decision or record withdrawal' USING ERRCODE='55000'; END $$;
--> statement-breakpoint
-- Keep the monotonically versioned head, including withdrawal. Re-insertion
-- under a previous ref/version must never make an old snapshot eligible again.
CREATE TRIGGER staff_marketing_keep_campaign BEFORE DELETE OR TRUNCATE ON staff_marketing_campaigns FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
CREATE TRIGGER staff_marketing_keep_endpoint BEFORE DELETE OR TRUNCATE ON staff_marketing_endpoints FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
CREATE TRIGGER staff_marketing_keep_consent BEFORE DELETE OR TRUNCATE ON staff_marketing_consents FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
-- Preserve consent decision evidence without retaining recipient addresses.
CREATE TABLE staff_marketing_consent_history (
  consent_ref uuid NOT NULL, version bigint NOT NULL, decision jsonb NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(consent_ref,version)
);
--> statement-breakpoint
-- A second claim against an existing contact must commit the hold, not
-- reject the new row and leave the first adult eligible. Holds apply to all
-- purposes for this canonical handle within the same authorized scope.
CREATE TABLE staff_marketing_handle_authority (
  scope_key text NOT NULL, contact_handle uuid NOT NULL, first_adult_ref uuid NOT NULL,
  shared_at timestamptz, conflict_evidence_ref uuid,
  PRIMARY KEY(scope_key,contact_handle),
  CHECK((shared_at IS NULL)=(conflict_evidence_ref IS NULL))
);
--> statement-breakpoint
CREATE FUNCTION staff_marketing_record_consent() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.staff_marketing_handle_authority AS h(scope_key,contact_handle,first_adult_ref,shared_at,conflict_evidence_ref)
 VALUES(NEW.scope_key,NEW.contact_handle,NEW.adult_ref,CASE WHEN NOT NEW.exclusive_contact THEN clock_timestamp() END,
    CASE WHEN NOT NEW.exclusive_contact THEN NEW.evidence_ref END)
 ON CONFLICT(scope_key,contact_handle) DO UPDATE SET
   shared_at=coalesce(h.shared_at,CASE WHEN h.first_adult_ref<>NEW.adult_ref OR NOT NEW.exclusive_contact THEN clock_timestamp() END),
   conflict_evidence_ref=coalesce(h.conflict_evidence_ref,CASE WHEN h.first_adult_ref<>NEW.adult_ref OR NOT NEW.exclusive_contact THEN NEW.evidence_ref END);
 INSERT INTO public.staff_marketing_consent_history(consent_ref,version,decision)
 VALUES (NEW.id,NEW.version,to_jsonb(NEW)-'contact_handle'-'adult_ref');
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER staff_marketing_record_consent AFTER INSERT OR UPDATE ON staff_marketing_consents
 FOR EACH ROW EXECUTE FUNCTION staff_marketing_record_consent();
--> statement-breakpoint
CREATE TRIGGER staff_marketing_history_seal BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_marketing_consent_history FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
CREATE TABLE staff_marketing_snapshots (
  id uuid PRIMARY KEY, maker_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  campaign_ref uuid NOT NULL REFERENCES staff_marketing_campaigns(id), campaign_version bigint NOT NULL,
  scope_key text NOT NULL, purpose text NOT NULL, channel text NOT NULL CHECK(channel='email'), region text NOT NULL,
  endpoint_ref uuid NOT NULL REFERENCES staff_marketing_endpoints(id), endpoint_version bigint NOT NULL,
  format text NOT NULL CHECK(format IN ('csv','pdf')), fields text[] NOT NULL CHECK(fields=ARRAY['emailAddress']::text[]),
  window_start date NOT NULL, window_end date NOT NULL CHECK(window_end>window_start),
  action_id uuid UNIQUE NOT NULL REFERENCES workforce_actions(id), action_hash text NOT NULL CHECK(action_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
  request_key uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
  member_manifest jsonb NOT NULL CHECK(jsonb_typeof(member_manifest)='array'),
  member_count integer NOT NULL CHECK(member_count BETWEEN 1 AND 5000 AND member_count=jsonb_array_length(member_manifest)),
  UNIQUE(maker_id,request_key)
);
--> statement-breakpoint
CREATE INDEX staff_marketing_open_review_lookup ON staff_marketing_snapshots(maker_id,request_hash,expires_at);
--> statement-breakpoint
CREATE TRIGGER staff_marketing_snapshot_seal BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_marketing_snapshots FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
--> statement-breakpoint
CREATE VIEW staff_marketing_members AS SELECT s.id AS snapshot_id, m.consent_ref, m.evidence_version
 FROM staff_marketing_snapshots s CROSS JOIN LATERAL jsonb_to_recordset(s.member_manifest) AS m(consent_ref uuid,evidence_version bigint);
--> statement-breakpoint
CREATE FUNCTION staff_marketing_eligible(c staff_marketing_consents, cutoff date, at_time timestamptz) RETURNS boolean
LANGUAGE plpgsql VOLATILE STRICT SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF c.provenance<>'consumer_marketing' OR NOT c.verified_adult OR NOT c.affirmative OR NOT c.contractual_permission
 OR NOT c.exclusive_contact OR c.withdrawn_at IS NOT NULL OR c.consent_at>at_time
 OR c.consent_at>=(cutoff::timestamp AT TIME ZONE 'UTC') OR c.valid_until<=at_time THEN RETURN false; END IF;
 -- Shared lock fences conflicting claims through finalization of this transaction.
 PERFORM 1 FROM public.staff_marketing_handle_authority h WHERE h.scope_key=c.scope_key
   AND h.contact_handle=c.contact_handle AND h.first_adult_ref=c.adult_ref AND h.shared_at IS NULL FOR SHARE OF h;
 RETURN FOUND;
END $$;
--> statement-breakpoint
-- Hold locks until review, release or delivery commits. New consent never adds
-- recipients to an earlier review. Changed evidence invalidates that entire review.
CREATE FUNCTION staff_marketing_validate_snapshot(snapshot uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE s public.staff_marketing_snapshots; c public.staff_marketing_consents; n int:=0; earliest timestamptz;
BEGIN
 SELECT * INTO s FROM public.staff_marketing_snapshots WHERE id=snapshot;
 IF NOT FOUND OR s.expires_at<=clock_timestamp() THEN RETURN false; END IF;
 earliest:=s.expires_at;
 SELECT least(earliest,p.valid_until,d.valid_until) INTO earliest FROM public.staff_marketing_campaigns p
 JOIN public.staff_marketing_endpoints d ON d.id=s.endpoint_ref
 WHERE p.id=s.campaign_ref AND p.version=s.campaign_version AND p.active AND d.version=s.endpoint_version AND d.active
 AND (p.scope_key,p.purpose,p.channel,p.region)=(s.scope_key,s.purpose,s.channel,s.region)
 AND (d.scope_key,d.purpose,d.channel,d.region)=(p.scope_key,p.purpose,p.channel,p.region) FOR SHARE OF p,d;
 IF NOT FOUND OR earliest<=clock_timestamp() THEN RETURN false; END IF;
 FOR c IN SELECT contact.* FROM public.staff_marketing_consents contact JOIN public.staff_marketing_members m
   ON m.consent_ref=contact.id AND m.evidence_version=contact.version
   WHERE m.snapshot_id=s.id ORDER BY contact.id FOR SHARE OF contact
 LOOP
   IF (c.scope_key,c.purpose,c.channel,c.region)<>(s.scope_key,s.purpose,s.channel,s.region)
     OR NOT public.staff_marketing_eligible(c,s.window_end,clock_timestamp()) THEN RETURN false; END IF;
   earliest:=least(earliest,c.valid_until);
   n:=n+1;
 END LOOP;
 RETURN n=s.member_count AND earliest>clock_timestamp();
END $$;

--> statement-breakpoint
-- The serving role may EXECUTE these routines without holding UPDATE on the
-- owner evidence tables (PostgreSQL otherwise requires it for row locks).
CREATE FUNCTION staff_marketing_campaign_selection(keys text[], ref uuid, wanted text, area text) RETURNS SETOF staff_marketing_campaigns
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT p.* FROM public.staff_marketing_campaigns p WHERE p.active AND p.valid_until>clock_timestamp()
 AND p.scope_key=ANY(keys) AND p.purpose=wanted AND p.channel='email' AND (ref IS NULL OR p.id=ref)
 AND (area IS NULL OR p.region=area) ORDER BY p.id LIMIT 2 FOR SHARE OF p
$$;
--> statement-breakpoint
CREATE FUNCTION staff_marketing_endpoint_selection(ref uuid, scopekey text, wanted text, how text, area text) RETURNS SETOF staff_marketing_endpoints
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT d.* FROM public.staff_marketing_endpoints d WHERE d.id=ref AND d.active AND d.valid_until>clock_timestamp()
 AND (d.scope_key,d.purpose,d.channel,d.region)=(scopekey,wanted,how,area) FOR SHARE OF d
$$;
--> statement-breakpoint
CREATE FUNCTION staff_marketing_consent_selection(scopekey text,wanted text,how text,area text,cutoff date,after_id uuid,take integer)
RETURNS TABLE(id uuid,adult_ref uuid,consent_at timestamptz,policy_version text,version bigint)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT c.id,c.adult_ref,c.consent_at,c.policy_version,c.version FROM public.staff_marketing_consents c
 WHERE (c.scope_key,c.purpose,c.channel,c.region)=(scopekey,wanted,how,area) AND (after_id IS NULL OR c.id>after_id)
 AND public.staff_marketing_eligible(c,cutoff,clock_timestamp()) ORDER BY c.id LIMIT least(greatest(take,0),5001) FOR SHARE OF c
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION staff_marketing_record_consent(),staff_marketing_validate_snapshot(uuid),
 staff_marketing_eligible(staff_marketing_consents,date,timestamptz),
 staff_marketing_campaign_selection(text[],uuid,text,text),staff_marketing_endpoint_selection(uuid,text,text,text,text),
 staff_marketing_consent_selection(text,text,text,text,date,uuid,integer) FROM PUBLIC;
--> statement-breakpoint
CREATE TABLE staff_marketing_consent_imports (
  issuer_ref uuid NOT NULL, scope_key text NOT NULL, sequence bigint NOT NULL CHECK(sequence>0),
  payload_hash text NOT NULL CHECK(payload_hash ~ '^[0-9a-f]{64}$'),
  count integer NOT NULL CHECK(count BETWEEN 1 AND 500),
  processed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(issuer_ref,scope_key,sequence)
);
--> statement-breakpoint
CREATE TRIGGER staff_marketing_import_seal BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_marketing_consent_imports FOR EACH STATEMENT EXECUTE FUNCTION staff_marketing_block_mutation();
