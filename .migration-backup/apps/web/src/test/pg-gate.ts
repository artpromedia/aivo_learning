/**
 * The one gate every apps/web real-Postgres suite (`*.pg.test.ts`) goes
 * through: `describe.skipIf(!URL_)` with `const URL_ = pgSuiteDatabaseUrl()`.
 *
 * Ordinary runs keep the app's convention: `pnpm test` (verify-test) runs on
 * PGlite with no DATABASE_URL, and these suites skip there.
 *
 * The CI DB-certification leg `db-certification-web`
 * (scripts/ci/db-certification.mjs, manifest service `web`) runs them against
 * the job's OWN, web-journal-migrated postgres:16 with
 * AIVO_REQUIRE_DB_CERTIFICATION=1. There a missing DATABASE_URL is a broken
 * certification run, not a reason to skip, so the suite FAILS at collection
 * with the reason instead. Before the leg existed, green CI skipped all of
 * these suites (the C09 lease/takeover and delivery races, the C10 claim
 * races and legacy ledger, the P08 two-replica revocation proof).
 *
 * DATABASE_URL must be the web app's own database (migrated with
 * apps/web/src/server/db/migrations), never the platform services' one.
 */
export const DB_CERTIFICATION_REQUIRED = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";

/**
 * The suite's database URL; `undefined` (skip) in an ordinary run without
 * one; THROWS under AIVO_REQUIRE_DB_CERTIFICATION=1 without one.
 */
export function pgSuiteDatabaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this apps/web real-Postgres suite must execute in the certification run (against the web app's own migrated database), not skip",
    );
  }
  return undefined;
}
