/**
 * Bridge for former Next.js server actions. The original action runs on the
 * API server at POST /api/server-actions/<name>; arguments are JSON-encoded
 * (FormData as an entry list). The server answers one of:
 *   { result: <value> }   — the action returned
 *   { redirect: "/path" } — the action called redirect()
 *   { error: "message" }  — the action threw
 * A redirect performs a full document navigation so the new session cookie is
 * observed everywhere (the same effect as Next's server-action redirect).
 */
import { hardNavigate } from "./navigation";
import { invalidateSessionCache } from "@/lib/auth/session";

function encodeArg(arg: unknown): unknown {
  if (typeof FormData !== "undefined" && arg instanceof FormData) {
    const entries: Array<[string, string]> = [];
    arg.forEach((v, k) => {
      if (typeof v === "string") entries.push([k, v]);
    });
    return { __formData: entries };
  }
  return arg === undefined ? null : arg;
}

export async function callServerAction<T>(name: string, args: unknown[]): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/server-actions/${name}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ args: args.map(encodeArg) }),
  });
  let body: { result?: T; redirect?: string; error?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON */
  }
  if (body.redirect) {
    invalidateSessionCache();
    hardNavigate(body.redirect, false);
    // The document is navigating away; keep the caller pending like Next does.
    return new Promise<T>(() => undefined);
  }
  if (!res.ok || body.error) {
    throw new Error(body.error ?? `Server action ${name} failed (${res.status})`);
  }
  invalidateSessionCache();
  return body.result as T;
}

/**
 * Former server-component data loaders. POST /api/server-loaders/<name>
 * with { args } -> { result } | { error }. The server derives identity
 * (tenant, user) from the session cookie, never from these arguments.
 */
export async function callServerLoader<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/server-loaders/${name}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ args }),
  });
  let body: { result?: T; error?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok || body.error !== undefined) {
    throw new Error(body.error ?? `Server loader ${name} failed (${res.status})`);
  }
  return body.result as T;
}
