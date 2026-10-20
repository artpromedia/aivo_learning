import type { LxCallInit, LxErrorKind, LxResult } from "./transportTypes";
import { markLearningExperienceDisabled } from "./capabilities";

function errorValue(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const error = (body as { error?: unknown }).error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  if (typeof (body as { code?: unknown }).code === "string") return (body as { code: string }).code;
  return null;
}

function classify(status: number, body: unknown): LxErrorKind | null {
  const error = errorValue(body);
  if ([404, 501, 503].includes(status) || error === "feature_disabled") return "unavailable";
  if (status === 401 || status === 403) return "forbidden";
  if (status === 409) return "conflict";
  if (status === 410) return "expired";
  if (status >= 400 && status < 500) return "invalid";
  if (status >= 500) return "unavailable";
  return null;
}

export interface LxTransportDependencies {
  fetchFn: typeof fetch;
  apiUrl: (path: string) => string;
  authHeaders: () => Record<string, string>;
  newIdempotencyKey: () => string;
}

export function createLxTransport(deps: LxTransportDependencies) {
  return async function lxCall<T>(path: string, init: LxCallInit = {}): Promise<LxResult<T>> {
    const method = (init.method ?? (init.body === undefined ? "GET" : "POST")).toUpperCase();
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { ok: false, kind: "offline", status: null, error: null, body: null };
    }
    const headers: Record<string, string> = { accept: "application/json", ...deps.authHeaders() };
    const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
    if (init.body !== undefined && init.rawBody) headers["content-type"] = init.contentType ?? "application/octet-stream";
    else if (init.body !== undefined && !isFormData) headers["content-type"] = "application/json";
    if (method !== "GET") headers["Idempotency-Key"] = init.idempotencyKey ?? deps.newIdempotencyKey();
    let response: Response;
    try {
      response = await deps.fetchFn(deps.apiUrl(path), {
        method,
        headers,
        credentials: "include",
        ...(init.body === undefined ? {} : {
          body: isFormData ? (init.body as FormData) : init.rawBody ? (init.body as BodyInit) : JSON.stringify(init.body),
        }),
      });
    } catch {
      return { ok: false, kind: "offline", status: null, error: null, body: null };
    }
    const text = await response.text().catch(() => "");
    let body: unknown = null;
    if (text) {
      try { body = JSON.parse(text) as unknown; } catch { body = null; }
    }
    if (response.status === 503 && errorValue(body) === "feature_disabled") {
      if (path.includes("/co-learning/")) markLearningExperienceDisabled("coLearning");
      else if (path.includes("/projects/") || path.includes("/portfolio/")) markLearningExperienceDisabled("projects");
      else if (path.includes("/classroom") || path.includes("/classes/")) markLearningExperienceDisabled("classroom");
      else if (path.includes("/offline/")) markLearningExperienceDisabled("offlinePackages");
      else if (path.includes("/voice/")) markLearningExperienceDisabled("learnerVoice");
    }
    const kind = classify(response.status, body);
    if (kind) return { ok: false, kind, status: response.status, error: errorValue(body), body };
    if (!response.ok) return { ok: false, kind: "unavailable", status: response.status, error: errorValue(body), body };
    if (body && typeof body === "object" && (body as { status?: unknown }).status === "success" && "data" in body) {
      return { ok: true, data: (body as { data: T }).data };
    }
    return { ok: true, data: body as T };
  };
}
