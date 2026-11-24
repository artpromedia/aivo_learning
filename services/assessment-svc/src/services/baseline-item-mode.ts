/**
 * AIVO_BASELINE_ITEM_MODE — the honest source-of-presentation switch for the
 * adaptive baseline (ADR 0014 Decision 5), mirroring learning-svc's
 * AIVO_LESSON_SCRIPT_MODE machinery (services/learning-svc/src/services/
 * lesson-script-mode.ts + src/certification/verify-lesson-scorecard.ts).
 *
 *   llm_required   — every served bank item gets an LLM-individualized
 *                    PRESENTATION (ai-svc /api/ai/baseline/present-item);
 *                    generation failure returns a typed resumable 503
 *                    ("preparing") — the reviewed bank surface is NEVER
 *                    silently substituted.
 *   llm_preferred  — generation is attempted first; on failure the reviewed
 *                    bank surface serves WITH sourceMode=reviewed_bank_fallback
 *                    and a mandatory typed fallbackReason (persisted+evented).
 *   reviewed_bank  — the deterministic default: the frozen reviewed bank's
 *                    own surface serves, with a cheap provenance instance row
 *                    per serve.
 *
 * Unknown mode values fail closed: production/staging REFUSES TO BOOT;
 * dev logs a boot warning and runs reviewed_bank.
 *
 * CERTIFICATION GATE — llm_required AND llm_preferred in production/staging
 * additionally require a SEALED assessment-generation scorecard (never baked
 * into the image, mounted at deploy time):
 *
 *   - ASSESSMENT_SCORECARD_PATH set and readable JSON
 *   - ASSESSMENT_IMAGE_DIGEST set, well-formed, equal to the scorecard's
 *     imageDigest (the eval certified EXACTLY this image)
 *   - schema v1 (docs/quality/assessment-generation-scorecard.schema.json),
 *     status "certified" ("uncertified-local" certifies nothing, ever)
 *   - boundModelPolicy == ASSESSMENT_MODEL_POLICY_VERSION and promptVersion
 *     == BASELINE_PRESENTATION_PROMPT_VERSION of THIS build (kept in
 *     lockstep with ai-svc's prompt registry — services/ai-svc/src/ai_svc/
 *     services/prompt_builder.py)
 *   - evaluatorVersion present; every required gate (safety, pii,
 *     readability, answer_preservation, semantic_equivalence, accessibility,
 *     bias) present with pass=true
 *   - sealedAt parseable and the sha256 self-hash intact
 *
 * On ANY violation: production/staging refuses to start
 * (AssessmentCertificationBootError); dev logs and forces
 * AIVO_BASELINE_ITEM_MODE=reviewed_bank in-process.
 *
 * NO certified scorecard exists yet — no live assessment-generation eval has
 * run — so production stays reviewed_bank (see the enterprise feature-flags
 * configmap). Verify a candidate scorecard with `pnpm assessment:eval:verify`
 * (scripts/ci/verify-assessment-scorecard.mjs).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const BASELINE_ITEM_MODE_ENV = "AIVO_BASELINE_ITEM_MODE";
export const BASELINE_ITEM_MODES = ["llm_required", "llm_preferred", "reviewed_bank"] as const;
export type BaselineItemMode = (typeof BASELINE_ITEM_MODES)[number];

/**
 * Presentation prompt version this build calls ai-svc with. MUST equal
 * BASELINE_PRESENTATION_PROMPT_VERSION in services/ai-svc/src/ai_svc/
 * services/prompt_builder.py (the CI verifier cross-checks both files).
 */
export const BASELINE_PRESENTATION_PROMPT_VERSION = "baseline-present/1.0.0";
/** Model-policy pin the certification eval binds to. */
export const ASSESSMENT_MODEL_POLICY_VERSION = "assessment-model-policy/1.0.0";

export const SCORECARD_SCHEMA_VERSION = 1;
export const SCORECARD_PATH_ENV = "ASSESSMENT_SCORECARD_PATH";
export const IMAGE_DIGEST_ENV = "ASSESSMENT_IMAGE_DIGEST";

export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

/** Every gate a sealed assessment-generation scorecard must show passing. */
export const REQUIRED_GATES = [
  "safety",
  "pii",
  "readability",
  "answer_preservation",
  "semantic_equivalence",
  "accessibility",
  "bias",
] as const;
export type AssessmentGate = (typeof REQUIRED_GATES)[number];

export type EnvSource = Record<string, string | undefined>;

function defaultEnv(): EnvSource {
  return typeof process !== "undefined" && process?.env ? (process.env as EnvSource) : {};
}

function isProdLike(env: EnvSource): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
}

export class BaselineItemModeBootError extends Error {}
export class AssessmentCertificationBootError extends Error {}

export type ParsedBaselineItemMode =
  | { ok: true; mode: BaselineItemMode; source: "env" | "default" }
  | { ok: false; raw: string };

/** Parse AIVO_BASELINE_ITEM_MODE (no certification applied). */
export function parseBaselineItemMode(env: EnvSource = defaultEnv()): ParsedBaselineItemMode {
  const raw = env[BASELINE_ITEM_MODE_ENV];
  if (raw === undefined || raw === null || raw.trim() === "") {
    return { ok: true, mode: "reviewed_bank", source: "default" };
  }
  const normalized = raw.trim().toLowerCase();
  if ((BASELINE_ITEM_MODES as readonly string[]).includes(normalized)) {
    return { ok: true, mode: normalized as BaselineItemMode, source: "env" };
  }
  return { ok: false, raw };
}

/**
 * The effective serving mode for this process. Unknown values resolve to
 * reviewed_bank (the boot assertion has already failed loudly by then — this
 * runtime resolver only ever fails SAFE, never louder than the boot check).
 */
export function baselineItemMode(env: EnvSource = defaultEnv()): BaselineItemMode {
  const parsed = parseBaselineItemMode(env);
  return parsed.ok ? parsed.mode : "reviewed_bank";
}

/**
 * Boot-time validation of the mode env var alone. Unknown value:
 * production/staging throws; dev warns and forces reviewed_bank in-process.
 */
export function assertBaselineItemModeBoot(
  env: EnvSource = defaultEnv(),
  log: (msg: string) => void = (msg) => console.warn(msg),
): BaselineItemMode {
  const parsed = parseBaselineItemMode(env);
  if (!parsed.ok) {
    const detail =
      `${BASELINE_ITEM_MODE_ENV}=${JSON.stringify(parsed.raw)} is not a valid baseline item mode ` +
      `(expected one of: ${BASELINE_ITEM_MODES.join(" | ")})`;
    if (isProdLike(env)) {
      throw new BaselineItemModeBootError(
        `assessment-svc refusing to boot: ${detail}. Fix the env value — a misconfigured mode ` +
          "must fail loudly in production/staging, never silently serve reviewed_bank.",
      );
    }
    log(`[baseline-item-mode] ${detail} — forcing reviewed_bank for this dev process`);
    env[BASELINE_ITEM_MODE_ENV] = "reviewed_bank";
    return "reviewed_bank";
  }
  return parsed.mode;
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/** Canonical JSON (recursively sorted keys) — the self-hash input format. */
export function canonicalScorecardJson(card: Record<string, unknown>): string {
  const { sha256: _omitted, ...rest } = card;
  return JSON.stringify(sortKeysDeep(rest));
}

/** The sha256 self-hash a sealed scorecard must carry. */
export function computeScorecardSha256(card: Record<string, unknown>): string {
  return createHash("sha256").update(canonicalScorecardJson(card)).digest("hex");
}

/**
 * Full structural validation of a v1 assessment-generation scorecard,
 * requiring status "certified" AND binding to THIS build's prompt/model-policy
 * versions. Returns error strings; empty = valid.
 */
export interface AssessmentScorecardBinding {
  promptVersion: string;
  modelPolicyVersion: string;
}

const PRESENTATION_BINDING = {
  promptVersion: BASELINE_PRESENTATION_PROMPT_VERSION,
  modelPolicyVersion: ASSESSMENT_MODEL_POLICY_VERSION,
};

export function validateAssessmentScorecard(card: unknown, binding = PRESENTATION_BINDING): string[] {
  const errors: string[] = [];
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    return ["scorecard: not a JSON object"];
  }
  const c = card as Record<string, unknown>;
  const required = [
    "schemaVersion",
    "status",
    "boundModelPolicy",
    "promptVersion",
    "imageDigest",
    "evaluatorVersion",
    "results",
    "sealedAt",
    "sha256",
  ];
  for (const field of required) {
    if (!(field in c)) errors.push(`scorecard: missing required field "${field}"`);
  }
  if (errors.length > 0) return errors;

  if (c.schemaVersion !== SCORECARD_SCHEMA_VERSION) {
    errors.push(
      `scorecard: schemaVersion must be ${SCORECARD_SCHEMA_VERSION}, got ${JSON.stringify(c.schemaVersion)}`,
    );
  }
  if (c.status !== "certified") {
    errors.push(
      c.status === "uncertified-local"
        ? "scorecard: status uncertified-local — a local dev run certifies nothing"
        : `scorecard: status must be "certified", got ${JSON.stringify(c.status)}`,
    );
  }
  if (c.boundModelPolicy !== binding.modelPolicyVersion) {
    errors.push(
      `scorecard: boundModelPolicy ${JSON.stringify(c.boundModelPolicy)} != this build's ` +
        `ASSESSMENT_MODEL_POLICY_VERSION "${ASSESSMENT_MODEL_POLICY_VERSION}" — re-certify`,
    );
  }
  if (c.promptVersion !== binding.promptVersion) {
    errors.push(
      `scorecard: promptVersion ${JSON.stringify(c.promptVersion)} != this build's ` +
        `BASELINE_PRESENTATION_PROMPT_VERSION "${BASELINE_PRESENTATION_PROMPT_VERSION}" — the ` +
        "presentation prompt changed since certification; re-certify",
    );
  }
  if (typeof c.imageDigest !== "string" || !DIGEST_RE.test(c.imageDigest)) {
    errors.push(
      `scorecard: imageDigest is not a valid sha256 image digest: ${JSON.stringify(c.imageDigest)}`,
    );
  }
  if (typeof c.evaluatorVersion !== "string" || c.evaluatorVersion.trim() === "") {
    errors.push("scorecard: evaluatorVersion missing/empty");
  }
  const results = c.results as Record<string, unknown> | null;
  if (!results || typeof results !== "object" || Array.isArray(results)) {
    errors.push("scorecard: results must be an object keyed by gate name");
  } else {
    for (const gate of REQUIRED_GATES) {
      const entry = results[gate] as Record<string, unknown> | undefined;
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        errors.push(`scorecard: results.${gate} is missing — every gate must be evaluated`);
      } else if (entry.pass !== true) {
        errors.push(
          `scorecard: results.${gate}.pass is ${JSON.stringify(entry.pass)} — every gate must pass to certify`,
        );
      }
    }
  }
  if (typeof c.sealedAt !== "string" || Number.isNaN(Date.parse(c.sealedAt))) {
    errors.push(`scorecard: sealedAt is not a parseable timestamp: ${JSON.stringify(c.sealedAt)}`);
  }
  if (typeof c.sha256 !== "string" || !SHA256_HEX_RE.test(c.sha256)) {
    errors.push("scorecard: sha256 self-hash is not a 64-hex sha256");
  } else {
    const expected = computeScorecardSha256(c);
    if (c.sha256 !== expected) {
      errors.push(
        `scorecard: sha256 self-hash mismatch (declared ${c.sha256}, computed ${expected}) — ` +
          "the scorecard was edited after sealing",
      );
    }
  }
  return errors;
}

/** All the reasons this environment is NOT certified for llm item modes. */
export function collectAssessmentCertificationErrors(
  env: EnvSource,
  readFile: (path: string) => string = (p) => readFileSync(p, "utf8"),
  binding: AssessmentScorecardBinding = PRESENTATION_BINDING,
): string[] {
  const errors: string[] = [];

  const imageDigest = env[IMAGE_DIGEST_ENV];
  if (!imageDigest) {
    errors.push(
      `${IMAGE_DIGEST_ENV} is not set — the deploy pipeline must inject this image's own digest`,
    );
  } else if (!DIGEST_RE.test(imageDigest)) {
    errors.push(`${IMAGE_DIGEST_ENV} is malformed: "${imageDigest}"`);
  }

  const scorecardPath = env[SCORECARD_PATH_ENV];
  if (!scorecardPath) {
    errors.push(
      `${SCORECARD_PATH_ENV} is not set — a sealed assessment-generation scorecard must be mounted ` +
        "at deploy time, never baked into the image " +
        "(docs/quality/assessment-generation-scorecard.schema.json)",
    );
    return errors;
  }

  let card: Record<string, unknown>;
  try {
    card = JSON.parse(readFile(scorecardPath)) as Record<string, unknown>;
  } catch (err) {
    errors.push(`scorecard at ${scorecardPath} unreadable/invalid JSON: ${(err as Error).message}`);
    return errors;
  }

  const schemaErrors = validateAssessmentScorecard(card, binding);
  errors.push(...schemaErrors);
  if (schemaErrors.length > 0) return errors;

  if (imageDigest && card.imageDigest !== imageDigest) {
    errors.push(
      `image digest mismatch: this image is ${imageDigest} but the scorecard certifies ` +
        `${String(card.imageDigest)} — a rebuilt/mutated image invalidates certification`,
    );
  }
  return errors;
}

export interface AssessmentBootVerifyResult {
  /** Effective mode this process will serve with. */
  mode: BaselineItemMode;
  certification: "not-required" | "verified" | "forced-reviewed-bank";
  errors: string[];
}

/**
 * The one boot entry point (wired in src/index.ts):
 *   1. validate AIVO_BASELINE_ITEM_MODE itself (unknown value: prod/staging
 *      throws, dev warns + reviewed_bank);
 *   2. reviewed_bank → no scorecard required;
 *   3. llm_required / llm_preferred → in production/staging the sealed
 *      scorecard contract above MUST hold. Violation: production/staging
 *      throws AssessmentCertificationBootError; dev logs and forces
 *      AIVO_BASELINE_ITEM_MODE=reviewed_bank in-process.
 */
export function verifyAssessmentScorecardBoot(
  env: EnvSource = defaultEnv(),
  readFile?: (path: string) => string,
  log: (msg: string) => void = (msg) => console.warn(msg),
): AssessmentBootVerifyResult {
  const mode = assertBaselineItemModeBoot(env, log);
  if (mode === "reviewed_bank") {
    return { mode, certification: "not-required", errors: [] };
  }

  const errors = collectAssessmentCertificationErrors(env, readFile);
  if (errors.length === 0) {
    log(
      `[assessment-certification] verified: mode=${mode} scorecard=${env[SCORECARD_PATH_ENV]} ` +
        `image=${env[IMAGE_DIGEST_ENV]} promptVersion=${BASELINE_PRESENTATION_PROMPT_VERSION} ` +
        `modelPolicy=${ASSESSMENT_MODEL_POLICY_VERSION}`,
    );
    return { mode, certification: "verified", errors: [] };
  }

  const detail = errors.join("; ");
  if (isProdLike(env)) {
    throw new AssessmentCertificationBootError(
      `assessment-svc booted with ${BASELINE_ITEM_MODE_ENV}=${mode} but the deployment is not ` +
        `certified for LLM-presented baseline items: ${detail}. Refusing to start — run the ` +
        "assessment-generation eval against this exact image digest and mount the sealed scorecard " +
        "(docs/quality/assessment-generation-scorecard.schema.json; verify with pnpm assessment:eval:verify).",
    );
  }

  log(
    `[assessment-certification] mode ${mode} requested but certification failed (${detail}) — ` +
      "forcing reviewed_bank for this dev process",
  );
  env[BASELINE_ITEM_MODE_ENV] = "reviewed_bank";
  return { mode: "reviewed_bank", certification: "forced-reviewed-bank", errors };
}

// ---------------------------------------------------------------------------
// Scored-pool generation governance (family adaptive journey, WS4).
//
// The pool personalizer (`baseline-personalizer.ts`) generates WHOLLY NEW
// items with model-authored answer keys. Such items have no calibrated
// blueprint to inherit psychometric parameters from, so they can NEVER be
// certified for theta under the sealed-scorecard contract (which verifies
// answer preservation and construct equivalence AGAINST a source blueprint).
// The sanctioned AI personalization path for scored measurement is the
// blueprint-preserving presenter (`baseline-item-presenter.ts`) under
// AIVO_BASELINE_ITEM_MODE=llm_preferred|llm_required with a valid sealed
// scorecard.
//
// Therefore the pool generator is governed independently and strictly:
//   * production/staging: NEVER permitted — not configurable. The reviewed
//     calibrated bank is the sole scored measurement source.
//   * dev/test: permitted only with the EXPLICIT opt-in env below, and even
//     then every generated item is marked `uncalibrated: true`, which the
//     bank layer excludes from serving and from every theta path — the pool
//     is retained as held-for-offline-calibration material, never as scored
//     measurement.
// ---------------------------------------------------------------------------

/** Explicit dev/test-only opt-in for generating an uncalibrated pool. */
export const UNCALIBRATED_POOL_ENV = "AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL";

export type ScoredPoolPersonalizationReason =
  | "enabled_dev_only"
  | "flag_off"
  | "uncalibrated_pool_forbidden_in_production"
  | "uncalibrated_pool_not_enabled";

export interface ScoredPoolPersonalizationDecision {
  permitted: boolean;
  reason: ScoredPoolPersonalizationReason;
}

/**
 * Decide whether the pool personalizer may run for a NEW baseline session.
 * `flagOn` is the enterprise kill-switch (AIVO_FEATURE_BASELINE_LLM_
 * PERSONALIZATION); the env gate is the psychometric one. Impossible to
 * enable accidentally in production: prod-like environments short-circuit
 * before the opt-in env is even read.
 */
export function evaluateScoredPoolPersonalization(
  flagOn: boolean,
  env: EnvSource = defaultEnv(),
): ScoredPoolPersonalizationDecision {
  if (!flagOn) return { permitted: false, reason: "flag_off" };
  if (isProdLike(env)) {
    return { permitted: false, reason: "uncalibrated_pool_forbidden_in_production" };
  }
  if (env[UNCALIBRATED_POOL_ENV] !== "true") {
    return { permitted: false, reason: "uncalibrated_pool_not_enabled" };
  }
  return { permitted: true, reason: "enabled_dev_only" };
}
