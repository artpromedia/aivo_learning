/**
 * Durable DSAR export-artifact store (PR3-P1-08), mirroring dsar-store's
 * in-memory + Postgres split: dev/tests tolerate the in-memory store,
 * production requires the Postgres-backed one (selectExportArtifactStore
 * fails closed). Download tokens are single-use and expiring; only the
 * sha256 of a token is ever stored.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { dsarExportArtifacts } from "@aivo/db";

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

export interface ExportArtifactStore {
  create(input: CreateArtifactInput): Promise<ExportArtifactRecord>;
  update(id: string, patch: Partial<ExportArtifactRecord>): Promise<ExportArtifactRecord | undefined>;
  getById(id: string): Promise<ExportArtifactRecord | undefined>;
  latestReadyForDsar(dsarId: string): Promise<ExportArtifactRecord | undefined>;
  listBySubject(subjectId: string): Promise<ExportArtifactRecord[]>;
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
  getById: (id: string) => STORE.getById(id),
  latestReadyForDsar: (dsarId: string) => STORE.latestReadyForDsar(dsarId),
  listBySubject: (subjectId: string) => STORE.listBySubject(subjectId),
};
