import "server-only";

/**
 * Generated-lesson certification identity for the district console
 * (ADR 0014 Decision 6; design "District" lens → Content certification).
 *
 * The card states WHAT is serving and UNDER WHICH sealed scorecard. Every
 * identifier comes from the real serve-mode / certification configuration —
 * there is no fallback identity and nothing is invented:
 *
 *   AIVO_LESSON_SCRIPT_MODE          the serve mode in force
 *                                    (authored_only | llm_preferred | llm_required)
 *   AIVO_FEATURE_GENERATED_LESSONS   back-compat kill switch: explicitly falsy
 *                                    forces authored_only regardless of the mode
 *   LESSON_SCORECARD_PATH            the SEALED scorecard mounted at deploy time
 *                                    (never baked into an image)
 *
 * The scorecard supplies the four identity fields the console shows —
 * `boundModelPolicy`, `promptVersion`, `lessonSchemaVersion`,
 * `evaluatorVersion` — plus its status and seal time. Those values are shown
 * ONLY when the document's sha256 self-hash verifies (the same canonical
 * key-sorted form learning-svc's verifier computes,
 * services/learning-svc/src/certification/verify-lesson-scorecard.ts): an
 * edited-after-sealing card certifies nothing, so it renders as uncertified
 * rather than as versions someone can trust.
 *
 * When no scorecard is readable the card says "not yet certified" — which is
 * the truth for every authored_only deployment, the platform default and the
 * rollback target for any safety/correctness SLO breach.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { AdminSourceResult } from "@aivo/admin-contracts";

export const LESSON_SCRIPT_MODE_ENV = "AIVO_LESSON_SCRIPT_MODE";
export const GENERATED_LESSONS_FLAG_ENV = "AIVO_FEATURE_GENERATED_LESSONS";
export const SCORECARD_PATH_ENV = "LESSON_SCORECARD_PATH";

export const LESSON_SCRIPT_MODES = ["llm_required", "llm_preferred", "authored_only"] as const;
export type LessonScriptMode = (typeof LESSON_SCRIPT_MODES)[number];

const FALSY = new Set(["0", "false", "no", "off", ""]);

export type EnvSource = Record<string, string | undefined>;

/**
 * Effective serve mode, mirroring learning-svc's resolver
 * (services/learning-svc/src/services/lesson-script-mode.ts): unset defaults
 * to authored_only, an explicitly-falsy kill switch forces authored_only, and
 * an UNKNOWN value is reported as such rather than silently normalized — the
 * console must not claim authored_only for a misconfigured deployment.
 */
export function resolveServeMode(env: EnvSource): { mode: LessonScriptMode | null; raw: string | null; killSwitch: boolean } {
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

/** The four identity fields the card names, straight off the sealed card. */
export interface ScorecardIdentity {
  modelPolicy: string | null;
  promptFamily: string | null;
  schema: string | null;
  evaluator: string | null;
}

export interface LessonCertificationRead {
  /** Effective serve mode; null when the env value is not a known mode. */
  serveMode: LessonScriptMode | null;
  /** The raw env value when it was set (so a bad value can be shown verbatim). */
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
  /** Scorecard `status` string as sealed (e.g. "certified"). */
  scorecardStatus: string | null;
  sealedAt: string | null;
  /** Machine reason a scorecard is not being trusted; null when it is. */
  reason: "path_unset" | "unreadable" | "invalid_json" | "seal_missing" | "seal_mismatch" | null;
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

const EMPTY_IDENTITY: ScorecardIdentity = {
  modelPolicy: null,
  promptFamily: null,
  schema: null,
  evaluator: null,
};

/**
 * Parse + seal-verify a scorecard document. PURE (bytes in, verdict out) so
 * the seal rule is unit-testable without a filesystem.
 */
export function verifySealedScorecard(raw: string | null): {
  ok: boolean;
  reason: LessonCertificationRead["reason"];
  identity: ScorecardIdentity;
  status: string | null;
  sealedAt: string | null;
} {
  const miss = (reason: LessonCertificationRead["reason"]) => ({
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

const SOURCE = "learning-svc config · AIVO_LESSON_SCRIPT_MODE + sealed lesson scorecard";

/**
 * Read the certification posture. Never throws — an unreadable scorecard
 * degrades to "not yet certified" with a machine reason, which is itself the
 * honest answer.
 */
export async function readLessonCertification(
  env: EnvSource = process.env as EnvSource,
  now: Date = new Date(),
  readText: (path: string) => Promise<string> = (p) => readFile(p, "utf8"),
): Promise<AdminSourceResult<LessonCertificationRead>> {
  const readAt = now.toISOString();
  const { mode, raw, killSwitch } = resolveServeMode(env);

  const path = env[SCORECARD_PATH_ENV];
  let verdict: ReturnType<typeof verifySealedScorecard> | null = null;
  if (path) {
    let text: string | null = null;
    try {
      text = await readText(path);
    } catch {
      text = null;
    }
    verdict = verifySealedScorecard(text);
  }

  const certification: LessonCertificationRead["certification"] = verdict?.ok
    ? "certified"
    : mode === "authored_only"
      ? "not_required"
      : "not_certified";

  const data: LessonCertificationRead = {
    serveMode: mode,
    serveModeRaw: raw,
    killSwitchEngaged: killSwitch,
    certification,
    identity: verdict?.ok ? verdict.identity : EMPTY_IDENTITY,
    scorecardStatus: verdict?.ok ? verdict.status : null,
    sealedAt: verdict?.ok ? verdict.sealedAt : null,
    reason: verdict ? verdict.reason : "path_unset",
  };

  return {
    // The configuration itself always READS (env + an optional mounted file);
    // what it says — unknown mode, no scorecard — travels as data, not as a
    // read failure, so the card can state the real posture.
    state: "ok",
    data,
    source: SOURCE,
    readAt,
    ...(data.sealedAt ? { sourceAsOf: data.sealedAt } : {}),
    methodology: "lessonCertification",
  };
}
