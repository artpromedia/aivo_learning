/**
 * Shared API base-URL resolution for the data layer.
 *
 * Web runs same-origin, so API_BASE stays empty → relative `/api/**` paths (unchanged behavior).
 * The mobile app (React Native, which has no implicit origin) sets `EXPO_PUBLIC_API_URL` — and web
 * may set `NEXT_PUBLIC_API_URL` — to an absolute origin so it reaches the SAME endpoints as the web
 * app. Both `call()` (index.ts) and the BFF transport (transport.ts) prefix their paths through here.
 */
export const API_BASE: string = (() => {
  try {
    // Direct member access is required — Expo (babel-preset-expo) and Next inline `process.env.*`
    // statically at build time; aliasing process.env to a local defeats that replacement.
    const expo = typeof process !== "undefined" && process.env.EXPO_PUBLIC_API_URL;
    const next = typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL;
    return String(expo || next || "").replace(/\/+$/, "");
  } catch {
    return "";
  }
})();

/** Prefix a relative API path with API_BASE; absolute URLs pass through unchanged. */
export const apiUrl = (path: string): string =>
  /^https?:\/\//.test(path) ? path : API_BASE + path;

/**
 * Injectable auth-header provider. Web leaves this unset and authenticates via the httpOnly
 * `aivo_session` cookie (same-origin). React Native has no cookie jar, so the mobile app calls
 * `setAuthHeaderProvider` after login to attach `Authorization: Bearer <token>` to every BFF /
 * route call; the BFF verifies and accepts that token for cookieless clients.
 */
export type AuthHeaders = Record<string, string>;
let authHeaderProvider: () => AuthHeaders = () => ({});
export function setAuthHeaderProvider(provider: () => AuthHeaders): void {
  authHeaderProvider = provider;
}

/**
 * RT-27: optional 401 recovery. Mobile installs a single-flight token refresh
 * here; when set, a 401 awaits it once and the request is retried once with
 * fresh headers. Web leaves it unset, so its behaviour is unchanged.
 */
export type UnauthorizedHandler = () => Promise<boolean>;
let unauthorizedHandler: UnauthorizedHandler | null = null;
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}
export function currentUnauthorizedHandler(): UnauthorizedHandler | null {
  return unauthorizedHandler;
}

/**
 * Producing surface for evidence provenance (ADR 0011 Phase 12). Expo
 * inlines EXPO_PUBLIC_API_URL at build time, so its presence is a reliable
 * build-time marker for the React Native app; web builds never set it.
 * Travels as `x-aivo-surface` on every data-layer call so mobile-originated
 * lesson evidence is attributable (`mobile_lesson_shell` vs `lesson_shell`).
 */
export const CLIENT_SURFACE: "mobile" | "web" = (() => {
  try {
    return typeof process !== "undefined" && process.env.EXPO_PUBLIC_API_URL ? "mobile" : "web";
  } catch {
    return "web";
  }
})();

export function authHeaders(): AuthHeaders {
  return { "x-aivo-surface": CLIENT_SURFACE, ...authHeaderProvider() };
}
