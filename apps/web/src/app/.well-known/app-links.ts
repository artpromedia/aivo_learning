/**
 * Shared constants for the app-association endpoints served from this folder:
 *
 *   /.well-known/apple-app-site-association   (iOS Universal Links — AASA)
 *   /.well-known/assetlinks.json              (Android App Links — Digital Asset Links)
 *
 * ONE source of truth on the web side. The path list below must mirror the
 * `android.intentFilters` pathPrefix entries in apps/mobile/app.json — a vitest
 * suite (src/server/__tests__/well-known-app-links.test.ts) reads app.json from
 * disk and fails the build if the two drift.
 *
 * DELIBERATELY NOT a catch-all "/": admin consoles, marketing pages, legal,
 * help-center and web-only auth flows must stay in the browser. A "/" claim
 * would hijack EVERY emailed or shared aivolearning link (including /admin and
 * marketing URLs) into an app that has no native surface for them. The app
 * claims exactly the first-party paths it renders natively — nothing more.
 * Rationale + operator runbook: docs/mobile-app/19-app-links-and-aasa.md.
 */

/**
 * iOS bundle identifier (apps/mobile/app.json expo.ios.bundleIdentifier).
 * Deliberately DIFFERENT from the Android package: the shared id was not
 * available in the Apple Developer account, so iOS ships under its own id.
 * The cross-artifact vitest suite keeps both in lockstep with app.json.
 */
export const IOS_BUNDLE_ID = "com.aivolearning.aivo";

/** Android package / applicationId (apps/mobile/app.json expo.android.package). */
export const ANDROID_PACKAGE = "com.aivo.mobile";

/**
 * Served verbatim when NEXT_PUBLIC_APPLE_TEAM_ID is unset. Clearly fake on
 * purpose: Apple's CDN will refuse to verify it, which is the correct
 * fail-closed behavior until the real Team ID is configured.
 */
export const APPLE_TEAM_ID_PLACEHOLDER = "APPLETEAMID";

/**
 * First-party paths the mobile app opens natively. Mirrors (and is tested
 * against) android.intentFilters[0].data[].pathPrefix in apps/mobile/app.json;
 * iOS `components` and Android intent filters are both generated from it.
 */
export const APP_LINK_PATH_PREFIXES = [
  "/accept-invite",
  "/adult-workspace",
  "/welcome",
  "/invite",
  "/reset-password",
  "/quiz",
  "/assessment",
  "/assessment-request",
  "/discovery-preparation",
  "/onboarding/baseline-adaptive",
  "/onboarding/brain-review",
  "/profile-review",
  "/learner",
  "/parent",
  "/caregiver",
  "/teacher",
  "/therapist",
] as const;

/**
 * Paths explicitly excluded from Universal Links, listed FIRST in the AASA
 * `components` array (Apple evaluates in order, first match wins). Redundant
 * today — there is no catch-all include — but it makes the intent machine-
 * readable and keeps /admin, /api and platform surfaces browser-only even if
 * someone later adds a broad include below them.
 */
export const APP_LINK_EXCLUDED_PATTERNS = ["/admin/*", "/api/*", "/platform/*"] as const;

/** `<TEAMID>.<iOS bundle id>` — the AASA appID format. */
export function appleAppId(): string {
  return `${appleTeamId()}.${IOS_BUNDLE_ID}`;
}

/** Apple Team ID from the environment, or the clearly-marked placeholder. */
export function appleTeamId(): string {
  const fromEnv = process.env.NEXT_PUBLIC_APPLE_TEAM_ID?.trim();
  return fromEnv && fromEnv.length > 0 ? fromEnv : APPLE_TEAM_ID_PLACEHOLDER;
}

/**
 * SHA-256 signing-cert fingerprints for assetlinks.json, parsed from the
 * comma-separated ANDROID_SIGNING_FINGERPRINTS env var (values come from Play
 * Console -> Setup -> App signing). An empty/unset env yields an EMPTY list —
 * never a fabricated fingerprint — and the route logs a server-side warning so
 * the misconfiguration is visible in logs instead of silently breaking
 * autoVerify on-device.
 */
export function androidCertFingerprints(): string[] {
  const raw = process.env.ANDROID_SIGNING_FINGERPRINTS ?? "";
  return raw
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter((f) => f.length > 0);
}
