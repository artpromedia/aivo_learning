/**
 * Default destination for shared error-state Get-help buttons. Callers that need a
 * scoped help topic (e.g. /help/invite, /help/onboarding) still pass their own
 * `onGetHelp`; everything else falls through to /help.
 */
export const HELP_HREF = "/help";

/** Navigate to the platform help page. Safe to call from event handlers in either
 *  server- or client-rendered components — the click only fires in the browser. */
export function openHelp(): void {
  if (typeof window !== "undefined") {
    window.location.assign(HELP_HREF);
  }
}
