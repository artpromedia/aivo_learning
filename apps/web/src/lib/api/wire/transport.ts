/**
 * Surface-flip transport (M4). Calls the migrated service through the BFF and adapts its native
 * response into the frontend's Result<T> envelope. When the service is unconfigured (BFF 503) or
 * unreachable from this context (SSR/relative fetch), it falls back to the supplied fixture — so a
 * flipped surface degrades to its mock instead of breaking, and the env gate stays in one place.
 */
import type { Result } from "@/lib/contracts/types";
import { apiUrl, authHeaders } from "./base";

export async function viaService<W, T>(
  svc: string,
  path: string,
  adapt: (wire: W) => T,
  fallback: () => Promise<Result<T>>,
): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(`/api/bff/${svc}${path}`), { headers: { accept: "application/json", ...authHeaders() } });
  } catch {
    return fallback();
  }
  if (res.status === 503) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    if (body?.error?.code === "SERVICE_UNCONFIGURED") return fallback();
  }
  if (!res.ok) {
    return {
      status: "error",
      error: { code: `SVC_${res.status}`, message: `${svc} request failed`, ref: `AIVO-SVC-${res.status}` },
    };
  }
  try {
    const wire = (await res.json()) as W;
    return { status: "success", data: adapt(wire) };
  } catch {
    return { status: "error", error: { code: "SVC_PARSE", message: `${svc} returned a bad response`, ref: "AIVO-SVC-PARSE" } };
  }
}

/**
 * Write variant of {@link viaService} — POST/PATCH/DELETE a body through the BFF. Same env-gated
 * fallback (503/unreachable → the fixture stub), so flipped mutations stay safe. 2xx with no JSON
 * body (e.g. 204) adapts `null`.
 */
export async function viaServiceWrite<W, T>(
  svc: string,
  path: string,
  init: { method: "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown },
  adapt: (wire: W) => T,
  fallback: () => Promise<Result<T>>,
): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(`/api/bff/${svc}${path}`), {
      method: init.method,
      headers: { accept: "application/json", "content-type": "application/json", ...authHeaders() },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    return fallback();
  }
  if (res.status === 503) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    if (body?.error?.code === "SERVICE_UNCONFIGURED") return fallback();
  }
  if (!res.ok) {
    return { status: "error", error: { code: `SVC_${res.status}`, message: `${svc} request failed`, ref: `AIVO-SVC-${res.status}` } };
  }
  const wire = (await res.json().catch(() => null)) as W;
  return { status: "success", data: adapt(wire) };
}
