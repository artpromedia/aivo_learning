/**
 * The ONE instructional-target decision plane (syllabus-sync WS3/WS4).
 *
 * Every learning-svc runtime — the primary Adaptive Lesson Shell, the
 * general sessions route, and (via the same brain-svc resolver contract)
 * tutor/homework sessions — resolves its curriculum through THIS module:
 *
 *   brain-svc curriculum resolver  (WHAT the published curriculum is)
 *   × integration-svc focus overlay (approved LMS classwork, policy-gated)
 *   × holiday-plan item             (parent-approved break plan)
 *   → one deterministic combination → the canonical target + the exact
 *     lesson_sessions provenance columns + the planner's canonical input.
 *
 * Combination policy (deterministic, in order):
 *  1. An approved ACTIVE holiday-plan item is the immediate target when one
 *     exists for today (parent approval is the authority during breaks) —
 *     the explicit `holidayPlanItemId` launch, or (BX08, plain lesson
 *     launches only) today's first open item for the subject found in the
 *     learner's timezone (plan → its calendar → resolver; never UTC).
 *  1b. BX08 item 4: on a break day (the resolver serves `breakTarget`), the
 *     resolver's break-mode target — holiday_prep / summer_bridge, a preview
 *     one step ahead of the child's own delivery level — even when the child
 *     opened a tutor normally. The weekly-plan and LMS overlays do not apply
 *     in break mode. Gated by the holidayPlans flag (off by default); when
 *     the break path does not run, the resolver's break-mode (preview)
 *     content is never read as the current class objective.
 *  2. The published curriculum objective is the target.
 *  3. An APPROVED/EDITED external classwork alignment may PRIORITIZE the
 *     immediate practice target (never replace the published objective)
 *     under the tenant's classroomSyncFocus policy — never when marked
 *     supplemental unless supplemental practice is explicitly requested.
 *  4. Failures are typed: an unreachable resolver yields an `unavailable`
 *     target with retryable degradation — persisted, surfaced, never dressed
 *     as an honest "no curriculum".
 */
import { createHash } from "node:crypto";
import type {
  ResolvedExternalFocus,
  ResolvedHolidayContext,
  ResolvedInstructionalTarget,
  TargetDegradationCode,
} from "@aivo/aivo-intelligence-contracts";
import {
  isRetryableDegradation,
  CALENDAR_SCOPES,
  TARGET_DEGRADATION_CODES,
  canonicalTargetIdentity,
  RESOLVED_TARGET_SCHEMA_VERSION,
} from "@aivo/aivo-intelligence-contracts";
import type { CanonicalCurriculumTargetLike, CurriculumSourceAnchor } from "@aivo/pedagogy";
import { TEACHER_OBJECTIVE_UNBOUND, normalizeSourceAnchor, normalizeTeacherConstraints } from "@aivo/pedagogy";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { eq, sql } from "drizzle-orm";
import { curriculumObjectiveStandards, curriculumUnitObjectives, curriculumVersionUnits } from "@aivo/db";
import { isTenantFlagEnabled } from "../lib/tenant-flags.js";
import {
  fetchActiveWeeklyPlan,
  fetchWeeklyObjectiveEvidence,
  plannerTargetFromWeeklyPlan,
  selectWeeklyObjective,
} from "./weekly-plan-target.js";
import {
  flattenSkillRefs,
  mappingSteers,
  normalizeMappingStatus,
  readTeacherAlignmentPolicy,
  type MappingStatus,
  type TeacherAlignmentPolicy,
} from "./objective-skill-mapping.js";
import {
  reportDownstreamFailure,
  type DowntreamCallContext,
} from "../lib/downstream.js";
import {
  breakHolidayContext,
  breakTargetForPlanner,
  breakTargetFrom,
  breakTargetProvenance,
  findTodaysHolidayItem,
  loadHolidayLaunch,
  planItemHolidayContext,
  previewWindowFor,
  todayInTimezone,
  DEFAULT_LEARNER_TIMEZONE,
  type BreakTarget,
  type HolidayLaunchLookup,
  type PreviewWindow,
} from "./holiday-target.js";
import { stateOrderFromContext, type StateOrder } from "./state-order-focus.js";

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL ?? "http://localhost:3002";
const INTEGRATION_SVC_URL = process.env.INTEGRATION_SVC_URL ?? "http://localhost:3068";

export const TARGET_SERVICE_VERSION = "instructional-target/1";

// ---------------------------------------------------------------------------
// Raw downstream fetchers (moved verbatim from sessions.ts so both runtimes
// share ONE implementation; failure semantics unchanged).
// ---------------------------------------------------------------------------

/** Resolve the live curriculum context from brain-svc. Null on failure —
 *  callers stamp the typed degraded provenance, never blank. */
export async function fetchCurriculumContext(
  learnerId: string,
  subject: string,
  ctx: DowntreamCallContext = {},
  on?: string | null,
): Promise<Record<string, unknown> | null> {
  const endpoint = "GET /api/brain/:learnerId/curriculum-context";
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const headers: Record<string, string> = {};
  if (token) headers["X-Service-Token"] = token;
  const onParam = on ? `&on=${encodeURIComponent(on)}` : "";
  try {
    const res = await fetch(
      `${BRAIN_SVC_URL}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?subject=${encodeURIComponent(subject)}${onParam}`,
      { headers, ...(ctx.signal ? { signal: ctx.signal } : {}) },
    );
    if (res.ok) {
      return (await res.json()) as Record<string, unknown>;
    }
    reportDownstreamFailure({
      service: "brain-svc",
      endpoint,
      statusCode: res.status,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? learnerId,
      tracker: ctx.tracker,
    });
  } catch (err) {
    reportDownstreamFailure({
      service: "brain-svc",
      endpoint,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? learnerId,
      err,
      tracker: ctx.tracker,
    });
  }
  return null;
}

export interface ExternalFocusEntry {
  id: string;
  sourceType: string;
  priority: number;
  priorityReason: string;
  state: string;
  dueAt: string | null;
  item: { id: string; title: string; itemKind: string; alternateUrl: string | null } | null;
  provenance: Record<string, unknown>;
}

/** Approved external classwork overlay from integration-svc. Null = overlay
 *  absent (no service identity, feature dark, or integration unreachable) —
 *  resolver truth stands; this call can never invent authority. */
export async function fetchExternalInstructionalFocus(
  learnerId: string,
  subject: string,
  ctx: DowntreamCallContext = {},
): Promise<{ focusEnabled: boolean; entries: ExternalFocusEntry[] } | null> {
  const endpoint = "GET /api/internal/classroom-sync/learners/:learnerId/instructional-focus";
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) return null; // No service identity → no overlay, never a guess.
  try {
    const res = await fetch(
      `${INTEGRATION_SVC_URL}/api/internal/classroom-sync/learners/${encodeURIComponent(learnerId)}/instructional-focus?subject=${encodeURIComponent(subject)}`,
      { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(2_500) },
    );
    if (res.ok) return (await res.json()) as { focusEnabled: boolean; entries: ExternalFocusEntry[] };
    // 404/503 = integration-svc absent or dark — a normal degraded state,
    // only unexpected statuses are worth a downstream-failure report.
    if (res.status !== 404 && res.status !== 503) {
      reportDownstreamFailure({
        service: "integration-svc",
        endpoint,
        statusCode: res.status,
        correlationId: ctx.correlationId,
        learnerId: ctx.learnerId ?? learnerId,
        tracker: ctx.tracker,
      });
    }
  } catch {
    // Timeout/unreachable: overlay silently absent; resolver truth stands.
  }
  return null;
}

// ---------------------------------------------------------------------------
// Provenance mapping (moved verbatim from sessions.ts)
// ---------------------------------------------------------------------------

export interface CurriculumProvenanceColumns {
  schoolingMode: string | null;
  deliveryMode: string;
  curriculumSource: string | null;
  curriculumProvenance: Record<string, unknown>;
  pacingPlanId: string | null;
  pacingWeekId: string | null;
  effectiveDate: string | null;
  curriculumVersionId: string | null;
  curriculumUnitId: string | null;
  curriculumObjectiveIds: string[];
}

/**
 * Map a resolved curriculum context onto the lesson_sessions provenance
 * columns. Always returns a writable object — when the resolver is
 * unreachable we still stamp a `degraded_fallback`/`resolver_unavailable`
 * provenance so the run is never silently un-attributed.
 */
export function curriculumProvenanceValues(
  context: Record<string, unknown> | null,
): CurriculumProvenanceColumns {
  if (!context) {
    return {
      schoolingMode: null,
      deliveryMode: "degraded_fallback",
      curriculumSource: "grade_level_fallback",
      curriculumProvenance: { degradationReason: "resolver_unavailable" },
      pacingPlanId: null,
      pacingWeekId: null,
      effectiveDate: null,
      curriculumVersionId: null,
      curriculumUnitId: null,
      curriculumObjectiveIds: [],
    };
  }
  const prov = (context.provenance as Record<string, unknown> | undefined) ?? {};
  const asStr = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
  // GEN-ED Curriculum Alignment: pin the exact PUBLISHED curriculum consumed.
  // The resolver's provenance ids win; objectiveDetails ids are the fallback
  // when an older resolver omits provenance.objectiveIds entirely.
  const provObjectiveIds = Array.isArray(prov.objectiveIds)
    ? (prov.objectiveIds as unknown[]).filter((v): v is string => typeof v === "string" && v !== "")
    : null;
  return {
    schoolingMode: asStr(context.schoolingMode),
    deliveryMode: asStr(context.deliveryMode) ?? "degraded_fallback",
    curriculumSource: asStr(context.curriculumSource),
    curriculumProvenance: prov,
    pacingPlanId: asStr(prov.pacingPlanId),
    pacingWeekId: asStr(prov.pacingWeekId),
    effectiveDate: asStr(prov.effectiveDate),
    curriculumVersionId: asStr(context.curriculumVersionId) ?? asStr(prov.curriculumVersionId),
    curriculumUnitId: asStr(prov.unitId) ?? asStr(context.activeUnitId),
    curriculumObjectiveIds:
      provObjectiveIds ??
      objectiveDetailsFrom(context)
        .map((o) => o.id)
        .filter((id): id is string => id !== null),
  };
}

/** The curriculum pins a lesson row and its instruction contract record. */
export interface TaughtCurriculumPins {
  curriculumVersionId: string | null;
  curriculumUnitId: string | null;
  curriculumObjectiveIds: string[];
}

/**
 * CC11 (audit S5): the curriculum pins of the objective the planner TAUGHT.
 *
 * When approved classwork formed the planner's target (`external_alignment`),
 * the lesson taught the alignment's objective, in the alignment's unit. The
 * resolver's columns name the active unit and its whole objective list, so
 * recording them credited the lesson to objectives it did not teach and sent
 * the wrong unit to the LMS. In that case the pins are the planner target's
 * version, unit and single objective. Every other planner source keeps the
 * resolver's columns unchanged.
 *
 * The version is the same either way: `canonicalTargetForPlanner` admits an
 * alignment only on the resolver's published version. A target with no
 * objective id falls back to the resolver's columns rather than recording
 * an empty list.
 */
export function taughtCurriculumPins(
  bundle: {
    provenance: Pick<CurriculumProvenanceColumns, "curriculumVersionId" | "curriculumUnitId" | "curriculumObjectiveIds">;
    plannerTargetSource: PlannerTargetSource;
    canonicalForPlanner: CanonicalCurriculumTargetLike | null;
  },
): TaughtCurriculumPins {
  const resolver: TaughtCurriculumPins = {
    curriculumVersionId: bundle.provenance.curriculumVersionId,
    curriculumUnitId: bundle.provenance.curriculumUnitId,
    curriculumObjectiveIds: bundle.provenance.curriculumObjectiveIds,
  };
  const target = bundle.canonicalForPlanner;
  if (bundle.plannerTargetSource !== "external_alignment" || !target) return resolver;
  const objectiveId = typeof target.objectiveId === "string" && target.objectiveId ? target.objectiveId : null;
  if (!objectiveId) return resolver;
  const unitId = typeof target.unitId === "string" && target.unitId ? target.unitId : null;
  const versionId = typeof target.curriculumVersionId === "string" && target.curriculumVersionId
    ? target.curriculumVersionId
    : resolver.curriculumVersionId;
  return { curriculumVersionId: versionId, curriculumUnitId: unitId, curriculumObjectiveIds: [objectiveId] };
}

// Sources that carry an authoritative curriculum-synced published plan.
export const AUTHORITATIVE_CURRICULUM_SOURCES = new Set([
  "teacher_uploaded_plan",
  "school_curriculum",
  "district_curriculum",
]);

export type ObjectiveDetail = {
  id: string | null;
  text: string | null;
  standardCodes: string[];
  /**
   * BX06 (contract C): the objective's STEERING graph skill ids, as brain-svc
   * serves them (flattened; only confirmed — or proposed under the tenant
   * policy — mappings). Both stored shapes are tolerated defensively.
   */
  skillRefs: string[];
  /** proposed | confirmed | unmapped; null when an older resolver omits it. */
  mappingStatus: MappingStatus | null;
  /**
   * SG08: method/material lines the class source requires for THIS objective
   * (wire contract §2). [] when the resolver reports none or omits the field
   * — never invented. Untrusted source text, normalised to bounded lines.
   */
  teacherConstraints: string[];
  /** SG08: where THIS objective sits in the class source; null when unknown. */
  sourceAnchor: CurriculumSourceAnchor | null;
};

export function objectiveDetailsFrom(context: Record<string, unknown> | null): ObjectiveDetail[] {
  if (!context || !Array.isArray(context.objectiveDetails)) return [];
  return (context.objectiveDetails as unknown[])
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .map((o) => {
      const skillRefs = flattenSkillRefs(o.skillRefs);
      return {
        id: typeof o.id === "string" && o.id ? o.id : null,
        text: typeof o.text === "string" && o.text ? o.text : null,
        standardCodes: Array.isArray(o.standardCodes)
          ? (o.standardCodes as unknown[]).filter((c): c is string => typeof c === "string")
          : [],
        skillRefs,
        mappingStatus:
          o.mappingStatus === undefined || o.mappingStatus === null
            ? null
            : normalizeMappingStatus(o.mappingStatus, skillRefs),
        teacherConstraints: normalizeTeacherConstraints(o.teacherConstraints),
        sourceAnchor: normalizeSourceAnchor(o.sourceAnchor),
      };
    });
}

/**
 * BX06: stamp a TEACHER-sourced planner target that carries no steering
 * skill as `teacher_objective_unbound` — the default walk runs, the
 * objective is never draped over it and never `validated`. Non-teacher
 * sources keep their pre-BX06 semantics.
 */
export function withTeacherObjectiveBinding(
  target: CanonicalCurriculumTargetLike,
): CanonicalCurriculumTargetLike {
  const refs = (target.skillRefs ?? []).filter((r) => typeof r === "string" && r.length > 0);
  const teacherSourced = target.sourceType === "teacher_uploaded_plan";
  return {
    ...target,
    skillRefs: refs,
    unboundReason: teacherSourced && refs.length === 0 ? TEACHER_OBJECTIVE_UNBOUND : null,
  };
}

// ---------------------------------------------------------------------------
// Focus eligibility policy (WS3 rules B/C)
// ---------------------------------------------------------------------------

/**
 * Pick the external-focus entry that may PRIORITIZE the immediate practice
 * target. Deterministic and shared by every runtime:
 *  - only when the tenant's focus feature is on (focusEnabled — server truth
 *    from integration-svc, never a client claim);
 *  - never a supplemental item unless supplemental practice was explicitly
 *    requested (then ONLY supplemental items are eligible);
 *  - the entry must carry a real titled item (tombstoned items have none).
 */
export function selectExternalFocusEntry(
  focus: { focusEnabled: boolean; entries: ExternalFocusEntry[] } | null,
  opts: { supplementalRequested?: boolean } = {},
): ExternalFocusEntry | null {
  if (!focus?.focusEnabled) return null;
  const wantSupplemental = opts.supplementalRequested === true;
  return (
    focus.entries.find((entry) => {
      const isSupplemental = entry.provenance?.supplemental === true;
      if (wantSupplemental !== isSupplemental) return false;
      return typeof entry.item?.title === "string" && entry.item.title.length > 0;
    }) ?? null
  );
}

// ---------------------------------------------------------------------------
// Canonical target assembly
// ---------------------------------------------------------------------------

export interface ResolveTargetOptions {
  learnerId: string;
  subject: string;
  tenantId: string | null;
  /** Effective date override (tests / holiday items); default = resolver's. */
  on?: string | null;
  /** Explicit supplemental-practice launch (WS3 rule B/C). */
  supplementalRequested?: boolean;
  /** Skip the external-focus overlay entirely (e.g. holiday items). */
  skipExternalFocus?: boolean;
  /**
   * BX08: the client's explicit holiday-plan item launch. It outranks the
   * break-mode target and the implicit today's-item lookup; the resolver
   * pre-loads it (the Lesson Shell still owns the refusal semantics).
   */
  holidayPlanItemId?: string | null;
  /**
   * BX08: run the implicit today's-item lookup. The Lesson Shell sets this
   * ONLY for a plain lesson launch (lesson mode, no concept / intake
   * objective / open topic / LMS or teacher-assigned / homework entry, not
   * supplemental): a child who asked for something specific is never
   * silently re-routed onto — and credited for — a parent-approved item.
   * Default false (previews and other callers never mark items).
   */
  implicitHolidayItem?: boolean;
  /** Clock for the implicit today's-item lookup (tests). */
  now?: Date;
  /**
   * CC-14: a db handle enables the direct weekly-plan overlay (the no-LMS
   * operating mode). Callers without one simply resolve without it — the
   * syllabus sequence continues, never a blocked state.
   */
  db?: unknown;
  ctx?: DowntreamCallContext;
}

export interface ResolvedTargetBundle {
  /** Raw brain-svc context (null = resolver unreachable). */
  context: Record<string, unknown> | null;
  /** The canonical wire-contract target. */
  target: ResolvedInstructionalTarget;
  /** Exact lesson_sessions column values. */
  provenance: CurriculumProvenanceColumns;
  /** The focus entry that may prioritize practice (already policy-filtered). */
  externalFocusEntry: ExternalFocusEntry | null;
  focusEnabled: boolean;
  /** Planner input preserving the published objective. */
  canonicalForPlanner: CanonicalCurriculumTargetLike | null;
  /**
   * R07: which authority shaped the planner's immediate objective —
   * `external_alignment` ONLY when the selected entry's same-version
   * alignment actually formed the target the planner receives, and
   * `weekly_plan` ONLY when an applicable direct plan did (CC-14).
   * Provenance labels must follow this, never the mere presence of a
   * focus entry or plan row.
   */
  plannerTargetSource: PlannerTargetSource;
  /**
   * CC-14: the applicable direct weekly plan, when one shaped (or could
   * shape) this week. null = truthfully absent — the syllabus sequence
   * continues; surfaces say "no weekly plan", never "blocked".
   */
  weeklyPlan: {
    id: string;
    revision: number;
    weekStart: string;
    weekEnd: string;
    /** B08: the per-learner progression pick — which objective this session
     *  is FOR, so consumers persist an exact, evidence-advancing identity
     *  instead of a permanent objectives[0]. */
    selectedObjective: {
      index: number;
      id: string | null;
      /** SG07: the plan objective's stable id + wording digest (evidence key). */
      planObjectiveId?: string | null;
      objectiveContentHash?: string | null;
      text: string;
      allCompleted: boolean;
    } | null;
  } | null;
  /**
   * BX06 (contract G): the teacher-sourced target in play (teacher-published
   * syllabus objective or weekly plan) and whether it actually steers this
   * lesson. null = no teacher-sourced target. Also persisted verbatim as
   * `provenance.curriculumProvenance.teacherTarget`.
   */
  teacherTarget: TeacherTargetProvenance | null;
  /**
   * BX08 (contract E.1): the resolver's break-mode block when it STEERS this
   * resolution (holidayPlans flag on, no holiday item won). null otherwise.
   */
  breakTarget: BreakTarget | null;
  /** The planner's preview window for the break target (null = review at level). */
  previewWindow: PreviewWindow | null;
  /**
   * BX08 precedence 1: the holiday-plan item launch in play — explicit
   * (pre-loaded; may be a typed refusal the Lesson Shell maps) or implicit
   * (today's item; only ever a valid ACTIVE launch). null = none.
   */
  holidayLaunch: HolidayLaunchLookup | null;
  /**
   * BX10 phase 2 (contract E.3): the state's standards order for the child's
   * grade — handed to the planner ONLY when the ZIP-jurisdiction tier won and
   * no teacher/school/district/weekly-plan/LMS target shaped the lesson.
   */
  stateOrder: StateOrder | null;
}

export interface TeacherTargetProvenance {
  /** The teacher's target stays visible to adults even when it does not steer. */
  visible: true;
  steering: boolean;
  reason: "teacher_alignment_off" | typeof TEACHER_OBJECTIVE_UNBOUND | null;
  /** Which authority carried the teacher target. */
  source: "resolver" | "external_alignment" | "weekly_plan" | "break_target";
  objectiveId: string | null;
  objectiveText: string | null;
  mappingStatus: string | null;
  /** The steering graph skills (empty when unbound or alignment off). */
  skillRefs: string[];
  teacherAlignment: TeacherAlignmentPolicy["teacherAlignment"];
  teacherAlignmentSource: TeacherAlignmentPolicy["teacherAlignmentSource"];
}

function asStr(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

/**
 * The resolver's sourceStatus as a consumer may state it. BX08: on a break
 * day brain-svc's content is the next term's preview. A skill-graph preview
 * is standards-catalogue content, not a published unit — the resolver sends
 * no version pin for it — so neither the wire target nor the generation
 * grounding claims `published` without the exact version pin (contract
 * refinement), even from an older resolver that still says so.
 */
export function resolverSourceStatus(context: Record<string, unknown> | null): string | null {
  const rawBreak = context?.breakTarget as Record<string, unknown> | null | undefined;
  const resolverStatus = asStr(context?.sourceStatus);
  return rawBreak &&
    typeof rawBreak === "object" &&
    asStr(rawBreak.nextTermSource) !== "teacher_syllabus" &&
    resolverStatus === "published" &&
    curriculumProvenanceValues(context).curriculumVersionId === null
    ? "standards_catalogue"
    : resolverStatus;
}

function degradationCodeOf(reason: string | null): TargetDegradationCode | null {
  if (!reason) return null;
  return (TARGET_DEGRADATION_CODES as readonly string[]).includes(reason)
    ? (reason as TargetDegradationCode)
    : "resolver_error";
}

function externalFocusContract(
  entry: ExternalFocusEntry | null,
  supplementalRequested: boolean,
): ResolvedExternalFocus | null {
  if (!entry?.item) return null;
  const prov = entry.provenance ?? {};
  const provider = asStr(prov.provider);
  if (!provider) return null;
  const review = asStr(prov.reviewStatus);
  return {
    sourceItemId: entry.item.id,
    provider: provider as ResolvedExternalFocus["provider"],
    courseId: asStr(prov.externalCourseId) ?? "",
    title: entry.item.title,
    dueAt: entry.dueAt,
    reviewStatus: (review === "EDITED"
      ? "EDITED"
      : supplementalRequested
        ? "SUPPLEMENTAL"
        : "APPROVED") as ResolvedExternalFocus["reviewStatus"],
    focusMode: supplementalRequested ? "supplemental" : "priority",
    rationale: entry.priorityReason || "CURRICULUM_ACTIVE",
    objectiveIds: Array.isArray(prov.objectiveIds)
      ? (prov.objectiveIds as unknown[]).filter((v): v is string => typeof v === "string")
      : [],
    standardIds: Array.isArray(prov.standardIds)
      ? (prov.standardIds as unknown[]).filter((v): v is string => typeof v === "string")
      : [],
  };
}

/** Assemble the wire-contract target from the raw context + focus. */
export function buildResolvedTarget(args: {
  context: Record<string, unknown> | null;
  learnerId: string;
  tenantId: string | null;
  subject: string;
  externalFocusEntry: ExternalFocusEntry | null;
  supplementalRequested: boolean;
  /** BX08: the holiday leg (plan item or break-mode target); null = none. */
  holiday?: ResolvedHolidayContext | null;
  /** BX08: the break-mode block (fills pacing.breakId/breakKind). */
  breakTarget?: BreakTarget | null;
}): ResolvedInstructionalTarget {
  const { context } = args;
  const calendar = (context?.calendar as Record<string, unknown> | null | undefined) ?? null;
  const calendarScope = asStr(calendar?.scopeType);
  const provenance = (context?.provenance as Record<string, unknown> | undefined) ?? {};
  const cols = curriculumProvenanceValues(context);
  const details = objectiveDetailsFrom(context);
  const degradationReason = context
    ? asStr(context.degradationReason)
    : "resolver_unavailable";
  const code = degradationCodeOf(degradationReason);
  const resolutionState = context
    ? ((asStr(context.resolutionState) as ResolvedInstructionalTarget["resolutionState"] | null) ??
      (degradationReason || context.fallbackUsed === true ? "degraded" : "resolved"))
    : "unavailable";
  const sourceStatus = resolverSourceStatus(context);
  const target: ResolvedInstructionalTarget = {
    schemaVersion: RESOLVED_TARGET_SCHEMA_VERSION,
    tenantId: args.tenantId ?? asStr(context?.tenantId) ?? "",
    learnerId: args.learnerId,
    subject: args.subject,
    resolvedAt: new Date().toISOString(),
    // The learner's own date (the governing calendar's timezone), never UTC.
    effectiveDate: cols.effectiveDate ?? todayInTimezone(asStr(context?.timezone)),
    // Same fallback as effectiveDate (contract §0.2), so the label matches the date.
    timezone: asStr(context?.timezone) ?? DEFAULT_LEARNER_TIMEZONE,
    resolutionState,
    deliveryMode: cols.deliveryMode as ResolvedInstructionalTarget["deliveryMode"],
    schoolingMode: cols.schoolingMode as ResolvedInstructionalTarget["schoolingMode"],
    curriculum: {
      sourceType: (cols.curriculumSource ??
        "grade_level_fallback") as ResolvedInstructionalTarget["curriculum"]["sourceType"],
      sourceId: asStr(context?.curriculumSourceId),
      sourceStatus: (sourceStatus ??
        "fallback") as ResolvedInstructionalTarget["curriculum"]["sourceStatus"],
      authorityType: null,
      authorityName: asStr(context?.sourceAuthority),
      verificationStatus: null,
      curriculumVersionId: cols.curriculumVersionId,
      assignmentId: asStr(provenance.assignmentId),
      academicYear: asStr(context?.academicYear),
      termNumber: typeof context?.termNumber === "number" ? context.termNumber : null,
      gradeTarget: asStr(context?.gradeLevel),
      courseCode: asStr((context?.course as Record<string, unknown> | null)?.code),
      courseName: asStr((context?.course as Record<string, unknown> | null)?.name),
      unitId: cols.curriculumUnitId,
      unitTitle: asStr(context?.activeUnit),
      activeObjectiveIds: cols.curriculumObjectiveIds,
      objectives: details.map((d) => ({
        id: d.id ?? "",
        text: d.text ?? "",
        requirement: "required" as const,
        cognitiveLevel: null,
        skillRefs: d.skillRefs,
        standardCodes: d.standardCodes,
      })),
      validatedStandards: Array.isArray(context?.standards)
        ? (context!.standards as unknown[]).filter((s): s is string => typeof s === "string")
        : [],
      effectiveFrom: null,
      effectiveTo: null,
    },
    pacing: {
      calendarId: asStr(calendar?.calendarId) ?? args.breakTarget?.calendarId ?? null,
      calendarScope:
        calendarScope && (CALENDAR_SCOPES as readonly string[]).includes(calendarScope)
          ? (calendarScope as ResolvedInstructionalTarget["pacing"]["calendarScope"])
          : null,
      pacingPlanId: cols.pacingPlanId,
      pacingWeekId: cols.pacingWeekId,
      calendarState: (asStr(context?.calendarState) === "not_applicable"
        ? "none"
        : ((asStr(context?.calendarState) ?? "none") as ResolvedInstructionalTarget["pacing"]["calendarState"])),
      weekStart: null,
      weekEnd: null,
      breakId: args.breakTarget?.breakId ?? null,
      breakKind: args.breakTarget?.breakKind ?? null,
    },
    externalFocus: externalFocusContract(args.externalFocusEntry, args.supplementalRequested),
    holiday: args.holiday ?? null,
    degradation: code
      ? {
          code,
          retryable: isRetryableDegradation(code),
          messageKey: `states.${code === "resolver_unavailable" || code === "resolver_error" ? "RESOLVER_UNAVAILABLE" : code === "no_authoritative_curriculum_source" ? "NO_AUTHORITATIVE_SOURCE" : "DEGRADED"}`,
        }
      : null,
    provenance: {
      resolverVersion:
        asStr(context?.resolverVersion) ?? asStr(provenance.resolverVersion) ?? TARGET_SERVICE_VERSION,
      sourceVersion: null,
      assignmentVersion: asStr(provenance.assignmentId),
      externalSyncRunId: null,
      resolutionHash: asStr(context?.resolutionHash) ?? "sha256:" + "0".repeat(64),
    },
  };
  // A locally-assembled hash when the resolver did not supply one (older
  // resolver or unavailable state) — still reconcilable, clearly local.
  if (!asStr(context?.resolutionHash)) {
    target.provenance.resolutionHash = `sha256:${createHash("sha256")
      .update(canonicalTargetIdentity(target))
      .digest("hex")}`;
  }
  return target;
}

/**
 * B08: load ONE objective's complete detail (text, unit, validated standard
 * codes) from the published curriculum's own rows, verifying it belongs to
 * the expected version. Null when the objective cannot be fully resolved —
 * a half-resolved target must never ship.
 */
export async function fetchObjectiveDetail(
  db: any,
  objectiveId: string,
  expectedVersionId: string | undefined,
  opts: { proposedMappingsSteer?: boolean } = {},
): Promise<{
  objectiveText: string;
  unitId: string;
  unitTitle: string | null;
  standardCodes: string[];
  /** BX06: the STEERING mapped skills only (contract B). */
  skillRefs: string[];
  mappingStatus: MappingStatus;
  /** SG08: this objective's own source requirements ([] / null when none). */
  teacherConstraints: string[];
  sourceAnchor: CurriculumSourceAnchor | null;
} | null> {
  const [row] = await db
    .select({
      objectiveText: curriculumUnitObjectives.objectiveText,
      unitId: curriculumUnitObjectives.unitId,
      unitTitle: curriculumVersionUnits.title,
      versionId: curriculumVersionUnits.versionId,
      skillRefs: curriculumUnitObjectives.skillRefs,
      mappingStatus: curriculumUnitObjectives.mappingStatus,
      // SG08: read through to_jsonb so the query is valid whether or not the
      // ingestion migration that adds these columns has been applied (a
      // missing key is NULL, i.e. "none recorded").
      teacherConstraints: sql<unknown>`to_jsonb(${curriculumUnitObjectives}) -> 'teacher_constraints'`,
      sourceAnchor: sql<unknown>`to_jsonb(${curriculumUnitObjectives}) -> 'source_anchor'`,
    })
    .from(curriculumUnitObjectives)
    .innerJoin(curriculumVersionUnits, eq(curriculumUnitObjectives.unitId, curriculumVersionUnits.id))
    .where(eq(curriculumUnitObjectives.id, objectiveId))
    .limit(1);
  if (!row?.objectiveText) return null;
  if (expectedVersionId && String(row.versionId) !== expectedVersionId) return null;
  const standardRows = await db
    .select({ code: curriculumObjectiveStandards.standardCode })
    .from(curriculumObjectiveStandards)
    .where(eq(curriculumObjectiveStandards.objectiveId, objectiveId));
  const refs = flattenSkillRefs(row.skillRefs);
  const mappingStatus = normalizeMappingStatus(row.mappingStatus, refs);
  return {
    objectiveText: String(row.objectiveText),
    unitId: String(row.unitId),
    unitTitle: row.unitTitle ? String(row.unitTitle) : null,
    standardCodes: standardRows
      .map((r: any) => (r.code ? String(r.code) : ""))
      .filter((c: string) => c.length > 0),
    skillRefs: mappingSteers(mappingStatus, opts.proposedMappingsSteer === true) ? refs : [],
    mappingStatus,
    teacherConstraints: normalizeTeacherConstraints(row.teacherConstraints),
    sourceAnchor: normalizeSourceAnchor(row.sourceAnchor),
  };
}

/** Which authority shaped the planner's immediate objective. BX08:
 *  `break_target` = the resolver's break-mode preview/review target. */
export type PlannerTargetSource = "resolver" | "external_alignment" | "weekly_plan" | "break_target" | "none";

/**
 * Planner input preserving the published objective (WS3 rule A/D).
 *
 * R07 (2026-09-17 recheck): when a policy-selected external classwork entry
 * is in play (priority mode), its ALIGNMENT — which points INTO the same
 * published curriculum version — now PRIORITIZES the immediate objective the
 * planner receives. The pre-fix code recorded the external entry only as
 * provenance while the planner planned the resolver's default objective, so
 * the "class aligned" label could overstate what the lesson actually taught.
 * Guardrails, unchanged in spirit:
 *   - the published curriculum stays the frame: an alignment referencing a
 *     DIFFERENT (stale) version never redirects the planner;
 *   - a task title is never substituted for a validated objective — when the
 *     aligned objective's text is not among the resolver's current details,
 *     the id is passed with a null text for the planner to map/enrich;
 *   - without an authoritative published target there is nothing for the
 *     alignment to prioritize (it cannot create authority on its own).
 */
export function canonicalTargetForPlanner(
  context: Record<string, unknown> | null,
  externalFocusEntry: ExternalFocusEntry | null = null,
  opts: { supplementalRequested?: boolean } = {},
): { target: CanonicalCurriculumTargetLike | null; source: PlannerTargetSource } {
  if (!context) return { target: null, source: "none" };
  const cols = curriculumProvenanceValues(context);
  if (!cols.curriculumSource || !AUTHORITATIVE_CURRICULUM_SOURCES.has(cols.curriculumSource)) {
    return { target: null, source: "none" };
  }
  const details = objectiveDetailsFrom(context);
  const first = details.find((d) => d.text !== null) ?? null;
  const unitTitle = asStr(context.activeUnit);
  if (!first && !unitTitle) return { target: null, source: "none" };
  const base: CanonicalCurriculumTargetLike = withTeacherObjectiveBinding({
    curriculumVersionId: cols.curriculumVersionId,
    unitId: cols.curriculumUnitId,
    unitTitle,
    objectiveId: first?.id ?? null,
    objectiveText: first?.text ?? null,
    standardCodes: Array.isArray(context.standards)
      ? (context.standards as unknown[]).filter((s): s is string => typeof s === "string")
      : (first?.standardCodes ?? []),
    framework: asStr(context.framework),
    gradeTarget: asStr(context.gradeLevel),
    sourceType: cols.curriculumSource,
    // BX06: the objective's own steering mapping (contract C), never [].
    skillRefs: first?.skillRefs ?? [],
    mappingStatus: first?.mappingStatus ?? null,
    // SG08: the objective's own source requirements and anchor.
    teacherConstraints: first?.teacherConstraints ?? [],
    sourceAnchor: first?.sourceAnchor ?? null,
  });

  // Supplemental practice deliberately does not steer the canonical target.
  if (!externalFocusEntry || opts.supplementalRequested === true) {
    return { target: base, source: "resolver" };
  }
  const prov = externalFocusEntry.provenance ?? {};
  const alignedVersion = asStr(prov.curriculumVersionId);
  const alignedObjectiveIds = Array.isArray(prov.objectiveIds)
    ? (prov.objectiveIds as unknown[]).filter((v): v is string => typeof v === "string" && v !== "")
    : [];
  // A missing or MISMATCHED version means the alignment predates the active
  // published version — resolver truth stands (stale alignments never
  // reactivate an old objective).
  if (!alignedVersion || alignedVersion !== base.curriculumVersionId || alignedObjectiveIds.length === 0) {
    return { target: base, source: "resolver" };
  }
  const alignedObjectiveId = alignedObjectiveIds[0];
  const alignedDetail = details.find((d) => d.id === alignedObjectiveId) ?? null;
  return {
    target: withTeacherObjectiveBinding({
      ...base,
      unitId: asStr(prov.unitId) ?? base.unitId,
      objectiveId: alignedObjectiveId,
      // The validated objective's own text when the resolver carries it;
      // otherwise null for the planner to map — NEVER the item title.
      objectiveText: alignedDetail?.text ?? null,
      standardCodes: alignedDetail?.standardCodes?.length
        ? alignedDetail.standardCodes
        : base.standardCodes,
      // BX06: the ALIGNED objective's own mapping — never the default one's.
      skillRefs: alignedDetail?.skillRefs ?? [],
      mappingStatus: alignedDetail?.mappingStatus ?? null,
      // SG08: the ALIGNED objective's own requirements — never the default
      // objective's (a method required for objective A says nothing about B).
      teacherConstraints: alignedDetail?.teacherConstraints ?? [],
      sourceAnchor: alignedDetail?.sourceAnchor ?? null,
    }),
    source: "external_alignment",
  };
}

/**
 * The full resolution: live resolver + policy-filtered focus overlay,
 * combined deterministically. One call, every runtime.
 */
export async function resolveInstructionalTarget(
  opts: ResolveTargetOptions,
): Promise<ResolvedTargetBundle> {
  // curriculumTargetV2 KILL SWITCH (default ON — the canonical target IS the
  // shipped path). Killed → no resolver/focus calls; sessions persist an
  // honest feature_disabled degraded provenance, never a fabricated claim.
  if (!resolveEnterpriseFlags(process.env).curriculumTargetV2) {
    const target = buildResolvedTarget({
      context: null,
      learnerId: opts.learnerId,
      tenantId: opts.tenantId,
      subject: opts.subject,
      externalFocusEntry: null,
      supplementalRequested: opts.supplementalRequested === true,
    });
    target.degradation = {
      code: "feature_disabled",
      retryable: false,
      messageKey: "states.FEATURE_DISABLED",
    };
    const provenance = curriculumProvenanceValues(null);
    provenance.curriculumProvenance = { degradationReason: "feature_disabled" };
    return {
      context: null,
      target,
      provenance,
      externalFocusEntry: null,
      focusEnabled: false,
      canonicalForPlanner: null,
      plannerTargetSource: "none",
      weeklyPlan: null,
      teacherTarget: null,
      breakTarget: null,
      previewWindow: null,
      holidayLaunch: null,
      stateOrder: null,
    };
  }
  const context = await fetchCurriculumContext(
    opts.learnerId,
    opts.subject,
    opts.ctx ?? {},
    opts.on ?? null,
  );

  // BX08 precedence 1 — a holiday-plan item launch. The explicit launch is
  // pre-loaded (its refusal stays typed for the Lesson Shell); without one,
  // today's open item for this subject in an ACTIVE plan (plan timezone,
  // never UTC) takes the same launch path. Read failures never invent one.
  const holidayPlansOn = await isTenantFlagEnabled(opts.db, opts.tenantId, "holidayPlans");
  const explicitItemId = asStr(opts.holidayPlanItemId);
  let holidayLaunch: HolidayLaunchLookup | null = null;
  if (explicitItemId && opts.db && holidayPlansOn) {
    holidayLaunch = await loadHolidayLaunch(opts.db, {
      learnerId: opts.learnerId,
      itemId: explicitItemId,
      subject: opts.subject,
      origin: "explicit",
    }).catch(() => null);
  } else if (
    !explicitItemId &&
    opts.db &&
    holidayPlansOn &&
    opts.implicitHolidayItem === true &&
    opts.supplementalRequested !== true
  ) {
    const today = await findTodaysHolidayItem(opts.db, opts.learnerId, opts.subject, {
      now: opts.now,
      on: opts.on ?? null,
      // The plan's (or its calendar's) timezone first; then the learner's.
      timezone: asStr(context?.timezone),
    }).catch(() => null);
    if (today) {
      const lookup = await loadHolidayLaunch(opts.db, {
        learnerId: opts.learnerId,
        itemId: today.itemId,
        subject: opts.subject,
        origin: "implicit",
      }).catch(() => null);
      if (lookup?.ok) holidayLaunch = lookup;
    }
  }
  const itemWins = explicitItemId !== null || holidayLaunch?.ok === true;
  const parsedBreak = breakTargetFrom(context);
  const itemHoliday =
    holidayLaunch?.ok === true
      ? planItemHolidayContext(holidayLaunch.launch, parsedBreak?.summerBridgeOptIn === true)
      : null;

  // BX08 precedence 2 — the resolver's break-mode target, with no item.
  if (holidayPlansOn && !itemWins && opts.supplementalRequested !== true && parsedBreak) {
    return resolveBreakModeTarget(opts, context, parsedBreak, holidayLaunch);
  }
  // brain-svc computes break mode whatever the flag: on a break day its
  // content/objectiveDetails/activeUnit (and, for a teacher_syllabus
  // preview, its top-level curriculumVersionId) describe the NEXT term's
  // preview, not the class's current objective. When the break path did not
  // run (holidayPlans off, an item won, or supplemental practice), that
  // content must never be read as the current class objective — there is
  // no canonical resolver target, so the default walk runs at the child's
  // own level with no class claim. The weekly-plan and LMS overlays (real
  // teacher/class authority) keep their normal semantics.
  const breakContentServed =
    !!context && !!context.breakTarget && typeof context.breakTarget === "object";

  let externalFocusEntry: ExternalFocusEntry | null = null;
  let focusEnabled = false;
  if (!opts.skipExternalFocus) {
    const focus = await fetchExternalInstructionalFocus(opts.learnerId, opts.subject, opts.ctx ?? {});
    focusEnabled = focus?.focusEnabled === true;
    externalFocusEntry = selectExternalFocusEntry(focus, {
      supplementalRequested: opts.supplementalRequested,
    });
  }
  const target = buildResolvedTarget({
    context,
    learnerId: opts.learnerId,
    tenantId: opts.tenantId,
    subject: opts.subject,
    externalFocusEntry,
    supplementalRequested: opts.supplementalRequested === true,
    holiday: itemHoliday,
    // Pacing identity only (contract E.1: pacing.breakId/breakKind come
    // from context.calendar + breakTarget) — never the precedence.
    breakTarget: parsedBreak,
  });
  let planner: { target: CanonicalCurriculumTargetLike | null; source: PlannerTargetSource } = breakContentServed
    ? { target: null, source: "none" }
    : canonicalTargetForPlanner(context, externalFocusEntry, {
        supplementalRequested: opts.supplementalRequested,
      });
  // BX06: the tenant mapping policy (contract B) + the learner's
  // teacherAlignment switch (contract G), read once per resolution.
  const policy = await readTeacherAlignmentPolicy(opts.db, {
    tenantId: opts.tenantId ?? asStr(context?.tenantId),
    learnerId: opts.learnerId,
  });

  // B08: an external-alignment fold whose objective sits OUTSIDE the
  // resolver's current details carries the id with a null text. The audit
  // probe showed the downstream pedagogy resolver then taught another
  // objective's content under the new id ("fractions id, addition text").
  // Resolve the COMPLETE objective from the published version's own rows;
  // when it cannot be resolved, external alignment did not actually form
  // the target — the resolver's own objective stands and no consumed flag
  // may claim otherwise.
  if (
    planner.source === "external_alignment" &&
    planner.target &&
    planner.target.objectiveId &&
    !planner.target.objectiveText
  ) {
    const enriched = opts.db
      ? await fetchObjectiveDetail(
          opts.db,
          String(planner.target.objectiveId),
          asStr(planner.target.curriculumVersionId) ?? undefined,
          { proposedMappingsSteer: policy.proposedMappingsSteer },
        ).catch(() => null)
      : null;
    if (enriched) {
      planner = {
        source: "external_alignment",
        target: withTeacherObjectiveBinding({
          ...planner.target,
          unitId: enriched.unitId,
          unitTitle: enriched.unitTitle ?? planner.target.unitTitle,
          objectiveText: enriched.objectiveText,
          standardCodes: enriched.standardCodes.length
            ? enriched.standardCodes
            : planner.target.standardCodes,
          // BX06: the enriched objective's own steering mapping.
          skillRefs: enriched.skillRefs,
          mappingStatus: enriched.mappingStatus,
          teacherConstraints: enriched.teacherConstraints,
          sourceAnchor: enriched.sourceAnchor,
        }),
      };
    } else {
      planner = canonicalTargetForPlanner(context, null, {
        supplementalRequested: opts.supplementalRequested,
      });
    }
  }

  // CC-14: the direct weekly-plan overlay. By default the teacher's explicit
  // plan for THIS week outranks the LMS classwork overlay — LMS is not
  // inherently more authoritative than a direct plan
  // (AIVO_WEEKLY_PLAN_PRIORITY=below_external flips the configured order).
  // Absent plan or absent db → the syllabus sequence simply continues.
  let plannerTarget = planner.target;
  let plannerSource: PlannerTargetSource = planner.source;
  let weeklyPlanSummary: ResolvedTargetBundle["weeklyPlan"] = null;
  if (opts.db && opts.supplementalRequested !== true) {
    const plan = await fetchActiveWeeklyPlan(
      opts.db,
      opts.learnerId,
      opts.subject,
      target.effectiveDate ?? opts.on ?? null,
    ).catch(() => null);
    if (plan) {
      // B08: per-learner progression from persisted completion evidence —
      // objectives[0] is never the permanent target, and absent evidence
      // (fresh learner, read failure) keeps the first objective honestly.
      // BX06: only a session that taught the objective (binding bound, or a
      // pre-BX06 row) completes it; a bridge session keeps it selected; an
      // unbound practice session defers it behind objectives with no evidence.
      const evidence = await fetchWeeklyObjectiveEvidence(
        opts.db,
        opts.learnerId,
        plan,
      ).catch(() => ({ completed: new Set<number>(), deferred: new Set<number>() }));
      const selected = selectWeeklyObjective(plan, evidence.completed, evidence.deferred);
      weeklyPlanSummary = {
        id: plan.id,
        revision: plan.revision,
        weekStart: plan.weekStart,
        weekEnd: plan.weekEnd,
        selectedObjective: {
          index: selected.index,
          id: selected.syllabusObjectiveId,
          planObjectiveId: selected.planObjectiveId,
          objectiveContentHash: selected.contentHash,
          text: selected.text,
          allCompleted: selected.allCompleted,
        },
      };
      const weeklyBeatsExternal = process.env.AIVO_WEEKLY_PLAN_PRIORITY !== "below_external";
      if (plannerSource !== "external_alignment" || weeklyBeatsExternal) {
        // BX06: a syllabus-pinned plan objective that carries no steering
        // mapping of its own inherits its syllabus row's steering mapping
        // (same version only — fetchObjectiveDetail verifies it).
        let chosen = selected;
        const planSteers = mappingSteers(selected.mappingStatus, policy.proposedMappingsSteer) && selected.skillRefs.length > 0;
        if (!planSteers && selected.syllabusObjectiveId) {
          const row = await fetchObjectiveDetail(
            opts.db,
            selected.syllabusObjectiveId,
            plan.curriculumVersionId ?? undefined,
            { proposedMappingsSteer: policy.proposedMappingsSteer },
          ).catch(() => null);
          if (row && row.skillRefs.length > 0) {
            chosen = {
              ...selected,
              skillRefs: row.skillRefs,
              mappingStatus: row.mappingStatus,
              standardCodes: selected.standardCodes.length ? selected.standardCodes : row.standardCodes,
            };
          }
        }
        plannerTarget = plannerTargetFromWeeklyPlan(plan, planner.target, chosen, {
          proposedMappingsSteer: policy.proposedMappingsSteer,
        });
        plannerSource = "weekly_plan";
      }
    }
  }

  // BX06 (contract G): teacherAlignment 'off' — a teacher-sourced target
  // (weekly plan, teacher-published syllabus) does not steer; the next
  // precedence source does. The weekly plan falls back to the resolver's
  // target; a teacher-published resolver target falls back to the default
  // walk (brain-svc serves only the winning assignment). The teacher target
  // stays VISIBLE in provenance, never silently dropped.
  const teacherCandidate =
    plannerTarget && plannerTarget.sourceType === "teacher_uploaded_plan" && plannerSource !== "none"
      ? { target: plannerTarget, source: plannerSource as TeacherTargetProvenance["source"] }
      : null;
  let teacherTarget: TeacherTargetProvenance | null = null;
  if (teacherCandidate) {
    const off = policy.teacherAlignment === "off";
    const refs = [...(teacherCandidate.target.skillRefs ?? [])];
    teacherTarget = {
      visible: true,
      steering: !off && refs.length > 0,
      reason: off ? "teacher_alignment_off" : refs.length === 0 ? TEACHER_OBJECTIVE_UNBOUND : null,
      source: teacherCandidate.source,
      objectiveId: teacherCandidate.target.objectiveId ?? null,
      objectiveText: teacherCandidate.target.objectiveText ?? null,
      mappingStatus: teacherCandidate.target.mappingStatus ?? null,
      skillRefs: off ? [] : refs,
      teacherAlignment: policy.teacherAlignment,
      teacherAlignmentSource: policy.teacherAlignmentSource,
    };
    if (off) {
      if (plannerSource === "weekly_plan" && planner.target && planner.target.sourceType !== "teacher_uploaded_plan") {
        plannerTarget = planner.target;
        plannerSource = planner.source;
      } else {
        plannerTarget = null;
        plannerSource = "none";
      }
    }
  }

  const provenance = curriculumProvenanceValues(context);
  if (teacherTarget) {
    provenance.curriculumProvenance = { ...provenance.curriculumProvenance, teacherTarget };
  }
  // BX10 phase 2 (contract E.3): teacher syllabus > school/district > ZIP.
  // The state's order reaches the planner only when no published, weekly-
  // plan or LMS target shaped the lesson (and no holiday item won).
  const publishedShaped =
    plannerSource === "weekly_plan" ||
    plannerSource === "external_alignment" ||
    (plannerTarget !== null && AUTHORITATIVE_CURRICULUM_SOURCES.has(String(plannerTarget.sourceType ?? "")));
  const stateOrder = !publishedShaped && !itemWins ? stateOrderFromContext(context) : null;
  return {
    context,
    target,
    provenance,
    externalFocusEntry,
    focusEnabled,
    canonicalForPlanner: plannerTarget,
    plannerTargetSource: plannerSource,
    weeklyPlan: weeklyPlanSummary,
    teacherTarget,
    breakTarget: null,
    previewWindow: null,
    holidayLaunch,
    stateOrder,
  };
}

/**
 * BX08 precedence 2 (contract E.1.2): the resolver's break-mode target. The
 * planner receives `breakTargetForPlanner` (teacher binding applied; a
 * teacher-sourced preview obeys the learner's teacherAlignment switch
 * exactly as BX06) and the preview window; the weekly-plan and LMS
 * overlays do not apply on a break day. The wire target carries the
 * holiday leg, the calendar and the break identity; provenance carries the
 * resolver's breakTarget record (previewBand + deliveryLevel + enrolledGrade).
 */
async function resolveBreakModeTarget(
  opts: ResolveTargetOptions,
  context: Record<string, unknown> | null,
  bt: BreakTarget,
  holidayLaunch: HolidayLaunchLookup | null,
): Promise<ResolvedTargetBundle> {
  const target = buildResolvedTarget({
    context,
    learnerId: opts.learnerId,
    tenantId: opts.tenantId,
    subject: opts.subject,
    externalFocusEntry: null,
    supplementalRequested: false,
    holiday: breakHolidayContext(bt),
    breakTarget: bt,
  });
  const policy = await readTeacherAlignmentPolicy(opts.db, {
    tenantId: opts.tenantId ?? asStr(context?.tenantId),
    learnerId: opts.learnerId,
  });
  const raw = breakTargetForPlanner(context, bt);
  let plannerTarget: CanonicalCurriculumTargetLike | null = raw ? withTeacherObjectiveBinding(raw) : null;
  let teacherTarget: TeacherTargetProvenance | null = null;
  if (plannerTarget && plannerTarget.sourceType === "teacher_uploaded_plan") {
    const off = policy.teacherAlignment === "off";
    const refs = [...(plannerTarget.skillRefs ?? [])];
    teacherTarget = {
      visible: true,
      steering: !off && refs.length > 0,
      reason: off ? "teacher_alignment_off" : refs.length === 0 ? TEACHER_OBJECTIVE_UNBOUND : null,
      source: "break_target",
      objectiveId: plannerTarget.objectiveId ?? null,
      objectiveText: plannerTarget.objectiveText ?? null,
      mappingStatus: plannerTarget.mappingStatus ?? null,
      skillRefs: off ? [] : refs,
      teacherAlignment: policy.teacherAlignment,
      teacherAlignmentSource: policy.teacherAlignmentSource,
    };
    // Off: the teacher's preview objective does not steer; the preview
    // window still applies (the break comes from the calendar, not the
    // teacher), so the default walk runs one step ahead of the child.
    if (off) plannerTarget = null;
  }
  const provenance = curriculumProvenanceValues(context);
  provenance.curriculumProvenance = {
    ...provenance.curriculumProvenance,
    breakTarget: breakTargetProvenance(context, bt),
    ...(teacherTarget ? { teacherTarget } : {}),
  };
  return {
    context,
    target,
    provenance,
    externalFocusEntry: null,
    focusEnabled: false,
    canonicalForPlanner: plannerTarget,
    plannerTargetSource: "break_target",
    weeklyPlan: null,
    teacherTarget,
    breakTarget: bt,
    previewWindow: previewWindowFor(bt, context),
    holidayLaunch,
    stateOrder: null,
  };
}
