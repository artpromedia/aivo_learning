/** Redirects from the original next.config.mjs, applied client-side. */
const HELP_CENTER_URL = (process.env.NEXT_PUBLIC_HELP_CENTER_URL ?? "https://help.aivolearning.com").replace(/\/$/, "");

const EXACT: Record<string, string> = {
  "/help/onboarding": `${HELP_CENTER_URL}/getting-started`,
  "/virtual-brain": "/platform/learner-profile",
  "/features": "/platform",
  "/functioning-levels": "/institutions/special-education",
  "/for-families": "/families/iep-neurodiverse",
  "/for-schools": "/institutions/schools-districts",
  "/for-districts": "/institutions/schools-districts",
  "/for-special-education": "/institutions/special-education",
  "/for-iep-integration": "/platform/iep-support",
  "/pricing/family": "/families/pricing",
  "/platform/tutors": "/tutors",
  "/platform/focus": "/focus",
  "/legal/privacy": "/privacy",
  "/legal/terms": "/terms",
  "/legal/cookie": "/cookie",
  "/legal/coppa": "/coppa",
  "/legal/ferpa": "/ferpa",
  "/legal/delete-account": "/delete-account",
};

export function matchConfigRedirect(pathname: string, search: string): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  const qs = search ? `?${search}` : "";
  const exact = EXACT[path];
  if (exact) return exact + qs;
  if (path === "/help" || path.startsWith("/help/")) {
    return `${HELP_CENTER_URL}${path.slice("/help".length)}${qs}`;
  }
  return null;
}
