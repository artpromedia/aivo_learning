/**
 * The one gate every family-svc real-Postgres suite goes through.
 *
 * Ordinary development runs (no DATABASE_URL) keep the repo's skip-clean
 * convention: the suite's cases are declared `{ skip: SKIP }` and skip.
 *
 * The CI DB-certification job (scripts/ci/db-certification.mjs, ci.yml
 * `db-certification-family`) sets AIVO_REQUIRE_DB_CERTIFICATION=1. There a
 * missing database is not a reason to skip — it is a broken certification
 * run — so the suite FAILS at load with the reason instead. Green CI run
 * 35805408452 (job 107004991344) reported 375 family cases as `# SKIP` and
 * still went green; under the certification env that outcome is impossible.
 */
import { __setIepCutoverLoaderForTests } from "../../src/lib/iep-cutover.js";

// Most DB fixtures seed the legacy IEP store without starting identity-svc.
// Cutover tests explicitly install their enabled/outage decisions.
if (!process.env.IDENTITY_SVC_URL) __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));

export const DB_CERTIFICATION_REQUIRED = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";

/**
 * `true` when this suite should skip (no DATABASE_URL, ordinary run);
 * `false` when the database is configured; THROWS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 without a database.
 */
export function dbSuiteSkip(): boolean {
  if (process.env.DATABASE_URL) return false;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — this real-Postgres family-svc suite must execute in the certification run, not skip",
    );
  }
  return true;
}

/**
 * A prerequisite the suite discovered at run time (e.g. the RLS runtime role
 * cannot log in, or bypasses RLS). Ordinary runs return the reason so the
 * caller can `t.skip(reason)` loudly; the certification run throws it as a
 * failure instead.
 */
export function prerequisiteSkipOrFail(reason: string | null): string | null {
  if (reason && DB_CERTIFICATION_REQUIRED) {
    throw new Error(`AIVO_REQUIRE_DB_CERTIFICATION=1: required prerequisite missing — ${reason}`);
  }
  return reason;
}
