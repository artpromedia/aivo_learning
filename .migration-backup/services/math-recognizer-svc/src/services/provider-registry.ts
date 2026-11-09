/**
 * Provider registry + env-driven selection seam.
 *
 * `MATH_RECOGNIZER_PROVIDER` selects the bound recognition provider. Today
 * the only registered provider is the deterministic rule-based fallback; a
 * production ML/vision provider binds here (register a factory) once one
 * exists and has been evaluated. Selecting an unregistered provider yields
 * an UNBOUND resolution — the recognize route then fails closed with 503
 * instead of silently substituting the fallback, and the capability
 * endpoint reports the truth.
 */
import { RuleBasedMathRecognizer } from "./rule-based-recognizer.js";
import type { MathRecognizerProvider, ProviderDescriptor } from "./provider-interface.js";

export const MATH_RECOGNIZER_PROVIDER_ENV = "MATH_RECOGNIZER_PROVIDER";
export const DEFAULT_PROVIDER_ID = "rule-based";

const PROVIDER_FACTORIES: Record<string, () => MathRecognizerProvider> = {
  [DEFAULT_PROVIDER_ID]: () => new RuleBasedMathRecognizer(),
};

export function registeredProviderIds(): string[] {
  return Object.keys(PROVIDER_FACTORIES);
}

export function isRegisteredProvider(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(PROVIDER_FACTORIES, id.trim().toLowerCase());
}

/** Descriptor substituted for injected providers that do not describe
 * themselves; deliberately claims nothing. */
export const UNKNOWN_PROVIDER_DESCRIPTOR: ProviderDescriptor = {
  id: "injected",
  version: "0.0.0",
  kind: "unknown",
  description: "Injected provider without a self-description.",
  inputModes: {},
};

export interface ProviderResolution {
  /** What was asked for (env value, or the default). */
  requested: string;
  source: "env" | "default" | "injected";
  /** Bound provider, or null when the requested provider is not registered. */
  provider: MathRecognizerProvider | null;
  descriptor: ProviderDescriptor | null;
}

export function resolveMathProvider(
  env: NodeJS.ProcessEnv = process.env,
): ProviderResolution {
  const raw = env[MATH_RECOGNIZER_PROVIDER_ENV]?.trim().toLowerCase();
  const requested = raw || DEFAULT_PROVIDER_ID;
  const factory = PROVIDER_FACTORIES[requested];
  if (!factory) {
    return { requested, source: raw ? "env" : "default", provider: null, descriptor: null };
  }
  const provider = factory();
  return {
    requested,
    source: raw ? "env" : "default",
    provider,
    descriptor: provider.descriptor ?? UNKNOWN_PROVIDER_DESCRIPTOR,
  };
}

export function resolutionForInjected(provider: MathRecognizerProvider): ProviderResolution {
  return {
    requested: provider.descriptor?.id ?? "injected",
    source: "injected",
    provider,
    descriptor: provider.descriptor ?? UNKNOWN_PROVIDER_DESCRIPTOR,
  };
}
