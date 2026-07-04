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
 *   - mastered skills are skipped; a skill is eligible only when its
 *     prerequisites are mastered or sit BELOW the window (placement already
 *     vouches for material under the learner's delivery level);
 *   - recent skills are avoided so sessions rotate rather than repeat.
 *
 * Pure and deterministic; the route supplies mastery/recency from durable
 * session evidence.
 */
import {
  SEED_GRAPHS,
  topologicalSort,
  type Skill,
  type SkillGraph,
} from "@aivo/skill-graphs";
import {
  canonicalSubjectKey,
  gradeBandIndex,
  normalizeGradeBand,
  type GradeBand,
} from "@aivo/scoring";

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

/** All seed graphs whose subject canonicalises to the given subject's key. */
export function graphsForSubject(subject: string): SkillGraph[] {
  const key = canonicalSubjectKey(subject);
  if (!key) return [];
  return SEED_GRAPHS.filter((g) => canonicalSubjectKey(g.subject) === key);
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
}

export function pickNextSkill(input: PickNextSkillInput): NextSkillChoice | null {
  const graphs = graphsForSubject(input.subject);
  if (graphs.length === 0) return null;

  const floorBand = normalizeGradeBand(input.deliveryLevel);
  const ceilBand = normalizeGradeBand(input.gradeTarget);
  if (!floorBand || !ceilBand) return null;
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
  const prereqsSatisfied = (s: Skill) =>
    (s.prerequisites ?? []).every((pid: string) => {
      if (input.masteredSkillIds.has(pid)) return true;
      const p = byId.get(pid);
      if (!p) return true; // cross-graph ref — placement vouches
      const idx = bandIndexOf(p.gradeBand);
      return idx !== null && idx < floor;
    });

  let candidates = ordered.filter(
    (s) => inWindow(s) && !input.masteredSkillIds.has(s.id) && prereqsSatisfied(s),
  );

  // Nearest-band fallback: seed graphs are sparse (several subjects tag all
  // skills at a graph's lowest band), so a window can be empty. A learner
  // must still get the CLOSEST available material — foundations below the
  // window are always acceptable; above it, at most one band of overshoot.
  if (candidates.length === 0) {
    const eligible = ordered.filter((s) => {
      const idx = bandIndexOf(s.gradeBand);
      if (idx === null || input.masteredSkillIds.has(s.id) || !prereqsSatisfied(s)) return false;
      return idx < floor || idx === ceil + 1;
    });
    const distance = (s: Skill) => {
      const idx = bandIndexOf(s.gradeBand)!;
      // Below the window: closest-to-floor first. Above: heavily dispreferred.
      return idx < floor ? floor - idx : 100;
    };
    candidates = eligible.sort((a, b) => distance(a) - distance(b));
  }
  if (candidates.length === 0) return null;

  const recent = input.recentSkillIds ?? new Set<string>();
  const pick = candidates.find((s) => !recent.has(s.id)) ?? candidates[0]!;
  const graph = graphOf.get(pick.id);
  return {
    skillId: pick.id,
    title: pick.title,
    description: pick.description,
    gradeBand: pick.gradeBand,
    prerequisites: [...(pick.prerequisites ?? [])],
    frameworkRefs: (pick.frameworkRefs ?? []).map((r) => ({ framework: r.framework, code: r.code })),
    graphTitle: graph?.title ?? input.subject,
    graphFramework: graph?.framework ?? "AIVO",
  };
}
