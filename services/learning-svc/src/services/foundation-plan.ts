/**
 * Foundation plan rule `foundation-plan@v1` (abc-design §C).
 *
 * For each bridge prerequisite the planner estimates how many practice
 * sessions it will take to reach mastery, FROM the learner's own evidence:
 *   - no evidence for the prerequisite → seed range
 *     [sessionsPerPrerequisite, sessionsPerPrerequisite + 1];
 *   - evidence → gap = masteryThreshold - currentMastery, divided by the
 *     learner's observed median mastery gain per session (fallback
 *     defaultGainPerSession); estimate [max(1, est-1), est+1] clamped to
 *     maxSessionsPerPrerequisite.
 * Every prerequisite carries an exitCriterion — practice ends on MASTERY
 * ({masteryThreshold, minIndependentEvidence: 2}), never on a session count.
 * Met prerequisites are marked `met` and drop out of the session range.
 *
 * Pure module: no db, clock is an input. The district policy override is
 * resolved here too — district_settings.featureOverrides.foundationPlanning
 * (the existing per-tenant settings store), validated against bounds, with
 * the platform default in code when absent or invalid.
 */

export const FOUNDATION_PLAN_RULE_VERSION = "foundation-plan@v1" as const;

/** Exit is mastery-based — a count never graduates a prerequisite. */
export const FOUNDATION_MIN_INDEPENDENT_EVIDENCE = 2;

export interface FoundationPlanningPolicy {
  /** Sessions seeded for a prerequisite with no evidence (default 2). */
  sessionsPerPrerequisite: number;
  /** Fallback mastery gain per session (default 15). */
  defaultGainPerSession: number;
  /** Upper clamp per prerequisite (default 6). */
  maxSessionsPerPrerequisite: number;
}

export interface ResolvedFoundationPolicy extends FoundationPlanningPolicy {
  /** "platform@v1" for defaults; "district-settings@vN" for an override. */
  version: string;
  source: "platform_default" | "district_settings";
}

export const PLATFORM_FOUNDATION_POLICY: ResolvedFoundationPolicy = {
  version: "platform@v1",
  source: "platform_default",
  sessionsPerPrerequisite: 2,
  defaultGainPerSession: 15,
  maxSessionsPerPrerequisite: 6,
};

const BOUNDS = {
  sessionsPerPrerequisite: { min: 1, max: 10 },
  defaultGainPerSession: { min: 1, max: 50 },
  maxSessionsPerPrerequisite: { min: 1, max: 20 },
} as const;

function boundedInt(value: unknown, key: keyof typeof BOUNDS, fallback: number): number {
  const { min, max } = BOUNDS[key];
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value)) return fallback;
  // Out-of-range overrides are rejected to the platform default — a
  // malformed district value is never silently clamped into effect.
  return value >= min && value <= max ? value : fallback;
}

/**
 * Resolve the district's planning policy from its settings row's
 * `featureOverrides.foundationPlanning` object. Out-of-range or non-integer
 * fields fall back to the platform default for THAT field (never a thrown
 * error — a malformed override must not block a lesson).
 */
export function resolveFoundationPolicy(featureOverrides: unknown): ResolvedFoundationPolicy {
  const raw =
    featureOverrides && typeof featureOverrides === "object" && !Array.isArray(featureOverrides)
      ? (featureOverrides as Record<string, unknown>).foundationPlanning
      : undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return PLATFORM_FOUNDATION_POLICY;
  const o = raw as Record<string, unknown>;
  const version =
    typeof o.version === "number" && Number.isInteger(o.version) && o.version >= 1 ? o.version : 1;
  return {
    version: `district-settings@v${version}`,
    source: "district_settings",
    sessionsPerPrerequisite: boundedInt(
      o.sessionsPerPrerequisite,
      "sessionsPerPrerequisite",
      PLATFORM_FOUNDATION_POLICY.sessionsPerPrerequisite,
    ),
    defaultGainPerSession: boundedInt(
      o.defaultGainPerSession,
      "defaultGainPerSession",
      PLATFORM_FOUNDATION_POLICY.defaultGainPerSession,
    ),
    maxSessionsPerPrerequisite: boundedInt(
      o.maxSessionsPerPrerequisite,
      "maxSessionsPerPrerequisite",
      PLATFORM_FOUNDATION_POLICY.maxSessionsPerPrerequisite,
    ),
  };
}

/** Per-skill mastery evidence a prerequisite is evaluated against. */
export interface FoundationSkillEvidence {
  /** Most recent mastery score, 0–100. */
  latestScore: number;
  /** Total completed-session observations for the skill. */
  observations: number;
  /** Observations at or above the mastery threshold. */
  masteryObservations: number;
}

export interface FoundationExitCriterion {
  masteryThreshold: number;
  minIndependentEvidence: number;
}

export interface FoundationPlannedPrerequisite {
  skillId: string;
  estimateLow: number;
  estimateHigh: number;
  exitCriterion: FoundationExitCriterion;
  status: "active" | "met";
}

export interface FoundationPlan {
  ruleVersion: typeof FOUNDATION_PLAN_RULE_VERSION;
  policyVersion: string;
  prerequisites: FoundationPlannedPrerequisite[];
  computedAt: string;
}

/**
 * Median observed mastery gain per completed session across the skills
 * named by `focusSkillIds` when given (the "similar skills" of the rule),
 * else across every observed skill. Returns null when no skill has more
 * than one observation — the caller then uses policy.defaultGainPerSession.
 *
 * `sessionsMasteryAfter` is the completed-session list in ANY order; each
 * entry is a {skillId: score} masteryAfter map.
 */
export function medianSessionGain(
  sessionsMasteryAfter: readonly unknown[],
  focusSkillIds?: ReadonlySet<string>,
): number | null {
  const bySkill = new Map<string, Array<{ t: number; score: number }>>();
  for (const raw of sessionsMasteryAfter) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const t = (raw as { completedAt?: unknown }).completedAt;
    const when = t instanceof Date ? t.getTime() : Date.parse(String(t ?? ""));
    const mastery = (raw as { masteryAfter?: unknown }).masteryAfter ?? raw;
    if (!mastery || typeof mastery !== "object" || Array.isArray(mastery)) continue;
    for (const [skillId, v] of Object.entries(mastery as Record<string, unknown>)) {
      if (focusSkillIds && !focusSkillIds.has(skillId)) continue;
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      const list = bySkill.get(skillId) ?? [];
      list.push({ t: Number.isFinite(when) ? when : 0, score: Math.max(0, Math.min(100, v)) });
      bySkill.set(skillId, list);
    }
  }
  const gains: number[] = [];
  for (const series of bySkill.values()) {
    if (series.length < 2) continue;
    const ordered = [...series].sort((a, b) => a.t - b.t);
    for (let i = 1; i < ordered.length; i++) {
      const gain = ordered[i]!.score - ordered[i - 1]!.score;
      if (gain > 0) gains.push(gain);
    }
  }
  if (gains.length === 0) return null;
  gains.sort((a, b) => a - b);
  const mid = Math.floor(gains.length / 2);
  return gains.length % 2 === 1 ? gains[mid]! : (gains[mid - 1]! + gains[mid]!) / 2;
}

function meetsExitCriterion(evidence: FoundationSkillEvidence, criterion: FoundationExitCriterion): boolean {
  return evidence.latestScore >= criterion.masteryThreshold && evidence.masteryObservations >= criterion.minIndependentEvidence;
}

/**
 * Compute the foundation plan for the planner's prerequisite bridge. Pure:
 * all inputs are values. `masteryThreshold` comes from the shared
 * PROGRESSION_POLICY at the call site.
 */
export function computeFoundationPlan(input: {
  prerequisiteSkillIds: readonly string[];
  evidenceBySkill: ReadonlyMap<string, FoundationSkillEvidence>;
  /** Observed median mastery gain/session on similar skills; null → default. */
  medianGainPerSession: number | null;
  policy: ResolvedFoundationPolicy;
  masteryThreshold: number;
  now: Date;
}): FoundationPlan {
  const exitCriterion: FoundationExitCriterion = {
    masteryThreshold: input.masteryThreshold,
    minIndependentEvidence: FOUNDATION_MIN_INDEPENDENT_EVIDENCE,
  };
  const prerequisites: FoundationPlannedPrerequisite[] = input.prerequisiteSkillIds.map((skillId) => {
    const ev = input.evidenceBySkill.get(skillId);
    if (!ev || ev.observations === 0) {
      const seed = input.policy.sessionsPerPrerequisite;
      return {
        skillId,
        estimateLow: Math.min(seed, input.policy.maxSessionsPerPrerequisite),
        estimateHigh: Math.min(seed + 1, input.policy.maxSessionsPerPrerequisite),
        exitCriterion,
        status: "active" as const,
      };
    }
    if (meetsExitCriterion(ev, exitCriterion)) {
      // Already mastered under the exit rule — it drops out of the range.
      return { skillId, estimateLow: 0, estimateHigh: 0, exitCriterion, status: "met" as const };
    }
    const gap = Math.max(0, input.masteryThreshold - ev.latestScore);
    const gain = input.medianGainPerSession ?? input.policy.defaultGainPerSession;
    const est = Math.min(input.policy.maxSessionsPerPrerequisite, Math.ceil(gap / Math.max(1, gain)));
    return {
      skillId,
      estimateLow: Math.max(1, Math.min(est - 1, input.policy.maxSessionsPerPrerequisite)),
      estimateHigh: Math.min(est + 1, input.policy.maxSessionsPerPrerequisite),
      exitCriterion,
      status: "active" as const,
    };
  });
  return {
    ruleVersion: FOUNDATION_PLAN_RULE_VERSION,
    policyVersion: input.policy.version,
    prerequisites,
    computedAt: input.now.toISOString(),
  };
}

/**
 * Re-plan after a completed lesson session: met prerequisites drop out
 * (status "met"). Estimates for still-active prerequisites are recomputed
 * against the same rule so a learner ahead of pace sees the range shorten.
 */
export function refreshFoundationStatuses(
  plan: FoundationPlan,
  evidenceBySkill: ReadonlyMap<string, FoundationSkillEvidence>,
  now: Date,
): FoundationPlan {
  return {
    ...plan,
    computedAt: now.toISOString(),
    prerequisites: plan.prerequisites.map((p) => {
      if (p.status === "met") return p;
      const ev = evidenceBySkill.get(p.skillId);
      if (ev && meetsExitCriterion(ev, p.exitCriterion)) return { ...p, status: "met" as const };
      return p;
    }),
  };
}

/**
 * The server-derived bridge descriptor every surface renders:
 * "foundation" iff any ACTIVE prerequisite's estimateHigh exceeds one
 * session; plannedSessions is the {low,high} sum over active prerequisites
 * (met prerequisites contribute nothing). null plan → warmup, no count —
 * the legacy honest state.
 */
export function foundationBridgeDescriptor(
  plan: FoundationPlan | null | undefined,
): { kind: "warmup" | "foundation"; plannedSessions: { low: number; high: number } | null } {
  if (!plan) return { kind: "warmup", plannedSessions: null };
  const active = plan.prerequisites.filter((p) => p.status === "active");
  if (active.length === 0 || active.every((p) => p.estimateHigh <= 1)) {
    return { kind: "warmup", plannedSessions: null };
  }
  return {
    kind: "foundation",
    plannedSessions: {
      low: active.reduce((s, p) => s + p.estimateLow, 0),
      high: active.reduce((s, p) => s + p.estimateHigh, 0),
    },
  };
}
