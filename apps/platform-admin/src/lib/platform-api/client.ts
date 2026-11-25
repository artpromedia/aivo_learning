import type { Result } from "./types";

/**
 * Browser → platform BFF fetch wrapper. All platform data flows through
 * /api/bff/<svc>/<path>, where the BFF attaches the server-authoritative
 * identity. When the backend is unconfigured (503) we fall back to typed
 * fixtures so the control plane renders in local/preview environments — never
 * in production, where `NEXT_PUBLIC_PLATFORM_FIXTURES` is unset.
 */

const fixturesEnabled = () =>
  process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true" &&
  process.env.NODE_ENV !== "production";

/**
 * Browser → platform BFF GET.
 * @param path    `<svc>/<downstream-path>` (e.g. "admin/api/admin-svc/tenants").
 * @param fixture dev-only fallback (rendered only when NEXT_PUBLIC_PLATFORM_FIXTURES=true); null preserves the read failure.
 * @param adapt   maps the REAL backend response (admin-svc often wraps arrays in
 *                an object, e.g. `{ tenants: [...] }`, or returns a different field
 *                set) into the console row shape `T`. Defaults to identity.
 */
export async function bffGet<T>(
  path: string,
  fixture: () => T | null,
  adapt: (wire: unknown) => T = (w) => w as T,
): Promise<Result<T>> {
  try {
    const res = await fetch(`/api/bff/${path}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (res.status === 503 && fixturesEnabled()) {
      const data = fixture();
      if (data === null) return { status: "error", error: `HTTP_${res.status}` };
      return Array.isArray(data) && data.length === 0
        ? { status: "empty" }
        : { status: "success", data };
    }
    if (!res.ok) return { status: "error", error: `HTTP_${res.status}` };
    const wire = await res.json();
    const data = adapt(wire);
    if (Array.isArray(data) && data.length === 0) return { status: "empty" };
    return { status: "success", data };
  } catch {
    if (fixturesEnabled()) {
      const data = fixture();
      if (data !== null) return { status: "success", data };
    }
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
  options?: { idempotencyKey?: string },
): Promise<Result<T>> {
  try {
    // No content-type on bodiless writes (cancel/retry/download-sign):
    // Fastify rejects an empty application/json body with 400.
    const headers: Record<string, string> = body === undefined ? {} : { "content-type": "application/json" };
    if (stepUpToken) headers["x-step-up-token"] = stepUpToken;
    // A retried uncertain write must carry the SAME key so the backend can
    // replay its receipt instead of executing twice.
    if (options?.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey;
    const res = await fetch(`/api/bff/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) {
      // Surface the backend's own error message (e.g. "Billing service
      // unreachable; no district was created") instead of flattening every
      // failure to an opaque HTTP code — the operator needs the real reason to
      // act (retry, resend invite, fix config). Falls back to the status code.
      // When the backend returns a typed conflict body (e.g. identity-svc 409
      // `{ error, code, field }`), forward the structured hints so callers can
      // anchor the error against a specific input.
      const j = (await res.json().catch(() => ({}))) as {
        error?:
          | string
          | {
              code?: string;
              message?: string;
              fields?: Array<{ field?: string }>;
            };
        message?: string;
        operation?: string;
        scope?: string;
        code?: string;
        field?: string;
        current?: unknown;
      };
      const nested =
        j.error && typeof j.error === "object" ? j.error : undefined;
      const rawError = typeof j.error === "string" ? j.error : nested?.message;
      const code =
        j.code ??
        nested?.code ??
        (typeof j.error === "string" ? j.error : undefined);
      // Step-up requirement — surfaced FIRST, regardless of status code, so
      // the island can open <StepUpDialog/> and retry with a fresh grant.
      // Backends are inconsistent on the wire: most admin-svc routes reply
      // 401 `{ error: "step_up_required" }` with no `code`; the evidence
      // routes reply `error`+`code` and map an invalid/expired/consumed token
      // to 403. Matching `code` OR `error`, case-insensitively, on ANY error
      // status is what makes every variant open the dialog instead of dying
      // as an opaque HTTP_4xx.
      const marker = (code ?? rawError ?? "").toLowerCase();
      if ([code, rawError].some((value) => typeof value === "string" && value.toLowerCase() === "step_up_required")) {
        return {
          status: "error",
          error: "step_up_required",
          httpStatus: res.status,
          ...(typeof j.operation === "string" ? { operation: j.operation } : {}),
          ...(typeof j.scope === "string" ? { scope: j.scope } : {}),
        };
      }
      // The BFF refuses to proxy once the identity access token has expired
      // and cannot be re-minted (401 { code: "SESSION_EXPIRED" }). Surface it
      // as a typed marker so consoles can say "sign in again" instead of the
      // opaque HTTP_401 that made the coupon-create failure untraceable.
      if (marker === "session_expired") {
        return {
          status: "error",
          error: "SESSION_EXPIRED",
          httpStatus: res.status,
        };
      }
      if (res.status === 401) {
        return { status: "error", error: "HTTP_401", httpStatus: res.status };
      }
      const detail = String(rawError ?? j.message ?? "").trim();
      const out: {
        status: "error";
        error: string;
        code?: string;
        field?: string;
        current?: unknown;
        httpStatus?: number;
      } = {
        status: "error",
        error: detail || `HTTP_${res.status}`,
        httpStatus: res.status,
      };
      if (typeof code === "string" && code) out.code = code;
      if (typeof j.field === "string" && j.field) out.field = j.field;
      else if (nested?.fields?.[0]?.field) out.field = nested.fields[0].field;
      if (j.current !== undefined) out.current = j.current;
      return out;
    }
    const data = (await res.json().catch(() => ({}))) as T;
    return { status: "success", data };
  } catch {
    return { status: "error", error: "NETWORK" };
  }
}
