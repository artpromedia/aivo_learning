/**
 * Clerk schema readiness gate (incident: POST /api/auth/clerk/session → 500).
 *
 * The Clerk resolution path (services/clerk-account-resolution.ts) touches
 * identity_links, clerk_migration_ledger, user_contact_methods and
 * tenants.auth_provider on its very first queries. When migration
 * 0228_clerk_adult_authentication has not been applied to the database this
 * pod is pointed at, every one of those queries throws (42P01/42703) and the
 * exchange answers 500 exchange_failed — discovered by the FIRST USER to sign
 * in, not by the deploy. This module makes the absence a deployment-time
 * fact instead:
 *
 *   - verifyClerkSchema(db) names exactly which required objects are missing;
 *   - clerkSchemaGate(db) is the cached readiness check wired into /ready —
 *     with AUTH_PROVIDER=dual|clerk a pod REFUSES READINESS until the schema
 *     exists, so a rollout onto an unmigrated database stalls with the old
 *     ReplicaSet still serving (legacy sign-in included) rather than going
 *     live broken;
 *   - the same verifier backs the pre-deploy gate script
 *     (scripts/verify-clerk-schema.ts) so CI can refuse the deploy outright.
 *
 * Under AUTH_PROVIDER=legacy the gate always passes: the Clerk tables are not
 * on any request path there, and readiness must not couple legacy auth to
 * them.
 */
import { sql } from "drizzle-orm";

/** Objects migration 0228_clerk_adult_authentication must have created. */
export const REQUIRED_CLERK_SCHEMA = [
  { kind: "table" as const, table: "identity_links" },
  { kind: "column" as const, table: "identity_links", column: "issuer" },
  { kind: "column" as const, table: "identity_links", column: "status" },
  { kind: "column" as const, table: "identity_links", column: "migration_source" },
  { kind: "table" as const, table: "clerk_migration_ledger" },
  { kind: "table" as const, table: "user_contact_methods" },
  { kind: "table" as const, table: "clerk_webhook_events" },
  { kind: "column" as const, table: "tenants", column: "auth_provider" },
];

export interface ClerkSchemaReport {
  ok: boolean;
  /** Missing objects as "table" or "table.column" — safe to log verbatim. */
  missing: string[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches the
// drizzle instance's execute() signature without importing the driver type.
type Db = { execute: (q: any) => Promise<any> };

function rowsOf(result: unknown): Array<Record<string, unknown>> {
  // drizzle's postgres-js driver returns the row array directly; the node-pg
  // driver wraps it as { rows }. Accept both so tests can use either.
  if (Array.isArray(result)) return result as Array<Record<string, unknown>>;
  const rows = (result as { rows?: unknown })?.rows;
  return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : [];
}

/**
 * One round trip: every required table/column existence check as a column of
 * a single SELECT. Throws only when the database itself is unreachable — a
 * missing object is a report entry, never an exception.
 */
export async function verifyClerkSchema(db: Db): Promise<ClerkSchemaReport> {
  const tables = [...new Set(REQUIRED_CLERK_SCHEMA.map((r) => r.table))];
  const columns = REQUIRED_CLERK_SCHEMA.filter(
    (r): r is { kind: "column"; table: string; column: string } => r.kind === "column",
  );

  const tableSelects = tables.map(
    (t) => `(to_regclass(${literal(t)}) IS NOT NULL) AS ${ident(`t_${t}`)}`,
  );
  const columnSelects = columns.map(
    (c) =>
      `EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ${literal(c.table)} AND column_name = ${literal(c.column)}) AS ${ident(`c_${c.table}_${c.column}`)}`,
  );
  const query = `SELECT ${[...tableSelects, ...columnSelects].join(", ")}`;
  const [row] = rowsOf(await db.execute(sql.raw(query)));

  const missing: string[] = [];
  for (const t of tables) {
    if (!truthy(row?.[`t_${t}`])) missing.push(t);
  }
  for (const c of columns) {
    // A missing table already covers its columns — don't double-report.
    if (missing.includes(c.table)) continue;
    if (!truthy(row?.[`c_${c.table}_${c.column}`])) missing.push(`${c.table}.${c.column}`);
  }
  return { ok: missing.length === 0, missing };
}

/** Table/column names here come from OUR static list, but quote defensively anyway. */
function literal(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}
function ident(name: string): string {
  return `"${name.replace(/[^a-zA-Z0-9_]/g, "_")}"`;
}
function truthy(v: unknown): boolean {
  return v === true || v === "t" || v === "true" || v === 1;
}

/** Cache TTLs: a failing gate rechecks fast (an operator is mid-fix); a passing one slowly. */
const RECHECK_FAIL_MS = 15_000;
const RECHECK_OK_MS = 5 * 60_000;

let cache: { report: ClerkSchemaReport; at: number } | null = null;

/** Test hook. */
export function _resetClerkSchemaGateCache(): void {
  cache = null;
}

/**
 * Cached verifier for the readiness probe path. Never throws: a database
 * error while checking reports not-ok with the error class named, so a
 * flapping DB fails readiness the same way the db check itself does.
 */
export async function clerkSchemaGate(db: Db, now = Date.now()): Promise<ClerkSchemaReport> {
  if (cache) {
    const age = now - cache.at;
    const ttl = cache.report.ok ? RECHECK_OK_MS : RECHECK_FAIL_MS;
    if (age < ttl) return cache.report;
  }
  let report: ClerkSchemaReport;
  try {
    report = await verifyClerkSchema(db);
  } catch (e) {
    report = { ok: false, missing: [`schema_check_failed:${(e as { code?: string })?.code ?? "error"}`] };
  }
  cache = { report, at: now };
  return report;
}
