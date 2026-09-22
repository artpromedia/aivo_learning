-- C10 (fix round 3) — reconcile the claims table with the PRE-C10 idempotency ledger.
--
-- Before 0063 the durable consumer path was check-then-handle on
-- `event_consumer_offsets`; every (consumer, event) processed before that
-- migration has an offset row and NO `event_consumer_claims` row. The claim
-- protocol now consults the offsets ledger first (events/durable.ts), so this
-- backfill is belt-and-braces: it gives every legacy offset a `processed`
-- claim (attempts 0, empty claim_token — the shape only a backfill produces)
-- so operator/diagnostic views (listClaimsForEvent) and the recovery sweeps
-- see one consistent ledger. The envelope is rebuilt from the tenant's own
-- event_log row where it still exists, else '{}' (a processed claim is never
-- re-run from its envelope). Existing claim rows are never touched.
INSERT INTO "event_consumer_claims"
  ("id", "tenant_id", "consumer_id", "event_id", "event_type", "status", "attempts", "claim_token",
   "claimed_at", "lease_expires_at", "last_error", "envelope", "created_at", "updated_at")
SELECT
  gen_random_uuid()::text,
  o."tenant_id",
  o."consumer_id",
  o."event_id",
  o."event_type",
  'processed',
  0,
  '',
  o."processed_at",
  o."processed_at",
  '',
  COALESCE(
    (SELECT jsonb_build_object(
        'id', e."id",
        'type', e."type",
        'tenantId', e."tenant_id",
        'subjectId', e."subject_id",
        'source', e."source",
        'payload', e."payload",
        'occurredAt', to_char(e."occurred_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
      FROM "event_log" e
      WHERE e."id" = o."event_id" AND e."tenant_id" = o."tenant_id"
      LIMIT 1),
    '{}'::jsonb),
  o."processed_at",
  now()
FROM "event_consumer_offsets" o
ON CONFLICT ("consumer_id", "event_id") DO NOTHING;
