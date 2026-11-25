export interface DiscoveryErrorBody {
  code?: unknown;
  error?: unknown;
  reason?: unknown;
}

export function isDiscoveryHold(status: number, body: unknown): boolean {
  return (
    status === 409 &&
    !!body &&
    typeof body === "object" &&
    (body as DiscoveryErrorBody).error === "discovery_review_required"
  );
}

export function isDiscoveryCheckUnavailable(status: number, body: unknown): boolean {
  if (status !== 503 || !body || typeof body !== "object") return false;
  const error = body as DiscoveryErrorBody;
  return (
    error.code === "discovery_release_unavailable" ||
    ((error.code === "lesson_generation_unavailable" ||
      error.error === "lesson_generation_unavailable") &&
      error.reason === "discovery_release_unavailable")
  );
}

export function discoveryFailure(
  error: { code?: string; details?: unknown } | null | undefined,
): "hold" | "unavailable" | null {
  if (!error) return null;
  if (error.code === "discovery_review_required") return "hold";
  if (error.code === "discovery_release_unavailable") return "unavailable";
  const details =
    error.details && typeof error.details === "object"
      ? (error.details as Record<string, unknown>)
      : {};
  const status =
    typeof details.httpStatus === "number"
      ? details.httpStatus
      : Number(/^SVC_(\d+)$/.exec(error.code ?? "")?.[1]);
  const body =
    details.body && typeof details.body === "object" ? details.body : details;
  if (isDiscoveryHold(status, body)) return "hold";
  if (isDiscoveryCheckUnavailable(status, body)) return "unavailable";
  return null;
}

export function discoveryAwaitingApproval(
  readiness: { learnerDiscovery?: { state: string } } | null | undefined,
  sources: ReadonlyArray<{ type: string; status: string }> | null | undefined,
): boolean {
  return (
    readiness?.learnerDiscovery?.state === "complete" &&
    !!sources?.some((source) => source.type === "learner_baseline" && source.status === "awaiting_review")
  );
}
