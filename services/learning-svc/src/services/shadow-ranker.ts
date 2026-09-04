/**
 * Shadow-first learned ranker (Workstream A7, GL-A7-5; CC-33 artifact seam).
 *
 * The deterministic sequencer is the charter's PRODUCTION FLOOR and stays
 * the only thing that picks a skill. This module ranks the same candidate
 * set in SHADOW: it computes what a learned ranker would have chosen,
 * records the agreement, and serves nothing. A shadow ranker earns
 * promotion by accumulating measured agreement/disagreement against real
 * outcomes (adaptive_policy_outcomes, GL-A7-3) — never by assertion.
 *
 * Honesty rules this obeys:
 *  - the shadow NEVER changes the served decision (no code path lets it:
 *    this module imports nothing from the planner, the sequencer or the
 *    database, and nothing in the decision path imports it — the
 *    architecture test pins both directions);
 *  - weights are a documented HEURISTIC prior, not a trained model, and
 *    say so via RANKER_VERSION — nothing here claims to be learned yet;
 *  - a shadow failure is invisible to the learner and to the decision;
 *  - with no usable features the shadow abstains rather than inventing a
 *    ranking (an abstention is recorded as such, not as agreement).
 *
 * CC-33 — the VERSIONED `aivo-policy` artifact (ml/aivo_ml/policy/artifact.py
 * `shadow-export.json`) is consumed here and ONLY here, under these rules:
 *  - kill switch `AIVO_POLICY_RANKER=off` → the heuristic prior, always;
 *  - the export is a canonical-JSON payload STRING plus its SHA-256; the
 *    seam hashes the exact bytes, compares them with the document's own
 *    digest AND with the operator's pin `AIVO_POLICY_RANKER_ARTIFACT_SHA256`
 *    (taken from the signed bundle / ladder binding) — no pin, no load;
 *  - the payload must declare `shadowOnly: true` / `executes: false`, the
 *    exact feature-schema version this file speaks, the exact feature
 *    order, finite parameters of a known model type, the planner versions
 *    it was trained against, when it was trained and its maximum age; a
 *    stale artifact, a foreign schema, an unsupported planner version, an
 *    identifier-bearing payload or any malformed field is REFUSED and the
 *    seam falls back to the heuristic with a closed-vocabulary reason;
 *  - the learned ranking is returned as a SHADOW result and a PII-free
 *    counterfactual log record; no export of this module hands a chosen
 *    skill to anything that delivers a lesson;
 *  - the MTO Phase 9 injection `AIVO_POLICY_RANKER_WEIGHTS_JSON` (unsigned,
 *    unpinned, unversioned weights straight from the environment) is
 *    RETIRED: the variable is ignored and the only learned route into the
 *    shadow log is the content-addressed export above.
 *
 * Call-site truth (CC-33 review F10, HOLD): NO production module calls
 * `rankInShadow` / `shadowRankingLogRecord` / `shadowModelEstimateInsert`
 * today, and no writer inserts `aivo-policy` rows into
 * `shadow_model_estimates`. Wiring is an additive, non-decision-path hook
 * (an after-commit / outbox job owned by the learning-svc planner team) that
 * needs its own approval; until then the seam is exercised only by its
 * tests and by the Python replay (`train_policy.py shadow-replay`). The
 * architecture test pins this zero-caller state so the claim stays honest.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** Bump on ANY change to the feature set or weights. */
export const RANKER_VERSION = "shadow-ranker-heuristic/1.0.0";

/**
 * The trained artifact's feature contract — byte-identical to
 * ml/src/aivo_ml/policy/features.py (`FEATURE_SCHEMA_VERSION`,
 * `FEATURE_ORDER`); a parity test on the Python side reads this file.
 * `barriers` is BINARY by contract (CC-21 F4): a barrier COUNT is a
 * disability proxy and never reaches a trained model.
 */
export const FEATURE_SCHEMA_VERSION = "aivo-policy-features/2.0.0";
export const FEATURE_ORDER = [
  "barriers",
  "fallback",
  "informativeness",
  "mastery",
  "recency",
] as const;
export type FeatureName = (typeof FEATURE_ORDER)[number];

/** Environment contract (names only; values are operator configuration). */
export const KILL_SWITCH_ENV = "AIVO_POLICY_RANKER";
export const ARTIFACT_PATH_ENV = "AIVO_POLICY_RANKER_ARTIFACT_PATH";
export const ARTIFACT_JSON_ENV = "AIVO_POLICY_RANKER_ARTIFACT_JSON";
export const ARTIFACT_SHA256_ENV = "AIVO_POLICY_RANKER_ARTIFACT_SHA256";
/**
 * RETIRED (CC-33 review F13): the MTO Phase 9 linear-weights injection. The
 * name is kept ONLY so tests can assert that a value under it is ignored;
 * nothing reads it for scoring.
 */
export const RETIRED_LEGACY_WEIGHTS_ENV = "AIVO_POLICY_RANKER_WEIGHTS_JSON";

export const SHADOW_EXPORT_KIND = "aivo-policy-shadow-ranker/1";
export const SHADOW_PAYLOAD_KIND = "aivo-policy-shadow-ranker";
export const POLICY_MODEL_ID = "aivo-policy";
export const SERVED_BY = "deterministic";

/** Why the seam refused an artifact and stayed on the heuristic (closed). */
export const ARTIFACT_REFUSAL_REASONS = [
  "kill-switch-off",
  "artifact-not-configured",
  "artifact-sha-pin-missing",
  "artifact-unreadable",
  "artifact-kind-unknown",
  "artifact-payload-missing",
  "artifact-sha256-mismatch",
  "artifact-sha-pin-mismatch",
  "artifact-payload-unparseable",
  "artifact-not-shadow-only",
  "artifact-model-id-mismatch",
  "artifact-feature-schema-stale",
  "artifact-feature-order-mismatch",
  "artifact-model-type-unknown",
  "artifact-model-malformed",
  "artifact-planner-versions-empty",
  "artifact-stale",
  "artifact-forbidden-key",
  "artifact-version-missing",
] as const;
export type ArtifactRefusalReason = (typeof ARTIFACT_REFUSAL_REASONS)[number];

/** Per-decision reason codes on the shadow log record (closed; byte-identical
 *  to ml/src/aivo_ml/policy/artifact.py `REPLAY_REASON_CODES`). */
export const SHADOW_REASON_CODES = [
  "kill-switch-off",
  "artifact-stale",
  "planner-version-unsupported",
  "planner-version-unknown",
  "no-eligible-candidates",
  "no-usable-features",
  "feature-refused",
  "shadow-error",
  "agrees-with-planner",
  "disagrees-with-planner",
  "planner-choice-unranked",
  "propensity-missing",
] as const;
export type ShadowReasonCode = (typeof SHADOW_REASON_CODES)[number];

/** Keys that may never appear in a payload or a log record (identifiers,
 *  free text) — byte-identical to the Python `FORBIDDEN_PAYLOAD_KEYS`. */
export const FORBIDDEN_KEYS = new Set([
  "learnerId",
  "learner_id",
  "learnerKey",
  "tenantId",
  "tenant_id",
  "tenantKey",
  "studentId",
  "userId",
  "sessionId",
  "decisionId",
  "email",
  "name",
  "title",
  "text",
  "notes",
  "events",
  "records",
]);

/** The kill switch: `AIVO_POLICY_RANKER=off` disables every learned ranker. */
export function shadowEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return (env[KILL_SWITCH_ENV] ?? "").trim().toLowerCase() !== "off";
}

/* ───────────────────────── versioned artifact (CC-33) ───────────────────────── */

export interface LinearShadowModel {
  type: "linear";
  modelName: string;
  weights: number[];
  bias: number;
  temperature: number;
}

export interface MlpShadowModel {
  type: "mlp";
  modelName: string;
  activation: "tanh";
  hiddenWeights: number[][];
  hiddenBias: number[];
  outputWeights: number[];
  outputBias: number;
}

export type ShadowModel = LinearShadowModel | MlpShadowModel;

/** The verified payload of a `shadow-export.json` (immutable once loaded). */
export interface ShadowArtifact {
  kind: typeof SHADOW_PAYLOAD_KIND;
  version: string;
  modelId: typeof POLICY_MODEL_ID;
  modelsDigest: string;
  featureSchemaVersion: typeof FEATURE_SCHEMA_VERSION;
  featureNames: readonly FeatureName[];
  model: ShadowModel;
  plannerVersions: readonly string[];
  trainedAt: string;
  maxAgeDays: number;
  datasetReleaseId: string;
  scorecardId: string;
  qualification: string;
  shadowOnly: true;
  executes: false;
  /** SHA-256 (hex) of the exact payload bytes — the identity the seam pins. */
  payloadSha256: string;
}

export interface ArtifactLoadResult {
  artifact: ShadowArtifact | null;
  /** Null when loaded; otherwise the closed-vocabulary refusal reason. */
  refusal: ArtifactRefusalReason | null;
}

export interface ArtifactLoadOptions {
  env?: Record<string, string | undefined>;
  /** Clock for staleness; injectable so tests are deterministic. */
  now?: Date;
  /** File reader; injectable so tests need no filesystem. */
  readFile?: (path: string) => string;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function finiteVector(value: unknown, length: number): value is number[] {
  return Array.isArray(value) && value.length === length && value.every(finiteNumber);
}

function collectKeys(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, out);
  } else if (value !== null && typeof value === "object") {
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      out.add(key);
      collectKeys(inner, out);
    }
  }
}

/** Every forbidden key present anywhere in a JSON-like value (sorted). */
export function forbiddenKeysIn(value: unknown): string[] {
  const found = new Set<string>();
  collectKeys(value, found);
  return [...found].filter((k) => FORBIDDEN_KEYS.has(k)).sort();
}

function parseModel(raw: unknown): ShadowModel | ArtifactRefusalReason {
  if (raw === null || typeof raw !== "object") return "artifact-model-malformed";
  const doc = raw as Record<string, unknown>;
  const modelName = typeof doc.modelName === "string" ? doc.modelName : null;
  if (!modelName) return "artifact-model-malformed";
  const dim = FEATURE_ORDER.length;
  if (doc.type === "linear") {
    if (!finiteVector(doc.weights, dim)) return "artifact-model-malformed";
    const bias = doc.bias ?? 0;
    const temperature = doc.temperature ?? 1;
    if (!finiteNumber(bias) || !finiteNumber(temperature) || temperature <= 0) {
      return "artifact-model-malformed";
    }
    return { type: "linear", modelName, weights: [...doc.weights], bias, temperature };
  }
  if (doc.type === "mlp") {
    if (doc.activation !== "tanh") return "artifact-model-malformed";
    const hidden = doc.hiddenWeights;
    if (!Array.isArray(hidden) || hidden.length === 0 || hidden.length > 64) {
      return "artifact-model-malformed";
    }
    if (!hidden.every((row) => finiteVector(row, dim))) return "artifact-model-malformed";
    const width = hidden.length;
    if (!finiteVector(doc.hiddenBias, width) || !finiteVector(doc.outputWeights, width)) {
      return "artifact-model-malformed";
    }
    const outputBias = doc.outputBias ?? 0;
    if (!finiteNumber(outputBias)) return "artifact-model-malformed";
    return {
      type: "mlp",
      modelName,
      activation: "tanh",
      hiddenWeights: (hidden as number[][]).map((row) => [...row]),
      hiddenBias: [...(doc.hiddenBias as number[])],
      outputWeights: [...(doc.outputWeights as number[])],
      outputBias,
    };
  }
  return "artifact-model-type-unknown";
}

function parseInstant(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** True when `trainedAt + maxAgeDays` lies before `now` (or is unparseable). */
export function artifactIsStale(
  trainedAt: string,
  maxAgeDays: number,
  now: Date,
): boolean {
  const trained = parseInstant(trainedAt);
  if (trained === null || !Number.isFinite(maxAgeDays) || maxAgeDays < 1) return true;
  return trained.getTime() + maxAgeDays * 86_400_000 < now.getTime();
}

/**
 * Verify a shadow-export document against an operator pin. Pure: no
 * environment access. Returns the frozen artifact or the reason it was
 * refused — never a partially trusted artifact.
 */
export function verifyShadowExport(
  doc: unknown,
  pinnedSha256: string | undefined,
  now: Date,
): ArtifactLoadResult {
  const refuse = (refusal: ArtifactRefusalReason): ArtifactLoadResult => ({
    artifact: null,
    refusal,
  });
  if (doc === null || typeof doc !== "object") return refuse("artifact-kind-unknown");
  const envelope = doc as Record<string, unknown>;
  if (envelope.kind !== SHADOW_EXPORT_KIND) return refuse("artifact-kind-unknown");
  const text = envelope.payload;
  if (typeof text !== "string" || !text) return refuse("artifact-payload-missing");
  const actual = createHash("sha256").update(text, "utf8").digest("hex");
  if (envelope.payloadSha256 !== actual) return refuse("artifact-sha256-mismatch");
  const pin = (pinnedSha256 ?? "").trim().toLowerCase().replace(/^sha256:/, "");
  if (!SHA256_HEX.test(pin)) return refuse("artifact-sha-pin-missing");
  if (pin !== actual) return refuse("artifact-sha-pin-mismatch");
  let payload: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return refuse("artifact-payload-unparseable");
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return refuse("artifact-payload-unparseable");
  }
  if (payload.kind !== SHADOW_PAYLOAD_KIND) return refuse("artifact-kind-unknown");
  if (payload.shadowOnly !== true || payload.executes !== false) {
    return refuse("artifact-not-shadow-only");
  }
  if (payload.modelId !== POLICY_MODEL_ID) return refuse("artifact-model-id-mismatch");
  if (typeof payload.version !== "string" || !payload.version) {
    return refuse("artifact-version-missing");
  }
  if (typeof payload.modelsDigest !== "string" || !DIGEST_RE.test(payload.modelsDigest)) {
    return refuse("artifact-version-missing");
  }
  if (payload.featureSchemaVersion !== FEATURE_SCHEMA_VERSION) {
    return refuse("artifact-feature-schema-stale");
  }
  const names = payload.featureNames;
  if (
    !Array.isArray(names) ||
    names.length !== FEATURE_ORDER.length ||
    !names.every((n, i) => n === FEATURE_ORDER[i])
  ) {
    return refuse("artifact-feature-order-mismatch");
  }
  if (forbiddenKeysIn(payload).length > 0) return refuse("artifact-forbidden-key");
  const model = parseModel(payload.model);
  if (typeof model === "string") return refuse(model);
  const planners = payload.plannerVersions;
  if (
    !Array.isArray(planners) ||
    planners.length === 0 ||
    !planners.every((p) => typeof p === "string" && p.length > 0)
  ) {
    return refuse("artifact-planner-versions-empty");
  }
  const maxAgeDays = payload.maxAgeDays;
  if (
    typeof payload.trainedAt !== "string" ||
    !finiteNumber(maxAgeDays) ||
    artifactIsStale(payload.trainedAt, maxAgeDays, now)
  ) {
    return refuse("artifact-stale");
  }
  const artifact: ShadowArtifact = Object.freeze({
    kind: SHADOW_PAYLOAD_KIND,
    version: payload.version,
    modelId: POLICY_MODEL_ID,
    modelsDigest: payload.modelsDigest,
    featureSchemaVersion: FEATURE_SCHEMA_VERSION,
    featureNames: [...FEATURE_ORDER],
    model,
    plannerVersions: Object.freeze([...(planners as string[])]),
    trainedAt: payload.trainedAt,
    maxAgeDays,
    datasetReleaseId: typeof payload.datasetReleaseId === "string" ? payload.datasetReleaseId : "",
    scorecardId: typeof payload.scorecardId === "string" ? payload.scorecardId : "",
    qualification: typeof payload.qualification === "string" ? payload.qualification : "",
    shadowOnly: true,
    executes: false,
    payloadSha256: actual,
  });
  return { artifact, refusal: null };
}

/**
 * Load the versioned artifact named by the environment, or the reason it
 * stays unloaded. Every failure — kill switch, missing pin, unreadable
 * file, tampered bytes, foreign schema, stale age — is a REFUSAL with a
 * closed reason; the caller falls back to the heuristic. Nothing here
 * throws.
 */
export function loadShadowArtifact(options: ArtifactLoadOptions = {}): ArtifactLoadResult {
  const env = options.env ?? process.env;
  const now = options.now ?? new Date();
  if (!shadowEnabled(env)) return { artifact: null, refusal: "kill-switch-off" };
  const inline = env[ARTIFACT_JSON_ENV];
  const path = env[ARTIFACT_PATH_ENV];
  let text: string;
  try {
    if (inline && inline.trim()) {
      text = inline;
    } else if (path && path.trim()) {
      const read = options.readFile ?? ((p: string) => readFileSync(p, "utf8"));
      text = read(path.trim());
    } else {
      return { artifact: null, refusal: "artifact-not-configured" };
    }
  } catch {
    return { artifact: null, refusal: "artifact-unreadable" };
  }
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return { artifact: null, refusal: "artifact-unreadable" };
  }
  try {
    return verifyShadowExport(doc, env[ARTIFACT_SHA256_ENV], now);
  } catch {
    return { artifact: null, refusal: "artifact-unreadable" };
  }
}

/* ────────────────────────────── scoring ────────────────────────────── */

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
   *  back into an unresolved access problem). The TRAINED path sees only
   *  whether a barrier is open (binary), never the count. */
  barrierCountBySkill?: ReadonlyMap<string, number>;
}

/** Decision-time context the seam may use ONLY to refuse or annotate. */
export interface ShadowRankingContext {
  /** The planner version that produced this candidate set. */
  plannerVersion?: string;
  /** Behaviour propensity the decision logged for its choice (0, 1]. */
  loggedPropensity?: number;
  /** Clock and environment, injectable for tests. */
  now?: Date;
  env?: Record<string, string | undefined>;
  readFile?: (path: string) => string;
}

export interface ShadowScore {
  skillId: string;
  score: number;
  /** Per-feature contributions (heuristic / linear) or the raw feature
   *  vector (mlp — the contribution is not separable), so a ranking is
   *  always explainable. */
  components: Record<string, number>;
}

export type RankerSource = "heuristic" | "artifact";

export interface ShadowRankingResult {
  /** The heuristic literal, or a trained artifact's version string. */
  rankerVersion: string;
  /** Which scorer produced the ranking. */
  rankerSource: RankerSource;
  /** SHA-256 of the artifact payload actually used (null otherwise). */
  artifactSha256: string | null;
  /** Why the seam is NOT on an artifact (null when it is). */
  artifactRefusal: ArtifactRefusalReason | null;
  /** Highest-scoring candidate; null when the ranker abstained. */
  shadowSelected: string | null;
  /** True when the shadow would have picked what production picked. */
  agreesWithProduction: boolean | null;
  /** Why the ranker abstained, when it did. */
  abstainReason: ShadowReasonCode | null;
  /** 0-based rank the shadow gave production's choice (null if unranked). */
  productionChoiceRank: number | null;
  /** Shadow top score minus the score of production's choice. */
  scoreGap: number | null;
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

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** Numerically stable softmax (the Python trainer's `softmax`, temperature 1). */
export function softmax(scores: readonly number[]): number[] {
  if (scores.length === 0) return [];
  const peak = Math.max(...scores);
  const exps = scores.map((v) => Math.exp(v - peak));
  const total = exps.reduce((sum, v) => sum + v, 0);
  return exps.map((v) => v / total);
}

/** The raw feature vector a TRAINED ranker scores — the exact vocabulary
 *  the trainer saw (aivo_ml/policy/features.py FEATURE_SPECS). */
export function trainedFeatureVector(
  candidate: RankableCandidate,
  features: ShadowRankingFeatures,
): Record<FeatureName, number> {
  const mastery = features.masteryBySkill?.get(candidate.skillId);
  const barrierCount = features.barrierCountBySkill?.get(candidate.skillId) ?? 0;
  return {
    mastery: mastery ?? 0,
    // Unmeasured mastery contributes NOTHING (same honesty rule as the
    // heuristic): both mastery-derived features stay 0.
    informativeness: mastery === undefined ? 0 : informativeness(mastery),
    recency: features.recentSkillIds?.has(candidate.skillId) ? 1 : 0,
    fallback: candidate.viaFallback ? 1 : 0,
    // BINARY by contract (CC-21 F4): has_unresolved_barrier, never a count.
    barriers: barrierCount > 0 ? 1 : 0,
  };
}

/** Feature-range contract: every value finite, in [0, 1], binaries exact. */
function featureVectorIssues(vector: Record<FeatureName, number>): boolean {
  for (const name of FEATURE_ORDER) {
    const value = vector[name];
    if (!Number.isFinite(value) || value < 0 || value > 1) return true;
    if ((name === "barriers" || name === "fallback" || name === "recency") && value !== 0 && value !== 1) {
      return true;
    }
  }
  return false;
}

/** Score one ORDERED feature vector with an artifact model (pure). Mirrors
 *  `LinearPolicy.score_vector` / `MLPPolicy.score` on the Python side. */
export function scoreVector(model: ShadowModel, vector: readonly number[]): number {
  if (vector.length !== FEATURE_ORDER.length) throw new Error("feature-vector-dimension");
  if (model.type === "linear") {
    let total = model.bias;
    for (let i = 0; i < vector.length; i += 1) total += model.weights[i]! * vector[i]!;
    return total;
  }
  let output = model.outputBias;
  for (let h = 0; h < model.hiddenWeights.length; h += 1) {
    const row = model.hiddenWeights[h]!;
    let pre = model.hiddenBias[h]!;
    for (let i = 0; i < vector.length; i += 1) pre += row[i]! * vector[i]!;
    output += model.outputWeights[h]! * Math.tanh(pre);
  }
  return output;
}

function scoreCandidateArtifact(
  candidate: RankableCandidate,
  features: ShadowRankingFeatures,
  artifact: ShadowArtifact,
): ShadowScore {
  const named = trainedFeatureVector(candidate, features);
  const vector = FEATURE_ORDER.map((n) => named[n]);
  const score = scoreVector(artifact.model, vector);
  const components: Record<string, number> = {};
  if (artifact.model.type === "linear") {
    for (let i = 0; i < FEATURE_ORDER.length; i += 1) {
      components[FEATURE_ORDER[i]!] = artifact.model.weights[i]! * vector[i]!;
    }
  } else {
    for (const n of FEATURE_ORDER) components[`feature:${n}`] = named[n];
  }
  return { skillId: candidate.skillId, score: round4(score), components };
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
  return { skillId: candidate.skillId, score: round4(score), components };
}

function abstain(
  base: Pick<ShadowRankingResult, "rankerVersion" | "rankerSource" | "artifactSha256" | "artifactRefusal">,
  reason: ShadowReasonCode,
  scores: ShadowScore[] = [],
): ShadowRankingResult {
  return {
    ...base,
    shadowSelected: null,
    agreesWithProduction: null,
    abstainReason: reason,
    productionChoiceRank: null,
    scoreGap: null,
    scores,
  };
}

function rankScores(
  base: Pick<ShadowRankingResult, "rankerVersion" | "rankerSource" | "artifactSha256" | "artifactRefusal">,
  scores: ShadowScore[],
  productionSelected: string | null,
): ShadowRankingResult {
  const anySignal = scores.some((s) => Object.values(s.components).some((v) => v !== 0));
  if (!anySignal) return abstain(base, "no-usable-features", scores);
  // Deterministic ordering: score desc, skillId asc as the stable tiebreak.
  const ranked = [...scores].sort(
    (a, b) => b.score - a.score || a.skillId.localeCompare(b.skillId),
  );
  const shadowSelected = ranked[0]!.skillId;
  const productionIndex =
    productionSelected === null ? -1 : ranked.findIndex((s) => s.skillId === productionSelected);
  return {
    ...base,
    shadowSelected,
    agreesWithProduction:
      productionSelected === null ? null : shadowSelected === productionSelected,
    abstainReason: null,
    productionChoiceRank: productionIndex < 0 ? null : productionIndex,
    scoreGap: productionIndex < 0 ? null : round4(ranked[0]!.score - ranked[productionIndex]!.score),
    scores: ranked,
  };
}

/**
 * Rank candidates in shadow. `productionSelected` is the skill the
 * deterministic sequencer actually chose — used ONLY to record agreement.
 *
 * Abstains (shadowSelected null, agreement null) when there are no eligible
 * candidates, or when NO candidate has any usable feature signal: ranking on
 * an all-zero score vector would be an arbitrary tiebreak dressed up as a
 * recommendation.
 *
 * FAIL SAFE: any exception anywhere in the trained paths yields the
 * heuristic ranking (or an abstention) — never an exception to the caller,
 * so a shadow fault can never reach the served decision.
 */
export function rankInShadow(
  candidates: readonly RankableCandidate[],
  productionSelected: string | null,
  features: ShadowRankingFeatures = {},
  context: ShadowRankingContext = {},
): ShadowRankingResult {
  const env = context.env ?? process.env;
  const heuristicBase = {
    rankerVersion: RANKER_VERSION,
    rankerSource: "heuristic" as const,
    artifactSha256: null,
    artifactRefusal: null as ArtifactRefusalReason | null,
  };
  const eligible = candidates.filter((c) => c.eligible);
  try {
    // A versioned artifact scores when configured and verified (still
    // SHADOW: nothing below serves); the documented heuristic prior
    // otherwise. The retired env injection is never consulted.
    const loaded = loadShadowArtifact({
      env,
      now: context.now,
      readFile: context.readFile,
    });
    const base = loaded.artifact
      ? {
          rankerVersion: loaded.artifact.version,
          rankerSource: "artifact" as const,
          artifactSha256: loaded.artifact.payloadSha256,
          artifactRefusal: null,
        }
      : { ...heuristicBase, artifactRefusal: loaded.refusal };

    if (eligible.length === 0) return abstain(base, "no-eligible-candidates");

    if (loaded.artifact) {
      const artifact = loaded.artifact;
      // Planner binding is fail-CLOSED (review F12): a candidate set whose
      // planner version is unknown is not ranked, exactly as the Python
      // replay refuses an event the export was not trained against.
      if (context.plannerVersion === undefined) {
        return abstain(base, "planner-version-unknown");
      }
      if (!artifact.plannerVersions.includes(context.plannerVersion)) {
        return abstain(base, "planner-version-unsupported");
      }
      for (const c of eligible) {
        if (featureVectorIssues(trainedFeatureVector(c, features))) {
          return abstain(base, "feature-refused");
        }
      }
      const scores = eligible.map((c) => scoreCandidateArtifact(c, features, artifact));
      // "No usable features" for a trained model is an all-zero INPUT, not
      // an all-zero output (a bias term always produces a number).
      const anyInput = eligible.some((c) =>
        Object.values(trainedFeatureVector(c, features)).some((v) => v !== 0),
      );
      if (!anyInput) return abstain(base, "no-usable-features", scores);
      return rankScores(base, scores, productionSelected);
    }
    return rankScores(base, eligible.map((c) => scoreCandidate(c, features)), productionSelected);
  } catch {
    // Fail safe to CURRENT behaviour: the heuristic prior, computed without
    // any trained input; if even that fails, abstain. The decision is
    // unaffected either way.
    try {
      if (eligible.length === 0) return abstain(heuristicBase, "no-eligible-candidates");
      return rankScores(heuristicBase, eligible.map((c) => scoreCandidate(c, features)), productionSelected);
    } catch {
      return abstain(heuristicBase, "shadow-error");
    }
  }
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

/* ─────────────────── counterfactual log record (CC-33) ─────────────────── */

export type ShadowOutcome = "ranked" | "abstained" | "error";

/**
 * One counterfactual comparison — what the ranker WOULD have chosen against
 * what the planner DID choose — in the closed shape the Python replay
 * writes (`ShadowReplayRecord`). Skill ids, numbers and codes only; the
 * behaviour propensity is carried when the decision logged one, else the
 * row is marked descriptive-only (`propensity-missing`) so it can never
 * feed an off-policy claim. `servedBy` is always the deterministic planner
 * and `executes` is always false: the record describes a comparison, not a
 * delivery.
 */
export interface ShadowRankingLogRecord {
  rankerVersion: string;
  rankerSource: RankerSource;
  artifactSha256: string | null;
  artifactRefusal: ArtifactRefusalReason | null;
  outcome: ShadowOutcome;
  reasonCodes: ShadowReasonCode[];
  /** Ranked eligible candidates; `probability` is the softmax mass over the
   *  ranked scores (mirrors the Python replay), so the top entry's
   *  probability is the estimate the shared table stores as `estimate_p`. */
  ranked: Array<{ rank: number; skillId: string; score: number; probability: number }>;
  plannerSelected: string | null;
  shadowSelected: string | null;
  agreesWithPlanner: boolean | null;
  plannerChoiceRank: number | null;
  scoreGap: number | null;
  loggedPropensity: number | null;
  plannerVersion: string | null;
  servedBy: typeof SERVED_BY;
  executes: false;
}

export function shadowRankingLogRecord(
  result: ShadowRankingResult,
  productionSelected: string | null,
  context: Pick<ShadowRankingContext, "plannerVersion" | "loggedPropensity"> = {},
): ShadowRankingLogRecord {
  const reasonCodes: ShadowReasonCode[] = [];
  let outcome: ShadowOutcome;
  if (result.abstainReason === "shadow-error") {
    outcome = "error";
    reasonCodes.push("shadow-error");
  } else if (result.abstainReason !== null) {
    outcome = "abstained";
    reasonCodes.push(result.abstainReason);
  } else {
    outcome = "ranked";
    reasonCodes.push(result.agreesWithProduction ? "agrees-with-planner" : "disagrees-with-planner");
    if (productionSelected !== null && result.productionChoiceRank === null) {
      reasonCodes.push("planner-choice-unranked");
    }
  }
  const propensity = context.loggedPropensity;
  const propensityOk = typeof propensity === "number" && Number.isFinite(propensity) && propensity > 0 && propensity <= 1;
  if (!propensityOk) reasonCodes.push("propensity-missing");
  const probabilities = outcome === "ranked" ? softmax(result.scores.map((s) => s.score)) : [];
  const ranked =
    outcome === "ranked"
      ? result.scores.map((s, rank) => ({
          rank,
          skillId: s.skillId,
          score: s.score,
          probability: Math.round(probabilities[rank]! * 1_000_000) / 1_000_000,
        }))
      : [];
  return {
    rankerVersion: result.rankerVersion,
    rankerSource: result.rankerSource,
    artifactSha256: result.artifactSha256,
    artifactRefusal: result.artifactRefusal,
    outcome,
    reasonCodes,
    ranked,
    plannerSelected: productionSelected,
    shadowSelected: result.shadowSelected,
    agreesWithPlanner: result.agreesWithProduction,
    plannerChoiceRank: result.productionChoiceRank,
    scoreGap: result.scoreGap,
    loggedPropensity: propensityOk ? propensity : null,
    plannerVersion: context.plannerVersion ?? null,
    servedBy: SERVED_BY,
    executes: false,
  };
}

/**
 * Refuse a record that could identify anyone or that claims to serve:
 * the log writer calls this before persisting. Throws on violation.
 */
export function assertRedactedShadowRecord(record: unknown): void {
  const leaked = forbiddenKeysIn(record);
  if (leaked.length > 0) throw new Error(`shadow-record-forbidden-key:${leaked.join("+")}`);
  const doc = record as Partial<ShadowRankingLogRecord>;
  if (doc.servedBy !== SERVED_BY || doc.executes !== false) {
    throw new Error("shadow-record-not-shadow-only");
  }
  if (!["ranked", "abstained", "error"].includes(doc.outcome ?? "")) {
    throw new Error("shadow-record-outcome-unknown");
  }
  const codes = new Set<string>(SHADOW_REASON_CODES);
  for (const code of doc.reasonCodes ?? []) {
    if (!codes.has(code)) throw new Error(`shadow-record-reason-unknown:${code}`);
  }
}

/**
 * The `shadow_model_estimates` row (migration 0257, model_id 'aivo-policy',
 * estimate_kind 'action_ranking') a writer would insert for one record.
 * Learner / tenant ids are COLUMNS on the row (never inside a JSON
 * document); the JSON columns carry the redacted record only, and the
 * database's own content guard refuses anything else. Nothing here
 * touches a database. Truth as of CC-33: NO such writer exists yet — no
 * production module calls this function (architecture test "no production
 * module calls the shadow seam yet"); a future writer is an additive,
 * separately approved hook off the decision path, and may ignore the row.
 */
export interface ShadowModelEstimateInsert {
  tenantId: string;
  learnerId: string;
  skillId: string;
  subject: string | null;
  modelId: typeof POLICY_MODEL_ID;
  modelVersion: string;
  modelKind: string;
  artifactDigest: string;
  bundleDigest: string | null;
  featureSchemaVersion: typeof FEATURE_SCHEMA_VERSION;
  skillGraphVersion: string;
  trainingReleaseId: string | null;
  estimateKind: "action_ranking";
  inputWindowHash: string;
  windowEventCount: number;
  windowUntil: Date;
  /** Probability mass the ranker put on its own top choice (null unless ranked). */
  estimateP: number | null;
  uncertainty: null;
  estimate: Record<string, unknown>;
  stage: "offline" | "shadow";
  servedBy: typeof SERVED_BY;
  ownerDisposition: "ignored" | "compared" | "recorded";
  comparison: Record<string, unknown>;
  provenance: Record<string, unknown>;
  reasonCodes: ShadowReasonCode[];
  outcome: "estimated" | "abstained" | "error";
  producedAt: Date;
}

export function shadowModelEstimateInsert(
  record: ShadowRankingLogRecord,
  row: {
    tenantId: string;
    learnerId: string;
    subject?: string | null;
    skillGraphVersion: string;
    /** Digest of the candidate feature vectors the seam scored (replay key). */
    inputWindowHash: string;
    windowUntil: Date;
    stage?: "offline" | "shadow";
    ownerDisposition?: "ignored" | "compared" | "recorded";
    bundleDigest?: string | null;
    trainingReleaseId?: string | null;
  },
): ShadowModelEstimateInsert {
  assertRedactedShadowRecord(record);
  if (!DIGEST_RE.test(row.inputWindowHash)) throw new Error("input-window-hash-invalid");
  const artifactDigest = record.artifactSha256 ? `sha256:${record.artifactSha256}` : null;
  if (artifactDigest === null) throw new Error("shadow-record-has-no-artifact");
  return {
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    skillId: record.plannerSelected ?? record.shadowSelected ?? "-",
    subject: row.subject ?? null,
    modelId: POLICY_MODEL_ID,
    modelKind: record.rankerSource,
    modelVersion: record.rankerVersion,
    artifactDigest,
    bundleDigest: row.bundleDigest ?? null,
    featureSchemaVersion: FEATURE_SCHEMA_VERSION,
    skillGraphVersion: row.skillGraphVersion,
    trainingReleaseId: row.trainingReleaseId ?? null,
    estimateKind: "action_ranking",
    inputWindowHash: row.inputWindowHash,
    windowEventCount: record.ranked.length,
    windowUntil: row.windowUntil,
    estimateP: record.outcome === "ranked" ? (record.ranked[0]?.probability ?? null) : null,
    uncertainty: null,
    estimate: { ranked: record.ranked, shadowSelected: record.shadowSelected },
    stage: row.stage ?? "shadow",
    servedBy: SERVED_BY,
    ownerDisposition: row.ownerDisposition ?? "compared",
    comparison: {
      plannerSelected: record.plannerSelected,
      agreesWithPlanner: record.agreesWithPlanner,
      plannerChoiceRank: record.plannerChoiceRank,
      scoreGap: record.scoreGap,
      loggedPropensity: record.loggedPropensity,
    },
    provenance: {
      rankerVersion: record.rankerVersion,
      rankerSource: record.rankerSource,
      plannerVersion: record.plannerVersion,
      executes: false,
    },
    reasonCodes: [...record.reasonCodes],
    outcome: record.outcome === "ranked" ? "estimated" : record.outcome,
    producedAt: row.windowUntil,
  };
}

/** Content-addressed replay key over the exact feature vectors scored. */
export function inputWindowHash(
  candidates: readonly RankableCandidate[],
  features: ShadowRankingFeatures,
): string {
  const rows = [...candidates]
    .filter((c) => c.eligible)
    .sort((a, b) => a.skillId.localeCompare(b.skillId))
    .map((c) => {
      const named = trainedFeatureVector(c, features);
      return [c.skillId, ...FEATURE_ORDER.map((n) => named[n])];
    });
  return `sha256:${createHash("sha256").update(JSON.stringify(rows), "utf8").digest("hex")}`;
}
