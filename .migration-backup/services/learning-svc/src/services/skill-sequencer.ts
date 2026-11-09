/**
 * Skill-graph-driven lesson sequencing (Phase 3, G4).
 *
 * Before this, every tutor taught its ONE authored skill forever — the
 * validated prerequisite DAGs in @aivo/skill-graphs (every subject,
 * pre-K → 12) were never consulted by live sequencing. This module picks
 * the next skill to teach:
 *
 *   - topological (prerequisite-consistent) order over the subject's
 *     graphs, lowest grade band first;
 *   - windowed to [deliveryLevel .. gradeTarget] — the learner walks a real
 *     gap-closing path from their ability band toward their enrolled grade;
 *   - mastered skills are skipped; a skill is eligible only when each
 *     prerequisite is mastered or sits BELOW the window with no contrary
 *     evidence — a PROVISIONAL assumption (Child-Profile Adaptive Teaching
 *     pack A05), recorded as such in the decision and overturned by a
 *     recorded gap. A prerequisite id missing from the graph is UNRESOLVED,
 *     never satisfied;
 *   - recent skills are avoided so sessions rotate rather than repeat.
 *
 * Pure and deterministic; the route supplies mastery/recency from durable
 * session evidence.
 */
import {
  SERVING_GRAPHS,
  topologicalSort,
  type Skill,
  type SkillGraph,
} from "@aivo/skill-graphs";
import {
  canonicalSubjectKey,
  gradeBandIndex,
  normalizeGradeBand,
  umbrellaSubjectKeys,
  type GradeBand,
} from "@aivo/scoring";
import { getTemplatesForTutor, templateBindsSkill } from "@aivo/lesson-shell";

export interface NextSkillChoice {
  skillId: string;
  title: string;
  description?: string;
  gradeBand: string;
  /** Prerequisite skill ids from the graph (for the bridge planner). */
  prerequisites: string[];
  /** Standards anchors (e.g. CCSS-Math 4.NF.A.1) for the curriculum target. */
  frameworkRefs: Array<{ framework: string; code: string }>;
  /** Graph the skill came from — unit/framework labelling. */
  graphTitle: string;
  graphFramework: string;
}

/**
 * All seed graphs whose subject canonicalises to a key the given subject
 * spans. Umbrella tutor domains (Sage's "Reading & Writing", Compass's
 * "Executive Function & Life Skills") span both constituent curricula, so
 * sequencing walks the union of their graphs.
 */
export function graphsForSubject(subject: string): SkillGraph[] {
  const keys = umbrellaSubjectKeys(subject);
  if (keys.length === 0) return [];
  // SERVING_GRAPHS, not SEED_GRAPHS: draft graphs (unreviewed authoring
  // waves like K12-2) must never enter lesson selection — their K-8 span
  // otherwise sorts their skills ahead of every production graph's and
  // displaces template-bound picks (the coverage-matrix regression).
  return SERVING_GRAPHS.filter((g) => {
    const key = canonicalSubjectKey(g.subject);
    return key !== null && keys.includes(key);
  });
}

/** Band index for a skill's gradeBand; PRE_K floors to K (index 0). */
function bandIndexOf(band: string): number | null {
  const normalized = normalizeGradeBand(band === "PRE_K" ? "K" : band);
  return normalized ? gradeBandIndex(normalized) : null;
}

export interface PickNextSkillInput {
  subject: string;
  /** Ability band — the window floor. */
  deliveryLevel: string;
  /** Enrolled band — the window ceiling. */
  gradeTarget: string;
  /** Skills with durable mastery evidence (session masteryAfter ≥ threshold). */
  masteredSkillIds: ReadonlySet<string>;
  /** Recently-taught skills to rotate away from (soft constraint). */
  recentSkillIds?: ReadonlySet<string>;
  /**
   * Canonical-target focus (syllabus-sync WS3 rule D): skill ids the
   * published objective maps onto (objective skillRefs). Eligible candidates
   * matching by id or framework-ref code are preferred — the graph sequences
   * WITHIN the class target instead of picking an unrelated generic next
   * skill. No match → normal walk (the target itself is preserved upstream
   * by resolveCurriculumTarget; the walk then only supplies the bridge).
   */
  focusSkillIds?: ReadonlySet<string>;
  /** Validated standard codes of the canonical objective (same purpose). */
  focusStandardCodes?: ReadonlySet<string>;
  /**
   * A05: skills with credible evidence the learner LACKS them (regressed,
   * not demonstrated, a failed entry-check construct). A below-window
   * prerequisite in this set is NOT assumed satisfied.
   */
  gapSkillIds?: ReadonlySet<string>;
  /**
   * Authored-lesson preference (owner decision 2026-11-06, once the K12-2
   * graphs were promoted to reviewed and their K-8 skills began to sort
   * ahead of every production graph's). In the GENERIC walk only — no
   * published-objective focus and no prerequisite path toward one —
   * eligible candidates are ranked by this function (lower is better; null
   * = not preferred) and the best-ranked ones are picked first — see
   * authoredLessonPreference: 0 = an authored lesson of the serving tutor
   * teaches the skill itself, 1 = one teaches a direct prerequisite (a
   * bridge). It only reorders ELIGIBLE candidates: the window, prerequisite
   * and mastery rules are unchanged, a teacher's objective always wins, and
   * with nothing ranked the walk is exactly the unpreferred one. Lesson
   * planning and lesson readiness pass the same ranking so they agree on
   * the target.
   */
  preferSkill?: (skill: Skill) => number | null;
}

/** Version stamp persisted with every decision record. */
export const SEQUENCER_VERSION = "skill-sequencer/4" as const;

/**
 * The authored-lesson preference for one tutor, as a rank: 0 when one of
 * the tutor's authored lesson templates binds the skill itself (served as
 * the lesson's target), 1 when one binds a direct prerequisite (served as a
 * bridge — the planner's prerequisite walk bridges the nearest unmastered
 * prerequisites first), null otherwise. The binding test is
 * templateBindsSkill, the same predicate objective-first lesson selection
 * uses for target and bridge.
 */
export function authoredLessonPreference(tutorSlug: string): (skill: Skill) => number | null {
  const templates = getTemplatesForTutor(tutorSlug as never);
  const byId = new Map<string, Skill>();
  for (const g of SERVING_GRAPHS) for (const sk of g.skills) if (!byId.has(sk.id)) byId.set(sk.id, sk);
  const bindMemo = new Map<string, boolean>();
  const binds = (sk: Skill): boolean => {
    const known = bindMemo.get(sk.id);
    if (known !== undefined) return known;
    const ref = {
      id: sk.id,
      title: sk.title,
      gradeBand: sk.gradeBand,
      standardCode: sk.frameworkRefs?.[0]?.code ?? null,
    };
    const bound = templates.some((t) => templateBindsSkill(t, ref as never));
    bindMemo.set(sk.id, bound);
    return bound;
  };
  return (skill: Skill) => {
    if (binds(skill)) return 0;
    const bridged = (skill.prerequisites ?? []).some((pid) => {
      const prereq = byId.get(pid);
      return prereq !== undefined && binds(prereq);
    });
    return bridged ? 1 : null;
  };
}

/** How many evaluated candidates keep full detail in a decision record;
 *  beyond the cap only the counts survive (flagged as truncated). */
const CANDIDATE_DETAIL_CAP = 40;

/** One skill's evaluation inside a sequencing decision. */
export interface SkillCandidateEvaluation {
  skillId: string;
  title: string;
  gradeBand: string;
  graphFramework: string;
  eligible: boolean;
  /** True when eligibility came from the nearest-band fallback pass. */
  viaFallback: boolean;
  /** Stable machine reason codes (exclusion reasons or eligibility notes). */
  reasonCodes: string[];
}

/**
 * The complete, persistable record of one next-skill decision: every
 * candidate considered, why the excluded ones were excluded, which
 * constraints drove selection, and the selected skill (Workstream A7 —
 * decisions are data, not just their consequences).
 */
export interface SkillSequencerDecision {
  sequencerVersion: typeof SEQUENCER_VERSION;
  /** Every skill in the subject's ordered walk. */
  totalConsidered: number;
  /** Exclusions tallied by reason code — always complete, never truncated. */
  excludedCounts: Record<string, number>;
  /** Eligible candidates in selection order (detail capped, see flag). */
  candidates: SkillCandidateEvaluation[];
  candidateDetailTruncated: boolean;
  usedNearestBandFallback: boolean;
  selected: NextSkillChoice | null;
  selectionReasonCodes: string[];
  /**
   * BX06: how the canonical-target focus shaped the pick. Absent when no
   * focus was supplied.
   *   focus_matched     — an eligible skill IS the objective's skill (in
   *                       the window, or below it when the learner can do
   *                       it now — reason code canonical-target-below-window);
   *   prerequisite_path — the objective's skill is not yet reachable for
   *                       this learner, so the walk picked its NEAREST
   *                       eligible prerequisite (the bridge toward it);
   *   unmatched         — neither: the generic walk decided.
   */
  canonicalFocus?: {
    outcome: "focus_matched" | "prerequisite_path" | "unmatched";
    /** Graph skills the focus names (by id or framework code). */
    destinationSkillIds: string[];
    /** prerequisite_path: the destination the picked skill builds toward. */
    bridgeDestinationSkillId: string | null;
    /** prerequisite_path: hops from the picked skill up to that destination. */
    pathDistance: number | null;
  };
}

export function pickNextSkill(input: PickNextSkillInput): NextSkillChoice | null {
  return decideNextSkill(input).selected;
}

export function decideNextSkill(input: PickNextSkillInput): SkillSequencerDecision {
  const emptyDecision = (reason: string): SkillSequencerDecision => ({
    sequencerVersion: SEQUENCER_VERSION,
    totalConsidered: 0,
    excludedCounts: {},
    candidates: [],
    candidateDetailTruncated: false,
    usedNearestBandFallback: false,
    selected: null,
    selectionReasonCodes: [reason],
  });

  const graphs = graphsForSubject(input.subject);
  if (graphs.length === 0) return emptyDecision("no-graphs-for-subject");

  const floorBand = normalizeGradeBand(input.deliveryLevel);
  const ceilBand = normalizeGradeBand(input.gradeTarget);
  if (!floorBand || !ceilBand) return emptyDecision("window-unresolvable");
  const floor = gradeBandIndex(floorBand as GradeBand);
  const ceil = Math.max(floor, gradeBandIndex(ceilBand as GradeBand));

  // Prerequisite-consistent order across the subject's graphs, lowest band
  // first so the walk climbs from the delivery level toward the grade.
  const graphOf = new Map<string, SkillGraph>();
  const ordered: Skill[] = graphs
    .map((g) => ({ g, min: Math.min(...g.skills.map((s) => bandIndexOf(s.gradeBand) ?? 99)) }))
    .sort((a, b) => a.min - b.min)
    .flatMap(({ g }) => {
      let skills: Skill[];
      try {
        skills = topologicalSort(g);
      } catch {
        skills = [...g.skills]; // a cyclic seed must not break lesson prep
      }
      for (const s of skills) graphOf.set(s.id, g);
      return skills;
    });

  const byId = new Map(ordered.map((s) => [s.id, s]));
  const inWindow = (s: Skill) => {
    const idx = bandIndexOf(s.gradeBand);
    return idx !== null && idx >= floor && idx <= ceil;
  };
  const gaps = input.gapSkillIds ?? new Set<string>();
  type PrereqStatus = "met" | "assumed_provisional" | "gap" | "unresolved" | "unmet";
  const prereqStatus = (pid: string): PrereqStatus => {
    if (input.masteredSkillIds.has(pid)) return "met";
    const p = byId.get(pid);
    // A05: a reference the graph cannot resolve is NOT satisfied.
    if (!p) return "unresolved";
    if (gaps.has(pid)) return "gap";
    const idx = bandIndexOf(p.gradeBand);
    // Below the window with no contrary evidence: a provisional assumption
    // from placement — eligibility only, never mastery.
    return idx !== null && idx < floor ? "assumed_provisional" : "unmet";
  };
  const prereqsSatisfied = (s: Skill) =>
    (s.prerequisites ?? []).every((pid: string) => {
      const st = prereqStatus(pid);
      return st === "met" || st === "assumed_provisional";
    });
  /** Why a skill's prerequisites block it (most specific first). */
  const prereqBlockReason = (s: Skill): string => {
    const statuses = (s.prerequisites ?? []).map(prereqStatus);
    if (statuses.includes("unresolved")) return "prerequisite-unresolved";
    if (statuses.includes("gap")) return "prerequisite-gap-evidence";
    return "prerequisite-not-met";
  };

  // One evaluation pass over the ordered walk: every exclusion gets a
  // reason code, so "why wasn't X chosen" is answerable from the record.
  const excludedCounts: Record<string, number> = {};
  const exclude = (reason: string) => {
    excludedCounts[reason] = (excludedCounts[reason] ?? 0) + 1;
  };
  const exclusionReason = (s: Skill): string | null => {
    const idx = bandIndexOf(s.gradeBand);
    if (idx === null) return "unresolvable-grade-band";
    if (input.masteredSkillIds.has(s.id)) return "already-mastered";
    if (!prereqsSatisfied(s)) return prereqBlockReason(s);
    if (!inWindow(s)) return "out-of-window";
    return null;
  };

  let candidates = ordered.filter((s) => {
    const reason = exclusionReason(s);
    if (reason !== null && reason !== "out-of-window") exclude(reason);
    return reason === null;
  });

  // Nearest-band fallback: seed graphs are sparse (several subjects tag all
  // skills at a graph's lowest band), so a window can be empty. A learner
  // must still get the CLOSEST available material — foundations below the
  // window are always acceptable; above it, at most one band of overshoot.
  let usedNearestBandFallback = false;
  if (candidates.length === 0) {
    usedNearestBandFallback = true;
    const eligible = ordered.filter((s) => {
      const idx = bandIndexOf(s.gradeBand);
      if (idx === null || input.masteredSkillIds.has(s.id) || !prereqsSatisfied(s)) return false;
      if (idx < floor || idx === ceil + 1) return true;
      exclude("outside-fallback-window");
      return false;
    });
    const distance = (s: Skill) => {
      const idx = bandIndexOf(s.gradeBand)!;
      // Below the window: closest-to-floor first. Above: heavily dispreferred.
      return idx < floor ? floor - idx : 100;
    };
    candidates = eligible.sort((a, b) => distance(a) - distance(b));
  } else {
    // Window candidates exist; out-of-window skills tally as excluded.
    for (const s of ordered) {
      if (exclusionReason(s) === "out-of-window") exclude("out-of-window");
    }
  }

  const evaluations: SkillCandidateEvaluation[] = candidates
    .slice(0, CANDIDATE_DETAIL_CAP)
    .map((s) => ({
      skillId: s.id,
      title: s.title,
      gradeBand: s.gradeBand,
      graphFramework: graphOf.get(s.id)?.framework ?? "AIVO",
      eligible: true,
      viaFallback: usedNearestBandFallback,
      reasonCodes: [
        ...(usedNearestBandFallback
          ? [bandIndexOf(s.gradeBand)! < floor ? "nearest-band-below-window" : "nearest-band-overshoot"]
          : ["in-window"]),
        // The provisional assumption stays visible on the record.
        ...((s.prerequisites ?? []).some((pid) => prereqStatus(pid) === "assumed_provisional")
          ? ["prerequisite-assumed-provisional"]
          : []),
      ],
    }));

  const base: Omit<SkillSequencerDecision, "selected" | "selectionReasonCodes"> = {
    sequencerVersion: SEQUENCER_VERSION,
    totalConsidered: ordered.length,
    excludedCounts,
    candidates: evaluations,
    candidateDetailTruncated: candidates.length > CANDIDATE_DETAIL_CAP,
    usedNearestBandFallback,
  };

  if (candidates.length === 0) {
    return { ...base, selected: null, selectionReasonCodes: ["no-eligible-skill"] };
  }

  const recent = input.recentSkillIds ?? new Set<string>();
  // Canonical-target focus: candidates mapped to the published objective
  // (by skill id or framework-ref code) outrank the generic walk order.
  const focusIds = input.focusSkillIds ?? new Set<string>();
  const focusCodes = input.focusStandardCodes ?? new Set<string>();
  const matchesFocus = (s: Skill) =>
    focusIds.has(s.id) || (s.frameworkRefs ?? []).some((r) => focusCodes.has(r.code));
  const hasFocus = focusIds.size > 0 || focusCodes.size > 0;
  const destinations = hasFocus ? ordered.filter(matchesFocus) : [];
  let focusCandidates = hasFocus ? candidates.filter(matchesFocus) : [];
  // BX06: an objective BELOW the learner's window (a review week: a grade-4
  // class revisiting a grade-3 skill) that the learner can do now —
  // unmastered, prerequisites satisfied — is taught directly. Same rule as
  // the nearest-band fallback: foundations below the window are always
  // acceptable. It is the objective itself (focus_matched), never one of
  // its prerequisites dressed up as a bridge toward it.
  let focusBelowWindow = false;
  if (hasFocus && focusCandidates.length === 0) {
    focusCandidates = destinations.filter((s) => {
      const idx = bandIndexOf(s.gradeBand);
      return idx !== null && idx < floor && !input.masteredSkillIds.has(s.id) && prereqsSatisfied(s);
    });
    focusBelowWindow = focusCandidates.length > 0;
  }

  // BX06: the objective's skill exists but is not yet eligible for THIS
  // learner (its prerequisites sit inside their window, unmastered). The
  // walk then picks the objective's NEAREST eligible prerequisite — the
  // bridge toward it on the child's own path — instead of an unrelated
  // generic next skill. Mastered destinations are not bridged toward.
  let pathPool: Skill[] = [];
  const pathDistance = new Map<string, { distance: number; destination: string }>();
  if (hasFocus && focusCandidates.length === 0) {
    const queue: Array<{ id: string; distance: number; destination: string }> = destinations
      .filter((d) => !input.masteredSkillIds.has(d.id))
      .map((d) => ({ id: d.id, distance: 0, destination: d.id }));
    const seen = new Set(queue.map((q) => q.id));
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const pid of byId.get(cur.id)?.prerequisites ?? []) {
        if (seen.has(pid) || !byId.has(pid)) continue;
        seen.add(pid);
        pathDistance.set(pid, { distance: cur.distance + 1, destination: cur.destination });
        queue.push({ id: pid, distance: cur.distance + 1, destination: cur.destination });
      }
    }
    pathPool = candidates.filter((s) => pathDistance.has(s.id));
    if (pathPool.length === 0) {
      // Foundations below the window are always acceptable (same rule as
      // the nearest-band fallback): a prerequisite the learner can do now.
      pathPool = ordered.filter((s) => {
        const idx = bandIndexOf(s.gradeBand);
        return (
          pathDistance.has(s.id) &&
          idx !== null &&
          idx < floor &&
          !input.masteredSkillIds.has(s.id) &&
          prereqsSatisfied(s)
        );
      });
    }
    // Nearest to the objective first; walk order breaks ties (stable sort).
    pathPool = [...pathPool].sort(
      (a, b) => pathDistance.get(a.id)!.distance - pathDistance.get(b.id)!.distance,
    );
  }

  // Authored-lesson preference: generic walk only (see PickNextSkillInput).
  const preferSkill = input.preferSkill;
  const ranks = preferSkill ? candidates.map((s) => preferSkill(s)) : [];
  const ranked = ranks.filter((r): r is number => r !== null);
  const bestRank = ranked.length > 0 ? Math.min(...ranked) : null;
  const preferred = bestRank === null ? [] : candidates.filter((_, i) => ranks[i] === bestRank);
  const walkPool = preferred.length > 0 ? preferred : candidates;
  const usesWalk = focusCandidates.length === 0 && pathPool.length === 0;
  const pool = focusCandidates.length > 0 ? focusCandidates : pathPool.length > 0 ? pathPool : walkPool;
  const firstNonRecent = pool.find((s) => !recent.has(s.id));
  const pick = firstNonRecent ?? pool[0]!;
  const onPath = focusCandidates.length === 0 && pathPool.length > 0 ? pathDistance.get(pick.id) ?? null : null;
  const selectionReasonCodes = [
    ...(focusCandidates.length > 0
      ? ["canonical-target-focus", ...(focusBelowWindow ? ["canonical-target-below-window"] : [])]
      : onPath
        ? ["canonical-target-prerequisite-path"]
        : hasFocus
          ? ["canonical-focus-unmatched"]
          : []),
    usedNearestBandFallback ? "nearest-band-fallback" : "topological-order-first-eligible",
    ...(usesWalk && preferred.length > 0 && preferred.length < candidates.length ? ["authored-lesson-preferred"] : []),
    ...(firstNonRecent && firstNonRecent !== pool[0] ? ["recency-rotated"] : []),
    ...(firstNonRecent === undefined ? ["recency-unavoidable"] : []),
  ];

  const graph = graphOf.get(pick.id);
  const selected: NextSkillChoice = {
    skillId: pick.id,
    title: pick.title,
    description: pick.description,
    gradeBand: pick.gradeBand,
    prerequisites: [...(pick.prerequisites ?? [])],
    frameworkRefs: (pick.frameworkRefs ?? []).map((r) => ({ framework: r.framework, code: r.code })),
    graphTitle: graph?.title ?? input.subject,
    graphFramework: graph?.framework ?? "AIVO",
  };
  const canonicalFocus: SkillSequencerDecision["canonicalFocus"] = hasFocus
    ? {
        outcome: focusCandidates.length > 0 ? "focus_matched" : onPath ? "prerequisite_path" : "unmatched",
        destinationSkillIds: destinations.map((d) => d.id),
        bridgeDestinationSkillId: onPath?.destination ?? null,
        pathDistance: onPath?.distance ?? null,
      }
    : undefined;
  return { ...base, selected, selectionReasonCodes, ...(canonicalFocus ? { canonicalFocus } : {}) };
}
