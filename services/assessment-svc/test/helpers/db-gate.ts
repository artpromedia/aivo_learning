/**
 * The gate an assessment-svc real-Postgres suite goes through
 * (`const SKIP = dbSuiteSkip();` with `{ skip: SKIP }` on its DB cases) —
 * the same contract as family-svc's and learning-svc's db-gate helpers.
 *
 * Ordinary development runs (no DATABASE_URL) keep the repo's skip-clean
 * convention: the suite's DB cases skip.
 *
 * Under AIVO_REQUIRE_DB_CERTIFICATION=1 a missing database is not a reason to
 * skip — it is a broken certification run — so the suite FAILS at load with
 * the reason instead. assessment-svc has no DB-certification leg yet (tracked
 * with P07-infra); suites on this gate are ready for one and can never report
 * a green skip inside it.
 *
 * Lives under test/helpers/, outside the `test/*.test.ts` glob the package's
 * test script runs.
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
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres assessment-svc suite must execute in the certification run, not skip",
    );
  }
  return true;
}
