import { sql } from "drizzle-orm";

/** Policies have platform-wide uniqueness. Keep the real constraint and API
 * locks, while rolling back each fixture's policy, cases, users and audit rows.
 * The shared transaction lock also makes parallel test-file execution safe.
 */
export async function withIsolatedAdjustmentPolicy(
  db: any,
  run: (tx: any) => Promise<void>,
): Promise<void> {
  const rollback = new Error("rollback_adjustment_policy_fixture");
  try {
    await db.transaction(async (tx: any) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('billing-adjustment-policy'))`,
      );
      await tx.execute(
        sql`UPDATE billing_adjustment_policies SET status='retired' WHERE status='active'`,
      );
      await run(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
