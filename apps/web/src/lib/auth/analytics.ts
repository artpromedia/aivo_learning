/**
 * Privacy-safe auth analytics (design contract §7).
 *
 * Event names + payload fields are a CLOSED allowlist. The contract's payload
 * ban — raw emails, phone numbers, OTPs, invitation tokens, child names,
 * learner IDs — is enforced structurally: any key not on an event's allowlist
 * is stripped before dispatch, and values are constrained to short primitives
 * so an identifier can't ride through an allowed key. Identifiers are hashed
 * tenant/role enums only.
 *
 * Dispatch is a DOM CustomEvent ("aivo:auth-analytics") so any collector the
 * app wires later (or the e2e suite) can subscribe without this module ever
 * owning a network call. On the server it is a no-op.
 */

export type AuthAnalyticsEvent =
  | "auth_method_selected"
  | "auth_otp_requested"
  | "auth_otp_verified"
  | "auth_otp_failed"
  | "auth_social_started"
  | "auth_social_completed"
  | "auth_social_failed"
  | "auth_sso_started"
  | "auth_context_exchange_started"
  | "auth_host_redirected"
  | "auth_context_exchange_succeeded"
  | "auth_context_exchange_failed"
  | "auth_exchange_fault_alerted"
  | "auth_history_scrubbed"
  | "auth_context_selected"
  | "auth_invitation_completed"
  | "auth_role_context_selected"
  | "auth_learner_context_selected"
  | "auth_recovery_method_selected"
  | "auth_mfa_challenged"
  | "auth_mfa_verified"
  // Entering the identity-review surface (spec/12). `surface` is a bounded
  // enum ("exchange" | "review_route" | …) — NEVER the collision kind, which
  // would imply account state the client must not learn.
  | "auth_identity_review_entered"
  // A Clerk error fell through to the generic "service" banner — `code` is
  // the raw MACHINE code (bounded snake_case shape, never message text) so
  // the fallback names its cause instead of hiding it.
  | "auth_error_unmapped"
  // A code REQUEST failed deterministically BEFORE any send — e.g. sign-in
  // succeeded but the account/instance offers no email_code (or phone_code)
  // first factor. Distinct from auth_error_unmapped: this is a KNOWN state
  // (instance capability / account factor mismatch), not an unrecognized
  // exception, and it is the P0 signal that a production instance is
  // misconfigured (red-team 2026-08: the generic banner hid exactly this).
  | "auth_otp_request_failed";

/** Per-event payload allowlist — the ONLY keys that survive sanitization. */
export const EVENT_ALLOWED_KEYS: Record<AuthAnalyticsEvent, readonly string[]> = {
  auth_method_selected: ["method"],
  auth_otp_requested: ["channel", "resend"],
  auth_otp_verified: ["channel"],
  // `missing`: the Clerk sign-up field still required (enum name, no PII).
  auth_otp_failed: ["channel", "reason", "missing"],
  auth_social_started: ["provider"],
  auth_social_completed: ["provider"],
  // `stage`: which leg failed — "start" (authenticateWithRedirect never left)
  // or "callback" (the return leg). Bounded enum; the provider + stage pair is
  // the privacy-safe diagnostic the OAuth failure matrix (spec/06) requires.
  auth_social_failed: ["provider", "reason", "stage"],
  auth_sso_started: ["domainHash"],
  // `surface` is the contract-08 enum web|mobile_web|android|ios (native
  // surfaces report through the RN module's own emitter).
  auth_context_exchange_started: ["surface"],
  // Emitted on arrival at the app host when the referrer shows the apex/www
  // 308 hop (the redirect itself is server-side and cannot reach this bus).
  auth_host_redirected: ["from", "path_class"],
  // `resolution`/`destination_class`/`duration_bucket` are bounded enums
  // (contract 08); no identifier or URL ever rides them.
  auth_context_exchange_succeeded: ["resolution", "destination_class", "duration_bucket"],
  // `reason` is the 12-state failure enum, `class` its
  // transient/deterministic/terminal/user_state classification (contract 08).
  auth_context_exchange_failed: ["reason", "class", "retry_count", "http_status"],
  // Deterministic fault surfaced to the user (X.fault card rendered) —
  // mirrors the server-side operator alert.
  auth_exchange_fault_alerted: ["reason"],
  auth_history_scrubbed: ["destination_class"],
  auth_context_selected: ["kind", "method"],
  auth_invitation_completed: ["roleType", "outcome"],
  auth_role_context_selected: ["roleType"],
  auth_learner_context_selected: [],
  auth_recovery_method_selected: ["method"],
  auth_mfa_challenged: ["method"],
  auth_mfa_verified: ["method"],
  auth_identity_review_entered: ["surface"],
  auth_error_unmapped: ["mapper", "code"],
  // `reason` is a bounded operational enum (missing_email_code_factor,
  // missing_phone_code_factor, email_code_strategy_refused,
  // phone_code_strategy_refused, identifier_race_diverged) — never message
  // text or an identifier.
  auth_otp_request_failed: ["channel", "reason"],
};

/**
 * Value-level guard: even through an allowed key, only short enum-ish strings,
 * small numbers, and booleans pass. An email, E.164 number, OTP, JWT, or UUID
 * can't fit the shape (no "@", no digits-runs beyond 4, no long strings).
 */
function safeValue(key: string, value: unknown): string | number | boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) && Math.abs(value) <= 1000 ? value : null;
  }
  if (typeof value !== "string") return null;
  // domainHash is a hex digest — allow a longer hex-only shape for it, but
  // require at least one hex LETTER: an all-decimal string of this length is
  // a phone number or OTP, not a digest (a uniform SHA-256 digest is
  // all-decimal with probability ~(10/16)^64 — never in practice). Found by
  // the fuzz harness: "16124269213" rode through before this guard.
  if (key === "domainHash") {
    return /^[a-f0-9]{8,64}$/i.test(value) && /[a-f]/i.test(value) ? value : null;
  }
  // Clerk machine error codes: lowercase snake_case up to 48 chars (the
  // longest real codes exceed the generic 32 cap). A pure-hex string of
  // token length is a smuggled identifier, not a code — rejected outright.
  if (key === "code") {
    if (/^[a-f0-9]{8,}$/.test(value)) return null;
    return /^[a-z][a-z0-9_]{2,47}$/.test(value) && !/\d{5,}/.test(value) ? value : null;
  }
  if (value.length === 0 || value.length > 32) return null;
  // Clerk resource ids (user_2abc…, sess_…, org_…) fit the enum shape below
  // but ARE identifiers — reject the prefix_base62 pattern outright. Found by
  // the fuzz harness: a Clerk subject rode through every string key. Bounded
  // at 8+ id characters: real Clerk ids are 27+, while legitimate enum values
  // like the contract's failure class "user_state" stay under it (found by
  // the 12-state exchange harness when the class enum was silently stripped).
  if (/^(user|sess|org|client|inv|item)_[a-zA-Z0-9]{8,}$/.test(value)) return null;
  // Enum-ish tokens only: letters, digits (max short runs), _ , - , .
  if (!/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(value)) return null;
  if (/\d{5,}/.test(value)) return null;
  return value;
}

export interface SanitizedAuthEvent {
  event: AuthAnalyticsEvent;
  payload: Record<string, string | number | boolean>;
}

/**
 * Sanitize an arbitrary payload down to the event's allowlist. Exported so the
 * unit tests can assert the banned keys (email, phone, otp, token, learnerId,
 * childName, …) are stripped without going through the DOM.
 */
export function sanitizeAuthEvent(
  event: AuthAnalyticsEvent,
  payload: Record<string, unknown> = {},
): SanitizedAuthEvent {
  const allowed = EVENT_ALLOWED_KEYS[event] ?? [];
  const clean: Record<string, string | number | boolean> = {};
  for (const key of allowed) {
    if (!(key in payload)) continue;
    const value = safeValue(key, payload[key]);
    if (value !== null) clean[key] = value;
  }
  return { event, payload: clean };
}

/** Fire an auth analytics event (browser only; server call is a no-op). */
export function trackAuthEvent(
  event: AuthAnalyticsEvent,
  payload: Record<string, unknown> = {},
): void {
  const sanitized = sanitizeAuthEvent(event, payload);
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  try {
    window.dispatchEvent(new CustomEvent("aivo:auth-analytics", { detail: sanitized }));
  } catch {
    /* analytics must never break an auth flow */
  }
}
