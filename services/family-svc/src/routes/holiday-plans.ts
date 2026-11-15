/**
 * Holiday-learning plan lifecycle (syllabus-sync WS10/11; design SLICE 4/5).
 *
 * family-svc OWNS the HolidayPlan domain: the parent shapes a break plan
 * from a brain-svc deterministic recommendation, approves it explicitly, and
 * runs the ACTIVE ⇄ PAUSED daily loop; a replan is a NEW plan row (version
 * bump, supersedes_plan_id) that preserves completed items byte-identical.
 *
 * Truth rules enforced server-side (never trusted from a client):
 *   - eligibility is computed from the learner's stored calendar breaks;
 *   - per-day minutes are clamped to the age workload policy;
 *   - rest/offline days carry NO activities;
 *   - no plan activates without the DRAFT → APPROVED parent step
 *     (transitionHolidayPlan validates the contract lifecycle matrix);
 *   - a recommendation outage returns a typed 503 and PRESERVES the saved
 *     preferences — success is never faked.
 *
 * Read access mirrors the curriculum hub: the parent-owner has controls,
 * caregivers/PLATFORM_ADMIN read-only. Mutations are parent-owner only.
 *
 * The READ decision is the canonical learner-read policy (HOLIDAY_PLAN_READ,
 * lib/learner-read-access.ts): parent-owner / co-parent / self / active
 * caseload / PLATFORM_ADMIN via the fast paths, caregivers only through a
 * LIVE grant carrying a schedule / assignments / dashboard key — never the
 * CAREGIVER role claim alone (audit A01 / C01 fix round 5, F1). Denials are
 * the one uniform `{ error, code }` body, identical for an unknown learner
 * id, so no read confirms that a learner exists.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import {
  enqueueAdaptiveEvent,
  holidayLearningPlanItems,
  holidayLearningPlans,
  holidayLearningPreferences,
  holidayLearningProgressEvents,
  learners,
  markHolidayPlanItem,
  schoolCalendarBreaks,
  schoolCalendars,
  transitionHolidayPlan,
} from "@aivo/db";
import {
  HOLIDAY_ACTIVITY_TYPES,
  HOLIDAY_DAY_KINDS,
  HOLIDAY_FOCUS_MODES,
  HOLIDAY_REMINDER_PREFERENCES,
  HOLIDAY_TIME_WINDOWS,
  LEARNING_PERIOD_GOALS,
  LEARNING_PERIOD_TYPES,
  TUTOR_SUBJECTS,
  canonicalizeSubject,
  type HolidayPlanStatus,
} from "@aivo/aivo-intelligence-contracts";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import {
  DEFAULT_CALENDAR_TZ,
  governingCalendarsFor,
  learnerTimezone,
  newestPerScope,
  resolveEffectiveCalendar,
  todayInTimezone,
} from "../lib/holiday-calendar.js";
import { enforceRateLimit } from "@aivo/rate-limit";
import { authenticateRequest, isUuid, runScoped, verifyParentOwnership, type AuthUser } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  authorizeLearnerRead,
  HOLIDAY_PLAN_READ,
  sendLearnerReadDenied,
} from "../lib/learner-read-access.js";
import { familyRouteLog } from "../lib/route-log.js";

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL || "http://localhost:8010";
const INTERNAL_SERVICE_TOKEN = internalSenderSecret("INTERNAL_SERVICE_TOKEN");
export const RECOMMEND_TIMEOUT_MS = 6000;

/** brain-svc deterministic recommend endpoint for one learner (preview + BX08 proposer). */
export function brainRecommendUrl(learnerId: string): string {
  const base = (process.env.BRAIN_SVC_URL || BRAIN_SVC_URL).replace(/\/$/, "");
  return `${base}/api/brain/pacing/${encodeURIComponent(learnerId)}/holiday-plan/recommend`;
}

export function internalServiceToken(): string {
  return process.env.INTERNAL_SERVICE_TOKEN || INTERNAL_SERVICE_TOKEN;
}

/**
 * The one x-service-token value POST /api/family/internal/holiday-progress
 * accepts (red team 2026-11-04, SEC-2). The route used to compare against the
 * module constant above, which falls back to the PUBLIC dev token in every
 * environment, so a production pod without INTERNAL_SERVICE_TOKEN (the boot
 * contract only requires INTERNAL_SERVICE_KEY) accepted
 * "aivo-internal-dev-token" from anyone. Now: the configured
 * INTERNAL_SERVICE_TOKEN, else the dev token ONLY when NODE_ENV is exactly
 * "development" or "test", else "" (nothing matches; the route answers 401).
 * No other value is accepted, so the route is not widened.
 */
export function holidayProgressServiceToken(
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.INTERNAL_SERVICE_TOKEN) return env.INTERNAL_SERVICE_TOKEN;
  return env.NODE_ENV === "development" || env.NODE_ENV === "test" ? "aivo-internal-dev-token" : "";
}

/**
 * BX08: a plan the system proposed (PROPOSED = DRAFT +
 * source_snapshot.proposedBy = "system"; the contract lifecycle matrix has
 * no separate PROPOSED status).
 */
export function isSystemProposed(plan: { sourceSnapshot?: unknown } | null | undefined): boolean {
  return ((plan?.sourceSnapshot ?? {}) as Record<string, unknown>).proposedBy === "system";
}

/** Eligibility window: a confirmed break starting within this many days. */
const ELIGIBILITY_HORIZON_DAYS = 60;

export const LIVE_PLAN_STATUSES = ["DRAFT", "APPROVED", "ACTIVE", "PAUSED"] as const;

/**
 * Family-defined learning periods (education-contexts §F): every period
 * type EXCEPT school_break can be created by the family — school breaks
 * come only from school calendars, never invented client-side.
 */
const FAMILY_PERIOD_TYPES: readonly string[] = LEARNING_PERIOD_TYPES.filter(
  (t) => t !== "school_break",
);
/** Longest creatable family period (a full year-round cycle + slack). */
const MAX_PERIOD_DAYS = 400;

/** Break `kind` stays inside the documented trio — planners key off it. */
function breakKindForPeriod(periodType: string): "holiday" | "break" | "summer" {
  return periodType === "summer_preparation" ? "summer" : "break";
}

const IANA_TZ_RE = /^[A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_+-]+)?$/;

/** Per-parent limiter on the recommendation fan-out (brain-svc call). */
const PREVIEW_RATE = { scope: "holiday-plans:preview", burst: 10, windowSeconds: 60 } as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Fastify schemas (house passthrough style — src/routes/schemas.ts)
// ---------------------------------------------------------------------------
const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;
/**
 * 429 ONLY. @fastify/rate-limit's pre-handler refusal is
 * {statusCode, error, message}; Fastify serializes it through the route's 429
 * schema, and one naming only `error` reduced it to {"error":"Too Many
 * Requests"}, which the staging fixture controller cannot tell from a
 * handler's own 429 (so it never replayed a genuine pre-handler refusal).
 * Deliberately NOT errorResponse: that one also covers 5xx, where the
 * serializer must keep stripping internal error messages.
 */
const rateLimitedResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" }, message: { type: "string" }, statusCode: { type: "integer" } },
} as const;


const passthroughObject = { type: "object", additionalProperties: true } as const;

const learnerParams = {
  type: "object",
  required: ["learnerId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" } },
} as const;

const planParams = {
  type: "object",
  required: ["learnerId", "planId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" }, planId: { type: "string" } },
} as const;

function holidaySchema(operationId: string, summary: string, opts: Record<string, unknown> = {}) {
  return {
    tags: ["Family"],
    operationId,
    summary,
    response: {
      200: passthroughObject,
      201: passthroughObject,
      400: errorResponse,
      401: errorResponse,
      403: errorResponse,
      404: errorResponse,
      409: errorResponse,
      422: errorResponse,
      429: rateLimitedResponse,
      503: errorResponse,
    } as Record<number, unknown>,
    ...opts,
  };
}

// ---------------------------------------------------------------------------
// Policy helpers (mirrors brain-svc holiday_planner age caps exactly)
// ---------------------------------------------------------------------------
export function workloadCapForGrade(gradeLevel: unknown): number {
  const raw = String(gradeLevel ?? "").trim().toLowerCase();
  if (["k", "kindergarten", "0", "pre-k", "prek", "pk", "tk"].includes(raw)) return 20;
  const m = raw.match(/(\d{1,2})/);
  if (!m) return 20; // unparseable grade → the most protective cap
  const n = Number.parseInt(m[1], 10);
  if (n < 1 || n > 12) return 20;
  if (n <= 3) return 20;
  if (n <= 5) return 30;
  if (n <= 8) return 40;
  return 50;
}

function plusDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function weekdayName(iso: string): string {
  // getUTCDay(): 0 = Sunday.
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return WEEKDAYS[(day + 6) % 7];
}

function dayMatches(iso: string, tokens: unknown): boolean {
  if (!Array.isArray(tokens)) return false;
  const wd = weekdayName(iso);
  return tokens.some((t) => {
    const s = String(t ?? "").trim().toLowerCase();
    return s === iso || s === wd;
  });
}

function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = start;
  while (cur <= end && out.length <= 120) {
    out.push(cur);
    cur = plusDaysIso(cur, 1);
  }
  return out;
}

function strArray(value: unknown, maxItems = 64, maxLen = 64): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, maxItems)
    .map((v) => String(v ?? "").trim().slice(0, maxLen))
    .filter((v) => v.length > 0);
}

function tutorForSubject(subject: string): string {
  const canonical = canonicalizeSubject(subject);
  if (!canonical) return "";
  for (const [tutor, subjects] of Object.entries(TUTOR_SUBJECTS)) {
    if ((subjects as readonly string[]).includes(canonical)) return tutor;
  }
  return "";
}

// ---------------------------------------------------------------------------
// Preference shaping (contract camelCase ⇄ stored row)
// ---------------------------------------------------------------------------
export interface PreferencesInput {
  availableDays: string[];
  preferredTimes: string[];
  maxMinutesPerDay: number;
  restDays: string[];
  offlineDays: string[];
  emphasizeSubjects: string[];
  excludeSubjects: string[];
  focus: string;
  reminderPreference?: string;
}

export function sanitizePreferences(raw: unknown): PreferencesInput {
  const body = (raw ?? {}) as Record<string, unknown>;
  const minutes = Number.parseInt(String(body.maxMinutesPerDay ?? ""), 10);
  const focus = String(body.focus ?? "balanced");
  const reminder = String(body.reminderPreference ?? "");
  return {
    availableDays: strArray(body.availableDays),
    preferredTimes: strArray(body.preferredTimes).filter((t) =>
      (HOLIDAY_TIME_WINDOWS as readonly string[]).includes(t),
    ),
    maxMinutesPerDay: Number.isFinite(minutes) && minutes >= 5 && minutes <= 240 ? minutes : 20,
    restDays: strArray(body.restDays),
    offlineDays: strArray(body.offlineDays),
    emphasizeSubjects: strArray(body.emphasizeSubjects, 16),
    excludeSubjects: strArray(body.excludeSubjects, 16),
    focus: (HOLIDAY_FOCUS_MODES as readonly string[]).includes(focus) ? focus : "balanced",
    reminderPreference: (HOLIDAY_REMINDER_PREFERENCES as readonly string[]).includes(reminder)
      ? reminder
      : undefined,
  };
}

async function upsertPreferences(
  db: any,
  args: {
    learnerId: string;
    tenantId: string | null;
    parentId: string;
    timezone: string;
    prefs: PreferencesInput;
  },
) {
  const now = new Date();
  const values = {
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    parentId: args.parentId,
    timezone: args.timezone,
    preferredDays: args.prefs.availableDays,
    preferredTimeWindows: args.prefs.preferredTimes,
    maxMinutesPerDay: args.prefs.maxMinutesPerDay,
    restDays: args.prefs.restDays,
    travelOrOfflineDays: args.prefs.offlineDays,
    subjectPriorities: {
      emphasize: args.prefs.emphasizeSubjects,
      exclude: args.prefs.excludeSubjects,
      focus: args.prefs.focus,
    },
    planningMode: args.prefs.focus,
    ...(args.prefs.reminderPreference ? { reminderPreferences: args.prefs.reminderPreference } : {}),
    updatedAt: now,
  };
  await db
    .insert(holidayLearningPreferences)
    .values(values)
    .onConflictDoUpdate({ target: holidayLearningPreferences.learnerId, set: values });
}

/** The brain-svc recommend `preferences` body (snake_case) for sanitized preferences. */
export function recommendPreferencesBody(prefs: PreferencesInput): Record<string, unknown> {
  return {
    available_days: prefs.availableDays,
    preferred_time_windows: prefs.preferredTimes,
    max_minutes_per_day: prefs.maxMinutesPerDay,
    rest_days: prefs.restDays,
    offline_days: prefs.offlineDays,
    emphasize_subjects: prefs.emphasizeSubjects,
    exclude_subjects: prefs.excludeSubjects,
    focus: prefs.focus,
  };
}

export function preferencesToContract(row: any): Record<string, unknown> {
  const priorities = (row?.subjectPriorities ?? {}) as Record<string, unknown>;
  return {
    availableDays: Array.isArray(row?.preferredDays) ? row.preferredDays : [],
    preferredTimes: Array.isArray(row?.preferredTimeWindows) ? row.preferredTimeWindows : [],
    maxMinutesPerDay: row?.maxMinutesPerDay ?? 20,
    restDays: Array.isArray(row?.restDays) ? row.restDays : [],
    offlineDays: Array.isArray(row?.travelOrOfflineDays) ? row.travelOrOfflineDays : [],
    emphasizeSubjects: Array.isArray(priorities.emphasize) ? priorities.emphasize : [],
    excludeSubjects: Array.isArray(priorities.exclude) ? priorities.exclude : [],
    focus: row?.planningMode ?? "balanced",
  };
}

// ---------------------------------------------------------------------------
// Day-payload validation + item mapping
// ---------------------------------------------------------------------------
interface DayValidationFailure {
  ok: false;
  code: string;
  message: string;
}

interface DayValidationSuccess {
  ok: true;
  totalMinutes: number;
}

export function validateDaysPayload(
  days: unknown,
  window: { start: string; end: string },
  cap: number,
  opts: { overCapCode?: string; extraMinutesByDate?: Map<string, number> } = {},
): DayValidationFailure | DayValidationSuccess {
  const overCapCode = opts.overCapCode ?? "day_over_cap";
  if (!Array.isArray(days) || days.length === 0) {
    return { ok: false, code: "days_required", message: "The plan needs at least one day" };
  }
  const seen = new Set<string>();
  let total = 0;
  for (const day of days as Array<Record<string, unknown>>) {
    const date = String(day?.date ?? "");
    if (!ISO_DATE.test(date)) {
      return { ok: false, code: "invalid_day_date", message: "Every day needs a YYYY-MM-DD date" };
    }
    if (date < window.start || date > window.end) {
      return {
        ok: false,
        code: "day_outside_break",
        message: `Day ${date} is outside the break window`,
      };
    }
    if (seen.has(date)) {
      return { ok: false, code: "duplicate_day", message: `Day ${date} appears twice` };
    }
    seen.add(date);
    const kind = String(day?.kind ?? "activity");
    if (!(HOLIDAY_DAY_KINDS as readonly string[]).includes(kind)) {
      return { ok: false, code: "invalid_day_kind", message: `Unknown day kind "${kind}"` };
    }
    const activities = Array.isArray(day?.activities) ? day.activities : [];
    if (kind !== "activity" && activities.length > 0) {
      return {
        ok: false,
        code: "activities_on_rest_day",
        message: `A ${kind} day cannot carry activities (${date})`,
      };
    }
    let dayMinutes = opts.extraMinutesByDate?.get(date) ?? 0;
    for (const raw of activities as Array<Record<string, unknown>>) {
      const status = String(raw?.status ?? "planned");
      if (status !== "planned") {
        return {
          ok: false,
          code: "invalid_item_status",
          message: "Only planned activities may be submitted — history is server-owned",
        };
      }
      const subject = String(raw?.subject ?? "").trim();
      if (!subject || subject.length > 64) {
        return { ok: false, code: "invalid_activity", message: `Activity on ${date} needs a subject` };
      }
      const activityType = String(raw?.activityType ?? "");
      if (!(HOLIDAY_ACTIVITY_TYPES as readonly string[]).includes(activityType)) {
        return {
          ok: false,
          code: "invalid_activity",
          message: `Unknown activity type "${activityType}" on ${date}`,
        };
      }
      const minutes = Number.parseInt(String(raw?.minutes ?? ""), 10);
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) {
        return { ok: false, code: "invalid_activity", message: `Activity minutes on ${date} must be 1-240` };
      }
      dayMinutes += minutes;
      total += minutes;
    }
    if (dayMinutes > cap) {
      return {
        ok: false,
        code: overCapCode,
        message: `Day ${date} plans ${dayMinutes} minutes — the limit for this age is ${cap}`,
      };
    }
  }
  return { ok: true, totalMinutes: total };
}

export function itemRowsFromDays(planId: string, days: Array<Record<string, unknown>>): any[] {
  const rows: any[] = [];
  for (const day of days) {
    const date = String(day.date);
    const activities = Array.isArray(day.activities) ? day.activities : [];
    activities.forEach((raw: Record<string, unknown>, index: number) => {
      const sourceRef = (raw.sourceRef ?? {}) as Record<string, unknown>;
      const objectiveIds = Array.isArray(raw.objectiveIds)
        ? strArray(raw.objectiveIds, 8).filter(isUuid)
        : isUuid(raw.objectiveId)
          ? [String(raw.objectiveId)]
          : [];
      rows.push({
        planId,
        plannedDate: date,
        orderIndex: index,
        subject: String(raw.subject).trim().slice(0, 64),
        activityType: String(raw.activityType),
        minutes: Number.parseInt(String(raw.minutes), 10),
        curriculumVersionId: isUuid(raw.versionId) ? String(raw.versionId) : null,
        unitId: isUuid(raw.unitId) ? String(raw.unitId) : null,
        objectiveIds,
        standardCodes: strArray(raw.standardCodes, 16),
        sourceItemId: isUuid(raw.sourceItemId) ? String(raw.sourceItemId) : null,
        priority: Number.parseInt(String(raw.priority ?? 0), 10) || 0,
        requiredOrOptional: raw.optional === false ? "required" : "optional",
        // Presentation snapshot the contract read reassembles from.
        adaptationPlan: {
          adaptationExpected: String(raw.adaptationExpected ?? "").slice(0, 500),
          objectiveText: String(raw.objectiveText ?? "").slice(0, 1000),
          sourceRef: {
            kind: String(sourceRef.kind ?? "maintenance").slice(0, 32),
            label: String(sourceRef.label ?? "").slice(0, 300),
          },
        },
        rationale: String(raw.whySelected ?? "").slice(0, 1000),
        status: "planned",
      });
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Plan assembly (contract HolidayPlan shape)
// ---------------------------------------------------------------------------
function itemToActivity(item: any): Record<string, unknown> {
  const snapshot = (item.adaptationPlan ?? {}) as Record<string, unknown>;
  const sourceRef = (snapshot.sourceRef ?? {}) as Record<string, unknown>;
  return {
    id: item.id,
    subject: item.subject,
    tutor: tutorForSubject(item.subject),
    objectiveId: Array.isArray(item.objectiveIds) && item.objectiveIds.length > 0 ? item.objectiveIds[0] : null,
    objectiveText: String(snapshot.objectiveText ?? ""),
    activityType: item.activityType,
    minutes: item.minutes,
    whySelected: item.rationale ?? "",
    adaptationExpected: String(snapshot.adaptationExpected ?? ""),
    optional: item.requiredOrOptional !== "required",
    status: item.status,
    completedAt: item.completedAt ? new Date(item.completedAt).toISOString() : null,
    movedFromDate: item.movedFromDate ?? null,
    sourceRef: {
      kind: String(sourceRef.kind ?? (item.sourceItemId ? "lms_due" : "maintenance")),
      label: String(sourceRef.label ?? item.subject),
    },
  };
}

async function loadBreakRef(db: any, plan: any): Promise<Record<string, unknown>> {
  let name: string | null = null;
  let timezone: string | null = plan.timezone ?? null;
  if (plan.breakId) {
    const [row] = await db
      .select({
        name: schoolCalendarBreaks.name,
        timezone: schoolCalendars.timezone,
      })
      .from(schoolCalendarBreaks)
      .innerJoin(schoolCalendars, eq(schoolCalendars.id, schoolCalendarBreaks.calendarId))
      .where(eq(schoolCalendarBreaks.id, plan.breakId));
    if (row) {
      name = row.name;
      timezone = timezone ?? row.timezone;
    }
  }
  return {
    calendarId: plan.calendarId,
    breakId: plan.breakId,
    name: name ?? "School break",
    startDate: plan.startDate,
    endDate: plan.endDate,
    timezone: timezone ?? "America/Chicago",
  };
}

async function assemblePlan(db: any, plan: any, prefsRow: any): Promise<Record<string, unknown>> {
  const items = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, plan.id))
    .orderBy(asc(holidayLearningPlanItems.plannedDate), asc(holidayLearningPlanItems.orderIndex));

  const byDate = new Map<string, any[]>();
  for (const item of items) {
    const key = String(item.plannedDate);
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key)!.push(item);
  }

  const prefs = preferencesToContract(prefsRow);
  const span =
    plan.startDate && plan.endDate ? dateRange(String(plan.startDate), String(plan.endDate)) : [...byDate.keys()];
  const days: Array<Record<string, unknown>> = [];
  let plannedMinutes = 0;
  let activeDays = 0;
  let restDays = 0;
  for (const date of span) {
    const dayItems = byDate.get(date) ?? [];
    let kind: string;
    if (dayItems.length > 0) {
      kind = "activity";
      activeDays += 1;
      plannedMinutes += dayItems.reduce((sum, i) => sum + (i.minutes ?? 0), 0);
    } else if (dayMatches(date, prefs.offlineDays)) {
      kind = "offline";
      restDays += 1;
    } else {
      kind = "rest";
      restDays += 1;
    }
    days.push({ date, kind, activities: dayItems.map(itemToActivity) });
  }

  const snapshot = (plan.sourceSnapshot ?? {}) as Record<string, unknown>;
  const approval =
    plan.parentApprovedBy && plan.parentApprovedAt
      ? {
          approvedBy: plan.parentApprovedBy,
          approvedAt: new Date(plan.parentApprovedAt).toISOString(),
          reminderPreference: prefsRow?.reminderPreferences ?? "day_before",
        }
      : undefined;
  return {
    id: plan.id,
    learnerId: plan.learnerId,
    breakRef: await loadBreakRef(db, plan),
    status: plan.status,
    // BX08: the system drafted this plan for an upcoming school break.
    proposed: snapshot.proposedBy === "system",
    ...(snapshot.proposedBy === "system" && snapshot.proposal && typeof snapshot.proposal === "object"
      ? {
          proposal: {
            holidayLearning: (snapshot.proposal as Record<string, unknown>).holidayLearning ?? null,
            proposedAt: (snapshot.proposal as Record<string, unknown>).proposedAt ?? null,
          },
        }
      : {}),
    version: plan.planVersion,
    preferences: prefs,
    days,
    totals: { plannedMinutes, activeDays, restDays },
    ...(snapshot.workloadWarning ? { workloadWarning: snapshot.workloadWarning } : {}),
    ...(approval ? { approval } : {}),
    provenance: {
      recommendationInputs: Array.isArray(snapshot.recommendationInputs)
        ? snapshot.recommendationInputs
        : [],
      generatedAt: String(snapshot.generatedAt ?? new Date(plan.createdAt).toISOString()),
    },
    generationPolicyVersion: plan.generationPolicyVersion,
    supersedesPlanId: plan.supersedesPlanId,
    rationale: plan.rationale,
  };
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
export async function registerHolidayPlanRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  interface Ctx {
    claims: AuthUser;
    learner: any;
    owns: boolean;
  }

  /** Authenticate + decide the learner READ canonically + resolve the learner
   *  row. Readers = the HOLIDAY_PLAN_READ decision (parent-owner, co-parent,
   *  self, active caseload, PLATFORM_ADMIN, a caregiver grant carrying a
   *  schedule / assignments / dashboard key); a role claim is never access.
   *  The holidayPlans enterprise flag gates the whole family (409
   *  feature_disabled — the kill switch AIVO_KILL_HOLIDAY_PLANS works
   *  everywhere at once, and surfaces render their honest disabled state). */
  async function readContext(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<Ctx | null> {
    if (!resolveEnterpriseFlags(process.env as Record<string, string | undefined>).holidayPlans) {
      reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
      return null;
    }
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) {
      reply.code(400).send({ error: "Invalid learner id" });
      return null;
    }
    // Canonical decision FIRST (audit A01 / C01 fix round 5, F1): expired /
    // revoked / zero-permission / removed relationships, strangers in any
    // tenant and a lookup failure all fail closed with the uniform body.
    const decision = await authorizeLearnerRead(db, claims, learnerId, HOLIDAY_PLAN_READ);
    if (!decision.allow) {
      sendLearnerReadDenied(reply, decision);
      return null;
    }
    // Tenant-scoped row read (RLS-safe on the app_runtime role). An absent
    // row answers the SAME uniform denial as "no relationship" for every
    // non-admin reader — the /detail rule — so an unknown learner id is
    // indistinguishable from a real one the caller may not read. Platform
    // staff hold full authority, so a plain 404 discloses nothing to them.
    const [learner] = await runScoped(db, claims, (tx) =>
      tx.select().from(learners).where(eq(learners.id, learnerId)).limit(1),
    );
    if (!learner) {
      if (decision.via === "platform_admin") {
        reply.code(404).send({ error: "Learner not found" });
      } else {
        sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
      }
      return null;
    }
    // Mutation authority stays EXPLICIT and unchanged: the learners.parent_id
    // owner only (a co-parent seat / guardian grant also decides `via:
    // "owner"`, but plan changes remain the parent-owner's — `readOnly` for
    // everyone else).
    const owns =
      decision.via === "owner" &&
      (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId));
    return { claims, learner, owns };
  }

  /** Mutations are parent-owner only — caregivers stay read-only. */
  async function ownerContext(request: FastifyRequest, reply: FastifyReply): Promise<Ctx | null> {
    const ctx = await readContext(request, reply);
    if (!ctx) return null;
    if (!ctx.owns) {
      reply.code(403).send({ error: "Read-only access — only the parent-owner can change the plan" });
      return null;
    }
    return ctx;
  }

  /**
   * The CURRENT calendar of every scope that governs this learner through
   * the 0241 hierarchy (LEARNER > CLASSROOM > SCHOOL > DISTRICT): the newest
   * row per scope, tenant-guarded — the rows resolveEffectiveCalendar takes
   * breaks from. A superseded row (a re-saved calendar, or an LMS classroom
   * calendar behind its IX03 zero-term yield row) offers no break any more.
   * Membership comes from the learner row + live classroom enrollments —
   * never from color, naming, or the mere presence of a school id.
   */
  async function governingCalendars(learnerId: string) {
    return newestPerScope(await governingCalendarsFor(db, learnerId));
  }

  // NOTE deliberately no single-calendar "precedence pick" for eligibility:
  // §F auto-creates a LEARNER calendar for family periods, and letting it
  // SHADOW the school/district calendar would hide real school breaks from
  // the eligibility answer. Breaks are unioned across the current calendar
  // of every governing scope instead (loadOwnBreak accepts the same set).

  async function loadOwnBreak(learnerId: string, breakId: string) {
    const [row] = await db
      .select({
        id: schoolCalendarBreaks.id,
        calendarId: schoolCalendarBreaks.calendarId,
        kind: schoolCalendarBreaks.kind,
        name: schoolCalendarBreaks.name,
        startDate: schoolCalendarBreaks.startDate,
        endDate: schoolCalendarBreaks.endDate,
        timezone: schoolCalendars.timezone,
      })
      .from(schoolCalendarBreaks)
      .innerJoin(schoolCalendars, eq(schoolCalendars.id, schoolCalendarBreaks.calendarId))
      .where(eq(schoolCalendarBreaks.id, breakId));
    if (!row) return null;
    // The break must sit on a calendar that actually governs this learner
    // (any level of the scope hierarchy) — never someone else's calendar.
    const governing = await governingCalendars(learnerId);
    if (!governing.some((c: { id: string }) => String(c.id) === String(row.calendarId))) return null;
    return row;
  }

  async function loadPlan(learnerId: string, planId: string) {
    const [plan] = await db
      .select()
      .from(holidayLearningPlans)
      .where(and(eq(holidayLearningPlans.id, planId), eq(holidayLearningPlans.learnerId, learnerId)));
    return plan ?? null;
  }

  async function prefsFor(learnerId: string) {
    const [row] = await db
      .select()
      .from(holidayLearningPreferences)
      .where(eq(holidayLearningPreferences.learnerId, learnerId));
    return row ?? null;
  }

  async function writeProgressEvent(
    tx: any,
    args: {
      plan: any;
      eventType: string;
      idempotencyKey: string;
      payload?: Record<string, unknown>;
    },
  ) {
    await tx
      .insert(holidayLearningProgressEvents)
      .values({
        tenantId: args.plan.tenantId ?? null,
        planId: args.plan.id,
        itemId: null,
        learnerId: args.plan.learnerId,
        eventType: args.eventType,
        payload: args.payload ?? {},
        idempotencyKey: args.idempotencyKey,
      })
      .onConflictDoNothing({ target: holidayLearningProgressEvents.idempotencyKey });
  }

  // ── Eligibility (server-computed; no client claim trusted) ───────────────
  app.get(
    "/api/family/learners/:learnerId/holiday-plans/eligibility",
    { schema: holidaySchema("getHolidayPlanEligibility", "GET /api/family/learners/:learnerId/holiday-plans/eligibility", { params: learnerParams }) },
    async (request, reply) => {
      const ctx = await readContext(request, reply);
      if (!ctx) return;
      const { learnerId } = request.params as { learnerId: string };
      // 0241 hierarchy: every governing scope's current calendar contributes
      // breaks. The earliest upcoming break wins — a §F family period on the
      // learner's own calendar never shadows a real school break after it.
      const calendars = await governingCalendars(learnerId);
      if (calendars.length === 0) {
        return { eligible: false, reason: "no_calendar" };
      }
      const calendarById = new Map(
        calendars.map((c: { id: string }) => [String(c.id), c] as const),
      );
      // "Today" is the learner's date in their effective (term calendar's)
      // timezone — never UTC's, never a family calendar's column default.
      const timezone = await learnerTimezone(db, learnerId);
      const today = todayInTimezone(timezone);
      const horizon = plusDaysIso(today, ELIGIBILITY_HORIZON_DAYS);
      const [upcoming] = await db
        .select()
        .from(schoolCalendarBreaks)
        .where(
          and(
            inArray(
              schoolCalendarBreaks.calendarId,
              calendars.map((c: { id: string }) => c.id),
            ),
            gte(schoolCalendarBreaks.endDate, today),
            lte(schoolCalendarBreaks.startDate, horizon),
          ),
        )
        .orderBy(asc(schoolCalendarBreaks.startDate))
        .limit(1);
      if (!upcoming) {
        return { eligible: false, reason: "no_upcoming_break" };
      }
      const calendar = calendarById.get(String(upcoming.calendarId)) as {
        id: string;
        timezone: string;
        scopeType?: string | null;
      };
      return {
        eligible: true,
        upcomingBreak: {
          calendarId: calendar.id,
          breakId: upcoming.id,
          kind: upcoming.kind,
          name: upcoming.name ?? "School break",
          startDate: upcoming.startDate,
          endDate: upcoming.endDate,
          timezone,
          // Which scope supplied this break: LEARNER = a family-defined §F
          // period; CLASSROOM/SCHOOL/DISTRICT = a real school break. The
          // wizard's "school break" option must never wear a family period.
          scope: String(calendar.scopeType ?? "LEARNER"),
        },
      };
    },
  );

  // ── Family-defined learning periods (education-contexts §F) ──────────────
  // The planner generalizes beyond school breaks: a family break, homeschool
  // term, travel period, rest period, etc. becomes a REAL break row on the
  // learner's own LEARNER-scope calendar, so every existing planner
  // invariant (breakId gate, live-per-break uniqueness, brain recommend)
  // applies unchanged. School breaks are NOT creatable here — they come
  // only from school calendars.
  app.post(
    "/api/family/learners/:learnerId/learning-periods",
    { schema: holidaySchema("createLearningPeriod", "POST /api/family/learners/:learnerId/learning-periods", { params: learnerParams }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId } = request.params as { learnerId: string };
      const body = (request.body ?? {}) as {
        periodType?: unknown;
        name?: unknown;
        startDate?: unknown;
        endDate?: unknown;
        timezone?: unknown;
      };

      const periodType = String(body.periodType ?? "");
      if (!FAMILY_PERIOD_TYPES.includes(periodType)) {
        return reply.code(400).send({ error: "invalid_period_type", code: "invalid_period_type" });
      }
      const startDate = String(body.startDate ?? "");
      const endDate = String(body.endDate ?? "");
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      // Shape AND real-calendar-date: "2026-02-30" passes the regex but
      // parses to NaN/rolls over — it must be the typed 400, never a
      // Postgres date-range 500 at insert time.
      const isRealDate = (iso: string) => {
        const t = Date.parse(`${iso}T00:00:00Z`);
        return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso;
      };
      if (
        !dateRe.test(startDate) ||
        !dateRe.test(endDate) ||
        !isRealDate(startDate) ||
        !isRealDate(endDate) ||
        endDate < startDate
      ) {
        return reply.code(400).send({ error: "invalid_period_dates", code: "invalid_period_dates" });
      }
      const timezone =
        typeof body.timezone === "string" && IANA_TZ_RE.test(body.timezone)
          ? body.timezone
          : null;
      // "Already over" is judged on the learner's own date: the effective
      // calendar's timezone, else the zone this request names for a first
      // family calendar — never UTC's (an LA evening is still that day).
      const effective = await resolveEffectiveCalendar(db, learnerId);
      if (endDate < todayInTimezone(effective?.timezone ?? timezone ?? DEFAULT_CALENDAR_TZ)) {
        return reply.code(400).send({ error: "period_already_over", code: "period_already_over" });
      }
      const spanDays =
        (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000;
      if (spanDays > MAX_PERIOD_DAYS) {
        return reply.code(400).send({ error: "period_too_long", code: "period_too_long" });
      }
      const name =
        typeof body.name === "string" && body.name.trim()
          ? body.name.trim().slice(0, 120)
          : periodType.replace(/_/g, " ");

      // The learner's own LEARNER-scope calendar (newest), created on first
      // use. BX08 item 6: a family period only ADDS break days — the
      // effective-calendar rule (brain-svc calendar_resolution §A.3, twin in
      // lib/holiday-calendar.ts) takes terms + timezone from the most
      // specific calendar WITH terms and unions breaks across scopes, so this
      // calendar never receives terms here and never replaces the district's
      // terms. A newly created one inherits the learner's term-calendar
      // timezone when the request names none (not the column default), so
      // its break days are read in the same zone as the school's.
      let [calendar] = await db
        .select()
        .from(schoolCalendars)
        .where(and(eq(schoolCalendars.scopeType, "LEARNER"), eq(schoolCalendars.learnerId, learnerId)))
        .orderBy(desc(schoolCalendars.createdAt))
        .limit(1);
      if (!calendar) {
        const inheritedTz = timezone ?? effective?.timezone ?? DEFAULT_CALENDAR_TZ;
        [calendar] = await db
          .insert(schoolCalendars)
          .values({
            tenantId: ctx.learner.tenantId,
            scopeType: "LEARNER",
            scopeId: learnerId,
            learnerId,
            name: "Family learning calendar",
            timezone: inheritedTz,
          })
          .returning();
      }

      // Idempotent-by-shape: an IDENTICAL existing period (same dates, same
      // kind, same name — a double-tap retry) is returned, not duplicated.
      // Same dates with a DIFFERENT kind or name is a conflicting request:
      // silently returning the other period would hand back a break whose
      // kind the planners key off wrongly, and the live-plan-per-break gate
      // would then fuse two distinct periods into one breakId.
      const [sameDates] = await db
        .select()
        .from(schoolCalendarBreaks)
        .where(
          and(
            eq(schoolCalendarBreaks.calendarId, calendar.id),
            eq(schoolCalendarBreaks.startDate, startDate),
            eq(schoolCalendarBreaks.endDate, endDate),
          ),
        )
        .limit(1);
      if (
        sameDates &&
        (sameDates.kind !== breakKindForPeriod(periodType) || sameDates.name !== name)
      ) {
        return reply.code(409).send({
          error: "period_conflict",
          code: "period_conflict",
          existing: {
            breakId: sameDates.id,
            kind: sameDates.kind,
            name: sameDates.name,
            startDate: sameDates.startDate,
            endDate: sameDates.endDate,
          },
        });
      }
      const existing = sameDates;
      const brk =
        existing ??
        (await db.transaction(async (tx: any) => {
          const [created] = await tx
            .insert(schoolCalendarBreaks)
            .values({
              calendarId: calendar.id,
              kind: breakKindForPeriod(periodType),
              name,
              startDate,
              endDate,
            })
            .returning();
          // BX08 item 1: the new break days re-lay the learner's pacing in
          // brain-svc (outbox row in the SAME tx as the break insert).
          await enqueueAdaptiveEvent(tx, {
            tenantId: ctx.learner.tenantId ?? null,
            learnerId,
            eventType: "pacing.refresh.requested",
            aggregateType: "school_calendar_break",
            aggregateId: created.id,
            payload: {
              tenantId: ctx.learner.tenantId ?? null,
              reason: "learning_period_created",
              learnerIds: [learnerId],
            },
            sourceService: "family-svc",
            audience: "brain-svc",
            targetPath: "/api/brain/pacing/internal/pacing-refresh",
            idempotencyKey: `pacing-refresh|learning_period|${created.id}`,
          });
          return created;
        }));

      await emitFamilyAudit({
        db,
        request,
        eventType: "LEARNING_PERIOD_CREATED",
        tenantId: ctx.learner.tenantId ?? null,
        learnerId,
        resourceId: brk.id,
        details: { periodType, startDate, endDate, calendarId: calendar.id, reused: !!existing },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });

      return reply.code(existing ? 200 : 201).send({
        periodType,
        calendarId: calendar.id,
        breakId: brk.id,
        kind: brk.kind,
        name: brk.name,
        startDate: brk.startDate,
        endDate: brk.endDate,
        timezone: calendar.timezone,
        reused: !!existing,
      });
    },
  );

  // ── List + detail ────────────────────────────────────────────────────────
  app.get(
    "/api/family/learners/:learnerId/holiday-plans",
    { schema: holidaySchema("listHolidayPlans", "GET /api/family/learners/:learnerId/holiday-plans", { params: learnerParams }) },
    async (request, reply) => {
      const ctx = await readContext(request, reply);
      if (!ctx) return;
      const { learnerId } = request.params as { learnerId: string };
      const plans = await db
        .select()
        .from(holidayLearningPlans)
        .where(eq(holidayLearningPlans.learnerId, learnerId))
        .orderBy(desc(holidayLearningPlans.createdAt));
      return {
        learnerId,
        readOnly: !ctx.owns,
        plans: plans.map((p: any) => ({
          id: p.id,
          status: p.status,
          proposed: isSystemProposed(p),
          version: p.planVersion,
          breakId: p.breakId,
          startDate: p.startDate,
          endDate: p.endDate,
          totalMinutes: p.totalMinutes,
          supersedesPlanId: p.supersedesPlanId,
          createdAt: new Date(p.createdAt).toISOString(),
        })),
      };
    },
  );

  app.get(
    "/api/family/learners/:learnerId/holiday-plans/:planId",
    { schema: holidaySchema("getHolidayPlan", "GET /api/family/learners/:learnerId/holiday-plans/:planId", { params: planParams }) },
    async (request, reply) => {
      const ctx = await readContext(request, reply);
      if (!ctx) return;
      const { learnerId, planId } = request.params as { learnerId: string; planId: string };
      if (!isUuid(planId)) return reply.code(400).send({ error: "Invalid plan id" });
      const plan = await loadPlan(learnerId, planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
      const plan_ = await assemblePlan(db, plan, await prefsFor(learnerId));
      return { ...plan_, readOnly: !ctx.owns };
    },
  );

  // ── Preview: save preferences, recommend, never persist a plan ───────────
  app.post(
    "/api/family/learners/:learnerId/holiday-plans/preview",
    { schema: holidaySchema("previewHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/preview", { params: learnerParams, body: passthroughObject }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId } = request.params as { learnerId: string };
      try {
        const allowed = await enforceRateLimit(
          db,
          { ...PREVIEW_RATE, subject: ctx.claims.sub },
          reply,
        );
        if (!allowed) return;
      } catch {
        // Limiter infra error fails open — a DB blip must not 500 the wizard.
      }
      const body = (request.body ?? {}) as { breakId?: string; preferences?: unknown };
      if (!isUuid(body.breakId)) return reply.code(400).send({ error: "breakId is required" });
      const brk = await loadOwnBreak(learnerId, String(body.breakId));
      if (!brk) return reply.code(404).send({ error: "Break not found on this learner's calendar" });

      const prefs = sanitizePreferences(body.preferences);
      await upsertPreferences(db, {
        learnerId,
        tenantId: ctx.learner.tenantId ?? null,
        parentId: ctx.claims.sub,
        timezone: String(brk.timezone ?? "America/Chicago"),
        prefs,
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "HOLIDAY_PREFERENCES_SAVED",
        tenantId: ctx.learner.tenantId ?? null,
        learnerId,
        resourceId: String(brk.id),
        details: { breakId: brk.id, maxMinutesPerDay: prefs.maxMinutesPerDay, focus: prefs.focus },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });

      let recommendation: any;
      try {
        const res = await fetch(
          `${BRAIN_SVC_URL}/api/brain/pacing/${encodeURIComponent(learnerId)}/holiday-plan/recommend`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-service-token": INTERNAL_SERVICE_TOKEN,
            },
            body: JSON.stringify({
              break_id: brk.id,
              preferences: recommendPreferencesBody(prefs),
            }),
            signal: AbortSignal.timeout(RECOMMEND_TIMEOUT_MS),
          },
        );
        if (!res.ok) throw new Error(`recommend responded ${res.status}`);
        recommendation = await res.json();
      } catch {
        // Preferences stay saved — the parent retries without re-entering
        // anything. Never a faked recommendation.
        return reply.code(503).send({
          error: "The plan recommendation service is unavailable — your preferences are saved, try again shortly.",
          code: "recommendation_unavailable",
          retryable: true,
        });
      }

      return {
        preview: true,
        preferencesSaved: true,
        breakRef: recommendation.breakRef ?? {
          calendarId: brk.calendarId,
          breakId: brk.id,
          name: brk.name ?? "School break",
          startDate: brk.startDate,
          endDate: brk.endDate,
          timezone: brk.timezone,
        },
        days: recommendation.days ?? [],
        totals: recommendation.totals ?? { plannedMinutes: 0, activeDays: 0, restDays: 0 },
        workloadWarning: recommendation.workloadWarning ?? null,
        provenance: recommendation.provenance ?? { recommendationInputs: [], generatedAt: null },
        generationPolicyVersion: recommendation.generationPolicyVersion ?? null,
      };
    },
  );

  // ── Create DRAFT ─────────────────────────────────────────────────────────
  app.post(
    "/api/family/learners/:learnerId/holiday-plans",
    { schema: holidaySchema("createHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans", { params: learnerParams, body: passthroughObject }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId } = request.params as { learnerId: string };
      const body = (request.body ?? {}) as {
        breakId?: string;
        preferences?: unknown;
        days?: unknown;
        provenance?: {
          recommendationInputs?: unknown;
          generatedAt?: unknown;
          periodType?: unknown;
          periodGoal?: unknown;
        };
        workloadWarning?: { reason?: unknown } | null;
        generationPolicyVersion?: unknown;
        rationale?: unknown;
      };
      if (!isUuid(body.breakId)) return reply.code(400).send({ error: "breakId is required" });
      const brk = await loadOwnBreak(learnerId, String(body.breakId));
      if (!brk) return reply.code(404).send({ error: "Break not found on this learner's calendar" });

      const cap = workloadCapForGrade(ctx.learner.gradeLevel);
      const verdict = validateDaysPayload(
        body.days,
        { start: String(brk.startDate), end: String(brk.endDate) },
        cap,
      );
      if (!verdict.ok) {
        return reply.code(422).send({ error: verdict.message, code: verdict.code });
      }

      if (body.preferences !== undefined) {
        await upsertPreferences(db, {
          learnerId,
          tenantId: ctx.learner.tenantId ?? null,
          parentId: ctx.claims.sub,
          timezone: String(brk.timezone ?? "America/Chicago"),
          prefs: sanitizePreferences(body.preferences),
        });
      }

      const [existing] = await db
        .select({ id: holidayLearningPlans.id, status: holidayLearningPlans.status })
        .from(holidayLearningPlans)
        .where(
          and(
            eq(holidayLearningPlans.learnerId, learnerId),
            eq(holidayLearningPlans.breakId, brk.id),
            inArray(holidayLearningPlans.status, [...LIVE_PLAN_STATUSES]),
          ),
        );
      if (existing) {
        return reply.code(409).send({
          error: "A plan for this break already exists",
          code: "plan_already_exists",
          planId: existing.id,
          status: existing.status,
        });
      }

      const snapshot = {
        recommendationInputs: strArray(body.provenance?.recommendationInputs, 32, 120),
        generatedAt: body.provenance?.generatedAt ? String(body.provenance.generatedAt).slice(0, 40) : null,
        // Learning-period provenance (education-contexts §F): what the
        // parent was planning and why — closed vocabularies, never free
        // text; unknown values are dropped, not stored.
        ...(typeof body.provenance?.periodType === "string" &&
        (LEARNING_PERIOD_TYPES as readonly string[]).includes(body.provenance.periodType)
          ? { periodType: body.provenance.periodType }
          : {}),
        ...(typeof body.provenance?.periodGoal === "string" &&
        (LEARNING_PERIOD_GOALS as readonly string[]).includes(body.provenance.periodGoal)
          ? { periodGoal: body.provenance.periodGoal }
          : {}),
        ...(body.workloadWarning?.reason
          ? { workloadWarning: { reason: String(body.workloadWarning.reason).slice(0, 300) } }
          : {}),
      };
      let plan: any;
      try {
        plan = await db.transaction(async (tx: any) => {
          const [created] = await tx
            .insert(holidayLearningPlans)
            .values({
              tenantId: ctx.learner.tenantId ?? null,
              learnerId,
              calendarId: brk.calendarId,
              breakId: brk.id,
              planVersion: 1,
              status: "DRAFT",
              startDate: brk.startDate,
              endDate: brk.endDate,
              timezone: brk.timezone,
              generationPolicyVersion: body.generationPolicyVersion
                ? String(body.generationPolicyVersion).slice(0, 64)
                : null,
              sourceSnapshot: snapshot,
              totalMinutes: verdict.totalMinutes,
              rationale: body.rationale ? String(body.rationale).slice(0, 2000) : null,
            })
            .returning();
          const rows = itemRowsFromDays(created.id, body.days as Array<Record<string, unknown>>);
          if (rows.length > 0) await tx.insert(holidayLearningPlanItems).values(rows);
          await writeProgressEvent(tx, {
            plan: created,
            eventType: "plan_drafted",
            idempotencyKey: `holiday-plan-drafted|${created.id}`,
            payload: { actorId: ctx.claims.sub, breakId: brk.id, totalMinutes: verdict.totalMinutes },
          });
          return created;
        });
      } catch (err: any) {
        // The partial unique index is the concurrency backstop for the
        // pre-check above: a racing second draft lands here.
        if (err?.code === "23505" || /holiday_learning_plans_live_per_break_uq/.test(String(err?.message))) {
          return reply.code(409).send({ error: "A plan for this break already exists", code: "plan_already_exists" });
        }
        throw err;
      }

      await emitFamilyAudit({
        db,
        request,
        eventType: "HOLIDAY_PLAN_CREATED",
        tenantId: ctx.learner.tenantId ?? null,
        learnerId,
        resourceId: plan.id,
        details: { breakId: brk.id, totalMinutes: verdict.totalMinutes, version: 1 },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      const assembled = await assemblePlan(db, plan, await prefsFor(learnerId));
      return reply.code(201).send(assembled);
    },
  );

  // ── Edit DRAFT (full day replace; version bump) ──────────────────────────
  app.patch(
    "/api/family/learners/:learnerId/holiday-plans/:planId",
    { schema: holidaySchema("updateHolidayPlan", "PATCH /api/family/learners/:learnerId/holiday-plans/:planId", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId, planId } = request.params as { learnerId: string; planId: string };
      if (!isUuid(planId)) return reply.code(400).send({ error: "Invalid plan id" });
      const body = (request.body ?? {}) as {
        days?: unknown;
        preferences?: unknown;
        expectedVersion?: unknown;
      };
      const plan = await loadPlan(learnerId, planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
      if (plan.status !== "DRAFT") {
        return reply.code(409).send({ error: `A ${plan.status} plan cannot be edited — replan instead`, code: "not_draft" });
      }
      const expectedVersion = Number.parseInt(String(body.expectedVersion ?? ""), 10);
      if (!Number.isFinite(expectedVersion)) {
        return reply.code(400).send({ error: "expectedVersion is required" });
      }
      if (expectedVersion !== plan.planVersion) {
        return reply.code(409).send({
          error: "The plan changed since you loaded it — reload and retry",
          code: "version_conflict",
          currentVersion: plan.planVersion,
        });
      }
      const cap = workloadCapForGrade(ctx.learner.gradeLevel);
      const verdict = validateDaysPayload(
        body.days,
        { start: String(plan.startDate), end: String(plan.endDate) },
        cap,
      );
      if (!verdict.ok) return reply.code(422).send({ error: verdict.message, code: verdict.code });

      if (body.preferences !== undefined) {
        await upsertPreferences(db, {
          learnerId,
          tenantId: ctx.learner.tenantId ?? null,
          parentId: ctx.claims.sub,
          timezone: String(plan.timezone ?? "America/Chicago"),
          prefs: sanitizePreferences(body.preferences),
        });
      }

      const newVersion = plan.planVersion + 1;
      await db.transaction(async (tx: any) => {
        // DRAFT plans hold no completed history, so full replace is safe.
        await tx.delete(holidayLearningPlanItems).where(eq(holidayLearningPlanItems.planId, plan.id));
        const rows = itemRowsFromDays(plan.id, body.days as Array<Record<string, unknown>>);
        if (rows.length > 0) await tx.insert(holidayLearningPlanItems).values(rows);
        await tx
          .update(holidayLearningPlans)
          .set({ planVersion: newVersion, totalMinutes: verdict.totalMinutes, updatedAt: new Date() })
          .where(eq(holidayLearningPlans.id, plan.id));
        await writeProgressEvent(tx, {
          plan,
          eventType: "plan_edited",
          idempotencyKey: `holiday-plan-edited|${plan.id}|v${newVersion}`,
          payload: { actorId: ctx.claims.sub, version: newVersion },
        });
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "HOLIDAY_PLAN_EDITED",
        tenantId: ctx.learner.tenantId ?? null,
        learnerId,
        resourceId: plan.id,
        details: { version: newVersion, totalMinutes: verdict.totalMinutes },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      const updated = await loadPlan(learnerId, planId);
      return assemblePlan(db, updated, await prefsFor(learnerId));
    },
  );

  // First-class single-item move (PA-GAP-8): atomic date change on a DRAFT
  // plan with the same window + per-day workload validation as a full edit,
  // without the replace-everything payload. ACTIVE plans move items through
  // the marks route (`movedToDate`) — this is the draft-editing path.
  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/items/:itemId/move",
    { schema: holidaySchema("moveHolidayPlanItem", "POST /api/family/learners/:learnerId/holiday-plans/:planId/items/:itemId/move", { body: passthroughObject }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId, planId, itemId } = request.params as {
        learnerId: string;
        planId: string;
        itemId: string;
      };
      if (!isUuid(planId) || !isUuid(itemId)) {
        return reply.code(400).send({ error: "Invalid id" });
      }
      const body = (request.body ?? {}) as { toDate?: unknown; expectedVersion?: unknown };
      const toDate = String(body.toDate ?? "");
      if (!ISO_DATE.test(toDate)) {
        return reply.code(400).send({ error: "toDate must be a YYYY-MM-DD date" });
      }
      const plan = await loadPlan(learnerId, planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
      if (plan.status !== "DRAFT") {
        return reply.code(409).send({ error: `A ${plan.status} plan cannot be edited — replan instead`, code: "not_draft" });
      }
      const expectedVersion = Number.parseInt(String(body.expectedVersion ?? ""), 10);
      if (!Number.isFinite(expectedVersion)) {
        return reply.code(400).send({ error: "expectedVersion is required" });
      }
      if (expectedVersion !== plan.planVersion) {
        return reply.code(409).send({
          error: "The plan changed since you loaded it — reload and retry",
          code: "version_conflict",
          currentVersion: plan.planVersion,
        });
      }
      if (toDate < String(plan.startDate) || toDate > String(plan.endDate)) {
        return reply.code(422).send({ error: "The new date is outside the break window", code: "day_outside_break" });
      }
      const [item] = await db
        .select()
        .from(holidayLearningPlanItems)
        .where(
          and(
            eq(holidayLearningPlanItems.id, itemId),
            eq(holidayLearningPlanItems.planId, plan.id),
          ),
        );
      if (!item) return reply.code(404).send({ error: "Item not found" });
      if (String(item.plannedDate) === toDate) {
        return reply.code(200).send({ moved: false, planVersion: plan.planVersion, toDate });
      }
      const siblings = await db
        .select()
        .from(holidayLearningPlanItems)
        .where(eq(holidayLearningPlanItems.planId, plan.id));
      const targetMinutes = siblings
        .filter((s: any) => String(s.plannedDate) === toDate && s.id !== itemId)
        .reduce((n: number, s: any) => n + (Number(s.minutes) || 0), 0);
      const cap = workloadCapForGrade(ctx.learner.gradeLevel);
      if (targetMinutes + (Number(item.minutes) || 0) > cap) {
        return reply.code(422).send({
          error: `${toDate} would exceed the ${cap}-minute daily cap for this grade`,
          code: "day_over_cap",
        });
      }
      const nextOrder =
        siblings
          .filter((s: any) => String(s.plannedDate) === toDate)
          .reduce((m: number, s: any) => Math.max(m, Number(s.orderIndex) || 0), -1) + 1;
      const newVersion = plan.planVersion + 1;
      await db.transaction(async (tx: any) => {
        await tx
          .update(holidayLearningPlanItems)
          .set({ plannedDate: toDate, orderIndex: nextOrder, updatedAt: new Date() })
          .where(eq(holidayLearningPlanItems.id, itemId));
        await tx
          .update(holidayLearningPlans)
          .set({ planVersion: newVersion, updatedAt: new Date() })
          .where(eq(holidayLearningPlans.id, plan.id));
        await writeProgressEvent(tx, {
          plan,
          eventType: "plan_edited",
          idempotencyKey: `holiday-item-moved|${plan.id}|${itemId}|v${newVersion}`,
          payload: { actorId: ctx.claims.sub, version: newVersion, itemId, toDate },
        });
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "HOLIDAY_PLAN_EDITED",
        tenantId: ctx.learner.tenantId ?? null,
        learnerId,
        resourceId: plan.id,
        details: { version: newVersion, movedItemId: itemId, toDate },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      return { moved: true, itemId, toDate, planVersion: newVersion };
    },
  );

  // ── Lifecycle transitions (contract matrix via transitionHolidayPlan) ────
  function sendTransitionFailure(reply: FastifyReply, outcome: any) {
    if (outcome.code === "plan_not_found") return reply.code(404).send({ error: outcome.message });
    return reply.code(409).send({
      error: outcome.message,
      code: outcome.code,
      ...(outcome.from ? { from: outcome.from } : {}),
      ...(outcome.currentVersion !== undefined ? { currentVersion: outcome.currentVersion } : {}),
    });
  }

  async function transitionRoute(
    request: FastifyRequest,
    reply: FastifyReply,
    to: HolidayPlanStatus,
    actor: { actorId: string; actorRole: string; tenantId: string | null },
    auditEventType:
      | "HOLIDAY_PLAN_APPROVED"
      | "HOLIDAY_PLAN_ACTIVATED"
      | "HOLIDAY_PLAN_PAUSED"
      | "HOLIDAY_PLAN_RESUMED"
      | "HOLIDAY_PLAN_ARCHIVED",
    details?: Record<string, unknown>,
  ) {
    const { learnerId, planId } = request.params as { learnerId: string; planId: string };
    if (!isUuid(planId)) return reply.code(400).send({ error: "Invalid plan id" });
    const plan = await loadPlan(learnerId, planId);
    if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
    const body = (request.body ?? {}) as { expectedVersion?: unknown };
    const expectedVersion = Number.parseInt(String(body.expectedVersion ?? ""), 10);
    const outcome = await transitionHolidayPlan(db, {
      planId,
      tenantId: actor.tenantId,
      to,
      actorId: actor.actorId,
      actorRole: actor.actorRole,
      ...(Number.isFinite(expectedVersion) ? { expectedVersion } : {}),
      ...(details ? { details } : {}),
      requestContext: {
        ip: request.ip ?? null,
        userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
      },
    });
    if (!outcome.ok) return sendTransitionFailure(reply, outcome);
    await emitFamilyAudit({
      db,
      request,
      eventType: auditEventType,
      tenantId: actor.tenantId,
      learnerId,
      resourceId: planId,
      details: { from: outcome.from, to: outcome.status, version: outcome.planVersion, idempotent: outcome.idempotent },
      actor: { userId: actor.actorId, role: actor.actorRole },
    });
    return { planId, status: outcome.status, from: outcome.from, version: outcome.planVersion, idempotent: outcome.idempotent };
  }

  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/approve",
    { schema: holidaySchema("approveHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/approve", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      // Parent-owner auth + tenant scope, inline in the route (ownerContext
      // runs authenticateRequest + verifyParentOwnership).
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const body = (request.body ?? {}) as { reminderPreference?: unknown };
      const reminder = String(body.reminderPreference ?? "day_before");
      if (!(HOLIDAY_REMINDER_PREFERENCES as readonly string[]).includes(reminder)) {
        return reply.code(400).send({ error: "reminderPreference must be daily, day_before, or none" });
      }
      const out = await transitionRoute(request, reply, "APPROVED", {
        actorId: ctx.claims.sub,
        actorRole: ctx.claims.role,
        tenantId: ctx.learner.tenantId ?? null,
      }, "HOLIDAY_PLAN_APPROVED", { reminderPreference: reminder });
      if (!out) return;
      const { learnerId } = request.params as { learnerId: string };
      await db
        .update(holidayLearningPreferences)
        .set({ reminderPreferences: reminder, updatedAt: new Date() })
        .where(eq(holidayLearningPreferences.learnerId, learnerId));
      return out;
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/activate",
    { schema: holidaySchema("activateHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/activate", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      // Parent-owner auth + tenant scope, inline in the route (ownerContext
      // runs authenticateRequest + verifyParentOwnership).
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      return transitionRoute(request, reply, "ACTIVE", {
        actorId: ctx.claims.sub,
        actorRole: ctx.claims.role,
        tenantId: ctx.learner.tenantId ?? null,
      }, "HOLIDAY_PLAN_ACTIVATED");
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/pause",
    { schema: holidaySchema("pauseHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/pause", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      // Parent-owner auth + tenant scope, inline in the route (ownerContext
      // runs authenticateRequest + verifyParentOwnership).
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      return transitionRoute(request, reply, "PAUSED", {
        actorId: ctx.claims.sub,
        actorRole: ctx.claims.role,
        tenantId: ctx.learner.tenantId ?? null,
      }, "HOLIDAY_PLAN_PAUSED");
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/resume",
    { schema: holidaySchema("resumeHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/resume", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      // Parent-owner auth + tenant scope, inline in the route (ownerContext
      // runs authenticateRequest + verifyParentOwnership).
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      return transitionRoute(request, reply, "ACTIVE", {
        actorId: ctx.claims.sub,
        actorRole: ctx.claims.role,
        tenantId: ctx.learner.tenantId ?? null,
      }, "HOLIDAY_PLAN_RESUMED");
    },
  );

  // ── Replan: NEW plan row; completed history preserved byte-identical ─────
  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/replan",
    { schema: holidaySchema("replanHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/replan", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId, planId } = request.params as { learnerId: string; planId: string };
      if (!isUuid(planId)) return reply.code(400).send({ error: "Invalid plan id" });
      const body = (request.body ?? {}) as { reason?: unknown; days?: unknown };
      const plan = await loadPlan(learnerId, planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
      if (!["ACTIVE", "PAUSED"].includes(plan.status)) {
        return reply.code(409).send({
          error: `Only an active or paused plan can be replanned (this one is ${plan.status})`,
          code: "not_replannable",
        });
      }

      const finished = await db
        .select()
        .from(holidayLearningPlanItems)
        .where(
          and(
            eq(holidayLearningPlanItems.planId, plan.id),
            inArray(holidayLearningPlanItems.status, ["completed", "skipped"]),
          ),
        )
        .orderBy(asc(holidayLearningPlanItems.plannedDate), asc(holidayLearningPlanItems.orderIndex));
      const finishedMinutesByDate = new Map<string, number>();
      for (const item of finished) {
        const key = String(item.plannedDate);
        finishedMinutesByDate.set(key, (finishedMinutesByDate.get(key) ?? 0) + (item.minutes ?? 0));
      }

      const cap = workloadCapForGrade(ctx.learner.gradeLevel);
      const verdict = validateDaysPayload(
        body.days,
        { start: String(plan.startDate), end: String(plan.endDate) },
        cap,
        { overCapCode: "overloaded_replan", extraMinutesByDate: finishedMinutesByDate },
      );
      if (!verdict.ok) return reply.code(422).send({ error: verdict.message, code: verdict.code });

      const reason = String(body.reason ?? "").slice(0, 500);
      const now = new Date();
      const newVersion = plan.planVersion + 1;
      const finishedMinutes = finished.reduce((sum: number, i: any) => sum + (i.minutes ?? 0), 0);

      const created = await db.transaction(async (tx: any) => {
        // Old plan ends first so the live-per-break unique index admits the
        // successor inside the same transaction.
        await tx
          .update(holidayLearningPlans)
          .set({ status: "ENDED", completedAt: now, updatedAt: now })
          .where(eq(holidayLearningPlans.id, plan.id));
        await writeProgressEvent(tx, {
          plan,
          eventType: "plan_ended",
          idempotencyKey: `holiday-plan-ended-by-replan|${plan.id}`,
          payload: { actorId: ctx.claims.sub, reason: "replanned" },
        });

        const [next] = await tx
          .insert(holidayLearningPlans)
          .values({
            tenantId: plan.tenantId,
            learnerId,
            calendarId: plan.calendarId,
            breakId: plan.breakId,
            planVersion: newVersion,
            status: "ACTIVE",
            startDate: plan.startDate,
            endDate: plan.endDate,
            timezone: plan.timezone,
            curriculumVersionIds: plan.curriculumVersionIds,
            pacingPlanIds: plan.pacingPlanIds,
            profileRevisionId: plan.profileRevisionId,
            brainStateId: plan.brainStateId,
            brainVersion: plan.brainVersion,
            generationPolicyVersion: plan.generationPolicyVersion,
            sourceSnapshot: plan.sourceSnapshot,
            totalMinutes: verdict.totalMinutes + finishedMinutes,
            // Approval carries over: a replan reshapes the schedule the
            // parent already approved — it never skips the approval gate.
            parentApprovedBy: plan.parentApprovedBy,
            parentApprovedAt: plan.parentApprovedAt,
            activatedAt: now,
            supersedesPlanId: plan.id,
            rationale: reason || plan.rationale,
          })
          .returning();

        // Completed/skipped history rides over byte-identical: same
        // planned_date, status, evidence, timestamps.
        for (const item of finished) {
          await tx.insert(holidayLearningPlanItems).values({
            planId: next.id,
            plannedDate: item.plannedDate,
            orderIndex: item.orderIndex,
            subject: item.subject,
            activityType: item.activityType,
            minutes: item.minutes,
            curriculumVersionId: item.curriculumVersionId,
            unitId: item.unitId,
            objectiveIds: item.objectiveIds,
            standardCodes: item.standardCodes,
            sourceItemId: item.sourceItemId,
            priority: item.priority,
            requiredOrOptional: item.requiredOrOptional,
            adaptationPlan: item.adaptationPlan,
            rationale: item.rationale,
            status: item.status,
            completedAt: item.completedAt,
            movedFromDate: item.movedFromDate,
            evidence: item.evidence,
          });
        }
        const rows = itemRowsFromDays(next.id, body.days as Array<Record<string, unknown>>);
        if (rows.length > 0) await tx.insert(holidayLearningPlanItems).values(rows);

        await writeProgressEvent(tx, {
          plan: next,
          eventType: "plan_replanned",
          idempotencyKey: `holiday-plan-replanned|${next.id}`,
          payload: {
            actorId: ctx.claims.sub,
            supersedesPlanId: plan.id,
            version: newVersion,
            reason,
            preservedItems: finished.length,
          },
        });
        return next;
      });

      await emitFamilyAudit({
        db,
        request,
        eventType: "HOLIDAY_PLAN_REPLANNED",
        tenantId: ctx.learner.tenantId ?? null,
        learnerId,
        resourceId: created.id,
        details: {
          supersedesPlanId: plan.id,
          version: newVersion,
          reason,
          preservedItems: finished.length,
        },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      return assemblePlan(db, created, await prefsFor(learnerId));
    },
  );

  // ── Archive: any live status → ENDED ─────────────────────────────────────
  // BX08: archiving a SYSTEM-proposed plan is the family's decline — the
  // ENDED row (reason "declined") blocks re-proposal for that break (the
  // proposer checks for a plan of ANY status) and is never auto-activated.
  // `/decline` is an alias on the same code path.
  async function archiveOrDecline(request: FastifyRequest, reply: FastifyReply) {
    const ctx = await ownerContext(request, reply);
    if (!ctx) return;
    const { learnerId, planId } = request.params as { learnerId: string; planId: string };
    if (!isUuid(planId)) return reply.code(400).send({ error: "Invalid plan id" });
    const plan = await loadPlan(learnerId, planId);
    if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
    if (plan.status === "ENDED") {
      return { planId, status: "ENDED", idempotent: true };
    }
    const declined = isSystemProposed(plan);
    if (["ACTIVE", "PAUSED"].includes(plan.status)) {
      // Contract lifecycle path (progress event + audit via the helper).
      return transitionRoute(request, reply, "ENDED", {
        actorId: ctx.claims.sub,
        actorRole: ctx.claims.role,
        tenantId: ctx.learner.tenantId ?? null,
      }, "HOLIDAY_PLAN_ARCHIVED", declined ? { reason: "declined" } : undefined);
    }
    // DRAFT/APPROVED never activated, so ending them is a discard outside
    // the contract matrix — recorded with the same event + audit rails.
    const now = new Date();
    await db.transaction(async (tx: any) => {
      await tx
        .update(holidayLearningPlans)
        .set({ status: "ENDED", completedAt: now, updatedAt: now })
        .where(eq(holidayLearningPlans.id, plan.id));
      await writeProgressEvent(tx, {
        plan,
        eventType: "plan_ended",
        idempotencyKey: `holiday-plan-archived|${plan.id}`,
        payload: { actorId: ctx.claims.sub, from: plan.status, ...(declined ? { reason: "declined" } : {}) },
      });
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: "HOLIDAY_PLAN_ARCHIVED",
      tenantId: ctx.learner.tenantId ?? null,
      learnerId,
      resourceId: plan.id,
      details: { from: plan.status, ...(declined ? { reason: "declined" } : {}) },
      actor: { userId: ctx.claims.sub, role: ctx.claims.role },
    });
    return {
      planId,
      status: "ENDED",
      from: plan.status,
      idempotent: false,
      ...(declined ? { reason: "declined" } : {}),
    };
  }

  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/archive",
    { schema: holidaySchema("archiveHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/archive", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      return archiveOrDecline(request, reply);
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/decline",
    { schema: holidaySchema("declineHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/decline", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      return archiveOrDecline(request, reply);
    },
  );

  // ── Item mark (parent surface; learner marks ride the queue rails) ───────
  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/items/:itemId/mark",
    { schema: holidaySchema("markHolidayPlanItem", "POST /api/family/learners/:learnerId/holiday-plans/:planId/items/:itemId/mark", {
      params: {
        type: "object",
        required: ["learnerId", "planId", "itemId"],
        additionalProperties: true,
        properties: { learnerId: { type: "string" }, planId: { type: "string" }, itemId: { type: "string" } },
      },
      body: passthroughObject,
    }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId, planId, itemId } = request.params as {
        learnerId: string;
        planId: string;
        itemId: string;
      };
      if (!isUuid(planId) || !isUuid(itemId)) return reply.code(400).send({ error: "Invalid id" });
      const body = (request.body ?? {}) as {
        action?: unknown;
        movedToDate?: unknown;
        idempotencyKey?: unknown;
      };
      const action = String(body.action ?? "");
      if (!["start", "complete", "skip", "move"].includes(action)) {
        return reply.code(400).send({ error: "action must be start, complete, skip, or move" });
      }
      const movedToDate =
        typeof body.movedToDate === "string" && ISO_DATE.test(body.movedToDate) ? body.movedToDate : null;
      const idempotencyKey = (
        typeof body.idempotencyKey === "string" && body.idempotencyKey.trim().length > 0
          ? body.idempotencyKey.trim()
          : `holiday-mark|${itemId}|${action}|${movedToDate ?? ""}`
      ).slice(0, 160);
      const outcome = await markHolidayPlanItem(db, {
        itemId,
        planId,
        learnerId,
        tenantId: ctx.learner.tenantId ?? null,
        action: action as "start" | "complete" | "skip" | "move",
        movedToDate,
        idempotencyKey,
        actorKind: "parent",
      });
      if (!outcome.ok) {
        const status =
          outcome.code === "plan_not_found" || outcome.code === "item_not_found"
            ? 404
            : outcome.code === "moved_to_date_required"
              ? 400
              : 409;
        return reply.code(status).send({ error: outcome.message, code: outcome.code });
      }
      if (!outcome.replay) {
        await emitFamilyAudit({
          db,
          request,
          eventType: "HOLIDAY_ITEM_MARKED",
          tenantId: ctx.learner.tenantId ?? null,
          learnerId,
          resourceId: itemId,
          details: { planId, action, itemStatus: outcome.itemStatus, movedToDate },
          actor: { userId: ctx.claims.sub, role: ctx.claims.role },
        });
      }
      return {
        marked: true,
        itemId: outcome.itemId,
        itemStatus: outcome.itemStatus,
        plannedDate: outcome.plannedDate,
        replay: outcome.replay,
      };
    },
  );

  // ── Internal: holiday.item.completed outbox receiver ─────────────────────
  // The adaptive-outbox target for markHolidayPlanItem's completion events.
  // Idempotent acknowledge-only for now (delivery dedupes on the outbox
  // idempotency key; the progress event is already the durable record).
  app.post(
    "/api/family/internal/holiday-progress",
    { schema: holidaySchema("internalHolidayProgress", "POST /api/family/internal/holiday-progress", { body: passthroughObject }) },
    async (request, reply) => {
      // Constant-time compare; the public dev fallback is a credential only
      // in development and test (holidayProgressServiceToken above).
      if (!matchesLegacyInternalSecret(request.headers["x-service-token"], holidayProgressServiceToken())) {
        return reply.code(401).send({ error: "Service token required" });
      }
      const body = (request.body ?? {}) as { eventType?: unknown; idempotencyKey?: unknown };
      familyRouteLog.logger.info(
        { eventType: body.eventType ?? null, idempotencyKey: body.idempotencyKey ?? null },
        "holiday progress event received",
      );
      return { received: true };
    },
  );
}
