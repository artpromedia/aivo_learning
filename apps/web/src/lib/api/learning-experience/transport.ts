import { apiUrl, authHeaders } from "../wire/base";

export type LxErrorKind = "unavailable" | "forbidden" | "conflict" | "invalid" | "offline" | "expired";

export type LxResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: LxErrorKind; status: number | null; error: string | null; body: unknown };

export interface LxCallInit {
  method?: string;
  body?: unknown;
  idempotencyKey?: string;
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

function errorValue(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const error = (body as { error?: unknown }).error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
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
  if (status >= 200 && status < 300 && body && typeof body === "object") {
    const version = (body as { contractVersion?: unknown }).contractVersion;
    if (version !== undefined && version !== "lx.v1") return "unavailable";
  }
  return null;
}

export async function lxCall<T>(path: string, init: LxCallInit = {}): Promise<LxResult<T>> {
  const method = (init.method ?? (init.body === undefined ? "GET" : "POST")).toUpperCase();
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, kind: "offline", status: null, error: null, body: null };
  }

  const headers: Record<string, string> = {
    accept: "application/json",
    ...authHeaders(),
  };
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body !== undefined && !isFormData) headers["content-type"] = "application/json";
  if (method !== "GET") headers["Idempotency-Key"] = init.idempotencyKey ?? newIdempotencyKey();

  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      headers,
      credentials: "include",
      ...(init.body === undefined ? {} : { body: isFormData ? (init.body as FormData) : JSON.stringify(init.body) }),
    });
  } catch {
    return { ok: false, kind: "offline", status: null, error: null, body: null };
  }

  const body = (await response.json().catch(() => null)) as unknown;
  const kind = classify(response.status, body);
  if (kind) {
    return { ok: false, kind, status: response.status, error: errorValue(body), body };
  }

  if (!response.ok) {
    return {
      ok: false,
      kind: "unavailable",
      status: response.status,
      error: errorValue(body),
      body,
    };
  }

  if (body && typeof body === "object" && (body as { status?: unknown }).status === "success" && "data" in body) {
    return { ok: true, data: (body as { data: T }).data };
  }
  return { ok: true, data: body as T };
}
