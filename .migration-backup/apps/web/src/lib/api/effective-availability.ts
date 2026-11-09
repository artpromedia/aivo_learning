/** Consumes the real tutor-svc availability read; no local success fallback. */
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { apiUrl, authHeaders } from "./wire/base";
import { fetchWithDeadline, READ_TIMEOUT_MS } from "./wire/timeout";

export const AVAILABILITY_STATES = [
  "available",
  "practice_only",
  "locked_by_plan",
  "quota_exhausted",
  "unsupported_band",
  "content_not_qualified",
  "not_confirmed",
  "unknown",
  "unauthorized",
  "unavailable",
  "invalid",
  "stale",
] as const;
export type AvailabilityState = (typeof AVAILABILITY_STATES)[number];
export type AvailabilityScope = {
  sessionUserId?: string | null;
  learnerId: string;
  tutorKey?: string | null;
  gradeBand?: string | null;
};
export type AvailabilityTutor = {
  tutorKey: string;
  gradeBand: string | null;
  content: {
    state:
      | "available"
      | "starter_floor_only"
      | "unavailable"
      | "unsupported_band";
    sources: string[];
  };
  agenticSession: {
    state:
      | "available"
      | "disabled"
      | "unreviewed"
      | "not_configured"
      | "unsupported"
      | "temporarily_unavailable";
    reason: string;
    stage: string | null;
    rolloutPercent: number | null;
  };
  tools: {
    toolId: string;
    state: "available" | "disabled" | "temporarily_unavailable";
    reason?: string;
  }[];
  session: {
    state: "allowed" | "quota_exhausted" | "not_entitled";
    detail?: Record<string, unknown>;
  };
  asOf: string;
};
type Failure = "loading" | "unauthorized" | "unavailable" | "invalid" | "stale";
export type AvailabilityResult =
  | { status: Failure }
  | {
      status: "ready";
      perTutor: Record<string, AvailabilityTutor | undefined>;
      failures?: Record<string, Failure>;
      expiresAt: number;
    };
export const availabilityKey = (s: AvailabilityScope): string =>
  JSON.stringify([
    s.sessionUserId || null,
    s.learnerId,
    s.tutorKey ?? null,
    s.gradeBand ?? null,
  ]);
export const AVAILABILITY_TTL_MS = 60000;
const cache = new Map<string, AvailabilityResult & { status: "ready" }>();
let activeActor: string | null = null;
let cacheGeneration = 0;

export function clearAvailabilityCache(): void {
  cache.clear();
  activeActor = null;
  cacheGeneration++;
}

function observeActor(actor: string | null): void {
  if (actor === activeActor) return;
  clearAvailabilityCache();
  activeActor = actor;
}

const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string";
const iso = (v: unknown): v is string =>
  str(v) &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
    v,
  ) &&
  Number.isFinite(Date.parse(v));
const member = (v: unknown, values: string[]) => str(v) && values.includes(v);

export function validateEffectiveAvailability(
  value: unknown,
  request: AvailabilityScope,
  receivedAt = Date.now(),
): AvailabilityResult {
  const invalid: AvailabilityResult = { status: "invalid" };
  if (
    !object(value) ||
    !str(value.tutorKey) ||
    value.tutorKey !== request.tutorKey ||
    !(value.gradeBand === null || str(value.gradeBand)) ||
    value.gradeBand !== (request.gradeBand ?? null) ||
    !object(value.content) ||
    !member(value.content.state, [
      "available",
      "starter_floor_only",
      "unavailable",
      "unsupported_band",
    ]) ||
    !Array.isArray(value.content.sources) ||
    !value.content.sources.every(str) ||
    !object(value.agenticSession) ||
    !member(value.agenticSession.state, [
      "available",
      "disabled",
      "unreviewed",
      "not_configured",
      "unsupported",
      "temporarily_unavailable",
    ]) ||
    !str(value.agenticSession.reason) ||
    !(value.agenticSession.stage === null || str(value.agenticSession.stage)) ||
    !(
      value.agenticSession.rolloutPercent === null ||
      (typeof value.agenticSession.rolloutPercent === "number" &&
        Number.isFinite(value.agenticSession.rolloutPercent))
    ) ||
    !Array.isArray(value.tools) ||
    !value.tools.every(
      (t) =>
        object(t) &&
        str(t.toolId) &&
        member(t.state, ["available", "disabled", "temporarily_unavailable"]) &&
        (t.reason === undefined || str(t.reason)),
    ) ||
    !object(value.session) ||
    !member(value.session.state, [
      "allowed",
      "quota_exhausted",
      "not_entitled",
    ]) ||
    (value.session.detail !== undefined && !object(value.session.detail)) ||
    !iso(value.asOf)
  )
    return invalid;
  const age = receivedAt - Date.parse(value.asOf);
  if (age > AVAILABILITY_TTL_MS || age < -5000) return { status: "stale" };
  return {
    status: "ready",
    perTutor: { [request.tutorKey!]: value as AvailabilityTutor },
    expiresAt: receivedAt + AVAILABILITY_TTL_MS,
  };
}

export async function readEffectiveAvailability(
  scope: AvailabilityScope,
  bypassCache = false,
): Promise<AvailabilityResult> {
  const actor = scope.sessionUserId || null;
  observeActor(actor);
  const generation = cacheGeneration;
  if (!scope.tutorKey) {
    const rows = await Promise.all(
      ALL_TUTOR_KEYS.map((tutorKey) =>
        readEffectiveAvailability({ ...scope, tutorKey }, bypassCache).then(
          (result) => ({ tutorKey, result }),
        ),
      ),
    );
    const perTutor: Record<string, AvailabilityTutor | undefined> = {};
    const failures: Record<string, Failure> = {};
    let expiresAt = Date.now() + AVAILABILITY_TTL_MS;
    for (const { tutorKey, result } of rows) {
      if (result.status === "ready") {
        perTutor[tutorKey] = result.perTutor[tutorKey];
        expiresAt = Math.min(expiresAt, result.expiresAt);
      } else {
        failures[tutorKey] = result.status;
        if (result.status === "stale")
          expiresAt = Math.min(expiresAt, Date.now() + 1000);
      }
    }
    return { status: "ready", perTutor, failures, expiresAt };
  }
  const key = availabilityKey(scope);
  const cached = cache.get(key);
  if (actor && !bypassCache && cached && Date.now() < cached.expiresAt)
    return cached;
  cache.delete(key);
  const query = new URLSearchParams({ learnerId: scope.learnerId });
  if (scope.gradeBand != null) query.set("gradeBand", scope.gradeBand);
  try {
    const outcome = await fetchWithDeadline(
      apiUrl(
        `/api/bff/tutor/api/tutors/${encodeURIComponent(scope.tutorKey)}/availability?${query}`,
      ),
      {
        method: "GET",
        headers: { accept: "application/json", ...authHeaders() },
        cache: "no-store",
      },
      { timeoutMs: READ_TIMEOUT_MS, retry: true, retryOnStatus: false },
    );
    if (outcome.kind !== "response") return { status: "unavailable" };
    if (outcome.res.status === 401 || outcome.res.status === 403)
      return { status: "unauthorized" };
    if (!outcome.res.ok) return { status: "unavailable" };
    const result = validateEffectiveAvailability(
      await outcome.res.json().catch(() => null),
      scope,
    );
    if (generation !== cacheGeneration) return { status: "unavailable" };
    if (actor && result.status === "ready") cache.set(key, result);
    return result;
  } catch {
    return { status: "unavailable" };
  }
}

export function tutorAvailabilityState(
  result: AvailabilityResult,
  tutorKey: string,
): AvailabilityState {
  if (result.status !== "ready")
    return result.status === "loading" ? "unknown" : result.status;
  const failure = result.failures?.[tutorKey];
  if (failure) return failure === "loading" ? "unknown" : failure;
  if (Date.now() >= result.expiresAt) return "stale";
  const row = result.perTutor[tutorKey];
  if (!row) return "unknown";
  if (row.session.state === "not_entitled") return "locked_by_plan";
  if (row.session.state === "quota_exhausted") return "quota_exhausted";
  if (row.content.state === "unsupported_band") return "unsupported_band";
  if (row.content.state === "unavailable") return "content_not_qualified";
  if (!row.gradeBand) return "not_confirmed";
  return row.content.state === "starter_floor_only"
    ? "practice_only"
    : "available";
}

export async function revalidateForStart(
  scope: AvailabilityScope & { tutorKey: string },
): Promise<
  | { allowed: true; practiceOnly: boolean }
  | { allowed: false; state: AvailabilityState }
> {
  const result = await readEffectiveAvailability(scope, true);
  const state = tutorAvailabilityState(result, scope.tutorKey);
  return state === "available" || state === "practice_only"
    ? { allowed: true, practiceOnly: state === "practice_only" }
    : { allowed: false, state };
}

export function availabilityNotice(result: AvailabilityResult): Failure | null {
  if (result.status !== "ready") return result.status;
  const failures = Object.values(result.failures ?? {});
  if (failures.includes("unauthorized")) return "unauthorized";
  return failures[0] ?? null;
}
