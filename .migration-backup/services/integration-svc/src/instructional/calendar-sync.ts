/**
 * Classroom Sync — LMS term + break calendar import (IX03 item 2).
 *
 * One step of the `instructional.full` / `instructional.reconcile` jobs, run
 * per mapped course after its coursework pass: read the course calendar from
 * the provider (`fetchCourseCalendar`), and hand the normalized terms and
 * all-day events to brain-svc's service-only import route, which owns every
 * decision that matters — closure classification (the ICS importer's
 * conservative rule), precedence (an LMS calendar never overwrites a
 * hand-entered classroom calendar, another LMS source's calendar, or any
 * school/district calendar with terms, and never replaces terms with fewer),
 * idempotency, and publishing through the same path a hand-entered calendar
 * takes (plan flagging, audit, counters, BX08's pacing refresh with
 * reason=calendar_imported).
 *
 * This module only reads, normalizes, and records what happened: one
 * `integration_sync_cursors` row per course (resource `CALENDAR`) carries the
 * fingerprint and the last typed outcome, so on an `instructional.full` run
 * an unchanged calendar costs one provider read and no brain call, and the
 * readiness check can say WHY a mapped classroom has no term dates. The
 * nightly `instructional.reconcile` always asks brain-svc (`revalidate`):
 * precedence also depends on state outside the LMS calendar — which
 * school/district calendars exist and which district each live learner
 * belongs to — and only the import route re-checks it (its wider/yield rule
 * runs before its unchanged rule; an unchanged answer writes nothing).
 * Google Classroom has no calendar method at all and records
 * `unsupported/provider_exposes_no_term_dates` — nothing is imported and
 * nothing is guessed.
 */
import { createHash } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  externalCourseMappings,
  externalCourses,
  integrationConnections,
  integrationSyncCursors,
  learners,
  schoolCalendars,
} from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { createCounter } from "@aivo/observability";
import {
  InstructionalError,
  MAX_CALENDAR_EVENTS,
  MAX_CALENDAR_TERMS,
  type ConnectorContext,
  type InstructionalCalendar,
  type InstructionalConnector,
} from "./contract.js";
import type { ConnectionRow } from "./ingest.js";

export const LMS_CALENDAR_OUTCOMES = ["published", "unchanged", "yielded", "skipped", "unsupported", "failed"] as const;
export type LmsCalendarOutcome = (typeof LMS_CALENDAR_OUTCOMES)[number];

export const LMS_CALENDAR_REASONS = [
  "provider_exposes_no_term_dates",
  "no_term_dates",
  "no_mapped_classroom",
  "feature_disabled",
  "manual_calendar_exists",
  "other_lms_source_owns_calendar",
  "wider_calendar_governs",
  "fewer_terms_than_current",
  "validation_failed",
  "classroom_not_found",
  "provider_access_denied",
  "provider_unavailable",
  "brain_unconfigured",
  "brain_unavailable",
  "brain_rejected_payload",
] as const;
export type LmsCalendarReason = (typeof LMS_CALENDAR_REASONS)[number];

/** brain-svc's `LMS_SKIP_REASONS` — the only reasons a 200 `skipped` may carry. */
const BRAIN_SKIP_REASONS: ReadonlySet<string> = new Set([
  "no_term_dates",
  "validation_failed",
  "manual_calendar_exists",
  "other_lms_source_owns_calendar",
  "wider_calendar_governs",
  "fewer_terms_than_current",
]);
const BRAIN_OUTCOMES: ReadonlySet<string> = new Set(["published", "unchanged", "yielded", "skipped"]);
/** Outcomes brain-svc decided — an unchanged fingerprint after one of these needs no new brain call on a full run. */
const DECIDED_OUTCOMES: ReadonlySet<string> = BRAIN_OUTCOMES;

/**
 * Whether a stored per-classroom outcome lets a full run skip brain-svc for
 * the same fingerprint. `skipped/classroom_not_found` is not a precedence
 * decision (the classroom may be created, or brain-svc was mis-routed), so
 * it is always re-asked.
 */
function decidedLocally(stored: { outcome: string; reason: string | null }): boolean {
  return DECIDED_OUTCOMES.has(stored.outcome) && stored.reason !== "classroom_not_found";
}

/**
 * brain-svc's own rule-1 404 ("classroom not found"), told apart from a
 * route-level 404 — a brain-svc image without the import route (version
 * skew, rollback) or an ingress miss — which is `brain_unavailable`, not a
 * decision. brain-svc's error-envelope handler renders the route's plain
 * detail as `{"error": {"code": "not-found", "message": "classroom not found"}}`;
 * a bare FastAPI `{"detail": …}` is accepted too.
 */
export function isBrainClassroomNotFound(bodyExcerpt: string | undefined): boolean {
  if (!bodyExcerpt) return false;
  try {
    const body = JSON.parse(bodyExcerpt) as { error?: { message?: unknown }; detail?: unknown } | null;
    const message =
      typeof body?.error?.message === "string" ? body.error.message : typeof body?.detail === "string" ? body.detail : "";
    return message.trim().toLowerCase() === "classroom not found";
  } catch {
    return false;
  }
}

export const CALENDAR_CURSOR_RESOURCE = "CALENDAR";
export const BRAIN_LMS_IMPORT_PATH = "/api/brain/pacing/internal/calendars/lms-import";

const calendarImportsTotal = createCounter("aivo_classroom_sync_calendar_imports_total", ["provider", "outcome"]);

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function compareRows(a: string[], b: string[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? "").localeCompare(b[i] ?? "");
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Content fingerprint of what the provider says: zone, terms and events
 * (dates + titles), each list sorted, so provider ordering and ids never
 * change it. Equal fingerprints = nothing brain-svc could decide differently.
 */
export function calendarFingerprint(cal: InstructionalCalendar): string {
  const terms = cal.terms.map((t) => [t.startDate, t.endDate, t.title ?? ""]).sort(compareRows);
  const events = cal.events.map((e) => [e.startDate, e.endDate, e.title]).sort(compareRows);
  return sha256Hex(JSON.stringify({ timezone: cal.timezone ?? null, terms, events }));
}

/** The import body brain-svc's pydantic model accepts (extra="forbid"): these keys and no others. */
export interface BrainLmsImportBody {
  tenantId: string;
  classroomId: string;
  source: {
    provider: string;
    connectionId: string;
    externalCourseId: string;
    externalCourseRowId: string;
  };
  name: string | null;
  timezone: string | null;
  terms: Array<{ title: string | null; startDate: string; endDate: string; externalRef: string }>;
  events: Array<{ title: string; startDate: string; endDate: string; externalRef: string }>;
}

export interface BuildBrainLmsImportBodyInput {
  tenantId: string;
  classroomId: string;
  provider: string;
  connectionId: string;
  externalCourseId: string;
  externalCourseRowId: string;
  name: string | null;
  calendar: InstructionalCalendar;
}

const clip = (value: string, max: number) => value.slice(0, max);

/**
 * Allowlisted builder: every field is copied by name and bounded to brain's
 * limits, so nothing the adapter carries (warnings, termsFrom, provider
 * extras) can ever leak into the request, and no credential is in reach.
 */
export function buildBrainLmsImportBody(input: BuildBrainLmsImportBodyInput): BrainLmsImportBody {
  const cal = input.calendar;
  return {
    tenantId: input.tenantId,
    classroomId: input.classroomId,
    source: {
      provider: input.provider,
      connectionId: input.connectionId,
      externalCourseId: clip(input.externalCourseId, 255),
      externalCourseRowId: input.externalCourseRowId,
    },
    name: input.name ? clip(input.name, 255) : null,
    timezone: cal.timezone ? clip(cal.timezone, 64) : null,
    terms: cal.terms.slice(0, MAX_CALENDAR_TERMS).map((t) => ({
      title: t.title ? clip(t.title, 255) : null,
      startDate: t.startDate,
      endDate: t.endDate,
      externalRef: clip(t.externalRef, 255),
    })),
    events: cal.events.slice(0, MAX_CALENDAR_EVENTS).map((e) => ({
      title: clip(e.title, 500),
      startDate: e.startDate,
      endDate: e.endDate,
      externalRef: clip(e.externalRef, 255),
    })),
  };
}

interface BrainImportDecision {
  outcome: "published" | "unchanged" | "yielded" | "skipped";
  reason: LmsCalendarReason | null;
  calendarId: string | null;
  breakCount: number | null;
  skippedCount: number | null;
}

/** Typed read of brain's 200 body; anything off-contract throws (→ brain_unavailable). */
export function parseBrainLmsImportResponse(json: unknown): BrainImportDecision {
  const body = (json ?? {}) as Record<string, unknown>;
  const outcome = String(body.outcome ?? "");
  if (!BRAIN_OUTCOMES.has(outcome)) throw new Error(`unknown outcome ${outcome.slice(0, 40)}`);
  let reason: LmsCalendarReason | null = null;
  if (outcome === "skipped") {
    const raw = String(body.reason ?? "");
    if (!BRAIN_SKIP_REASONS.has(raw)) throw new Error(`unknown skip reason ${raw.slice(0, 40)}`);
    reason = raw as LmsCalendarReason;
  }
  return {
    outcome: outcome as BrainImportDecision["outcome"],
    reason,
    calendarId: typeof body.calendarId === "string" ? body.calendarId : null,
    breakCount: Array.isArray(body.breaks) ? body.breaks.length : null,
    skippedCount: Array.isArray(body.skipped) ? body.skipped.length : null,
  };
}

/** One classroom's result within a course step. */
export interface CourseCalendarClassroomResult {
  classroomId: string;
  outcome: LmsCalendarOutcome;
  reason: LmsCalendarReason | null;
  calendarId: string | null;
  /** True when this run asked brain-svc (false = decided locally). */
  brainCalled: boolean;
}

export interface CourseCalendarResult {
  /** The course's outcome — its first mapped classroom's when per-classroom results exist. */
  outcome: LmsCalendarOutcome;
  reason: LmsCalendarReason | null;
  calendarId: string | null;
  classroomId: string | null;
  fingerprint: string | null;
  /** Per mapped classroom (empty when the step stopped before any classroom: unsupported, no mapping, provider failure, no terms). */
  classrooms: CourseCalendarClassroomResult[];
  warnings: string[];
}

/** The tallies a run result counts: one per classroom, or the course-level outcome. */
export function calendarResultItems(
  result: CourseCalendarResult,
): Array<{ outcome: LmsCalendarOutcome; reason: LmsCalendarReason | null }> {
  return result.classrooms.length > 0 ? result.classrooms : [{ outcome: result.outcome, reason: result.reason }];
}

/** The stored CALENDAR cursor jsonb (`integration_sync_cursors.cursor`). */
export interface CalendarCursor {
  fingerprint: string | null;
  outcome: LmsCalendarOutcome;
  reason: LmsCalendarReason | null;
  calendarId: string | null;
  classroomId: string | null;
  provider: string;
  termCount: number;
  breakCount: number | null;
  skippedCount: number | null;
  at: string;
  /** Every mapped classroom's last outcome (a course may map to more than one). */
  classrooms: Array<{
    classroomId: string;
    outcome: LmsCalendarOutcome;
    reason: LmsCalendarReason | null;
    calendarId: string | null;
    fingerprint: string | null;
  }>;
  /** Adapter warning codes (machine-safe) from the last provider read. */
  warnings: string[];
}

export async function readCalendarCursor(
  db: any,
  connectionId: string,
  courseKey: string,
): Promise<CalendarCursor | null> {
  const [row] = await db
    .select({ cursor: integrationSyncCursors.cursor })
    .from(integrationSyncCursors)
    .where(
      and(
        eq(integrationSyncCursors.connectionId, connectionId),
        eq(integrationSyncCursors.resourceType, CALENDAR_CURSOR_RESOURCE),
        eq(integrationSyncCursors.courseKey, courseKey),
      ),
    )
    .limit(1);
  const cursor = row?.cursor as CalendarCursor | undefined;
  return cursor && typeof cursor === "object" && typeof cursor.outcome === "string" ? cursor : null;
}

async function writeCalendarCursor(
  db: any,
  connection: ConnectionRow,
  courseKey: string,
  cursor: CalendarCursor,
  failure: string | null,
): Promise<void> {
  const now = new Date();
  const patch = {
    cursor,
    status: failure ? "ERROR" : "IDLE",
    lastError: failure ? failure.slice(0, 500) : null,
    ...(failure ? {} : { lastIncrementalSyncAt: now }),
    updatedAt: now,
  };
  await db
    .insert(integrationSyncCursors)
    .values({
      tenantId: connection.tenantId,
      connectionId: connection.id,
      courseKey,
      resourceType: CALENDAR_CURSOR_RESOURCE,
      ...patch,
    })
    .onConflictDoUpdate({
      target: [
        integrationSyncCursors.connectionId,
        integrationSyncCursors.resourceType,
        integrationSyncCursors.courseKey,
      ],
      set: patch,
    });
}

/** Distinct mapped AIVO classrooms of a course under the run's review policy (CONFIRMED, + AUTO_MATCHED when authoritative). */
export async function mappedClassroomIds(db: any, externalCourseRowId: string, allowAutoMatched: boolean): Promise<string[]> {
  const statuses = allowAutoMatched ? ["CONFIRMED", "AUTO_MATCHED"] : ["CONFIRMED"];
  const rows = await db
    .select({ aivoClassId: externalCourseMappings.aivoClassId })
    .from(externalCourseMappings)
    .where(
      and(
        eq(externalCourseMappings.externalCourseId, externalCourseRowId),
        inArray(externalCourseMappings.mappingStatus, statuses),
      ),
    );
  const ids = new Set<string>();
  for (const row of rows) if (row.aivoClassId) ids.add(String(row.aivoClassId));
  return [...ids].sort();
}

const PROVIDER_LABELS: Record<string, string> = { canvas_lms: "Canvas", schoology: "Schoology" };

export interface SyncCourseCalendarOptions {
  /** Defaults to process.env.BRAIN_SVC_URL. */
  brainUrl?: string;
  /** Injection point for the brain call (tests); provider reads use ctx.fetchImpl. */
  brainFetchImpl?: typeof fetch;
  /** Retry backoff sleep for the brain call (tests). */
  sleep?: (ms: number) => Promise<void>;
  /** Per-attempt brain timeout. Publishing re-lays pacing for the classroom, so it is generous. */
  brainTimeoutMs?: number;
  /**
   * Always ask brain-svc, even for an unchanged fingerprint (the runner sets
   * it on `instructional.reconcile`): a wider calendar or a learner's district
   * may have changed since the last decision, and only brain re-checks that.
   */
  revalidate?: boolean;
}

/**
 * The calendar step for ONE course (contract §A.6). Never throws except a
 * provider REAUTH_REQUIRED, which the runner's per-course handler records
 * and uses to stop the run (a dead grant fails every course alike).
 */
export async function syncCourseCalendar(
  db: any,
  connection: ConnectionRow,
  ctx: ConnectorContext,
  connector: InstructionalConnector,
  course: { id: string; externalId: string; name: string },
  classroomIds: string[],
  opts: SyncCourseCalendarOptions = {},
): Promise<CourseCalendarResult> {
  const provider = connection.connectorId;
  const prior = await readCalendarCursor(db, connection.id, course.externalId);
  const at = new Date().toISOString();

  type StoredClassroom = CalendarCursor["classrooms"][number];
  const finish = async (
    result: CourseCalendarResult,
    extra: {
      termCount: number;
      breakCount?: number | null;
      skippedCount?: number | null;
      failure?: string | null;
      /** Per-classroom rows to store (defaults to the run's results). */
      stored?: StoredClassroom[];
    },
  ): Promise<CourseCalendarResult> => {
    for (const item of calendarResultItems(result)) {
      calendarImportsTotal.increment(1, { provider, outcome: item.outcome });
    }
    const stored =
      extra.stored ??
      result.classrooms.map((c) => ({
        classroomId: c.classroomId,
        outcome: c.outcome,
        reason: c.reason,
        calendarId: c.calendarId,
        fingerprint: result.fingerprint,
      }));
    const head = stored[0];
    await writeCalendarCursor(
      db,
      connection,
      course.externalId,
      {
        fingerprint: result.fingerprint,
        outcome: head?.outcome ?? result.outcome,
        reason: head ? head.reason : result.reason,
        calendarId: head ? head.calendarId : result.calendarId,
        classroomId: result.classroomId,
        provider,
        termCount: extra.termCount,
        breakCount: extra.breakCount ?? null,
        skippedCount: extra.skippedCount ?? null,
        at,
        classrooms: stored,
        warnings: result.warnings,
      },
      extra.failure ?? null,
    );
    return result;
  };

  const courseLevel = (
    outcome: LmsCalendarOutcome,
    reason: LmsCalendarReason,
    fingerprint: string | null = null,
    warnings: string[] = [],
  ): CourseCalendarResult => ({
    outcome,
    reason,
    calendarId: null,
    classroomId: classroomIds[0] ?? null,
    fingerprint,
    classrooms: [],
    warnings,
  });

  // Google Classroom (and any adapter without a calendar read): say so.
  if (!connector.fetchCourseCalendar) {
    return finish(courseLevel("unsupported", "provider_exposes_no_term_dates"), { termCount: 0 });
  }
  if (classroomIds.length === 0) {
    return finish(courseLevel("skipped", "no_mapped_classroom"), { termCount: 0 });
  }

  let calendar: InstructionalCalendar;
  try {
    calendar = await connector.fetchCourseCalendar(ctx, course.externalId);
  } catch (err: any) {
    if (err instanceof InstructionalError && err.code === "REAUTH_REQUIRED") throw err;
    const reason: LmsCalendarReason =
      err instanceof InstructionalError && err.code === "SCOPE_MISSING" ? "provider_access_denied" : "provider_unavailable";
    return finish(courseLevel("failed", reason), {
      termCount: 0,
      failure: `calendar read failed (${reason}): ${String(err?.message ?? err).slice(0, 300)}`,
    });
  }

  const fingerprint = calendarFingerprint(calendar);
  if (calendar.terms.length === 0) {
    return finish(courseLevel("skipped", "no_term_dates", fingerprint, calendar.warnings), { termCount: 0 });
  }

  const brainUrl = (opts.brainUrl ?? process.env.BRAIN_SVC_URL ?? "").replace(/\/$/, "");
  const priorByClassroom = new Map((prior?.classrooms ?? []).map((c) => [c.classroomId, c]));
  const results: CourseCalendarClassroomResult[] = [];
  let breakCount: number | null = null;
  let skippedCount: number | null = null;
  const sameCalendarAsPrior = prior?.fingerprint === fingerprint;

  for (const classroomId of classroomIds) {
    // Step 4: on a full run, an unchanged fingerprint whose last outcome
    // brain-svc decided costs no brain call at all; reconcile re-asks.
    const before = priorByClassroom.get(classroomId);
    if (!opts.revalidate && before && before.fingerprint === fingerprint && decidedLocally(before)) {
      results.push({ classroomId, outcome: "unchanged", reason: null, calendarId: before.calendarId, brainCalled: false });
      continue;
    }
    if (!brainUrl) {
      results.push({ classroomId, outcome: "failed", reason: "brain_unconfigured", calendarId: null, brainCalled: false });
      continue;
    }
    const providerLabel = PROVIDER_LABELS[provider] ?? provider;
    const response = await callInternalService<BrainImportDecision>({
      serviceName: "integration-svc",
      audience: "brain-svc",
      method: "POST",
      url: `${brainUrl}${BRAIN_LMS_IMPORT_PATH}`,
      tenantId: connection.tenantId,
      idempotencyKey:
        classroomIds.length > 1
          ? `lms-calendar|${connection.id}|${course.externalId}|${fingerprint}|${classroomId}`
          : `lms-calendar|${connection.id}|${course.externalId}|${fingerprint}`,
      body: buildBrainLmsImportBody({
        tenantId: connection.tenantId,
        classroomId,
        provider,
        connectionId: connection.id,
        externalCourseId: course.externalId,
        externalCourseRowId: course.id,
        name: `${course.name} (${providerLabel})`.slice(0, 255),
        calendar,
      }),
      timeoutMs: opts.brainTimeoutMs ?? 30_000,
      fetchImpl: opts.brainFetchImpl,
      sleep: opts.sleep,
      parse: parseBrainLmsImportResponse,
    });
    if (response.ok) {
      const decision = response.data;
      if (decision.breakCount !== null) breakCount = decision.breakCount;
      if (decision.skippedCount !== null) skippedCount = decision.skippedCount;
      results.push({
        classroomId,
        outcome: decision.outcome,
        reason: decision.reason,
        calendarId: decision.calendarId,
        brainCalled: true,
      });
    } else if (response.status === 404 && isBrainClassroomNotFound(response.bodyExcerpt)) {
      results.push({ classroomId, outcome: "skipped", reason: "classroom_not_found", calendarId: null, brainCalled: true });
    } else if (response.status === 422) {
      results.push({ classroomId, outcome: "failed", reason: "brain_rejected_payload", calendarId: null, brainCalled: true });
    } else {
      // 401/403 (token/config), a route-level 404 (brain-svc without the
      // import route), 5xx after retries, network, off-contract 200.
      results.push({ classroomId, outcome: "failed", reason: "brain_unavailable", calendarId: null, brainCalled: true });
    }
  }

  if (sameCalendarAsPrior) {
    breakCount ??= prior?.breakCount ?? null;
    skippedCount ??= prior?.skippedCount ?? null;
  }
  // A classroom decided locally (unchanged fingerprint, no brain call) keeps
  // its last DECIDED outcome on the cursor — e.g. skipped/manual_calendar_exists
  // — so readiness can keep explaining it; the run still counts it unchanged.
  const stored: StoredClassroom[] = results.map((r) => {
    const before = priorByClassroom.get(r.classroomId);
    if (r.outcome === "unchanged" && !r.brainCalled && before) return { ...before };
    return { classroomId: r.classroomId, outcome: r.outcome, reason: r.reason, calendarId: r.calendarId, fingerprint };
  });
  const primary = results[0];
  const failed = results.find((r) => r.outcome === "failed");
  return finish(
    {
      outcome: primary.outcome,
      reason: primary.reason,
      calendarId: primary.calendarId,
      classroomId: primary.classroomId,
      fingerprint,
      classrooms: results,
      warnings: calendar.warnings,
    },
    {
      termCount: calendar.terms.length,
      breakCount,
      skippedCount,
      failure: failed ? `calendar import failed (${failed.reason})` : null,
      stored,
    },
  );
}

// ── Readiness row 4 (`calendar`) ───────────────────────────────────────────

type GoverningSource = "lms" | "classroom" | "school" | "district";

const PROVIDER_NAMES: Record<string, string> = {
  google_classroom: "Google Classroom",
  canvas_lms: "Canvas",
  schoology: "Schoology",
};

const LIVE_CONNECTION_STATUSES: Array<"active" | "authorized"> = ["active", "authorized"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The importing source an LMS calendar row names (`source_ref`), or null. */
function lmsOwner(sourceRef: unknown): { connectionId: string; externalCourseId: string } | null {
  const ref = (sourceRef ?? null) as { connectionId?: unknown; externalCourseId?: unknown } | null;
  if (!ref || typeof ref.connectionId !== "string" || typeof ref.externalCourseId !== "string") return null;
  return { connectionId: ref.connectionId.toLowerCase(), externalCourseId: ref.externalCourseId };
}

/**
 * Per-mapped-classroom calendar truth for one connection: does every
 * classroom this connection feeds have a governing calendar WITH terms —
 * the brain rule: the newest row per scope, CLASSROOM (LMS-imported or
 * hand-entered) > SCHOOL (the classroom's school) > DISTRICT (the district of
 * any learner live-enrolled in the classroom), all tenant-guarded? When not,
 * the first missing classroom's CALENDAR cursor says why.
 *
 * An LMS classroom calendar refreshes only from the course that imported it
 * (brain-svc keys ownership on connectionId + externalCourseId). When that
 * course no longer feeds the classroom — a reconnect minted a new
 * connection, or the classroom was re-mapped to another course — every later
 * import is `skipped/other_lms_source_owns_calendar` and the terms are
 * frozen: the row says STALE, not READY.
 */
export async function calendarReadiness(
  db: any,
  connection: { id: string; tenantId: string; connectorId: string; config?: unknown },
  input: { calendarsOn: boolean; providerReadsCalendar: boolean },
): Promise<{ state: string; detail: string }> {
  const tenantId = String(connection.tenantId);
  const reviewPolicy = ((connection.config as any)?.reviewPolicy ?? {}) as { autoMatchedIsAuthoritative?: boolean };
  const statuses = reviewPolicy.autoMatchedIsAuthoritative === true ? ["CONFIRMED", "AUTO_MATCHED"] : ["CONFIRMED"];
  const pairs: Array<{ classroomId: string; courseKey: string }> = await db
    .select({ classroomId: externalCourseMappings.aivoClassId, courseKey: externalCourses.externalId })
    .from(externalCourseMappings)
    .innerJoin(externalCourses, eq(externalCourseMappings.externalCourseId, externalCourses.id))
    .where(
      and(
        eq(externalCourses.connectionId, connection.id),
        isNull(externalCourses.deletedAt),
        inArray(externalCourseMappings.mappingStatus, statuses),
        isNotNull(externalCourseMappings.aivoClassId),
      ),
    );
  const classroomIds = [...new Set(pairs.map((p) => String(p.classroomId)))].sort();
  if (classroomIds.length === 0) return { state: "PENDING", detail: "no confirmed course mapping yet" };

  const classroomRows: Array<{ id: string; schoolId: string }> = await db
    .select({ id: classrooms.id, schoolId: classrooms.schoolId })
    .from(classrooms)
    .where(and(inArray(classrooms.id, classroomIds), eq(classrooms.tenantId, tenantId)));
  const schoolOf = new Map(classroomRows.map((c) => [String(c.id), String(c.schoolId)]));
  const districtRows: Array<{ classroomId: string; districtId: string }> = await db
    .selectDistinct({ classroomId: classroomEnrollments.classroomId, districtId: learners.districtId })
    .from(classroomEnrollments)
    .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
    .where(
      and(
        inArray(classroomEnrollments.classroomId, classroomIds),
        isNull(classroomEnrollments.removedAt),
        eq(learners.tenantId, tenantId),
        isNotNull(learners.districtId),
      ),
    );
  const districtsOf = new Map<string, string[]>();
  for (const row of districtRows) {
    const list = districtsOf.get(String(row.classroomId)) ?? [];
    list.push(String(row.districtId));
    districtsOf.set(String(row.classroomId), list);
  }

  const schoolIds = [...new Set(schoolOf.values())];
  const districtIds = [...new Set(districtRows.map((r) => String(r.districtId)))];
  const scopeConds = [
    and(eq(schoolCalendars.scopeType, "CLASSROOM"), inArray(schoolCalendars.scopeId, classroomIds)),
    schoolIds.length > 0 ? and(eq(schoolCalendars.scopeType, "SCHOOL"), inArray(schoolCalendars.scopeId, schoolIds)) : undefined,
    districtIds.length > 0
      ? and(eq(schoolCalendars.scopeType, "DISTRICT"), inArray(schoolCalendars.scopeId, districtIds))
      : undefined,
  ].filter((c) => c !== undefined);
  const calendarRows: Array<{
    id: string;
    scopeType: string;
    scopeId: string;
    createdAt: Date;
    source: string | null;
    sourceRef: unknown;
    termCount: number;
  }> =
    await db
      .select({
        id: schoolCalendars.id,
        scopeType: schoolCalendars.scopeType,
        scopeId: schoolCalendars.scopeId,
        createdAt: schoolCalendars.createdAt,
        // school_calendars.source / source_ref (0350, IX03): 'manual' | 'lms' + the importing course.
        source: sql<string | null>`"school_calendars"."source"`,
        sourceRef: sql<unknown>`"school_calendars"."source_ref"`,
        // Qualified by hand: drizzle renders a select-list column unqualified,
        // which inside this subquery would bind to the TERMS table's own id.
        termCount: sql<number>`(SELECT count(*) FROM school_calendar_terms t WHERE t.calendar_id = "school_calendars"."id")::int`,
      })
      .from(schoolCalendars)
      .where(and(eq(schoolCalendars.tenantId, tenantId), or(...scopeConds)));
  // Newest row per scope — a replaced or yielded calendar no longer governs.
  calendarRows.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || String(b.id).localeCompare(String(a.id)),
  );
  const newest = new Map<string, (typeof calendarRows)[number]>();
  for (const row of calendarRows) {
    const key = `${row.scopeType}:${row.scopeId}`;
    if (!newest.has(key)) newest.set(key, row);
  }
  const hasTerms = (key: string) => Number(newest.get(key)?.termCount ?? 0) > 0;

  // Which LMS courses still feed which classroom: this connection's mapped
  // pairs, plus — for a classroom whose LMS calendar names another source —
  // that source's course when its connection is live and its mapping to the
  // classroom still counts under that connection's review policy.
  const connectionKey = String(connection.id).toLowerCase();
  const feeding = new Set(pairs.map((p) => `${connectionKey}|${String(p.courseKey)}|${String(p.classroomId)}`));
  const foreign = classroomIds
    .map((classroomId) => {
      const own = newest.get(`CLASSROOM:${classroomId}`);
      const owner = own?.source === "lms" && hasTerms(`CLASSROOM:${classroomId}`) ? lmsOwner(own.sourceRef) : null;
      return owner ? { classroomId, ...owner } : null;
    })
    .filter((o): o is { classroomId: string; connectionId: string; externalCourseId: string } => o !== null)
    .filter((o) => !feeding.has(`${o.connectionId}|${o.externalCourseId}|${o.classroomId}`) && UUID_RE.test(o.connectionId));
  if (foreign.length > 0) {
    const otherFeeds: Array<{ connectionId: string; externalId: string; classroomId: string; mappingStatus: string; config: unknown }> =
      await db
        .select({
          connectionId: externalCourses.connectionId,
          externalId: externalCourses.externalId,
          classroomId: externalCourseMappings.aivoClassId,
          mappingStatus: externalCourseMappings.mappingStatus,
          config: integrationConnections.config,
        })
        .from(externalCourses)
        .innerJoin(externalCourseMappings, eq(externalCourseMappings.externalCourseId, externalCourses.id))
        .innerJoin(integrationConnections, eq(integrationConnections.id, externalCourses.connectionId))
        .where(
          and(
            eq(integrationConnections.tenantId, tenantId),
            inArray(integrationConnections.status, LIVE_CONNECTION_STATUSES),
            inArray(externalCourses.connectionId, [...new Set(foreign.map((o) => o.connectionId))]),
            isNull(externalCourses.deletedAt),
            inArray(externalCourseMappings.aivoClassId, [...new Set(foreign.map((o) => o.classroomId))]),
            inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
          ),
        );
    for (const row of otherFeeds) {
      const authoritative = (row.config as any)?.reviewPolicy?.autoMatchedIsAuthoritative === true;
      if (row.mappingStatus !== "CONFIRMED" && !authoritative) continue;
      feeding.add(`${String(row.connectionId).toLowerCase()}|${String(row.externalId)}|${String(row.classroomId)}`);
    }
  }

  const governed: Record<GoverningSource, number> = { lms: 0, classroom: 0, school: 0, district: 0 };
  const missing: string[] = [];
  const stale: string[] = [];
  for (const classroomId of classroomIds) {
    const own = newest.get(`CLASSROOM:${classroomId}`);
    const schoolId = schoolOf.get(classroomId);
    if (own && hasTerms(`CLASSROOM:${classroomId}`)) {
      governed[own.source === "lms" ? "lms" : "classroom"] += 1;
      const owner = own.source === "lms" ? lmsOwner(own.sourceRef) : null;
      if (own.source === "lms" && !(owner && feeding.has(`${owner.connectionId}|${owner.externalCourseId}|${classroomId}`))) {
        stale.push(classroomId);
      }
    } else if (schoolId && hasTerms(`SCHOOL:${schoolId}`)) governed.school += 1;
    else if ((districtsOf.get(classroomId) ?? []).some((d) => hasTerms(`DISTRICT:${d}`))) governed.district += 1;
    else missing.push(classroomId);
  }

  const n = classroomIds.length;
  if (missing.length === 0 && stale.length > 0) {
    return {
      state: "STALE",
      detail: `${stale.length} of ${n} mapped classroom(s) keep LMS term dates that can no longer refresh — the course that imported them no longer feeds the classroom (other_lms_source_owns_calendar: reconnected or re-mapped); see docs/runbooks/classroom-sync-tenant-enablement.md §8`,
    };
  }
  if (missing.length === 0) {
    return {
      state: "READY",
      detail: `${n}/${n} mapped classroom(s) have term dates (${governed.lms} LMS-imported · ${governed.classroom} classroom · ${governed.school} school · ${governed.district} district)`,
    };
  }

  const first = missing[0];
  let why: string;
  if (!input.providerReadsCalendar) {
    const name = PROVIDER_NAMES[connection.connectorId] ?? connection.connectorId;
    why = `${name} exposes no term or break dates; publish a school or district calendar`;
  } else if (!input.calendarsOn) {
    why = "LMS calendar import is off for this district (classroomSyncCalendars)";
  } else {
    const courseKeys = pairs.filter((p) => String(p.classroomId) === first).map((p) => String(p.courseKey));
    const cursorRows: Array<{ courseKey: string; cursor: unknown; updatedAt: Date }> =
      courseKeys.length === 0
        ? []
        : await db
            .select({
              courseKey: integrationSyncCursors.courseKey,
              cursor: integrationSyncCursors.cursor,
              updatedAt: integrationSyncCursors.updatedAt,
            })
            .from(integrationSyncCursors)
            .where(
              and(
                eq(integrationSyncCursors.connectionId, connection.id),
                eq(integrationSyncCursors.resourceType, CALENDAR_CURSOR_RESOURCE),
                inArray(integrationSyncCursors.courseKey, courseKeys),
              ),
            );
    cursorRows.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    const cursor = cursorRows
      .map((r) => r.cursor as CalendarCursor | null)
      .find((c) => c && typeof c.outcome === "string");
    const entry = cursor?.classrooms?.find((c) => c.classroomId === first) ?? cursor ?? null;
    if (!entry) why = "no calendar import has run yet";
    else if (entry.reason === "provider_exposes_no_term_dates") {
      why = "Google Classroom exposes no term or break dates; publish a school or district calendar";
    } else if (entry.reason === "no_term_dates") why = "the LMS course has no term dates";
    else if (entry.outcome === "failed") why = `last calendar import failed (${entry.reason ?? "unknown"})`;
    else why = `last calendar import: ${entry.outcome}${entry.reason ? ` (${entry.reason})` : ""}`;
  }
  return {
    state: "CALENDAR_MISSING",
    detail: `${missing.length} of ${n} mapped classroom(s) have no term dates — ${why}`,
  };
}
