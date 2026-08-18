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
