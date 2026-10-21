/**
 * Durable DSAR export-artifact store (PR3-P1-08), mirroring dsar-store's
 * in-memory + Postgres split: dev/tests tolerate the in-memory store,
 * production requires the Postgres-backed one (selectExportArtifactStore
 * fails closed). Download tokens are single-use and expiring; only the
 * sha256 of a token is ever stored.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { dsarErasureFences, dsarExportArtifacts } from "@aivo/db";

export interface ExportArtifactRecord {
  id: string;
  dsarId: string | null;
  tenantId: string | null;
  subjectId: string;
  subjectType: string;
  regulation: string;
  scope: Record<string, unknown>;
  /**
   * `partial` (GL-F02) is a terminal, DELIVERABLE-BUT-INCOMPLETE state: the
   * fan-out did not cover every required data owner, so the artifact must
   * never be presented as a fulfilled full-scope export. Distinct from
   * `failed` (nothing usable was produced).
   */
  status: "queued" | "building" | "ready" | "partial" | "failed" | "erased" | "expired";
  manifest: Record<string, unknown>;
  checksum: string | null;
  storageRef: string | null;
  sizeBytes: number | null;
  downloadTokenHash: string | null;
  downloadExpiresAt: Date | null;
  downloadedAt: Date | null;
  error: string | null;
  createdAt: Date;
  completedAt: Date | null;
}

export interface CreateArtifactInput {
  dsarId?: string | null;
  tenantId?: string | null;
  subjectId: string;
  subjectType?: string;
  regulation?: string;
  scope?: Record<string, unknown>;
}

export interface ErasureFenceState {
  subjectId: string;
  generation: number;
  active: boolean;
}

export interface ExportArtifactStore {
  create(input: CreateArtifactInput): Promise<ExportArtifactRecord>;
  update(id: string, patch: Partial<ExportArtifactRecord>): Promise<ExportArtifactRecord | undefined>;
  /**
   * Compare-and-set transition (B14): the patch applies ONLY while the row's
   * status is one of `expect`; returns undefined when the CAS lost. With
   * `requireNoActiveFence`, the same single UPDATE also requires that no
   * active erasure fence exists for the artifact's subject — the check and
   * the write are one atomic statement, so a purge that raised the fence
   * strictly before this call can never lose to a paused exporter.
   */
  updateIf(
    id: string,
    expect: ExportArtifactRecord["status"][],
    patch: Partial<ExportArtifactRecord>,
    opts?: { requireNoActiveFence?: boolean; expectedTokenHash?: string | null },
  ): Promise<ExportArtifactRecord | undefined>;
  /** Atomically consume this exact token generation BEFORE releasing any bytes. */
  claimDownload(id: string, tokenHash: string, now: Date): Promise<ExportArtifactRecord | undefined>;
  downloadClaimCurrent(id: string, tokenHash: string, now: Date): Promise<boolean>;
  getById(id: string): Promise<ExportArtifactRecord | undefined>;
  latestReadyForDsar(dsarId: string): Promise<ExportArtifactRecord | undefined>;
  listBySubject(subjectId: string): Promise<ExportArtifactRecord[]>;
  /** Raise (or re-raise) the subject's durable erasure fence; increments generation. */
  raiseErasureFence(subjectId: string): Promise<ErasureFenceState>;
  /** Current fence state; undefined when no fence was ever raised. */
  getErasureFence(subjectId: string): Promise<ErasureFenceState | undefined>;
  /** Audit-mark the purge's verified completion; the fence stays active. */
  markErasureFenceCompleted(subjectId: string): Promise<void>;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function mintDownloadToken(): string {
  return randomBytes(32).toString("hex");
}

export function tokenMatches(presented: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  const a = Buffer.from(hashToken(presented), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// ── In-memory store (dev/tests) ────────────────────────────────────────────

class InMemoryExportArtifactStore implements ExportArtifactStore {
  private rows = new Map<string, ExportArtifactRecord>();
  private fences = new Map<string, ErasureFenceState>();
  private seq = 0;

  async create(input: CreateArtifactInput): Promise<ExportArtifactRecord> {
    const id = `exa-${++this.seq}-${randomBytes(6).toString("hex")}`;
    const row: ExportArtifactRecord = {
      id,
      dsarId: input.dsarId ?? null,
      tenantId: input.tenantId ?? null,
      subjectId: input.subjectId,
      subjectType: input.subjectType ?? "learner",
      regulation: input.regulation ?? "gdpr",
      scope: input.scope ?? {},
      status: "queued",
      manifest: {},
      checksum: null,
      storageRef: null,
      sizeBytes: null,
      downloadTokenHash: null,
      downloadExpiresAt: null,
      downloadedAt: null,
      error: null,
      createdAt: new Date(),
      completedAt: null,
    };
    this.rows.set(id, row);
    return { ...row };
  }
  async update(id: string, patch: Partial<ExportArtifactRecord>) {
    const row = this.rows.get(id);
    if (!row) return undefined;
    Object.assign(row, patch);
    return { ...row };
  }
  async updateIf(
    id: string,
    expect: ExportArtifactRecord["status"][],
    patch: Partial<ExportArtifactRecord>,
    opts?: { requireNoActiveFence?: boolean; expectedTokenHash?: string | null },
  ) {
    const row = this.rows.get(id);
    if (!row) return undefined;
    if (!expect.includes(row.status)) return undefined;
    if (opts?.requireNoActiveFence && this.fences.get(row.subjectId)?.active) return undefined;
    if (opts && "expectedTokenHash" in opts && row.downloadTokenHash !== opts.expectedTokenHash) return undefined;
    Object.assign(row, patch);
    return { ...row };
  }
  async claimDownload(id: string, tokenHash: string, now: Date) {
    const row = this.rows.get(id);
    if (!row || row.status !== "ready" || !row.storageRef || row.downloadTokenHash !== tokenHash || row.downloadedAt || !row.downloadExpiresAt || row.downloadExpiresAt <= now || this.fences.get(row.subjectId)?.active) return undefined;
    row.downloadedAt = now;
    return { ...row };
  }
  async downloadClaimCurrent(id: string, tokenHash: string, now: Date) {
    const row = this.rows.get(id);
    return !!(row && row.status === "ready" && row.downloadTokenHash === tokenHash && row.downloadedAt && row.downloadExpiresAt && row.downloadExpiresAt > now && !this.fences.get(row.subjectId)?.active);
  }
  async getById(id: string) {
    const row = this.rows.get(id);
    return row ? { ...row } : undefined;
  }
  async latestReadyForDsar(dsarId: string) {
    return [...this.rows.values()]
      .filter((r) => r.dsarId === dsarId && r.status === "ready")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  }
  async listBySubject(subjectId: string) {
    return [...this.rows.values()].filter((r) => r.subjectId === subjectId).map((r) => ({ ...r }));
  }
  async raiseErasureFence(subjectId: string) {
    const existing = this.fences.get(subjectId);
    const next: ErasureFenceState = {
      subjectId,
      generation: (existing?.generation ?? 0) + 1,
      active: true,
    };
    this.fences.set(subjectId, next);
    return { ...next };
  }
  async getErasureFence(subjectId: string) {
    const fence = this.fences.get(subjectId);
    return fence ? { ...fence } : undefined;
  }
  async markErasureFenceCompleted(_subjectId: string) {
    // audit timestamp only — no in-memory state to change beyond `active`.
  }
}

// ── Postgres store ──────────────────────────────────────────────────────────

class PostgresExportArtifactStore implements ExportArtifactStore {
  constructor(private readonly db: any) {}

  async create(input: CreateArtifactInput): Promise<ExportArtifactRecord> {
    const [row] = await this.db
      .insert(dsarExportArtifacts)
      .values({
        dsarId: input.dsarId ?? null,
        tenantId: input.tenantId ?? null,
        subjectId: input.subjectId,
        subjectType: input.subjectType ?? "learner",
        regulation: input.regulation ?? "gdpr",
        scope: input.scope ?? {},
        status: "queued",
      })
      .returning();
    return row as ExportArtifactRecord;
  }
  async update(id: string, patch: Partial<ExportArtifactRecord>) {
    const [row] = await this.db
      .update(dsarExportArtifacts)
      .set(patch)
      .where(eq(dsarExportArtifacts.id, id))
      .returning();
    return row as ExportArtifactRecord | undefined;
  }
  async updateIf(
    id: string,
    expect: ExportArtifactRecord["status"][],
    patch: Partial<ExportArtifactRecord>,
    opts?: { requireNoActiveFence?: boolean; expectedTokenHash?: string | null },
  ) {
    const conditions = [
      eq(dsarExportArtifacts.id, id),
      inArray(dsarExportArtifacts.status, expect),
    ];
    if (opts?.requireNoActiveFence) {
      // One atomic UPDATE: the fence subquery is evaluated by the same
      // statement that writes, so a fence committed before this call always
      // wins — across processes and restarts.
      conditions.push(
        sql`NOT EXISTS (SELECT 1 FROM ${dsarErasureFences} WHERE ${dsarErasureFences.subjectId} = ${dsarExportArtifacts.subjectId} AND ${dsarErasureFences.active} = true)`,
      );
    }
    if (opts && "expectedTokenHash" in opts) conditions.push(opts.expectedTokenHash === null ? isNull(dsarExportArtifacts.downloadTokenHash) : eq(dsarExportArtifacts.downloadTokenHash, opts.expectedTokenHash!));
    const [row] = await this.db
      .update(dsarExportArtifacts)
      .set(patch)
      .where(and(...conditions))
      .returning();
    return row as ExportArtifactRecord | undefined;
  }
  private downloadConditions(id: string, tokenHash: string, now: Date) {
    return and(eq(dsarExportArtifacts.id, id), eq(dsarExportArtifacts.status, "ready"),
      eq(dsarExportArtifacts.downloadTokenHash, tokenHash), gt(dsarExportArtifacts.downloadExpiresAt, now),
      sql`${dsarExportArtifacts.storageRef} IS NOT NULL`,
      sql`NOT EXISTS (SELECT 1 FROM ${dsarErasureFences} WHERE ${dsarErasureFences.subjectId} = ${dsarExportArtifacts.subjectId} AND ${dsarErasureFences.active} = true)`);
  }
  async claimDownload(id: string, tokenHash: string, now: Date) {
    const [row] = await this.db.update(dsarExportArtifacts).set({ downloadedAt: now })
      .where(and(this.downloadConditions(id, tokenHash, now), isNull(dsarExportArtifacts.downloadedAt))).returning();
    return row as ExportArtifactRecord | undefined;
  }
  async downloadClaimCurrent(id: string, tokenHash: string, now: Date) {
    const rows = await this.db.select({ id: dsarExportArtifacts.id }).from(dsarExportArtifacts)
      .where(and(this.downloadConditions(id, tokenHash, now), sql`${dsarExportArtifacts.downloadedAt} IS NOT NULL`));
    return rows.length === 1;
  }
  async raiseErasureFence(subjectId: string) {
    const [row] = await this.db
      .insert(dsarErasureFences)
      .values({ subjectId, generation: 1, active: true })
      .onConflictDoUpdate({
        target: dsarErasureFences.subjectId,
        set: {
          generation: sql`${dsarErasureFences.generation} + 1`,
          active: true,
          raisedAt: new Date(),
          releasedAt: null,
        },
      })
      .returning();
    return {
      subjectId: row.subjectId,
      generation: row.generation,
      active: row.active,
    } as ErasureFenceState;
  }
  async getErasureFence(subjectId: string) {
    const [row] = await this.db
      .select()
      .from(dsarErasureFences)
      .where(eq(dsarErasureFences.subjectId, subjectId));
    if (!row) return undefined;
    return { subjectId: row.subjectId, generation: row.generation, active: row.active } as ErasureFenceState;
  }
  async markErasureFenceCompleted(subjectId: string) {
    await this.db
      .update(dsarErasureFences)
      .set({ completedAt: new Date() })
      .where(eq(dsarErasureFences.subjectId, subjectId));
  }
  async getById(id: string) {
    const [row] = await this.db.select().from(dsarExportArtifacts).where(eq(dsarExportArtifacts.id, id));
    return row as ExportArtifactRecord | undefined;
  }
  async latestReadyForDsar(dsarId: string) {
    const rows = (await this.db
      .select()
      .from(dsarExportArtifacts)
      .where(eq(dsarExportArtifacts.dsarId, dsarId))) as ExportArtifactRecord[];
    return rows
      .filter((r) => r.status === "ready")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
  }
  async listBySubject(subjectId: string) {
    return (await this.db
      .select()
      .from(dsarExportArtifacts)
      .where(eq(dsarExportArtifacts.subjectId, subjectId))) as ExportArtifactRecord[];
  }
}

export function selectExportArtifactStore(db: any | null | undefined): ExportArtifactStore {
  if (db) return new PostgresExportArtifactStore(db);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "data-governance-svc: DATABASE_URL is required in production — DSAR export artifacts must be durable",
    );
  }
  return new InMemoryExportArtifactStore();
}

let STORE: ExportArtifactStore = new InMemoryExportArtifactStore();

export function initExportArtifactStoreFromDb(db: any | null | undefined): void {
  STORE = selectExportArtifactStore(db);
}

export function clearExportArtifactStoreForTest(): void {
  STORE = new InMemoryExportArtifactStore();
}

export const exportArtifactStore = {
  create: (i: CreateArtifactInput) => STORE.create(i),
  update: (id: string, p: Partial<ExportArtifactRecord>) => STORE.update(id, p),
  updateIf: (
    id: string,
    expect: ExportArtifactRecord["status"][],
    p: Partial<ExportArtifactRecord>,
    opts?: { requireNoActiveFence?: boolean; expectedTokenHash?: string | null },
  ) => STORE.updateIf(id, expect, p, opts),
  claimDownload: (id: string, tokenHash: string, now: Date) => STORE.claimDownload(id, tokenHash, now),
  downloadClaimCurrent: (id: string, tokenHash: string, now: Date) => STORE.downloadClaimCurrent(id, tokenHash, now),
  getById: (id: string) => STORE.getById(id),
  latestReadyForDsar: (dsarId: string) => STORE.latestReadyForDsar(dsarId),
  listBySubject: (subjectId: string) => STORE.listBySubject(subjectId),
  raiseErasureFence: (subjectId: string) => STORE.raiseErasureFence(subjectId),
  getErasureFence: (subjectId: string) => STORE.getErasureFence(subjectId),
  markErasureFenceCompleted: (subjectId: string) => STORE.markErasureFenceCompleted(subjectId),
};

