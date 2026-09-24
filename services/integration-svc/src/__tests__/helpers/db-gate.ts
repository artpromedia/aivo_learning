/**
 * The one gate every integration-svc real-Postgres suite goes through.
 *
 * Two shapes exist in this service, and both keep their ordinary behaviour:
 *
 *   - `describe.skipIf(dbSuiteSkip())`: the suites that read DATABASE_URL
 *     only (provisionTestDatabase / createDb(process.env.DATABASE_URL));
 *   - `const URL = dbSuiteDatabaseUrl() ?? ""`: the suites that accept
 *     AIVO_TEST_DATABASE_URL before DATABASE_URL.
 *
 * Ordinary development runs without a database skip them (the repo's
 * skip-clean convention). The CI DB-certification leg
 * `db-certification-integration` (scripts/ci/db-certification.mjs, manifest
 * service `integration-svc`) sets AIVO_REQUIRE_DB_CERTIFICATION=1 and
 * certifies the database named by DATABASE_URL — the one it checked for a
 * complete packages/db journal. There a missing database FAILS the suite at
 * collection instead of skipping it, and a suite may not quietly run against
 * a DIFFERENT database than the certified one (an AIVO_TEST_DATABASE_URL
 * that disagrees with DATABASE_URL). Before that leg these suites (LMS
 * classroom-sync readiness / convergence / item-learner authority / push
 * inbox, SIS import idempotency and crash recovery, the provider registry,
 * LTI persistence) only ran inside billing-integration, whose job
 * conclusion never showed which of them executed or skipped.
 */
export const DB_CERTIFICATION_REQUIRED = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";

function certificationDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres integration-svc suite must execute in the certification run, not skip",
    );
  }
  const testUrl = process.env.AIVO_TEST_DATABASE_URL;
  if (testUrl && testUrl !== url) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but AIVO_TEST_DATABASE_URL names a different database than DATABASE_URL — the certification run executes against the one database it certified (DATABASE_URL)",
    );
  }
  return url;
}

/**
 * For `describe.skipIf(...)` suites on DATABASE_URL: `true` (skip) in an
 * ordinary run without a database, `false` with one; THROWS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 without one.
 */
export function dbSuiteSkip(): boolean {
  if (DB_CERTIFICATION_REQUIRED) {
    certificationDatabaseUrl();
    return false;
  }
  return !process.env.DATABASE_URL;
}

/**
 * For suites that accept AIVO_TEST_DATABASE_URL before DATABASE_URL: the
 * database URL, or `undefined` (skip) in an ordinary run without one. Under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 it is always the certified DATABASE_URL,
 * and it THROWS when that is missing or AIVO_TEST_DATABASE_URL disagrees.
 */
export function dbSuiteDatabaseUrl(): string | undefined {
  if (DB_CERTIFICATION_REQUIRED) return certificationDatabaseUrl();
  return process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || undefined;
}
