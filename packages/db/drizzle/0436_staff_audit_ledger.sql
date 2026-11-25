-- All writers use the same protected schema and transaction. Deployment grants
-- individual services EXECUTE only, and grants the audit reader SELECT only.
CREATE TABLE IF NOT EXISTS public.staff_audit_ledger (
  chain_seq bigint PRIMARY KEY CHECK (chain_seq > 0),
  entry_ref uuid NOT NULL UNIQUE,
  envelope jsonb NOT NULL CHECK (jsonb_typeof(envelope) = 'object'),
  received_at text NOT NULL,
  prior_hash text NOT NULL CHECK (prior_hash ~ '^[0-9a-f]{64}$'),
  event_hash text NOT NULL CHECK (event_hash ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS staff_audit_producer_key
 ON public.staff_audit_ledger ((envelope->>'producerId'),(envelope->>'eventId'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS staff_audit_scope_time
 ON public.staff_audit_ledger ((envelope->>'scopeRef'),chain_seq DESC);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_staff_audit_no_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
 RAISE EXCEPTION 'Staff audit ledger is append-only' USING ERRCODE = '55000';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS staff_audit_no_mutation ON public.staff_audit_ledger;
--> statement-breakpoint
CREATE TRIGGER staff_audit_no_mutation BEFORE UPDATE OR DELETE OR TRUNCATE
 ON public.staff_audit_ledger FOR EACH STATEMENT EXECUTE FUNCTION public.aivo_staff_audit_no_mutation();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_staff_audit_hash(seq bigint, ref uuid, body jsonb, received text, prev text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path = pg_catalog AS $$
 SELECT encode(sha256(convert_to(jsonb_build_array('aivo.staff.audit.v1', seq, ref, body, received, prev)::text,'UTF8')),'hex')
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_append_staff_audit(body jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
 required_fields CONSTANT text[] := ARRAY['producerId','eventId','occurredAt','requestId','actorRef','activeRole','resourceType','resourceRef','scopeRef','action','outcome','reasonCode','sourceContext','policyVersion','retentionClass'];
 optional_fields CONSTANT text[] := ARRAY['assignmentRef','epoch','tenantId','correlationId','operationId','delegatedRef','subjectRef','purposeCode','evidenceRef','approvalRef','stepUpRef','changeDigest','holdClass','networkRef'];
 field text;
 item record;
 row_event public.staff_audit_ledger%ROWTYPE;
 is_duplicate boolean;
BEGIN
 IF body IS NULL OR jsonb_typeof(body) <> 'object' OR octet_length(body::text) > 8192
    OR NOT (body ?& required_fields) OR (body - required_fields - optional_fields) <> '{}'::jsonb THEN
   RAISE EXCEPTION 'Invalid staff audit envelope' USING ERRCODE = '22023';
 END IF;
 FOR item IN SELECT key,value FROM jsonb_each(body) LOOP
   field := body->>item.key;
   IF item.key = 'epoch' THEN
     IF jsonb_typeof(item.value) <> 'number' OR field !~ '^(0|[1-9][0-9]{0,15})$' THEN
       RAISE EXCEPTION 'Invalid assignment epoch' USING ERRCODE = '22023';
     END IF;
   ELSIF jsonb_typeof(item.value) <> 'string' OR field !~ '^[A-Za-z0-9_.:/-]{1,160}$' THEN
     RAISE EXCEPTION 'Audit envelope requires bounded codes or opaque references' USING ERRCODE = '22023';
   END IF;
 END LOOP;
 IF body->>'outcome' NOT IN ('allowed','denied','failed')
   OR (body ? 'changeDigest' AND (body->>'changeDigest') !~ '^[0-9a-f]{64}$')
   OR (body->>'occurredAt') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?Z$' THEN
   RAISE EXCEPTION 'Invalid staff audit outcome, digest or event time' USING ERRCODE = '22023';
 END IF;
 PERFORM (body->>'occurredAt')::timestamptz;
 -- Transaction-scoped global append lock also covers an empty ledger. Never
 -- partition the lock by producer, tenant or request time on this single chain.
 PERFORM pg_advisory_xact_lock(1095321167, 436);
 SELECT * INTO row_event FROM public.staff_audit_ledger
   WHERE envelope->>'producerId'=body->>'producerId' AND envelope->>'eventId'=body->>'eventId';
 is_duplicate := FOUND;
 IF is_duplicate THEN
   IF row_event.envelope <> body THEN
     RAISE EXCEPTION 'Audit event key reused with different content' USING ERRCODE = '23505';
   END IF;
 ELSE
   SELECT chain_seq+1,event_hash INTO row_event.chain_seq,row_event.prior_hash
     FROM public.staff_audit_ledger ORDER BY chain_seq DESC LIMIT 1;
   row_event.chain_seq := coalesce(row_event.chain_seq,1);
   row_event.prior_hash := coalesce(row_event.prior_hash,repeat('0',64));
   row_event.entry_ref := gen_random_uuid();
   row_event.received_at := to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
   row_event.envelope := body;
   row_event.event_hash := public.aivo_staff_audit_hash(row_event.chain_seq,row_event.entry_ref,body,row_event.received_at,row_event.prior_hash);
   INSERT INTO public.staff_audit_ledger VALUES (row_event.*);
 END IF;
 RETURN jsonb_build_object('eventId',row_event.entry_ref,'sequence',row_event.chain_seq::text,'priorHash',row_event.prior_hash,
    'eventHash',row_event.event_hash,'receivedAt',row_event.received_at,'duplicate',is_duplicate);
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_verify_staff_audit() RETURNS TABLE(first_bad_sequence bigint)
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
 WITH chain AS (
  SELECT e.*,lag(event_hash,1,repeat('0',64)) OVER (ORDER BY chain_seq) AS expected_parent,
   row_number() OVER (ORDER BY chain_seq) AS expected_seq FROM public.staff_audit_ledger e
 ) SELECT chain_seq FROM chain WHERE chain_seq <> expected_seq OR prior_hash <> expected_parent
  OR event_hash <> public.aivo_staff_audit_hash(chain_seq,entry_ref,envelope,received_at,prior_hash)
  ORDER BY chain_seq LIMIT 1
$$;
--> statement-breakpoint
REVOKE ALL ON public.staff_audit_ledger FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_append_staff_audit(jsonb) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_verify_staff_audit() FROM PUBLIC;
--> statement-breakpoint
-- Allowing an assignment to a scope key alone cannot extend the evidence window.
-- Provision the signed mandate via a reviewed data-owner grant. Revocation locks
-- the same row that the evidence reader locks. No catch-all mandate is seeded.
CREATE TABLE IF NOT EXISTS public.staff_audit_mandates (
 mandate_key text PRIMARY KEY,
 assignment_id uuid NOT NULL,
 evidence_scope text NOT NULL,
 period_start timestamptz NOT NULL,
 period_end timestamptz NOT NULL CHECK (period_end > period_start),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
 decision_ref text NOT NULL,
 revoked_at timestamptz
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.staff_audit_checkpoints (
 checkpoint_ref uuid PRIMARY KEY,
 chain_seq bigint NOT NULL UNIQUE REFERENCES public.staff_audit_ledger(chain_seq),
 event_hash text NOT NULL CHECK (event_hash ~ '^[0-9a-f]{64}$'),
 immutable_version_ref text NOT NULL,
 verified_at timestamptz NOT NULL
);
--> statement-breakpoint
DROP TRIGGER IF EXISTS staff_checkpoint_no_mutation ON public.staff_audit_checkpoints;
--> statement-breakpoint
CREATE TRIGGER staff_checkpoint_no_mutation BEFORE UPDATE OR DELETE OR TRUNCATE ON public.staff_audit_checkpoints FOR EACH STATEMENT EXECUTE FUNCTION public.aivo_staff_audit_no_mutation();
--> statement-breakpoint
REVOKE ALL ON public.staff_audit_checkpoints,public.staff_audit_mandates FROM PUBLIC;
