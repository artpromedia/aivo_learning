-- B3. Private, scoped to the authenticated staff assignment. No shared views,
-- arbitrary labels, free text, search terms, access credentials or URLs.
-- Rollback: disable the service gate first. Preserve private rows and receipts
-- behind RLS for the retention owner. The down file intentionally drops nothing.
CREATE TABLE operator_views (
  environment text NOT NULL, operator_id uuid NOT NULL, assignment_id uuid NOT NULL,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  surface text NOT NULL CHECK (surface = 'tenants'),
  label text NOT NULL CHECK (label IN ('newest','oldest')),
  direction text NOT NULL CHECK (direction IN ('asc','desc')),
  page_size integer NOT NULL CHECK (page_size IN (25,50,100)),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()),
  UNIQUE (environment,operator_id,assignment_id,surface,label),
  CHECK ((label='newest')=(direction='desc'))
);
--> statement-breakpoint
CREATE INDEX operator_views_page ON operator_views
  (environment,operator_id,assignment_id,surface,updated_at DESC,id DESC);
--> statement-breakpoint
CREATE TABLE operator_preferences (
  environment text NOT NULL, operator_id uuid NOT NULL, assignment_id uuid NOT NULL,
  density text NOT NULL CHECK (density IN ('dense','comfortable')),
  track_recent boolean NOT NULL DEFAULT false,
  revision integer NOT NULL CHECK (revision > 0),
  PRIMARY KEY (environment,operator_id,assignment_id)
);
--> statement-breakpoint
CREATE TABLE operator_record_refs (
  environment text NOT NULL, operator_id uuid NOT NULL, assignment_id uuid NOT NULL,
  list text NOT NULL CHECK (list IN ('pins','recents')),
  kind text NOT NULL CHECK (kind='tenant'),
  ref uuid NOT NULL,
  touched_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (environment,operator_id,assignment_id,list,kind,ref)
);
--> statement-breakpoint
CREATE INDEX operator_record_refs_latest ON operator_record_refs
  (environment,operator_id,assignment_id,list,touched_at DESC,ref DESC);
--> statement-breakpoint
-- One immutable commit record per key. Only digests and the typed receipt
-- survive. Neither a personal view definition nor an idempotency key is copied.
CREATE TABLE operator_workspace_receipts (
  environment text NOT NULL, operator_id uuid NOT NULL, assignment_id uuid NOT NULL,
  key_hash text NOT NULL CHECK(length(key_hash)=64), request_hash text NOT NULL CHECK(length(request_hash)=64),
  operation_id uuid UNIQUE NOT NULL, evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object'),
  PRIMARY KEY(environment,operator_id,assignment_id,key_hash)
);
--> statement-breakpoint
DO $b3$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['operator_views','operator_preferences','operator_record_refs','operator_workspace_receipts'] LOOP
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC',rel);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
    EXECUTE format($policy$
      CREATE POLICY private_workspace ON %I
      USING (environment = current_setting('aivo.workspace_env',true)
        AND operator_id::text = current_setting('aivo.workspace_actor',true)
        AND assignment_id::text = current_setting('aivo.workspace_assignment',true))
      WITH CHECK (environment = current_setting('aivo.workspace_env',true)
        AND operator_id::text = current_setting('aivo.workspace_actor',true)
        AND assignment_id::text = current_setting('aivo.workspace_assignment',true))
    $policy$,rel);
  END LOOP;
END $b3$;
