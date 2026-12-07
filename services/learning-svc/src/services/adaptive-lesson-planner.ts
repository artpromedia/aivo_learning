/**
 * Adaptive lesson planner (spec §8) — the single assembly point where the
 * three concepts meet for one lesson:
 *
 *   CURRICULUM TARGET (resolveCurriculumTarget — never lowered by access)
 *   × ACCESS PLAN     (resolveAccessLevel — evidence-based presentation)
 *   × MASTERY STATE   (durable session evidence + scaffold ladder)
 *
 * plus the prerequisite bridge: unmastered prerequisites of the target
 * skill are taught AS A BRIDGE inside the lesson walk — the target is
 * never abandoned for unrelated lower-grade content.
 *
 * Every prepared adaptive lesson persists its plan (adaptive_lesson_plans)
 * and its explanations (adaptive_explainability_events): adaptation is
 * data, not vibes. The planner is deterministic; the LLM only writes the
 * words inside the plan the policy layer resolved.
 */
import { and, desc, eq } from "drizzle-orm";
import {
  adaptiveExplainabilityEvents,
  adaptiveLessonPlans,
  adaptiveMasteryEvidence,
  adaptiveNextActionDecisions,
  lessonSessions,
} from "@aivo/db";
import {
  resolveAccessLevel,
  resolveCurriculumTarget,
  walkPrerequisites,
  type PrerequisiteEvidenceStatus,
  type PrerequisiteGraphNode,
  type PrerequisiteWalkResult,
  type PriorWalkState,
  type AccessPlan,
  type AccessProfile,
  type AdaptationExplanation,
  type CanonicalCurriculumTargetLike,
  type CognitiveLearningProfile,
  type CurriculumObjectiveBinding,
  type CurriculumTarget,
  type LessonConformanceResult,
  type LessonInstructionContract,
  type MasteryEvidenceOutcome,
} from "@aivo/pedagogy";
import { canonicalSubjectKey, gradeBandIndex, normalizeGradeBand } from "@aivo/scoring";
import {
  authoredLessonPreference,
  decideNextSkill,
  graphsForSubject,
  SEQUENCER_VERSION,
  type NextSkillChoice,
  type SkillSequencerDecision,
} from "./skill-sequencer.js";
import { skillIdsInStrand } from "./applied-variations.js";
import { resolveGradeTargets, type GradeTargetResolution } from "./grade-target.js";
import { computeFoundationPlan, refreshFoundationStatuses, type FoundationPlan } from "./foundation-plan.js";
import { deriveSkillEvidenceState } from "./skill-evidence-state.js";
import { scaffoldLevelFor, type ScaffoldLevels } from "./scaffold-fading.js";
import type { PreviewWindow } from "./holiday-target.js";
import { lessonScriptMode, type LessonScriptMode } from "./lesson-script-mode.js";
import { selectStateStandardFocus, type StateOrder, type StateStandardFocus } from "./state-order-focus.js";
import type { LearnerSupportProfile } from "@aivo/pedagogy";

export const PLANNER_VERSION = "adaptive-planner/2";

export interface PrerequisiteBridgeEntry {
  skillId: string;
  title: string;
  reason: string;
  /** Grade band of the bridge skill (its own, never the target's). */
  gradeBand: string | null;
  /** Standard code of the bridge skill, when the graph anchors one. */
  standardCode: string | null;
}

export interface PlanAdaptiveLessonInput {
  learnerId: string;
  tenantId: string;
  tutorSlug: string;
  /**
   * The resolved lesson-script mode (lessonScriptMode()). Under
   * authored_only no lesson can be generated for an unauthored skill, so the
   * generic walk prefers skills with an authored lesson; with generation on
   * every walked skill gets a lesson and the walk keeps curriculum order.
   * Absent = the mode the environment resolves (same default as the route).
   */
  scriptMode?: LessonScriptMode;
  subject: string;
  /** brain_states.curriculum_alignment (grade_band, delivery_level[s]). */
  alignment: unknown;
  learnerGradeLevel: string | null;
  /** Legacy level; read only when there is no support profile, and never caps (CC5). */
  functioningLevel: string;
  /** `learners.support_profile`, validated (CC5). Decides choice and reading load. */
  supportProfile?: LearnerSupportProfile | null;
  activeAccommodations: readonly string[];
  scaffoldLevels: ScaffoldLevels | null;
  /**
   * Governed access/cognitive evidence from the approved
   * learner_adaptive_profiles revision. Absent = no approved revision on
   * file: the resolver then derives reading demand from the delivery level
   * alone — the readingAccessLevel written by assessment is honoured ONLY
   * when its revision is actually passed in.
   */
  accessProfile?: Partial<AccessProfile> | null;
  cognitiveProfile?: Partial<CognitiveLearningProfile> | null;
  /** Governed per-subject placements from the approved revision (PI-01). */
  academicPlacements?: Record<
    string,
    { currentInstructionalLevel?: string | null; sufficiency?: { level?: string | null } | null } | undefined
  > | null;
  /** The exact approved revision the profiles above came from (pinned as
   * INPUT, not re-read after the fact). Null = truthfully none. */
  profileRevision?: { id: string; profileVersion: number } | null;
  /** Baseline learning-profile evidence, when on file. */
  baseline?: {
    readingDifficulty?: boolean;
    modalityOrder?: readonly string[];
    frustrationTolerance?: "low" | "moderate" | "high" | "not_assessed";
  } | null;
  masteredSkillIds: ReadonlySet<string>;
  recentSkillIds: ReadonlySet<string>;
  schoolingMode?: "in_school" | "homeschool" | "hybrid" | "not_in_school";
  teacherPlan?: { title?: string; topics?: readonly string[]; standards?: readonly string[] } | null;
  /**
   * The canonical published instructional target from the live resolver
   * (syllabus-sync WS3). When supplied it is PRESERVED: the objective/unit/
   * standard/grade come from here; the skill walk sequences WITHIN it
   * (focus sets below) and supplies the mapping + prerequisite bridge only.
   */
  canonicalCurriculumTarget?: CanonicalCurriculumTargetLike | null;
  /**
   * A05: classified concept evidence per skill for the prerequisite walk
   * (canonical session evidence + entry-check evidence). Absent → derived
   * from masteredSkillIds / gapSkillIds; everything else is unknown.
   */
  prerequisiteEvidence?: ReadonlyMap<string, PrerequisiteEvidenceStatus> | null;
  /** Skills with credible evidence of a gap (regressed / not demonstrated / failed check). */
  gapSkillIds?: ReadonlySet<string>;
  /** The persisted walk for this target from earlier sessions (budgets carry over). */
  priorWalk?: PriorWalkState | null;
  /**
   * B3: a resolved concept request (free text / selected concept). The
   * concept's node IS the lesson target; its overlay links it to the
   * subject's graph nodes for the prerequisite walk. A concept request is a
   * supplemental goal: it never claims a classroom objective.
   */
  conceptTarget?: ConceptTargetInput | null;
  /**
   * BX03 item 3 — a learner-presented topic the intake resolver bound to one
   * of the subject's OWN graph skills (`POST /lesson-shell/intake`, then
   * prepare's `objectiveGraphSkillId`). Pins the sequencer decision to that
   * skill — the walk still bridges its prerequisites — so the presented
   * topic becomes a BOUND lesson. The route validated the id against
   * `walkGraphFor(subject)` before passing it; an id not in the graph is a
   * route-level 422, never a silent fallback.
   */
  intakeObjectiveSkillId?: string | null;
  /**
   * abc-design §C: evidence + district policy for the `foundation-plan@v1`
   *  rule. Absent → the plan carries no foundationPlan (legacy callers).
   */
  foundation?: {
    evidenceBySkill: ReadonlyMap<string, import("./foundation-plan.js").FoundationSkillEvidence>;
    medianGainPerSession: number | null;
    policy: import("./foundation-plan.js").ResolvedFoundationPolicy;
    masteryThreshold: number;
  } | null;
  /**
   * BX08 (contract E.1): a break-mode preview. When set, the sequencer walks
   * EXACTLY the preview band (deliveryLevel = gradeTarget = band — one step
   * ahead of the child's own level in this subject, chosen server-side by
   * the resolver) and the target grade is the band; the access plan keeps
   * the child's delivery level. Only the Lesson Shell's break seam sets it.
   */
  previewWindow?: (Pick<PreviewWindow, "band"> & Partial<Omit<PreviewWindow, "band">>) | null;
  /**
   * BX10 phase 2 (contract E.3): the state's standards order for the child's
   * grade, when the ZIP-jurisdiction tier won and nothing published shaped
   * the target. The sequencer's focus becomes the state's NEXT standard.
   */
  stateOrder?: StateOrder | null;
  /**
   * D-08: an approved `narrower_scope` variation's skill strand. With no
   * published or intake focus, the walk focuses on this subject's skills in
   * that strand (a skill's sub-domain or its standard-code domain).
   */
  scopeSkillStrand?: string | null;
}

export interface ConceptTargetInput {
  conceptId: string;
  label: string;
  bundleId: string | null;
  skill: { id: string; title: string; gradeBand: string; prerequisites: readonly string[]; standardCode: string | null };
  overlayNodes: readonly PrerequisiteGraphNode[];
  overlayEdges: Readonly<Record<string, readonly string[]>>;
}

/** Map the canonical per-skill evidence status onto the walk's vocabulary. */
export function prerequisiteEvidenceFromSkillState(
  status: import("./skill-evidence-state.js").SkillEvidenceStatus,
): PrerequisiteEvidenceStatus {
  switch (status) {
    case "mastered_current":
      return "met";
    case "mastered_stale":
      return "stale";
    case "regressed":
    case "not_demonstrated":
      return "gap";
    case "emerging":
      return "unknown";
  }
}

/**
 * The node lookup the walk traverses: every graph the subject spans, plus a
 * concept overlay (its nodes, and extra prerequisite edges onto existing
 * graph nodes). Overlay edges extend a node's prerequisites; they never
 * remove graph edges.
 */
export function walkGraphFor(
  subject: string,
  overlay?: { nodes: readonly PrerequisiteGraphNode[]; edges: Readonly<Record<string, readonly string[]>> } | null,
): Map<string, PrerequisiteGraphNode> {
  const map = new Map<string, PrerequisiteGraphNode>();
  for (const g of graphsForSubject(subject)) {
    for (const sk of g.skills) {
      map.set(sk.id, {
        id: sk.id,
        title: sk.title,
        gradeBand: sk.gradeBand,
        prerequisites: [...(sk.prerequisites ?? [])],
        standardCode: sk.frameworkRefs?.[0]?.code ?? null,
      });
    }
  }
  for (const n of overlay?.nodes ?? []) if (!map.has(n.id)) map.set(n.id, { ...n, prerequisites: [...n.prerequisites] });
  for (const [id, extra] of Object.entries(overlay?.edges ?? {})) {
    const node = map.get(id);
    if (node) map.set(id, { ...node, prerequisites: [...new Set([...node.prerequisites, ...extra])] });
  }
  return map;
}

/**
 * BX06 — the sequencer focus sets for a canonical target (contract B). The
 * objective's STEERING skill refs are the focus when present (standard codes
 * then add nothing: the mapping is the authority); a teacher objective
 * stamped `teacher_objective_unbound` contributes no focus at all; a legacy
 * canonical without refs keeps its validated-standard-code focus.
 */
export function canonicalFocusSets(
  canonical: CanonicalCurriculumTargetLike | null,
): { focusSkillIds?: ReadonlySet<string>; focusStandardCodes?: ReadonlySet<string> } {
  if (!canonical) return {};
  const refs = (canonical.skillRefs ?? []).filter((r) => typeof r === "string" && r.length > 0);
  if (refs.length > 0) return { focusSkillIds: new Set(refs) };
  if (canonical.unboundReason) return {};
  return canonical.standardCodes?.length ? { focusStandardCodes: new Set(canonical.standardCodes) } : {};
}

export function bandIndexForWalk(band: string): number | null {
  const n = normalizeGradeBand(band === "PRE_K" ? "K" : band);
  return n ? gradeBandIndex(n) : null;
}

/** The decision record for an intake-resolved objective (BX03 item 3): the
 * learner presented the topic, the resolver bound it to this REAL graph
 * node, and the plan teaches exactly that — no sequencer walk. */
function intakeObjectiveDecision(node: PrerequisiteGraphNode): SkillSequencerDecision {
  const selected: NextSkillChoice = {
    skillId: node.id,
    title: node.title,
    gradeBand: node.gradeBand,
    prerequisites: [...node.prerequisites],
    frameworkRefs: node.standardCode ? [{ framework: "AIVO", code: node.standardCode }] : [],
    graphTitle: "intake objective",
    graphFramework: "AIVO",
  };
  return {
    sequencerVersion: SEQUENCER_VERSION,
    totalConsidered: 1,
    excludedCounts: {},
    candidates: [
      {
        skillId: selected.skillId,
        title: selected.title,
        gradeBand: selected.gradeBand,
        graphFramework: "AIVO",
        eligible: true,
        viaFallback: false,
        reasonCodes: ["intake-objective-target"],
      },
    ],
    candidateDetailTruncated: false,
    usedNearestBandFallback: false,
    selected,
    selectionReasonCodes: ["intake-objective-target"],
  };
}

/** The decision record for a concept-request target (no sequencer walk). */
function conceptDecision(concept: ConceptTargetInput): SkillSequencerDecision {
  const selected: NextSkillChoice = {
    skillId: concept.skill.id,
    title: concept.skill.title,
    gradeBand: concept.skill.gradeBand,
    prerequisites: [...concept.skill.prerequisites],
    frameworkRefs: concept.skill.standardCode ? [{ framework: "AIVO", code: concept.skill.standardCode }] : [],
    graphTitle: `AIVO concept: ${concept.label}`,
    graphFramework: "AIVO",
  };
  return {
    sequencerVersion: SEQUENCER_VERSION,
    totalConsidered: 1,
    excludedCounts: {},
    candidates: [
      {
        skillId: selected.skillId,
        title: selected.title,
        gradeBand: selected.gradeBand,
        graphFramework: "AIVO",
        eligible: true,
        viaFallback: false,
        reasonCodes: ["concept-request-target"],
      },
    ],
    candidateDetailTruncated: false,
    usedNearestBandFallback: false,
    selected,
    selectionReasonCodes: ["concept-request-target", `concept:${concept.conceptId}`],
  };
}

export interface PlannedAdaptiveLesson {
  /** abc-design §C: the `foundation-plan@v1` output for prerequisiteBridge.
   *  null when the caller supplied no foundation inputs (non-persisted
   *  planning calls such as the adaptive preview route). */
  foundationPlan: import("./foundation-plan.js").FoundationPlan | null;
  targets: Extract<GradeTargetResolution, { ok: true }>;
  /**
   * BX06: how this plan's walked skill relates to the class objective —
   * bound (teaches it) | bridge (its nearest prerequisite, objective as
   * destination) | unbound (practice; no "from your class" claim). Null when
   * no canonical objective was supplied (or a legacy canonical carried no
   * binding evidence).
   */
  objectiveBinding: CurriculumObjectiveBinding | null;
  skill: NextSkillChoice | null;
  /** Workstream A7: the complete decision record behind `skill`. */
  skillDecision: SkillSequencerDecision;
  curriculumTarget: CurriculumTarget | null;
  accessPlan: AccessPlan;
  prerequisiteBridge: PrerequisiteBridgeEntry[];
  scaffoldRung: number;
  explanations: AdaptationExplanation[];
  /** A05/B3: the bounded prerequisite walk behind the bridge (null when no skill). */
  prerequisiteWalk: PrerequisiteWalkResult | null;
  /** The concept request this plan teaches, when the lesson came from concept intake. */
  conceptTarget: { conceptId: string; label: string; bundleId: string | null } | null;
  /** The approved profile revision this plan was built FROM (input pin). */
  profileRevision: { id: string; profileVersion: number } | null;
  plannerVersion: typeof PLANNER_VERSION;
  /** BX08: the break preview this plan walked (null = not a break preview). */
  breakPreview?: BreakPreviewRecord | null;
  /** BX10: the state standard that set the focus (curriculumProvenance.stateStandard). */
  stateStandard?: Omit<StateStandardFocus, "crosswalkCodes" | "matchedSkillIds"> & { crosswalkCodes: string[] } | null;
  /**
   * WS2.1: Explicit enrolled-grade target + delivery level + prerequisite
   * bridge on-ramps + scaffold plan. `targetObjective` is ALWAYS anchored to
   * the enrolled grade; `bridgeSkills` come from @aivo/skill-graphs.
   */
  lessonTarget?: LessonTarget | null;
}

export interface LessonTargetObjective {
  skillId: string;
  title: string;
  gradeBand: string;
  standardCode: string | null;
  framework: string | null;
}

export interface LessonTargetBridgeSkill {
  skillId: string;
  title: string;
  gradeBand: string;
  standardCode: string | null;
}

export interface LessonTargetScaffoldPlan {
  deliveryLevel: string;
  readingDemand: string;
  scaffoldRung: number;
  bridgeCount: number;
  strategy: "certified_variant" | "leveled_generation" | "bridge_fallback";
  fallbackReason?: string;
}

export interface LessonTarget {
  targetObjective: LessonTargetObjective;
  deliveryLevel: string;
  bridgeSkills: LessonTargetBridgeSkill[];
  scaffoldPlan: LessonTargetScaffoldPlan;
}

/**
 * WS2.1: Build a `LessonTarget` whose `targetObjective` is ALWAYS selected from
 * the learner's enrolled grade (`enrolledGrade`) in `@aivo/skill-graphs` and
 * whose `bridgeSkills[]` are the unmastered prerequisite on-ramps between
 * `deliveryLevel` and `enrolledGrade`.
 */
export function resolveLessonTarget(args: {
  subject: string;
  enrolledGrade: string;
  deliveryLevel: string;
  readingDemand: string;
  scaffoldRung: number;
  sequencedSkill: NextSkillChoice | null;
  masteredSkillIds: ReadonlySet<string>;
  strategy?: LessonTargetScaffoldPlan["strategy"];
  fallbackReason?: string;
}): LessonTarget | null {
  const enrolled = normalizeGradeBand(args.enrolledGrade);
  const delivery = normalizeGradeBand(args.deliveryLevel);
  if (!enrolled || !delivery) return null;

  const enrolledIdx = gradeBandIndex(enrolled);
  const deliveryIdx = gradeBandIndex(delivery);
  const graphs = graphsForSubject(args.subject);
  const allSkills = graphs.flatMap((g) =>
    g.skills.map((sk) => ({
      skill: sk,
      framework: sk.frameworkRefs?.[0]?.framework ?? g.framework ?? null,
      standardCode: sk.frameworkRefs?.[0]?.code ?? null,
    })),
  );
  if (allSkills.length === 0) return null;

  const byId = new Map(allSkills.map((e) => [e.skill.id, e]));

  // 1) Find an enrolled-grade target objective:
  //    - If the sequenced skill is already at the enrolled grade, use it;
  //    - Otherwise prefer an unmastered enrolled-grade skill that depends on
  //      (or is in the same domain/strand as) the sequenced skill, else the
  //      first unmastered enrolled-grade skill in topological order.
  const enrolledCandidates = allSkills.filter((e) => {
    const band = normalizeGradeBand(e.skill.gradeBand);
    return band === enrolled;
  });

  let chosen = args.sequencedSkill ? byId.get(args.sequencedSkill.skillId) ?? null : null;
  if (!chosen || normalizeGradeBand(chosen.skill.gradeBand) !== enrolled) {
    const sequencedId = args.sequencedSkill?.skillId ?? null;
    const unmasteredEnrolled = enrolledCandidates.filter(
      (e) => !args.masteredSkillIds.has(e.skill.id),
    );
    const pool = unmasteredEnrolled.length > 0 ? unmasteredEnrolled : enrolledCandidates;
    chosen =
      (sequencedId
        ? pool.find((e) => (e.skill.prerequisites ?? []).includes(sequencedId))
        : undefined) ??
      pool[0] ??
      chosen;
  }
  if (!chosen) return null;

  // 2) Collect prerequisite bridge skills from @aivo/skill-graphs between
  //    deliveryLevel and enrolledGrade (lowest band first).
  const visited = new Set<string>();
  const bridgeEntries: Array<{ idx: number; entry: LessonTargetBridgeSkill }> = [];
  const queue = [...(chosen.skill.prerequisites ?? [])];
  while (queue.length > 0) {
    const pid = queue.shift()!;
    if (visited.has(pid)) continue;
    visited.add(pid);
    const node = byId.get(pid);
    if (!node) continue;
    const nBand = normalizeGradeBand(node.skill.gradeBand);
    const nIdx = nBand ? gradeBandIndex(nBand) : null;
    if (
      nBand &&
      nIdx !== null &&
      nIdx >= deliveryIdx &&
      nIdx < enrolledIdx &&
      !args.masteredSkillIds.has(node.skill.id)
    ) {
      bridgeEntries.push({
        idx: nIdx,
        entry: {
          skillId: node.skill.id,
          title: node.skill.title,
          gradeBand: nBand,
          standardCode: node.standardCode,
        },
      });
    }
    for (const gp of node.skill.prerequisites ?? []) {
      if (!visited.has(gp)) queue.push(gp);
    }
  }
  // If graph prerequisite edges didn't reach all the way down to deliveryLevel,
  // include the sequenced lower-grade skill as an explicit on-ramp bridge.
  if (
    args.sequencedSkill &&
    args.sequencedSkill.skillId !== chosen.skill.id &&
    !bridgeEntries.some((b) => b.entry.skillId === args.sequencedSkill!.skillId)
  ) {
    const seqNode = byId.get(args.sequencedSkill.skillId);
    const seqBand = normalizeGradeBand(seqNode?.skill.gradeBand ?? args.sequencedSkill.gradeBand);
    const seqIdx = seqBand ? gradeBandIndex(seqBand) : deliveryIdx;
    if (seqBand && seqIdx < enrolledIdx) {
      bridgeEntries.push({
        idx: seqIdx,
        entry: {
          skillId: args.sequencedSkill.skillId,
          title: seqNode?.skill.title ?? args.sequencedSkill.title,
          gradeBand: seqBand,
          standardCode: seqNode?.standardCode ?? null,
        },
      });
    }
  }

  bridgeEntries.sort((a, b) => a.idx - b.idx);
  const bridgeSkills = bridgeEntries.map((b) => b.entry);

  return {
    targetObjective: {
      skillId: chosen.skill.id,
      title: chosen.skill.title,
      gradeBand: enrolled,
      standardCode: chosen.standardCode,
      framework: chosen.framework,
    },
    deliveryLevel: delivery,
    bridgeSkills,
    scaffoldPlan: {
      deliveryLevel: delivery,
      readingDemand: args.readingDemand,
      scaffoldRung: args.scaffoldRung,
      bridgeCount: bridgeSkills.length,
      strategy: args.strategy ?? "leveled_generation",
      ...(args.fallbackReason ? { fallbackReason: args.fallbackReason } : {}),
    },
  };
}

/** BX08: what the planner did with a break preview (adult provenance). */
export interface BreakPreviewRecord {
  mode: string | null;
  previewBand: string;
  /** The child's own delivery level the resolver measured from (null = enrolled grade assumed). */
  deliveryLevel: string | null;
  enrolledGrade: string | null;
  capped: boolean;
  basis: string | null;
  nextTermSource: string | null;
  classClaimAllowed: boolean;
}

/** Child-facing goal for a break preview — what the lesson IS, no grade words. */
export function breakPreviewGoal(text: string): string {
  return `A head start on what's next: ${text}`;
}

/**
 * Plan one adaptive lesson. Returns null only when the grade context is
 * unresolvable (the route's explicit 422 path) — a plan ALWAYS exists for a
 * placed learner, even when the skill walk has nothing new (the caller then
 * reinforces the authored skill under the same plan).
 */
/**
 * The alignment the planner actually resolves grade targets from: the stored
 * `curriculum_alignment` with the approved governing revision's per-subject
 * `academicPlacements` laid over its delivery levels (a whole-band
 * `currentInstructionalLevel` becomes that subject's delivery band, status
 * `placed`). Returns the input untouched when nothing is overlaid.
 *
 * Exported (K12-7, trace drift D-3) so the `/tutors` readiness projection
 * resolves the SAME band as `/prepare`: before this was shared, a learner
 * whose approved revision placed math at grade 3 was shown the grade-6 next
 * lesson on the hub and served the grade-3 lesson.
 */
export function alignmentWithGovernedPlacements(
  alignment: unknown,
  academicPlacements: PlanAdaptiveLessonInput["academicPlacements"],
): unknown {
  if (!alignment && (!academicPlacements || typeof academicPlacements !== "object")) return alignment;
  const baseAlignment =
    alignment && typeof alignment === "object"
      ? ({ ...(alignment as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  const baseLevels =
    baseAlignment.delivery_levels && typeof baseAlignment.delivery_levels === "object"
      ? ({ ...(baseAlignment.delivery_levels as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  const baseStatuses =
    baseAlignment.delivery_levels_status && typeof baseAlignment.delivery_levels_status === "object"
      ? ({ ...(baseAlignment.delivery_levels_status as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  let overlaid = false;
  const sources =
    baseAlignment.delivery_levels_source_by_subject &&
    typeof baseAlignment.delivery_levels_source_by_subject === "object"
      ? ({ ...(baseAlignment.delivery_levels_source_by_subject as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  // G4 subject isolation: Math/ELA Discovery never places unmeasured subjects
  // (Science, Social Studies, etc.). Strip any cross-subject discovery source
  // back to enrolled-grade / not_measured before overlaying governed placements.
  const enrolledBand = normalizeGradeBand(
    typeof baseAlignment.grade_band === "string" ? baseAlignment.grade_band : null,
  );
  const globalBaselineBand = normalizeGradeBand(
    typeof baseAlignment.delivery_level === "string"
      ? baseAlignment.delivery_level
      : typeof baseAlignment.delivery_band === "string"
        ? baseAlignment.delivery_band
        : null,
  );
  const alignSource =
    typeof baseAlignment.source === "string" ? baseAlignment.source.toLowerCase() : "";
  if (
    enrolledBand &&
    globalBaselineBand &&
    (alignSource === "baseline" || alignSource === "discovery")
  ) {
    if (!baseAlignment.delivery_level) {
      baseAlignment.delivery_level = globalBaselineBand;
      overlaid = true;
    }
    for (const unmeasuredSubj of [
      "science",
      "social_studies",
      "sel",
      "speech",
      "executive_function",
      "life_skills",
    ]) {
      if (!baseLevels[unmeasuredSubj]) {
        baseLevels[unmeasuredSubj] = enrolledBand;
        baseStatuses[unmeasuredSubj] = "not_measured";
        overlaid = true;
      }
    }
  }
  for (const [subjKey, src] of Object.entries(sources)) {
    if (typeof src !== "string") continue;
    const normSrc = src.toLowerCase();
    const foreignMathOrElaDiscovery =
      (normSrc.includes("math") && subjKey !== "math") ||
      ((normSrc.includes("ela") || normSrc.includes("reading")) &&
        subjKey !== "ela" &&
        subjKey !== "reading" &&
        subjKey !== "writing");
    if (foreignMathOrElaDiscovery) {
      if (enrolledBand) {
        baseLevels[subjKey] = enrolledBand;
      } else {
        delete baseLevels[subjKey];
      }
      baseStatuses[subjKey] = "not_measured";
      delete sources[subjKey];
      overlaid = true;
    }
  }
  if (academicPlacements && typeof academicPlacements === "object") {
    for (const [rawKey, placement] of Object.entries(academicPlacements)) {
      const key = canonicalSubjectKey(rawKey) ?? rawKey;
      const rawLevel = placement?.currentInstructionalLevel;
      if (typeof rawLevel !== "string" || rawLevel.includes(".")) continue;
      const band = normalizeGradeBand(rawLevel);
      if (!band) continue;
      const prevBand = baseLevels[key];
      const prevStatus = baseStatuses[key];
      baseLevels[key] = band;
      baseStatuses[key] =
        placement?.sufficiency?.level === "provisional"
          ? "provisional"
          : prevStatus === "provisional" && prevBand === band
            ? "provisional"
            : "sufficient";
      overlaid = true;
    }
  }
  if (!overlaid) return alignment;
  baseAlignment.delivery_levels = baseLevels;
  baseAlignment.delivery_levels_status = baseStatuses;
  baseAlignment.delivery_levels_source_by_subject = sources;
  return baseAlignment;
}

const gradeTargetFallbackCounts = new Map<string, number>();

/** WS1.3: Observable counter of grade-target fallback occurrences by reason. */
export function getGradeTargetFallbackCounts(): Record<string, number> {
  return Object.fromEntries(gradeTargetFallbackCounts.entries());
}

/** Reset fallback counters (tests). */
export function resetGradeTargetFallbackCounts(): void {
  gradeTargetFallbackCounts.clear();
}

export function planAdaptiveLesson(input: PlanAdaptiveLessonInput): PlannedAdaptiveLesson | null {
  const effectiveAlignment = alignmentWithGovernedPlacements(input.alignment, input.academicPlacements);
  const resolvedTargets = resolveGradeTargets({
    alignment: effectiveAlignment,
    learnerGradeLevel: input.learnerGradeLevel,
    subject: input.subject,
    onFallback: (event) => {
      gradeTargetFallbackCounts.set(
        event.reason,
        (gradeTargetFallbackCounts.get(event.reason) ?? 0) + 1,
      );
      // Structured observability signal so missing/deferred placements are never silent.
      if (process.env.NODE_ENV !== "test") {
        // eslint-disable-next-line no-console
        console.warn(
          JSON.stringify({
            event: "adaptive_lesson_planner.grade_target_fallback",
            reason: event.reason,
            subject: event.subject,
            gradeTarget: event.gradeTarget,
            deliveryLevel: event.deliveryLevel,
            measurementNotice: "level_not_yet_measured",
          }),
        );
      }
    },
  });
  if (!resolvedTargets.ok) return null;

  const concept = input.conceptTarget ?? null;
  // BX08: a break preview walks exactly the preview band; the target grade
  // is the band (the server's preview decision), the delivery level stays
  // the child's own (never above the band) so reading demand is unchanged.
  const previewBand =
    !concept && !input.intakeObjectiveSkillId && input.previewWindow
      ? normalizeGradeBand(input.previewWindow.band)
      : null;
  let targets = resolvedTargets;
  if (previewBand) {
    const deliveryBand = normalizeGradeBand(resolvedTargets.deliveryLevel);
    targets = {
      ...resolvedTargets,
      gradeTarget: previewBand,
      deliveryLevel:
        deliveryBand && gradeBandIndex(deliveryBand) <= gradeBandIndex(previewBand)
          ? resolvedTargets.deliveryLevel
          : previewBand,
    };
  }
  const preview: BreakPreviewRecord | null = previewBand
    ? {
        mode: input.previewWindow?.mode ?? null,
        previewBand,
        deliveryLevel: input.previewWindow?.deliveryLevel ?? null,
        enrolledGrade: input.previewWindow?.enrolledGrade ?? input.learnerGradeLevel ?? null,
        capped: input.previewWindow?.capped === true,
        basis: input.previewWindow?.basis ?? null,
        nextTermSource: input.previewWindow?.nextTermSource ?? null,
        classClaimAllowed: input.previewWindow?.classClaim === true,
      }
    : null;

  const canonical = input.canonicalCurriculumTarget ?? null;
  // BX03: an intake-resolved objective pins the decision to the learner's
  // OWN presented topic (a real graph node — the route validated it); like a
  // concept request, the walk below still bridges its prerequisites.
  const intakeTarget = !concept && input.intakeObjectiveSkillId
    ? walkGraphFor(input.subject).get(input.intakeObjectiveSkillId) ?? null
    : null;
  // BX10 (contract E.3): with no canonical focus (nothing published shaped
  // the target) and a state order from the ZIP tier, the focus is the
  // state's NEXT standard; the window and BX06 path/bridge rules unchanged.
  let focusSets = canonicalFocusSets(canonical);
  let stateFocus: StateStandardFocus | null = null;
  if (!concept && !intakeTarget && input.scopeSkillStrand && !focusSets.focusSkillIds && !focusSets.focusStandardCodes) {
    const strandSkills = skillIdsInStrand(input.subject, input.scopeSkillStrand);
    if (strandSkills.size > 0) focusSets = { focusSkillIds: strandSkills };
  }
  if (!concept && !intakeTarget && !preview && input.stateOrder && !focusSets.focusSkillIds && !focusSets.focusStandardCodes) {
    stateFocus = selectStateStandardFocus(input.stateOrder, input.subject, input.masteredSkillIds);
    if (stateFocus) focusSets = { focusStandardCodes: new Set(stateFocus.crosswalkCodes) };
  }
  // B3: a resolved concept request names the target directly; the sequencer
  // walk only runs when no concept was requested. The concept's own
  // prerequisites are bridged by the walk below, never used to refuse it.
  const skillDecision = concept
    ? conceptDecision(concept)
    : intakeTarget
    ? intakeObjectiveDecision(intakeTarget)
    : decideNextSkill({
        subject: input.subject,
        // BX08: a preview walks exactly the band (window [band .. band]).
        deliveryLevel: previewBand ?? targets.deliveryLevel,
        gradeTarget: targets.gradeTarget,
        masteredSkillIds: input.masteredSkillIds,
        recentSkillIds: input.recentSkillIds,
        gapSkillIds: input.gapSkillIds,
        // Canonical-target focus: sequence WITHIN the published objective's
        // skill refs / validated standards instead of the generic next skill.
        // BX06: steering skill refs (contract B — confirmed, or proposed under
        // the tenant policy) ARE the focus when present; a teacher objective
        // with none is `teacher_objective_unbound` and never steers — not
        // even through its standard codes — so the default walk runs.
        ...focusSets,
        // Owner decision 2026-11-06: when only authored lessons can be
        // served, a skill this tutor has an authored lesson for comes first
        // in the generic walk (lesson readiness applies the same rule, so
        // both agree on the target).
        ...((input.scriptMode ?? lessonScriptMode()) === "authored_only"
          ? { preferSkill: authoredLessonPreference(input.tutorSlug) }
          : {}),
      });
  const skill = skillDecision.selected;
  const canonicalPath =
    skillDecision.canonicalFocus?.outcome === "prerequisite_path" &&
    skillDecision.canonicalFocus.bridgeDestinationSkillId
      ? {
          destinationSkillId: skillDecision.canonicalFocus.bridgeDestinationSkillId,
          distance: skillDecision.canonicalFocus.pathDistance ?? 1,
        }
      : null;

  // BX08: a preview never drapes an objective the walk did not reach — a
  // code-only canonical whose focus went unmatched carries no binding
  // evidence (legacy draping), so it is dropped for the preview. A teacher
  // objective stamped unbound keeps BX06's explicit `unbound` verdict.
  const previewDropsCanonical =
    preview !== null &&
    canonical !== null &&
    (canonical.skillRefs ?? []).length === 0 &&
    !canonical.unboundReason &&
    (!skillDecision.canonicalFocus || skillDecision.canonicalFocus.outcome === "unmatched");
  const plannedCanonical = previewDropsCanonical ? null : canonical;
  let curriculumTarget = skill
    ? resolveCurriculumTarget({
        subjectId: input.subject,
        enrolledGrade: targets.gradeTarget,
        // BX08: the preview band IS the target grade (server-decided).
        ...(previewBand ? { targetGrade: previewBand } : {}),
        schoolingMode: input.schoolingMode,
        skill: {
          id: skill.skillId,
          title: skill.title,
          description: skill.description,
          gradeBand: skill.gradeBand,
          prerequisites: skill.prerequisites,
          frameworkRefs: skill.frameworkRefs,
        },
        graphTitle: skill.graphTitle,
        graphFramework: skill.graphFramework,
        teacherPlan: input.teacherPlan,
        // BX06 binding applies to the sequencer's walk only: a concept or
        // intake request names its own target (pre-BX06 behaviour kept).
        canonicalTarget:
          plannedCanonical && (concept || intakeTarget)
            ? { ...plannedCanonical, skillRefs: [], unboundReason: null }
            : plannedCanonical,
        canonicalPrerequisitePath: canonicalPath,
      })
    : null;
  // BX08: child copy for a break preview says what the lesson is ("a head
  // start on what's next") — never "this week's class topic" (it is a
  // break) and never "from your class" unless the preview objective is the
  // class's own published syllabus.
  if (curriculumTarget && preview) {
    const binding = curriculumTarget.objectiveBinding ?? null;
    const destination =
      binding?.state === "bridge"
        ? (plannedCanonical?.objectiveText ?? plannedCanonical?.unitTitle ?? skill!.title)
        : curriculumTarget.lessonObjective;
    curriculumTarget = {
      ...curriculumTarget,
      lessonObjective: breakPreviewGoal(destination),
      ...(binding
        ? { objectiveBinding: { ...binding, classClaimAllowed: binding.classClaimAllowed && preview.classClaimAllowed } }
        : {}),
    };
  }
  const objectiveBinding: CurriculumObjectiveBinding | null = curriculumTarget?.objectiveBinding ?? null;

  // Prerequisite bridge: the target's unmastered prerequisites become
  // explicit bridge entries — taught on the way to the target, never as a
  // detour that replaces it.
  const prerequisiteBridge: PrerequisiteBridgeEntry[] = [];
  // R02: when the resolver reports the walked skill sits BELOW the target
  // grade with no canonical objective pinned, the walked skill is itself a
  // bridge. It is taught, labelled as a bridge everywhere (plan row, mastery
  // evidence, adult explanations), and never credited as the target.
  const boundSkillIsBridge = curriculumTarget?.targetStatus === "bridge_only";
  if (skill && boundSkillIsBridge) {
    prerequisiteBridge.push({
      skillId: skill.skillId,
      title: skill.title,
      reason:
        objectiveBinding?.state === "bridge"
          ? `prerequisite on the path to the class objective “${objectiveBinding.objectiveText ?? objectiveBinding.unitTitle ?? ""}” (${objectiveBinding.destinationSkillId}, ${objectiveBinding.pathDistance ?? "?"} step(s) up); builds toward it at the learner's delivery level, never credits it`
          : `below-target skill walk: grade ${curriculumTarget!.objectiveGradeBand ?? skill.gradeBand} skill under the grade ${curriculumTarget!.targetGrade} target; no canonical on-grade objective pinned`,
      gradeBand: skill.gradeBand,
      standardCode: skill.frameworkRefs[0]?.code ?? null,
    });
  }
  // A05/B3: the bounded, evidence-driven prerequisite walk replaces the old
  // "first two unmastered direct prerequisites" bridge. Below-band
  // prerequisites are a provisional hypothesis (lower probe priority, never
  // mastery); a missing node is unresolved; cycles terminate; the full
  // frontier persists across sessions and only a short prefix is bridged in
  // this lesson.
  let prerequisiteWalk: PrerequisiteWalkResult | null = null;
  if (skill) {
    const graph = walkGraphFor(
      input.subject,
      concept ? { nodes: concept.overlayNodes, edges: concept.overlayEdges } : null,
    );
    const evidence = new Map<string, PrerequisiteEvidenceStatus>(input.prerequisiteEvidence ?? []);
    for (const id of input.masteredSkillIds) if (!evidence.has(id)) evidence.set(id, "met");
    for (const id of input.gapSkillIds ?? []) if (!evidence.has(id) || evidence.get(id) === "unknown") evidence.set(id, "gap");
    prerequisiteWalk = walkPrerequisites({
      targetSkillId: skill.skillId,
      graph,
      evidence,
      reportedFloorIndex: bandIndexForWalk(targets.deliveryLevel),
      bandIndexOf: bandIndexForWalk,
      // The target is being taught because it is not yet mastered: its
      // direct prerequisites are worth checking, nearest and in-band first.
      targetNeedsDiagnosis: !input.masteredSkillIds.has(skill.skillId),
      prior: input.priorWalk ?? null,
    });
    for (const item of prerequisiteWalk.inLessonBridge) {
      if (prerequisiteBridge.some((b) => b.skillId === item.skillId)) continue;
      prerequisiteBridge.push({
        skillId: item.skillId,
        title: item.title,
        reason:
          item.action === "teach"
            ? `missing building block for ${skill.title} (evidence of a gap; return path ${item.returnPath.join(" → ")})`
            : `needed for ${skill.title} — not yet checked; a quick check decides whether to teach it`,
        gradeBand: item.gradeBand || null,
        standardCode: item.standardCode,
      });
    }
  }

  const skillCodeForScaffold = skill?.skillId ?? `${canonicalSubjectKey(input.subject)}.authored`;
  const scaffoldRung = scaffoldLevelFor(
    input.scaffoldLevels,
    skillCodeForScaffold,
    difficultyBandOf(targets),
  );

  const { plan: accessPlan, explanations } = resolveAccessLevel({
    subjectKey: canonicalSubjectKey(input.subject) ?? input.subject,
    targetGrade: targets.gradeTarget,
    deliveryLevel: targets.deliveryLevel,
    accessProfile: input.accessProfile ?? null,
    cognitiveProfile: input.cognitiveProfile ?? null,
    functioningLevel: input.functioningLevel,
    supportProfile: input.supportProfile ?? null,
    activeAccommodations: input.activeAccommodations,
    baseline: input.baseline,
    scaffoldRung,
  });

  // Reading-demand adaptation, in plain language (spec §17): the enrolled-
  // grade goal is kept while the reading load adapts — emitted only when the
  // two actually differ, so an on-grade reader sees no adaptation claimed.
  if (accessPlan.readingDemand !== targets.gradeTarget) {
    const readingLabel = accessPlan.readingDemand.includes("-")
      ? `Grades ${accessPlan.readingDemand}`
      : `Grade ${accessPlan.readingDemand}`;
    const measuredReadingAccess = input.accessProfile?.readingAccessLevel ?? null;
    const parentReadingClause =
      measuredReadingAccess === accessPlan.readingDemand
        ? `Independent reading access: ${readingLabel}.`
        : measuredReadingAccess
          ? `This lesson's text demand is ${readingLabel} (measured reading access: Grade ${measuredReadingAccess}).`
          : `This lesson's text demand is ${readingLabel} (presentation policy for this subject's instructional band, not a reading ability score).`;
    explanations.push({
      decision: "reading_demand_variant",
      reason: `content for the grade-${targets.gradeTarget} objective is served at a ${readingLabel} reading demand (delivery band ${targets.deliveryLevel}${measuredReadingAccess ? `, reading access ${measuredReadingAccess}` : ""})`,
      evidenceSources: [
        {
          source: "baseline",
          detail: `readingDemand=${accessPlan.readingDemand}, targetGrade=${targets.gradeTarget}`,
          at: new Date().toISOString(),
        },
      ],
      confidence: 0.85,
      learnerFacingSummary: "The words are comfortable on purpose — the thinking is the real challenge.",
      parentFacingSummary: `Target: Grade ${targets.gradeTarget} standards. ${parentReadingClause} AIVO kept the Grade ${targets.gradeTarget} learning goal and adjusted language, chunking, examples, and supports.`,
      teacherFacingSummary: `Reading demand ${accessPlan.readingDemand} against target grade ${targets.gradeTarget}; objective unchanged, presentation adapted.`,
    });
  }

  if (curriculumTarget && preview) {
    // BX08: a break preview — said plainly to adults (both levels recorded),
    // with no grade words and no class claim for the child.
    const breakWord = preview.mode === "summer_bridge" ? "summer" : "school break";
    const from = preview.deliveryLevel
      ? `delivery level ${preview.deliveryLevel} in this subject`
      : `the enrolled grade (no delivery level on file: assumed)`;
    explanations.unshift({
      decision: `break preview (${preview.mode ?? "holiday_prep"}): grade ${preview.previewBand} skill ${curriculumTarget.standardCode}, one step ahead of the learner's own level`,
      reason: `the calendar shows a ${breakWord}; the resolver chose a preview one step ahead of ${from} (preview band ${preview.previewBand}, enrolled grade ${preview.enrolledGrade ?? "?"}${preview.capped ? ", capped at enrolled grade + 1" : ""}; basis ${preview.basis ?? "?"}); next-term source ${preview.nextTermSource ?? "none"}${objectiveBinding ? `; objective binding ${objectiveBinding.state}` : ""}`,
      evidenceSources: [
        { source: "system", detail: `curriculum resolver breakTarget (${preview.mode ?? "?"}); previewBand=${preview.previewBand}; deliveryLevel=${preview.deliveryLevel ?? "null"}; enrolledGrade=${preview.enrolledGrade ?? "null"}`, at: new Date().toISOString() },
      ],
      confidence: 0.85,
      learnerFacingSummary: `${curriculumTarget.lessonObjective}.`,
      parentFacingSummary: `School is on a ${breakWord}, so this lesson gives your child a head start on what comes next in this subject, one step beyond where they are working now. Regular classwork picks up again when school resumes.`,
      teacherFacingSummary: `BREAK PREVIEW (${preview.mode ?? "holiday_prep"}): ${curriculumTarget.framework} ${curriculumTarget.standardCode} at grade ${preview.previewBand}; learner delivery ${preview.deliveryLevel ?? "assumed = enrolled"}; enrolled ${preview.enrolledGrade ?? "?"}; next-term source ${preview.nextTermSource ?? "none"}.`,
    });
  } else if (curriculumTarget && objectiveBinding?.state === "bridge") {
    // BX06: the class objective is the DESTINATION; the walked skill is its
    // nearest prerequisite on this learner's path (their delivery level).
    const objGrade = curriculumTarget.objectiveGradeBand ?? "?";
    const objective = objectiveBinding.objectiveText ?? objectiveBinding.unitTitle ?? curriculumTarget.unit;
    explanations.unshift({
      decision: `bridge toward the class objective: grade ${objGrade} skill ${curriculumTarget.standardCode} on the path to ${objectiveBinding.destinationSkillId}`,
      reason: `this week's class objective “${objective}” maps to ${objectiveBinding.destinationSkillId}, which is not yet reachable at delivery band ${targets.deliveryLevel}; the lesson teaches its nearest prerequisite on the learner's path (${objectiveBinding.pathDistance ?? "?"} step(s) below it). It builds toward the objective and does not count as it`,
      evidenceSources: [
        { source: "lesson", detail: `objective ${objectiveBinding.objectiveId ?? "?"} (${objectiveBinding.sourceType ?? "?"}); mapping ${objectiveBinding.mappingStatus ?? "?"}; skill-sequencer prerequisite path`, at: new Date().toISOString() },
      ],
      confidence: 0.85,
      learnerFacingSummary: `${curriculumTarget.lessonObjective}.`,
      parentFacingSummary: `This week's class topic is “${objective}”. Your child is building toward it with a step they are ready for (“${skill?.title ?? curriculumTarget.standardCode}”). The class goal is unchanged; this step does not count as mastering it yet.`,
      teacherFacingSummary: `BRIDGE toward your objective ${objectiveBinding.objectiveId ?? ""} (${objectiveBinding.destinationSkillId}): ${curriculumTarget.framework} ${curriculumTarget.standardCode} (grade ${objGrade}); delivery band ${targets.deliveryLevel}; ${objectiveBinding.pathDistance ?? "?"} prerequisite step(s) below the objective skill.`,
    });
  } else if (curriculumTarget && objectiveBinding?.state === "unbound") {
    const objective = objectiveBinding.objectiveText ?? objectiveBinding.unitTitle ?? "the class objective";
    const why =
      objectiveBinding.reason === "teacher_objective_unbound"
        ? `the class objective “${objective}” is not mapped to a skill AIVO can teach yet (mapping ${objectiveBinding.mappingStatus ?? "unmapped"})`
        : `the class objective “${objective}” maps to ${objectiveBinding.mappedSkillIds.join(", ")}, but neither it nor a prerequisite of it is on this learner's path right now`;
    explanations.unshift({
      decision: `class objective not steering: ${objectiveBinding.reason ?? "unbound"}`,
      reason: `${why}; the default skill walk chose ${skill?.skillId ?? "?"} and the lesson is practice — it is not presented or credited as the class objective (remediation: ${curriculumTarget.remediation ?? "none"})`,
      evidenceSources: [
        { source: "system", detail: `objective ${objectiveBinding.objectiveId ?? "?"}; binding unbound (${objectiveBinding.reason ?? "?"})`, at: new Date().toISOString() },
      ],
      confidence: 0.8,
      learnerFacingSummary: `Today we're practising: ${curriculumTarget.lessonObjective}.`,
      parentFacingSummary: `Your child's class is working on “${objective}”; AIVO could not link it to a lesson skill yet, so today is practice on “${curriculumTarget.lessonObjective}” and does not count as the class objective.`,
      teacherFacingSummary: `UNBOUND: your objective ${objectiveBinding.objectiveId ?? ""} did not steer (${objectiveBinding.reason}); practice on ${skill?.skillId ?? "?"}. ${objectiveBinding.reason === "teacher_objective_unbound" ? "Confirm a skill mapping to let it steer." : ""}`.trim(),
    });
  } else if (curriculumTarget && curriculumTarget.targetStatus === "bridge_only") {
    // R02: the adult explanation must say this is a bridge and must NOT
    // credit the higher-grade objective for it.
    const objGrade = curriculumTarget.objectiveGradeBand ?? "?";
    explanations.unshift({
      decision: `prerequisite bridge lesson: grade ${objGrade} skill ${curriculumTarget.standardCode} toward the grade ${curriculumTarget.targetGrade} target`,
      reason: `the learner is enrolled in grade ${curriculumTarget.targetGrade}; no published grade-${curriculumTarget.targetGrade} objective is pinned for this subject, so the sequencer is teaching a grade-${objGrade} prerequisite as a BRIDGE. It is not the grade-${curriculumTarget.targetGrade} objective and does not count as it (remediation: ${curriculumTarget.remediation})`,
      evidenceSources: [
        { source: "baseline", detail: `curriculum_alignment (source: ${targets.source}); target status bridge_only`, at: new Date().toISOString() },
      ],
      confidence: 0.85,
      learnerFacingSummary: `Today we're building a stepping stone: ${curriculumTarget.lessonObjective}.`,
      parentFacingSummary: `This lesson is a warm-up on a grade-${objGrade} building block (“${curriculumTarget.lessonObjective}”, ${curriculumTarget.framework} ${curriculumTarget.standardCode}). The grade-${curriculumTarget.targetGrade} goal is unchanged; this bridge does not count toward it. AIVO will teach the grade-${curriculumTarget.targetGrade} objective once one is pinned from the curriculum.`,
      teacherFacingSummary: `BRIDGE (not target): ${curriculumTarget.framework} ${curriculumTarget.standardCode} (grade ${objGrade}) under a grade-${curriculumTarget.targetGrade} target; delivery band ${targets.deliveryLevel}; no canonical on-grade objective pinned — ${curriculumTarget.remediation}.`,
    });
  } else if (curriculumTarget && curriculumTarget.targetStatus === "unresolved") {
    explanations.unshift({
      decision: `curriculum target unresolved: ${curriculumTarget.standardCode} (grade ${curriculumTarget.objectiveGradeBand ?? "?"}) vs target grade ${curriculumTarget.targetGrade}`,
      reason: `no validated grade-${curriculumTarget.targetGrade} objective could be established for this subject (remediation: ${curriculumTarget.remediation})`,
      evidenceSources: [
        { source: "system", detail: `target status unresolved; ${curriculumTarget.remediation}`, at: new Date().toISOString() },
      ],
      confidence: 0.6,
      learnerFacingSummary: `Today we're working on: ${curriculumTarget.lessonObjective}.`,
      parentFacingSummary: `AIVO could not confirm a grade-${curriculumTarget.targetGrade} objective for this lesson yet; it is teaching “${curriculumTarget.lessonObjective}” and has flagged the curriculum pin for review.`,
      teacherFacingSummary: `UNRESOLVED target: ${curriculumTarget.framework} ${curriculumTarget.standardCode}; target grade ${curriculumTarget.targetGrade}; ${curriculumTarget.remediation}.`,
    });
  } else if (curriculumTarget) {
    explanations.unshift({
      decision: `curriculum target: grade ${curriculumTarget.targetGrade} standard ${curriculumTarget.standardCode}`,
      reason:
        targets.deliveryLevel !== targets.gradeTarget
          ? `the learner is enrolled in grade ${curriculumTarget.targetGrade}; placement delivers this subject at grade ${targets.deliveryLevel}, so the objective stays on grade while the presentation adapts`
          : `the learner is enrolled in grade ${curriculumTarget.targetGrade} and this subject is delivered on grade`,
      evidenceSources: [
        { source: "baseline", detail: `curriculum_alignment (source: ${targets.source})`, at: new Date().toISOString() },
      ],
      confidence: 0.85,
      learnerFacingSummary: `Today we're working on: ${curriculumTarget.lessonObjective}.`,
      parentFacingSummary: `This lesson teaches the grade-${curriculumTarget.targetGrade} objective “${curriculumTarget.lessonObjective}” (${curriculumTarget.framework} ${curriculumTarget.standardCode}).`,
      teacherFacingSummary: `Target: ${curriculumTarget.framework} ${curriculumTarget.standardCode} (grade ${curriculumTarget.targetGrade}); delivery band ${targets.deliveryLevel}; source ${curriculumTarget.curriculumSource}.`,
    });
  }
  if (stateFocus) {
    explanations.push({
      decision: `state standards order: next ${stateFocus.code}`,
      reason: `no published class curriculum shapes this lesson; the learner's ZIP resolves to a state whose own standards are loaded, so the walk focuses on the state's next standard ${stateFocus.code} (order ${stateFocus.order}, crosswalk ${stateFocus.crosswalkCodes.join(", ")}) at the learner's delivery level`,
      evidenceSources: [{ source: "system", detail: `zipJurisdiction stateOrder ${stateFocus.stateCode ?? "?"} ${stateFocus.framework ?? "?"}; matched ${stateFocus.matchedSkillIds.join(", ")}`, at: new Date().toISOString() }],
      confidence: 0.8,
      learnerFacingSummary: "We're taking the next step on your learning path.",
      parentFacingSummary: `This lesson follows your state's standards in their published order; next up is ${stateFocus.code}.`,
      teacherFacingSummary: `State order focus ${stateFocus.code} (${stateFocus.framework ?? "?"}, order ${stateFocus.order}); CCSS crosswalk ${stateFocus.crosswalkCodes.join(", ")}.`,
    });
  }
  if (concept) {
    explanations.unshift({
      decision: `concept request: ${concept.label}`,
      reason: `the learner (or an adult) asked for “${concept.label}” (concept ${concept.conceptId}); it is taught as a supplemental goal and is not a pinned classroom objective`,
      evidenceSources: [{ source: "lesson", detail: `concept-intake ${concept.conceptId}${concept.bundleId ? `; bundle ${concept.bundleId}` : "; no content bundle"}`, at: new Date().toISOString() }],
      confidence: 0.9,
      learnerFacingSummary: `Let's explore ${concept.label.toLowerCase()}.`,
      parentFacingSummary: `Your child asked to learn about ${concept.label.toLowerCase()}. AIVO is teaching it as an extra goal; it does not replace or count as a classroom assignment.`,
      teacherFacingSummary: `Supplemental concept goal ${concept.conceptId} (authority aivo_default; no curriculum version pinned).`,
    });
  }
  if (prerequisiteWalk && (prerequisiteWalk.unresolvedReferences.length > 0 || prerequisiteWalk.status === "adult_review_recommended")) {
    explanations.push({
      decision: prerequisiteWalk.status === "adult_review_recommended" ? "prerequisite walk paused for adult review" : "unresolved prerequisite references",
      reason:
        prerequisiteWalk.status === "adult_review_recommended"
          ? `the bounded prerequisite walk reached its limit (${prerequisiteWalk.reasonCodes.join(", ")}); further diagnosis needs an authorized adult`
          : `${prerequisiteWalk.unresolvedReferences.length} prerequisite reference(s) are not in any graph (${prerequisiteWalk.unresolvedReferences.map((u) => u.skillId).join(", ")}); they are treated as unknown, never as mastered`,
      evidenceSources: [{ source: "system", detail: `${prerequisiteWalk.walkVersion}; ${prerequisiteWalk.policyVersion}`, at: new Date().toISOString() }],
      confidence: 0.7,
      learnerFacingSummary: "We'll keep building step by step.",
      parentFacingSummary:
        prerequisiteWalk.status === "adult_review_recommended"
          ? "AIVO has checked several building blocks for this goal and recommends a grown-up look at the plan together."
          : "Some building blocks for this goal are not mapped yet; AIVO treats them as not yet known rather than assuming them.",
      teacherFacingSummary: `Prerequisite walk ${prerequisiteWalk.status}: unresolved ${prerequisiteWalk.unresolvedReferences.map((u) => u.skillId).join(", ") || "none"}; ${prerequisiteWalk.reasonCodes.join(", ")}.`,
    });
  }
  if (prerequisiteBridge.length > (boundSkillIsBridge ? 1 : 0)) {
    explanations.push({
      decision: "prerequisite bridge added",
      reason: `${prerequisiteBridge.length} prerequisite(s) of the target skill lack mastery evidence — they are bridged inside this lesson, not substituted for the target`,
      evidenceSources: [
        { source: "lesson", detail: prerequisiteBridge.map((b) => b.skillId).join(", "), at: new Date().toISOString() },
      ],
      confidence: 0.75,
      learnerFacingSummary: "We'll warm up with something this builds on.",
      parentFacingSummary: `Before the main goal, the lesson revisits: ${prerequisiteBridge.map((b) => b.title).join("; ")} — the stepping stones for it.`,
      teacherFacingSummary: `Prerequisite bridge: ${prerequisiteBridge.map((b) => `${b.skillId} (${b.reason})`).join("; ")}.`,
    });
  }

  const foundationPlan = input.foundation
    ? computeFoundationPlan({
        prerequisiteSkillIds: prerequisiteBridge.map((b) => b.skillId),
        evidenceBySkill: input.foundation.evidenceBySkill,
        medianGainPerSession: input.foundation.medianGainPerSession,
        policy: input.foundation.policy,
        masteryThreshold: input.foundation.masteryThreshold,
        now: new Date(),
      })
    : null;

  const lessonTarget = resolveLessonTarget({
    subject: input.subject,
    enrolledGrade: targets.gradeTarget,
    deliveryLevel: targets.deliveryLevel,
    readingDemand: accessPlan.readingDemand,
    scaffoldRung,
    sequencedSkill: skill,
    masteredSkillIds: input.masteredSkillIds,
  });

  return {
    targets,
    objectiveBinding,
    skill,
    skillDecision,
    curriculumTarget,
    accessPlan,
    prerequisiteBridge,
    scaffoldRung,
    explanations,
    foundationPlan,
    prerequisiteWalk,
    conceptTarget: concept ? { conceptId: concept.conceptId, label: concept.label, bundleId: concept.bundleId } : null,
    profileRevision: input.profileRevision ?? null,
    plannerVersion: PLANNER_VERSION,
    breakPreview: preview,
    stateStandard: stateFocus
      ? {
          stateCode: stateFocus.stateCode,
          code: stateFocus.code,
          order: stateFocus.order,
          framework: stateFocus.framework,
          provenance: stateFocus.provenance,
          crosswalkCodes: stateFocus.crosswalkCodes,
        }
      : null,
    lessonTarget,
  };
}

/**
 * A04 (Child-Profile Adaptive Teaching pack): homework traverses the SAME
 * profile → access plan → contract → conformance → plan-row path as a
 * lesson. Its objective is the learner's own confirmed homework, so there is
 * no skill walk and no curriculum target is claimed (the decision record
 * says so); what homework gains is the governed access plan — reading
 * demand, response modes, required accommodations, scaffold rung — and a
 * persisted, versioned plan/contract like every other serve.
 */
export function planHomeworkSupport(input: {
  learnerId: string;
  tenantId: string;
  tutorSlug: string;
  subject: string;
  alignment: unknown;
  learnerGradeLevel: string | null;
  functioningLevel: string;
  supportProfile?: LearnerSupportProfile | null;
  activeAccommodations: readonly string[];
  scaffoldLevels: ScaffoldLevels | null;
  /** The homework template's skill code + the adaptation band (unchanged scaffold lookup). */
  scaffoldSkillCode: string;
  difficultyBand: string;
  accessProfile?: Partial<AccessProfile> | null;
  cognitiveProfile?: Partial<CognitiveLearningProfile> | null;
  profileRevision?: { id: string; profileVersion: number } | null;
  baseline?: PlanAdaptiveLessonInput["baseline"];
  /** The confirmed homework objective, when the intake carried one. */
  homeworkObjectiveText: string | null;
  /**
   * T06: Optional graph skill resolved from the homework question text so the
   * planner can attach a short prerequisite warm-up bridge (e.g., Grade 5
   * foundations before a Grade 6 homework question) WITHOUT claiming or
   * crediting a curriculum target standard.
   */
  homeworkTopicSkillId?: string | null;
  masteredSkillIds?: ReadonlySet<string>;
  prerequisiteEvidence?: ReadonlyMap<string, PrerequisiteEvidenceStatus> | ReadonlyArray<readonly [string, PrerequisiteEvidenceStatus]>;
  gapSkillIds?: ReadonlySet<string>;
  priorWalk?: PriorWalkState | null;
}): PlannedAdaptiveLesson | null {
  const targets = resolveGradeTargets({
    alignment: input.alignment,
    learnerGradeLevel: input.learnerGradeLevel,
    subject: input.subject,
  });
  if (!targets.ok) return null;
  const scaffoldRung = scaffoldLevelFor(input.scaffoldLevels, input.scaffoldSkillCode, input.difficultyBand);
  const { plan: accessPlan, explanations } = resolveAccessLevel({
    subjectKey: canonicalSubjectKey(input.subject) ?? input.subject,
    targetGrade: targets.gradeTarget,
    deliveryLevel: targets.deliveryLevel,
    accessProfile: input.accessProfile ?? null,
    cognitiveProfile: input.cognitiveProfile ?? null,
    functioningLevel: input.functioningLevel,
    supportProfile: input.supportProfile ?? null,
    activeAccommodations: input.activeAccommodations,
    baseline: input.baseline,
    scaffoldRung,
  });

  // T06: Bounded prerequisite warm-up bridge for homework when the learner has
  // an unmastered foundation skill beneath the homework question's topic.
  const prerequisiteBridge: PrerequisiteBridgeEntry[] = [];
  let prerequisiteWalk: PrerequisiteWalkResult | null = null;
  if (input.homeworkTopicSkillId) {
    const graph = walkGraphFor(input.subject);
    const topicNode = graph.get(input.homeworkTopicSkillId);
    const mastered = input.masteredSkillIds ?? new Set<string>();
    if (topicNode && !mastered.has(topicNode.id)) {
      const evidence = new Map<string, PrerequisiteEvidenceStatus>(input.prerequisiteEvidence ?? []);
      for (const id of mastered) if (!evidence.has(id)) evidence.set(id, "met");
      for (const id of input.gapSkillIds ?? []) {
        if (!evidence.has(id) || evidence.get(id) === "unknown") evidence.set(id, "gap");
      }
      prerequisiteWalk = walkPrerequisites({
        targetSkillId: topicNode.id,
        graph,
        evidence,
        reportedFloorIndex: bandIndexForWalk(targets.deliveryLevel),
        bandIndexOf: bandIndexForWalk,
        targetNeedsDiagnosis: true,
        prior: input.priorWalk ?? null,
      });
      for (const item of prerequisiteWalk.inLessonBridge.slice(0, 2)) {
        if (prerequisiteBridge.some((b) => b.skillId === item.skillId)) continue;
        prerequisiteBridge.push({
          skillId: item.skillId,
          title: item.title,
          reason: `homework foundation warm-up for “${topicNode.title}” (practice support only; no standard credited)`,
          gradeBand: item.gradeBand || null,
          standardCode: item.standardCode,
        });
      }
    }
  }

  const bridgeSummaryClause =
    prerequisiteBridge.length > 0
      ? ` Includes a quick foundation warm-up on ${prerequisiteBridge.map((b) => b.title).join(", ")}.`
      : "";
  explanations.unshift({
    decision: "homework support: learner's own assignment",
    reason: `homework help for ${input.homeworkObjectiveText ? `“${input.homeworkObjectiveText}”` : "the learner's confirmed homework"}${prerequisiteBridge.length > 0 ? ` with prerequisite warm-up (${prerequisiteBridge.map((b) => b.skillId).join(", ")})` : ""}; no curriculum objective is claimed — the governed access plan still applies`,
    evidenceSources: [{ source: "lesson", detail: "homework mode", at: new Date().toISOString() }],
    confidence: 0.9,
    learnerFacingSummary:
      prerequisiteBridge.length > 0
        ? "We'll do a quick warm-up first, then work through your homework step by step."
        : "We'll work through your homework, step by step.",
    parentFacingSummary: `AIVO is helping with your child's own homework using the same supports from their approved profile (reading level, response options, accommodations).${bridgeSummaryClause} Homework help does not count as mastering a new standard.`,
    teacherFacingSummary: `Homework support; access plan applied (reading demand ${accessPlan.readingDemand})${prerequisiteBridge.length > 0 ? `; prerequisite warm-up: ${prerequisiteBridge.map((b) => b.skillId).join(", ")}` : ""}; no target standard credited.`,
  });
  return {
    targets,
    objectiveBinding: null,
    skill: null,
    skillDecision: {
      sequencerVersion: SEQUENCER_VERSION,
      totalConsidered: 0,
      excludedCounts: {},
      candidates: [],
      candidateDetailTruncated: false,
      usedNearestBandFallback: false,
      selected: null,
      selectionReasonCodes:
        prerequisiteBridge.length > 0
          ? ["homework-mode-prerequisite-bridge"]
          : ["homework-mode-no-walk"],
    },
    curriculumTarget: null,
    accessPlan,
    prerequisiteBridge,
    scaffoldRung,
    explanations,
    foundationPlan: null,
    prerequisiteWalk,
    conceptTarget: null,
    profileRevision: input.profileRevision ?? null,
    plannerVersion: PLANNER_VERSION,
  };
}

function difficultyBandOf(targets: Extract<GradeTargetResolution, { ok: true }>): string {
  return targets.deliveryLevel === targets.gradeTarget ? "on_grade" : "below_grade";
}

// ---------------------------------------------------------------------------
// Persistence — adaptation is data
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/**
 * The brain row's monotonic `state_seq` (CC-08, migration 0252) as a plan
 * pin, or NULL when the row did not carry one — never invented. brain-svc's
 * inbox bumps it on every applied command; `version` (the reviewed revision)
 * does not move then, so only this pin can show apply lag.
 */
export function brainStateSeqOf(brainRow: unknown): number | null {
  const raw = (brainRow as { stateSeq?: unknown; state_seq?: unknown } | null | undefined)?.stateSeq
    ?? (brainRow as { state_seq?: unknown } | null | undefined)?.state_seq;
  const n = typeof raw === "string" ? Number(raw) : raw;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/** Confirmed durable-state proof for a persisted plan + decision (A7):
 *  ids exist iff the corresponding row committed. */
export interface PersistedPlanReceipt {
  planPersisted: true;
  /** NULL only when the plan had no decision to record (no adaptive walk). */
  decisionId: string | null;
}

export async function persistAdaptiveLessonPlan(
  db: DbLike,
  args: {
    plan: PlannedAdaptiveLesson;
    lessonSessionId: string;
    learnerId: string;
    tenantId: string;
    tutorSlug: string;
    subject: string;
    /** Governing profile version — NULL (or omitted) = no approved revision;
     * never defaulted to a fabricated 1 (migration 0380). */
    profileVersion?: number | null;
    /** AIVO-P1-11: the authoritative UUID revision id — NULL means "no
     * approved revision existed", visibly. */
    profileRevisionId?: string | null;
    adaptationsApplied: string[];
    /** Brain revision pins (teach-gated identity) — NULL = truthfully unknown. */
    brainStateId?: string | null;
    brainVersion?: number | null;
    /** brain_states.state_seq at plan time: moves on every inbox-applied
     * command, unlike the reviewed brainVersion (migration 0380). */
    brainStateSeq?: number | null;
    brainApprovalStatus?: string | null;
    accessPlanVersion?: string | null;
    observedStateVersion?: number | null;
    /**
     * Devin mission WS1 (migration 0306): the LessonInstructionContract the
     * plan was bound to, its digest, and the served content's conformance
     * verdicts. Null = legacy caller.
     */
    instructionContract?: LessonInstructionContract | null;
    contractConformance?: LessonConformanceResult | null;
    /**
     * Content provenance (migration 0232). Nullable = honestly unknown —
     * a failed readability measurement persists null, never a guess.
     * readingDemand itself always comes from the plan's access plan.
     */
    contentSource?: string | null;
    contentVersion?: string | null;
    contentLocale?: string | null;
    actualReadability?: number | null;
    readabilityBand?: string | null;
    /** Profile Visibility & Recap pack (migration 0332): support plan + readiness. */
    supportRequirements?: unknown | null;
    supportReadiness?: unknown | null;
  },
): Promise<PersistedPlanReceipt> {
  await db.insert(adaptiveLessonPlans).values({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    lessonSessionId: args.lessonSessionId,
    subjectId: args.subject,
    tutorKey: args.tutorSlug,
    profileVersion: args.profileVersion ?? null,
    profileRevisionId: args.profileRevisionId ?? null,
    plannerVersion: args.plan.plannerVersion,
    targetStandard: args.plan.curriculumTarget ?? {
      subjectId: args.subject,
      targetGrade: args.plan.targets.gradeTarget,
      framework: "AIVO",
      standardCode: "authored",
      standardDescription: "authored template lesson",
      unit: args.subject,
      lessonObjective: "authored template lesson",
      prerequisiteSkills: [],
      targetSkillId: "authored",
      curriculumSource: "aivo_default",
      objectiveGradeBand: null,
      targetStatus: "unresolved",
      creditsTargetGrade: false,
      remediation: "pin_canonical_objective_or_sequence_on_grade_skill",
    },
    accessPlan: args.plan.accessPlan,
    prerequisiteBridge: args.plan.prerequisiteBridge,
    scaffoldStart: args.plan.scaffoldRung,
    masteryEvidencePlan: args.plan.skill
      ? [
          {
            skillId: args.plan.skill.skillId,
            // A bridge never credits the target standard (R02).
            standardCode: args.plan.curriculumTarget?.creditsTargetGrade ? args.plan.curriculumTarget.standardCode : null,
            kind: args.plan.curriculumTarget?.targetStatus === "bridge_only" ? "bridge_steps" : "isCheck_steps",
            creditsTarget: args.plan.curriculumTarget?.creditsTargetGrade ?? false,
          },
        ]
      : [],
    instructionContract: args.instructionContract ?? null,
    contractDigest: args.instructionContract?.digest ?? null,
    contractConformance: args.contractConformance ?? null,
    adaptationsApplied: args.adaptationsApplied,
    // Content provenance (migration 0232): the reading demand the plan
    // resolved plus the measured/served facts the caller could establish.
    readingDemand: args.plan.accessPlan.readingDemand ?? null,
    actualReadability: args.actualReadability ?? null,
    readabilityBand: args.readabilityBand ?? null,
    contentSource: args.contentSource ?? null,
    contentVersion: args.contentVersion ?? null,
    contentLocale: args.contentLocale ?? null,
    foundationPlan: (args.plan.foundationPlan ?? null) as never,
    supportRequirements: (args.supportRequirements ?? null) as never,
    supportReadiness: (args.supportReadiness ?? null) as never,
  });
  if (args.plan.explanations.length > 0) {
    await db.insert(adaptiveExplainabilityEvents).values(
      args.plan.explanations.map((e) => ({
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        lessonSessionId: args.lessonSessionId,
        decision: e.decision,
        reason: e.reason,
        evidenceSources: e.evidenceSources,
        confidence: e.confidence,
        learnerFacingSummary: e.learnerFacingSummary,
        parentFacingSummary: e.parentFacingSummary,
        teacherFacingSummary: e.teacherFacingSummary,
      })),
    );
  }

  // Workstream A7: the decision row — the complete candidate set, exclusion
  // tallies, reason codes, and pins behind this lesson's skill selection.
  // Persisted even when no skill was eligible: "nothing was eligible" is a
  // decision too, and its reasons must be answerable later.
  const decision = args.plan.skillDecision;
  const [decisionRow] = await db
    .insert(adaptiveNextActionDecisions)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      lessonSessionId: args.lessonSessionId,
      subjectId: args.subject,
      tutorKey: args.tutorSlug,
      actionKind: "lesson",
      selectionMethod: "deterministic-scorer",
      sequencerVersion: decision.sequencerVersion,
      plannerVersion: args.plan.plannerVersion,
      selectedSkillId: decision.selected?.skillId ?? null,
      selectionReasonCodes: decision.selectionReasonCodes,
      candidates: decision.candidates,
      excludedCounts: decision.excludedCounts,
      totalConsidered: decision.totalConsidered,
      candidateDetailTruncated: decision.candidateDetailTruncated,
      usedNearestBandFallback: decision.usedNearestBandFallback,
      deliveryLevel: args.plan.targets.deliveryLevel,
      gradeTarget: args.plan.targets.gradeTarget,
      profileVersion: args.profileVersion ?? null,
      profileRevisionId: args.profileRevisionId ?? null,
      brainStateId: args.brainStateId ?? null,
      brainVersion: args.brainVersion ?? null,
      brainStateSeq: args.brainStateSeq ?? null,
      brainApprovalStatus: args.brainApprovalStatus ?? null,
      observedStateVersion: args.observedStateVersion ?? null,
      accessPlanVersion: args.accessPlanVersion ?? null,
    })
    .returning({ id: adaptiveNextActionDecisions.id });

  return { planPersisted: true, decisionId: decisionRow?.id ?? null };
}

/**
 * Honest mastery-evidence classification (spec §12): support level and
 * failure type are part of the verdict. A grade-4 skill is never credited
 * via a bridge skill; an access-signal failure is never labelled low
 * ability.
 */
export function classifyMasteryOutcome(args: {
  correct: number;
  attempted: number;
  supports: number;
  scaffoldRung: number;
  isBridgeSkill: boolean;
  accessibilityFallbackEvents: number;
  /** Per-skill hint total (R2): a hinted response is SUPPORTED evidence —
   *  never independent. Accommodations (read-aloud, AAC, switch scanning,
   *  extended time, large text) are not part of this function's inputs:
   *  they are access, never support, and callers must not feed them here. */
  hints?: number;
}): MasteryEvidenceOutcome {
  if (args.attempted === 0) return "not_assessed";
  const ratio = args.correct / args.attempted;
  if (ratio >= 0.8 && args.supports === 0 && (args.hints ?? 0) === 0 && args.scaffoldRung <= 1) return "mastered_independent";
  if (ratio >= 0.8) return "mastered_with_support";
  if (ratio < 0.4 && args.accessibilityFallbackEvents > 0) return "access_barrier";
  if (ratio < 0.4 && args.isBridgeSkill) return "prerequisite_gap";
  return "emerging";
}

export async function persistMasteryEvidence(
  db: DbLike,
  args: {
    tenantId: string;
    learnerId: string;
    lessonSessionId: string;
    subject: string;
    targetGrade: string | null;
    standardCode: string | null;
    scaffoldRung: number;
    bridgeSkillIds: ReadonlySet<string>;
    accessibilityFallbackEvents: number;
    /** Per-skill outcomes; `hints` is the REAL per-skill hint total (Phase 3
     *  fix — this was hardcoded 0 before). `inputMode` / `responseLatencyMs`
     *  are the skill's OWN captured attempt telemetry (D-A); when present
     *  they take precedence over the session-level values below. */
    perSkill: ReadonlyMap<
      string,
      {
        correct: number;
        n: number;
        supports: number;
        hints?: number;
        inputMode?: string | null;
        responseLatencyMs?: number | null;
      }
    >;
    /** Governed profile version that shaped this lesson (Phase 4). */
    profileVersion?: number | null;
    /** AIVO-P1-11: the authoritative UUID revision id (null = unknown). */
    profileRevisionId?: string | null;
    /** Observed-state checkpoint version in force at lesson time. */
    observedStateVersion?: number | null;
    /** Session-level fallback: dominant client input mode (captured, not
     *  inferred). Per-skill `perSkill[].inputMode` wins when given. */
    inputMode?: string | null;
    /** Session-level fallback: mean client response latency across graded
     *  steps, when captured. Per-skill `perSkill[].responseLatencyMs` wins. */
    responseLatencyMs?: number | null;
    /** Producing surface: web_lesson_shell | mobile_lesson_shell. */
    sourceSurface?: string;
    modelVersion?: string;
  },
): Promise<void> {
  const rows = [...args.perSkill.entries()].map(([skillId, s]) => ({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    lessonSessionId: args.lessonSessionId,
    subjectKey: canonicalSubjectKey(args.subject) ?? args.subject,
    skillId,
    standardCode: args.bridgeSkillIds.has(skillId) ? null : args.standardCode,
    targetGrade: args.targetGrade,
    supportLevel: args.scaffoldRung,
    // Captured, never fabricated: modality stays null (nothing captures it
    // yet); inputMode is the client-witnessed value.
    inputMode: s.inputMode ?? args.inputMode ?? null,
    attempted: s.n,
    correct: s.correct,
    hintsUsed: s.hints ?? 0,
    // Latency is a supportive signal only: recorded, never used to classify.
    responseLatencyMs: s.responseLatencyMs ?? args.responseLatencyMs ?? null,
    outcome: classifyMasteryOutcome({
      correct: s.correct,
      attempted: s.n,
      supports: s.supports,
      hints: s.hints,
      scaffoldRung: args.scaffoldRung,
      isBridgeSkill: args.bridgeSkillIds.has(skillId),
      accessibilityFallbackEvents: args.accessibilityFallbackEvents,
    }),
    confidence: Math.min(0.95, 0.4 + 0.1 * s.n),
    profileVersion: args.profileVersion ?? null,
    profileRevisionId: args.profileRevisionId ?? null,
    observedStateVersion: args.observedStateVersion ?? null,
    sourceSurface: args.sourceSurface ?? "lesson_shell",
    sourceService: "learning-svc",
    modelVersion: args.modelVersion ?? null,
  }));
  if (rows.length > 0) await db.insert(adaptiveMasteryEvidence).values(rows);
}

/** Close out the plan row at completion. */
export async function completeAdaptiveLessonPlan(
  db: DbLike,
  args: { lessonSessionId: string; scaffoldEnd: number },
): Promise<void> {
  const [row] = await db
    .select({
      id: adaptiveLessonPlans.id,
      learnerId: adaptiveLessonPlans.learnerId,
      tutorKey: adaptiveLessonPlans.tutorKey,
      foundationPlan: adaptiveLessonPlans.foundationPlan,
    })
    .from(adaptiveLessonPlans)
    .where(eq(adaptiveLessonPlans.lessonSessionId, args.lessonSessionId))
    .orderBy(desc(adaptiveLessonPlans.createdAt))
    .limit(1);
  if (!row) return;

  // abc-design §C: re-plan at completion — a prerequisite whose fresh
  // evidence meets its exit criterion drops out (status "met"). This runs
  // on the caller's transaction, so the status flip commits with the
  // completion claim rather than racing it.
  let foundationPlan = (row.foundationPlan ?? null) as FoundationPlan | null;
  if (foundationPlan && foundationPlan.prerequisites.some((p) => p.status === "active")) {
    const recent = await db
      .select({ masteryAfter: lessonSessions.masteryAfter, completedAt: lessonSessions.completedAt })
      .from(lessonSessions)
      .where(and(
        eq(lessonSessions.learnerId, row.learnerId),
        eq(lessonSessions.tutorSku, row.tutorKey),
        eq(lessonSessions.status, "COMPLETED"),
      ))
      .orderBy(desc(lessonSessions.completedAt))
      .limit(50);
    const evidence = deriveSkillEvidenceState(recent, { now: new Date() });
    foundationPlan = refreshFoundationStatuses(foundationPlan, evidence, new Date());
  }

  await db
    .update(adaptiveLessonPlans)
    .set({ scaffoldEnd: args.scaffoldEnd, completedAt: new Date(), foundationPlan })
    .where(and(eq(adaptiveLessonPlans.id, row.id)));
}
