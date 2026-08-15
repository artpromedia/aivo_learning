/**
 * Self-hosted model plane contracts (Workstreams A8/A9).
 *
 * Invariants enforced by shape:
 * - Every deployment binds an exact artifact digest to an exact scorecard;
 *   a scorecard records its evaluation data origin, and only `real` data can
 *   ever justify a production stage (invariant 19 — synthetic proves
 *   engineering behavior only).
 * - Application code never calls raw model runtimes: bindings expose a
 *   gateway route, not a runtime endpoint.
 * - Rollback is first-class: a binding always names its rollback target once
 *   it reaches canary or production.
 */

/* ---------------------------- Model family ---------------------------- */

export const AIVO_MODEL_FAMILY = [
  "aivo-educore",
  "aivo-embed",
  "aivo-rerank",
  "aivo-safety",
  "aivo-kt",
  "aivo-policy",
  "aivo-formative",
  "aivo-vision",
  "aivo-asr",
  "aivo-tts",
  // EduCore Production program: optional specialist ids. RESERVED (not in
  // PLANNED_MODEL_FAMILY_MEMBERS) — campaign creation refuses them until a
  // qualified specialist route is explicitly selected and the plan doc is
  // amended. Additive V1.x change (contract 1.3.0).
  "aivo-math",
  "aivo-code",
] as const;
export type AivoModelId = (typeof AIVO_MODEL_FAMILY)[number];

/* ------------------------- Deployment stages -------------------------- */

/** Promotion order is fixed: offline → shadow → staging → canary → production. */
export const DEPLOYMENT_STAGES = [
  "offline",
  "shadow",
  "staging",
  "canary",
  "production",
] as const;
export type DeploymentStage = (typeof DEPLOYMENT_STAGES)[number];

/* ----------------------------- Scorecard ------------------------------ */

export const EVALUATION_DATA_ORIGINS = ["real", "synthetic", "mixed"] as const;
export type EvaluationDataOrigin = (typeof EVALUATION_DATA_ORIGINS)[number];

/**
 * Reference to an immutable evaluation scorecard in the model registry.
 * `dataOrigin` must be `real` for any scorecard justifying canary or
 * production promotion; the schema layer enforces this on bindings.
 */
export interface ModelScorecardRef {
  scorecardId: string;
  modelId: AivoModelId;
  modelVersion: string;
  /** RFC3339 timestamp of the evaluation run. */
  evaluatedAt: string;
  dataOrigin: EvaluationDataOrigin;
  /** Dataset manifest ids the evaluation is reproducible from. */
  datasetManifestIds: string[];
}

/* ------------------------ Deployment binding -------------------------- */

export interface ModelDeploymentBinding {
  deploymentId: string;
  modelId: AivoModelId;
  modelVersion: string;
  /** Content digest of the signed model artifact, e.g. "sha256:…". */
  artifactDigest: string;
  stage: DeploymentStage;
  /** Exact scorecard justifying this stage. */
  scorecard: ModelScorecardRef;
  /**
   * Authenticated internal gateway route serving this deployment, e.g.
   * "model-serving-svc:/v1/generate/educore". Never a raw runtime address.
   */
  gatewayRoute: string;
  /** RFC3339 activation timestamp. */
  activatedAt: string;
  /**
   * Deployment id to roll back to. Required at canary/production — a
   * deployment that cannot be rolled back may not carry traffic.
   */
  rollbackDeploymentId?: string;
}
