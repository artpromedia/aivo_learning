/**
 * Packet A5 — operation receipt store (the `/receipts` surface).
 *
 * A receipt is the durable record of a significant admin mutation — who did
 * what to which resource, under which authority, with what result — keyed by
 * the emitting surface's operation id. Upsert-by-operationId makes emission
 * retries idempotent: a re-send updates the audit delivery state
 * (auditStatus/auditRef) on the existing row instead of duplicating it, and
 * never resets who already acknowledged a failure.
 *
 * Mirrors the event-store split: this in-memory implementation stands in for
 * the `operation_receipts` table (tests/dev); the Drizzle-backed store in
 * drizzle-receipt-store.ts is a thin swap.
 */
import { uuidv7 } from "@aivo/audit-client";

export const AUDIT_STATUSES = ["pending", "confirmed", "delayed", "failed"] as const;
export type ReceiptAuditStatus = (typeof AUDIT_STATUSES)[number];

/**
 * The @aivo/admin-contracts `OperationReceipt` payload, held structurally —
 * audit-svc does not depend on the frontend contracts package. Only the fields
 * below are read into columns; the payload itself is stored verbatim.
 */
export interface ReceiptPayload {
  operationId: string;
  actionKey: string;
  /** Scope chips; `org` is the owning tenant id when the operation is tenant-scoped. */
  scope?: { org?: string; school?: string; environment?: string };
  /** The contract's actor carries no role; emitters MAY extend with one. */
  actor: { id: string; name?: string; role?: string };
  result?: string;
  at?: string;
  auditStatus: ReceiptAuditStatus;
  auditRef?: string | null;
  breakGlass?: boolean;
  [key: string]: unknown;
}

/** One stored receipt row (`operation_receipts`), timestamps as ISO strings. */
export interface StoredReceipt {
  id: string;
  operationId: string;
  tenantId: string | null;
  actorId: string;
  actorRole: string;
  actionKey: string;
  receipt: ReceiptPayload;
  auditStatus: string;
  auditRef: string | null;
  breakGlass: boolean;
  ackedBy: string | null;
  ackedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptFilter {
  tenantId?: string;
  actorId?: string;
  actionKey?: string;
  limit?: number;
  cursor?: string; // row id to page after
}

export interface ReceiptPage {
  rows: StoredReceipt[];
  nextCursor: string | null;
}

/** The owning tenant, read from the receipt's scope (null = platform-scoped). */
export function receiptTenantId(receipt: ReceiptPayload): string | null {
  return receipt.scope?.org ?? null;
}

export interface ReceiptStore {
  /** Idempotent by operationId — a retry updates auditStatus/auditRef in place. */
  upsert(receipt: ReceiptPayload): Promise<StoredReceipt>;
  getByOperationId(operationId: string): Promise<StoredReceipt | null>;
  /** Keyset-paged, newest first (createdAt+id desc). */
  query(filter: ReceiptFilter): Promise<ReceiptPage>;
  /** Record who accepted responsibility for a failed audit delivery, and when. */
  ack(operationId: string, ackedBy: string): Promise<StoredReceipt | null>;
  /**
   * True when the actor has an unacknowledged `failed` receipt — the server
   * side of `highRiskAllowedAfter` (@aivo/admin-contracts/receipt): further
   * high-risk operations are blocked until someone acknowledges.
   */
  hasUnackedFailed(actorId: string, tenantId?: string): Promise<boolean>;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

function matches(r: StoredReceipt, f: ReceiptFilter): boolean {
  if (f.tenantId && r.tenantId !== f.tenantId) return false;
  if (f.actorId && r.actorId !== f.actorId) return false;
  if (f.actionKey && r.actionKey !== f.actionKey) return false;
  return true;
}

export class InMemoryReceiptStore implements ReceiptStore {
  private rows: StoredReceipt[] = [];

  async upsert(receipt: ReceiptPayload): Promise<StoredReceipt> {
    const now = new Date().toISOString();
    const existing = this.rows.find((r) => r.operationId === receipt.operationId);
    if (existing) {
      existing.receipt = receipt;
      existing.auditStatus = receipt.auditStatus;
      existing.auditRef = receipt.auditRef ?? null;
      existing.breakGlass = receipt.breakGlass === true;
      existing.updatedAt = now;
      return { ...existing };
    }
    const row: StoredReceipt = {
      // uuidv7 is time-ordered, so id desc is a stable tiebreak for keyset paging.
      id: uuidv7(),
      operationId: receipt.operationId,
      tenantId: receiptTenantId(receipt),
      actorId: receipt.actor.id,
      actorRole: receipt.actor.role ?? "unknown",
      actionKey: receipt.actionKey,
      receipt,
      auditStatus: receipt.auditStatus,
      auditRef: receipt.auditRef ?? null,
      breakGlass: receipt.breakGlass === true,
      ackedBy: null,
      ackedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.push(row);
    return { ...row };
  }

  async getByOperationId(operationId: string): Promise<StoredReceipt | null> {
    const row = this.rows.find((r) => r.operationId === operationId);
    return row ? { ...row } : null;
  }

  async query(filter: ReceiptFilter): Promise<ReceiptPage> {
    const limit = Math.min(filter.limit ?? DEFAULT_LIMIT, MAX_LIMIT);
    const all = this.rows
      .filter((r) => matches(r, filter))
      .sort((a, b) =>
        a.createdAt === b.createdAt
          ? b.id.localeCompare(a.id)
          : b.createdAt.localeCompare(a.createdAt),
      );
    const start = filter.cursor ? all.findIndex((r) => r.id === filter.cursor) + 1 : 0;
    const page = all.slice(start, start + limit).map((r) => ({ ...r }));
    const nextCursor = start + limit < all.length ? (page[page.length - 1]?.id ?? null) : null;
    return { rows: page, nextCursor };
  }

  async ack(operationId: string, ackedBy: string): Promise<StoredReceipt | null> {
    const row = this.rows.find((r) => r.operationId === operationId);
    if (!row || row.ackedAt || row.auditStatus !== "failed" || row.actorId !== ackedBy) return null;
    const now = new Date().toISOString();
    row.ackedBy = ackedBy;
    row.ackedAt = now;
    row.updatedAt = now;
    return { ...row };
  }

  async hasUnackedFailed(actorId: string, tenantId?: string): Promise<boolean> {
    return this.rows.some(
      (r) =>
        r.actorId === actorId &&
        r.auditStatus === "failed" &&
        r.ackedAt === null &&
        (!tenantId || r.tenantId === tenantId),
    );
  }
}
