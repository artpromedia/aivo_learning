/**
 * Server-authoritative remediation / replan (Prompt 0A §6).
 *
 * The turn agent (or the deterministic engine, or an adult surface) may
 * REQUEST a plan revision; only THIS module — deterministic, grounded in
 * the reviewed content pack and the pedagogy pack's misconception
 * taxonomy — produces the replacement segments. The result is a
 * `TutorPlanRevision` that bumps the plan version and pins the cursor
 * segment, so the shell can apply it without desynchronization; a request
 * that cannot be served safely is REFUSED with the honest reason (and the
 * deterministic fallback keeps teaching).
 *
 * Remediation is structural, never "a hint": replacement segments come
 * from the pack's `reteach`/`instruction` activities and follow the
 * taxonomy entry's remediation (smaller prerequisite, new representation,
 * worked example, re-explanation).
 */
import {
  TUTOR_PLAN_PHASE_STAGE,
  validateTutorLearningPlanV2,
  validateTutorPlanRevision,
  type TutorLearningPlanV2,
  type TutorPedagogyPack,
  type TutorPlanPhase,
  type TutorPlanRevision,
  type TutorPlanSegment,
  type TutorReplanRequest,
  type TutorRepresentationKind,
  type TutorResponseMethod,
} from "@aivo/aivo-intelligence-contracts";
import type { Activity, ContentPack } from "@aivo/content-pack";
import type { SkillGraph } from "@aivo/skill-graphs";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";
import {
  activityContextFamily,
  activityRepresentation,
  compatibleResponseMethods,
  validatePlanAgainstContent,
} from "./planner.js";

export interface ReplanInput {
  plan: TutorLearningPlanV2;
  request: TutorReplanRequest;
  /** MUST be the exact pack version the plan pinned (the route resolves it). */
  contentPack: ContentPack;
  pedagogyPack: TutorPedagogyPack;
  /** The tutor's skill graphs, for prerequisite validation of bridges. */
  graphs?: readonly SkillGraph[];
  /** Clock override for tests. */
  now?: () => Date;
}

/** Internal error only for malformed inputs — never for "no content". */
export class ReplanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReplanError";
  }
}

function refusal(
  input: ReplanInput,
  reason: string,
): TutorPlanRevision {
  const { plan, request } = input;
  const cursor =
    plan.segments.find((s) => s.segmentId === request.targetSegmentId) ?? plan.segments[0]!;
  return {
    requestId: request.requestId,
    planId: plan.planId,
    newPlanVersion: request.basePlanVersion,
    disposition: "refused",
    refusalReason: reason,
    cursorSegmentId: cursor.segmentId,
    appliedAt: (input.now ?? (() => new Date()))().toISOString(),
  };
}

/** Content phases that may back a replacement segment's phase. */
const REPLACEMENT_CONTENT: Partial<Record<TutorPlanPhase, readonly NonNullable<Activity["phase"]>[]>> = {
  concept: ["reteach", "instruction"],
  context: ["instruction"],
  worked_example: ["reteach", "guided_practice"],
  guided_practice: ["reteach", "guided_practice"],
  independent_practice: ["independent_practice", "formative_check"],
  application: ["summative"],
  transfer: ["transfer"],
  reflection: ["summative"],
  prerequisite_check: ["formative_check"],
};

function servesLevel(activity: Activity, level: TutorFunctioningLevel): boolean {
  const levels = activity.adaptations?.functioningLevels ?? [];
  return levels.length === 0 ? level === "STANDARD" : levels.includes(level);
}

/** Reasons that are access/recognition/tool failures, not conceptual gaps. */
const ACCESS_REASONS = new Set<TutorReplanRequest["reason"]>(["access_barrier", "tool_unavailable"]);

/**
 * Compose a revision for a replan request. Always returns a contract-valid
 * `TutorPlanRevision` — "refused" is a valid, honest result; only a
 * malformed request throws.
 *
 * PF03: replacement content is filtered by the SAME rules as planning —
 * the target skill (or a validated prerequisite, as a bridge that returns
 * to the target), this functioning level, the learner's usable response
 * methods, the actual representation, and the pinned content version.
 * Response options and supports are recomputed for the NEW activity;
 * required accommodations ride along; an access/tool failure is routed to
 * an access alternative for the same skill, never to a concept reteach.
 */
export function composePlanRevision(input: ReplanInput): TutorPlanRevision {
  const { plan, request, contentPack, pedagogyPack } = input;
  if (request.planId !== plan.planId) {
    throw new ReplanError(`request targets plan "${request.planId}", loaded "${plan.planId}"`);
  }
  if (request.basePlanVersion !== plan.planVersion) {
    // Optimistic-lock miss: the requester saw a stale plan. Refuse so the
    // caller re-reads — silently applying against the wrong base is how
    // cursors desynchronize.
    return refusal(
      input,
      `plan is at version ${plan.planVersion}, request based on ${request.basePlanVersion} — re-read and retry`,
    );
  }
  const pinned = plan.provenance.contentPackRefs[0];
  if (pinned && (pinned.packId !== contentPack.id || pinned.version !== contentPack.version)) {
    return refusal(
      input,
      `plan pinned ${pinned.packId}@${pinned.version}; ${contentPack.id}@${contentPack.version} cannot revise it`,
    );
  }
  const target = plan.segments.find((s) => s.segmentId === request.targetSegmentId);
  if (!target) {
    return refusal(input, `segment "${request.targetSegmentId}" is not in the plan`);
  }

  // The taxonomy drives WHAT the replacement teaches and HOW.
  const taxonomyEntry = request.misconceptionId
    ? pedagogyPack.misconceptionTaxonomy.find((m) => m.id === request.misconceptionId)
    : undefined;
  if (request.misconceptionId && !taxonomyEntry) {
    return refusal(
      input,
      `misconception "${request.misconceptionId}" is outside ${plan.tutorKey}'s taxonomy`,
    );
  }

  const level = plan.functioningLevel as TutorFunctioningLevel;
  const learnerMethods: TutorResponseMethod[] =
    plan.learnerAccess?.responseMethods ??
    [...new Set(plan.segments.flatMap((s) => s.responseMethodOptions))];
  const usable = contentPack.activities.filter(
    (a) => servesLevel(a, level) && compatibleResponseMethods(a, level, learnerMethods).length > 0,
  );
  // A fresh item: never re-serve the target's own (possibly exposed) items.
  const fresh = (a: Activity) => !target.activityRefs.includes(a.id);
  const nextVersion = request.basePlanVersion + 1;
  const requiredSupports = (plan.learnerAccess?.requiredAccommodations ?? []).map((c) => `accommodation:${c}`);

  let replacementPhase: TutorPlanPhase;
  let role: NonNullable<TutorPlanSegment["objectiveRole"]>;
  let candidates: Activity[];
  if (ACCESS_REASONS.has(request.reason)) {
    // Access/recognition/tool failure: same skill, same phase, an item the
    // learner can actually operate with a DIFFERENT method or presentation.
    replacementPhase = target.phase;
    role = target.objectiveRole ?? "target";
    const allowed = REPLACEMENT_CONTENT[target.phase] ?? [];
    candidates = usable.filter(
      (a) =>
        a.skillId === target.skillId &&
        fresh(a) &&
        a.phase !== undefined &&
        allowed.includes(a.phase) &&
        (compatibleResponseMethods(a, level, learnerMethods).some((m) => !target.responseMethodOptions.includes(m)) ||
          activityRepresentation(a) !== target.representation),
    );
    if (candidates.length === 0) {
      return refusal(
        input,
        `no reviewed ${target.phase} item for "${target.skillId}" offers another usable response method or presentation — this is an access gap, not a concept gap`,
      );
    }
  } else if (request.reason === "prerequisite_gap") {
    // A bridge on a validated prerequisite, returning to the target.
    replacementPhase = "concept";
    role = "prerequisite_bridge";
    const prerequisites = plan.prerequisiteProbes.map((p) => p.skillId);
    candidates = usable.filter(
      (a) =>
        prerequisites.includes(a.skillId) &&
        !plan.objective.skillIds.includes(a.skillId) &&
        (a.phase === "reteach" || a.phase === "instruction"),
    );
    if (candidates.length === 0) {
      return refusal(
        input,
        `content pack "${contentPack.id}" carries no usable teaching for a prerequisite of "${target.skillId}" — the gap is recorded; deterministic fallback continues`,
      );
    }
  } else {
    // Conceptual remediation stays on the SEGMENT'S OWN skill.
    replacementPhase = taxonomyEntry?.remediation.replacementPhase ?? "concept";
    role = target.objectiveRole ?? "target";
    const forPhase = (phase: TutorPlanPhase) =>
      usable.filter(
        (a) =>
          a.skillId === target.skillId &&
          fresh(a) &&
          a.phase !== undefined &&
          (REPLACEMENT_CONTENT[phase] ?? []).includes(a.phase),
      );
    candidates = forPhase(replacementPhase);
    if (candidates.length === 0 && replacementPhase !== "concept") {
      replacementPhase = "concept";
      candidates = forPhase("concept");
    }
    if (candidates.length === 0) {
      return refusal(
        input,
        `content pack "${contentPack.id}" carries no usable reteach material for skill "${target.skillId}" — deterministic fallback continues the planned segments`,
      );
    }
    // Representation: prefer a reviewed item that REALLY renders the
    // taxonomy's representation (or any different one); a label alone is
    // never a representation change.
    const ladder = plan.representationLadder;
    const desired: TutorRepresentationKind | undefined =
      taxonomyEntry?.remediation.representation ??
      (request.reason === "representation_ineffective"
        ? ladder[Math.max(0, ladder.indexOf(target.representation) - 1)]
        : undefined);
    const rank = (a: Activity) => {
      const rep = activityRepresentation(a);
      if (desired && rep === desired) return 0;
      if (rep !== target.representation) return 1;
      return 2;
    };
    candidates = [...candidates].sort((a, b) => rank(a) - rank(b) || a.phase!.localeCompare(b.phase!));
  }

  const lead = candidates[0]!;
  // Group at most two items that share a usable method — recomputed for
  // the NEW content, never copied from the replaced segment.
  const chosen: Activity[] = [];
  let methods: TutorResponseMethod[] = [...learnerMethods];
  for (const a of candidates) {
    if (chosen.length >= 2) break;
    if (a.skillId !== lead.skillId) continue;
    const narrowed = methods.filter((m) => compatibleResponseMethods(a, level, learnerMethods).includes(m));
    if (narrowed.length === 0) continue;
    methods = narrowed;
    chosen.push(a);
  }
  const variant = lead.adaptations?.variants?.[level as never] as { supports?: string[] } | undefined;
  const supports = [
    ...new Set([
      ...(taxonomyEntry ? [taxonomyEntry.remediation.scaffold] : []),
      ...(variant?.supports ?? []),
      ...requiredSupports,
    ]),
  ];
  const representation = activityRepresentation(lead);
  const family = activityContextFamily(lead);
  const isAccess = ACCESS_REASONS.has(request.reason);
  const segment: TutorPlanSegment = {
    segmentId: `${target.segmentId}-r${nextVersion}`,
    phase: replacementPhase,
    stage: TUTOR_PLAN_PHASE_STAGE[replacementPhase],
    skillId: lead.skillId,
    representation,
    representationSource: "activity_metadata",
    activityRefs: chosen.map((a) => a.id),
    responseMethodOptions: methods,
    supports,
    // Remediation is teaching, not assessment: its evidence is supported.
    // An access swap keeps the target's evidence channel.
    evidenceChannel: isAccess ? target.evidenceChannel : "supported",
    objectiveRole: role,
    ...(role === "prerequisite_bridge" ? { returnToSegmentId: target.segmentId } : {}),
    ...(isAccess && target.masterySignal ? { masterySignal: target.masterySignal } : {}),
    ...(isAccess && target.novelContextDescriptor ? { novelContextDescriptor: target.novelContextDescriptor } : {}),
    ...(family ? { contextFamily: family } : {}),
  };
  const changes: NonNullable<TutorPlanRevision["changes"]> = ["activity"];
  if (segment.skillId !== target.skillId) changes.push("skill");
  if (role === "prerequisite_bridge") changes.push("prerequisite");
  if (representation !== target.representation) changes.push("representation");
  if (methods.join("|") !== target.responseMethodOptions.join("|")) changes.push("response_method");
  if (supports.join("|") !== target.supports.join("|")) changes.push("supports");

  // Loop-completeness rule: a replacement whose phase differs from the
  // target's would remove a required phase from the plan, so any
  // cross-phase remediation INSERTS (teach, then return to the target);
  // only a like-for-like phase swap truly replaces. A bridge always inserts.
  const disposition =
    replacementPhase === target.phase && role !== "prerequisite_bridge" ? "replaced" : "inserted";
  const revision: TutorPlanRevision = {
    requestId: request.requestId,
    planId: plan.planId,
    newPlanVersion: nextVersion,
    disposition,
    newSegments: [segment],
    cursorSegmentId: segment.segmentId,
    appliedAt: (input.now ?? (() => new Date()))().toISOString(),
    requestedBy: request.requestedBy,
    changes,
  };
  const issues = validateTutorPlanRevision(revision, request);
  if (issues.length > 0) {
    throw new ReplanError(
      `composed revision failed contract validation: ${issues.map((i) => i.code).join(", ")}`,
    );
  }
  // The revised plan must satisfy the same contract + content semantics as
  // a fresh plan; issues the BASE already carried (legacy plans) are not
  // this revision's to fix, any new one is a composition bug.
  const known = (plan: TutorLearningPlanV2) =>
    new Set(
      [...validateTutorLearningPlanV2(plan), ...validatePlanAgainstContent(plan, contentPack, input.graphs ?? [])].map(
        (i) => `${i.code}|${i.path ?? ""}`,
      ),
    );
  const before = known(plan);
  const introduced = [...known(applyPlanRevision(plan, revision, request))].filter((k) => !before.has(k));
  if (introduced.length > 0) {
    throw new ReplanError(`revision would introduce plan issues: ${introduced.join(", ")}`);
  }
  return revision;
}

/**
 * Apply a revision to a plan document, producing the NEW plan version.
 * Pure: the caller persists both the revision and the new version row.
 */
export function applyPlanRevision(
  plan: TutorLearningPlanV2,
  revision: TutorPlanRevision,
  request: TutorReplanRequest,
): TutorLearningPlanV2 {
  if (revision.disposition === "refused") return plan;
  const idx = plan.segments.findIndex((s) => s.segmentId === request.targetSegmentId);
  if (idx < 0) throw new ReplanError(`target segment "${request.targetSegmentId}" missing`);
  const segments = [...plan.segments];
  if (revision.disposition !== "replaced") {
    segments.splice(idx, 0, ...(revision.newSegments ?? []));
    return { ...plan, planVersion: revision.newPlanVersion, segments };
  }
  segments.splice(idx, 1, ...(revision.newSegments ?? []));
  // A replaced segment's id disappears: every in-plan reference to it
  // (probes, hypotheses, adaptations, bridge returns) moves to its
  // replacement so the revised plan never points at a removed segment.
  const replacement = revision.newSegments?.[0]?.segmentId;
  const remap = (id: string | undefined) =>
    id === request.targetSegmentId && replacement ? replacement : id;
  return {
    ...plan,
    planVersion: revision.newPlanVersion,
    segments: segments.map((s) =>
      s.returnToSegmentId ? { ...s, returnToSegmentId: remap(s.returnToSegmentId) } : s,
    ),
    prerequisiteProbes: plan.prerequisiteProbes.map((p) =>
      p.onGapSegmentId ? { ...p, onGapSegmentId: remap(p.onGapSegmentId) } : p,
    ),
    misconceptionHypotheses: plan.misconceptionHypotheses.map((h) =>
      h.checkSegmentId ? { ...h, checkSegmentId: remap(h.checkSegmentId) } : h,
    ),
    plannedAdaptations: plan.plannedAdaptations.map((a) => ({
      ...a,
      segmentIds: a.segmentIds.map((id) => remap(id)!),
    })),
  };
}
