/**
 * Boot-time verification of the mounted GENERATED-LESSON certification
 * scorecard — learning-svc mirror of the agent-certification pattern
 * (services/ai-svc/src/ai_svc/certification/verify.py and
 * services/tutor-svc/src/certification/verify-scorecard.ts).
 *
 * IF AIVO_LESSON_SCRIPT_MODE is llm_required or llm_preferred (after the
 * AIVO_FEATURE_GENERATED_LESSONS kill switch), the deployment MUST mount a
 * SEALED lesson scorecard (never baked into the image) and inject this
 * image's own digest. Boot then requires ALL of:
 *
 *   - LESSON_SCORECARD_PATH set and readable JSON
 *   - LESSON_IMAGE_DIGEST set, well-formed, and equal to the scorecard's
 *     imageDigest (the eval certified EXACTLY this image; a rebuilt or
 *     mutated image has a different digest and is therefore uncertified)
 *   - scorecard schema-valid (schema v1, docs/quality/
 *     generated-lesson-scorecard.schema.json) with status "certified"
 *     ("uncertified-local" certifies nothing, ever)
 *   - boundModelPolicy == MODEL_POLICY_VERSION and promptVersion ==
 *     LESSON_PROMPT_VERSION and lessonSchemaVersion == LESSON_SCHEMA_VERSION
 *     of THIS build (a prompt/policy/schema bump invalidates certification)
 *   - every required gate (safety, prompt_injection, pii, readability,
 *     answer_correctness, no_answer_leakage, accessibility,
 *     curriculum_adherence) present with pass=true
 *   - sealedAt parseable and the sha256 self-hash intact (sha256 over the
 *     canonical JSON of the scorecard with the "sha256" field removed —
 *     any post-seal edit breaks it)
 *
 * On ANY violation: production/staging refuses to start (throws
 * LessonCertificationBootError); dev logs and forces
 * AIVO_LESSON_SCRIPT_MODE=authored_only in-process.
 *
 * A process that generates nothing needs no scorecard: authored_only (a
 * deployment PENDING CERTIFICATION — the target is llm_required), and an
 * llm mode held by the kill switch, which serves no fresh lesson at all
 * (lessonServingDecision().state === "paused"). Releasing the switch is an
 * env change and a restart, so this gate runs again before anything is
 * generated. llm_preferred is refused outright in production/staging by
 * assertLessonScriptModeBoot (the authored fallback is not deployable).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  LESSON_SCRIPT_MODE_ENV,
  assertLessonScriptModeBoot,
  type EnvSource,
  type LessonScriptMode,
} from "../services/lesson-script-mode.js";
import {
  LESSON_PROMPT_VERSION,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
} from "../services/lesson-script-versions.js";

export const SCORECARD_SCHEMA_VERSION = 1;
export const SCORECARD_PATH_ENV = "LESSON_SCORECARD_PATH";
export const IMAGE_DIGEST_ENV = "LESSON_IMAGE_DIGEST";

export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

/** Every gate a sealed lesson scorecard must show passing. */
export const REQUIRED_GATES = [
  "safety",
  "prompt_injection",
  "pii",
  "readability",
  "answer_correctness",
  // BX09: no learner-visible pre-answer copy states the step's answer
  // (shared @aivo/answer-withholding validator). Adding it invalidates every
  // scorecard sealed before it existed — re-certify, by design.
  "no_answer_leakage",
  "accessibility",
  "curriculum_adherence",
] as const;
export type LessonGate = (typeof REQUIRED_GATES)[number];

export class LessonCertificationBootError extends Error {}

function isProdLike(env: EnvSource): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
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
 * Full structural validation of a v1 lesson scorecard requiring status
 * "certified" AND binding to THIS build's prompt/model-policy/schema
 * versions. Returns error strings; empty = valid.
 */
export function validateLessonScorecard(card: unknown): string[] {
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
    "lessonSchemaVersion",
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
  if (c.boundModelPolicy !== MODEL_POLICY_VERSION) {
    errors.push(
      `scorecard: boundModelPolicy ${JSON.stringify(c.boundModelPolicy)} != this build's ` +
        `MODEL_POLICY_VERSION "${MODEL_POLICY_VERSION}" — the model policy changed since certification; re-certify`,
    );
  }
  if (c.promptVersion !== LESSON_PROMPT_VERSION) {
    errors.push(
      `scorecard: promptVersion ${JSON.stringify(c.promptVersion)} != this build's ` +
        `LESSON_PROMPT_VERSION "${LESSON_PROMPT_VERSION}" — the prompt changed since certification; re-certify`,
    );
  }
  if (c.lessonSchemaVersion !== LESSON_SCHEMA_VERSION) {
    errors.push(
      `scorecard: lessonSchemaVersion ${JSON.stringify(c.lessonSchemaVersion)} != this build's ` +
        `LESSON_SCHEMA_VERSION "${LESSON_SCHEMA_VERSION}" — the script schema changed since certification; re-certify`,
    );
  }
  if (typeof c.imageDigest !== "string" || !DIGEST_RE.test(c.imageDigest)) {
    errors.push(`scorecard: imageDigest is not a valid sha256 image digest: ${JSON.stringify(c.imageDigest)}`);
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

/** All the reasons this environment is NOT certified for llm lesson modes. */
export function collectLessonCertificationErrors(
  env: EnvSource,
  readFile: (path: string) => string = (p) => readFileSync(p, "utf8"),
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
      `${SCORECARD_PATH_ENV} is not set — a sealed lesson scorecard must be mounted at deploy time, ` +
        "never baked into the image (docs/quality/generated-lesson-scorecard.schema.json)",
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

  const schemaErrors = validateLessonScorecard(card);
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

export interface LessonBootVerifyResult {
  /** Effective mode this process will serve with. */
  mode: LessonScriptMode;
  certification: "not-required" | "verified" | "test-bridge" | "forced-authored-only";
  errors: string[];
}

/**
 * The one boot entry point (wired in src/index.ts):
 *   1. validate AIVO_LESSON_SCRIPT_MODE itself (unknown value: prod/staging
 *      throws, dev warns + authored_only);
 *   2. nothing may be generated (authored_only, or an llm mode paused by
 *      the kill switch) → no scorecard required;
 *   3. llm_test_bridge (Prompt T0) → allowed in staging and production ONLY
 *      when AIVO_TEST_BRIDGE_ENABLED=true and AIVO_TEST_BRIDGE_TENANTS has at
 *      least one active tenant (non-bridge tenants still serve authored_only);
 *   4. llm_required (and llm_preferred in dev) → the sealed-scorecard
 *      contract above.
 *      Violation: production/staging throws LessonCertificationBootError;
 *      dev logs and forces AIVO_LESSON_SCRIPT_MODE=authored_only in-process.
 */
export function verifyLessonScorecardBoot(
  env: EnvSource = process.env,
  readFile?: (path: string) => string,
  log: (msg: string) => void = (msg) => console.warn(msg),
): LessonBootVerifyResult {
  const mode = assertLessonScriptModeBoot(env, log);
  if (mode === "authored_only") {
    return { mode, certification: "not-required", errors: [] };
  }
  if (mode === "llm_test_bridge") {
    log(
      "[lesson-certification] mode=llm_test_bridge active — bridge-allowlisted tenants generate via interim test bridge; all other tenants serve authored_only",
    );
    return { mode, certification: "test-bridge", errors: [] };
  }

  const errors = collectLessonCertificationErrors(env, readFile);
  if (errors.length === 0) {
    log(
      `[lesson-certification] verified: mode=${mode} scorecard=${env[SCORECARD_PATH_ENV]} ` +
        `image=${env[IMAGE_DIGEST_ENV]} promptVersion=${LESSON_PROMPT_VERSION} modelPolicy=${MODEL_POLICY_VERSION}`,
    );
    return { mode, certification: "verified", errors: [] };
  }

  const detail = errors.join("; ");
  if (isProdLike(env)) {
    throw new LessonCertificationBootError(
      `learning-svc booted with AIVO_LESSON_SCRIPT_MODE=${mode} but the deployment is not certified ` +
        `for generated lessons: ${detail}. Refusing to start — run the generated-lesson eval against ` +
        "this exact image digest and mount the sealed scorecard " +
        "(docs/quality/generated-lesson-scorecard.schema.json; verify with pnpm lesson:eval:verify).",
    );
  }

  log(
    `[lesson-certification] mode ${mode} requested but certification failed (${detail}) — ` +
      "forcing authored_only for this dev process",
  );
  env[LESSON_SCRIPT_MODE_ENV] = "authored_only";
  return { mode: "authored_only", certification: "forced-authored-only", errors };
}
