/**
 * Pure reconciliation logic between the anonymous device store and the
 * account-scoped language record. Zero React, zero native imports — this file
 * is what the node test lane exercises, and `useAccountLocale` is a thin
 * binding over it.
 *
 * The contract it encodes (unified-i18n Waves 7+8):
 *
 *   • The ACCOUNT is the system of record. `stored: true` means a real row
 *     exists — the server value always wins over any device cache.
 *   • `stored: false` + an anonymous SecureStore selection = the person chose
 *     a language BEFORE signing in. That choice is promoted to the account
 *     exactly once, as `source: "device_hint"` — never as an explicit choice,
 *     so an org default can still fill the gap later, and NEVER touching
 *     notificationLocale / preferredContentLocale (scope isolation).
 *   • The applied locale's provenance is deterministic:
 *       "organization-policy" — the org default/fallback supplied the value;
 *       "account"             — the user's stored preference supplied it;
 *       "anonymous-cache"     — the device cache is in effect (offline/signed out);
 *       "device"              — first-run device detection.
 */
// Relative path (not the @aivo alias) so the node test lane can load this
// module without Metro/babel — same convention as the nav-registry tests.
// The registry is frozen, stateless data + pure functions, so the second
// module instance this creates alongside the aliased one is harmless.
import {
  normalizeToSupported,
  type SupportedLocale,
} from "../../../packages/i18n-contract/src/index.ts";
import type { LocaleDecisionSource } from "./localeTelemetry";

/** The slice of the account payload reconciliation reads. Structural on
 *  purpose: node tests build these without importing the web client. */
export interface ReconcilablePayload {
  stored: boolean;
  effective: {
    uiLocale: string;
    sources?: { ui?: string };
  };
}

/**
 * How the applied locale was decided, given the server payload.
 *
 * `orgDefault` / `orgFallback` are the two resolver sources where the
 * ORGANIZATION supplied the value; everything else on an authenticated
 * payload is the account record (or a resolution the account will adopt).
 */
export function decideLocaleSource(
  payload: Pick<ReconcilablePayload, "effective">,
): Extract<LocaleDecisionSource, "account" | "organization-policy"> {
  const ui = payload.effective.sources?.ui;
  return ui === "orgDefault" || ui === "orgFallback" ? "organization-policy" : "account";
}

export interface PromotionPlan {
  promote: boolean;
  /** The normalized locale to write, when `promote` is true. */
  locale: SupportedLocale | null;
}

/**
 * Should the anonymous device selection be promoted to the account?
 *
 * Only when the server has NO stored row and the device holds a usable
 * selection. A `stored: true` payload means the account already answered —
 * the server value wins, whatever the cache says.
 */
export function planPromotion(
  payload: Pick<ReconcilablePayload, "stored">,
  cachedLocale: string | null | undefined,
): PromotionPlan {
  if (payload.stored) return { promote: false, locale: null };
  const normalized = normalizeToSupported(cachedLocale);
  if (!normalized) return { promote: false, locale: null };
  return { promote: true, locale: normalized };
}

/**
 * The ONE patch shape a promotion may send. Building it here (rather than
 * inline in the hook) is what lets a node test prove no promotion can ever
 * carry notificationLocale / preferredContentLocale.
 */
export function buildPromotionPatch(locale: SupportedLocale): {
  uiLocale: SupportedLocale;
  source: "device_hint";
} {
  return { uiLocale: locale, source: "device_hint" };
}

/**
 * Apply-only-when-different: the startup order is SecureStore → render →
 * account fetch, and when the fetched value AGREES with what is already on
 * screen the app must not visibly re-apply it (a same-value `setLocale` is a
 * re-render at best and a flash at worst).
 */
export function shouldApplyLocale(
  current: string | null | undefined,
  next: string | null | undefined,
): boolean {
  const a = normalizeToSupported(current);
  const b = normalizeToSupported(next);
  return b !== null && a !== b;
}
