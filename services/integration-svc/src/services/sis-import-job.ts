/**
 * SIS roster import job runner.
 *
 * Wires the `POST /api/sis/import-export` route into a durable job:
 *   1. Insert an `enterprise_sis_import_jobs` row (`status='queued'`) so the
 *      job is recoverable across process restarts.
 *   2. Kick off an async runner that turns the normalized export into per-row
 *      upsert calls against identity-svc (users) and tenant-svc (orgs/classes/
 *      enrollments) via `HttpRosterWriter`.
 *   3. Update the job row with running/succeeded/failed status and per-kind
 *      counters; record errors in `warnings_json`.
 *   4. Emit an audit event per entity kind so the rostering trail captures
 *      the upserts (best-effort; never breaks the route).
 *
 * Persistence + audit + writer are all injectable so unit tests can wire
 * fakes without standing up identity/tenant/audit services.
 */
import { eq } from "drizzle-orm";
import { enterpriseSisImportJobs } from "@aivo/db";
import type { AuditClient } from "@aivo/audit-client";
import {
  HttpRosterWriter,
  RecordingRosterWriter,
  type HttpRosterWriterConfig,
} from "../pipeline/load.js";
import type { RosterWriter } from "../pipeline/apply.js";
import type { EntityKind } from "../types/canonical.js";
import type {
  NormalizedRosterExport,
  SisSchool,
  SisTeacher,
  SisStudent,
  SisClass,
  SisEnrollment,
} from "./sis-provider-interface.js";

export interface SisImportJobActor {
  id: string;
  role: string;
  ip?: string;
  ua?: string;
}

export interface SisImportJobInput {
  tenantId: string;
  vendor: string;
  schools: SisSchool[];
  teachers: SisTeacher[];
  students: SisStudent[];
  classes: SisClass[];
  enrollments: SisEnrollment[];
  actor: SisImportJobActor;
}

export interface SisImportJobOptions {
  db: any;
  /**
   * Roster writer used to push rows into identity-svc / tenant-svc. Defaults
   * to an `HttpRosterWriter` built from env (IDENTITY_SVC_URL, TENANT_SVC_URL,
   * INTERNAL_SERVICE_TOKEN). When the env is incomplete we fall back to a
   * `RecordingRosterWriter` so the job still completes and counters land in
   * the import-jobs table — this keeps local/dev flows working without
   * standing up sibling services, while production wiring is gated by env.
   */
  writer?: RosterWriter;
  /** Audit emitter; defaults to the per-process service client. */
  audit?: AuditClient;
  /** Override new Date() in tests. */
  now?: () => Date;
  /** Background runner override (tests can run synchronously). */
  scheduler?: (run: () => Promise<void>) => void;
  /** Override fetch (used by the default HttpRosterWriter). */
  fetchImpl?: typeof fetch;
}

export interface SisImportJobHandle {
  jobId: string;
  status: string;
  enqueuedAt: string;
}

export interface SisImportJobRunResult {
  jobId: string;
  status: "succeeded" | "failed" | "partial";
  counts: Record<EntityKind, { attempted: number; succeeded: number; failed: number }>;
  warnings: Array<{ kind: EntityKind; sourcedId: string; message: string }>;
}

const KIND_ORDER: EntityKind[] = [
  "orgs",
  "terms",
  "courses",
  "classes",
  "users",
  "enrollments",
];

function defaultScheduler(run: () => Promise<void>): void {
  // setImmediate so the HTTP response lands first; never block on it.
  setImmediate(() => {
    run().catch(() => undefined);
  });
}

function buildDefaultWriter(
  tenantId: string,
  provider: string,
  fetchImpl?: typeof fetch,
): RosterWriter {
  const identitySvcUrl = process.env.IDENTITY_SVC_URL ?? "";
  const tenantSvcUrl = process.env.TENANT_SVC_URL ?? "";
  const serviceToken = process.env.INTERNAL_SERVICE_TOKEN ?? "";
  if (!identitySvcUrl || !tenantSvcUrl || !serviceToken) {
    return new RecordingRosterWriter();
  }
  const cfg: HttpRosterWriterConfig = {
    identitySvcUrl,
    tenantSvcUrl,
    serviceToken,
    tenantId,
    provider,
  };
  return new HttpRosterWriter(cfg, fetchImpl);
}

/**
 * Lazy import of the service audit client so this module doesn't require a
 * wired audit-svc just to be loaded by tests.
 */
async function loadDefaultAuditClient(): Promise<AuditClient | null> {
  try {
    const mod = await import("@aivo/audit-client");
    return mod.createServiceAuditClient({ defaultAllowlist: ["vendor", "kind", "count"] });
  } catch {
    return null;
  }
}

interface CanonicalRecords {
  orgs: Array<{ sourcedId: string }>;
  terms: Array<{ sourcedId: string }>;
  courses: Array<{ sourcedId: string }>;
  classes: Array<{ sourcedId: string }>;
  users: Array<{ sourcedId: string }>;
  enrollments: Array<{ sourcedId: string }>;
}

function toCanonical(input: SisImportJobInput): CanonicalRecords {
  // External ids are unique within (vendor, tenant); namespace per kind to
  // avoid collisions when the same id appears as both school and class.
  const orgs = input.schools.map((s) => ({ sourcedId: `${input.vendor}:school:${s.externalId}` }));
  const users = [
    ...input.teachers.map((t) => ({ sourcedId: `${input.vendor}:teacher:${t.externalId}` })),
    ...input.students.map((s) => ({ sourcedId: `${input.vendor}:student:${s.externalId}` })),
  ];
  const classes = input.classes.map((c) => ({
    sourcedId: `${input.vendor}:class:${c.externalId}`,
  }));
  const enrollments = input.enrollments.map((e) => ({
    sourcedId: `${input.vendor}:enr:${e.classExternalId}:${e.studentExternalId}`,
  }));
  return {
    orgs,
    terms: [],
    courses: [],
    classes,
    users,
    enrollments,
  };
}

/**
 * Enqueue a SIS import. Inserts the durable job row, schedules the async
 * runner, and returns the job handle immediately.
 */
export async function enqueueSisImportJob(
  input: SisImportJobInput,
  opts: SisImportJobOptions,
): Promise<SisImportJobHandle> {
  const now = (opts.now ?? (() => new Date()))();
  const [row] = await opts.db
    .insert(enterpriseSisImportJobs)
    .values({
      districtId: input.tenantId,
      status: "queued",
      schoolsCount: input.schools.length,
      classesCount: input.classes.length,
      studentsCount: input.students.length,
      enrollmentsCount: input.enrollments.length,
      warningsJson: [],
      startedAt: now,
    })
    .returning();

  const handle: SisImportJobHandle = {
    jobId: row.id,
    status: row.status,
    enqueuedAt: row.startedAt instanceof Date ? row.startedAt.toISOString() : String(row.startedAt),
  };

  const schedule = opts.scheduler ?? defaultScheduler;
  schedule(async () => {
    await runSisImportJob(row.id, input, opts).catch(() => undefined);
  });
  return handle;
}

/**
 * Run a queued SIS import job to completion (or terminal failure). Exported
 * so a startup watchdog can re-pick up `status='queued'` rows after a crash.
 */
export async function runSisImportJob(
  jobId: string,
  input: SisImportJobInput,
  opts: SisImportJobOptions,
): Promise<SisImportJobRunResult> {
  const writer =
    opts.writer ?? buildDefaultWriter(input.tenantId, input.vendor, opts.fetchImpl);
  const audit = opts.audit ?? (await loadDefaultAuditClient());

  await opts.db
    .update(enterpriseSisImportJobs)
    .set({ status: "running" })
    .where(eq(enterpriseSisImportJobs.id, jobId));

  const canonical = toCanonical(input);
  const counts: SisImportJobRunResult["counts"] = {
    orgs: { attempted: 0, succeeded: 0, failed: 0 },
    terms: { attempted: 0, succeeded: 0, failed: 0 },
    courses: { attempted: 0, succeeded: 0, failed: 0 },
    classes: { attempted: 0, succeeded: 0, failed: 0 },
    users: { attempted: 0, succeeded: 0, failed: 0 },
    enrollments: { attempted: 0, succeeded: 0, failed: 0 },
  };
  const warnings: SisImportJobRunResult["warnings"] = [];

  for (const kind of KIND_ORDER) {
    const records = canonical[kind];
    for (const rec of records) {
      counts[kind].attempted++;
      try {
        await writer.upsert(kind, rec);
        counts[kind].succeeded++;
        if (audit) {
          // Per-row audit so the rostering trail is queryable. Best-effort:
          // we never let an audit emission failure flip the job's success.
          await audit
            .emit({
              tenant_id: input.tenantId,
              actor: {
                id: input.actor.id,
                role: input.actor.role,
                ip: input.actor.ip ?? "",
                ua: input.actor.ua ?? "",
              },
              request_id: jobId,
              action: "integration.sis.roster.upserted",
              entity: { type: kind, id: rec.sourcedId },
              outcome: "success",
              details: { vendor: input.vendor, kind, jobId },
              detailsAllowlist: ["vendor", "kind", "jobId"],
            })
            .catch(() => undefined);
        }
      } catch (err: any) {
        counts[kind].failed++;
        const message = err instanceof Error ? err.message : String(err);
        warnings.push({ kind, sourcedId: rec.sourcedId, message });
        if (audit) {
          await audit
            .emit({
              tenant_id: input.tenantId,
              actor: {
                id: input.actor.id,
                role: input.actor.role,
                ip: input.actor.ip ?? "",
                ua: input.actor.ua ?? "",
              },
              request_id: jobId,
              action: "integration.sis.roster.upserted",
              entity: { type: kind, id: rec.sourcedId },
              outcome: "failure",
              details: { vendor: input.vendor, kind, jobId, error: message },
              detailsAllowlist: ["vendor", "kind", "jobId", "error"],
            })
            .catch(() => undefined);
        }
      }
    }
  }

  const totalAttempted = KIND_ORDER.reduce((n, k) => n + counts[k].attempted, 0);
  const totalFailed = KIND_ORDER.reduce((n, k) => n + counts[k].failed, 0);
  const status: SisImportJobRunResult["status"] =
    totalFailed === 0 ? "succeeded" : totalFailed === totalAttempted ? "failed" : "partial";

  const now = (opts.now ?? (() => new Date()))();
  await opts.db
    .update(enterpriseSisImportJobs)
    .set({
      status,
      warningsJson: warnings,
      errorMessage: status === "failed" ? (warnings[0]?.message ?? "all rows failed") : null,
      completedAt: now,
    })
    .where(eq(enterpriseSisImportJobs.id, jobId));

  return { jobId, status, counts, warnings };
}
