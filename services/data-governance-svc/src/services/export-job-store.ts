/**
 * Policy-checked export jobs (admin enterprise packet A6), mirroring the
 * export-artifact-store's in-memory + Postgres split: dev/tests tolerate the
 * in-memory store, production requires the Postgres-backed one
 * (selectExportJobStore fails closed). One store serves BOTH admin surfaces
 * (surface='platform' | 'customer'); tenant pinning is a row property, never
 * a client header. Download tokens are expiring; only the sha256 of a token
 * is ever stored, and the signer of the active link travels as a
 * `pending: true` entry inside the `downloads` jsonb so a restart between
 * sign and download cannot orphan the attribution — wire serialization
 * strips pending entries.
 */
import { randomBytes } from "node:crypto";
import { and, desc, eq, isNull, or, sql, type SQL } from "drizzle-orm";
import { exportJobs } from "@aivo/db";

export type ExportJobRowStatus =
  | "queued"
  | "generating"
  | "ready"
  | "failed"
  | "expired"
  | "cancelled"
  | "awaiting_review";

export interface ExportDownloadEntry {
  at: string;
  by: string;
  /** Marks the signer of the currently active link, not a served download. */
  pending?: boolean;
}

export interface ExportJobRecord {
  id: string;
  surface: "platform" | "customer";
  dataset: string;
  tenantId: string | null;
  requestedBy: string;
  requestedByRole: string;
  scopeSummary: string;
  fields: string[];
  filters: string;
  reason: string;
  reference: string | null;
  status: ExportJobRowStatus;
  rowCount: number | null;
  sizeBytes: number | null;
  checksum: string | null;
  storageRef: string | null;
  errorClass: string | null;
  auditRef: string | null;
  policyFlagged: boolean;
  downloadTokenHash: string | null;
  downloadExpiresAt: Date | null;
  downloads: ExportDownloadEntry[];
  expiresAt: Date | null;
  createdAt: Date;
  completedAt: Date | null;
}

export interface CreateExportJobInput {
  surface: "platform" | "customer";
  dataset: string;
  tenantId: string | null;
  requestedBy: string;
  requestedByRole: string;
  scopeSummary: string;
  fields: string[];
  filters: string;
  reason: string;
  reference: string | null;
  status?: ExportJobRowStatus;
  policyFlagged?: boolean;
}

/** Wire-vocabulary statuses a list may filter on (ExportJobStatus). */
export const EXPORT_LIST_STATUSES = [
  "queued",
  "generating",
  "ready",
  "failed",
  "expired",
  "cancelled",
  "awaiting-review",
] as const;
export type ExportListStatus = (typeof EXPORT_LIST_STATUSES)[number];

export interface ExportJobListFilter {
  surface: "platform" | "customer";
  tenantId?: string | null;
  limit?: number;
  /** Any of these WIRE statuses ("expired" includes a ready job past expiresAt). */
  statuses?: readonly ExportListStatus[];
  dataset?: string;
  /** Keyset position: the last row of the previous page (newest first). */
  after?: { createdAt: Date; id: string } | null;
}

/** The wire status a record presents (mirrors routes/export-jobs.ts jobToWire). */
export function wireStatusOf(r: Pick<ExportJobRecord, "status" | "expiresAt">, now: Date): ExportListStatus {
  if (r.status === "ready" && r.expiresAt !== null && new Date(r.expiresAt).getTime() < now.getTime()) return "expired";
  return r.status === "awaiting_review" ? "awaiting-review" : (r.status as ExportListStatus);
}

export interface ExportJobStore {
  create(input: CreateExportJobInput): Promise<ExportJobRecord>;
  update(id: string, patch: Partial<ExportJobRecord>): Promise<ExportJobRecord | undefined>;
  getById(id: string): Promise<ExportJobRecord | undefined>;
  list(filter: ExportJobListFilter): Promise<ExportJobRecord[]>;
  /**
   * Atomically claim the oldest queued job (queued → generating) for the
   * generation worker. The status guard in the claim makes concurrent
   * replicas safe: only one claimer wins a given row.
   */
  claimNextQueued(): Promise<ExportJobRecord | undefined>;
}

// ── In-memory store (dev/tests) ────────────────────────────────────────────

class InMemoryExportJobStore implements ExportJobStore {
  private rows = new Map<string, ExportJobRecord>();
  private seq = 0;

  async create(input: CreateExportJobInput): Promise<ExportJobRecord> {
    const id = `exj-${++this.seq}-${randomBytes(6).toString("hex")}`;
    const row: ExportJobRecord = {
      id,
      surface: input.surface,
      dataset: input.dataset,
      tenantId: input.tenantId,
      requestedBy: input.requestedBy,
      requestedByRole: input.requestedByRole,
      scopeSummary: input.scopeSummary,
      fields: [...input.fields],
      filters: input.filters,
      reason: input.reason,
      reference: input.reference,
      status: input.status ?? "queued",
      rowCount: null,
      sizeBytes: null,
      checksum: null,
      storageRef: null,
      errorClass: null,
      auditRef: null,
      policyFlagged: input.policyFlagged ?? false,
      downloadTokenHash: null,
      downloadExpiresAt: null,
      downloads: [],
      expiresAt: null,
      createdAt: new Date(),
      completedAt: null,
    };
    this.rows.set(id, row);
    return { ...row, downloads: [...row.downloads] };
  }

  async update(id: string, patch: Partial<ExportJobRecord>) {
    const row = this.rows.get(id);
    if (!row) return undefined;
    Object.assign(row, patch);
    return { ...row, downloads: [...row.downloads] };
  }

  async getById(id: string) {
    const row = this.rows.get(id);
    return row ? { ...row, downloads: [...row.downloads] } : undefined;
  }

  async claimNextQueued() {
    const oldest = [...this.rows.values()]
      .filter((r) => r.status === "queued")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
    if (!oldest) return undefined;
    oldest.status = "generating";
    return { ...oldest, downloads: [...oldest.downloads] };
  }

  async list(filter: ExportJobListFilter) {
    const limit = filter.limit ?? 100;
    const now = new Date();
    const statuses = filter.statuses?.length ? new Set(filter.statuses) : null;
    const after = filter.after ?? null;
    return [...this.rows.values()]
      .filter(
        (r) =>
          r.surface === filter.surface &&
          (filter.tenantId === undefined || r.tenantId === filter.tenantId) &&
          (!statuses || statuses.has(wireStatusOf(r, now))) &&
          (!filter.dataset || r.dataset === filter.dataset),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
      .filter(
        (r) =>
          !after ||
          r.createdAt.getTime() < after.createdAt.getTime() ||
          (r.createdAt.getTime() === after.createdAt.getTime() && r.id < after.id),
      )
      .slice(0, limit)
      .map((r) => ({ ...r, downloads: [...r.downloads] }));
  }
}

// ── Postgres store ──────────────────────────────────────────────────────────

function rowToRecord(row: any): ExportJobRecord {
  return {
    ...row,
    fields: Array.isArray(row.fields) ? row.fields : [],
    downloads: Array.isArray(row.downloads) ? row.downloads : [],
  } as ExportJobRecord;
}

class PostgresExportJobStore implements ExportJobStore {
  constructor(private readonly db: any) {}

  async create(input: CreateExportJobInput): Promise<ExportJobRecord> {
    const [row] = await this.db
      .insert(exportJobs)
      .values({
        surface: input.surface,
        dataset: input.dataset,
        tenantId: input.tenantId,
        requestedBy: input.requestedBy,
        requestedByRole: input.requestedByRole,
        scopeSummary: input.scopeSummary,
        fields: input.fields,
        filters: input.filters,
        reason: input.reason,
        reference: input.reference,
        status: input.status ?? "queued",
        policyFlagged: input.policyFlagged ?? false,
      })
      .returning();
    return rowToRecord(row);
  }

  async update(id: string, patch: Partial<ExportJobRecord>) {
    const [row] = await this.db
      .update(exportJobs)
      .set(patch)
      .where(eq(exportJobs.id, id))
      .returning();
    return row ? rowToRecord(row) : undefined;
  }

  async getById(id: string) {
    const [row] = await this.db.select().from(exportJobs).where(eq(exportJobs.id, id));
    return row ? rowToRecord(row) : undefined;
  }

  async claimNextQueued() {
    // Oldest-first compare-and-swap claim: the `status = 'queued'` guard in
    // the UPDATE means a row can only be claimed once even with concurrent
    // workers — the loser's UPDATE matches zero rows and moves on.
    const candidates = (await this.db
      .select({ id: exportJobs.id })
      .from(exportJobs)
      .where(eq(exportJobs.status, "queued"))
      .orderBy(exportJobs.createdAt)
      .limit(5)) as { id: string }[];
    for (const c of candidates) {
      const [row] = await this.db
        .update(exportJobs)
        .set({ status: "generating" })
        .where(and(eq(exportJobs.id, c.id), eq(exportJobs.status, "queued")))
        .returning();
      if (row) return rowToRecord(row);
    }
    return undefined;
  }

  async list(filter: ExportJobListFilter) {
    // tenantId undefined ⇒ surface-wide (platform queue); null pins the
    // NULL-tenant rows; a string pins that tenant's rows.
    const where: SQL[] = [eq(exportJobs.surface, filter.surface)];
    if (filter.tenantId !== undefined) {
      where.push(filter.tenantId === null ? isNull(exportJobs.tenantId) : eq(exportJobs.tenantId, filter.tenantId));
    }
    if (filter.dataset) where.push(eq(exportJobs.dataset, filter.dataset));
    if (filter.statuses?.length) {
      // WIRE statuses: "expired" is also a ready job past expires_at, and
      // "ready" excludes those — the same rule jobToWire applies.
      // expires_at is `timestamp` (no zone) holding UTC wall time.
      const nowUtc = sql`(now() AT TIME ZONE 'UTC')`;
      const notExpired = sql`(${exportJobs.expiresAt} IS NULL OR ${exportJobs.expiresAt} >= ${nowUtc})`;
      const parts = filter.statuses.map((st): SQL => {
        if (st === "expired") {
          return sql`(${exportJobs.status} = 'expired' OR (${exportJobs.status} = 'ready' AND ${exportJobs.expiresAt} < ${nowUtc}))`;
        }
        if (st === "ready") return sql`(${exportJobs.status} = 'ready' AND ${notExpired})`;
        return eq(exportJobs.status, st === "awaiting-review" ? "awaiting_review" : st);
      });
      where.push(parts.length === 1 ? parts[0] : or(...parts)!);
    }
    // created_at is `timestamp` (no zone, UTC wall time). Keyset compares at
    // MILLISECOND precision so a JS-Date cursor never skips or repeats rows.
    const createdMs = sql`date_trunc('milliseconds', ${exportJobs.createdAt})`;
    if (filter.after) {
      const at = sql`(${filter.after.createdAt.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
      where.push(
        sql`(${createdMs} < ${at} OR (${createdMs} = ${at} AND ${exportJobs.id} < ${filter.after.id}))`,
      );
    }
    const rows = (await this.db
      .select()
      .from(exportJobs)
      .where(and(...where))
      .orderBy(sql`${createdMs} DESC`, sql`${exportJobs.id} DESC`)
      .limit(filter.limit ?? 100)) as any[];
    return rows.map(rowToRecord);
  }
}

export function selectExportJobStore(db: any | null | undefined): ExportJobStore {
  if (db) return new PostgresExportJobStore(db);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "data-governance-svc: DATABASE_URL is required in production — export jobs must be durable",
    );
  }
  return new InMemoryExportJobStore();
}

let STORE: ExportJobStore = new InMemoryExportJobStore();

export function initExportJobStoreFromDb(db: any | null | undefined): void {
  STORE = selectExportJobStore(db);
}

export function clearExportJobStoreForTest(): void {
  STORE = new InMemoryExportJobStore();
}

export const exportJobStore = {
  create: (i: CreateExportJobInput) => STORE.create(i),
  /**
   * True when jobs persist in Postgres (always, in production). Only then
   * can a create share a transaction with its audit row and receipt.
   */
  isDurable: () => STORE instanceof PostgresExportJobStore,
  /** Create through a caller's transaction handle (Postgres store only). */
  createWith: (handle: unknown, i: CreateExportJobInput) =>
    new PostgresExportJobStore(handle).create(i),
  update: (id: string, p: Partial<ExportJobRecord>) => STORE.update(id, p),
  getById: (id: string) => STORE.getById(id),
  list: (f: ExportJobListFilter) => STORE.list(f),
  claimNextQueued: () => STORE.claimNextQueued(),
};
