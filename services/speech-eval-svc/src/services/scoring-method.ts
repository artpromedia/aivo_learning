/**
 * Scoring-method identity/version — surfaced in every evaluate response's
 * `provenance` and in the capabilities discovery endpoint so a caller never
 * has to guess (or assume) what grade of scoring produced a number.
 *
 * There is exactly one grade today: "degraded". No phoneme-level or acoustic
 * alignment scoring exists anywhere in this service (see scoreAgainstTarget
 * in routes/evaluate.ts) — a coarse token-set heuristic must never describe
 * itself as anything better than that.
 */
export type ScoringGrade = "degraded";

export interface ScoringMethod {
  id: string;
  version: string;
  grade: ScoringGrade;
  description: string;
}

/** The live-path scorer: token-set coverage over a real ASR transcript. */
export const LIVE_SCORING_METHOD: ScoringMethod = {
  id: "token-set-coverage-heuristic",
  version: "1.0.0",
  grade: "degraded",
  description:
    "Coarse token-set membership over an ASR transcript (a target word heard scores 95, missed scores 35; " +
    "fluency scales with word coverage). This is the engineering floor, not phoneme-level or acoustic " +
    "alignment scoring — see scoreAgainstTarget in routes/evaluate.ts.",
};

/** The dev/test-only mock scorer. Never reachable in production — see mode.ts. */
export const MOCK_SCORING_METHOD: ScoringMethod = {
  id: "deterministic-fnv1a-mock",
  version: "1.0.0",
  grade: "degraded",
  description:
    "Deterministic hash-derived placeholder scores for local development and tests only. " +
    "Never served in production (see boot-env.ts and index.ts start()).",
};
