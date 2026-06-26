import type { Result } from "./types";

/**
 * Browser → platform BFF fetch wrapper. All platform data flows through
 * /api/bff/<svc>/<path>, where the BFF attaches the server-authoritative
 * identity. When the backend is unconfigured (503) we fall back to typed
 * fixtures so the control plane renders in local/preview environments — never
 * in production, where `NEXT_PUBLIC_PLATFORM_FIXTURES` is unset.
 */

const FIXTURES_ENABLED = process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true";

export async function bffGet<T>(path: string, fixture: () => T): Promise<Result<T>> {
  try {
    const res = await fetch(`/api/bff/${path}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (res.status === 503 && FIXTURES_ENABLED) {
      const data = fixture();
      return Array.isArray(data) && data.length === 0
        ? { status: "empty" }
        : { status: "success", data };
    }
    if (!res.ok) return { status: "error", error: `HTTP_${res.status}` };
    const data = (await res.json()) as T;
    return { status: "success", data };
  } catch {
    if (FIXTURES_ENABLED) return { status: "success", data: fixture() };
    return { status: "error", error: "NETWORK" };
  }
}

/**
 * Mutating call with step-up support. `stepUpToken` (when supplied) is forwarded
 * to the BFF as `x-step-up-token`; high-risk operations require it and the
 * backend verifies it independently.
 */
export async function bffMutate<T>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  stepUpToken?: string,
): Promise<Result<T>> {
  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (stepUpToken) headers["x-step-up-token"] = stepUpToken;
    const res = await fetch(`/api/bff/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) return { status: "error", error: `HTTP_${res.status}` };
    const data = (await res.json().catch(() => ({}))) as T;
    return { status: "success", data };
  } catch {
    return { status: "error", error: "NETWORK" };
  }
}
