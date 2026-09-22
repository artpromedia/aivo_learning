/**
 * The 0285 "dirty table" fixture (C07): a `sped_consents` row the
 * plan/learner FK would refuse, present while that FK is `NOT VALID` — the
 * migration's documented state on a production table with historical
 * violations, pending the hand-run quarantine. Every consumer of consent
 * rows is expected to hold in that window (activation gate, family
 * overview, exports, the recommendation saga), so several suites need it.
 *
 * Test files run concurrently against ONE scratch database, and two of
 * them dropping / re-adding the same constraint would trip over each other
 * (a `VALIDATE CONSTRAINT` in one file's cleanup fails on the other file's
 * legacy row; a second `DROP CONSTRAINT` finds nothing to drop). The whole
 * window is therefore serialized by a transaction-level advisory lock held
 * on one pool connection for its duration; the DDL itself is one short
 * transaction (drop → insert → re-add `NOT VALID`), so no other writer ever
 * sees the table unconstrained, and the cleanup deletes the row and
 * restores the VALIDATED constraint for every other suite.
 */
import { eq, sql } from "drizzle-orm";
import { spedConsents, type Database } from "@aivo/db";

/** Arbitrary, unique to this fixture; the same key in every file that uses it. */
const LEGACY_CONSENT_WINDOW_LOCK_KEY = 20260285;

export async function withLegacyForeignConsent<T>(
  db: Database,
  values: typeof spedConsents.$inferInsert,
  run: (legacyId: string) => Promise<T>,
): Promise<T> {
  const legacyId = values.id ?? crypto.randomUUID();

  let gateHeld!: () => void;
  const held = new Promise<void>((resolve) => (gateHeld = resolve));
  let releaseGate!: () => void;
  const released = new Promise<void>((resolve) => (releaseGate = resolve));
  const gate = db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${LEGACY_CONSENT_WINDOW_LOCK_KEY})`);
    gateHeld();
    await released;
  });
  await held;

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`ALTER TABLE "sped_consents" DROP CONSTRAINT "sped_consents_plan_learner_fk"`);
      await tx.insert(spedConsents).values({ ...values, id: legacyId });
      await tx.execute(
        sql`ALTER TABLE "sped_consents" ADD CONSTRAINT "sped_consents_plan_learner_fk" FOREIGN KEY ("plan_id", "learner_id") REFERENCES "sped_iep_plans"("id", "learner_id") NOT VALID`,
      );
    });
    try {
      return await run(legacyId);
    } finally {
      await db.delete(spedConsents).where(eq(spedConsents.id, legacyId));
      await db.execute(sql`ALTER TABLE "sped_consents" VALIDATE CONSTRAINT "sped_consents_plan_learner_fk"`);
    }
  } finally {
    releaseGate();
    await gate;
  }
}
