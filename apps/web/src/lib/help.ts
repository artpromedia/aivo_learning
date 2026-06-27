/**
 * Default destination for shared error-state Get-help buttons. The help center is now
 * a separate Next.js app deployed at https://help.aivolearning.com — links are absolute so
 * the browser navigates cross-origin (and Next's `<Link>` prefetcher doesn't try to fetch an
 * RSC payload from this app, which would 404). Scoped topics (e.g. /invite, /onboarding) still
 * resolve under the same origin via `${HELP_HREF}/invite`.
 */
export const HELP_HREF = "https://help.aivolearning.com";

/** Navigate to the platform help page (cross-origin). Safe to call from event handlers in either
 *  server- or client-rendered components — the click only fires in the browser. */
export function openHelp(): void {
  if (typeof window !== "undefined") {
    window.location.assign(HELP_HREF);
  }
}
