/**
 * B05/B06 — the ONE server-owned teaching context every planner and pack
 * resolver in tutor-svc consumes.
 *
 * The audit found three ways a plan could be built from the wrong level:
 * the legacy `/api/tutors/:key/plan` picked the FIRST default pack before
 * the grade was even resolved; the agent open sanitized client overrides
 * into a gated body but handed the RAW body to plan composition; and
 * composition preferred `body.gradeBand` or the brain's general
 * `grade_band` over the learner's measured, per-subject instructional
 * level. This module resolves the governed context once (tenant, learner,
 * enrolled/presentation grade, target grade, per-subject instructional
 * level with provenance, accommodations, response methods, measurement
 * state) and offers the pure selection rules the routes apply:
 *
 *   - `selectPlanningBand`: which band content is selected at, and why;
 *   - `gateClientContentPack`: a caller-supplied pack is honoured only for a
 *     trusted service caller AND only when it binds to this tutor's subject
 *     and declared bands;
 *   - `negotiateFunctioningLevelDetailed`: a NON_VERBAL / PRE_SYMBOLIC
 *     learner is never silently negotiated to a verbal level — a less
 *     supportive level is only acceptable when a usable non-verbal response
 *     method is actually on file;
 *   - `planReadinessOf`: the honest readiness the open response carries —
 *     a target-bound teaching plan is distinct from conversation-only help,
 *     and an assigned lesson without a valid binding names its recovery.
 *
 * Subject levels stay independent: a grade-7 learner may be served science
 * at grade 5, math at grade 7 and foundational reading, each from its own
 * context. The presentation grade (enrolled) rides along so examples and
 * register stay age-appropriate while prerequisites are taught.
 */
import { TUTOR_SUBJECTS, type SubjectInstructionalContext } from "@aivo/aivo-intelligence-contracts";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
import type { ContentPack } from "@aivo/content-pack";
import type { GoverningProfileLookup } from "@aivo/db";
import type { BrainContextFetch } from "./brain.js";
import { resolveGovernedInstructionalContext } from "./instructional-context.js";
import { negotiateFunctioningLevel, normalizeGradeBand } from "./learnerContext.js";

export type InstructionalBandSource =
  | "measured_subject_placement"
  | "provisional_subject_placement"
  | "legacy_subject_placement"
  | "subject_delivery_band"
  | "aggregate_delivery_band"
  | "enrolled_grade"
  | "not_assessed";

export interface CanonicalTeachingContext {
  tenantId: string;
  learnerId: string;
  subject: { requested: string; canonical: string | null };
  /** Enrolled grade — the age/presentation register, never lowered. */
  presentationGrade: string | null;
  /** Class objective target grade (governed revision / alignment). */
  targetGrade: string | null;
  /** The per-subject level instruction is served at, with provenance. */
  instructionalBand: string | null;
  instructionalBandSource: InstructionalBandSource;
  measurement: {
    state: SubjectInstructionalContext["academic"]["state"] | "unknown";
    sufficiency: string | null;
    assessedAt: string | null;
  };
  functioningLevel: string | null;
  accommodations: string[];
  requiredAccommodations: string[];
  responseModes: string[];
  communicationAccessMode: string | null;
  governance: "governed" | "authority_withdrawn" | "temporarily_unavailable" | "degraded";
  governedProfileRevisionId: string | null;
  profileVersion: number | null;
  fingerprint: string | null;
  missingEvidence: string[];
}

/** The subject spelling the Discovery resolver recognizes for a tutor. */
export function canonicalSubjectForTutor(tutorKey: string, def?: Pick<TutorDefinition, "subjects"> | null): string {
  const contractSubjects = (TUTOR_SUBJECTS as Record<string, readonly string[]>)[tutorKey];
  if (contractSubjects && contractSubjects.length > 0) return contractSubjects[0]!;
  return String(def?.subjects?.[0] ?? "math");
}

function instructionalBandOf(ctx: SubjectInstructionalContext): { band: string | null; source: InstructionalBandSource } {
  const a = ctx.academic;
  if (a.instructionalBand) {
    if (a.state === "measured") return { band: String(a.instructionalBand), source: "measured_subject_placement" };
    if (a.state === "provisional") return { band: String(a.instructionalBand), source: "provisional_subject_placement" };
    if (a.state === "legacy_uncalibrated") return { band: String(a.instructionalBand), source: "legacy_subject_placement" };
  }
  const op = ctx.operational;
  if (op.deliveryBand) {
    if (op.deliveryBandSource === "subject_placement" || op.deliveryBandSource === "ela_evidenced_minimum") {
      return { band: String(op.deliveryBand), source: "subject_delivery_band" };
    }
    if (op.deliveryBandSource === "aggregate_policy") return { band: String(op.deliveryBand), source: "aggregate_delivery_band" };
    if (op.deliveryBandSource === "enrolled_grade_policy") return { band: String(op.deliveryBand), source: "enrolled_grade" };
  }
  const enrolled = ctx.classObjective.targetCurriculumGrade ?? ctx.classObjective.enrolledGrade;
  if (enrolled) return { band: String(enrolled), source: "enrolled_grade" };
  return { band: null, source: "not_assessed" };
}

/**
 * Resolve the canonical context for (tenant, learner, subject). Never
 * throws: an unreadable governing profile or brain degrades to a context
 * built from the brain snapshot the caller already holds, labelled
 * `governance: "degraded"` so no route mistakes it for a governed read.
 */
export async function resolveCanonicalTeachingContext(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    subject: string;
    brainFetch?: (learnerId: string) => Promise<BrainContextFetch>;
    lookup?: GoverningProfileLookup;
    /** The brain snapshot the route already fetched — the degraded fallback. */
    fallbackBrainContext?: Record<string, unknown> | null;
    /** The learner row's enrolled grade when the route already loaded it. */
    enrolledGrade?: string | null;
  },
): Promise<CanonicalTeachingContext> {
  const base: CanonicalTeachingContext = {
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    subject: { requested: args.subject, canonical: null },
    presentationGrade: normalizeGradeBand(args.enrolledGrade ?? null) ?? null,
    targetGrade: null,
    instructionalBand: null,
    instructionalBandSource: "not_assessed",
    measurement: { state: "unknown", sufficiency: null, assessedAt: null },
    functioningLevel: null,
    accommodations: [],
    requiredAccommodations: [],
    responseModes: [],
    communicationAccessMode: null,
    governance: "degraded",
    governedProfileRevisionId: null,
    profileVersion: null,
    fingerprint: null,
    missingEvidence: [],
  };
  try {
    const governed = await resolveGovernedInstructionalContext(db, {
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      subject: args.subject,
      brainFetch: args.brainFetch,
      lookup: args.lookup,
    });
    if (governed.status !== "governed") {
      return { ...degradedFromBrain(base, args.fallbackBrainContext ?? null, args.subject), governance: governed.status };
    }
    const ctx = governed.context;
    const { band, source } = instructionalBandOf(ctx);
    return {
      ...base,
      subject: { requested: ctx.subjectRequested, canonical: ctx.subjectCanonical },
      presentationGrade:
        normalizeGradeBand(ctx.classObjective.enrolledGrade ? String(ctx.classObjective.enrolledGrade) : null) ??
        base.presentationGrade,
      targetGrade: ctx.classObjective.targetCurriculumGrade ? String(ctx.classObjective.targetCurriculumGrade) : null,
      instructionalBand: band,
      instructionalBandSource: source,
      measurement: { state: ctx.academic.state, sufficiency: ctx.academic.sufficiency ?? null, assessedAt: ctx.academic.assessedAt ?? null },
      functioningLevel: functioningLevelFromBrain(args.fallbackBrainContext ?? null),
      accommodations: [...ctx.access.supports],
      requiredAccommodations: [...governed.requiredAccommodations],
      responseModes: [...ctx.access.responseModes],
      communicationAccessMode: ctx.communication.accessMode ?? null,
      governance: "governed",
      governedProfileRevisionId: ctx.governedProfileRevisionId,
      profileVersion: ctx.profileVersion,
      fingerprint: ctx.fingerprint,
      missingEvidence: [...ctx.missingEvidence],
    };
  } catch {
    return degradedFromBrain(base, args.fallbackBrainContext ?? null, args.subject);
  }
}

function functioningLevelFromBrain(brain: Record<string, unknown> | null): string | null {
  const flp = brain?.functioning_level_profile as { level?: unknown } | undefined;
  return typeof flp?.level === "string" ? flp.level : null;
}

function degradedFromBrain(base: CanonicalTeachingContext, brain: Record<string, unknown> | null, subject: string): CanonicalTeachingContext {
  if (!brain) return base;
  const flp = brain.functioning_level_profile as Record<string, unknown> | undefined;
  const levels = (flp?.deliveryLevels ?? flp?.delivery_levels) as Record<string, unknown> | undefined;
  const perSubject = levels && typeof levels[subject] === "string" ? normalizeGradeBand(levels[subject] as string) : undefined;
  const alignment = brain.curriculum_alignment as Record<string, unknown> | undefined;
  const alignmentLevels = (alignment?.deliveryLevels ?? alignment?.delivery_levels) as Record<string, unknown> | undefined;
  const alignmentSubject = alignmentLevels && typeof alignmentLevels[subject] === "string" ? normalizeGradeBand(alignmentLevels[subject] as string) : undefined;
  const aggregate = typeof alignment?.delivery_level === "string" ? normalizeGradeBand(alignment.delivery_level as string) : undefined;
  const grade = typeof brain.grade_band === "string" ? normalizeGradeBand(brain.grade_band) : undefined;
  const pick = perSubject ?? alignmentSubject
    ? { band: (perSubject ?? alignmentSubject)!, source: "subject_delivery_band" as const }
    : aggregate
      ? { band: aggregate, source: "aggregate_delivery_band" as const }
      : grade
        ? { band: grade, source: "enrolled_grade" as const }
        : { band: null, source: "not_assessed" as const };
  return {
    ...base,
    presentationGrade: base.presentationGrade ?? grade ?? null,
    instructionalBand: pick.band,
    instructionalBandSource: pick.source,
    functioningLevel: functioningLevelFromBrain(brain),
    accommodations: Array.isArray(brain.active_accommodations) ? (brain.active_accommodations as unknown[]).filter((a): a is string => typeof a === "string") : [],
  };
}

export type PlanningBandSource =
  | "trusted_service_override"
  | InstructionalBandSource
  | "resolved_delivery_level"
  | "target_grade"
  | "presentation_grade"
  | "unresolved";

/**
 * The band content is selected at. Precedence: a validated TRUSTED service
 * override (audited) → the governed per-subject instructional level → the
 * route's already-resolved delivery level → the class target/presentation
 * grade → unresolved. A body value from a learner/parent never reaches
 * this function: the routes gate it first (gateClientGradeOverrides).
 */
export function selectPlanningBand(input: {
  trustedOverride?: string | null;
  canonical: Pick<CanonicalTeachingContext, "instructionalBand" | "instructionalBandSource" | "targetGrade" | "presentationGrade"> | null;
  resolvedDeliveryLevel?: string | null;
}): { band: string | null; source: PlanningBandSource } {
  const override = normalizeGradeBand(input.trustedOverride ?? null);
  if (override) return { band: override, source: "trusted_service_override" };
  const c = input.canonical;
  if (c?.instructionalBand && c.instructionalBandSource !== "not_assessed") {
    const band = normalizeGradeBand(c.instructionalBand);
    if (band) return { band, source: c.instructionalBandSource };
  }
  const delivery = normalizeGradeBand(input.resolvedDeliveryLevel ?? null);
  if (delivery) return { band: delivery, source: "resolved_delivery_level" };
  const target = normalizeGradeBand(c?.targetGrade ?? null);
  if (target) return { band: target, source: "target_grade" };
  const presentation = normalizeGradeBand(c?.presentationGrade ?? null);
  if (presentation) return { band: presentation, source: "presentation_grade" };
  return { band: null, source: "unresolved" };
}

export type ClientContentPackGate =
  | { pack: ContentPack; source: "request" }
  | { pack: null; ignored: "untrusted_caller" | "absent" }
  | { pack: null; invalid: "subject_mismatch" | "band_not_declared" | "no_activities"; detail: string };

/**
 * A request-supplied pack is honoured ONLY for a trusted service caller and
 * ONLY when it binds to this tutor: its subject must be one the tutor
 * teaches and its band one the tutor declares. A learner/parent-supplied
 * pack is ignored (and audited by the route); a mis-bound pack is a 400.
 */
export function gateClientContentPack(
  pack: unknown,
  def: Pick<TutorDefinition, "subjects" | "gradeBands">,
  isServiceCaller: boolean,
): ClientContentPackGate {
  if (!pack || typeof pack !== "object") return { pack: null, ignored: "absent" };
  if (!isServiceCaller) return { pack: null, ignored: "untrusted_caller" };
  const p = pack as ContentPack;
  if (!Array.isArray(p.activities) || p.activities.length === 0) {
    return { pack: null, invalid: "no_activities", detail: "contentPack must carry activities[]" };
  }
  const subjects = (def.subjects as readonly string[]).map((s) => s.toLowerCase());
  const packSubject = String(p.subject ?? "").toLowerCase();
  if (!subjects.includes(packSubject)) {
    return { pack: null, invalid: "subject_mismatch", detail: `contentPack subject "${p.subject}" is not taught by this tutor (${def.subjects.join(", ")})` };
  }
  if (!(def.gradeBands as readonly string[]).includes(String(p.gradeBand))) {
    return { pack: null, invalid: "band_not_declared", detail: `contentPack grade band "${p.gradeBand}" is not declared by this tutor` };
  }
  return { pack: p, source: "request" };
}

/** Response methods a non-speaking, non-typing learner can actually use. */
const NON_VERBAL_USABLE_METHODS = new Set(["touch", "switch", "eye_gaze", "aac", "partner_assisted"]);
const SUPPORT_ORDER: readonly TutorFunctioningLevel[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

export interface FunctioningLevelNegotiation {
  requested: TutorFunctioningLevel;
  negotiated: TutorFunctioningLevel | null;
  kind: "exact" | "more_supportive" | "less_supportive" | "unsupported";
  /** Response methods verified on the learner's access profile. */
  usableResponseMethods: string[];
  ok: boolean;
  reason?: "tutor_declares_no_levels" | "no_verified_nonverbal_response_method";
}

/**
 * Negotiate the tutor's supported level with provenance. Stepping to a MORE
 * supportive level is always acceptable. Stepping a NON_VERBAL or
 * PRE_SYMBOLIC learner to a LESS supportive (verbal) level is acceptable
 * only when the access profile verifies a response method the learner can
 * use without speech or typing; otherwise the negotiation is refused and
 * the route must offer a compatible alternative instead of pretending.
 */
export function negotiateFunctioningLevelDetailed(
  requested: TutorFunctioningLevel,
  def: TutorDefinition,
  access: { responseModes?: readonly string[]; communicationAccessMode?: string | null } = {},
): FunctioningLevelNegotiation {
  const negotiated = negotiateFunctioningLevel(requested, def);
  const methods = [
    ...(access.responseModes ?? []),
    ...(access.communicationAccessMode ? [access.communicationAccessMode] : []),
  ].map((m) => String(m).toLowerCase());
  const usable = [...new Set(methods.filter((m) => NON_VERBAL_USABLE_METHODS.has(m)))];
  if (!negotiated) {
    return { requested, negotiated: null, kind: "unsupported", usableResponseMethods: usable, ok: false, reason: "tutor_declares_no_levels" };
  }
  if (negotiated === requested) return { requested, negotiated, kind: "exact", usableResponseMethods: usable, ok: true };
  const direction = SUPPORT_ORDER.indexOf(negotiated) > SUPPORT_ORDER.indexOf(requested) ? "more_supportive" : "less_supportive";
  if (direction === "less_supportive" && (requested === "NON_VERBAL" || requested === "PRE_SYMBOLIC") && usable.length === 0) {
    return { requested, negotiated, kind: direction, usableResponseMethods: usable, ok: false, reason: "no_verified_nonverbal_response_method" };
  }
  return { requested, negotiated, kind: direction, usableResponseMethods: usable, ok: true };
}

export type PlanBindingOutcome =
  | "created"
  | "existing"
  | "not_attempted"
  | "not_plannable"
  | "content_unavailable"
  | "objective_unmapped"
  | "no_usable_content"
  | "band_not_authored"
  | "band_not_declared"
  | "error";

export interface PlanReadiness {
  outcome: PlanBindingOutcome | string;
  /** target_bound: a validated plan for a real objective exists. conversation_only: help without a teaching target. */
  teachingMode: "target_bound" | "conversation_only";
  /** True when the session was opened for an assigned lesson run. */
  assigned: boolean;
  /** Whether a learner-facing "taught/mastered" completion is possible from this session. */
  canCompleteAsTaught: boolean;
  reason?: string;
  detail?: string;
  recovery?: {
    action: "retry" | "reassign_objective" | "author_content" | "use_lesson_shell" | "none";
    owner: "learner" | "teacher" | "content_team" | "platform";
    message: string;
  };
}

export function planReadinessOf(
  binding: { outcome: string; reason?: string; detail?: string },
  lessonRunId: string | null,
): PlanReadiness {
  const assigned = Boolean(lessonRunId);
  const bound = binding.outcome === "created" || binding.outcome === "existing";
  if (bound) {
    return { outcome: binding.outcome, teachingMode: "target_bound", assigned, canCompleteAsTaught: true };
  }
  const base: PlanReadiness = {
    outcome: binding.outcome,
    teachingMode: "conversation_only",
    assigned,
    canCompleteAsTaught: false,
    ...(binding.reason ? { reason: binding.reason } : {}),
    ...(binding.detail ? { detail: binding.detail } : {}),
  };
  switch (binding.outcome) {
    case "objective_unmapped":
      return { ...base, recovery: { action: "reassign_objective", owner: "teacher", message: "This assignment's objective is not one this tutor can teach. Reassign it to a mapped objective or a different tutor." } };
    case "content_unavailable":
    case "no_usable_content":
    case "band_not_authored":
    case "band_not_declared":
      return { ...base, recovery: { action: "author_content", owner: "content_team", message: "No reviewed content teaches this objective at the learner's instructional level yet." } };
    case "not_plannable":
      return { ...base, recovery: { action: "use_lesson_shell", owner: "platform", message: "This tutor has no agent pedagogy pack; use the structured lesson shell for a target-bound lesson." } };
    case "error":
    case "not_attempted":
      return { ...base, recovery: { action: "retry", owner: "platform", message: "Plan composition did not complete; retry, or continue as conversation-only help." } };
    default:
      return { ...base, recovery: { action: assigned ? "retry" : "none", owner: "platform", message: "No target-bound plan is attached to this session." } };
  }
}
