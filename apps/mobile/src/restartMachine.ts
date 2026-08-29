/**
 * The RTL/LTR restart decision machine — pure, node-testable.
 *
 * React Native applies `I18nManager.forceRTL` only on the NEXT launch, so a
 * committed locale whose direction differs from the native layout needs an
 * explained, actionable restart. This module owns every decision in that flow;
 * the component (`components/RestartPrompt.tsx`) only renders it and binds the
 * real expo-updates / SecureStore effects.
 *
 * States it encodes:
 *   plan     — is a restart needed, which direction, which body copy;
 *   restart  — persist-first ordering, the guarded reload, and the honest dev
 *              fallback (never pretend a reload happened when it did not);
 *   later    — the pending flag Settings turns into a discoverable reminder.
 */
// Relative path (not the @aivo alias) so the node test lane can load this
// module without Metro/babel — same convention as the nav-registry tests.
import { isRTL, type SupportedLocale } from "../../../packages/i18n-contract/src/index.ts";

export type Direction = "ltr" | "rtl";

export interface RestartPlan {
  /** True when the committed locale's direction differs from the native layout. */
  needed: boolean;
  targetDirection: Direction;
  /** `language.restart.*` body key, chosen by the TARGET direction. */
  bodyKey: "bodyToRtl" | "bodyToLtr";
}

/** Decide whether committing `locale` needs a relaunch, given the CURRENT native layout. */
export function planRestart(locale: SupportedLocale | string, nativeIsRTL: boolean): RestartPlan {
  const wantRTL = isRTL(locale);
  return {
    needed: wantRTL !== nativeIsRTL,
    targetDirection: wantRTL ? "rtl" : "ltr",
    bodyKey: wantRTL ? "bodyToRtl" : "bodyToLtr",
  };
}

export interface RestartDeps {
  /** The real `Updates.reloadAsync` (or a fake in tests). */
  reload: () => Promise<void>;
  /** `Updates.isEnabled` — false in Expo Go / dev clients where reload is unavailable. */
  updatesEnabled: boolean;
  /** `__DEV__` — dev bundles must take the honest instruction path. */
  isDev: boolean;
  /** Persists the resume marker BEFORE any reload attempt. Best-effort. */
  setResumeFlag: () => Promise<void>;
}

export type RestartOutcome = "reloaded" | "dev-instruction";

/**
 * "Restart now".
 *
 * Ordering is contractual: the locale preference was ALREADY persisted when the
 * prompt appeared (commit happens before the prompt), and the resume flag is
 * written before the reload attempt so a successful relaunch can restore the
 * user's place. When automatic reload is unavailable — dev bundle, updates
 * disabled, or `reloadAsync` throwing — the outcome is the honest
 * `language.restart.dev` instruction, never a silent no-op dressed as success.
 */
export async function performRestart(deps: RestartDeps): Promise<RestartOutcome> {
  try {
    await deps.setResumeFlag();
  } catch {
    /* the resume marker is best-effort — never blocks the restart */
  }
  if (deps.isDev || !deps.updatesEnabled) return "dev-instruction";
  try {
    await deps.reload();
    return "reloaded";
  } catch {
    return "dev-instruction";
  }
}

/** SecureStore key for the "restart later" pending-direction reminder. */
export const RESTART_PENDING_KEY = "aivo_restart_pending_dir";
/** SecureStore key for the resume marker written just before a reload. */
export const RESTART_RESUME_KEY = "aivo_restart_resume_at";

/**
 * "Later": the value the pending flag stores — the direction still waiting to
 * apply. On a later launch, a flag whose direction now MATCHES the native
 * layout is stale (the restart happened) and must be cleared.
 */
export function pendingFlagValue(plan: RestartPlan): Direction {
  return plan.targetDirection;
}

/** Is a stored pending flag still live, given the current native layout? */
export function pendingFlagStillRelevant(
  stored: string | null | undefined,
  nativeIsRTL: boolean,
): boolean {
  if (stored !== "rtl" && stored !== "ltr") return false;
  return (stored === "rtl") !== nativeIsRTL;
}
