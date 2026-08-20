/**
 * Auth-method capability contract (design contract spec/03 — the nine-state
 * capability model). LOAD-BEARING single source of truth for "uncertified
 * means absent": both start screens (web UnifiedStart, native ClerkStart)
 * consume this same semantic contract, so a method that is not certified for
 * this environment is ABSENT from every surface — never greyed out, never an
 * error about "checking codes" for a code that was never sent.
 *
 * A method renders only when every gate in the chain says yes:
 *   product policy (AUTH_PROVIDER, CLERK_SMS_ENABLED, CLERK_SOCIAL_ENABLED)
 *   → Clerk instance certification (the verifier's method-capability manifest)
 *   → region (decided at submit time — unknowable until a number is typed)
 *   → runtime (health / abuse pause / rate limit / connectivity).
 *
 * The certification manifest is produced by scripts/ops/clerk_verify_instance.py
 * (--capabilities-out) against the live Clerk instance and delivered via the
 * CLERK_METHOD_CAPABILITIES env (JSON). Manifest semantics are CLOSED-WORLD:
 * when a manifest is present, an optional method it does not certify is
 * withdrawn; a stale or unparseable manifest withdraws every optional method
 * (stale_certification — treated as uncertified, operator alerted). When no
 * manifest is configured (dev / not-yet-certified environments) the policy
 * flags alone decide, which preserves the pre-manifest behavior.
 *
 * Email code and password are the REQUIRED baseline: they are never withdrawn
 * by an optional method's failure or by manifest staleness — recovery must
 * survive every optional-method outage (spec/03). A manifest claiming the
 * baseline itself failed is a deploy-blocking operator problem (the verifier
 * exits non-zero); the client still renders the baseline rather than
 * presenting a door with no keyhole.
 *
 * NOTHING here is authorization: identity-svc re-derives every decision
 * server-side from the AIVO database and the verified Clerk token. A client
 * that forges "available" gains only a button that fails honestly.
 *
 * PARITY: apps/mobile/src/authCapabilities.ts mirrors these semantics for the
 * native start screen (React Native cannot import Next.js app code); the two
 * are pinned to identical verdicts by shared test vectors in
 * capability-parity-vectors.json on both sides. Change one, change both.
 */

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

/** Serializable snapshot handed from server components to the start screens. */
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

export interface CapabilityInputs {
  /** clerkWebEnabled() — with the Clerk UI unmounted, nothing here renders. */
  clerkUiEnabled: boolean;
  /** CLERK_SMS_ENABLED === "true" (absent means OFF — spend-bearing factor). */
  smsFlag: boolean;
  /** CLERK_SOCIAL_ENABLED — absent defaults ON (providers shipped enabled). */
  socialFlag: boolean;
  /** Raw CLERK_METHOD_CAPABILITIES JSON, or null/empty when not configured. */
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

/**
 * The operator signal spec/03 requires for stale_certification: one greppable
 * server-log line per process per reason (never per request — the resolver
 * runs on every page render). Client bundles no-op via the console guard.
 */
const warnedReasons = new Set<string>();
function warnOperatorOnce(reason: string, message: string): void {
  if (warnedReasons.has(reason)) return;
  warnedReasons.add(reason);
  if (typeof console !== "undefined" && typeof console.warn === "function") {
    console.warn(`[auth-capabilities] ${message}`);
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
 * explicit so web, native, and the verifier's self-check can all pin the same
 * verdicts with shared vectors.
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
  if (stale) {
    warnOperatorOnce(
      parsed === "malformed" ? "malformed" : "stale",
      parsed === "malformed"
        ? "CLERK_METHOD_CAPABILITIES is not a valid manifest — every optional auth method is withdrawn (stale_certification). Re-run seed-clerk-vault.yml."
        : "CLERK_METHOD_CAPABILITIES is stale — every optional auth method is withdrawn (stale_certification). Re-run seed-clerk-vault.yml to re-certify.",
    );
  }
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
    // Passkey has no policy flag (client WebAuthn support still gates render).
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

/**
 * Conservative default for a start screen mounted WITHOUT a server snapshot:
 * the required baseline renders; every optional method — phone, the three
 * providers, AND passkey — defaults HIDDEN (absent capability ⇒ absent
 * method — the opposite of the old smsEnabled=true prop default this
 * replaces). Real pages always pass a server snapshot.
 */
export function defaultAuthCapabilities(): AuthCapabilities {
  return {
    methods: {
      email_code: "available",
      password: "available",
      enterprise_sso: "available",
      phone_code: "disabled_by_policy",
      passkey: "disabled_by_policy",
      google: "disabled_by_policy",
      apple: "disabled_by_policy",
      microsoft: "disabled_by_policy",
    },
    providerOutage: false,
    certifiedAt: null,
  };
}
