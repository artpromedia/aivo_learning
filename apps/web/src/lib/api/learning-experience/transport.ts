import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "../wire/transport";
import { markLearningExperienceDisabled, type LearningExperienceFeature } from "@/lib/learning-experience/feature-disabled";

type ServiceName = "learning" | "family";
type WriteMethod = "POST" | "PATCH" | "PUT" | "DELETE";

export function newIdempotencyKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function unavailable<T>(service: ServiceName): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: `${service} service is unavailable` },
  });
}

function featureForPath(path: string): LearningExperienceFeature | null {
  if (path.includes("/co-learning/")) return "coLearning";
  if (path.includes("/projects/") || path.includes("/portfolio/")) return "projects";
  if (path.includes("/offline/")) return "offline";
  if (path.includes("/classroom") || path.includes("/classes/")) return "classroom";
  if (path.includes("/voice/") || path.endsWith("/voice")) return "learnerVoice";
  return null;
}

function notifyIfDisabled<T>(path: string, result: Result<T>): Result<T> {
  if (result.status === "error" && result.error?.code === "feature_disabled") {
    const feature = featureForPath(path);
    if (feature) markLearningExperienceDisabled(feature);
  }
  return result;
}

export async function learningRead<T>(path: string): Promise<Result<T>> {
  return notifyIfDisabled(path, await viaService<unknown, T>(
    "learning",
    path,
    (wire) => wire as T,
    () => unavailable("learning"),
    { contractErrors: true },
  ));
}

export async function familyRead<T>(path: string): Promise<Result<T>> {
  return notifyIfDisabled(path, await viaService<unknown, T>(
    "family",
    path,
    (wire) => wire as T,
    () => unavailable("family"),
    { contractErrors: true },
  ));
}

export async function learningWrite<T>(path: string, method: WriteMethod, body?: unknown): Promise<Result<T>> {
  return notifyIfDisabled(path, await viaServiceWrite<unknown, T>(
    "learning",
    path,
    {
      method,
      ...(body === undefined ? {} : { body }),
      ...(body instanceof Blob ? { contentType: body.type || "application/octet-stream" } : {}),
      contractErrors: true,
    },
    (wire) => wire as T,
    () => unavailable("learning"),
  ));
}

export async function familyWrite<T>(path: string, method: WriteMethod, body?: unknown): Promise<Result<T>> {
  return notifyIfDisabled(path, await viaServiceWrite<unknown, T>(
    "family",
    path,
    { method, ...(body === undefined ? {} : { body }), contractErrors: true },
    (wire) => wire as T,
    () => unavailable("family"),
  ));
}

export type LearningExperienceResult<T> = Result<T>;

export function isLearningExperienceSuccess<T>(
  result: Result<T>,
): result is Result<T> & { status: "success"; data: T } {
  return result.status === "success";
}
