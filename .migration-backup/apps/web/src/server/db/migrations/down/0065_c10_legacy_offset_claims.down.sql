-- Down migration for 0065_c10_legacy_offset_claims.
-- Removes exactly the claim rows the up migration (or the runtime heal in
-- events/durable.ts) synthesised from legacy offsets: status 'processed' with
-- attempts 0 and an empty claim_token is a shape a live worker never writes
-- (a real processed claim carries its token and attempts >= 1). The offsets
-- ledger — the durable record that the work happened — is untouched.
DELETE FROM "event_consumer_claims"
WHERE "status" = 'processed' AND "attempts" = 0 AND "claim_token" = '';
