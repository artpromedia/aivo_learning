import { bigint, index, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

/**
 * Exclusive, expiring ownership of the MUTABLE E2E fixture identities.
 *
 * WHY A TABLE: the Mobile E2E lanes run on many runners across two platforms
 * and N shards. Serializing the jobs prevented concurrent writes but never
 * reconverged state between consumers (an Android subject selection was
 * inherited by iOS), and it cannot help parallel shards at all. A lane now
 * takes an EXCLUSIVE lease on the identity it is about to mutate, and the only
 * way that is safe across machines is a single shared authority — this row.
 *
 * ATOMICITY: `version` makes every write a compare-and-set in ONE statement —
 * `UPDATE ... SET version = version + 1 WHERE resource = $1 AND version = $2`
 * (and `INSERT ... ON CONFLICT DO NOTHING` for a free slot). A caller whose
 * expected version has moved affects zero rows and loses the race; there is no
 * read-then-write window for two lanes to slip through.
 *
 * EXPIRY: `expires_at` is absolute. A lane that dies never wedges the plane —
 * the next acquirer takes the stale lease over (and records that it did).
 *
 * TENANCY: `tenant_id` is carried so a lease minted under one tenant can never
 * be taken over by another tenant's lane, expired or not.
 *
 * The rows are written exclusively by the staging fixture-lease route
 * (family-svc `/api/__test__/fixture-lease`), which exists only when
 * FAMILY_TEST_MODE=1 and NODE_ENV !== "production": in a production image the
 * table has no writer at all.
 */
export const e2eFixtureLeases = pgTable(
  "e2e_fixture_leases",
  {
    /** Logical resource, e.g. `subjects:learner.alpha`. Never a raw identifier. */
    resource: varchar("resource", { length: 128 }).primaryKey(),
    /** `${repo}/${runId}/${attempt}#${lane}` — unique per run, attempt and shard. */
    owner: varchar("owner", { length: 256 }).notNull(),
    /** Random per-acquisition nonce; a renewal or takeover always mints a new one. */
    leaseId: uuid("lease_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    acquiredAt: timestamp("acquired_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Compare-and-set token: every accepted write increments it. */
    version: bigint("version", { mode: "number" }).default(1).notNull(),
  },
  (t) => [index("e2e_fixture_leases_expires_idx").on(t.expiresAt)],
);
