/**
 * Holiday-learning API (syllabus-sync S4/S5) — parent plan lifecycle
 * (family-svc) + learner runtime card (learning-svc), all through the BFF.
 *
 * Split module (like classroom-sync.ts): pages import these functions
 * DIRECTLY so the prod-surface-contract checker classifies call sites
 * against this file. Fixture fallback is always an honest `unavailable`
 * envelope — never invented data.
 */
import type { Result } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

const FAMILY = "family";
const LEARNING = "learning";

async function down<T>(): Promise<Result<T>> {
  return {
    status: "error",
    error: {
      code: "FAMILY_SERVICE_UNAVAILABLE",
      message: "Holiday plans are unavailable right now.",
      ref: "AIVO-HOLIDAY-503",
    },
  };
}

/* --------------------------------- Types -------------------------------- */

export type HolidayPlanStatus = "DRAFT" | "APPROVED" | "ACTIVE" | "PAUSED" | "ENDED";
export type HolidayActivityStatus = "planned" | "completed" | "skipped" | "moved" | "missed";
export type HolidaySelectionBasis =
  | "teacher_syllabus"
  | "skill_graph"
  | "unmastered_review"
  | "lms_due"
  | "maintenance";

export interface HolidayPlanLifecycle {
  activation: {
    at: string;
    by: "parent" | "system";
    basis: "automatic" | "parent_approved" | "parent_started" | "replanned";
  } | null;
  pausedAt: string | null;
  endedAt: string | null;
  endReason: "break_over" | "declined" | "replanned" | "archived" | null;
}

export interface HolidayPlanTransitionPayload {
  planId: string;
  status: HolidayPlanStatus;
  from: HolidayPlanStatus;
  version?: number;
  idempotent: boolean;
}

export interface HolidayPlanDeclinedPayload {
  planId: string;
  status: "ENDED";
  from: HolidayPlanStatus;
  idempotent: boolean;
  reason?: string;
}

export interface HolidayPlanEditRequest {
  expectedVersion: number;
  days: Array<{
    date: string;
    kind: "activity" | "rest" | "offline";
    activities: Array<{
      id: string;
      minutes?: number;
      optional?: boolean;
    }>;
  }>;
}

export interface HolidayBreakRef {
  calendarId: string | null;
  breakId: string | null;
  name: string;
  startDate: string;
  endDate: string;
  timezone: string;
}

export interface HolidayEligibility {
  eligible: boolean;
  reason?: "no_calendar" | "no_upcoming_break" | string;
  /** `scope` LEARNER = a family-defined §F period; other scopes = a real
   *  school break (the wizard's "school break" option uses only those). */
  upcomingBreak?: HolidayBreakRef & { kind: string; scope?: string };
}

export interface HolidayPreferences {
  availableDays: string[];
  preferredTimes: string[];
  maxMinutesPerDay: number;
  restDays: string[];
  offlineDays: string[];
  emphasizeSubjects: string[];
  excludeSubjects: string[];
  focus: "review" | "maintain" | "prepare" | "balanced";
}

export interface HolidayActivity {
  id: string;
  subject: string;
  tutor: string | null;
  objectiveId: string | null;
  objectiveText: string;
  activityType: "review" | "practice" | "preview" | "game" | string;
  minutes: number;
  whySelected: string;
  adaptationExpected: string;
  optional: boolean;
  status: HolidayActivityStatus;
  completedAt: string | null;
  movedFromDate: string | null;
  sourceRef: { kind: string; label: string };
  selectionBasis?: HolidaySelectionBasis | null;
}

export interface HolidayPlanDay {
  date: string;
  kind: "activity" | "rest" | "offline";
  activities: HolidayActivity[];
}

export interface HolidayPlan {
  id: string;
  learnerId: string;
  breakRef: HolidayBreakRef;
  status: HolidayPlanStatus;
  proposed?: boolean;
  proposal?: { holidayLearning: string | null; proposedAt: string | null };
  version: number;
  preferences: HolidayPreferences;
  days: HolidayPlanDay[];
  totals: { plannedMinutes: number; activeDays: number; restDays: number };
  lifecycle?: HolidayPlanLifecycle;
  workloadWarning?: { reason: string };
  approval?: { approvedBy: string; approvedAt: string; reminderPreference: string };
  provenance: { recommendationInputs: string[]; generatedAt: string | null };
  generationPolicyVersion?: string | null;
  supersedesPlanId?: string | null;
  rationale?: string | null;
  readOnly?: boolean;
}

export interface HolidayPlanSummaryRow {
  id: string;
  status: HolidayPlanStatus;
  proposed?: boolean;
  version: number;
  breakId: string | null;
  startDate: string;
  endDate: string;
  totalMinutes: number | null;
  supersedesPlanId: string | null;
  createdAt: string;
  lifecycle?: HolidayPlanLifecycle;
}

export interface HolidayPlanPreview {
  preview: true;
  preferencesSaved: boolean;
  breakRef: HolidayBreakRef;
  days: HolidayPlanDay[];
  totals: { plannedMinutes: number; activeDays: number; restDays: number };
  workloadWarning: { reason: string } | null;
  provenance: { recommendationInputs: string[]; generatedAt: string | null };
  generationPolicyVersion: string | null;
}

export interface HolidayTodayCard {
  learnerId: string;
  plan: {
    id: string;
    status: HolidayPlanStatus;
    version: number;
    startDate: string;
    endDate: string;
    planDay: number | null;
    planLength: number;
  } | null;
  today?: Array<{
    id: string;
    subject: string;
    tutorSlug: string | null;
    activityType: string;
    minutes: number;
    status: HolidayActivityStatus;
    objectiveText: string | null;
    optional: boolean;
  }>;
}

/* ------------------------------ Parent reads ----------------------------- */

export async function getHolidayEligibility(learnerId: string): Promise<Result<HolidayEligibility>> {
  return viaService<HolidayEligibility, HolidayEligibility>(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans/eligibility`,
    (w) => w,
    down,
  );
}

export async function listHolidayPlans(
  learnerId: string,
): Promise<Result<{ learnerId: string; readOnly: boolean; plans: HolidayPlanSummaryRow[] }>> {
  return viaService<
    { learnerId: string; readOnly: boolean; plans: HolidayPlanSummaryRow[] },
    { learnerId: string; readOnly: boolean; plans: HolidayPlanSummaryRow[] }
  >(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans`,
    (w) => w,
    down,
  );
}

export async function getHolidayPlan(learnerId: string, planId: string): Promise<Result<HolidayPlan>> {
  return viaService<HolidayPlan, HolidayPlan>(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans/${encodeURIComponent(planId)}`,
    (w) => w,
    down,
  );
}

/* ----------------------------- Parent writes ----------------------------- */

export async function previewHolidayPlan(
  learnerId: string,
  body: { breakId: string; preferences: Partial<HolidayPreferences> },
): Promise<Result<HolidayPlanPreview>> {
  return viaServiceWrite<HolidayPlanPreview, HolidayPlanPreview>(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans/preview`,
    { method: "POST", body },
    (w) => w,
    down,
  );
}

/**
 * Family-defined learning period (education-contexts §F): creates a REAL
 * break row on the learner's own LEARNER-scope calendar, so every existing
 * planner invariant applies unchanged. School breaks are not creatable —
 * they come only from school calendars.
 */
export interface LearningPeriod {
  periodType: string;
  calendarId: string;
  breakId: string;
  kind: string;
  name: string | null;
  startDate: string;
  endDate: string;
  timezone: string;
  reused?: boolean;
}

export async function createLearningPeriod(
  learnerId: string,
  body: { periodType: string; name?: string; startDate: string; endDate: string },
): Promise<Result<LearningPeriod>> {
  return viaServiceWrite<LearningPeriod, LearningPeriod>(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/learning-periods`,
    { method: "POST", body },
    (w) => w,
    down,
  );
}

export async function createHolidayPlanDraft(
  learnerId: string,
  body: {
    breakId: string;
    mode?: "rest_only";
    preferences: Partial<HolidayPreferences>;
    days?:
      | HolidayPlanDay[]
      | Array<{
          date: string;
          kind: "activity" | "rest" | "offline";
          activities: Array<{
            id?: string;
            subject?: string;
            activityType?: string;
            objectiveId?: string;
            minutes?: number;
            optional?: boolean;
          }>;
        }>;
    provenance?: {
      recommendationInputs: string[];
      generatedAt: string | null;
      /** §F closed-vocabulary provenance tags (what was planned and why). */
      periodType?: string;
      periodGoal?: string;
    };
    workloadWarning?: { reason: string } | null;
    generationPolicyVersion?: string | null;
    rationale?: string | null;
  },
): Promise<Result<HolidayPlan>> {
  return viaServiceWrite<HolidayPlan, HolidayPlan>(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans`,
    { method: "POST", body },
    (w) => w,
    down,
  );
}

export async function updateHolidayPlanDraft(
  learnerId: string,
  planId: string,
  body: HolidayPlanEditRequest,
): Promise<Result<HolidayPlan>> {
  return viaServiceWrite<HolidayPlan, HolidayPlan>(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans/${encodeURIComponent(planId)}`,
    { method: "PATCH", body },
    (w) => w,
    down,
  );
}

function transition<TResponse>(learnerId: string, planId: string, action: string, body?: Record<string, unknown>) {
  return viaServiceWrite<TResponse, TResponse>(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans/${encodeURIComponent(planId)}/${action}`,
    { method: "POST", body: body ?? {} },
    (w) => w,
    down,
  );
}

export async function approveHolidayPlan(
  learnerId: string,
  planId: string,
  body: { expectedVersion?: number; reminderPreference?: string } = {},
): Promise<Result<HolidayPlanTransitionPayload>> {
  return transition<HolidayPlanTransitionPayload>(learnerId, planId, "approve", body);
}

export async function activateHolidayPlan(
  learnerId: string,
  planId: string,
): Promise<Result<HolidayPlanTransitionPayload>> {
  return transition<HolidayPlanTransitionPayload>(learnerId, planId, "activate");
}

export async function pauseHolidayPlan(
  learnerId: string,
  planId: string,
  body: { expectedVersion?: number } = {},
): Promise<Result<HolidayPlanTransitionPayload>> {
  return transition<HolidayPlanTransitionPayload>(learnerId, planId, "pause", body);
}

export async function resumeHolidayPlan(
  learnerId: string,
  planId: string,
  body: { expectedVersion?: number } = {},
): Promise<Result<HolidayPlanTransitionPayload>> {
  return transition<HolidayPlanTransitionPayload>(learnerId, planId, "resume", body);
}

export async function replanHolidayPlan(
  learnerId: string,
  planId: string,
  body: { reason?: string } = {},
): Promise<Result<HolidayPlan>> {
  return transition<HolidayPlan>(learnerId, planId, "replan", body);
}

export async function declineHolidayPlan(
  learnerId: string,
  planId: string,
): Promise<Result<HolidayPlanDeclinedPayload>> {
  return transition<HolidayPlanDeclinedPayload>(learnerId, planId, "decline");
}

export async function archiveHolidayPlan(
  learnerId: string,
  planId: string,
): Promise<Result<HolidayPlanDeclinedPayload>> {
  return transition<HolidayPlanDeclinedPayload>(learnerId, planId, "archive");
}

export async function markHolidayPlanItemParent(
  learnerId: string,
  planId: string,
  itemId: string,
  body: { action: "complete" | "skip" | "move" | "reset"; movedToDate?: string; idempotencyKey?: string },
): Promise<Result<{ marked: boolean; itemId: string; itemStatus: string; replay?: boolean }>> {
  return viaServiceWrite<
    { marked: boolean; itemId: string; itemStatus: string; replay?: boolean },
    { marked: boolean; itemId: string; itemStatus: string; replay?: boolean }
  >(
    FAMILY,
    `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}/mark`,
    { method: "POST", body },
    (w) => w,
    down,
  );
}

/* ----------------------------- Learner runtime ---------------------------- */

export async function getHolidayToday(learnerId: string): Promise<Result<HolidayTodayCard>> {
  return viaService<HolidayTodayCard, HolidayTodayCard>(
    LEARNING,
    `/api/learning/learners/${encodeURIComponent(learnerId)}/holiday-today`,
    (w) => w,
    async () => ({
      status: "error" as const,
      error: {
        code: "LEARNING_SERVICE_UNAVAILABLE",
        message: "Holiday activities are unavailable right now.",
        ref: "AIVO-HOLIDAY-503",
      },
    }),
  );
}

export async function markHolidayItemLearner(
  planId: string,
  itemId: string,
  action: "start" | "complete" | "skip",
  body: { idempotencyKey?: string; sessionId?: string } = {},
): Promise<Result<{ marked: boolean; itemId: string; itemStatus: string; replay?: boolean }>> {
  return viaServiceWrite<
    { marked: boolean; itemId: string; itemStatus: string; replay?: boolean },
    { marked: boolean; itemId: string; itemStatus: string; replay?: boolean }
  >(
    LEARNING,
    `/api/learning/holiday-plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}/${action}`,
    { method: "POST", body },
    (w) => w,
    down,
  );
}
