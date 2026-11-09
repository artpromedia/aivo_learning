-- N6: registry-backed admission shared by all gateway replicas. No raw child/tenant identifiers.
CREATE TABLE "model_serving_capacity_pools" (
  "id" text PRIMARY KEY,
  "policy" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "model_serving_capacity_requests" (
  "id" uuid PRIMARY KEY,
  "pool_id" text NOT NULL REFERENCES "model_serving_capacity_pools"("id"),
  "tenant_boundary" text NOT NULL,
  "workload_class" text NOT NULL CHECK ("workload_class" IN ('interactive','background')),
  "state" text NOT NULL DEFAULT 'queued' CHECK ("state" IN ('queued','active','released','expired')),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "deadline_at" timestamptz NOT NULL,
  "active_at" timestamptz,
  "lease_until" timestamptz
);
--> statement-breakpoint
CREATE INDEX "model_serving_capacity_pool_state_idx" ON "model_serving_capacity_requests" ("pool_id", "state", "tenant_boundary");
--> statement-breakpoint
CREATE FUNCTION aivo_capacity_enter(p_id uuid, p_pool text, p_tenant text, p_class text, p_policy jsonb, p_wait_seconds double precision)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE selected_id uuid; current_state text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('aivo-capacity/' || p_pool, 0));
  INSERT INTO model_serving_capacity_pools(id,policy) VALUES(p_pool,p_policy) ON CONFLICT DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM model_serving_capacity_pools WHERE id=p_pool AND policy=p_policy) THEN
    RETURN 'policy_mismatch';
  END IF;
  UPDATE model_serving_capacity_requests SET state='expired'
    WHERE pool_id=p_pool AND ((state='queued' AND deadline_at<=clock_timestamp()) OR (state='active' AND lease_until<=clock_timestamp()));
  DELETE FROM model_serving_capacity_requests WHERE pool_id=p_pool AND state IN ('released','expired') AND created_at<clock_timestamp()-interval '1 hour';
  SELECT state INTO current_state FROM model_serving_capacity_requests WHERE id=p_id AND pool_id=p_pool AND tenant_boundary=p_tenant AND workload_class=p_class;
  IF current_state='active' THEN RETURN 'active'; END IF;
  IF current_state IN ('released','expired') THEN RETURN 'expired'; END IF;
  IF current_state IS NULL THEN
    IF (SELECT count(*) FROM model_serving_capacity_requests WHERE pool_id=p_pool AND state='queued') >= (p_policy->>'max_queued')::integer THEN RETURN 'queue_full'; END IF;
    IF (SELECT count(*) FROM model_serving_capacity_requests WHERE pool_id=p_pool AND tenant_boundary=p_tenant AND state='queued') >= (p_policy->>'tenant_queued')::integer THEN RETURN 'tenant_queue_full'; END IF;
    INSERT INTO model_serving_capacity_requests(id,pool_id,tenant_boundary,workload_class,deadline_at)
      VALUES(p_id,p_pool,p_tenant,p_class,clock_timestamp()+make_interval(secs=>p_wait_seconds)) ON CONFLICT DO NOTHING;
  END IF;
  IF (SELECT count(*) FROM model_serving_capacity_requests WHERE pool_id=p_pool AND state='active') >= (p_policy->>'pool_slots')::integer THEN RETURN 'queued'; END IF;
  -- Least-recently-served eligible tenant, then oldest request. A noisy tenant
  -- at its ceiling never blocks another tenant's first eligible request.
  SELECT q.id INTO selected_id FROM model_serving_capacity_requests q
    WHERE q.pool_id=p_pool AND q.state='queued' AND q.deadline_at>clock_timestamp()
      AND (SELECT count(*) FROM model_serving_capacity_requests a WHERE a.pool_id=p_pool AND a.state='active' AND a.tenant_boundary=q.tenant_boundary) < (p_policy->>'tenant_slots')::integer
      AND (q.workload_class='interactive' OR (SELECT count(*) FROM model_serving_capacity_requests a WHERE a.pool_id=p_pool AND a.state='active' AND a.workload_class='background') < (p_policy->>'background_slots')::integer)
    ORDER BY coalesce((SELECT max(h.active_at) FROM model_serving_capacity_requests h WHERE h.pool_id=p_pool AND h.tenant_boundary=q.tenant_boundary),'epoch'::timestamptz), q.created_at, q.id LIMIT 1;
  IF selected_id=p_id THEN
    UPDATE model_serving_capacity_requests SET state='active', active_at=clock_timestamp(), lease_until=clock_timestamp()+make_interval(secs=>(p_policy->>'lease_seconds')::double precision) WHERE id=p_id;
    RETURN 'active';
  END IF;
  RETURN 'queued';
END;
$$;
