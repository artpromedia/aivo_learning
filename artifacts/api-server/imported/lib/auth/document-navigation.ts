/**
 * Full-document navigation seam (red-team §D).
 *
 * A successful AIVO exchange must leave the auth flow with
 * `window.location.replace(next)` — a FULL document replacement — rather than
 * router.replace + router.refresh: the destination replaces the auth document
 * in history, the freshly-sealed aivo_session is evaluated by a fresh server
 * request, and no stale auth React tree can survive in the client router
 * cache for Back to restore. jsdom cannot stub `window.location`, so the
 * call rides through this one-method object that tests spy on instead.
 */
export const documentNavigation = {
  replace(url: string): void {
    window.location.replace(url);
  },
};
