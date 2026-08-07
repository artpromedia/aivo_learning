import "server-only";

/**
 * Server-side source transport for the customer-admin dashboards.
 *
 * Server components call the owning service DIRECTLY (no HTTP hop through
 * the BFF route in the same process) using the same primitives the BFF
 * uses: the verified session's identity token (re-minted when expired) and
 * the service registry's base URL. Readers NEVER throw — every outcome is
 * encoded in the AdminSourceResult state so the orchestrator can Promise.all
 * without a rejection path and one failed source degrades one card:
 *
 *   - unset service URL      → not_configured
 *   - 401/403                → permission_limited (data stays null)
 *   - timeout / network / 5xx→ unavailable (retryable)
 *   - 2xx                    → ok/empty (per payload)
 */
import { failedResult, type AdminSourceResult } from "@aivo/admin-contracts";
import type { SessionData } from "@/lib/auth/session";
import { serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";

const READ_TIMEOUT_MS = 15_000;

function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return true;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { exp?: unknown };
    if (typeof payload.exp !== "number") return true;
    return Date.now() / 1000 >= payload.exp - 30;
  } catch {
    return true;
  }
}

export interface ServiceReadOk<T> {
  kind: "ok";
  body: T;
  status: number;
}
export interface ServiceReadFailed {
  kind: "failed";
  state: "not_configured" | "permission_limited" | "unavailable";
  reasonCode: string;
  retryable: boolean;
}
export type ServiceRead<T> = ServiceReadOk<T> | ServiceReadFailed;

/**
 * One authenticated GET against a registered service. Never throws.
 * The Authorization token derives from the VERIFIED session (its identity
 * token, or a re-minted stand-in) — request-supplied credentials are never
 * forwarded from here.
 */
export async function readService<T>(
  svc: string,
  path: string,
  session: SessionData,
): Promise<ServiceRead<T>> {
  const base = serviceBaseUrl(svc);
  if (!base) {
    return { kind: "failed", state: "not_configured", reasonCode: "service_url_unset", retryable: false };
  }
  let token = session.accessToken;
  if (!token || isJwtExpired(token)) {
    token = (await mintServiceToken(session)) ?? undefined;
  }
  if (!token) {
    return { kind: "failed", state: "permission_limited", reasonCode: "no_identity_token", retryable: false };
  }
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      headers: { accept: "application/json", authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
  } catch (err) {
    const timeout = err instanceof Error && err.name === "TimeoutError";
    return {
      kind: "failed",
      state: "unavailable",
      reasonCode: timeout ? "timeout" : "network",
      retryable: true,
    };
  }
  if (res.status === 401 || res.status === 403) {
    return { kind: "failed", state: "permission_limited", reasonCode: `http_${res.status}`, retryable: false };
  }
  if (!res.ok) {
    return { kind: "failed", state: "unavailable", reasonCode: `http_${res.status}`, retryable: true };
  }
  try {
    return { kind: "ok", body: (await res.json()) as T, status: res.status };
  } catch {
    return { kind: "failed", state: "unavailable", reasonCode: "bad_json", retryable: true };
  }
}

/** Project a failed transport read into a typed AdminSourceResult. */
export function failedSource<T>(
  failed: ServiceReadFailed,
  meta: { source: string; readAt: string; scope?: AdminSourceResult<T>["scope"] },
): AdminSourceResult<T> {
  return failedResult<T>(failed.state, {
    source: meta.source,
    readAt: meta.readAt,
    reasonCode: failed.reasonCode,
    retryable: failed.retryable,
    scope: meta.scope,
  });
}
