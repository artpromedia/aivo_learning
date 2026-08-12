/**
 * Shadow-first learned ranker (Workstream A7, GL-A7-5).
 *
 * The deterministic sequencer is the charter's PRODUCTION FLOOR and stays
 * the only thing that picks a skill. This module ranks the same candidate
 * set in SHADOW: it computes what a learned ranker would have chosen,
 * records the agreement, and serves nothing. A shadow ranker earns
 * promotion by accumulating measured agreement/disagreement against real
 * outcomes (adaptive_policy_outcomes, GL-A7-3) — never by assertion.
 *
 * Honesty rules this obeys:
 *  - the shadow NEVER changes the served decision (no code path lets it);
 *  - weights are a documented HEURISTIC prior, not a trained model, and
 *    say so via RANKER_VERSION — nothing here claims to be learned yet;
 *  - a shadow failure is invisible to the learner and to the decision;
 *  - with no usable features the shadow abstains rather than inventing a
 *    ranking (an abstention is recorded as such, not as agreement).
 */

/** Bump on ANY change to the feature set or weights. */
export const RANKER_VERSION = "shadow-ranker-heuristic/1.0.0";

/**
 * A trained aivo-policy ranker artifact (ml/aivo_ml/policy — MTO Phase 9),
 * injected via AIVO_POLICY_RANKER_WEIGHTS_JSON. SHADOW-ONLY like the
 * heuristic it replaces: nothing here can touch a served decision, and
 * the deterministic planner remains the only decision-maker.
 */
export interface TrainedRankerArtifact {
  kind: "aivo-policy-linear-ranker";
  version: string;
  weights: Record<string, number>;
  featureNames: string[];
}

/** The trained artifact's feature vocabulary — must match the Python
 *  ALLOWED_FEATURES allowlist (aivo_ml/policy/dataset.py). */
const TRAINED_FEATURE_NAMES = new Set([
  "mastery",
  "informativeness",
  "recency",
  "fallback",
  "barriers",
]);

/**
 * Load the trained ranker from the environment, or null to stay on the
 * heuristic prior. Fail-SAFE on every ambiguity: kill switch off, unset,
 * unparseable, wrong kind, or any feature outside the allowlist all mean
 * "heuristic", never a partial trust of unknown weights.
 * Kill switch: AIVO_POLICY_RANKER=off.
 */
export function loadTrainedRanker(
  env: Record<string, string | undefined> = process.env,
): TrainedRankerArtifact | null {
  if ((env.AIVO_POLICY_RANKER ?? "").trim().toLowerCase() === "off") return null;
  const raw = env.AIVO_POLICY_RANKER_WEIGHTS_JSON;
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TrainedRankerArtifact>;
    if (parsed.kind !== "aivo-policy-linear-ranker") return null;
    if (typeof parsed.version !== "string" || !parsed.version) return null;
    if (typeof parsed.weights !== "object" || parsed.weights === null) return null;
    for (const [name, value] of Object.entries(parsed.weights)) {
      if (!TRAINED_FEATURE_NAMES.has(name) || typeof value !== "number" || !Number.isFinite(value)) {
        return null;
      }
    }
    return {
      kind: parsed.kind,
      version: parsed.version,
      weights: { ...parsed.weights },
      featureNames: Array.isArray(parsed.featureNames) ? [...parsed.featureNames] : [],
    };
  } catch {
    return null;
  }
}

/** The candidate fields the ranker scores. Deliberately a narrow view of
 *  SkillCandidateEvaluation so the ranker cannot reach into decision state. */
export interface RankableCandidate {
  skillId: string;
  gradeBand: string;
  eligible: boolean;
  viaFallback: boolean;
  reasonCodes: string[];
}

export interface ShadowRankingFeatures {
  /** Skills served recently — repetition is penalized. */
  recentSkillIds?: ReadonlySet<string>;
  /** Per-skill mastery probability, when known. */
  masteryBySkill?: ReadonlyMap<string, number>;
  /** Per-skill count of access barriers recorded (never an ability signal —
   *  a barrier-heavy skill is DEPRIORITIZED so the learner is not walked
   *  back into an unresolved access problem). */
  barrierCountBySkill?: ReadonlyMap<string, number>;
}

export interface ShadowScore {
  skillId: string;
  score: number;
  /** Per-feature contributions, so a ranking is always explainable. */
  components: Record<string, number>;
}

export interface ShadowRankingResult {
  /** The heuristic literal, or a trained artifact's version string. */
  rankerVersion: string;
  /** Highest-scoring candidate; null when the ranker abstained. */
  shadowSelected: string | null;
  /** True when the shadow would have picked what production picked. */
  agreesWithProduction: boolean | null;
  /** Why the ranker abstained, when it did. */
  abstainReason: string | null;
  scores: ShadowScore[];
}

/**
 * Heuristic weights. Documented as a PRIOR, not a fit: no outcome data has
 * trained these. They exist so the shadow produces a real, explainable
 * ranking to measure against, which is the prerequisite for training one.
 */
const WEIGHTS = {
  /** Mastery near 0.5 is the most informative place to teach. */
  informativeness: 1.0,
  /** A recently-served skill is a weaker choice. */
  recencyPenalty: -0.6,
  /** Fallback eligibility is a weaker signal than in-window eligibility. */
  fallbackPenalty: -0.35,
  /** Each recorded access barrier deprioritizes the skill. */
  barrierPenalty: -0.25,
} as const;

/** Peak at p=0.5, zero at 0 and 1 — the classic information heuristic. */
function informativeness(pMastery: number): number {
  const p = Math.min(1, Math.max(0, pMastery));
  return 4 * p * (1 - p);
}

/** The raw feature vector a TRAINED ranker scores — the exact vocabulary
 *  the trainer saw (aivo_ml/policy/dataset.py ALLOWED_FEATURES). */
function trainedFeatureVector(
  candidate: RankableCandidate,
  features: ShadowRankingFeatures,
): Record<string, number> {
  const mastery = features.masteryBySkill?.get(candidate.skillId);
  return {
    mastery: mastery ?? 0,
    // Unmeasured mastery contributes NOTHING (same honesty rule as the
    // heuristic): both mastery-derived features stay 0.
    informativeness: mastery === undefined ? 0 : informativeness(mastery),
    recency: features.recentSkillIds?.has(candidate.skillId) ? 1 : 0,
    fallback: candidate.viaFallback ? 1 : 0,
    barriers: features.barrierCountBySkill?.get(candidate.skillId) ?? 0,
  };
}

function scoreCandidateTrained(
  candidate: RankableCandidate,
  features: ShadowRankingFeatures,
  artifact: TrainedRankerArtifact,
): ShadowScore {
  const vector = trainedFeatureVector(candidate, features);
  const components: Record<string, number> = {};
  for (const [name, value] of Object.entries(vector)) {
    components[name] = (artifact.weights[name] ?? 0) * value;
  }
  const score = Object.values(components).reduce((sum, v) => sum + v, 0);
  return { skillId: candidate.skillId, score: Math.round(score * 10000) / 10000, components };
}

function scoreCandidate(
  candidate: RankableCandidate,
  features: ShadowRankingFeatures,
): ShadowScore {
  const components: Record<string, number> = {};

  const mastery = features.masteryBySkill?.get(candidate.skillId);
  // No mastery evidence: the informativeness term contributes NOTHING rather
  // than a guessed prior — an unmeasured skill is not scored as if measured.
  components.informativeness =
    mastery === undefined ? 0 : WEIGHTS.informativeness * informativeness(mastery);

  components.recency = features.recentSkillIds?.has(candidate.skillId)
    ? WEIGHTS.recencyPenalty
    : 0;

  components.fallback = candidate.viaFallback ? WEIGHTS.fallbackPenalty : 0;

  const barriers = features.barrierCountBySkill?.get(candidate.skillId) ?? 0;
  components.barriers = barriers > 0 ? WEIGHTS.barrierPenalty * barriers : 0;

  const score = Object.values(components).reduce((sum, v) => sum + v, 0);
  return { skillId: candidate.skillId, score: Math.round(score * 10000) / 10000, components };
}

/**
 * Rank candidates in shadow. `productionSelected` is the skill the
 * deterministic sequencer actually chose — used ONLY to record agreement.
 *
 * Abstains (shadowSelected null, agreement null) when there are no eligible
 * candidates, or when NO candidate has any usable feature signal: ranking on
 * an all-zero score vector would be an arbitrary tiebreak dressed up as a
 * recommendation.
 */
export function rankInShadow(
  candidates: readonly RankableCandidate[],
  productionSelected: string | null,
  features: ShadowRankingFeatures = {},
): ShadowRankingResult {
  // A trained aivo-policy artifact scores when injected (still SHADOW:
  // nothing below serves); the documented heuristic prior otherwise.
  const trained = loadTrainedRanker();
  const rankerVersion = trained?.version ?? RANKER_VERSION;

  const eligible = candidates.filter((c) => c.eligible);
  if (eligible.length === 0) {
    return {
      rankerVersion,
      shadowSelected: null,
      agreesWithProduction: null,
      abstainReason: "no-eligible-candidates",
      scores: [],
    };
  }

  const scores = eligible.map((c) =>
    trained ? scoreCandidateTrained(c, features, trained) : scoreCandidate(c, features),
  );
  const anySignal = scores.some((s) => Object.values(s.components).some((v) => v !== 0));
  if (!anySignal) {
    return {
      rankerVersion,
      shadowSelected: null,
      agreesWithProduction: null,
      abstainReason: "no-usable-features",
      scores,
    };
  }

  // Deterministic ordering: score desc, skillId asc as the stable tiebreak.
  const ranked = [...scores].sort(
    (a, b) => b.score - a.score || a.skillId.localeCompare(b.skillId),
  );
  const shadowSelected = ranked[0]!.skillId;
  return {
    rankerVersion,
    shadowSelected,
    agreesWithProduction:
      productionSelected === null ? null : shadowSelected === productionSelected,
    abstainReason: null,
    scores: ranked,
  };
}

/**
 * Shadow evaluation for the decision record: a compact, PII-free summary
 * safe to persist alongside a decision. Carries no learner identifiers —
 * only skill ids, the ranker version and the agreement fact.
 */
export function shadowEvaluationSummary(result: ShadowRankingResult): {
  rankerVersion: string;
  shadowSelected: string | null;
  agreesWithProduction: boolean | null;
  abstainReason: string | null;
  topScores: Array<{ skillId: string; score: number }>;
} {
  return {
    rankerVersion: result.rankerVersion,
    shadowSelected: result.shadowSelected,
    agreesWithProduction: result.agreesWithProduction,
    abstainReason: result.abstainReason,
    topScores: result.scores.slice(0, 5).map((s) => ({ skillId: s.skillId, score: s.score })),
  };
}
