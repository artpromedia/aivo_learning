/**
 * Auth-provider rollout mode (ADR 0022 Phase 6).
 *
 * The web app mirrors identity-svc's AUTH_PROVIDER switch:
 *   - "legacy": password/SSO flows only — no Clerk anywhere (default, and the
 *     value any typo falls back to, so a misspelled env can never dark-launch
 *     the new flow).
 *   - "dual":   the NEW Clerk unified start serves /signin; the legacy password
 *     form moves to /signin/legacy. Learner + district routes are untouched.
 *   - "clerk":  same routing as dual; legacy public signup/forgot/reset pages
 *     redirect to /signin.
 *
 * Deterministic dual rule: one browser never holds two sessions — the Clerk
 * flow's exchange overwrites the single aivo_session cookie, so whichever flow
 * the user completes last owns the session.
 *
 * Server code reads AUTH_PROVIDER; client bundles read the build-time-inlined
 * NEXT_PUBLIC_AUTH_PROVIDER. Both parse identically.
 */

import { resolveAuthCapabilities, type AuthCapabilities } from "./capabilities";
import { diagnoseCapabilityManifest, type ManifestDiagnosis } from "./capability-diagnostics";
import { deriveClerkFrontendApiHost } from "./clerk-csp";

export type AuthProviderMode = "legacy" | "dual" | "clerk";

function parseMode(raw: string | undefined): AuthProviderMode {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "dual" || v === "clerk") return v;
  // Unset, "legacy", or any typo → legacy (fail toward the known-good flow).
  return "legacy";
}

/** Server-side mode from AUTH_PROVIDER (route handlers, server components, middleware). */
export function authProviderMode(env: NodeJS.ProcessEnv = process.env): AuthProviderMode {
  return parseMode(env.AUTH_PROVIDER);
}

/**
 * Client-side mode from NEXT_PUBLIC_AUTH_PROVIDER. The literal env reference is
 * load-bearing: Next.js only inlines `process.env.NEXT_PUBLIC_*` accesses that
 * are written out in full.
 */
export function clientAuthMode(): AuthProviderMode {
  return parseMode(process.env.NEXT_PUBLIC_AUTH_PROVIDER);
}

/** True when the Clerk UI should be mounted at all (either rollout mode). */
export function isClerkUiMode(mode: AuthProviderMode): boolean {
  return mode !== "legacy";
}

/**
 * Server-side gate for the Clerk WEB surface: rollout switch on AND the
 * publishable key present (without the key the provider can't mount, so pages
 * fall back to the legacy flow rather than rendering a dead Clerk UI).
 */
export function clerkWebEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return authProviderMode(env) !== "legacy" && Boolean(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}

/**
 * SMS sign-in offered on the web? Explicit opt-in — the flag ships "false" in
 * aivo-web-flags (mirrors the identity chart's CLERK_SMS_ENABLED; flipped per
 * docs/auth/clerk-sms-operations.md once the Clerk instance actually has phone
 * identification + SMS delivery configured). Absent → OFF: offering a phone
 * flow the instance rejects strands users on an error they can't fix.
 */
export function clerkSmsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.CLERK_SMS_ENABLED ?? "").trim().toLowerCase() === "true";
}

/**
 * Social (Google/Apple/Microsoft) sign-in offered on the web? Mirrors the
 * identity chart's CLERK_SOCIAL_ENABLED. Unlike SMS this defaults ON — the
 * providers shipped enabled at cutover, so only an explicit "false" darkens
 * them (an absent flag must not withdraw a live method on upgrade).
 */
export function clerkSocialEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.CLERK_SOCIAL_ENABLED ?? "true").trim().toLowerCase() !== "false";
}

/**
 * The environment's auth-method capability snapshot (spec/03) — the ONE
 * server-side read both start-screen pages pass to their client components.
 * Composes the policy flags above with the ops verifier's certification
 * manifest (CLERK_METHOD_CAPABILITIES, written by
 * scripts/ops/clerk_verify_instance.py --capabilities-out).
 */
export function serverAuthCapabilities(env: NodeJS.ProcessEnv = process.env): AuthCapabilities {
  return resolveAuthCapabilities({
    clerkUiEnabled: clerkWebEnabled(env),
    smsFlag: clerkSmsEnabled(env),
    socialFlag: clerkSocialEnabled(env),
    manifestJson: env.CLERK_METHOD_CAPABILITIES ?? null,
    maxAgeHours: parseMaxAgeHours(env.CLERK_CAPABILITIES_MAX_AGE_HOURS),
  });
}

/**
 * Nonsecret diagnosis of the SAME env input serverAuthCapabilities() resolves
 * for /signin, bound to the instance this process's publishable key targets.
 */
export function serverCapabilityDiagnosis(
  env: NodeJS.ProcessEnv = process.env,
  sha256Hex?: (raw: string) => string,
): ManifestDiagnosis {
  return diagnoseCapabilityManifest({
    sha256Hex,
    manifestJson: env.CLERK_METHOD_CAPABILITIES ?? null,
    maxAgeHours: parseMaxAgeHours(env.CLERK_CAPABILITIES_MAX_AGE_HOURS),
    expectedFrontendApi: deriveClerkFrontendApiHost(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
  });
}

function parseMaxAgeHours(raw: string | undefined): number | undefined {
  const parsed = Number.parseInt((raw ?? "").trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
