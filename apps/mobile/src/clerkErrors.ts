/**
 * Pure helpers for interpreting Clerk API errors on NATIVE builds.
 * No React / react-native imports so the node test runner can load it.
 */

/**
 * Clerk rejects signUp.create on native builds when the instance has bot
 * protection (smart CAPTCHA) enabled: React Native has no DOM to mount the
 * Turnstile widget, so every native sign-up attempt fails with a captcha_*
 * code (captcha_invalid / captcha_unavailable / …). Sign-INS are never
 * CAPTCHA-gated, so the app routes these users to finish registration on the
 * web — where the widget mounts — and sign in here afterwards.
 *
 * Verified against the staging instance 2026-08-18: /v1/environment reports
 * sign_up.captcha_enabled=true, and both device platforms stranded on the
 * email screen at the same assertion (Mobile E2E run #72).
 */
export function isCaptchaBlocked(error: { code?: string } | null | undefined): boolean {
  return (error?.code ?? "").startsWith("captcha");
}

/**
 * Web origin for the sign-up hand-off. EXPO_PUBLIC_WEB_ORIGIN lets a staging
 * build open the staging web app; production builds default to the public
 * site. Trailing slashes are tolerated so env drift cannot produce `//signup`.
 */
export function webSignupUrl(): string {
  const origin = process.env.EXPO_PUBLIC_WEB_ORIGIN || "https://aivolearning.com";
  return `${origin.replace(/\/+$/, "")}/signup`;
}

// ---------------------------------------------------------------------------
// Failure-taxonomy mirrors (design contract spec/06 + spec/07).
//
// The web maps Clerk failures in
// apps/web/src/components/auth/clerk/clerk-errors.ts; these are the native
// twins — SAME kinds, SAME machine-code tables, so the two clients cannot
// drift on what a failure means. Derived ONLY from Clerk machine codes (never
// message text, never the provider's raw response), so nothing
// provider-supplied can reach copy or logs.
// ---------------------------------------------------------------------------

/**
 * The error shapes Clerk's RN SDK hands the custom flows: the "future"
 * resources return `{ error: { code } }`, while thrown API errors carry
 * `{ errors: [{ code }] }` (isClerkAPIResponseError). Accept both.
 */
export type ClerkErrorLike =
  | { code?: string; errors?: undefined }
  | { errors?: readonly { code?: string }[] }
  | null
  | undefined;

/** First Clerk machine code in either error shape ("" when absent). */
export function clerkErrorCode(error: ClerkErrorLike): string {
  if (!error) return "";
  if ("errors" in error && Array.isArray(error.errors)) {
    return error.errors[0]?.code ?? "";
  }
  return (error as { code?: string }).code ?? "";
}

/**
 * The eight sanitized outcomes of a social sign-in failure (either leg).
 * Mirrors the web SocialErrorKind. `popup_blocked` cannot occur on native
 * (expo-web-browser owns the sheet) but the mapping is kept so the taxonomy —
 * and any analytics derived from it — stays identical across clients.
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

/** SAME table as the web SOCIAL_CODE_MAP (clerk-errors.ts) — keep in lockstep. */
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
 * Map a social sign-in failure to its sanitized kind. Native has no
 * navigator.onLine, so the caller passes its own connectivity verdict
 * (`offline`) — checked first, so a dead link reads as connectivity, not
 * provider fault. Unmapped codes (including provider outages surfaced as
 * oauth_*) collapse to "service" — the generic provider-unavailable treatment.
 */
export function mapSocialError(error: ClerkErrorLike, offline = false): SocialErrorKind {
  if (offline) return "offline";
  return SOCIAL_CODE_MAP[clerkErrorCode(error)] ?? "service";
}

/**
 * Entry-stage phone-send failures (design contract screen C1, spec/07): the
 * outcomes of a send-code request that failed BEFORE any code existed. Every
 * kind speaks about the CHANNEL — never "we couldn't check your code".
 * Mirrors the web's mapPhoneEntryError + mapIdentifierError composition
 * (PhoneEntry.tsx / clerk-errors.ts).
 */
export type PhoneSendErrorKind =
  | "invalid" // the number itself was refused AND our own check agreed
  | "unavailable" // instance can't take SMS (identification off/unconfigured)
  | "unsupported_region"
  | "rate_limited"
  | "abuse_paused" // Clerk paused delivery to this number BEFORE any code went out
  | "service";

/**
 * Map an error from requesting an SMS code. `locallyPlausible` is the
 * caller's own E.164 verdict on the typed number: a server-side param
 * rejection of a number WE accepted means the instance can't take SMS — not
 * that the user typed it wrong ("that number doesn't look complete" would
 * gaslight them), so it maps to "unavailable" instead of "invalid".
 */
export function mapPhoneSendError(
  error: ClerkErrorLike,
  locallyPlausible: boolean,
): PhoneSendErrorKind {
  switch (clerkErrorCode(error)) {
    case "form_param_unknown":
      return "unavailable";
    case "form_param_format_invalid":
    case "form_param_invalid":
      return locallyPlausible ? "unavailable" : "invalid";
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
      return "service";
  }
}
