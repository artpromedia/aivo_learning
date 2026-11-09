/**
 * Browser half of the staff loader bridge.
 *
 * Former async server reads (requirePlatform, BFF source reads, intel feeds…)
 * run on the API server, NOT in the browser: every bridged export POSTs
 *   POST /control-plane/api/_loaders
 *   { "module": "platform-api/server", "name": "readTenantsSource", "args": [...] }
 * with the httpOnly `aivo_platform_session` cookie. The server executes the
 * ORIGINAL exported function from an exact (module, fn) allowlist under the
 * request's session and answers one of:
 *   200 { "result": <json> }        — the function returned
 *   200 { "redirect": "/login" }    — the function called redirect()
 *   200 { "notFound": true }        — the function called notFound()
 *   4xx/5xx { "error": "…" }        — the function threw / was refused
 * A redirect is re-thrown as the client RedirectSignal so requirePlatform's
 * /login, /login/mfa and /platform/denied redirects stay server-authoritative.
 * No secret, token or signing key ever crosses this boundary.
 */
import { NotFoundSignal, RedirectSignal } from "@/next-compat/runtime";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
export const LOADER_ENDPOINT = `${BASE}/api/_loaders`;

export class LoaderError extends Error {
  constructor(
    message: string,
    public status: number,
    public module: string,
    public fn: string,
  ) {
    super(message);
    this.name = "LoaderError";
  }
}

/** Short in-flight/very-recent dedupe so a layout + page asking for the same view share one request. */
const recent = new Map<string, { at: number; p: Promise<unknown> }>();
const DEDUPE_MS = 1500;

export function callLoader<T>(module: string, fn: string, args: unknown[] = [], opts: { dedupe?: boolean } = {}): Promise<T> {
  const wireModule = module.replace(/^lib\//, "");
  const payload = JSON.stringify({ module: wireModule, name: fn, args: args.map((a) => (a === undefined ? null : a)) });
  if (opts.dedupe) {
    const hit = recent.get(payload);
    if (hit && Date.now() - hit.at < DEDUPE_MS) return hit.p as Promise<T>;
  }
  const p = run<T>(module, fn, payload);
  if (opts.dedupe) {
    recent.set(payload, { at: Date.now(), p });
    p.catch(() => recent.delete(payload));
  }
  return p;
}

export function clearLoaderCache(): void {
  recent.clear();
}

async function run<T>(module: string, fn: string, payload: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(LOADER_ENDPOINT, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: payload,
    });
  } catch (e) {
    throw new LoaderError(`Loader transport failed: ${(e as Error).message}`, 0, module, fn);
  }
  let body: { result?: unknown; redirect?: string; notFound?: boolean; error?: string | { code?: string; message?: string } } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON */
  }
  if (typeof body.redirect === "string") throw new RedirectSignal(body.redirect, true);
  if (body.notFound) throw new NotFoundSignal();
  if (res.status === 401) throw new RedirectSignal("/login", true);
  if (!res.ok || "error" in body) {
    const err = body.error;
    const msg = typeof err === "string" ? err : err?.message ?? `Loader ${module}#${fn} failed (${res.status})`;
    throw new LoaderError(msg, res.status, module, fn);
  }
  return body.result as T;
}
