/**
 * Table locks for the safety-record migration round trips.
 *
 * The safety suites run in parallel against one database. A round trip runs a
 * down file and an up file, which alter or drop tables other suites are
 * writing to at the same moment. Those suites take their locks in whatever
 * order their statements need, so a round trip that waits for one table while
 * holding another can deadlock with them, and Postgres then kills one side
 * (seen on 2026-12-07: the 0510 round trip against a destruction in another
 * suite, and the 0498 round trip against another suite's cleanup).
 *
 * `lockSafetyTablesForRoundTrip` takes every table the safety down and up
 * files touch, in ACCESS EXCLUSIVE mode, before the round trip starts. It
 * never waits while holding a lock: each attempt asks for all of them with
 * NOWAIT inside a savepoint; if any is busy (55P03), the savepoint rolls back,
 * which releases what it took, and it tries again shortly. Once it returns,
 * the round trip holds the tables until its transaction ends, other suites
 * wait for it, and two round trips never run at once.
 */
import type postgres from "postgres";

const SAFETY_TABLES = [
  "tenants",
  "users",
  "schools",
  "learners",
  "learner_adult_alerts",
  "school_safeguarding_contacts",
  "safety_record_destructions",
  "safety_record_subjects",
  "safety_record_decision_targets",
  "safety_record_keep_decisions",
] as const;

export async function lockSafetyTablesForRoundTrip(tx: postgres.TransactionSql, timeoutMs = 120_000): Promise<void> {
  const present = await tx<{ name: string }[]>`
    SELECT t AS name FROM unnest(${SAFETY_TABLES as unknown as string[]}::text[]) WITH ORDINALITY AS u(t, n)
     WHERE to_regclass('public.' || t) IS NOT NULL ORDER BY n`;
  const statement = `LOCK TABLE ${present.map((r) => `public."${r.name}"`).join(", ")} IN ACCESS EXCLUSIVE MODE NOWAIT`;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      await tx.savepoint((sp) => sp.unsafe(statement));
      return;
    } catch (error) {
      if ((error as { code?: string }).code !== "55P03" || Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 80));
    }
  }
}
