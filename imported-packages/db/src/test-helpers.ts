import { fileURLToPath } from "node:url";
import path from "node:path";
import postgres from "postgres";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb, type Database } from "./index.js";

/**
 * Close the underlying postgres client of a Database returned by
 * `createDb` / `provisionTestDatabase`. Tests that omit this leave an
 * open connection pool that prevents `node --test` / `tsx --test` from
 * exiting (Task #190). Best-effort: never throws.
 */
export async function closeDb(db: Database | undefined | null): Promise<void> {
  if (!db) return;
  try {
    await (
      db as unknown as { $client?: { end?: (opts?: unknown) => Promise<void> } }
    ).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore — teardown is best-effort */
  }
}

export interface ProvisionedTestDatabase {
  db: Database;
  teardown: () => Promise<void>;
}

/**
 * Bootstrap a fully-migrated `@aivo/db` Database against the configured
 * `DATABASE_URL` (or an explicitly supplied URL) for use from a service's
 * test suite. Applies any pending Drizzle migrations from
 * `packages/db/drizzle` so the suite no longer assumes a developer has
 * already run `db:push` / `db:migrate` against the target DB.
 *
 * The returned `teardown` closes the underlying postgres client so the
 * Node test runner can exit instead of hanging on an open pool.
 */
export async function provisionTestDatabase(
  url: string | undefined = process.env.DATABASE_URL,
): Promise<ProvisionedTestDatabase> {
  if (!url) {
    throw new Error(
      "provisionTestDatabase: DATABASE_URL is not set — call this helper " +
        "only when tests are not skipped, or pass the URL explicitly.",
    );
  }
  const db = createDb(url);
  // Resolve `packages/db/drizzle/` whether this file is loaded from
  // `packages/db/dist/` (built) or `packages/db/src/` (tsx).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const migrationsFolder = path.resolve(here, "..", "drizzle");
  // node:test runs test FILES in parallel PROCESSES, so multiple suites can
  // call migrate() against the same (possibly virgin) database concurrently.
  // With ~190 migrations the old "6 × 120ms retry" budget was far too small:
  // on a brand-new DB the losers of the race started inserting fixture rows
  // while the winner was still mid-chain and failed the whole first run.
  // Serialize the migration itself with a session-level Postgres advisory
  // lock held on a DEDICATED single connection (advisory locks are
  // per-connection, and cross-process safe): exactly one suite migrates,
  // every other suite blocks on pg_advisory_lock until the schema is fully
  // in place, then re-runs migrate() as a cheap no-op under the lock.
  const MIGRATE_LOCK_KEY = 761203817; // arbitrary constant shared by all suites
  const lockConn = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await lockConn`SELECT pg_advisory_lock(${MIGRATE_LOCK_KEY})`;
    // Bounded retry retained as belt-and-braces for transient faults that
    // are unrelated to the (now impossible) migration race.
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await migrate(db, { migrationsFolder });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
    if (lastErr) throw lastErr;
  } finally {
    try {
      await lockConn`SELECT pg_advisory_unlock(${MIGRATE_LOCK_KEY})`;
    } catch {
      /* connection teardown below releases the lock regardless */
    }
    await lockConn.end({ timeout: 2 });
  }
  return {
    db,
    teardown: () => closeDb(db),
  };
}

// ---------------------------------------------------------------------------
// School-scope fake db (school-scope canonicalization test support)
// ---------------------------------------------------------------------------

/**
 * Fixture rows for `createSchoolScopeFakeDb`. Every id is expected to be a
 * DISTINCT value — school-scope tests deliberately never reuse a tenant id
 * as a school id (that equality is the defect the resolver exists to
 * eliminate).
 */
export interface SchoolScopeFixtures {
  schools?: Array<{ id: string; tenantId: string; name?: string | null }>;
  tenants?: Array<{ id: string; name?: string | null; type?: string }>;
  aliases?: Array<{
    legacyTenantId: string;
    schoolId: string;
    tenantId: string;
    createdSchool?: boolean;
  }>;
  assignments?: Array<{
    userId: string;
    tenantId: string;
    schoolId: string;
    role: string;
    removedAt?: Date | null;
  }>;
  users?: Array<{
    id: string;
    tenantId: string;
    schoolId?: string | null;
    role?: string;
  }>;
}

function extractParamValues(node: unknown, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== "object") return out;
  const anyNode = node as Record<string, unknown>;
  if ("encoder" in anyNode && "value" in anyNode) {
    const v = anyNode.value;
    if (Array.isArray(v)) out.push(...v);
    else out.push(v);
    return out;
  }
  if (Array.isArray(anyNode.queryChunks)) {
    for (const c of anyNode.queryChunks as unknown[]) extractParamValues(c, out);
  }
  return out;
}

/**
 * A minimal drizzle-shaped fake database understanding EXACTLY the queries
 * the shared school-scope resolver (`resolveSchoolAccessContext`,
 * `loadSchoolAssignments`, `hasRevokedSchoolAssignment`) issues — so
 * services can unit-test their scope gates without Postgres. Matching is
 * per-table with knowledge of the resolver's fixed query shapes; it is NOT
 * a general query engine.
 */
export function createSchoolScopeFakeDb(fixtures: SchoolScopeFixtures) {
  const schoolsRows = (fixtures.schools ?? []).map((s) => ({ name: null, ...s }));
  const tenantRows = (fixtures.tenants ?? []).map((t) => ({ name: null, type: "B2B_SCHOOL", ...t }));
  const aliasRows = (fixtures.aliases ?? []).map((a) => ({ createdSchool: false, ...a }));
  const assignmentRows = (fixtures.assignments ?? []).map((a) => ({ removedAt: null, ...a, id: `${a.userId}:${a.schoolId}:${a.role}` }));
  const userRows = (fixtures.users ?? []).map((u) => ({ schoolId: null, role: "SCHOOL_ADMIN", ...u }));

  function rowsFor(table: unknown, where: unknown): Array<Record<string, unknown>> {
    const params = extractParamValues(where);
    const tableName: string =
      (table as { [key: symbol]: unknown; _?: unknown } & Record<string, unknown>) &&
      ((): string => {
        // drizzle tables expose their SQL name via the Table.Symbol registry;
        // fall back to matching known columns.
        const sym = Object.getOwnPropertySymbols(table as object).find(
          (s) => s.description === "drizzle:Name",
        );
        return sym ? String((table as Record<symbol, unknown>)[sym]) : "";
      })();

    if (tableName === "schools") {
      return schoolsRows.filter((r) => params.includes(r.id));
    }
    if (tableName === "tenants") {
      const typed = params.includes("B2B_SCHOOL");
      return tenantRows.filter(
        (r) => params.includes(r.id) && (!typed || r.type === "B2B_SCHOOL"),
      );
    }
    if (tableName === "school_tenant_aliases") {
      return aliasRows.filter(
        (r) => params.includes(r.legacyTenantId) || params.includes(r.schoolId),
      );
    }
    if (tableName === "school_admin_assignments") {
      const roleParams: unknown[] = params.filter(
        (p) => p === "SCHOOL_ADMIN" || p === "SPED_LEAD",
      );
      if (roleParams.length > 0) {
        // Active-assignments query (loadSchoolAssignments).
        return assignmentRows.filter(
          (r) =>
            params.includes(r.userId) &&
            params.includes(r.tenantId) &&
            roleParams.includes(r.role) &&
            r.removedAt == null,
        );
      }
      // Revoked-assignment probe (hasRevokedSchoolAssignment).
      return assignmentRows.filter(
        (r) =>
          params.includes(r.userId) &&
          params.includes(r.tenantId) &&
          params.includes(r.schoolId) &&
          r.removedAt != null,
      );
    }
    if (tableName === "users") {
      return userRows.filter((r) => params.includes(r.id));
    }
    return [];
  }

  function makeBuilder(): Record<string, unknown> {
    let table: unknown = null;
    let whereClause: unknown = null;
    const api: Record<string, unknown> = {
      from(t: unknown) {
        table = t;
        return api;
      },
      where(w: unknown) {
        whereClause = w;
        return api;
      },
      innerJoin() {
        return api;
      },
      orderBy() {
        return api;
      },
      limit() {
        return api;
      },
      offset() {
        return api;
      },
      then(resolve: (rows: unknown[]) => void, reject?: (err: unknown) => void) {
        try {
          resolve(rowsFor(table, whereClause));
        } catch (err) {
          reject?.(err);
        }
      },
    };
    return api;
  }

  return {
    select() {
      return makeBuilder();
    },
  };
}
