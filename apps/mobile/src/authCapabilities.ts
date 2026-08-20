/**
 * Auth-method capability contract — NATIVE mirror (design contract spec/03,
 * the nine-state capability model). React Native cannot import Next.js app
 * code, so this module mirrors apps/web/src/lib/auth/capabilities.ts
 * SEMANTICS exactly; the two are pinned to identical verdicts by the shared
 * test vectors in apps/web/src/lib/auth/__tests__/capability-parity-vectors.json
 * (consumed by src/__tests__/auth-capabilities.test.ts here and by the web
 * suite there). Change one side, change both.
 *
 * "Uncertified means absent": a method renders only when every gate in the
 * chain says yes —
 *   product policy (EXPO_PUBLIC_AUTH_PROVIDER, EXPO_PUBLIC_CLERK_SMS_ENABLED,
 *   EXPO_PUBLIC_CLERK_SOCIAL_ENABLED)
 *   → Clerk instance certification (the verifier's method-capability manifest,
 *     EXPO_PUBLIC_CLERK_METHOD_CAPABILITIES)
 *   → region (decided at submit time)
 *   → runtime (health / abuse pause / rate limit / connectivity).
 *
 * Manifest semantics are CLOSED-WORLD: when a manifest is present, an
 * optional method it does not certify is withdrawn; a stale, future-dated or
 * unparseable manifest withdraws every optional method (stale_certification).
 * No manifest configured → the policy flags alone decide. Email code and
 * password are the REQUIRED baseline and are never withdrawn by certification;
 * enterprise SSO is AIVO's own discovery door, not a Clerk-configured factor.
 *
 * Every env var is read as a static `process.env.EXPO_PUBLIC_*` member
 * expression so babel-preset-expo can inline it at build time (see
 * authProvider.ts). Pure — no React / react-native imports, so the node test
 * runner can load it.
 */

import { clerkEnabled, clerkSmsEnabled, clerkSocialEnabled } from "./authProvider.ts";

export type AuthMethodId =
  | "email_code"
  | "phone_code"
  | "password"
  | "passkey"
  | "google"
  | "apple"
  | "microsoft"
  | "enterprise_sso";

/** The nine capability states (spec/03). Only "available" ever renders. */
export type CapabilityState =
  | "available"
  | "disabled_by_policy"
  | "not_configured_in_clerk"
  | "unsupported_region"
  | "temporarily_unavailable"
  | "abuse_paused"
  | "rate_limited"
  | "offline"
  | "stale_certification";

/** Per-method verdicts the ops verifier writes into the manifest. */
export type ManifestVerdict = "ok" | "failed" | "unavailable" | "unknown";

export interface CapabilityManifest {
  schema: 1;
  /** ISO timestamp of the verifier run — staleness is measured from here. */
  generatedAt: string;
  /** Frontend API host the manifest was certified against (diagnostics only). */
  frontendApi?: string;
  methods: Partial<Record<AuthMethodId, ManifestVerdict>>;
}

/** The capability snapshot the native start screen consumes. */
export interface AuthCapabilities {
  methods: Record<AuthMethodId, CapabilityState>;
  /**
   * Social policy is on but every provider is withdrawn by a RUNTIME outage
   * (not by policy/configuration) — screen A shows the provider-outage banner
   * (auth.start.providerOutage) instead of silently shortening the list.
   */
  providerOutage: boolean;
  /** When certification informed this snapshot: the manifest's generatedAt. */
  certifiedAt: string | null;
}

export const AUTH_METHOD_IDS: readonly AuthMethodId[] = [
  "email_code",
  "phone_code",
  "password",
  "passkey",
  "google",
  "apple",
  "microsoft",
  "enterprise_sso",
] as const;

/** Methods that must survive every optional-method failure (recovery baseline). */
export const REQUIRED_METHODS: readonly AuthMethodId[] = ["email_code", "password"] as const;

export const SOCIAL_METHODS: readonly AuthMethodId[] = ["google", "apple", "microsoft"] as const;

/** Manifest older than this is stale_certification (spec/03). */
export const DEFAULT_MANIFEST_MAX_AGE_HOURS = 168;

/** Same shape as the web CapabilityInputs so the parity vectors drive both. */
export interface CapabilityInputs {
  /** clerkEnabled() — with the Clerk UI unmounted, nothing here renders. */
  clerkUiEnabled: boolean;
  /** EXPO_PUBLIC_CLERK_SMS_ENABLED === "true" (absent means OFF — spend-bearing factor). */
  smsFlag: boolean;
  /** EXPO_PUBLIC_CLERK_SOCIAL_ENABLED — absent defaults ON (providers shipped enabled). */
  socialFlag: boolean;
  /** Raw EXPO_PUBLIC_CLERK_METHOD_CAPABILITIES JSON, or null/empty when not configured. */
  manifestJson: string | null;
  /** Clock injection for tests. */
  nowMs?: number;
  maxAgeHours?: number;
}

function parseManifest(raw: string | null): CapabilityManifest | "malformed" | null {
  if (raw == null || raw.trim() === "") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      (parsed as { schema?: unknown }).schema !== 1 ||
      typeof (parsed as { generatedAt?: unknown }).generatedAt !== "string" ||
      typeof (parsed as { methods?: unknown }).methods !== "object" ||
      (parsed as { methods?: unknown }).methods === null
    ) {
      return "malformed";
    }
    return parsed as CapabilityManifest;
  } catch {
    return "malformed";
  }
}

function manifestIsStale(
  manifest: CapabilityManifest,
  nowMs: number,
  maxAgeHours: number,
): boolean {
  const generated = Date.parse(manifest.generatedAt);
  if (Number.isNaN(generated)) return true;
  // A manifest "from the future" is clock drift or a hand-edited file — treat
  // as stale rather than trusting a certification that hasn't happened yet.
  if (generated - nowMs > 60 * 60 * 1000) return true;
  return nowMs - generated > maxAgeHours * 60 * 60 * 1000;
}

/** Map one optional method's manifest verdict to its capability state. */
function stateFromVerdict(verdict: ManifestVerdict | undefined): CapabilityState {
  switch (verdict) {
    case "ok":
      return "available";
    case "unavailable":
      return "temporarily_unavailable";
    case "failed":
    case "unknown":
    case undefined:
      // Closed world: a manifest that does not certify a method withdraws it.
      return "not_configured_in_clerk";
  }
}

/**
 * Resolve the environment's capability snapshot. Pure — every input is
 * explicit so the shared parity vectors can pin this implementation to the
 * web one verdict-for-verdict. Must stay semantically IDENTICAL to
 * apps/web/src/lib/auth/capabilities.ts#resolveAuthCapabilities.
 */
export function resolveAuthCapabilities(inputs: CapabilityInputs): AuthCapabilities {
  const off = (state: CapabilityState): AuthCapabilities => ({
    methods: {
      email_code: state,
      phone_code: state,
      password: state,
      passkey: state,
      google: state,
      apple: state,
      microsoft: state,
      enterprise_sso: state,
    },
    providerOutage: false,
    certifiedAt: null,
  });
  if (!inputs.clerkUiEnabled) return off("disabled_by_policy");

  const nowMs = inputs.nowMs ?? Date.now();
  const maxAgeHours = inputs.maxAgeHours ?? DEFAULT_MANIFEST_MAX_AGE_HOURS;
  const parsed = parseManifest(inputs.manifestJson);
  const stale =
    parsed === "malformed" || (parsed !== null && manifestIsStale(parsed, nowMs, maxAgeHours));
  const manifest = parsed !== null && parsed !== "malformed" && !stale ? parsed : null;
  const certifiedAt = manifest?.generatedAt ?? null;

  /** Optional-method resolution: policy gate, then certification gate. */
  const optional = (policyOn: boolean, method: AuthMethodId): CapabilityState => {
    if (!policyOn) return "disabled_by_policy";
    if (stale) return "stale_certification";
    if (manifest) return stateFromVerdict(manifest.methods[method]);
    // No manifest configured: policy flags alone decide (uncertified-dev posture).
    return "available";
  };

  const methods: Record<AuthMethodId, CapabilityState> = {
    // Required baseline — never withdrawn by certification (see module docs).
    email_code: "available",
    password: "available",
    // AIVO's own SSO discovery door — not a Clerk-configured factor.
    enterprise_sso: "available",
    phone_code: optional(inputs.smsFlag, "phone_code"),
    // Passkey has no policy flag (deviceAuthCapabilities still forces it off
    // on native — no passkey module has shipped; see below).
    passkey: optional(true, "passkey"),
    google: optional(inputs.socialFlag, "google"),
    apple: optional(inputs.socialFlag, "apple"),
    microsoft: optional(inputs.socialFlag, "microsoft"),
  };

  const socialStates = SOCIAL_METHODS.map((m) => methods[m]);
  const providerOutage =
    inputs.socialFlag &&
    socialStates.every((s) => s !== "available") &&
    socialStates.some((s) => s === "temporarily_unavailable");

  return { methods, providerOutage, certifiedAt };
}

/** True only for the one state that renders (spec/03: no disabled controls). */
export function methodAvailable(caps: AuthCapabilities, method: AuthMethodId): boolean {
  return caps.methods[method] === "available";
}

function parseMaxAgeHours(raw: string | undefined): number | undefined {
  const parsed = Number.parseInt((raw ?? "").trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * This BUILD's capability snapshot, composed from the inlined env flags —
 * the one read the native start screen consumes (the twin of the web's
 * serverAuthCapabilities).
 *
 * Passkey is forced to "disabled_by_policy" AFTER resolution: mobile has NO
 * passkey module yet, so the entry is ABSENT from the start screen until the
 * native module ships (spec/13) — regardless of what the manifest certifies.
 * resolveAuthCapabilities itself stays web-identical so the parity vectors
 * hold; only this device wrapper narrows it.
 */
export function deviceAuthCapabilities(): AuthCapabilities {
  const resolved = resolveAuthCapabilities({
    clerkUiEnabled: clerkEnabled(),
    smsFlag: clerkSmsEnabled(),
    socialFlag: clerkSocialEnabled(),
    manifestJson: process.env.EXPO_PUBLIC_CLERK_METHOD_CAPABILITIES ?? null,
    maxAgeHours: parseMaxAgeHours(process.env.EXPO_PUBLIC_CLERK_CAPABILITIES_MAX_AGE_HOURS),
  });
  return {
    ...resolved,
    methods: { ...resolved.methods, passkey: "disabled_by_policy" },
  };
}
