import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "../wire/transport";

type ServiceName = "learning" | "family";
type WriteMethod = "POST" | "PATCH" | "PUT" | "DELETE";

export type LxResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: "offline" | "forbidden" | "conflict" | "expired" | "invalid" | "unavailable"; status: number | null; body?: unknown; error: string | null };

export function newIdempotencyKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function unavailable<T>(service: ServiceName): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: `${service} service is unavailable` },
  });
}

export function learningRead<T>(path: string): Promise<Result<T>> {
  return viaService<unknown, T>("learning", path, (wire) => wire as T, () => unavailable("learning"));
}

export function familyRead<T>(path: string): Promise<Result<T>> {
  return viaService<unknown, T>("family", path, (wire) => wire as T, () => unavailable("family"));
}

export function learningWrite<T>(path: string, method: WriteMethod, body?: unknown): Promise<Result<T>> {
  return viaServiceWrite<unknown, T>(
    "learning",
    path,
    {
      method,
      ...(body === undefined ? {} : { body }),
      ...(body instanceof Blob ? { contentType: body.type || "application/octet-stream" } : {}),
    },
    (wire) => wire as T,
    () => unavailable("learning"),
  );
}

export function familyWrite<T>(path: string, method: WriteMethod, body?: unknown): Promise<Result<T>> {
  return viaServiceWrite<unknown, T>(
    "family",
    path,
    { method, ...(body === undefined ? {} : { body }) },
    (wire) => wire as T,
    () => unavailable("family"),
  );
}

export type LearningExperienceResult<T> = Result<T>;

export function isLearningExperienceSuccess<T>(
  result: Result<T>,
): result is Result<T> & { status: "success"; data: T } {
  return result.status === "success";
}

export async function lxCall<T>(
  url: string,
  init: { method?: WriteMethod; body?: unknown; idempotencyKey?: string } = {},
): Promise<LxResult<T>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, kind: "offline", status: null, error: null };
  }

  const match = url.match(/^\/api\/bff\/([^/]+)(.*)$/);
  const service = match?.[1] ?? "learning";
  const path = match?.[2] ?? url;
  const fallback = () => unavailable<T>(service as ServiceName);
  const result = init.method
    ? await viaServiceWrite<unknown, T>(
        service,
        path,
        {
          method: init.method,
          ...(init.body === undefined ? {} : { body: init.body }),
          ...(init.idempotencyKey ? { headers: { "Idempotency-Key": init.idempotencyKey } } : {}),
        },
        (wire) => wire as T,
        fallback,
      )
    : await viaService<unknown, T>(service, path, (wire) => wire as T, fallback);

  if (result.status === "success") return { ok: true, data: result.data as T };
  const code = result.error?.code ?? "unavailable";
  const status = Number(result.error?.ref?.match(/AIVO-SVC-(\d+)/)?.[1] ?? 0) || null;
  const kind =
    code === "SERVICE_UNREACHABLE" ? "offline"
    : status === 401 || status === 403 ? "forbidden"
      : status === 409 ? "conflict"
        : status === 410 ? "expired"
          : status === 422 ? "invalid"
            : "unavailable";
  return {
    ok: false,
    kind,
    status,
    body: result.error?.details?.body,
    error: code,
  };
}
