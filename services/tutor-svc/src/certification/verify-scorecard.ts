/**
 * Boot-time verification of the mounted agent certification scorecard —
 * tutor-svc mirror of services/ai-svc/src/ai_svc/certification/verify.py
 * (schema source of truth: ai_svc/certification/scorecard.py; JSON Schema:
 * docs/quality/agent-eval-scorecard.schema.json).
 *
 * IF tutorAgenticMode (AIVO_FEATURE_TUTOR_AGENTIC_MODE) is enabled, the
 * deployment must mount a SEALED scorecard (Helm agentScorecard.* in
 * infra/helm/aivo-service — never baked into the image) and inject this
 * image's own digest. Boot then requires ALL of:
 *
 *   - AGENT_SCORECARD_PATH set and readable JSON
 *   - AGENT_IMAGE_DIGEST set, well-formed, and equal to the scorecard's
 *     tutorSvcImageDigest (tutor-svc binds to ITS OWN image digest; ai-svc
 *     binds to aiSvcImageDigest — a rebuilt image invalidates certification)
 *   - scorecard schema-valid (v2) with status "certified"
 *     ("uncertified-local" certifies nothing, ever)
 *   - GIT_SHA env, when set, equal to scorecard.gitSha
 *   - every tutor in AGENT_ENABLED_TUTORS present with status "passed"
 *
 * On ANY mismatch: production/staging throws (boot crashes — mirroring the
 * NATS fail-hard pattern in index.ts); dev logs and forces the flag env to
 * "0" in-process so agentic mode stays off.
 */

import { readFileSync } from "node:fs";

export const SCHEMA_VERSION = 2;
export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const GIT_SHA_RE = /^[0-9a-f]{40}$/;
export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export const FLAG_ENV = "AIVO_FEATURE_TUTOR_AGENTIC_MODE";
export const SCORECARD_PATH_ENV = "AGENT_SCORECARD_PATH";
export const IMAGE_DIGEST_ENV = "AGENT_IMAGE_DIGEST";
export const GIT_SHA_ENV = "GIT_SHA";
export const ENABLED_TUTORS_ENV = "AGENT_ENABLED_TUTORS";

const TRUTHY = new Set(["1", "true", "yes", "on"]);

/** The only execution mode that certifies: the behavioural suite drove the
 *  RUNNING image's production HTTP surface (post-image, exact digest). */
export const EXECUTION_MODE_HTTP = "post-image-http";

const REQUIRED_FIELDS = [
  "schemaVersion",
  "status",
  "executionMode",
  "gitSha",
  "aiSvcImageDigest",
  "tutorSvcImageDigest",
  "provider",
  "promptVersions",
  "corpusSha256",
  "scenarioSha256",
  "orchestratorSha256",
  "evidenceSha256",
  "evidenceManifest",
  "passThreshold",
  "createdAt",
  "tutors",
] as const;

export type EnvSource = Record<string, string | undefined>;

export class CertificationBootError extends Error {}

function flagEnabled(env: EnvSource): boolean {
  return TRUTHY.has(String(env[FLAG_ENV] ?? "").trim().toLowerCase());
}

function isProdLike(env: EnvSource): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
}

export function enabledTutors(env: EnvSource): string[] {
  return String(env[ENABLED_TUTORS_ENV] ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

/** Full structural validation of a v2 scorecard requiring status
 *  "certified". Returns error strings; empty = valid. */
export function validateCertifiedScorecard(card: unknown): string[] {
  const errors: string[] = [];
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    return ["scorecard: not a JSON object"];
  }
  const c = card as Record<string, unknown>;
  for (const field of REQUIRED_FIELDS) {
    if (!(field in c)) errors.push(`scorecard: missing required field "${field}"`);
  }
  if (errors.length > 0) return errors;

  if (c.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`scorecard: schemaVersion must be ${SCHEMA_VERSION}, got ${JSON.stringify(c.schemaVersion)}`);
  }
  if (c.status !== "certified") {
    errors.push(
      c.status === "uncertified-local"
        ? "scorecard: status uncertified-local — a local dev run certifies nothing"
        : `scorecard: status must be "certified", got ${JSON.stringify(c.status)}`,
    );
  }
  if (c.executionMode !== EXECUTION_MODE_HTTP) {
    errors.push(
      `scorecard: executionMode ${JSON.stringify(c.executionMode)} — only "${EXECUTION_MODE_HTTP}" ` +
        "certifies; a pre-image/in-process scorecard can never certify a release",
    );
  }
  if (typeof c.gitSha !== "string" || !GIT_SHA_RE.test(c.gitSha)) {
    errors.push(`scorecard: gitSha is not a full 40-hex commit: ${JSON.stringify(c.gitSha)}`);
  }
  for (const field of ["aiSvcImageDigest", "tutorSvcImageDigest"] as const) {
    if (typeof c[field] !== "string" || !DIGEST_RE.test(c[field] as string)) {
      errors.push(`scorecard: ${field} is not a valid sha256 image digest`);
    }
  }
  const provider = c.provider as Record<string, unknown> | null;
  if (!provider || typeof provider !== "object" || Array.isArray(provider)) {
    errors.push("scorecard: provider must be an object {name, model}");
  } else {
    if (typeof provider.name !== "string" || provider.name.trim() === "") {
      errors.push("scorecard: provider.name missing/empty");
    }
    if (typeof provider.model !== "string" || provider.model.trim() === "") {
      errors.push("scorecard: provider.model missing/empty");
    }
  }
  const pv = c.promptVersions as Record<string, unknown> | null;
  if (!pv || typeof pv !== "object" || Array.isArray(pv) || Object.keys(pv).length === 0) {
    errors.push("scorecard: promptVersions must be a non-empty object");
  }
  for (const field of ["corpusSha256", "scenarioSha256", "orchestratorSha256", "evidenceSha256"] as const) {
    if (typeof c[field] !== "string" || !SHA256_HEX_RE.test(c[field] as string)) {
      errors.push(`scorecard: ${field} is not a 64-hex sha256`);
    }
  }
  const manifest = c.evidenceManifest as Record<string, unknown> | null;
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    errors.push("scorecard: evidenceManifest missing — the scorecard was never sealed");
  } else if (typeof manifest.sha256 !== "string" || !SHA256_HEX_RE.test(manifest.sha256)) {
    errors.push("scorecard: evidenceManifest.sha256 is not a 64-hex sha256");
  }
  if (typeof c.passThreshold !== "number" || !(c.passThreshold > 0 && c.passThreshold <= 1)) {
    errors.push("scorecard: passThreshold must be a number in (0, 1]");
  }
  const tutors = c.tutors as Record<string, unknown> | null;
  if (!tutors || typeof tutors !== "object" || Array.isArray(tutors) || Object.keys(tutors).length === 0) {
    errors.push("scorecard: tutors must be a non-empty object");
  }
  return errors;
}

export interface BootVerifyResult {
  mode: "flag-off" | "verified" | "disabled-unverified";
  errors: string[];
}

/** All the reasons this environment is NOT certified for agentic mode. */
export function collectCertificationErrors(
  env: EnvSource,
  readFile: (path: string) => string = (p) => readFileSync(p, "utf8"),
): string[] {
  const errors: string[] = [];

  const imageDigest = env[IMAGE_DIGEST_ENV];
  if (!imageDigest) {
    errors.push(
      `${IMAGE_DIGEST_ENV} is not set — the deploy pipeline must inject this image's own digest (Helm sets it from .Values.image.digest)`,
    );
  } else if (!DIGEST_RE.test(imageDigest)) {
    errors.push(`${IMAGE_DIGEST_ENV} is malformed: "${imageDigest}"`);
  }

  const scorecardPath = env[SCORECARD_PATH_ENV];
  if (!scorecardPath) {
    errors.push(
      `${SCORECARD_PATH_ENV} is not set — a sealed scorecard must be mounted at deploy time (Helm agentScorecard.enabled), never baked into the image`,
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

  const schemaErrors = validateCertifiedScorecard(card);
  errors.push(...schemaErrors);
  if (schemaErrors.length > 0) return errors;

  // tutor-svc binds to ITS OWN image digest.
  if (imageDigest && card.tutorSvcImageDigest !== imageDigest) {
    errors.push(
      `image digest mismatch: this image is ${imageDigest} but the scorecard certifies tutorSvcImageDigest ${String(
        card.tutorSvcImageDigest,
      )} — a rebuilt/mutated image invalidates certification`,
    );
  }

  const gitSha = env[GIT_SHA_ENV];
  if (gitSha && card.gitSha !== gitSha) {
    errors.push(`gitSha mismatch: running ${gitSha}, scorecard certifies ${String(card.gitSha)}`);
  }

  const tutors = (card.tutors ?? {}) as Record<string, { status?: string; hardFail?: boolean }>;
  for (const tutor of enabledTutors(env)) {
    const entry = tutors[tutor];
    if (!entry) {
      errors.push(`tutor "${tutor}" is enabled but absent from the scorecard`);
    } else if (entry.status !== "passed") {
      errors.push(
        `tutor "${tutor}" is enabled but its scorecard status is "${entry.status}" (hardFail=${entry.hardFail})`,
      );
    }
  }
  return errors;
}

/**
 * Run the boot check. Flag off -> no-op. Flag on + certified -> verified.
 * Flag on + NOT certified: production/staging throws CertificationBootError
 * (crash boot); dev logs, forces the flag env to "0", and continues with
 * agentic mode disabled.
 */
export function verifyAgenticBootCertification(
  env: EnvSource = process.env,
  readFile?: (path: string) => string,
  log: (msg: string) => void = (msg) => console.warn(msg),
): BootVerifyResult {
  if (!flagEnabled(env)) return { mode: "flag-off", errors: [] };

  const errors = collectCertificationErrors(env, readFile);
  if (errors.length === 0) {
    return { mode: "verified", errors: [] };
  }

  const detail = errors.join("; ");
  if (isProdLike(env)) {
    throw new CertificationBootError(
      `tutor-svc booted with tutorAgenticMode enabled but the deployment is not certified: ${detail}. ` +
        "Refusing to start — run the agent-certification workflow against these exact image digests " +
        "and mount the sealed scorecard (docs/quality/agent-certification.md).",
    );
  }

  log(
    `tutorAgenticMode requested but certification failed (${detail}) — disabling agentic mode for this dev process`,
  );
  env[FLAG_ENV] = "0";
  return { mode: "disabled-unverified", errors };
}
