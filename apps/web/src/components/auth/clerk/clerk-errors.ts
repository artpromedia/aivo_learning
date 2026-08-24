"use client";

/**
 * Clerk API error → contract-state mapping for the custom-flow screens.
 * Copy stays enumeration-safe: identifier-not-found and wrong-code/password
 * outcomes surface the SAME neutral messages from the design contract §5.
 */
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { trackAuthEvent } from "@/lib/auth/analytics";

export type OtpErrorKind =
  | "incorrect"
  | "expired"
  | "rate_limited"
  | "abuse_paused"
  | "offline"
  // The code was ACCEPTED but Clerk still holds the sign-up at
  // `missing_requirements` — the instance demands a field this passwordless
  // flow never collects. Never report it as a code/service failure: the code
  // was right, and telling the person to "try again in a few minutes" sends
  // them into a loop that cannot end.
  | "incomplete"
  | "service";

export type IdentifierErrorKind =
  | "not_found" // enumeration-safe: caller treats as "continue to sign-up"
  | "invalid"
  | "unsupported_region"
  | "rate_limited"
  // Clerk paused delivery to this number BEFORE any code went out (spec/07):
  // shares copy with the verify screen's abuse state, never a code error.
  | "abuse_paused"
  | "offline"
  | "service";

function firstCode(err: unknown): string {
  if (isClerkAPIResponseError(err)) return err.errors[0]?.code ?? "";
  return "";
}

/** First Clerk API error code ("" when not a Clerk API error) — for screens
 * that need a code the shared maps deliberately don't special-case. */
export function clerkErrorCode(err: unknown): string {
  return firstCode(err);
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Name the machine code behind a generic "service" banner (analytics only —
 * bounded code shape, never message text; "non_clerk_error" for thrown
 * non-API errors like a failed fetch). */
function reportUnmapped(mapper: "identifier" | "otp" | "social", err: unknown): void {
  trackAuthEvent("auth_error_unmapped", { mapper, code: firstCode(err) || "non_clerk_error" });
}

/** Map an error thrown while VERIFYING a code (email or SMS). */
export function mapOtpError(err: unknown): OtpErrorKind {
  if (isOffline()) return "offline";
  const code = firstCode(err);
  switch (code) {
    case "form_code_incorrect":
    case "verification_failed":
      return "incorrect";
    case "verification_expired":
      return "expired";
    case "too_many_requests":
    case "rate_limit_exceeded":
      return "rate_limited";
    case "sms_verification_paused":
    case "blocked":
      return "abuse_paused";
    default:
      reportUnmapped("otp", err);
      return "service";
  }
}

/** Map an error thrown while CREATING a sign-in/up or requesting a code. */
export function mapIdentifierError(err: unknown): IdentifierErrorKind {
  if (isOffline()) return "offline";
  const code = firstCode(err);
  switch (code) {
    case "form_identifier_not_found":
      return "not_found";
    case "form_identifier_exists":
      // Sign-up raced an existing account — callers fall back to sign-in.
      return "not_found";
    case "form_param_format_invalid":
    case "form_param_invalid":
      return "invalid";
    case "sms_not_supported_for_region":
    case "phone_number_not_supported":
      return "unsupported_region";
    case "too_many_requests":
    case "rate_limit_exceeded":
      return "rate_limited";
    case "sms_verification_paused":
    case "blocked":
      return "abuse_paused";
    default:
      reportUnmapped("identifier", err);
      return "service";
  }
}

// ── Social OAuth failure taxonomy (design contract spec/06 + WS-D) ──────────

/**
 * The eight sanitized outcomes of an authenticateWithRedirect / redirect
 * callback failure. Derived ONLY from Clerk machine codes (never message
 * text, never the provider's raw response), so nothing provider-supplied can
 * reach copy, analytics, or logs.
 */
export type SocialErrorKind =
  | "provider_disabled" // provider not enabled on the instance / strategy refused
  | "credentials_missing" // provider returned no usable credential material
  | "redirect_invalid" // redirect/callback URL mismatch or expired attempt
  | "popup_blocked"
  | "canceled" // user dismissed/denied — NOT an error state (neutral copy)
  | "offline"
  | "rate_limited"
  | "service";

const SOCIAL_CODE_MAP: Record<string, SocialErrorKind> = {
  // Instance/provider configuration refusals.
  oauth_provider_not_enabled: "provider_disabled",
  strategy_not_allowed: "provider_disabled",
  sign_in_strategy_not_allowed: "provider_disabled",
  sign_up_strategy_not_allowed: "provider_disabled",
  oauth_unsupported_provider: "provider_disabled",
  // The provider answered without the material Clerk needs.
  oauth_missing_access_token: "credentials_missing",
  oauth_missing_refresh_token: "credentials_missing",
  oauth_token_exchange_error: "credentials_missing",
  oauth_fetch_user_error: "credentials_missing",
  external_account_missing_refresh_token: "credentials_missing",
  // Return-leg integrity failures: mismatched/expired redirect state.
  invalid_redirect_url: "redirect_invalid",
  redirect_url_mismatch: "redirect_invalid",
  oauth_redirect_uri_mismatch: "redirect_invalid",
  authorization_invalid: "redirect_invalid",
  oauth_state_mismatch: "redirect_invalid",
  session_token_and_uat_claim_check_failed: "redirect_invalid",
  // Browser/user outcomes.
  popup_blocked: "popup_blocked",
  popup_closed: "popup_blocked",
  oauth_access_denied: "canceled",
  access_denied: "canceled",
  cancelled: "canceled",
  // Throttling.
  too_many_requests: "rate_limited",
  rate_limit_exceeded: "rate_limited",
};

/**
 * Map a social sign-in failure (either leg) to its sanitized kind. Offline is
 * checked first so a captive portal reads as connectivity, not provider fault.
 * Unmapped Clerk codes (including provider outages surfaced as oauth_*)
 * collapse to "service" — the generic provider-unavailable treatment.
 */
export function mapSocialError(err: unknown): SocialErrorKind {
  if (isOffline()) return "offline";
  const code = firstCode(err);
  const mapped = SOCIAL_CODE_MAP[code];
  if (mapped) return mapped;
  reportUnmapped("social", err);
  return "service";
}

/** True for the identifier-not-found code specifically (drives the silent sign-up pivot). */
export function isIdentifierNotFound(err: unknown): boolean {
  return firstCode(err) === "form_identifier_not_found";
}

/** True when Clerk refused a new sign-in/up because the client ALREADY holds
 * a live session — the caller should hand off to the session exchange, never
 * render an error (red-team 2026-08-24: signed-in-to-Clerk-but-not-AIVO limbo
 * made every method 400 with this). */
export function isSessionAlreadyActive(err: unknown): boolean {
  const code = firstCode(err);
  return code === "session_exists" || code === "identifier_already_signed_in";
}

/**
 * Clerk machine codes meaning the instance REFUSED the code strategy itself —
 * email_code/phone_code verification is off or not allowed for this
 * sign-in/up. The same channel-does-not-exist state as a factorless sign-in
 * (production red-team 2026-08: the sign-up pivot leg of a code-less
 * instance), never a transient outage: callers surface the truthful
 * channel-unavailable copy, not the code-checking banner.
 */
const OTP_STRATEGY_REFUSED_CODES = new Set([
  "strategy_for_user_invalid",
  "verification_strategy_invalid",
  "strategy_not_allowed",
  "sign_in_strategy_not_allowed",
  "sign_up_strategy_not_allowed",
]);

/** True when the instance refused the email/phone code strategy itself. */
export function isOtpStrategyRefused(err: unknown): boolean {
  return OTP_STRATEGY_REFUSED_CODES.has(firstCode(err));
}

/** True for a wrong-password/wrong-identifier sign-in attempt (one neutral message). */
export function isCredentialMismatch(err: unknown): boolean {
  const code = firstCode(err);
  return code === "form_password_incorrect" || code === "form_identifier_not_found";
}

/**
 * Classify a sign-up resource that came back from an attempt* call.
 *
 * `SignUpStatus` is exactly `complete | missing_requirements | abandoned`.
 * A verified code that yields `missing_requirements` means the INSTANCE still
 * requires a field (phone number, username, password, legal acceptance…) that
 * the passwordless parent flow deliberately never asks for — a configuration
 * mismatch, not a transient outage. `missingFields[0]` names it so the failure
 * is diagnosable from telemetry without any personal data leaving the client.
 */
export function signUpBlockedField(signUp: {
  status: string | null;
  missingFields?: readonly string[];
  unverifiedFields?: readonly string[];
}): string | null {
  if (signUp.status !== "missing_requirements") return null;
  const field = signUp.missingFields?.[0] ?? signUp.unverifiedFields?.[0] ?? "";
  // Field names are Clerk enums (snake_case); keep the telemetry guard's shape.
  return /^[a-zA-Z][a-zA-Z0-9_.-]{0,31}$/.test(field) ? field : "unknown";
}
