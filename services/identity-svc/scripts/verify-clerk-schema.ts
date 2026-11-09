/**
 * Pre-deploy Clerk schema compatibility gate (workstream 3).
 *
 * Verifies that every object migration 0228_clerk_adult_authentication
 * creates exists on the database at DATABASE_URL — the exact URL identity-svc
 * will serve from. Exit codes:
 *   0  schema complete (or AUTH_PROVIDER=legacy and --require-clerk not set)
 *   1  required objects missing (each named on stderr)
 *   2  database unreachable / DATABASE_URL unset
 *
 * Run from CI before `helm upgrade`:
 *   pnpm --filter @aivo/identity-svc run verify:clerk-schema -- --require-clerk
 *
 * --require-clerk makes the gate unconditional (deploy pipelines know the
 * target runs dual/clerk even when the local AUTH_PROVIDER env is unset).
 * Never prints connection strings, rows, or any account data — only
 * table/column names from the static required list.
 */
import { createDb, closeDb } from "@aivo/db";
import { verifyClerkSchema } from "../src/lib/clerk/schema-readiness.js";
import { clerkEnabled } from "../src/lib/clerk/config.js";

async function main(): Promise<void> {
  const requireClerk = process.argv.includes("--require-clerk");
  if (!requireClerk && !clerkEnabled()) {
    console.log("[verify-clerk-schema] AUTH_PROVIDER=legacy — gate not required (pass --require-clerk to force).");
    return;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[verify-clerk-schema] DATABASE_URL is not set.");
    process.exit(2);
  }
  const db = createDb(url);
  try {
    const report = await verifyClerkSchema(db as any);
    if (report.ok) {
      console.log("[verify-clerk-schema] OK — all 0228_clerk_adult_authentication objects present.");
      return;
    }
    console.error(
      "[verify-clerk-schema] MISSING required schema objects (apply migration " +
        "0228_clerk_adult_authentication via `pnpm --filter @aivo/db run db:migrate` " +
        "against this DATABASE_URL):",
    );
    for (const m of report.missing) console.error(`  - ${m}`);
    process.exit(1);
  } catch (e) {
    console.error(
      `[verify-clerk-schema] database unreachable: ${(e as Error)?.message ?? String(e)}`,
    );
    process.exit(2);
  } finally {
    await closeDb(db).catch(() => {});
  }
}

void main();
