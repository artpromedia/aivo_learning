/**
 * Sprint 4: audit hash-chain verification endpoint.
 *
 * Walks each audit table in `seq` order, recomputes the chain hash row by
 * row, and reports the first row (if any) where the hash diverges from the
 * stored value. Rows with NULL hash are treated as legacy pre-chain entries
 * and skipped (the chain begins at the first row with a non-NULL hash).
 *
 * Round 2 D1: verification is bounded. Each table is walked over an
 * explicit, echoed `seq` range of at most `maxSpan` sequence numbers, in
 * keyset batches of `batchSize` rows (`seq > last ORDER BY seq LIMIT n`),
 * so memory holds one batch per table whatever the table size. A range
 * that starts inside the chain is anchored on the stored hash of the last
 * hashed row before it, which is exactly the `prev` the old full walk
 * carried at that point; a broken link anywhere in the range is therefore
 * reported at the same seq as before. Callers page through a long chain
 * with `nextFromSeq`.
 */
import { FastifyInstance } from "fastify";
import {
  auditEvents,
  adminAuditLog,
  districtActivityLog,
  AUDIT_CHAIN_PROFILES,
  chainRowMatchesProfiles,
} from "@aivo/db";
import { and, desc, gt, isNotNull, lt, lte, sql } from "drizzle-orm";
import { getAdminSvcAuditLogVerifySchema } from "./schemas.js";
import { capabilityPreHandler } from "../lib/auth.js";
import { sendInvalid, sendUnavailable } from "../lib/console-reads.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

/** Largest seq span one call verifies per table (inclusive range length). */
export const AUDIT_VERIFY_MAX_SPAN = 100_000;
/** Rows read per keyset batch. */
export const AUDIT_VERIFY_BATCH_SIZE = 1_000;

export interface ChainResult {
  table: string;
  /** Rows in the whole table (unchanged meaning). */
  totalRows: number;
  /** First hashed row of the whole table (unchanged meaning). */
  chainStartSeq: number | null;
  /** Last row verified within the range. */
  lastVerifiedSeq: number | null;
  /** First broken row within the range. */
  brokenAtSeq: number | null;
  ok: boolean;
  /** D1 (additive): the seq range this chain was verified over (inclusive). */
  range: { fromSeq: number; toSeq: number } | null;
  /** D1 (additive): hashed rows recomputed in the range. */
  checkedRows: number;
  /** D1 (additive): keyset batches read. */
  batches: number;
  /** D1 (additive): true when the range reaches the table's last row. */
  complete: boolean;
  /** D1 (additive): where the next page starts, or null when complete. */
  nextFromSeq: number | null;
}

export interface ChainSpec {
  table: string;
  drizzleTable: any;
  /**
   * Every writer key profile of the table: a row is intact when its hash
   * matches ANY of them (packages/db `chainRowMatchesProfiles`). The real
   * chains take theirs from `AUDIT_CHAIN_PROFILES`.
   */
  payloadProfiles?: readonly (readonly string[])[];
  /** A single profile (scratch chains in tests); used when `payloadProfiles` is absent. */
  payloadKeys?: readonly string[];
}

export interface VerifyRange {
  fromSeq?: number | null;
  toSeq?: number | null;
}

export interface VerifyOptions {
  batchSize?: number;
  maxSpan?: number;
}

const firstRow = (r: any): any => (Array.isArray(r) ? r[0] : r?.rows?.[0]);

/**
 * Verify one chain over a bounded seq range, in keyset batches.
 *
 * Range resolution (per table): `fromSeq` defaults to the chain start (the
 * first hashed row), or to `toSeq - maxSpan + 1` when only `toSeq` is
 * given; `toSeq` defaults to `fromSeq + maxSpan - 1`. The route has already
 * refused an explicit span over `maxSpan`.
 */
export async function verifyChain(
  db: any,
  spec: ChainSpec,
  range: VerifyRange = {},
  opts: VerifyOptions = {},
): Promise<ChainResult> {
  const { table: tableName, drizzleTable: t } = spec;
  const profiles = spec.payloadProfiles ?? (spec.payloadKeys ? [spec.payloadKeys] : []);
  if (profiles.length === 0) throw new Error(`verifyChain: no writer profiles for ${tableName}`);
  const batchSize = opts.batchSize ?? AUDIT_VERIFY_BATCH_SIZE;
  const maxSpan = opts.maxSpan ?? AUDIT_VERIFY_MAX_SPAN;

  const totalRes: any = await db.execute(
    sql`SELECT count(*)::int AS n FROM ${sql.identifier(tableName)}`,
  );
  const totalRows = Number(firstRow(totalRes)?.n ?? 0);
  const [startRow] = await db
    .select({ seq: t.seq })
    .from(t)
    .where(isNotNull(t.hash))
    .orderBy(t.seq)
    .limit(1);
  const chainStartSeq = startRow ? Number(startRow.seq) : null;
  const [maxRow] = await db.select({ seq: t.seq }).from(t).orderBy(desc(t.seq)).limit(1);
  const maxSeq = maxRow ? Number(maxRow.seq) : null;

  const base = { table: tableName, totalRows, chainStartSeq };

  let fromSeq: number;
  if (range.fromSeq != null) fromSeq = range.fromSeq;
  else if (range.toSeq != null) fromSeq = Math.max(1, range.toSeq - maxSpan + 1);
  else if (chainStartSeq !== null) fromSeq = chainStartSeq;
  else {
    // No hashed row at all: nothing to verify (the old walk also said ok).
    return {
      ...base,
      lastVerifiedSeq: null,
      brokenAtSeq: null,
      ok: true,
      range: null,
      checkedRows: 0,
      batches: 0,
      complete: true,
      nextFromSeq: null,
    };
  }
  const toSeq = range.toSeq != null ? range.toSeq : fromSeq + maxSpan - 1;
  const nextFromSeq = maxSeq !== null && maxSeq > toSeq ? toSeq + 1 : null;
  const tail = { range: { fromSeq, toSeq }, complete: nextFromSeq === null, nextFromSeq };

  // Anchor: the stored hash of the last hashed row before the range. The
  // old full walk's `prev` at this point was exactly that value (every row
  // it passed had hash === recomputed hash), so starting here is equivalent.
  const [anchor] = await db
    .select({ seq: t.seq, hash: t.hash })
    .from(t)
    .where(and(lt(t.seq, fromSeq), isNotNull(t.hash)))
    .orderBy(desc(t.seq))
    .limit(1);

  let linked = Boolean(anchor);
  let prev: string = anchor ? String(anchor.hash) : "";
  let lastVerifiedSeq: number | null = null;
  let checkedRows = 0;
  let batches = 0;
  let after = fromSeq - 1;

  for (;;) {
    const rows: any[] = await db
      .select()
      .from(t)
      .where(and(gt(t.seq, after), lte(t.seq, toSeq)))
      .orderBy(t.seq)
      .limit(batchSize);
    batches += 1;
    for (const row of rows) {
      after = Number(row.seq);
      if (row.hash == null) continue; // legacy pre-chain row
      if (!linked) prev = row.prevHash ?? ""; // chain head: seed from its own prevHash
      if (!chainRowMatchesProfiles(row, prev, profiles) || (linked && (row.prevHash ?? "") !== prev)) {
        return {
          ...base,
          lastVerifiedSeq,
          brokenAtSeq: Number(row.seq),
          ok: false,
          checkedRows,
          batches,
          ...tail,
        };
      }
      prev = row.hash;
      linked = true;
      lastVerifiedSeq = Number(row.seq);
      checkedRows += 1;
    }
    if (rows.length < batchSize) break;
  }
  return {
    ...base,
    lastVerifiedSeq,
    brokenAtSeq: null,
    ok: true,
    checkedRows,
    batches,
    ...tail,
  };
}

/**
 * The real chains, verified against every writer profile packages/db
 * records for them (X22: a single 8-key list reported genuine 9-, 6- and
 * 5-key `audit_events` rows, and the legacy `admin_audit_log` rows, as broken).
 */
export const AUDIT_CHAINS: readonly ChainSpec[] = [
  { table: "audit_events", drizzleTable: auditEvents, payloadProfiles: AUDIT_CHAIN_PROFILES.audit_events },
  { table: "admin_audit_log", drizzleTable: adminAuditLog, payloadProfiles: AUDIT_CHAIN_PROFILES.admin_audit_log },
  {
    table: "district_activity_log",
    drizzleTable: districtActivityLog,
    payloadProfiles: AUDIT_CHAIN_PROFILES.district_activity_log,
  },
];

export async function runAuditChainVerification(
  db: any,
  range: VerifyRange = {},
  opts: VerifyOptions & { chains?: readonly ChainSpec[] } = {},
): Promise<{ ok: boolean; chains: ChainResult[] }> {
  const specs = opts.chains ?? AUDIT_CHAINS;
  // At most one batch per table is held in memory at a time.
  const chains = await Promise.all(specs.map((spec) => verifyChain(db, spec, range, opts)));
  return { ok: chains.every((c) => c.ok), chains };
}

const SEQ_RE = /^[0-9]{1,15}$/;

/** Parse a seq bound: absent → null; a positive integer → n; anything else → undefined (422). */
function parseSeq(raw: unknown): number | null | undefined {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || !SEQ_RE.test(raw)) return undefined;
  const n = Number(raw);
  return n >= 1 ? n : undefined;
}

export function registerAuditVerifyRoutes(
  app: FastifyInstance,
  db: any,
  opts: VerifyOptions & { chains?: readonly ChainSpec[] } = {},
) {
  const maxSpan = opts.maxSpan ?? AUDIT_VERIFY_MAX_SPAN;
  const batchSize = opts.batchSize ?? AUDIT_VERIFY_BATCH_SIZE;
  const allChains = opts.chains ?? AUDIT_CHAINS;
  const tableNames = allChains.map((c) => c.table);
  app.get(
    "/api/admin-svc/audit-log/verify",
    { schema: getAdminSvcAuditLogVerifySchema, preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("audit.read")] },
    async (req, reply) => {
      // Addendum C6: fail closed (503, never a 500 or a silent "ok") and
      // stamp readAt (additive). AuthZ is the canonical `audit.read`
      // capability: PLATFORM_ADMIN, DEVOPS, ENGINEERING, SECURITY baselines
      // or an explicit bag naming audit:read; impersonation and customer
      // tokens are refused. The body carries only per-table row counts,
      // seq numbers and ok flags — no row content or tenant identifiers.
      //
      // Round 2 D1: bounded. Query `table` (one table; default all three),
      // `fromSeq`, `toSeq` (inclusive positive integers, span <= maxSpan).
      // The request is echoed in `range`; each chain carries the resolved
      // range it was verified over and `nextFromSeq` for the next page.
      const qs = (req.query ?? {}) as Record<string, unknown>;
      const table = qs.table === undefined || qs.table === "" ? null : qs.table;
      if (table !== null && (typeof table !== "string" || !tableNames.includes(table))) {
        return sendInvalid(reply, "invalid_table", { allowed: tableNames });
      }
      const fromSeq = parseSeq(qs.fromSeq);
      const toSeq = parseSeq(qs.toSeq);
      if (fromSeq === undefined || toSeq === undefined) {
        return sendInvalid(reply, "invalid_range", { reason: "fromSeq and toSeq must be positive integers" });
      }
      if (fromSeq !== null && toSeq !== null) {
        if (toSeq < fromSeq) return sendInvalid(reply, "invalid_range", { reason: "toSeq is before fromSeq" });
        if (toSeq - fromSeq + 1 > maxSpan) return sendInvalid(reply, "range_too_large", { maxSpan });
      }
      const chains = table === null ? allChains : allChains.filter((c) => c.table === table);
      try {
        const result = await runAuditChainVerification(db, { fromSeq, toSeq }, { batchSize, maxSpan, chains });
        return {
          ...result,
          range: { table: table ?? "all", fromSeq, toSeq, maxSpan, batchSize },
          readAt: new Date().toISOString(),
        };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "audit chain verification failed");
        return sendUnavailable(reply);
      }
    },
  );
}
