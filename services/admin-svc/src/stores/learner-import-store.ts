/**
 * Learner bulk-import persistence for the school-admin console.
 *
 * Two durable concerns:
 *   - import jobs (resumable cursor + status), keyed by jobId
 *   - imported learner rows, upserted idempotently by (schoolId, external_id)
 *
 * The @aivo/learner-import engine's `apply` callback is synchronous, so the
 * route pre-loads existing external_ids for sync classification, stages the
 * processed rows, then calls `upsertLearners` once the chunked run finishes.
 * Follows the dpa-store precedent: in-memory for tests / local dev, Postgres
 * for production.
 */
import { learnerImportJobs, learnerImportRecords, schoolLearners, schools } from "@aivo/db";
import type { NormalizedLearner, ImportProgress } from "@aivo/learner-import";
import { eq, sql, inArray } from "drizzle-orm";

export type JobStatus = "pending" | "running" | "done" | "failed";

export interface ImportJobRecord {
  jobId: string;
  schoolId: string;
  status: JobStatus;
  progress: ImportProgress;
  errors?: string[] | null;
}

/** Per-row result of promoting a staged import row into a real learner. */
export interface PromotionRowResult {
  externalId: string;
  status: "created" | "updated" | "failed";
  learnerId?: string;
  error?: string;
}

export interface PromotionResult {
  promoted: number;
  failed: number;
  results: PromotionRowResult[];
}

export interface LearnerImportStore {
  getJob(jobId: string): Promise<ImportJobRecord | undefined>;
  saveJob(job: ImportJobRecord): Promise<void>;
  existingExternalIds(schoolId: string): Promise<Set<string>>;
  upsertLearners(schoolId: string, rows: NormalizedLearner[]): Promise<void>;
  /**
   * Promote staged rows into REAL learner records (transactional, idempotent on
   * (schoolId, external_id)). Only rows that exist in staging for the school are
   * promoted; a per-row failure is captured in the result rather than aborting
   * the whole batch. Returns per-row outcomes so the caller can surface partial
   * failures.
   */
  promoteLearners(schoolId: string, externalIds: string[]): Promise<PromotionResult>;
  /** Count of REAL (promoted) learners for a school. */
  countLearners(schoolId: string): Promise<number>;
  /**
   * Seat context for enforcing the license cap on import: the tenant's
   * `seat_limit` (null = unlimited / unmetered) and the current promoted-learner
   * count across ALL schools in the same tenant. Used to block a bulk import
   * from silently exceeding the seats the org paid for.
   */
  getSeatContext(schoolId: string): Promise<{ seatLimit: number | null; used: number }>;
}

/** Cap staged rows to the available seats. Returns which external_ids to promote and which to reject. */
export function planSeatAllocation(
  seat: { seatLimit: number | null; used: number },
  existingIds: Set<string>,
  stagedExternalIds: string[],
): { allowed: string[]; rejected: string[] } {
  // Updates to already-promoted learners never consume a new seat.
  const newAdds = stagedExternalIds.filter((id) => !existingIds.has(id));
  const updates = stagedExternalIds.filter((id) => existingIds.has(id));
  if (seat.seatLimit == null) return { allowed: stagedExternalIds, rejected: [] };
  const available = Math.max(0, seat.seatLimit - seat.used);
  const allowedNew = newAdds.slice(0, available);
  const rejected = newAdds.slice(available);
  return { allowed: [...updates, ...allowedNew], rejected };
}

/** Map a validated import row to the real school-learner column shape. */
function toRealLearner(schoolId: string, row: NormalizedLearner) {
  return {
    schoolId,
    importExternalId: row.external_id,
    firstName: row.first_name,
    lastName: row.last_name ?? "",
    grade: row.grade != null ? String(row.grade) : null,
    dob: row.dob ?? null,
    parentEmail: row.email_parent ?? null,
    languagePref: row.language_pref ?? null,
    iepFlag: row.iep_flag ? "true" : "false",
    data: row as unknown as Record<string, unknown>,
  };
}

let inMemoryLearnerSeq = 0;

export class InMemoryLearnerImportStore implements LearnerImportStore {
  private readonly jobs = new Map<string, ImportJobRecord>();
  private readonly learners = new Map<string, Map<string, NormalizedLearner>>();
  // Real (promoted) learners: schoolId -> externalId -> { id, row }.
  private readonly promoted = new Map<
    string,
    Map<string, { id: string; row: NormalizedLearner }>
  >();

  private forSchool(schoolId: string): Map<string, NormalizedLearner> {
    let store = this.learners.get(schoolId);
    if (!store) {
      store = new Map();
      this.learners.set(schoolId, store);
    }
    return store;
  }

  private promotedForSchool(
    schoolId: string,
  ): Map<string, { id: string; row: NormalizedLearner }> {
    let store = this.promoted.get(schoolId);
    if (!store) {
      store = new Map();
      this.promoted.set(schoolId, store);
    }
    return store;
  }

  async getJob(jobId: string): Promise<ImportJobRecord | undefined> {
    const job = this.jobs.get(jobId);
    return job ? { ...job } : undefined;
  }

  async saveJob(job: ImportJobRecord): Promise<void> {
    this.jobs.set(job.jobId, { ...job });
  }

  async existingExternalIds(schoolId: string): Promise<Set<string>> {
    return new Set(this.forSchool(schoolId).keys());
  }

  async upsertLearners(schoolId: string, rows: NormalizedLearner[]): Promise<void> {
    const store = this.forSchool(schoolId);
    for (const row of rows) store.set(row.external_id, row);
  }

  async promoteLearners(schoolId: string, externalIds: string[]): Promise<PromotionResult> {
    const staged = this.forSchool(schoolId);
    const real = this.promotedForSchool(schoolId);
    const results: PromotionRowResult[] = [];
    let promoted = 0;
    let failed = 0;
    for (const externalId of externalIds) {
      const row = staged.get(externalId);
      if (!row) {
        failed += 1;
        results.push({ externalId, status: "failed", error: "not_in_staging" });
        continue;
      }
      const existing = real.get(externalId);
      const id = existing?.id ?? `slr_${Date.now().toString(36)}_${(inMemoryLearnerSeq += 1)}`;
      real.set(externalId, { id, row });
      promoted += 1;
      results.push({ externalId, status: existing ? "updated" : "created", learnerId: id });
    }
    return { promoted, failed, results };
  }

  async countLearners(schoolId: string): Promise<number> {
    return this.promotedForSchool(schoolId).size;
  }

  /** Test-settable seat cap; the in-memory store treats all schools as one tenant. */
  seatLimit: number | null = null;

  async getSeatContext(_schoolId: string): Promise<{ seatLimit: number | null; used: number }> {
    let used = 0;
    for (const m of this.promoted.values()) used += m.size;
    return { seatLimit: this.seatLimit, used };
  }

  clear(): void {
    this.jobs.clear();
    this.learners.clear();
    this.promoted.clear();
    this.seatLimit = null;
  }
}

export class PostgresLearnerImportStore implements LearnerImportStore {
  constructor(private readonly db: any) {}

  async getJob(jobId: string): Promise<ImportJobRecord | undefined> {
    const rows = await this.db
      .select()
      .from(learnerImportJobs)
      .where(eq(learnerImportJobs.jobId, jobId))
      .limit(1);
    const row = rows[0];
    if (!row) return undefined;
    return {
      jobId: row.jobId,
      schoolId: row.schoolId,
      status: row.status as JobStatus,
      progress: row.progress as ImportProgress,
      errors: (row.errors as string[] | null) ?? null,
    };
  }

  async saveJob(job: ImportJobRecord): Promise<void> {
    await this.db
      .insert(learnerImportJobs)
      .values({
        jobId: job.jobId,
        schoolId: job.schoolId,
        status: job.status,
        progress: job.progress,
        errors: job.errors ?? null,
      })
      .onConflictDoUpdate({
        target: learnerImportJobs.jobId,
        set: {
          status: job.status,
          progress: job.progress,
          errors: job.errors ?? null,
          updatedAt: new Date(),
        },
      });
  }

  async existingExternalIds(schoolId: string): Promise<Set<string>> {
    const rows = await this.db
      .select({ externalId: learnerImportRecords.externalId })
      .from(learnerImportRecords)
      .where(eq(learnerImportRecords.schoolId, schoolId));
    return new Set(rows.map((r: { externalId: string }) => r.externalId));
  }

  async upsertLearners(schoolId: string, rows: NormalizedLearner[]): Promise<void> {
    if (rows.length === 0) return;
    const values = rows.map((row) => ({
      schoolId,
      externalId: row.external_id,
      data: row,
    }));
    await this.db
      .insert(learnerImportRecords)
      .values(values)
      .onConflictDoUpdate({
        target: [learnerImportRecords.schoolId, learnerImportRecords.externalId],
        // In a bulk upsert, set the conflicting row's `data` to the incoming
        // value via the EXCLUDED pseudo-table.
        set: { data: sql`excluded.data`, updatedAt: new Date() },
      });
  }

  async promoteLearners(schoolId: string, externalIds: string[]): Promise<PromotionResult> {
    if (externalIds.length === 0) return { promoted: 0, failed: 0, results: [] };

    // One transaction so the promotion is all-or-nothing at the DB level; a row
    // that isn't actually in staging is a per-row failure, not a transaction
    // abort, so the batch still commits the rows that ARE valid.
    return this.db.transaction(async (tx: any) => {
      // Snapshot which of the requested rows exist in staging for this school.
      const staged: Array<{ externalId: string; data: unknown }> = await tx
        .select({
          externalId: learnerImportRecords.externalId,
          data: learnerImportRecords.data,
        })
        .from(learnerImportRecords)
        .where(eq(learnerImportRecords.schoolId, schoolId));
      const stagedByExternalId = new Map(staged.map((r) => [r.externalId, r.data]));

      // Which of the requested rows are already promoted (→ "updated" vs "created").
      const already: Array<{ importExternalId: string; id: string }> = await tx
        .select({
          importExternalId: schoolLearners.importExternalId,
          id: schoolLearners.id,
        })
        .from(schoolLearners)
        .where(eq(schoolLearners.schoolId, schoolId));
      const promotedIds = new Map(already.map((r) => [r.importExternalId, r.id]));

      const results: PromotionRowResult[] = [];
      const toUpsert: Array<ReturnType<typeof toRealLearner>> = [];
      for (const externalId of externalIds) {
        const data = stagedByExternalId.get(externalId);
        if (data === undefined) {
          results.push({ externalId, status: "failed", error: "not_in_staging" });
          continue;
        }
        toUpsert.push(toRealLearner(schoolId, data as NormalizedLearner));
        results.push({
          externalId,
          status: promotedIds.has(externalId) ? "updated" : "created",
          learnerId: promotedIds.get(externalId),
        });
      }

      if (toUpsert.length > 0) {
        const inserted: Array<{ id: string; importExternalId: string }> = await tx
          .insert(schoolLearners)
          .values(toUpsert)
          .onConflictDoUpdate({
            target: [schoolLearners.schoolId, schoolLearners.importExternalId],
            set: {
              firstName: sql`excluded.first_name`,
              lastName: sql`excluded.last_name`,
              grade: sql`excluded.grade`,
              dob: sql`excluded.dob`,
              parentEmail: sql`excluded.parent_email`,
              languagePref: sql`excluded.language_pref`,
              iepFlag: sql`excluded.iep_flag`,
              data: sql`excluded.data`,
              updatedAt: new Date(),
            },
          })
          .returning({ id: schoolLearners.id, importExternalId: schoolLearners.importExternalId });
        const idByExternalId = new Map(inserted.map((r) => [r.importExternalId, r.id]));
        for (const r of results) {
          if (r.status !== "failed") r.learnerId = idByExternalId.get(r.externalId) ?? r.learnerId;
        }
      }

      const promoted = results.filter((r) => r.status !== "failed").length;
      const failed = results.length - promoted;
      return { promoted, failed, results };
    });
  }

  async countLearners(schoolId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schoolLearners)
      .where(eq(schoolLearners.schoolId, schoolId));
    return Number(rows[0]?.count ?? 0);
  }

  async getSeatContext(schoolId: string): Promise<{ seatLimit: number | null; used: number }> {
    // Resolve the tenant + seat_limit for this school.
    const [school] = await this.db
      .select({ tenantId: schools.tenantId, seatLimit: sql<number | null>`t.seat_limit` })
      .from(schools)
      .leftJoin(sql`tenants t`, sql`t.id = ${schools.tenantId}`)
      .where(eq(schools.id, schoolId))
      .limit(1);
    if (!school) return { seatLimit: null, used: 0 };
    const seatLimit = school.seatLimit == null ? null : Number(school.seatLimit);
    // Count promoted learners across ALL schools in the same tenant, since the
    // seat cap is a tenant-wide license, not per-school.
    const tenantSchools = await this.db
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.tenantId, school.tenantId));
    const ids = tenantSchools.map((s: { id: string }) => s.id);
    if (ids.length === 0) return { seatLimit, used: 0 };
    const rows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schoolLearners)
      .where(inArray(schoolLearners.schoolId, ids));
    return { seatLimit, used: Number(rows[0]?.count ?? 0) };
  }
}

export function selectLearnerImportStore(db: any): LearnerImportStore {
  if (process.env.DATABASE_URL) return new PostgresLearnerImportStore(db);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "admin-svc: DATABASE_URL required in production. The in-memory LearnerImportStore " +
        "must NOT be used in production — import jobs and learner rows would be lost on restart.",
    );
  }
  return new InMemoryLearnerImportStore();
}
