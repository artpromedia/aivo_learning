"use client";

/**
 * Clerk API error → contract-state mapping for the custom-flow screens.
 * Copy stays enumeration-safe: identifier-not-found and wrong-code/password
 * outcomes surface the SAME neutral messages from the design contract §5.
 */
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";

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
    default:
      return "service";
  }
}

/** True for the identifier-not-found code specifically (drives the silent sign-up pivot). */
export function isIdentifierNotFound(err: unknown): boolean {
  return firstCode(err) === "form_identifier_not_found";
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
