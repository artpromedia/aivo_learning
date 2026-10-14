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
 *     exists for today (parent approval is the authority during breaks).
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
  ResolvedInstructionalTarget,
  TargetDegradationCode,
} from "@aivo/aivo-intelligence-contracts";
import {
  isRetryableDegradation,
  TARGET_DEGRADATION_CODES,
  canonicalTargetIdentity,
  RESOLVED_TARGET_SCHEMA_VERSION,
} from "@aivo/aivo-intelligence-contracts";
import type { CanonicalCurriculumTargetLike } from "@aivo/pedagogy";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { eq } from "drizzle-orm";
import { curriculumObjectiveStandards, curriculumUnitObjectives, curriculumVersionUnits } from "@aivo/db";
import {
  fetchActiveWeeklyPlan,
  fetchCompletedWeeklyObjectiveIndexes,
  plannerTargetFromWeeklyPlan,
  selectWeeklyObjective,
} from "./weekly-plan-target.js";
import {
  reportDownstreamFailure,
  type DowntreamCallContext,
} from "../lib/downstream.js";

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
  strict = false,
): Promise<Record<string, unknown> | null> {
  const endpoint = "GET /api/brain/:learnerId/curriculum-context";
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const headers: Record<string, string> = {};
  if (token) headers["X-Service-Token"] = token;
  const onParam = on ? `&on=${encodeURIComponent(on)}` : "";
  try {
    const res = await fetch(
      `${BRAIN_SVC_URL}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?subject=${encodeURIComponent(subject)}${onParam}`,
      { headers, ...(strict ? { signal: AbortSignal.timeout(5000) } : {}) },
    );
    if (res.ok) {
      const context = await res.json().catch(() => null);
      if (strict && (!context || typeof context !== "object" || Array.isArray(context))) {
        throw Object.assign(new Error("Invalid canonical curriculum context"), { code: "curriculum_content_unavailable", statusCode: 422 });
      }
      return context as Record<string, unknown> | null;
    }
    reportDownstreamFailure({
      service: "brain-svc",
      endpoint,
      statusCode: res.status,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? learnerId,
      tracker: ctx.tracker,
    });
    if (strict) throw Object.assign(new Error("Canonical curriculum context unavailable"), {
      code: res.status >= 500 ? "curriculum_transport_unavailable" : res.status === 401 || res.status === 403 ? "curriculum_policy_forbidden" : "curriculum_content_unavailable",
      statusCode: res.status >= 500 ? 503 : res.status === 401 || res.status === 403 ? 403 : 422,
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
    if (strict) {
      if (typeof (err as { code?: string })?.code === "string" && (err as { code: string }).code.startsWith("curriculum_")) throw err;
      throw Object.assign(new Error("Canonical curriculum context transport unavailable"), { code: "curriculum_transport_unavailable", statusCode: 503 });
    }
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

// Sources that carry an authoritative curriculum-synced published plan.
export const AUTHORITATIVE_CURRICULUM_SOURCES = new Set([
  "teacher_uploaded_plan",
  "school_curriculum",
  "district_curriculum",
]);

export type ObjectiveDetail = { id: string | null; text: string | null; standardCodes: string[] };

export function objectiveDetailsFrom(context: Record<string, unknown> | null): ObjectiveDetail[] {
  if (!context || !Array.isArray(context.objectiveDetails)) return [];
  return (context.objectiveDetails as unknown[])
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .map((o) => ({
      id: typeof o.id === "string" && o.id ? o.id : null,
      text: typeof o.text === "string" && o.text ? o.text : null,
      standardCodes: Array.isArray(o.standardCodes)
        ? (o.standardCodes as unknown[]).filter((c): c is string => typeof c === "string")
        : [],
    }));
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
  strictDependencies?: boolean;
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
      text: string;
      allCompleted: boolean;
    } | null;
  } | null;
}

function asStr(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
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
}): ResolvedInstructionalTarget {
  const { context } = args;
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
  const target: ResolvedInstructionalTarget = {
    schemaVersion: RESOLVED_TARGET_SCHEMA_VERSION,
    tenantId: args.tenantId ?? asStr(context?.tenantId) ?? "",
    learnerId: args.learnerId,
    subject: args.subject,
    resolvedAt: new Date().toISOString(),
    effectiveDate: cols.effectiveDate ?? new Date().toISOString().slice(0, 10),
    timezone: asStr(context?.timezone) ?? "UTC",
    resolutionState,
    deliveryMode: cols.deliveryMode as ResolvedInstructionalTarget["deliveryMode"],
    schoolingMode: cols.schoolingMode as ResolvedInstructionalTarget["schoolingMode"],
    curriculum: {
      sourceType: (cols.curriculumSource ??
        "grade_level_fallback") as ResolvedInstructionalTarget["curriculum"]["sourceType"],
      sourceId: asStr(context?.curriculumSourceId),
      sourceStatus: (asStr(context?.sourceStatus) ??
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
        skillRefs: [],
        standardCodes: d.standardCodes,
      })),
      validatedStandards: Array.isArray(context?.standards)
        ? (context!.standards as unknown[]).filter((s): s is string => typeof s === "string")
        : [],
      effectiveFrom: null,
      effectiveTo: null,
    },
    pacing: {
      calendarId: null,
      calendarScope: null,
      pacingPlanId: cols.pacingPlanId,
      pacingWeekId: cols.pacingWeekId,
      calendarState: (asStr(context?.calendarState) === "not_applicable"
        ? "none"
        : ((asStr(context?.calendarState) ?? "none") as ResolvedInstructionalTarget["pacing"]["calendarState"])),
      weekStart: null,
      weekEnd: null,
      breakId: null,
      breakKind: null,
    },
    externalFocus: externalFocusContract(args.externalFocusEntry, args.supplementalRequested),
    holiday: null,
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
): Promise<{
  objectiveText: string;
  unitId: string;
  unitTitle: string | null;
  standardCodes: string[];
} | null> {
  const [row] = await db
    .select({
      objectiveText: curriculumUnitObjectives.objectiveText,
      unitId: curriculumUnitObjectives.unitId,
      unitTitle: curriculumVersionUnits.title,
      versionId: curriculumVersionUnits.versionId,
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
  return {
    objectiveText: String(row.objectiveText),
    unitId: String(row.unitId),
    unitTitle: row.unitTitle ? String(row.unitTitle) : null,
    standardCodes: standardRows
      .map((r: any) => (r.code ? String(r.code) : ""))
      .filter((c: string) => c.length > 0),
  };
}

/** Which authority shaped the planner's immediate objective. */
export type PlannerTargetSource = "resolver" | "external_alignment" | "weekly_plan" | "none";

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
  const base: CanonicalCurriculumTargetLike = {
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
    skillRefs: [],
  };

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
    target: {
      ...base,
      unitId: asStr(prov.unitId) ?? base.unitId,
      objectiveId: alignedObjectiveId,
      // The validated objective's own text when the resolver carries it;
      // otherwise null for the planner to map — NEVER the item title.
      objectiveText: alignedDetail?.text ?? null,
      standardCodes: alignedDetail?.standardCodes?.length
        ? alignedDetail.standardCodes
        : base.standardCodes,
    },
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
    };
  }
  const context = await fetchCurriculumContext(
    opts.learnerId,
    opts.subject,
    opts.ctx ?? {},
    opts.on ?? null,
    opts.strictDependencies === true,
  );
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
  });
  let planner = canonicalTargetForPlanner(context, externalFocusEntry, {
    supplementalRequested: opts.supplementalRequested,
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
        ).catch(() => null)
      : null;
    if (enriched) {
      planner = {
        source: "external_alignment",
        target: {
          ...planner.target,
          unitId: enriched.unitId,
          unitTitle: enriched.unitTitle ?? planner.target.unitTitle,
          objectiveText: enriched.objectiveText,
          standardCodes: enriched.standardCodes.length
            ? enriched.standardCodes
            : planner.target.standardCodes,
        },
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
      const completed = await fetchCompletedWeeklyObjectiveIndexes(
        opts.db,
        opts.learnerId,
        plan.id,
      ).catch(() => new Set<number>());
      const selected = selectWeeklyObjective(plan, completed);
      weeklyPlanSummary = {
        id: plan.id,
        revision: plan.revision,
        weekStart: plan.weekStart,
        weekEnd: plan.weekEnd,
        selectedObjective: {
          index: selected.index,
          id: selected.syllabusObjectiveId,
          text: selected.text,
          allCompleted: selected.allCompleted,
        },
      };
      const weeklyBeatsExternal = process.env.AIVO_WEEKLY_PLAN_PRIORITY !== "below_external";
      if (plannerSource !== "external_alignment" || weeklyBeatsExternal) {
        plannerTarget = plannerTargetFromWeeklyPlan(plan, planner.target, selected);
        plannerSource = "weekly_plan";
      }
    }
  }

  return {
    context,
    target,
    provenance: curriculumProvenanceValues(context),
    externalFocusEntry,
    focusEnabled,
    canonicalForPlanner: plannerTarget,
    plannerTargetSource: plannerSource,
    weeklyPlan: weeklyPlanSummary,
  };
}
