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
  validateTutorPlanRevision,
  type TutorLearningPlanV2,
  type TutorPedagogyPack,
  type TutorPlanRevision,
  type TutorPlanSegment,
  type TutorReplanRequest,
  type TutorRepresentationKind,
  type TutorResponseMethod,
} from "@aivo/aivo-intelligence-contracts";
import type { Activity, ContentPack } from "@aivo/content-pack";

export interface ReplanInput {
  plan: TutorLearningPlanV2;
  request: TutorReplanRequest;
  contentPack: ContentPack;
  pedagogyPack: TutorPedagogyPack;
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

/**
 * Compose a revision for a replan request. Always returns a contract-valid
 * `TutorPlanRevision` — "refused" is a valid, honest result; only a
 * malformed request throws.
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

  // Candidate replacement material, in preference order: reteach for the
  // segment's skill → reteach for the plan's objective → instruction for
  // the segment's skill (re-explanation through a new representation).
  const activities = contentPack.activities;
  const reteachFor = (skillId: string): Activity[] =>
    activities.filter((a) => a.phase === "reteach" && a.skillId === skillId);
  const prerequisiteTargets =
    request.reason === "prerequisite_gap"
      ? plan.prerequisiteProbes.map((p) => p.skillId)
      : [];
  const candidates: Activity[] = [
    ...prerequisiteTargets.flatMap((skillId) =>
      activities.filter((a) => a.skillId === skillId && (a.phase === "reteach" || a.phase === "instruction")),
    ),
    ...reteachFor(target.skillId),
    ...activities.filter((a) => a.phase === "reteach"),
    ...activities.filter((a) => a.phase === "instruction" && a.skillId === target.skillId),
  ];
  const seen = new Set<string>();
  const unique = candidates.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
  if (unique.length === 0) {
    return refusal(
      input,
      `content pack "${contentPack.id}" carries no reteach material for skill "${target.skillId}" — deterministic fallback continues the planned segments`,
    );
  }

  // Representation: the taxonomy's remediation choice wins; otherwise step
  // one rung EARLIER on the plan's ladder (more accessible, never harder).
  const ladder = plan.representationLadder;
  const targetRungIndex = Math.max(0, ladder.indexOf(target.representation));
  const representation: TutorRepresentationKind =
    taxonomyEntry?.remediation.representation ??
    ladder[Math.max(0, targetRungIndex - 1)] ??
    target.representation;

  const replacementPhase = taxonomyEntry?.remediation.replacementPhase ?? "concept";
  const lead = unique[0]!;
  const supports = [
    ...(taxonomyEntry ? [taxonomyEntry.remediation.scaffold] : []),
    ...target.supports,
  ];
  const nextVersion = request.basePlanVersion + 1;
  const newSegments: TutorPlanSegment[] = [
    {
      segmentId: `${target.segmentId}-r${nextVersion}`,
      phase: replacementPhase,
      stage: TUTOR_PLAN_PHASE_STAGE[replacementPhase],
      skillId: lead.skillId,
      representation,
      activityRefs: unique.slice(0, 2).map((a) => a.id),
      responseMethodOptions: [...target.responseMethodOptions] as TutorResponseMethod[],
      supports,
      // Remediation is teaching, not assessment: its evidence is supported.
      evidenceChannel: "supported",
    },
  ];

  // Loop-completeness rule: a replacement whose phase differs from the
  // target's would remove a required phase from the plan, so any
  // cross-phase remediation INSERTS (teach, then return to the target);
  // only a like-for-like phase swap truly replaces.
  const disposition = replacementPhase === target.phase ? "replaced" : "inserted";
  const revision: TutorPlanRevision = {
    requestId: request.requestId,
    planId: plan.planId,
    newPlanVersion: nextVersion,
    disposition,
    newSegments,
    cursorSegmentId: newSegments[0]!.segmentId,
    appliedAt: (input.now ?? (() => new Date()))().toISOString(),
  };
  const issues = validateTutorPlanRevision(revision, request);
  if (issues.length > 0) {
    throw new ReplanError(
      `composed revision failed contract validation: ${issues.map((i) => i.code).join(", ")}`,
    );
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
  if (revision.disposition === "replaced") {
    segments.splice(idx, 1, ...(revision.newSegments ?? []));
  } else {
    segments.splice(idx, 0, ...(revision.newSegments ?? []));
  }
  return { ...plan, planVersion: revision.newPlanVersion, segments };
}
