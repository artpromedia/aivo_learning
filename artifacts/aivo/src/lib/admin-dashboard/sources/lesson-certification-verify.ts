/**
 * Generated-lesson certification — PURE resolution + seal verification.
 *
 * Kept free of `server-only` and of any filesystem access so the rules are
 * unit-testable; the reader (lesson-certification.ts) supplies real bytes.
 *
 * Mirrors two service-side contracts the Next app cannot import:
 *   - the serve-mode resolver
 *     (services/learning-svc/src/services/lesson-script-mode.ts): unset means
 *     authored_only, an explicitly-falsy AIVO_FEATURE_GENERATED_LESSONS kill
 *     switch forces authored_only, an unknown value is NOT normalized away;
 *   - the sealed-scorecard self-hash
 *     (services/learning-svc/src/certification/verify-lesson-scorecard.ts):
 *     sha256 over the canonical JSON body with the `sha256` field removed.
 *     A card whose seal does not verify certifies nothing, so its versions are
 *     never shown.
 */
import { createHash } from "node:crypto";

export const LESSON_SCRIPT_MODE_ENV = "AIVO_LESSON_SCRIPT_MODE";
export const GENERATED_LESSONS_FLAG_ENV = "AIVO_FEATURE_GENERATED_LESSONS";
export const SCORECARD_PATH_ENV = "LESSON_SCORECARD_PATH";

export const LESSON_SCRIPT_MODES = ["llm_required", "llm_preferred", "authored_only"] as const;
export type LessonScriptMode = (typeof LESSON_SCRIPT_MODES)[number];

const FALSY = new Set(["0", "false", "no", "off", ""]);

export type EnvSource = Record<string, string | undefined>;

export interface ResolvedServeMode {
  /** Effective mode; null when the configured value is not a known mode. */
  mode: LessonScriptMode | null;
  /** The raw env value when one was set (so a bad value can be shown verbatim). */
  raw: string | null;
  killSwitch: boolean;
}

/** Effective serve mode for lesson content. */
export function resolveServeMode(env: EnvSource): ResolvedServeMode {
  const flag = env[GENERATED_LESSONS_FLAG_ENV];
  const killSwitch = flag !== undefined && flag !== null && FALSY.has(String(flag).trim().toLowerCase());
  const raw = env[LESSON_SCRIPT_MODE_ENV];
  if (raw === undefined || raw === null || raw.trim() === "") {
    return { mode: "authored_only", raw: null, killSwitch };
  }
  const normalized = raw.trim().toLowerCase();
  if (!(LESSON_SCRIPT_MODES as readonly string[]).includes(normalized)) {
    return { mode: null, raw, killSwitch };
  }
  if (killSwitch) return { mode: "authored_only", raw, killSwitch };
  return { mode: normalized as LessonScriptMode, raw, killSwitch };
}

/** The four identity fields the district card names, straight off the card. */
export interface ScorecardIdentity {
  modelPolicy: string | null;
  promptFamily: string | null;
  schema: string | null;
  evaluator: string | null;
}

export const EMPTY_IDENTITY: ScorecardIdentity = {
  modelPolicy: null,
  promptFamily: null,
  schema: null,
  evaluator: null,
};

export type CertificationReason =
  | "path_unset"
  | "unreadable"
  | "invalid_json"
  | "seal_missing"
  | "seal_mismatch";

export interface ScorecardVerdict {
  ok: boolean;
  reason: CertificationReason | null;
  identity: ScorecardIdentity;
  status: string | null;
  sealedAt: string | null;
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

/**
 * Parse + seal-verify a scorecard document. Both canonical forms the platform
 * seals with are accepted (recursively key-sorted JSON, and file-order JSON
 * with `sha256` appended last); anything else is reported as a mismatch.
 */
export function verifySealedScorecard(raw: string | null): ScorecardVerdict {
  const miss = (reason: CertificationReason): ScorecardVerdict => ({
    ok: false,
    reason,
    identity: EMPTY_IDENTITY,
    status: null,
    sealedAt: null,
  });
  if (raw === null) return miss("unreadable");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return miss("invalid_json");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return miss("invalid_json");
  const doc = parsed as Record<string, unknown>;
  const seal = doc.sha256;
  if (typeof seal !== "string" || !/^[0-9a-f]{64}$/.test(seal)) return miss("seal_missing");
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc)) if (k !== "sha256") body[k] = v;
  const sorted = createHash("sha256").update(JSON.stringify(sortKeysDeep(body))).digest("hex");
  const fileOrder = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  if (seal !== sorted && seal !== fileOrder) return miss("seal_mismatch");

  const str = (key: string): string | null => {
    const v = doc[key];
    return typeof v === "string" && v.trim() !== "" ? v : null;
  };
  return {
    ok: true,
    reason: null,
    identity: {
      modelPolicy: str("boundModelPolicy") ?? str("modelPolicyVersion"),
      promptFamily: str("promptVersion"),
      schema: str("lessonSchemaVersion") ?? str("schema"),
      evaluator: str("evaluatorVersion"),
    },
    status: str("status"),
    sealedAt: str("sealedAt") ?? str("generatedAt"),
  };
}

export interface LessonCertificationRead {
  /** Effective serve mode; null when the env value is not a known mode. */
  serveMode: LessonScriptMode | null;
  serveModeRaw: string | null;
  killSwitchEngaged: boolean;
  /**
   * certified      — a sealed, self-hash-verified scorecard is mounted
   * not_certified  — no scorecard readable, or the seal did not verify
   * not_required   — authored_only: generation is off, no scorecard needed
   */
  certification: "certified" | "not_certified" | "not_required";
  /** Populated ONLY for a verified seal; otherwise every field is null. */
  identity: ScorecardIdentity;
  scorecardStatus: string | null;
  sealedAt: string | null;
  /** Machine reason a scorecard is not being trusted; null when it is. */
  reason: CertificationReason | null;
}

/**
 * Compose the certification posture from an already-resolved mode and an
 * already-read scorecard verdict (null = no path configured).
 */
export function composeCertification(
  resolved: ResolvedServeMode,
  verdict: ScorecardVerdict | null,
): LessonCertificationRead {
  const certification: LessonCertificationRead["certification"] = verdict?.ok
    ? "certified"
    : resolved.mode === "authored_only"
      ? "not_required"
      : "not_certified";
  return {
    serveMode: resolved.mode,
    serveModeRaw: resolved.raw,
    killSwitchEngaged: resolved.killSwitch,
    certification,
    identity: verdict?.ok ? verdict.identity : EMPTY_IDENTITY,
    scorecardStatus: verdict?.ok ? verdict.status : null,
    sealedAt: verdict?.ok ? verdict.sealedAt : null,
    reason: verdict ? verdict.reason : "path_unset",
  };
}
