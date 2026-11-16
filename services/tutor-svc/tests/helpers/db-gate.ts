/**
 * The one gate every tutor-svc real-Postgres suite goes through — the same
 * contract as family-svc's, learning-svc's, integration-svc's and
 * assessment-svc's db-gate helpers.
 *
 * Three shapes exist in this service, and each keeps its ordinary behaviour:
 *
 *   - `const SKIP = dbSuiteSkip();` with `{ skip: SKIP }` on the DB cases
 *     (or `skip: dbSuiteSkip()` on the one describe that gates inline): the
 *     suites that read DATABASE_URL themselves (createDb(process.env.
 *     DATABASE_URL!) / provisionTestDatabase());
 *   - `const url = dbSuiteDatabaseUrl() ?? "";`: the suite that keeps the URL
 *     to decide a second, run-time prerequisite on it;
 *   - `const RUNTIME_URL = dbSuiteRuntimeUrl();` next to `dbSuiteSkip()`: the
 *     suite that mounts the routes on the non-bypassing `app_runtime` role
 *     (AIVO_C02_PG_RUNTIME_URL, a second connection to the SAME database).
 *
 * Ordinary development runs without a database skip them (the repo's
 * skip-clean convention). The CI DB-certification leg `db-certification-tutor`
 * (scripts/ci/db-certification.mjs, manifest service `tutor-svc`) sets
 * AIVO_REQUIRE_DB_CERTIFICATION=1. There a missing database — or, for the
 * runtime-role suite, a missing app_runtime login — is not a reason to skip:
 * it is a broken certification run, so the suite FAILS at load with the
 * reason instead. Before that leg these suites (every kindergarten lesson
 * route test, the C05 decision / fencing / ledger races, the homework
 * relationship and evidence suites, the Free-plan and add-on gates) ran only
 * inside `billing-integration-suites (tutor)`, whose job conclusion never
 * showed which of them executed or skipped — and the runtime-role suite
 * skipped in every CI job, because none set AIVO_C02_PG_RUNTIME_URL.
 *
 * Lives under tests/helpers/, outside the `tests/*.test.ts` glob the
 * package's test script runs.
 */
export const DB_CERTIFICATION_REQUIRED = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";

/** The env var naming the `app_runtime` connection the runtime-role suite mounts its routes on. */
export const RUNTIME_ROLE_URL_ENV = "AIVO_C02_PG_RUNTIME_URL";

/**
 * `true` when this suite's DB cases should skip (no DATABASE_URL, ordinary
 * run); `false` when the database is configured; THROWS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 without a database.
 */
export function dbSuiteSkip(): boolean {
  if (process.env.DATABASE_URL) return false;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres tutor-svc suite must execute in the certification run, not skip",
    );
  }
  return true;
}

/**
 * For a suite that keeps the URL: the database URL, or `undefined` (skip) in
 * an ordinary run without one; THROWS under AIVO_REQUIRE_DB_CERTIFICATION=1
 * without a database.
 */
export function dbSuiteDatabaseUrl(): string | undefined {
  return dbSuiteSkip() ? undefined : process.env.DATABASE_URL;
}

/**
 * For the suite that runs on the non-bypassing role: the `app_runtime`
 * connection URL (AIVO_C02_PG_RUNTIME_URL), or `undefined` (skip) in an
 * ordinary run without one. Under AIVO_REQUIRE_DB_CERTIFICATION=1 the leg
 * provisions that login before the run, so its absence THROWS — the
 * runtime-role cases never skip there.
 */
export function dbSuiteRuntimeUrl(): string | undefined {
  const url = process.env[RUNTIME_ROLE_URL_ENV];
  if (url) return url;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      `AIVO_REQUIRE_DB_CERTIFICATION=1 but ${RUNTIME_ROLE_URL_ENV} is not set — the tutor-svc runtime-role suite needs the provisioned app_runtime login and must execute in the certification run, not skip`,
    );
  }
  return undefined;
}

/**
 * A prerequisite the suite discovered at run time on its database. Ordinary
 * runs return the reason so the caller can `t.skip(reason)` loudly; the
 * certification run throws it as a failure instead.
 */
export function prerequisiteSkipOrFail(reason: string | null): string | null {
  if (reason && DB_CERTIFICATION_REQUIRED) {
    throw new Error(`AIVO_REQUIRE_DB_CERTIFICATION=1: required prerequisite missing — ${reason}`);
  }
  return reason;
}
