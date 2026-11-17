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
  type TutorPlanContentPackRef,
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
  directPrerequisites,
  validatePlanAgainstContent,
} from "./planner.js";
import { DRAFT_ACTIVITY_ID_PREFIX } from "../content-packs/draft-supplements.js";

export interface ReplanInput {
  plan: TutorLearningPlanV2;
  request: TutorReplanRequest;
  /** MUST be the exact pack version the plan pinned (the route resolves it). */
  contentPack: ContentPack;
  /** Additional reviewed tutor packs that may teach a probed prerequisite skill (Section F). */
  prerequisitePacks?: readonly ContentPack[];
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

  // C8: A pre-check on untaught content or prerequisite probes never triggers
  // a target-skill reteach or lowers standing. Access swaps or prerequisite_gap
  // bridges remain valid.
  if (
    (target.phase === "prerequisite_check" || target.objectiveRole === "prerequisite_probe") &&
    !ACCESS_REASONS.has(request.reason) &&
    request.reason !== "prerequisite_gap"
  ) {
    return refusal(
      input,
      `a miss on prerequisite_check segment "${target.segmentId}" never triggers a reteach or lowers standing — use "prerequisite_gap" or continue to instruction`,
    );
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
  const usableFrom = (pack: ContentPack, excludeDrafts = false): Activity[] =>
    pack.activities.filter(
      (a) =>
        (!excludeDrafts || !a.id.startsWith(DRAFT_ACTIVITY_ID_PREFIX)) &&
        servesLevel(a, level) &&
        compatibleResponseMethods(a, level, learnerMethods).length > 0,
    );
  const usable = usableFrom(contentPack);
  // A fresh item: never re-serve the target's own (possibly exposed) items.
  const fresh = (a: Activity) => !target.activityRefs.includes(a.id);
  const nextVersion = request.basePlanVersion + 1;
  const requiredSupports = (plan.learnerAccess?.requiredAccommodations ?? []).map((c) => `accommodation:${c}`);

  const buildSegmentFromCandidates = (
    segmentId: string,
    phase: TutorPlanPhase,
    segRole: NonNullable<TutorPlanSegment["objectiveRole"]>,
    pool: readonly Activity[],
    overrideReturnTo?: string,
  ): TutorPlanSegment => {
    const lead = pool[0]!;
    const chosen: Activity[] = [];
    let methods: TutorResponseMethod[] = [...learnerMethods];
    for (const a of pool) {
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
    return {
      segmentId,
      phase,
      stage: TUTOR_PLAN_PHASE_STAGE[phase],
      skillId: lead.skillId,
      representation,
      representationSource: "activity_metadata",
      activityRefs: chosen.map((a) => a.id),
      responseMethodOptions: methods,
      supports,
      // Remediation is teaching, not assessment: its evidence is supported.
      // An access swap keeps the target's evidence channel.
      evidenceChannel: isAccess ? target.evidenceChannel : "supported",
      objectiveRole: segRole,
      ...(segRole === "prerequisite_bridge" ? { returnToSegmentId: overrideReturnTo ?? target.segmentId } : {}),
      ...(isAccess && target.masterySignal ? { masterySignal: target.masterySignal } : {}),
      ...(isAccess && target.novelContextDescriptor ? { novelContextDescriptor: target.novelContextDescriptor } : {}),
      ...(family ? { contextFamily: family } : {}),
    };
  };

  let replacementPhase: TutorPlanPhase;
  let role: NonNullable<TutorPlanSegment["objectiveRole"]>;
  let builtSegments: TutorPlanSegment[] | null = null;
  let addedContentPackRefs: TutorPlanContentPackRef[] | undefined;
  let candidates: Activity[] = [];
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
    // A bridge on a validated prerequisite, returning to the target concept
    // (or to the targeted segment when replanning from a target/bridge segment).
    replacementPhase = "concept";
    role = "prerequisite_bridge";
    const graphs = input.graphs ?? [];
    const targetDirectPrereqs = directPrerequisites(target.skillId, graphs);
    const returnTarget =
      target.phase === "prerequisite_check" || target.objectiveRole === "prerequisite_probe"
        ? (plan.segments.find((s) => s.objectiveRole === "target" && s.phase === "concept") ?? target)
        : target;

    const samePackPrereqs = new Set<string>([
      ...(target.objectiveRole === "prerequisite_probe" && !plan.objective.skillIds.includes(target.skillId)
        ? [target.skillId]
        : []),
      ...plan.prerequisiteProbes.map((p) => p.skillId),
      ...targetDirectPrereqs,
    ]);
    for (const id of plan.objective.skillIds) samePackPrereqs.delete(id);

    candidates = usable.filter(
      (a) =>
        samePackPrereqs.has(a.skillId) &&
        (a.phase === "reteach" || a.phase === "instruction"),
    );
    if (candidates.length > 0) {
      builtSegments = [
        buildSegmentFromCandidates(
          `${target.segmentId}-r${nextVersion}`,
          "concept",
          "prerequisite_bridge",
          candidates,
          returnTarget.segmentId,
        ),
      ];
    } else {
      // Section F: cross-pack prerequisite bridge. Only bridge when the
      // prerequisite skill was actually probed (authored check in the plan/pack
      // or target IS a prerequisite_probe segment) AND a reviewed tutor pack
      // carries a complete teaching loop for that prerequisite skill.
      const probedOrder: string[] = [];
      const addProbed = (skillId: string) => {
        if (!plan.objective.skillIds.includes(skillId) && !probedOrder.includes(skillId)) {
          probedOrder.push(skillId);
        }
      };
      if (target.objectiveRole === "prerequisite_probe") addProbed(target.skillId);
      for (const p of plan.prerequisiteProbes) {
        if (typeof p.activityRef === "string") addProbed(p.skillId);
      }
      for (const prereqId of targetDirectPrereqs) {
        if (usable.some((a) => a.skillId === prereqId && a.phase === "formative_check")) {
          addProbed(prereqId);
        }
      }

      for (const skillId of probedOrder) {
        if (builtSegments) break;
        for (const pack of input.prerequisitePacks ?? []) {
          if (pack.id === contentPack.id) continue;
          const packUsable = usableFrom(pack, true);
          const conceptPool = packUsable.filter(
            (a) => a.skillId === skillId && (a.phase === "instruction" || a.phase === "reteach"),
          );
          const guidedPool = packUsable.filter(
            (a) => a.skillId === skillId && (a.phase === "guided_practice" || a.phase === "reteach"),
          );
          const indPool = packUsable.filter(
            (a) => a.skillId === skillId && a.phase === "independent_practice",
          );
          if (conceptPool.length === 0 || guidedPool.length === 0 || indPool.length === 0) continue;

          // Keep instruction ahead of reteach for fresh prerequisite teaching.
          const orderedConcept = [
            ...conceptPool.filter((a) => a.phase === "instruction"),
            ...conceptPool.filter((a) => a.phase === "reteach"),
          ];
          const orderedGuided = [
            ...guidedPool.filter((a) => a.phase === "guided_practice"),
            ...guidedPool.filter((a) => a.phase === "reteach"),
          ];
          const conceptSeg = buildSegmentFromCandidates(
            `${target.segmentId}-r${nextVersion}`,
            "concept",
            "prerequisite_bridge",
            orderedConcept,
            returnTarget.segmentId,
          );
          const guidedSeg = buildSegmentFromCandidates(
            `${target.segmentId}-r${nextVersion}-gp`,
            "guided_practice",
            "prerequisite_bridge",
            orderedGuided,
            returnTarget.segmentId,
          );
          builtSegments = [conceptSeg, guidedSeg];
          if (
            !plan.provenance.contentPackRefs.some(
              (r) => r.packId === pack.id && r.version === pack.version,
            )
          ) {
            addedContentPackRefs = [
              {
                packId: pack.id,
                version: pack.version,
                contentDigest: pack.review?.contentDigest,
              },
            ];
          }
          break;
        }
      }
      if (!builtSegments) {
        return refusal(
          input,
          `content pack "${contentPack.id}" carries no usable teaching for a prerequisite of "${target.skillId}" — the gap is recorded; deterministic fallback continues`,
        );
      }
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

  const newSegments =
    builtSegments ?? [
      buildSegmentFromCandidates(
        `${target.segmentId}-r${nextVersion}`,
        replacementPhase,
        role,
        candidates,
      ),
    ];
  const segment = newSegments[0]!;
  const changes: NonNullable<TutorPlanRevision["changes"]> = ["activity"];
  if (segment.skillId !== target.skillId) changes.push("skill");
  if (role === "prerequisite_bridge") changes.push("prerequisite");
  if (segment.representation !== target.representation) changes.push("representation");
  if (segment.responseMethodOptions.join("|") !== target.responseMethodOptions.join("|")) changes.push("response_method");
  if (segment.supports.join("|") !== target.supports.join("|")) changes.push("supports");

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
    newSegments,
    ...(addedContentPackRefs ? { addedContentPackRefs } : {}),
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
  const allPacks = [contentPack, ...(input.prerequisitePacks ?? [])];
  const known = (planDoc: TutorLearningPlanV2) =>
    new Set(
      [...validateTutorLearningPlanV2(planDoc), ...validatePlanAgainstContent(planDoc, allPacks, input.graphs ?? [])].map(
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
  const target = plan.segments[idx]!;
  const addedRefs = revision.addedContentPackRefs ?? [];
  const nextPackRefs = [...plan.provenance.contentPackRefs];
  for (const ref of addedRefs) {
    if (!nextPackRefs.some((r) => r.packId === ref.packId && r.version === ref.version)) {
      nextPackRefs.push(ref);
    }
  }
  const provenance =
    nextPackRefs.length === plan.provenance.contentPackRefs.length
      ? plan.provenance
      : { ...plan.provenance, contentPackRefs: nextPackRefs };
  const segments = [...plan.segments];
  if (revision.disposition !== "replaced") {
    const insertAt =
      target.phase === "prerequisite_check" || target.objectiveRole === "prerequisite_probe"
        ? idx + 1
        : idx;
    segments.splice(insertAt, 0, ...(revision.newSegments ?? []));
    return { ...plan, planVersion: revision.newPlanVersion, provenance, segments };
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
    provenance,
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
