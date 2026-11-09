/**
 * The original app called its own Next route handlers at `/api/*` (BFF proxy,
 * auth, step-up, support-view). In this deployment those handlers are served
 * by the API server under the artifact base, `/control-plane/api/*`. The
 * original modules keep their exact `/api/...` paths; this shim rebases every
 * same-origin request that starts with `/api/` exactly once.
 */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** `/api/x` -> `/control-plane/api/x`; anything else unchanged. */
export function apiUrl(path: string): string {
  if (path.startsWith("/api/") && !path.startsWith(`${BASE}/`)) return `${BASE}${path}`;
  return path;
}

function rebase(input: RequestInfo | URL): RequestInfo | URL {
  if (typeof input === "string") return apiUrl(input);
  if (input instanceof URL) {
    if (input.origin === window.location.origin && input.pathname.startsWith("/api/")) {
      const u = new URL(input.href);
      u.pathname = BASE + u.pathname;
      return u;
    }
    return input;
  }
  if (typeof Request !== "undefined" && input instanceof Request) {
    const u = new URL(input.url);
    if (u.origin === window.location.origin && u.pathname.startsWith("/api/")) {
      u.pathname = BASE + u.pathname;
      return new Request(u.href, input);
    }
  }
  return input;
}

let installed = false;
export function installApiBase(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const rebased = rebase(input);
    // Same-origin calls always carry the httpOnly platform session cookie.
    return original(rebased, init && init.credentials ? init : { ...init, credentials: "same-origin" });
  };
}
