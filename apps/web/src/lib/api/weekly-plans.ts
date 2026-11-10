/**
 * Direct weekly lesson plans API (CC-14 / D07) — typed client for
 * family-svc's /api/teacher/learning-contexts + /api/teacher/weekly-plans
 * surface. The no-LMS operating mode: contexts are relationship-based
 * (owned classrooms + accepted learner-teacher grants), plans activate on
 * ordinary save, and "Connect your LMS" is never error recovery.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

const enc = encodeURIComponent;

const unavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNCONFIGURED",
      message: "Weekly plans are not available right now",
      ref: "AIVO-WKPLAN-503",
    },
  });

export interface LearningContext {
  kind: "classroom" | "learner";
  id: string;
  name: string;
  subject: string | null;
  /** "school" (no-LMS class) vs "direct" (homeschool / out-of-school). */
  setting: "school" | "direct";
}

export const getLearningContexts = () =>
  viaService<{ contexts?: LearningContext[] }, LearningContext[]>(
    "family",
    "/api/teacher/learning-contexts",
    (w) => w.contexts ?? [],
    unavailable,
  );

export type WeeklyPlanState =
  | "PROCESSING"
  | "NEEDS_CORRECTION"
  | "READY"
  | "CONFLICT"
  | "SUPERSEDED"
  | "WITHDRAWN";

/** Server-computed: active/scheduled/expired derive from the week window. */
export type WeeklyPlanStatus =
  | "processing"
  | "needs_correction"
  | "ready"
  | "active"
  | "scheduled"
  | "expired"
  | "conflict"
  | "superseded"
  | "withdrawn";

export interface WeeklyPlanObjective {
  id?: string;
  orderIndex: number;
  text: string;
}

export interface WeeklyPlan {
  id: string;
  scopeType: "LEARNER" | "CLASSROOM";
  scopeId: string;
  subject: string;
  curriculumVersionId: string | null;
  documentId: string | null;
  timezone: string;
  weekStart: string | null;
  weekEnd: string | null;
  /** `id` is stable across revisions (contract §5); absent on a server that
   *  predates it, so nothing may bind to position on its behalf. An
   *  unreadable document yields `[]`. */
  objectives: WeeklyPlanObjective[];
  resourceLinks: Array<{ title?: string; url?: string }>;
  state: WeeklyPlanState;
  status: WeeklyPlanStatus;
  /** D03: `reason: "extraction_failed"` marks a document the parser could
   *  not read — the correction form says so instead of a generic ask. */
  needsCorrection: { missing?: string[]; reason?: string };
  conflictWithId: string | null;
  revision: number;
  updatedAt: string;
  /** Contract §5: the plan the resolver is serving this week. Absent on a
   *  server that does not report it — callers must not infer it from
   *  `status`. */
  inUse?: boolean;
}

/** A list read plus the server's verdict on whether this viewer may mutate.
 *  `readOnly: null` means the server did not say. */
export interface WeeklyPlanListing {
  plans: WeeklyPlan[];
  readOnly: boolean | null;
}

export const createWeeklyPlan = (input: {
  contextType: "LEARNER" | "CLASSROOM";
  contextId: string;
  subject: string;
  weekOf?: string;
  timezone?: string;
  documentId?: string;
  curriculumVersionId?: string;
  objectives?: string[];
}) =>
  viaServiceWrite<{ plan?: WeeklyPlan; deduped?: boolean }, { plan: WeeklyPlan; deduped: boolean } | null>(
    "family",
    "/api/teacher/weekly-plans",
    { method: "POST", body: input },
    (w) => (w?.plan ? { plan: w.plan, deduped: w.deduped === true } : null),
    unavailable,
  );

export const listWeeklyPlans = (contextType: "LEARNER" | "CLASSROOM", contextId: string, subject?: string) => {
  const qs = new URLSearchParams({ contextType, contextId });
  if (subject) qs.set("subject", subject);
  return viaService<{ plans?: WeeklyPlan[] }, WeeklyPlan[]>(
    "family",
    `/api/teacher/weekly-plans?${qs.toString()}`,
    (w) => w.plans ?? [],
    unavailable,
  );
};

/**
 * The same list read as `listWeeklyPlans`, keeping the server's `readOnly`
 * capability. A 200 without a `plans` array is not an empty list — it
 * adapts to `null` so the caller shows "unavailable", never "no plans".
 */
export const listWeeklyPlansWithAccess = (
  contextType: "LEARNER" | "CLASSROOM",
  contextId: string,
  subject?: string,
) => {
  const qs = new URLSearchParams({ contextType, contextId });
  if (subject) qs.set("subject", subject);
  return viaService<{ plans?: WeeklyPlan[]; readOnly?: boolean }, WeeklyPlanListing | null>(
    "family",
    `/api/teacher/weekly-plans?${qs.toString()}`,
    (w) =>
      w && Array.isArray(w.plans)
        ? { plans: w.plans, readOnly: typeof w.readOnly === "boolean" ? w.readOnly : null }
        : null,
    unavailable,
  );
};

/**
 * `expectedRevision` binds the correction to the revision the adult was
 * looking at; a stale one comes back as 409 `revision_conflict`
 * (`weeklyPlanRevisionConflict`). Optional only for callers that predate
 * the contract.
 */
export const correctWeeklyPlan = (
  planId: string,
  patch: { weekOf?: string; timezone?: string; objectives?: string[]; expectedRevision?: number },
) =>
  viaServiceWrite<{ plan?: WeeklyPlan }, WeeklyPlan | null>(
    "family",
    `/api/teacher/weekly-plans/${enc(planId)}`,
    { method: "PATCH", body: patch },
    (w) => w?.plan ?? null,
    unavailable,
  );

/** Re-runs extraction on the stored document, or on a replacement one. */
export const retryWeeklyPlanRead = (
  planId: string,
  input: { expectedRevision: number; documentId?: string },
) =>
  viaServiceWrite<{ plan?: WeeklyPlan }, WeeklyPlan | null>(
    "family",
    `/api/teacher/weekly-plans/${enc(planId)}/retry`,
    { method: "POST", body: input },
    (w) => w?.plan ?? null,
    unavailable,
  );

export const withdrawWeeklyPlan = (planId: string, expectedRevision?: number) =>
  viaServiceWrite<{ plan?: WeeklyPlan }, WeeklyPlan | null>(
    "family",
    `/api/teacher/weekly-plans/${enc(planId)}/withdraw`,
    { method: "POST", body: expectedRevision === undefined ? {} : { expectedRevision } },
    (w) => w?.plan ?? null,
    unavailable,
  );

/**
 * With `binding`, sends the contract body: both plan ids and the revision
 * of each that the adult compared. Without it, the legacy `{ keep }` body
 * for callers that predate the contract.
 */
export const resolveWeeklyPlanConflict = (
  planId: string,
  keep: "this" | "existing",
  binding?: { otherPlanId: string; expectedRevisions: Record<string, number> },
) =>
  viaServiceWrite<{ plan?: WeeklyPlan }, WeeklyPlan | null>(
    "family",
    `/api/teacher/weekly-plans/${enc(planId)}/resolve-conflict`,
    {
      method: "POST",
      body: binding
        ? {
            keepPlanId: keep === "this" ? planId : binding.otherPlanId,
            otherPlanId: keep === "this" ? binding.otherPlanId : planId,
            expectedRevisions: binding.expectedRevisions,
          }
        : { keep },
    },
    (w) => w?.plan ?? null,
    unavailable,
  );

/**
 * A 409 `revision_conflict` from correct / retry / withdraw /
 * resolve-conflict: the plan changed since the revision that was sent.
 * Returns what the server reported, or `null` for any other outcome.
 */
export function weeklyPlanRevisionConflict(
  result: Result<unknown>,
): { currentRevision: number | null; plan: WeeklyPlan | null } | null {
  if (result.status !== "error") return null;
  const details = result.error?.details as Record<string, unknown> | undefined;
  if (details?.code !== "revision_conflict") return null;
  const plan = details.plan;
  return {
    currentRevision: typeof details.currentRevision === "number" ? details.currentRevision : null,
    plan: plan && typeof plan === "object" ? (plan as WeeklyPlan) : null,
  };
}
