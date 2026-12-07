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
  "aivo-image",
  "aivo-video",
  // Subject specialists (ADR 0023): served from scale-to-zero GPU endpoints,
  // same binding/receipt discipline as every other id.
  "aivo-math",
  "aivo-code",
  // Dual-model routing pools (ADR 0024): `aivo-tutor` is the default
  // tutoring pool, `aivo-reasoner` the advanced reasoning / multimodal /
  // assessment / verification pool. Each is served as an `approved_stock`
  // binding of a pinned upstream checkpoint; the two pools are deployed and
  // scaled independently and neither is ever co-located with the other.
  "aivo-tutor",
  "aivo-reasoner",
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

/**
 * Stages that carry learner traffic. A binding at one of these stages MUST be
 * justified by a `real`-data scorecard and MUST name a rollback target — the
 * same rule is encoded in Zod (schema.ts), in the generated JSON Schema
 * (allOf/if-then), in the Python twin (model-serving-svc contracts.py) and in
 * PostgreSQL (migration 0248); schemas/golden/binding-invariants.json is the
 * ONE corpus every layer must agree on.
 */
export const TRAFFIC_STAGES = ["canary", "production"] as const;
export type TrafficStage = (typeof TRAFFIC_STAGES)[number];

/* --------------------------- Gateway route ---------------------------- */

/**
 * Shape of a deployment's `gatewayRoute` (P2-GATEWAYROUTE-WEAK).
 *
 * `model-serving-svc:/v1/<segment>[/<segment>…]` — the SINGLE governed
 * inference boundary, addressed by service name and versioned route path.
 * This is a route, never an address: no scheme, no host:port, no IP, no
 * query, no `..` segment. A raw runtime endpoint (`http://10.0.0.5:8000`,
 * `vllm-educore.aivo.svc.cluster.local:8000`) or a second gateway
 * (`brain-svc:/v1/…`) cannot validate. The regex source is shared verbatim
 * with the JSON Schema `pattern`, the Python twin and the PostgreSQL CHECK
 * (parity-tested); `/` is written as `\/` because that is the ECMA-262
 * `RegExp.source` form the generated artifact carries.
 */
export const GATEWAY_ROUTE_PATTERN =
  "^model-serving-svc:\\/v1\\/[a-z0-9][a-z0-9._-]*(?:\\/[a-z0-9][a-z0-9._-]*)*$";
export const GATEWAY_ROUTE_MAX_LENGTH = 200;

/* ------------------------- Placeholder pins ---------------------------- */

/**
 * F02 — the repo's HOLD markers may never enter the registry. The all-zero
 * digest is the deliberate "no signed build exists yet" pin (twin of
 * `PLACEHOLDER_DIGEST` in infra/runpod/aivo_runpod/config.py and
 * `PLACEHOLDER_ARTIFACT_DIGEST` in model-serving-svc contracts.py): valid
 * hex, evidence of nothing. A `deploymentId` carrying PLACEHOLDER is minted
 * only by hand-editing a manifest — a real id comes from an ADR 0018
 * traffic-stage binding. Both are rejected in Zod (schema.ts), the generated
 * JSON Schema (json-schema-refinements.ts), the Python twin and the
 * PostgreSQL CHECKs (migration 0277), pinned to the shared golden corpus.
 * The pattern spells case-insensitivity with character classes because
 * draft-07 `pattern` has no flags and the ECMA validator rejects `(?i)`.
 */
export const PLACEHOLDER_ARTIFACT_DIGEST = "sha256:" + "0".repeat(64);
export const DEPLOYMENT_ID_PLACEHOLDER_PATTERN =
  "[Pp][Ll][Aa][Cc][Ee][Hh][Oo][Ll][Dd][Ee][Rr]";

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
   * "model-serving-svc:/v1/aivo-educore/invoke". Never a raw runtime
   * address — the shape is enforced by GATEWAY_ROUTE_PATTERN.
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
