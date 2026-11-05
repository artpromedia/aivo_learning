/**
 * Immutable, tamper-evident audit log (Phase E). Hash-chained per tenant:
 *   hash = sha256(prevHash ‖ canonical(payload))
 * so any insert/update/delete/reorder is detectable. PII in `details` is allowlist-redacted.
 * Ported from legacy audit-svc `lib/hashChain.ts` + `audit-redaction.ts`.
 */
import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { auditEvents } from "../db/schema";

const GENESIS = "GENESIS";

/** Value patterns that must never land in the audit log. */
const PII_VALUE = /(\b\d{3}-\d{2}-\d{4}\b)|(\b[\w.+-]+@[\w-]+\.[\w.-]+\b)|(\b\d{16}\b)/g;
const SENSITIVE_KEYS = new Set(["password", "token", "ssn", "dob", "email", "phone", "address", "apiKey"]);

function redact(details: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(details ?? {})) {
    if (SENSITIVE_KEYS.has(k)) { out[k] = "[redacted]"; continue; }
    out[k] = typeof v === "string" ? v.replace(PII_VALUE, "[redacted]").slice(0, 240) : v;
  }
  return out;
}

function canonical(payload: unknown): string {
  // deterministic stringify (sorted keys) so the hash is stable
  const seen = (obj: unknown): unknown => {
    if (Array.isArray(obj)) return obj.map(seen);
    if (obj && typeof obj === "object") {
      return Object.keys(obj as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => { acc[k] = seen((obj as Record<string, unknown>)[k]); return acc; }, {});
    }
    return obj;
  };
  return JSON.stringify(seen(payload));
}

export function computeAuditHash(prevHash: string, payload: unknown): string {
  return createHash("sha256").update(prevHash).update("\x00").update(canonical(payload)).digest("hex");
}

/**
 * The audit chain for events with no tenant of their own, such as a
 * service-to-service session revocation (identity-svc names only the user).
 */
export const PLATFORM_AUDIT_TENANT = "platform";

export interface AuditInput {
  tenantId: string;
  actorId?: string;
  actorRole?: string;
  action: string;
  resource: string;
  subjectId?: string;
  outcome?: "OK" | "Blocked";
  details?: Record<string, unknown>;
  ip?: string;
}

/** Append one audit event to the per-tenant hash chain. Append-only. */
export async function appendAudit(db: Db, input: AuditInput) {
  return db.transaction(async (tx) => {
    const [{ maxSeq } = { maxSeq: 0 }] = await tx
      .select({ maxSeq: sql<number>`coalesce(max(${auditEvents.seq}), 0)` })
      .from(auditEvents)
      .where(eq(auditEvents.tenantId, input.tenantId));
    const last = await tx
      .select({ hash: auditEvents.hash })
      .from(auditEvents)
      .where(eq(auditEvents.tenantId, input.tenantId))
      .orderBy(desc(auditEvents.seq))
      .limit(1);
    const prevHash = last[0]?.hash ?? GENESIS;
    const seq = Number(maxSeq) + 1;
    const details = redact(input.details ?? {});
    const payload = {
      tenantId: input.tenantId,
      seq,
      actorId: input.actorId ?? "",
      actorRole: input.actorRole ?? "",
      action: input.action,
      resource: input.resource,
      subjectId: input.subjectId ?? "",
      outcome: input.outcome ?? "OK",
      details,
    };
    const hash = computeAuditHash(prevHash, payload);
    const [row] = await tx
      .insert(auditEvents)
      .values({ ...payload, ip: input.ip ?? "", prevHash, hash })
      .returning();
    return row;
  });
}

/** Walk the chain and confirm no tampering. Returns the first break, or null if intact. */
export async function verifyAuditChain(db: Db, tenantId: string): Promise<{ ok: boolean; brokenAtSeq?: number }> {
  const rows = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.tenantId, tenantId))
    .orderBy(auditEvents.seq);
  let prevHash = GENESIS;
  for (const r of rows) {
    const expected = computeAuditHash(prevHash, {
      tenantId: r.tenantId, seq: r.seq, actorId: r.actorId, actorRole: r.actorRole,
      action: r.action, resource: r.resource, subjectId: r.subjectId, outcome: r.outcome,
      details: r.details,
    });
    if (r.prevHash !== prevHash || r.hash !== expected) return { ok: false, brokenAtSeq: r.seq };
    prevHash = r.hash;
  }
  return { ok: true };
}

/** Query the audit log (admin read / export). */
export async function queryAudit(db: Db, tenantId: string, opts: { subjectId?: string; action?: string; limit?: number } = {}) {
  const conds = [eq(auditEvents.tenantId, tenantId)];
  if (opts.subjectId) conds.push(eq(auditEvents.subjectId, opts.subjectId));
  if (opts.action) conds.push(eq(auditEvents.action, opts.action));
  return db.select().from(auditEvents).where(and(...conds)).orderBy(desc(auditEvents.seq)).limit(opts.limit ?? 100);
}
