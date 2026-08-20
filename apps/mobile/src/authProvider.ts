/**
 * Auth-provider selection for the mobile app (ADR 0022 — Clerk adult auth).
 *
 * Mirrors identity-svc's `authProviderMode()`: a single EXPO_PUBLIC_AUTH_PROVIDER
 * env var picks how ADULTS sign in. Learners never touch Clerk — the PIN flow is
 * byte-identical in every mode.
 *
 *   - "legacy" (default): the existing email/password + MFA UI. Any typo or
 *     absent value resolves here (fail-safe: a misconfigured build must never
 *     brick sign-in, and must never accidentally enable a half-configured
 *     Clerk flow).
 *   - "dual":   Clerk is the adult path; the legacy password UI stays reachable
 *     as a fallback door via the aivo://signin?method=legacy deep link.
 *   - "clerk":  Clerk is the only adult path the UI offers.
 *
 * The PUBLISHABLE key is the only Clerk credential that may ever ship in the
 * app binary — it is public by design (pk_test_… / pk_live_…). The SECRET key
 * (sk_…) must never appear anywhere in apps/mobile; `clerkPublishableKey()`
 * refuses anything that doesn't look like a publishable key so a
 * copy-paste-the-wrong-key mistake disables Clerk instead of shipping it.
 *
 * Every env var here is read as a static `process.env.EXPO_PUBLIC_*` member
 * expression so babel-preset-expo can inline it at build time (a dynamic
 * lookup would silently read undefined on device).
 */

export type AuthProviderMode = "legacy" | "dual" | "clerk";

/** The adult-auth mode this build runs in. Unknown values resolve to legacy. */
export function authProviderMode(): AuthProviderMode {
  const raw = (process.env.EXPO_PUBLIC_AUTH_PROVIDER ?? "").trim().toLowerCase();
  return raw === "clerk" || raw === "dual" ? raw : "legacy";
}

/** The Clerk PUBLISHABLE key (pk_…), or null when absent/malformed. Never a
 *  secret: anything that doesn't carry the pk_ prefix is refused. */
export function clerkPublishableKey(): string | null {
  const raw = (process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "").trim();
  if (!raw.startsWith("pk_")) return null;
  return raw;
}

/** True when the Clerk adult path should mount: a non-legacy mode AND a
 *  plausible publishable key. Either missing → the app behaves as legacy. */
export function clerkEnabled(): boolean {
  return authProviderMode() !== "legacy" && clerkPublishableKey() !== null;
}

/**
 * Whether this build may OFFER phone/SMS sign-in.
 *
 * SMS is the one spend-bearing, abuse-attractive factor in the stack (SMS
 * pumping — docs/auth/clerk-sms-operations.md), so it ships DARK and two
 * gates must open deliberately, in order: the Clerk dashboard country
 * allowlist first, this flag second. The web app has honored the gate since
 * cutover via CLERK_SMS_ENABLED (lib/auth/provider-mode.ts); mobile offered
 * the phone method unconditionally, which would have bypassed the gate
 * entirely on a production build whose Clerk instance has phone enabled.
 *
 * Same parse semantics as the web flag: only the exact string "true" (after
 * trim + lowercase) opens it; anything else — including "1" and an unset
 * value — keeps SMS dark. Read as a static member expression so
 * babel-preset-expo inlines it at build time.
 */
export function clerkSmsEnabled(): boolean {
  return (process.env.EXPO_PUBLIC_CLERK_SMS_ENABLED ?? "").trim().toLowerCase() === "true";
}

/**
 * Whether this build may OFFER social (Google/Apple/Microsoft) sign-in.
 *
 * Mirrors the web's CLERK_SOCIAL_ENABLED (lib/auth/provider-mode.ts): unlike
 * SMS this defaults ON — the providers shipped enabled at cutover, so only an
 * explicit "false" (after trim + lowercase) darkens them; an absent flag must
 * not withdraw a live method on upgrade. Read as a static member expression
 * so babel-preset-expo inlines it at build time.
 */
export function clerkSocialEnabled(): boolean {
  return (process.env.EXPO_PUBLIC_CLERK_SOCIAL_ENABLED ?? "true").trim().toLowerCase() !== "false";
}

// ---------------------------------------------------------------------------
// aivo://signin link hints
// ---------------------------------------------------------------------------

/**
 * Context carried by an `aivo://signin` deep link (design contract §3: query
 * params preserved end-to-end). The link itself never routes anywhere — the
 * Login surface IS the sign-in screen — but its context must reach the flow:
 *   - `plan`: a pre-selected plan forwarded into the exchange body so a new
 *     parent's choice survives authentication.
 *   - `method: "legacy"`: the dual-mode fallback door — renders the classic
 *     password card instead of the Clerk start screen.
 */
export interface SignInLinkHint {
  plan?: string;
  method?: "legacy";
}

let pendingHint: SignInLinkHint | null = null;
let hintListener: ((hint: SignInLinkHint) => void) | null = null;

/** Called by the app-shell link handler when an aivo://signin link arrives. */
export function pushSignInLinkHint(hint: SignInLinkHint): void {
  pendingHint = hint;
  hintListener?.(hint);
}

/** One-shot read of a hint that arrived before the Login surface mounted. */
export function consumeSignInLinkHint(): SignInLinkHint | null {
  const hint = pendingHint;
  pendingHint = null;
  return hint;
}

/** Subscribe the mounted Login surface to hints arriving while it is on
 *  screen. Returns the unsubscribe. Single-slot — there is exactly one Login. */
export function onSignInLinkHint(fn: (hint: SignInLinkHint) => void): () => void {
  hintListener = fn;
  return () => {
    if (hintListener === fn) hintListener = null;
  };
}

/**
 * Whether a sign-in link hint should open the LEGACY password door.
 *
 * The auth-mode contract (design spec §2.1): the legacy card is the default
 * surface in `legacy` mode (no door needed), a deep-link-only fallback in
 * `dual` mode, and DOES NOT EXIST in `clerk` mode — there the hint is inert
 * and the Clerk start stays on screen. Kept as a pure function so the
 * contract is unit-testable per mode without mounting Login.
 */
export function shouldOpenLegacyDoor(
  hint: Pick<SignInLinkHint, "method">,
  mode: AuthProviderMode = authProviderMode(),
): boolean {
  return hint.method === "legacy" && mode === "dual";
}
