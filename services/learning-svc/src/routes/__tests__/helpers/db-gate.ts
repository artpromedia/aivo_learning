/**
 * The one gate every learning-svc real-Postgres suite goes through
 * (`const SKIP = dbSuiteSkip();` with `{ skip: SKIP }` on its DB cases).
 *
 * Ordinary development runs (no DATABASE_URL) keep the repo's skip-clean
 * convention: the suite's DB cases skip.
 *
 * The CI DB-certification leg `db-certification-learning`
 * (scripts/ci/db-certification.mjs, manifest service `learning-svc`) sets
 * AIVO_REQUIRE_DB_CERTIFICATION=1. There a missing database is not a reason
 * to skip — it is a broken certification run — so the suite FAILS at load
 * with the reason instead. Before that leg existed these suites (the P04
 * durable-completion and completion-reconciler proofs, the C04 concurrent
 * writer / attempt-key races, the C03 answer-key and receipt probes, the
 * Free-plan usage ledger) only ran inside billing-integration, whose job
 * conclusion never showed which of them executed or skipped.
 *
 * Lives under src/ (not tests/) so src/routes/__tests__ suites can import it
 * inside the package's tsc rootDir.
 */
export const DB_CERTIFICATION_REQUIRED = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";

/**
 * `true` when this suite's DB cases should skip (no DATABASE_URL, ordinary
 * run); `false` when the database is configured; THROWS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 without a database.
 */
export function dbSuiteSkip(): boolean {
  if (process.env.DATABASE_URL) return false;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres learning-svc suite must execute in the certification run, not skip",
    );
  }
  return true;
}
