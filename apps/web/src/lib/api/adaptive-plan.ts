/**
 * Learner Today-Plan + retention-check data layer (Day-One Adaptive
 * Intelligence, design_handoff_aivo_day_one_intelligence slices
 * LEARNER-TODAY-01 / WHYTHIS-02 / RETENTION-03).
 *
 * Wire shape: the web-local routes under /api/learn/plan and
 * /api/learn/retention answer the house `Result` transport envelope whose
 * `data` is an adaptive `SourceEnvelope` — transport failures and missing
 * endpoints map to typed `unavailable`/`degraded` states here (never mock
 * success, never a fabricated plan).
 *
 * Learner identity is resolved server-side from the session — this client
 * never carries learner ids. Mutations carry a client operation id for
 * idempotency and resolve to server operation receipts.
 */
import type {
  MutationResult,
  ReviewCheckVM,
  ReviewOutcomeVM,
  SourceEnvelope,
  TodayPlanItemVM,
  TodayPlanVM,
} from "@aivo/adaptive-states";
import { apiUrl, authHeaders } from "./wire/base";
import type { TodayTasksVM, TodayTasksV2VM } from "@aivo/tutor-surface-protocol";

const PLAN_URL = "/api/learn/plan/today";
const REVIEW_URL = "/api/learn/retention/checks";

/** Error codes that mean "not wired up yet / no access", not an outage. */
const UNAVAILABLE_CODES = new Set([
  "NOT_FOUND",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "SERVICE_UNCONFIGURED",
]);

interface WireResult<T> {
  status: "success" | "error";
  data?: T;
  error?: { code: string; message: string; ref?: string };
}

export type DeferredWorkReason =
  | "capacity_unknown"
  | "duration_unknown"
  | "time_budget"
  | "rest_day"
  | "offline_day"
  | "accounting_partial";

export interface DayWorkloadVM {
  availableMinutes: number | null;
  completedMinutes: number;
  remainingMinutes: number | null;
  recommendedIds: string[];
  requiredIds: string[];
  deferred: Array<{ id: string; reason: DeferredWorkReason }>;
  conflict: {
    kind: "adult_reprioritization_required";
    requiredKnownMinutes: number;
    unknownRequiredDurations: number;
  } | null;
}

export interface RequiredWorkVM {
  id: string;
  title: string;
  minutes: number | null;
  dueAt: string | null;
  requiredToday: boolean;
  href: string | null;
}

/** Optional workload additions remain compatible with older plan servers. */
export type TodayPlanApiVM = TodayPlanVM & {
  todayTasks?: TodayTasksVM | TodayTasksV2VM;
  todayTasksV1?: TodayTasksVM;
  todayTasksV2?: TodayTasksV2VM;
  workStatus?: "attention" | null;
  day?: string;
  timezone?: string;
  workloadSourceState?: "live" | "unavailable" | "partial";
  workload?: DayWorkloadVM;
  deferredItems?: TodayPlanItemVM[];
  optionalItems?: TodayPlanItemVM[];
  requiredWork?: RequiredWorkVM[];
};

function opId(): string {
  return typeof globalThis.crypto?.randomUUID === "function"
    ? crypto.randomUUID()
    : "op-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

async function getEnvelope<T>(path: string, signal?: AbortSignal, headers?: Record<string, string>): Promise<SourceEnvelope<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      headers: { accept: "application/json", ...headers, ...authHeaders() },
      // GL-F10: a caller that has moved on (a learner switch, an unmount)
      // aborts the request rather than leaving it to complete and race.
      signal,
    });
    if (res.status === 404 || res.status === 501) {
      return { state: "unavailable", data: null, reason: "endpoint-missing" };
    }
    if (res.status === 401 || res.status === 403) {
      return { state: "unavailable", data: null, reason: "not-authorized" };
    }
    const wire = (await res.json()) as WireResult<SourceEnvelope<T>>;
    if (wire.status === "error" || !wire.data) {
      const code = wire.error?.code ?? "http-" + res.status;
      return UNAVAILABLE_CODES.has(code)
        ? { state: "unavailable", data: null, reason: code }
        : { state: "degraded", data: null, reason: code };
    }
    const body = wire.data;
    return {
      state: body.state ?? "live",
      data: body.data ?? null,
      asOf: body.asOf,
      reason: body.reason,
    };
  } catch (err) {
    // An abort is the CALLER cancelling, not an outage. Re-throwing keeps it
    // distinguishable from a real network failure, which would otherwise be
    // reported to the learner as "unavailable" for a request nobody wanted.
    if (isAbort(err)) throw err;
    return { state: "unavailable", data: null, reason: "network" };
  }
}

function isAbort(err: unknown): boolean {
  return (
    (typeof DOMException === "function" &&
      err instanceof DOMException &&
      err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

async function postMutation<T>(path: string, payload: Record<string, unknown>, clientOpId = opId()): Promise<MutationResult<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ ...payload, clientOpId }),
    });
    if (res.status === 404 || res.status === 501) {
      return { ok: false, state: "unavailable", reason: "endpoint-missing" };
    }
    if (res.status === 409) return { ok: false, state: "conflict", reason: "stale-or-replayed" };
    const wire = (await res.json()) as WireResult<{ receipt: MutationSuccess["receipt"] } & Record<string, unknown>>;
    if (wire.status !== "success" || !wire.data?.receipt) {
      return { ok: false, state: "degraded", reason: wire.error?.code ?? "http-" + res.status };
    }
    return { ok: true, receipt: wire.data.receipt, data: wire.data as unknown as T };
  } catch {
    return { ok: false, state: "unavailable", reason: "network" };
  }
}

type MutationSuccess = Extract<MutationResult, { ok: true }>;

export const fetchTodayPlan = (signal?: AbortSignal) =>
  // today-resume/v1 and today-lesson-studio/v1 are additive and opt-in: only
  // the plan READ asks for them, so earlier builds keep the shapes they
  // parse. The opt-ins ride the route's header form (it accepts `?resume=1`
  // / `?lessonStudio=1` or these headers, and Vary already names them) so
  // the READ keeps the bare canonical URL. Putting them in PLAN_URL broke
  // both consumers of that constant: the /items/:id/start|choose mutation
  // URLs built from it carried the query mid-path (POST
  // /api/learn/plan/today?resume=1/items/… — a 405 off the GET-only plan
  // route, so every Today activation failed), and the browser-edge contract
  // mocks in e2e (`**/api/learn/plan/today`) no longer matched the read.
  getEnvelope<TodayPlanApiVM>(PLAN_URL, signal, {
    "x-aivo-today-resume": "1",
    "x-aivo-today-lesson-studio": "1",
  });

export const startPlanItem = (planId: string, itemId: string, clientOpId?: string, taskOccurrenceId?: string) =>
  postMutation<{ receipt: MutationSuccess["receipt"] & { occurrenceId?: string } }>(
    PLAN_URL + "/items/" + encodeURIComponent(itemId) + "/start", { planId, ...(taskOccurrenceId ? { taskOccurrenceId } : {}) }, clientOpId,
  );

export const choosePlanOption = (planId: string, itemId: string, choiceId: string, clientOpId?: string) =>
  postMutation(PLAN_URL + "/items/" + encodeURIComponent(itemId) + "/choose", {
    planId,
    choiceId,
  }, clientOpId);

export const fetchReviewCheck = (checkId: string, signal?: AbortSignal) =>
  getEnvelope<ReviewCheckVM>(REVIEW_URL + "/" + encodeURIComponent(checkId), signal);

/**
 * Submit the learner's choice. The SERVER scores it against the stored check
 * step and returns the outcome — correctness never lives client-side.
 */
export const submitReviewResponse = (checkId: string, choiceId: string, attempt: number) =>
  postMutation<{ receipt: MutationSuccess["receipt"]; outcome: ReviewOutcomeVM }>(
    REVIEW_URL + "/" + encodeURIComponent(checkId) + "/respond",
    { choiceId, attempt },
  );
