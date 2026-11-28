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
 *
 * D-11: promotion makes a REAL learner. Each row goes through identity-svc's
 * roster upsert (`/internal/roster/users/upsert`, provider "csv") — the same
 * path SIS and OneRoster use — which creates the learner user, the learners
 * row and the placeholder family, claims the district's enterprise seat and
 * writes the per-learner contract plan assignment, in one transaction, under
 * the district's student-data consent. A `school_learners` row is kept only
 * for rows identity-svc accepted, and records the learner id it returned.
 * The CSV carries no class or teacher, so no `learner_teachers` link is made
 * here: classroom rostering links teachers to the learners of their class.
 */
import { enterpriseSeatAssignments, learnerImportJobs, learnerImportRecords, rosterEntityLinks, schoolLearners, schools, seatPools } from "@aivo/db";
import type { NormalizedLearner, ImportProgress } from "@aivo/learner-import";
import { internalServiceToken } from "@aivo/security/internal-service-token";
import { and, eq, sql, inArray } from "drizzle-orm";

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
  /** D-13: the contract seat identity-svc reported; absent when it reported none. */
  seat?: RosterStudentSeat;
}

export interface PromotionResult {
  promoted: number;
  failed: number;
  /** D-13: promoted learners identity-svc created or updated without a contract seat. */
  seatless: number;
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

/** The contract seat identity-svc reports for a rostered student (D-13). */
export type RosterStudentSeat = { assigned: true } | { assigned: false; reason: string };

/** The outcome identity-svc's roster upsert gives one CSV student. */
export type RosterStudentOutcome =
  | { ok: true; learnerId: string; created: boolean; seat?: RosterStudentSeat }
  | { ok: false; code: string };

function parseRosterSeat(raw: unknown): RosterStudentSeat | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const seat = raw as { assigned?: unknown; reason?: unknown };
  if (seat.assigned === true) return { assigned: true };
  if (seat.assigned === false) return { assigned: false, reason: typeof seat.reason === "string" ? seat.reason : "unknown" };
  return undefined;
}

/** Writes one CSV student through identity-svc's roster upsert. */
export interface RosterStudentWriter {
  upsertStudent(input: {
    tenantId: string;
    /** The org sourcedId that maps to the school (see `ensureSchoolOrgLink`). */
    orgSourcedId: string;
    sourcedId: string;
    row: NormalizedLearner;
  }): Promise<RosterStudentOutcome>;
}

/** Provider and id namespace for admin-console CSV imports in roster links. */
const ADMIN_CSV_PROVIDER = "csv";
const adminCsvOrgSourcedId = (schoolId: string) => `aivo-admin-csv:school:${schoolId}`;
const adminCsvStudentSourcedId = (schoolId: string, externalId: string) =>
  `aivo-admin-csv:${schoolId}:${externalId}`.slice(0, 255);

function identityBaseUrl(): string {
  const v = process.env.IDENTITY_SVC_URL;
  if (v) return v;
  if (process.env.NODE_ENV === "production") throw new Error("admin-svc: IDENTITY_SVC_URL must be set in production");
  return "http://localhost:3001";
}

/** The default writer: HTTP to identity-svc with the internal service token. */
function httpRosterStudentWriter(opts: { baseUrl?: string; fetchImpl?: typeof fetch } = {}): RosterStudentWriter {
  const fetchImpl = opts.fetchImpl ?? fetch;
  return {
    async upsertStudent({ tenantId, orgSourcedId, sourcedId, row }) {
      let res: Response;
      try {
        res = await fetchImpl(new URL("/internal/roster/users/upsert", opts.baseUrl ?? identityBaseUrl()).toString(), {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${internalServiceToken()}` },
          body: JSON.stringify({
            tenantId,
            provider: ADMIN_CSV_PROVIDER,
            record: {
              sourcedId,
              givenName: row.first_name,
              familyName: row.last_name ?? "",
              primaryRole: "student",
              grades: row.grade != null ? [String(row.grade)] : [],
              orgSourcedIds: [orgSourcedId],
            },
          }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        return { ok: false, code: "identity_unreachable" };
      }
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok && body.ok === true && typeof body.learnerId === "string") {
        return { ok: true, learnerId: body.learnerId, created: body.created === true, seat: parseRosterSeat(body.seat) };
      }
      if (res.ok && body.skipped) return { ok: false, code: String(body.skipped) };
      const code = typeof body.code === "string" ? body.code : typeof body.error === "string" ? body.error : `identity_http_${res.status}`;
      return { ok: false, code };
    },
  };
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
    return { promoted, failed, seatless: 0, results };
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
  private readonly roster: RosterStudentWriter;
  constructor(
    private readonly db: any,
    opts: { roster?: RosterStudentWriter } = {},
  ) {
    this.roster = opts.roster ?? httpRosterStudentWriter();
  }

  /**
   * The org roster link that tells identity-svc which school a CSV student
   * belongs to (it resolves schools only through `roster_entity_links`).
   */
  private async ensureSchoolOrgLink(tenantId: string, schoolId: string): Promise<string> {
    const sourcedId = adminCsvOrgSourcedId(schoolId);
    const [existing] = await this.db
      .select({ id: rosterEntityLinks.id })
      .from(rosterEntityLinks)
      .where(
        and(
          eq(rosterEntityLinks.tenantId, tenantId),
          eq(rosterEntityLinks.provider, ADMIN_CSV_PROVIDER),
          eq(rosterEntityLinks.entityKind, "orgs"),
          eq(rosterEntityLinks.sourcedId, sourcedId),
        ),
      )
      .limit(1);
    if (!existing) {
      await this.db.insert(rosterEntityLinks).values({
        tenantId,
        provider: ADMIN_CSV_PROVIDER,
        entityKind: "orgs",
        sourcedId,
        schoolId,
        attributes: { source: "admin_console_csv_import" },
      });
    }
    return sourcedId;
  }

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
    if (externalIds.length === 0) return { promoted: 0, failed: 0, seatless: 0, results: [] };

    const [school] = await this.db
      .select({ id: schools.id, tenantId: schools.tenantId })
      .from(schools)
      .where(eq(schools.id, schoolId))
      .limit(1);
    if (!school) {
      return {
        promoted: 0,
        failed: externalIds.length,
        seatless: 0,
        results: externalIds.map((externalId) => ({ externalId, status: "failed" as const, error: "school_not_found" })),
      };
    }

    // Snapshot which of the requested rows exist in staging for this school.
    const staged: Array<{ externalId: string; data: unknown }> = await this.db
      .select({ externalId: learnerImportRecords.externalId, data: learnerImportRecords.data })
      .from(learnerImportRecords)
      .where(eq(learnerImportRecords.schoolId, schoolId));
    const stagedByExternalId = new Map(staged.map((r) => [r.externalId, r.data as NormalizedLearner]));

    const orgSourcedId = await this.ensureSchoolOrgLink(school.tenantId, schoolId);

    // 1. Make each learner REAL in identity-svc (learner + seat + plan, one
    //    transaction there). A row identity-svc refuses is a per-row failure
    //    with its code (seat_pool_exhausted, consent_basis_missing, ...).
    const results: PromotionRowResult[] = [];
    const accepted: Array<{ row: NormalizedLearner; learnerId: string; created: boolean }> = [];
    for (const externalId of externalIds) {
      const row = stagedByExternalId.get(externalId);
      if (row === undefined) {
        results.push({ externalId, status: "failed", error: "not_in_staging" });
        continue;
      }
      const outcome = await this.roster.upsertStudent({
        tenantId: school.tenantId,
        orgSourcedId,
        sourcedId: adminCsvStudentSourcedId(schoolId, externalId),
        row,
      });
      if (!outcome.ok) {
        results.push({ externalId, status: "failed", error: outcome.code });
        continue;
      }
      accepted.push({ row, learnerId: outcome.learnerId, created: outcome.created });
      results.push({
        externalId,
        status: outcome.created ? "created" : "updated",
        learnerId: outcome.learnerId,
        ...(outcome.seat ? { seat: outcome.seat } : {}),
      });
    }

    // 2. Keep the school's import directory row only for learners that exist.
    if (accepted.length > 0) {
      const toUpsert = accepted.map(({ row, learnerId }) => ({
        ...toRealLearner(schoolId, row),
        data: { ...(row as unknown as Record<string, unknown>), learnerId },
      }));
      await this.db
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
        });
    }

    const promoted = results.filter((r) => r.status !== "failed").length;
    const seatless = results.filter((r) => r.status !== "failed" && r.seat?.assigned === false).length;
    return { promoted, failed: results.length - promoted, seatless, results };
  }

  async countLearners(schoolId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(schoolLearners)
      .where(eq(schoolLearners.schoolId, schoolId));
    return Number(rows[0]?.count ?? 0);
  }

  async getSeatContext(schoolId: string): Promise<{ seatLimit: number | null; used: number }> {
    // Resolve the tenant + legacy seat_limit for this school.
    const [school] = await this.db
      .select({ tenantId: schools.tenantId, seatLimit: sql<number | null>`t.seat_limit` })
      .from(schools)
      .leftJoin(sql`tenants t`, sql`t.id = ${schools.tenantId}`)
      .where(eq(schools.id, schoolId))
      .limit(1);
    if (!school) return { seatLimit: null, used: 0 };
    // D-10 / D-11: the seat pool is the source of truth (identity-svc claims
    // against it); the legacy tenant seat_limit is used only when no pool
    // exists. Used seats are active enterprise seat assignments, not
    // school_learners rows. identity-svc still enforces the pool per row, so
    // this is a pre-check that rejects obvious overflow up front.
    const [pool] = await this.db
      .select({ total: seatPools.total, hardCap: seatPools.hardCap })
      .from(seatPools)
      .where(eq(seatPools.tenantId, school.tenantId))
      .limit(1);
    const seatLimit =
      pool != null
        ? Number(pool.hardCap ?? pool.total)
        : school.seatLimit == null
          ? null
          : Number(school.seatLimit);
    const rows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(enterpriseSeatAssignments)
      .where(and(eq(enterpriseSeatAssignments.tenantId, school.tenantId), eq(enterpriseSeatAssignments.status, "active")));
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
