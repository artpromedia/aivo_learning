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
import { and, eq, inArray, lt, or } from "drizzle-orm";
import { createHash } from "node:crypto";
import { enterpriseSisImportJobs } from "@aivo/db";
import type { AuditClient } from "@aivo/audit-client";
import {
  HttpRosterWriter,
  RecordingRosterWriter,
  RosterRoleConflictError,
  RosterTransientError,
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
  /**
   * Idempotency key. When two requests carry the same (tenantId, key) the
   * second resolves to the SAME job instead of enqueuing a duplicate. When
   * omitted a stable content hash of the export is derived so identical
   * retries dedup automatically.
   */
  idempotencyKey?: string;
}

/**
 * Derive a stable idempotency key from the export contents when the caller
 * did not supply one. Two byte-identical exports for the same tenant hash to
 * the same key, so a client retry after a timeout dedups automatically.
 */
export function deriveSisIdempotencyKey(input: SisImportJobInput): string {
  const material = JSON.stringify({
    t: input.tenantId,
    v: input.vendor,
    s: input.schools,
    te: input.teachers,
    st: input.students,
    c: input.classes,
    e: input.enrollments,
  });
  return "sha256:" + createHash("sha256").update(material).digest("hex").slice(0, 56);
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
  /** True when this request matched an existing job (idempotent replay). */
  deduplicated: boolean;
}

export interface SisImportJobWarning {
  kind: EntityKind;
  sourcedId: string;
  message: string;
  category?: "role_conflict" | "transient" | "rejected";
  code?: string;
  resolution?: string;
}

export interface SisImportJobRunResult {
  jobId: string;
  status: "succeeded" | "failed" | "partial";
  counts: Record<EntityKind, { attempted: number; succeeded: number; failed: number }>;
  conflictCount: number;
  transientErrorCount: number;
  otherErrorCount: number;
  warnings: SisImportJobWarning[];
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
    // In production a missing sibling-service config must NOT silently drop
    // rows into a RecordingRosterWriter — fail closed. (Boot-env validation
    // already requires these; this is defense in depth.)
    if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging") {
      throw new Error(
        "integration-svc: SIS roster writer requires IDENTITY_SVC_URL, TENANT_SVC_URL and INTERNAL_SERVICE_TOKEN in production",
      );
    }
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

export interface CanonicalOrgPayload {
  sourcedId: string;
  name: string;
  type: "school";
  identifier: string;
}

export interface CanonicalTermPayload {
  sourcedId: string;
  title: string;
  type: string;
  startDate?: string;
  endDate?: string;
}

export interface CanonicalClassPayload {
  sourcedId: string;
  title: string;
  schoolSourcedId: string;
  grades?: string[];
  subjects?: string[];
  termSourcedIds?: string[];
}

export interface CanonicalUserPayload {
  sourcedId: string;
  primaryRole: "teacher" | "student";
  enabled: boolean;
  givenName: string;
  familyName: string;
  email?: string;
  username: string;
  grades?: string[];
  orgSourcedIds: string[];
}

export interface CanonicalEnrollmentPayload {
  sourcedId: string;
  classSourcedId: string;
  userSourcedId: string;
  role: "teacher" | "student";
  primary?: boolean;
}

export interface CanonicalRecords {
  orgs: CanonicalOrgPayload[];
  terms: CanonicalTermPayload[];
  courses: Array<{ sourcedId: string }>;
  classes: CanonicalClassPayload[];
  users: CanonicalUserPayload[];
  enrollments: CanonicalEnrollmentPayload[];
}

/**
 * Project a SIS import job payload into full canonical records understood by
 * identity-svc (`/internal/roster/users/upsert`) and tenant-svc
 * (`/internal/roster/{orgs,terms,classes,enrollments}/upsert`) (D20 N3, IN-8).
 */
export function toCanonical(input: SisImportJobInput): CanonicalRecords {
  // External ids are unique within (vendor, tenant); namespace per kind to
  // avoid collisions when the same id appears as both school and class.
  const orgs: CanonicalOrgPayload[] = input.schools.map((s) => ({
    sourcedId: `${input.vendor}:school:${s.externalId}`,
    name: s.name,
    type: "school",
    identifier: s.externalId,
  }));

  const terms: CanonicalTermPayload[] = ((input as any).terms ?? []).map((t: any) => ({
    sourcedId: `${input.vendor}:term:${t.externalId}`,
    title: t.title,
    type: t.type ?? "term",
    ...(t.startDate ? { startDate: t.startDate } : {}),
    ...(t.endDate ? { endDate: t.endDate } : {}),
  }));

  const users: CanonicalUserPayload[] = [
    ...input.teachers.map((t): CanonicalUserPayload => ({
      sourcedId: `${input.vendor}:teacher:${t.externalId}`,
      primaryRole: "teacher",
      enabled: true,
      givenName: t.givenName,
      familyName: t.familyName,
      ...(t.email ? { email: t.email } : {}),
      username: t.email ?? `${input.vendor}:teacher:${t.externalId}`,
      orgSourcedIds: (t.schoolExternalIds ?? []).map((id) => `${input.vendor}:school:${id}`),
    })),
    ...input.students.map((s): CanonicalUserPayload => ({
      sourcedId: `${input.vendor}:student:${s.externalId}`,
      primaryRole: "student",
      enabled: true,
      givenName: s.givenName,
      familyName: s.familyName,
      ...(s.email ? { email: s.email } : {}),
      username: s.email ?? `${input.vendor}:student:${s.externalId}`,
      ...(s.grade ? { grades: [s.grade] } : {}),
      orgSourcedIds: s.schoolExternalId ? [`${input.vendor}:school:${s.schoolExternalId}`] : [],
    })),
  ];

  const classes: CanonicalClassPayload[] = input.classes.map((c) => ({
    sourcedId: `${input.vendor}:class:${c.externalId}`,
    title: c.name,
    schoolSourcedId: `${input.vendor}:school:${c.schoolExternalId}`,
    ...(c.grades?.length ? { grades: c.grades } : {}),
    ...(c.subjects?.length ? { subjects: c.subjects } : {}),
    ...(c.termExternalIds?.length
      ? { termSourcedIds: c.termExternalIds.map((id) => `${input.vendor}:term:${id}`) }
      : {}),
  }));

  const teacherEnrollments: CanonicalEnrollmentPayload[] = input.classes.flatMap((c) =>
    (c.teacherExternalIds ?? []).map((teacherExtId, idx) => ({
      sourcedId: `${input.vendor}:enr:teacher:${c.externalId}:${teacherExtId}`,
      classSourcedId: `${input.vendor}:class:${c.externalId}`,
      userSourcedId: `${input.vendor}:teacher:${teacherExtId}`,
      role: "teacher" as const,
      primary: idx === 0,
    })),
  );

  const studentEnrollments: CanonicalEnrollmentPayload[] = input.enrollments.map((e) => ({
    sourcedId: `${input.vendor}:enr:${e.classExternalId}:${e.studentExternalId}`,
    classSourcedId: `${input.vendor}:class:${e.classExternalId}`,
    userSourcedId: `${input.vendor}:student:${e.studentExternalId}`,
    role: "student" as const,
  }));

  return {
    orgs,
    terms,
    courses: [],
    classes,
    users,
    enrollments: [...teacherEnrollments, ...studentEnrollments],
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
  const idempotencyKey = input.idempotencyKey ?? deriveSisIdempotencyKey(input);

  // Atomic, fail-closed enqueue: the unique (district_id, idempotency_key)
  // index guarantees at most one job per key. ON CONFLICT DO NOTHING means a
  // concurrent or retried request never inserts an untracked duplicate — it
  // returns nothing, and we resolve the existing job below.
  const inserted: any[] = await opts.db
    .insert(enterpriseSisImportJobs)
    .values({
      districtId: input.tenantId,
      idempotencyKey,
      // Persist the export so a crash-recovery watchdog can re-run this job.
      payloadJson: {
        vendor: input.vendor,
        schools: input.schools,
        teachers: input.teachers,
        students: input.students,
        classes: input.classes,
        enrollments: input.enrollments,
        actor: input.actor,
      },
      status: "queued",
      schoolsCount: input.schools.length,
      classesCount: input.classes.length,
      studentsCount: input.students.length,
      enrollmentsCount: input.enrollments.length,
      warningsJson: [],
      startedAt: now,
    })
    .onConflictDoNothing({
      target: [enterpriseSisImportJobs.districtId, enterpriseSisImportJobs.idempotencyKey],
    })
    .returning();

  if (inserted.length === 0) {
    // A job for this (tenant, key) already exists — return it, do NOT enqueue
    // a duplicate runner. This is the idempotent replay path.
    const [existing] = await opts.db
      .select()
      .from(enterpriseSisImportJobs)
      .where(
        and(
          eq(enterpriseSisImportJobs.districtId, input.tenantId),
          eq(enterpriseSisImportJobs.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1);
    return {
      jobId: existing.id,
      status: existing.status,
      enqueuedAt:
        existing.startedAt instanceof Date
          ? existing.startedAt.toISOString()
          : String(existing.startedAt),
      deduplicated: true,
    };
  }

  const row = inserted[0];
  const handle: SisImportJobHandle = {
    jobId: row.id,
    status: row.status,
    enqueuedAt: row.startedAt instanceof Date ? row.startedAt.toISOString() : String(row.startedAt),
    deduplicated: false,
  };

  const schedule = opts.scheduler ?? defaultScheduler;
  schedule(async () => {
    await runSisImportJob(row.id, input, opts).catch(() => undefined);
  });
  return handle;
}

/**
 * Crash-recovery watchdog: re-claim jobs stuck in queued/running whose
 * heartbeat is older than `staleMs` (the runner died mid-flight). Returns the
 * ids re-queued. The route/runner is responsible for re-running them; because
 * every roster upsert is keyed on a natural sourcedId, a re-run converges.
 */
export async function recoverStuckSisJobs(
  opts: { db: any; staleMs?: number; now?: () => Date },
): Promise<string[]> {
  const staleMs = opts.staleMs ?? 5 * 60 * 1000;
  const now = (opts.now ?? (() => new Date()))();
  const cutoff = new Date(now.getTime() - staleMs);
  const stuck: any[] = await opts.db
    .update(enterpriseSisImportJobs)
    .set({ status: "queued", heartbeatAt: now })
    .where(
      and(
        inArray(enterpriseSisImportJobs.status, ["queued", "running"]),
        or(
          lt(enterpriseSisImportJobs.heartbeatAt, cutoff),
          // Never-heartbeated rows older than the cutoff are also stuck.
          and(eq(enterpriseSisImportJobs.status, "running"), lt(enterpriseSisImportJobs.startedAt, cutoff)),
        ),
      ),
    )
    .returning();
  return stuck.map((r) => r.id);
}

/**
 * Full crash-recovery pass: re-claim stale jobs AND re-run them from their
 * stored payload. Called by a startup/interval watchdog. Because every roster
 * upsert is keyed on a natural sourcedId, a re-run converges. Returns the ids
 * that were re-run.
 */
export async function recoverAndRunStuckSisJobs(
  opts: { db: any; staleMs?: number; now?: () => Date; writer?: RosterWriter; audit?: AuditClient },
): Promise<string[]> {
  const staleMs = opts.staleMs ?? 5 * 60 * 1000;
  const now = (opts.now ?? (() => new Date()))();
  const cutoff = new Date(now.getTime() - staleMs);
  // Claim stale jobs (queued with no heartbeat, or running past the cutoff).
  const claimed: any[] = await opts.db
    .update(enterpriseSisImportJobs)
    .set({ status: "running", heartbeatAt: now })
    .where(
      and(
        inArray(enterpriseSisImportJobs.status, ["queued", "running"]),
        or(
          lt(enterpriseSisImportJobs.heartbeatAt, cutoff),
          and(eq(enterpriseSisImportJobs.status, "running"), lt(enterpriseSisImportJobs.startedAt, cutoff)),
        ),
      ),
    )
    .returning();

  const rerun: string[] = [];
  for (const job of claimed) {
    const payload = job.payloadJson as
      | {
          vendor: string;
          schools: SisSchool[];
          teachers: SisTeacher[];
          students: SisStudent[];
          classes: SisClass[];
          enrollments: SisEnrollment[];
          actor: SisImportJobActor;
        }
      | null;
    if (!payload) continue; // legacy row without a stored payload — can't re-run
    const input: SisImportJobInput = {
      tenantId: job.districtId,
      vendor: payload.vendor,
      schools: payload.schools ?? [],
      teachers: payload.teachers ?? [],
      students: payload.students ?? [],
      classes: payload.classes ?? [],
      enrollments: payload.enrollments ?? [],
      actor: payload.actor,
      idempotencyKey: job.idempotencyKey,
    };
    await runSisImportJob(job.id, input, {
      db: opts.db,
      writer: opts.writer,
      audit: opts.audit,
      now: opts.now,
    }).catch(() => undefined);
    rerun.push(job.id);
  }
  return rerun;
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

  const claimNow = (opts.now ?? (() => new Date()))();
  await opts.db
    .update(enterpriseSisImportJobs)
    .set({ status: "running", heartbeatAt: claimNow })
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
  let conflictCount = 0;
  let transientErrorCount = 0;
  let otherErrorCount = 0;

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
        let category: SisImportJobWarning["category"] = "rejected";
        let code: string | undefined;
        let resolution: string | undefined;
        if (err instanceof RosterRoleConflictError || /role_conflict/i.test(message)) {
          category = "role_conflict";
          code = err instanceof RosterRoleConflictError ? err.code : "role_conflict";
          resolution =
            "Existing AIVO account holds an incompatible in-app role. Resolve account ownership before retrying; unaffected records continued.";
          conflictCount += 1;
        } else if (err instanceof RosterTransientError) {
          category = "transient";
          code = `http_${err.status}`;
          resolution = "Transient downstream failure; retry the import job once healthy.";
          transientErrorCount += 1;
        } else {
          otherErrorCount += 1;
        }

        warnings.push({
          kind,
          sourcedId: rec.sourcedId,
          message,
          category,
          ...(code ? { code } : {}),
          ...(resolution ? { resolution } : {}),
        });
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
              details: { vendor: input.vendor, kind, jobId, error: message, category },
              detailsAllowlist: ["vendor", "kind", "jobId", "error", "category"],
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

  return {
    jobId,
    status,
    counts,
    conflictCount,
    transientErrorCount,
    otherErrorCount,
    warnings,
  };
}
