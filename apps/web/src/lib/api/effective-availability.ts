/** Consumes a PROPOSED v1 contract with no backend yet; fails closed. */
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { apiUrl, authHeaders } from "./wire/base";
import { fetchWithDeadline, READ_TIMEOUT_MS } from "./wire/timeout";
export const AVAILABILITY_STATES = [
  "available",
  "locked_by_plan",
  "quota_exhausted",
  "content_not_qualified",
  "unsupported_response_method",
  "provider_unavailable",
  "paused_by_operator",
  "unavailable",
] as const;
export type AvailabilityState =
  | (typeof AVAILABILITY_STATES)[number]
  | "unknown"
  | "stale";
export type AvailabilityScope = {
  sessionUserId: string;
  learnerId: string;
  language: string;
  tutorKey?: string | null;
  objectiveId?: string | null;
  objectiveVersion?: string | null;
  assignmentId?: string | null;
};
export type AvailabilityTutor = {
  tutorKey: string;
  subjectId: string;
  state: (typeof AVAILABILITY_STATES)[number];
  reasonCode: string;
  objective: {
    id: string;
    version: string;
  } | null;
  reviewedCoverage: {
    status: "reviewed" | "partial" | "not_reviewed" | "unknown";
    reviewedObjectives: number;
    totalObjectives: number;
    reviewRevision: string;
  } | null;
  alternatives: {
    tutorKey: string;
    objectiveId: string;
    objectiveVersion: string;
  }[];
  retryAfter?: string;
};
export type AvailabilityResult =
  | {
      status: "loading" | "unauthorized" | "unavailable" | "invalid" | "stale";
    }
  | {
      status: "ready";
      perTutor: Record<string, AvailabilityTutor | undefined>;
      expiresAt: number;
    };
const cache = new Map<
  string,
  Extract<
    AvailabilityResult,
    {
      status: "ready";
    }
  >
>();
export const availabilityKey = (s: AvailabilityScope): string =>
  JSON.stringify([
    s.sessionUserId,
    s.learnerId,
    s.language,
    s.tutorKey ?? null,
    s.objectiveId ?? null,
    s.objectiveVersion ?? null,
    s.assignmentId ?? null,
  ]);
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const iso = (v: unknown): v is string =>
  str(v) && /^\d{4}-\d\d-\d\dT/.test(v) && Number.isFinite(Date.parse(v));
const known = (key: string) =>
  (ALL_TUTOR_KEYS as readonly string[]).includes(key);
export function validateEffectiveAvailability(
  value: unknown,
  request: AvailabilityScope,
  now = Date.now(),
): AvailabilityResult {
  const invalid: AvailabilityResult = { status: "invalid" };
  if (
    !object(value) ||
    value.contract !== "aivo.tutor-availability.effective.v1" ||
    value.learnerId !== request.learnerId ||
    !object(value.scope) ||
    !object(value.authority) ||
    !Array.isArray(value.tutors)
  )
    return invalid;
  const scope = value.scope;
  if (
    !str(scope.gradeBand) ||
    !str(scope.responseMethod) ||
    scope.language !== request.language
  )
    return invalid;
  for (const key of [
    "tutorKey",
    "objectiveId",
    "objectiveVersion",
    "assignmentId",
  ] as const)
    if (scope[key] !== (request[key] ?? null)) return invalid;
  const a = value.authority;
  if (
    !str(a.revision) ||
    !iso(a.issuedAt) ||
    !iso(a.expiresAt) ||
    Date.parse(a.expiresAt) <= Date.parse(a.issuedAt)
  )
    return invalid;
  const seen = new Set<string>();
  const perTutor: Record<string, AvailabilityTutor | undefined> =
    Object.fromEntries(ALL_TUTOR_KEYS.map((k) => [k, undefined]));
  for (const row of value.tutors) {
    if (!object(row) || !str(row.tutorKey) || seen.has(row.tutorKey))
      return invalid;
    seen.add(row.tutorKey);
    if (!known(row.tutorKey)) continue;
    if (
      !str(row.subjectId) ||
      !str(row.reasonCode) ||
      !(AVAILABILITY_STATES as readonly unknown[]).includes(row.state) ||
      !Array.isArray(row.alternatives)
    )
      return invalid;
    if (
      row.objective !== null &&
      (!object(row.objective) ||
        !str(row.objective.id) ||
        !str(row.objective.version))
    )
      return invalid;
    if (row.retryAfter !== undefined && !iso(row.retryAfter)) return invalid;
    if (row.reviewedCoverage !== null) {
      const c = row.reviewedCoverage;
      if (
        !object(c) ||
        !["reviewed", "partial", "not_reviewed", "unknown"].includes(
          String(c.status),
        ) ||
        !str(c.reviewRevision) ||
        !Number.isInteger(c.reviewedObjectives) ||
        Number(c.reviewedObjectives) < 0 ||
        !Number.isInteger(c.totalObjectives) ||
        Number(c.totalObjectives) < 0
      )
        return invalid;
    }
    for (const alt of row.alternatives)
      if (
        !object(alt) ||
        !str(alt.tutorKey) ||
        !str(alt.objectiveId) ||
        !str(alt.objectiveVersion)
      )
        return invalid;
    perTutor[row.tutorKey] = {
      ...row,
      alternatives: row.alternatives.filter((alt) => known(alt.tutorKey)),
    } as AvailabilityTutor;
  }
  const expiresAt = Date.parse(a.expiresAt);
  return now >= expiresAt
    ? { status: "stale" }
    : { status: "ready", perTutor, expiresAt };
}
export async function readEffectiveAvailability(
  scope: AvailabilityScope,
  bypassCache = false,
): Promise<AvailabilityResult> {
  const key = availabilityKey(scope);
  const cached = cache.get(key);
  if (!bypassCache && cached && Date.now() < cached.expiresAt) return cached;
  cache.delete(key);
  const query = new URLSearchParams({
    learnerId: scope.learnerId,
    language: scope.language,
  });
  for (const k of [
    "tutorKey",
    "objectiveId",
    "objectiveVersion",
    "assignmentId",
  ] as const)
    if (scope[k] != null) query.set(k, scope[k]!);
  try {
    const outcome = await fetchWithDeadline(
      apiUrl(
        `/api/bff/learning/api/learning/tutor-availability/effective?${query}`,
      ),
      {
        method: "GET",
        headers: { accept: "application/json", ...authHeaders() },
        cache: "no-store",
      },
      { timeoutMs: READ_TIMEOUT_MS, retry: true, retryOnStatus: false },
    );
    if (outcome.kind !== "response") return { status: "unavailable" };
    const response = outcome.res;
    if (response.status === 401 || response.status === 403)
      return { status: "unauthorized" };
    if (!response.ok) return { status: "unavailable" };
    const result = validateEffectiveAvailability(
      await response.json().catch(() => null),
      scope,
    );
    if (result.status === "ready") cache.set(key, result);
    return result;
  } catch {
    return { status: "unavailable" };
  }
}
export function tutorAvailabilityState(
  result: AvailabilityResult,
  tutorKey: string,
): AvailabilityState {
  return result.status === "ready"
    ? (result.perTutor[tutorKey]?.state ?? "unknown")
    : result.status === "stale"
      ? "stale"
      : "unknown";
}
export async function revalidateForStart(
  scope: AvailabilityScope & {
    tutorKey: string;
    objective?: {
      id: string;
      version: string;
    };
  },
): Promise<
  | {
      allowed: true;
    }
  | {
      allowed: false;
      state: AvailabilityState | AvailabilityResult["status"];
    }
> {
  const request = {
    ...scope,
    objectiveId: scope.objective?.id ?? scope.objectiveId,
    objectiveVersion: scope.objective?.version ?? scope.objectiveVersion,
  };
  const result = await readEffectiveAvailability(request, true);
  if (result.status !== "ready")
    return { allowed: false, state: result.status };
  const row = result.perTutor[scope.tutorKey];
  if (!row || row.state !== "available")
    return { allowed: false, state: row?.state ?? "unknown" };
  if (
    request.objectiveId != null &&
    (row.objective?.id !== request.objectiveId ||
      row.objective?.version !== request.objectiveVersion)
  )
    return { allowed: false, state: "unknown" };
  return { allowed: true };
}
