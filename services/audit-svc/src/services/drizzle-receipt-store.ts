/**
 * Packet A5 — Drizzle-backed receipt store (production).
 *
 * Implements the same {@link ReceiptStore} interface as the in-memory store,
 * against the `operation_receipts` table. Upsert rides the table's unique
 * `operation_id` constraint (ON CONFLICT DO UPDATE) so a retried emission
 * updates the audit delivery state atomically — no read-modify-write race —
 * and never touches the ack fields or createdAt.
 */
import { and, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { operationReceipts } from "@aivo/db";
import {
  receiptTenantId,
  type ReceiptFilter,
  type ReceiptPage,
  type ReceiptPayload,
  type ReceiptStore,
  type StoredReceipt,
} from "./receipt-store.js";

type Row = typeof operationReceipts.$inferSelect;

function iso(v: Date | string | null): string | null {
  if (v == null) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

function rowToStored(r: Row): StoredReceipt {
  return {
    id: r.id,
    operationId: r.operationId,
    tenantId: r.tenantId,
    actorId: r.actorId,
    actorRole: r.actorRole,
    actionKey: r.actionKey,
    receipt: r.receipt as ReceiptPayload,
    auditStatus: r.auditStatus,
    auditRef: r.auditRef,
    breakGlass: r.breakGlass,
    ackedBy: r.ackedBy,
    ackedAt: iso(r.ackedAt),
    createdAt: iso(r.createdAt) ?? "",
    updatedAt: iso(r.updatedAt) ?? "",
  };
}

function whereFor(f: ReceiptFilter): SQL | undefined {
  const conds: SQL[] = [];
  if (f.tenantId) conds.push(eq(operationReceipts.tenantId, f.tenantId));
  if (f.actorId) conds.push(eq(operationReceipts.actorId, f.actorId));
  if (f.actionKey) conds.push(eq(operationReceipts.actionKey, f.actionKey));
  return conds.length ? and(...conds) : undefined;
}

export class DrizzleReceiptStore implements ReceiptStore {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly db: any) {}

  async upsert(receipt: ReceiptPayload): Promise<StoredReceipt> {
    const [row] = await this.db
      .insert(operationReceipts)
      .values({
        operationId: receipt.operationId,
        tenantId: receiptTenantId(receipt),
        actorId: receipt.actor.id,
        actorRole: receipt.actor.role ?? "unknown",
        actionKey: receipt.actionKey,
        receipt,
        auditStatus: receipt.auditStatus,
        auditRef: receipt.auditRef ?? null,
        breakGlass: receipt.breakGlass === true,
      })
      .onConflictDoUpdate({
        target: operationReceipts.operationId,
        // A retry updates the delivery state — never duplicates, never resets
        // who already acknowledged a failure.
        set: {
          receipt,
          auditStatus: receipt.auditStatus,
          auditRef: receipt.auditRef ?? null,
          breakGlass: receipt.breakGlass === true,
          updatedAt: new Date(),
        },
      })
      .returning();
    return rowToStored(row);
  }

  async getByOperationId(operationId: string): Promise<StoredReceipt | null> {
    const [r] = await this.db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, operationId))
      .limit(1);
    return r ? rowToStored(r) : null;
  }

  async query(f: ReceiptFilter): Promise<ReceiptPage> {
    const limit = Math.min(f.limit ?? 50, 500);
    let cursorCond: SQL | undefined;
    if (f.cursor) {
      const [c] = await this.db
        .select({ createdAt: operationReceipts.createdAt, id: operationReceipts.id })
        .from(operationReceipts)
        .where(eq(operationReceipts.id, f.cursor))
        .limit(1);
      if (c) {
        cursorCond = sql`(${operationReceipts.createdAt}, ${operationReceipts.id}) < (${c.createdAt}, ${c.id})`;
      }
    }
    const base = whereFor(f);
    const where = base && cursorCond ? and(base, cursorCond) : (cursorCond ?? base);
    const rows: Row[] = await this.db
      .select()
      .from(operationReceipts)
      .where(where)
      .orderBy(desc(operationReceipts.createdAt), desc(operationReceipts.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit).map(rowToStored);
    const nextCursor = rows.length > limit ? page[page.length - 1].id : null;
    return { rows: page, nextCursor };
  }

  async ack(operationId: string, ackedBy: string): Promise<StoredReceipt | null> {
    const now = new Date();
    const [row] = await this.db
      .update(operationReceipts)
      .set({ ackedBy, ackedAt: now, updatedAt: now })
      .where(and(eq(operationReceipts.operationId, operationId),eq(operationReceipts.actorId,ackedBy),
        eq(operationReceipts.auditStatus,"failed"),isNull(operationReceipts.ackedAt)))
      .returning();
    return row ? rowToStored(row) : null;
  }

  async hasUnackedFailed(actorId: string, tenantId?: string): Promise<boolean> {
    const conds: SQL[] = [
      eq(operationReceipts.actorId, actorId),
      eq(operationReceipts.auditStatus, "failed"),
      isNull(operationReceipts.ackedAt),
    ];
    if (tenantId) conds.push(eq(operationReceipts.tenantId, tenantId));
    const [r] = await this.db
      .select({ id: operationReceipts.id })
      .from(operationReceipts)
      .where(and(...conds))
      .limit(1);
    return Boolean(r);
  }
}
