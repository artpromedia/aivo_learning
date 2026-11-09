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
  objectives: Array<{ orderIndex: number; text: string }>;
  resourceLinks: Array<{ title?: string; url?: string }>;
  state: WeeklyPlanState;
  status: WeeklyPlanStatus;
  /** D03: `reason: "extraction_failed"` marks a document the parser could
   *  not read — the correction form says so instead of a generic ask. */
  needsCorrection: { missing?: string[]; reason?: string };
  conflictWithId: string | null;
  revision: number;
  updatedAt: string;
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

export const correctWeeklyPlan = (
  planId: string,
  patch: { weekOf?: string; timezone?: string; objectives?: string[] },
) =>
  viaServiceWrite<{ plan?: WeeklyPlan }, WeeklyPlan | null>(
    "family",
    `/api/teacher/weekly-plans/${enc(planId)}`,
    { method: "PATCH", body: patch },
    (w) => w?.plan ?? null,
    unavailable,
  );

export const withdrawWeeklyPlan = (planId: string) =>
  viaServiceWrite<{ plan?: WeeklyPlan }, WeeklyPlan | null>(
    "family",
    `/api/teacher/weekly-plans/${enc(planId)}/withdraw`,
    { method: "POST", body: {} },
    (w) => w?.plan ?? null,
    unavailable,
  );

export const resolveWeeklyPlanConflict = (planId: string, keep: "this" | "existing") =>
  viaServiceWrite<{ plan?: WeeklyPlan }, WeeklyPlan | null>(
    "family",
    `/api/teacher/weekly-plans/${enc(planId)}/resolve-conflict`,
    { method: "POST", body: { keep } },
    (w) => w?.plan ?? null,
    unavailable,
  );
