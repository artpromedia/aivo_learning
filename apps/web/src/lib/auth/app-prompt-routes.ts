import { stripLocalePrefix } from "@/i18n/config";

/**
 * Auth routes where the "Prefer the AIVO app?" module must NOT render.
 *
 * These screens are transient or processing-only: an OAuth/SSO return leg,
 * the sign-out hand-off, the email-verification exchange, and the identity-
 * review status card. A store prompt there would flash during a redirect or
 * distract from a step the user did not choose. Every other route in the
 * auth zone — sign in (all methods), sign up, learner PIN, MFA, forgot/reset,
 * recovery, welcome, context, invitation acceptance — is human-facing and
 * shows the module when a store is live.
 *
 * Matched as path prefixes on the locale-stripped pathname, so `/de/signout`
 * and `/signin/callback/oauth` are both suppressed.
 */
export const AUTH_APP_PROMPT_HIDDEN_ROUTES: readonly string[] = [
  "/signin/callback",
  "/signout",
  "/verify-email",
  "/signin/review",
];

export function isAuthAppPromptSuppressed(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const { path } = stripLocalePrefix(pathname);
  const clean = path.replace(/\/+$/, "") || "/";
  return AUTH_APP_PROMPT_HIDDEN_ROUTES.some((route) => clean === route || clean.startsWith(`${route}/`));
}
