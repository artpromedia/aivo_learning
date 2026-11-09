-- Exclusive, expiring ownership of the MUTABLE E2E fixture identities
-- (mobile E2E fixture lifecycle).
--
-- The Mobile E2E lanes run on many runners, two platforms and N shards. Job
-- serialization prevented concurrent WRITES but never reconverged state between
-- consumers — an Android subject selection was inherited by iOS — and it does
-- nothing for parallel shards of one platform. A lane now takes an EXCLUSIVE
-- lease on the identity it is about to mutate; across machines that is only
-- safe with one shared authority, which is this table.
--
-- ATOMICITY: `version` turns every write into a single-statement
-- compare-and-set — UPDATE ... SET version = version + 1 WHERE resource = $1
-- AND version = $2 (zero rows = the caller lost the race), and
-- INSERT ... ON CONFLICT DO NOTHING for a free slot. No read-then-write window.
--
-- Rows are written ONLY by the staging fixture-lease route
-- (family-svc /api/__test__/fixture-lease), which is registered only when
-- FAMILY_TEST_MODE=1 and NODE_ENV <> 'production' — in a production image the
-- table has no writer at all.

CREATE TABLE IF NOT EXISTS "e2e_fixture_leases" (
  -- Logical resource (e.g. subjects:learner.alpha) — never a raw identifier.
  "resource" varchar(128) PRIMARY KEY,
  -- ${repo}/${runId}/${attempt}#${lane}: unique per run, attempt and shard.
  "owner" varchar(256) NOT NULL,
  -- Random per-acquisition nonce; a renewal or takeover mints a new one.
  "lease_id" uuid NOT NULL,
  -- A lease minted under one tenant is never taken over by another tenant.
  "tenant_id" uuid NOT NULL,
  "acquired_at" timestamptz DEFAULT now() NOT NULL,
  -- Absolute expiry: a lane that dies never wedges the plane.
  "expires_at" timestamptz NOT NULL,
  -- Compare-and-set token: every accepted write increments it.
  "version" bigint DEFAULT 1 NOT NULL
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "e2e_fixture_leases_expires_idx"
  ON "e2e_fixture_leases" ("expires_at");
