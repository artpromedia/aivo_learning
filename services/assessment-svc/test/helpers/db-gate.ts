/**
 * The one gate every assessment-svc real-Postgres suite goes through — the
 * same contract as family-svc's, learning-svc's and integration-svc's
 * db-gate helpers.
 *
 * Two shapes exist in this service, and both keep their ordinary behaviour:
 *
 *   - `const SKIP = dbSuiteSkip();` with `{ skip: SKIP }` on the DB cases:
 *     the suites that read DATABASE_URL only (createDb(process.env.
 *     DATABASE_URL!) / provisionTestDatabase());
 *   - `const URL = dbSuiteDatabaseUrl() ?? ""; const SKIP = !URL;`: the
 *     suites that accept AIVO_TEST_DATABASE_URL before DATABASE_URL.
 *
 * Ordinary development runs without a database skip them (the repo's
 * skip-clean convention). The CI DB-certification leg
 * `db-certification-assessment` (scripts/ci/db-certification.mjs, manifest
 * service `assessment-svc`) sets AIVO_REQUIRE_DB_CERTIFICATION=1 and
 * certifies the database named by DATABASE_URL — the one it checked for a
 * complete packages/db journal, with the reviewed v2 bank imported. There a
 * missing database FAILS the suite at load instead of skipping it, and a
 * suite may not quietly run against a DIFFERENT database than the certified
 * one (an AIVO_TEST_DATABASE_URL that disagrees with DATABASE_URL). Before
 * that leg no CI job gave these suites a database: verify-test ran them
 * without one (136 cases skipped) and a 401-vs-410 regression in
 * official-evidence-materializer stayed red for a month unseen.
 *
 * Lives under test/helpers/, outside the `test/*.test.ts` glob the package's
 * test script runs.
 */
export const DB_CERTIFICATION_REQUIRED = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";

function certificationDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres assessment-svc suite must execute in the certification run, not skip",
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
 * For `{ skip: SKIP }` suites on DATABASE_URL: `true` (skip) in an ordinary
 * run without a database, `false` with one; THROWS under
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

/**
 * A prerequisite the suite discovered at run time on its database (e.g. the
 * winning approved bank cannot serve every onboarding grade band). Ordinary
 * runs return the reason so the caller can `t.skip(reason)` loudly; the
 * certification run throws it as a failure instead — the leg imports the
 * reviewed v2 bank, so its absence is a broken run, not a topology.
 */
export function prerequisiteSkipOrFail(reason: string | null): string | null {
  if (reason && DB_CERTIFICATION_REQUIRED) {
    throw new Error(`AIVO_REQUIRE_DB_CERTIFICATION=1: required prerequisite missing — ${reason}`);
  }
  return reason;
}
