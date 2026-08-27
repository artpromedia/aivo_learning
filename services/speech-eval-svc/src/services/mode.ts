/**
 * SPEECH_EVAL_MODE resolution — the single source of truth shared by
 * index.ts (boot-time gate), routes/evaluate.ts (per-request gate), and
 * routes/capabilities.ts (discovery).
 *
 * Only the literal values "live" or "mock" are meaningful. Anything else —
 * unset, blank, a typo — resolves to `undefined`, NEVER to "mock": mock
 * scoring is an explicit dev/test opt-in, it is never a silent default.
 * (Previously `evaluate.ts` defaulted an unset env var to "mock", which is
 * exactly the silent-default this resolver forbids.) Boot and the route
 * both still refuse to serve mock in production even if this resolver is
 * bypassed or fed the raw env var directly — see `assertProductionReady`.
 */
export type SpeechEvalMode = "live" | "mock";

export function resolveSpeechEvalMode(
  env: NodeJS.ProcessEnv = process.env,
): SpeechEvalMode | undefined {
  const raw = (env.SPEECH_EVAL_MODE ?? "").trim().toLowerCase();
  if (raw === "live") return "live";
  if (raw === "mock") return "mock";
  return undefined;
}

/**
 * True only when SPEECH_EVAL_MODE is explicitly "mock". Unset/blank/typo'd
 * values are never mock — they fall through to the live path, which
 * honestly reports `unavailable` when no ASR provider is configured
 * instead of silently fabricating a score.
 */
export function isMockMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return resolveSpeechEvalMode(env) === "mock";
}

export function isProduction(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production";
}

export interface ProductionReadinessProblem {
  reason: "mock-mode-forbidden" | "mode-unset-or-invalid" | "no-asr-provider-configured";
  message: string;
}

/**
 * Boot-time (and defense-in-depth request-time) production gate. Returns the
 * first problem found, or `null` when production may serve live traffic.
 * Pure and synchronous so it is unit-testable without starting a server or
 * touching the network — index.ts's start() calls this and throws fatally.
 */
export function assertProductionReady(input: {
  env?: NodeJS.ProcessEnv;
  providerName: string;
}): ProductionReadinessProblem | null {
  const env = input.env ?? process.env;
  if (!isProduction(env)) return null;

  const mode = resolveSpeechEvalMode(env);
  if (mode === "mock") {
    return {
      reason: "mock-mode-forbidden",
      message: "SPEECH_EVAL_MODE=mock is forbidden in production; placeholder scores are forbidden.",
    };
  }
  if (mode !== "live") {
    return {
      reason: "mode-unset-or-invalid",
      message:
        "SPEECH_EVAL_MODE=live is required in production (unset/invalid values are forbidden); placeholder scores are forbidden.",
    };
  }
  if (input.providerName === "null") {
    return {
      reason: "no-asr-provider-configured",
      message: "A configured ASR_PROVIDER with valid credentials is required in production",
    };
  }
  return null;
}
