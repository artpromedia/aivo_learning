/**
 * Deletion-request store (Sprint cleanup — persistence).
 *
 * Follows the dpa-store / dsar-store pattern: an in-memory implementation
 * for tests and local dev plus a Postgres implementation (Drizzle against
 * `@aivo/db.deletionRequests`) for production. `selectDeletionStore()`
 * enforces that production uses Postgres so COPPA/FERPA right-to-be-forgotten
 * workflows survive restart and remain auditable.
 *
 * The lifecycle math (create / approve / mark-ready / finalize) is delegated
 * to `deletion-workflow.ts` so both stores compute the same shape.
 */
import { deletionRequests } from "@aivo/db";
import { and, desc, eq } from "drizzle-orm";
import {
  approveDeletion,
  createDeletionRequest,
  finalizeHardDelete,
  markReadyForHardDelete,
  type DeletionRequest,
  type DeletionWorkflowInput,
} from "./deletion-workflow.js";

/**
 * Raised when a transition was computed from a record that another operator
 * has since advanced. The caller must re-read and re-decide rather than
 * overwrite — two concurrent approvals must not both "succeed".
 */
export class DeletionConcurrencyError extends Error {
  constructor(
    public readonly id: string,
    public readonly expectedStatus: string,
  ) {
    super(
      `deletion request ${id} is no longer in status ${expectedStatus} — ` +
        "another operator advanced it; re-read before retrying",
    );
    this.name = "DeletionConcurrencyError";
  }
}

export interface DeletionStore {
  create(input: DeletionWorkflowInput): Promise<DeletionRequest> | DeletionRequest;
  get(id: string): Promise<DeletionRequest | undefined> | DeletionRequest | undefined;
  approve(id: string): Promise<DeletionRequest | undefined> | DeletionRequest | undefined;
  markReady(id: string): Promise<DeletionRequest | undefined> | DeletionRequest | undefined;
  finalize(id: string): Promise<DeletionRequest | undefined> | DeletionRequest | undefined;
  listForLearner(learnerId: string): Promise<DeletionRequest[]> | DeletionRequest[];
}

export class InMemoryDeletionStore implements DeletionStore {
  private records = new Map<string, DeletionRequest>();

  clear(): void {
    this.records.clear();
  }

  create(input: DeletionWorkflowInput): DeletionRequest {
    const record = createDeletionRequest(input);
    this.records.set(record.id, record);
    return record;
  }

  get(id: string): DeletionRequest | undefined {
    return this.records.get(id);
  }

  approve(id: string): DeletionRequest | undefined {
    const existing = this.records.get(id);
    if (!existing) return undefined;
    const updated = approveDeletion(existing);
    this.records.set(updated.id, updated);
    return updated;
  }

  markReady(id: string): DeletionRequest | undefined {
    const existing = this.records.get(id);
    if (!existing) return undefined;
    const updated = markReadyForHardDelete(existing);
    this.records.set(updated.id, updated);
    return updated;
  }

  finalize(id: string): DeletionRequest | undefined {
    const existing = this.records.get(id);
    if (!existing) return undefined;
    const updated = finalizeHardDelete(existing);
    this.records.set(updated.id, updated);
    return updated;
  }

  listForLearner(learnerId: string): DeletionRequest[] {
    return Array.from(this.records.values()).filter((r) => r.learnerId === learnerId);
  }
}

type DeletionRow = typeof deletionRequests.$inferSelect;

function rowToRecord(row: DeletionRow): DeletionRequest {
  return {
    id: row.id,
    learnerId: row.learnerId,
    requesterId: row.requesterId,
    requesterRole: row.requesterRole,
    exportBeforeDelete: row.exportBeforeDelete !== false,
    status: row.status as DeletionRequest["status"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    retentionHold:
      (row.retentionHoldJson as DeletionRequest["retentionHold"]) ?? undefined,
  };
}

export class PostgresDeletionStore implements DeletionStore {
  // Typed as `any` to keep dependencies light; the real drizzle client type
  // is exercised by integration tests.
  constructor(private readonly db: any) {}

  async create(input: DeletionWorkflowInput): Promise<DeletionRequest> {
    // Compute the deterministic record (status / activeHold / timestamps) in
    // workflow code, then persist verbatim so the API contract is identical
    // to the in-memory store.
    const record = createDeletionRequest(input);
    const [row] = await this.db
      .insert(deletionRequests)
      .values({
        id: record.id,
        learnerId: record.learnerId,
        requesterId: record.requesterId,
        requesterRole: record.requesterRole,
        status: record.status,
        exportBeforeDelete: record.exportBeforeDelete,
        retentionHoldJson: record.retentionHold ?? null,
        createdAt: new Date(record.createdAt),
        updatedAt: new Date(record.updatedAt),
      })
      .returning();
    return rowToRecord(row);
  }

  async get(id: string): Promise<DeletionRequest | undefined> {
    const rows = await this.db
      .select()
      .from(deletionRequests)
      .where(eq(deletionRequests.id, id))
      .limit(1);
    return rows[0] ? rowToRecord(rows[0]) : undefined;
  }

  /**
   * Read-modify-write with an OPTIMISTIC GUARD: the UPDATE only applies while
   * the row is still in the status the transition was computed from. Without
   * the guard two concurrent approve calls both read PENDING_REVIEW, both
   * pass the workflow check, and the second silently overwrites the first —
   * so an irreversible lifecycle could be advanced twice, or re-advanced
   * after a hold landed.
   */
  private async updateStatus(
    id: string,
    transition: (r: DeletionRequest) => DeletionRequest,
  ): Promise<DeletionRequest | undefined> {
    const existing = await this.get(id);
    if (!existing) return undefined;
    const updated = transition(existing);
    const [row] = await this.db
      .update(deletionRequests)
      .set({ status: updated.status, updatedAt: new Date(updated.updatedAt) })
      .where(and(eq(deletionRequests.id, id), eq(deletionRequests.status, existing.status)))
      .returning();
    if (!row) throw new DeletionConcurrencyError(id, existing.status);
    return rowToRecord(row);
  }

  async approve(id: string): Promise<DeletionRequest | undefined> {
    return this.updateStatus(id, approveDeletion);
  }

  async markReady(id: string): Promise<DeletionRequest | undefined> {
    return this.updateStatus(id, markReadyForHardDelete);
  }

  async finalize(id: string): Promise<DeletionRequest | undefined> {
    return this.updateStatus(id, finalizeHardDelete);
  }

  async listForLearner(learnerId: string): Promise<DeletionRequest[]> {
    const rows = await this.db
      .select()
      .from(deletionRequests)
      .where(eq(deletionRequests.learnerId, learnerId))
      .orderBy(desc(deletionRequests.createdAt));
    return rows.map(rowToRecord);
  }
}

/**
 * Pick the right store at boot. Production requires `DATABASE_URL` (and a
 * drizzle client constructed from `@aivo/db.createDb`) so deletion requests
 * are never lost on restart — compliance-critical for COPPA/FERPA RTBF.
 */
export function selectDeletionStore(db: any | null | undefined): DeletionStore {
  if (db) return new PostgresDeletionStore(db);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "data-governance-svc: DATABASE_URL / drizzle client required in production. " +
        "InMemoryDeletionStore must NOT be used in production — deletion requests " +
        "would be lost on restart, breaking COPPA/FERPA RTBF audits.",
    );
  }
  return new InMemoryDeletionStore();
}
