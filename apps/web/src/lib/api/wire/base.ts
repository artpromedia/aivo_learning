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
    const expo = typeof process !== "undefined" ? process.env.EXPO_PUBLIC_API_URL : undefined;
    const next = typeof process !== "undefined" ? process.env.NEXT_PUBLIC_API_URL : undefined;
    return String(expo || next || "").replace(/\/+$/, "");
  } catch {
    return "";
  }
})();

/** Prefix a relative API path with API_BASE; absolute URLs pass through unchanged. */
export const apiUrl = (path: string): string =>
  /^https?:\/\//.test(path) ? path : API_BASE + path;
