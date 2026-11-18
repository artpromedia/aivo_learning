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
  HOLIDAY_PLAN_END_REASONS,
  HOLIDAY_PLAN_LEARNER_WHY_SELECTED,
  HOLIDAY_REMINDER_PREFERENCES,
  HOLIDAY_SELECTION_BASES,
  HOLIDAY_TIME_WINDOWS,
  LEARNING_PERIOD_GOALS,
  LEARNING_PERIOD_TYPES,
  TUTOR_SUBJECTS,
  canonicalizeSubject,
  type HolidayActivationActor,
  type HolidayActivationBasis,
  type HolidayPlanEndReason,
  type HolidayPlanLifecycle,
  type HolidayPlanStatus,
  type HolidaySelectionBasis,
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
import { isFamilyFlagKilled, isFamilyTenantFlagEnabled } from "../lib/tenant-flags.js";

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

export function holidayProgressServiceToken(
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.INTERNAL_SERVICE_TOKEN) return env.INTERNAL_SERVICE_TOKEN;
  return env.NODE_ENV === "development" || env.NODE_ENV === "test" ? "aivo-internal-dev-token" : "";
}

export function isSystemProposed(plan: { sourceSnapshot?: unknown } | null | undefined): boolean {
  return ((plan?.sourceSnapshot ?? {}) as Record<string, unknown>).proposedBy === "system";
}

export function isItemQuarantined(item: { adaptationPlan?: unknown } | null | undefined): boolean {
  const q = ((item?.adaptationPlan ?? {}) as Record<string, unknown>).quarantined;
  return q === true || q === "true";
}

export function normalizeSelectionBasis(raw: unknown): HolidaySelectionBasis | null {
  return typeof raw === "string" && (HOLIDAY_SELECTION_BASES as readonly string[]).includes(raw)
    ? (raw as HolidaySelectionBasis)
    : null;
}

/** Eligibility window: a confirmed break starting within this many days. */
const ELIGIBILITY_HORIZON_DAYS = 60;

export const LIVE_PLAN_STATUSES = ["DRAFT", "APPROVED", "ACTIVE", "PAUSED"] as const;

const FAMILY_PERIOD_TYPES: readonly string[] = LEARNING_PERIOD_TYPES.filter(
  (t) => t !== "school_break",
);
const MAX_PERIOD_DAYS = 400;

function breakKindForPeriod(periodType: string): "holiday" | "break" | "summer" {
  return periodType === "summer_preparation" ? "summer" : "break";
}

const IANA_TZ_RE = /^[A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_+-]+)?$/;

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
  if (!m) return 20;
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
// Server-authoritative brain-svc recommendation fetch + day resolution
// ---------------------------------------------------------------------------
export async function fetchBrainHolidayRecommendation(
  learnerId: string,
  breakId: string,
  prefs: PreferencesInput,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<{ ok: true; recommendation: Record<string, any> } | { ok: false }> {
  try {
    const res = await fetchImpl(brainRecommendUrl(learnerId), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": internalServiceToken(),
      },
      body: JSON.stringify({
        break_id: breakId,
        preferences: recommendPreferencesBody(prefs),
      }),
      signal: AbortSignal.timeout(RECOMMEND_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false };
    const recommendation = (await res.json()) as Record<string, any>;
    if (!recommendation || typeof recommendation !== "object") return { ok: false };
    return { ok: true, recommendation };
  } catch {
    return { ok: false };
  }
}

function inferSelectionBasisFromCandidate(cand: Record<string, unknown>): HolidaySelectionBasis | null {
  const explicit = normalizeSelectionBasis(
    cand.selectionBasis ??
      cand.selection_basis ??
      (cand.adaptationPlan as Record<string, unknown> | undefined)?.selectionBasis ??
      (cand.adaptationPlan as Record<string, unknown> | undefined)?.selection_basis,
  );
  if (explicit) return explicit;
  const sourceKind = String(((cand.sourceRef ?? {}) as Record<string, unknown>).kind ?? "");
  if (isUuid(cand.sourceItemId) || sourceKind === "lms_due") return "lms_due";
  if (sourceKind === "maintenance" || String(cand.activityType ?? "") === "game") return "maintenance";
  if (sourceKind === "unmastered_objective" || String(cand.activityType ?? "") === "review") {
    return "unmastered_review";
  }
  if (sourceKind === "upcoming_unit") {
    return isUuid(cand.objectiveId) || isUuid(cand.versionId) ? "teacher_syllabus" : "skill_graph";
  }
  return null;
}

function canonicalOrLowerSubject(raw: unknown): string {
  const s = String(raw ?? "").trim();
  return canonicalizeSubject(s) ?? s.toLowerCase();
}

/**
 * FAM-HOL (§19): resolve client-submitted day schedules strictly against the
 * server's fresh deterministic `brain-svc` recommendation.
 *
 * Client inputs may ONLY choose:
 *   - day date & order (`plannedDate`, `orderIndex`)
 *   - `minutes` (already bounded to `1..cap` and per-day `<= cap`)
 *   - `optional` (never allowed to demote provider-due `lms_due` items)
 *   - item omissions / rest days
 *
 * Every instructional and provenance field (`subject`, `activityType`,
 * `objectiveId`, `objectiveText`, `whySelected`, `adaptationExpected`,
 * `sourceRef`, `selectionBasis`, `versionId`, `unitId`, `standardCodes`,
 * `sourceItemId`) comes exclusively from the server recommendation.
 */
export function resolveClientDaysAgainstRecommendation(
  clientDays: Array<Record<string, unknown>>,
  recommendedDays: Array<Record<string, unknown>>,
):
  | { ok: true; days: Array<Record<string, unknown>>; totalMinutes: number }
  | { ok: false; code: string; message: string } {
  const pool: Array<Record<string, unknown>> = [];
  for (const rDay of recommendedDays) {
    const acts = Array.isArray(rDay?.activities) ? (rDay.activities as Array<Record<string, unknown>>) : [];
    for (const act of acts) {
      if (act && typeof act === "object") pool.push(act);
    }
  }
  const used = new Set<number>();

  const pickCandidate = (raw: Record<string, unknown>): Record<string, unknown> | null => {
    const findIdx = (pred: (c: Record<string, unknown>) => boolean): number => {
      for (let i = 0; i < pool.length; i += 1) {
        if (!used.has(i) && pred(pool[i])) return i;
      }
      for (let i = 0; i < pool.length; i += 1) {
        if (pred(pool[i])) return i;
      }
      return -1;
    };

    if (raw.sourceItemId !== undefined && raw.sourceItemId !== null) {
      if (!isUuid(raw.sourceItemId)) return null;
      const idx = findIdx((c) => String(c.sourceItemId ?? "") === String(raw.sourceItemId));
      if (idx < 0) return null;
      used.add(idx);
      return pool[idx];
    }

    if (raw.objectiveId !== undefined && raw.objectiveId !== null) {
      if (!isUuid(raw.objectiveId)) return null;
      const idx = findIdx((c) => {
        if (String(c.objectiveId ?? "") === String(raw.objectiveId)) return true;
        return Array.isArray(c.objectiveIds) && c.objectiveIds.map(String).includes(String(raw.objectiveId));
      });
      if (idx < 0) return null;
      used.add(idx);
      return pool[idx];
    }

    const wantSubj = canonicalOrLowerSubject(raw.subject);
    const wantType = String(raw.activityType ?? "");
    let idx = findIdx(
      (c) => canonicalOrLowerSubject(c.subject) === wantSubj && String(c.activityType ?? "") === wantType,
    );
    if (idx < 0) {
      idx = findIdx((c) => canonicalOrLowerSubject(c.subject) === wantSubj);
    }
    if (idx < 0) return null;
    used.add(idx);
    return pool[idx];
  };

  const outDays: Array<Record<string, unknown>> = [];
  let totalMinutes = 0;

  for (const cDay of clientDays) {
    const date = String(cDay.date);
    const kind = String(cDay.kind ?? "activity");
    const rawActs = Array.isArray(cDay.activities) ? (cDay.activities as Array<Record<string, unknown>>) : [];
    if (rawActs.length === 0) {
      outDays.push({ date, kind, activities: [] });
      continue;
    }
    const resolvedActs: Array<Record<string, unknown>> = [];
    for (const raw of rawActs) {
      const cand = pickCandidate(raw);
      if (!cand) {
        return {
          ok: false,
          code: "unverified_activity",
          message: `Activity on ${date} is not part of the server recommendation for this break`,
        };
      }
      const basis = inferSelectionBasisFromCandidate(cand);
      const isProviderRequired = isUuid(cand.sourceItemId) || basis === "lms_due";
      const minutes = Number.parseInt(String(raw.minutes ?? cand.minutes ?? 15), 10);
      const optional = isProviderRequired
        ? false
        : typeof raw.optional === "boolean"
          ? raw.optional
          : cand.optional !== false;
      totalMinutes += minutes;
      resolvedActs.push({
        subject: cand.subject,
        activityType: cand.activityType,
        minutes,
        versionId: cand.versionId ?? null,
        unitId: cand.unitId ?? null,
        objectiveId: cand.objectiveId ?? null,
        objectiveIds: cand.objectiveIds ?? undefined,
        standardCodes: cand.standardCodes ?? [],
        sourceItemId: cand.sourceItemId ?? null,
        priority: cand.priority ?? 0,
        optional,
        adaptationExpected: cand.adaptationExpected ?? "",
        objectiveText: cand.objectiveText ?? cand.title ?? "",
        whySelected: cand.whySelected ?? cand.why ?? "",
        sourceRef: cand.sourceRef ?? { kind: "maintenance", label: String(cand.subject ?? "") },
        selectionBasis: basis,
      });
    }
    outDays.push({ date, kind: "activity", activities: resolvedActs });
  }

  return { ok: true, days: outDays, totalMinutes };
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
  activityCount: number;
}

export function validateDaysPayload(
  days: unknown,
  window: { start: string; end: string },
  cap: number,
  opts: {
    overCapCode?: string;
    extraMinutesByDate?: Map<string, number>;
    allowIdentifierOnly?: boolean;
  } = {},
): DayValidationFailure | DayValidationSuccess {
  const overCapCode = opts.overCapCode ?? "day_over_cap";
  if (!Array.isArray(days) || days.length === 0) {
    return { ok: false, code: "days_required", message: "The plan needs at least one day" };
  }
  const seen = new Set<string>();
  let total = 0;
  let activityCount = 0;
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
      const hasIdentifier = Boolean(
        opts.allowIdentifierOnly && (isUuid(raw?.objectiveId) || isUuid(raw?.sourceItemId)),
      );
      if (!hasIdentifier) {
        const subject = String(raw?.subject ?? "").trim();
        if (!subject || subject.length > 64) {
          return { ok: false, code: "invalid_activity", message: `Activity on ${date} needs a subject` };
        }
        const rawType = raw?.activityType;
        if (!opts.allowIdentifierOnly || (rawType !== undefined && String(rawType) !== "")) {
          const activityType = String(rawType ?? "");
          if (!(HOLIDAY_ACTIVITY_TYPES as readonly string[]).includes(activityType)) {
            return {
              ok: false,
              code: "invalid_activity",
              message: `Unknown activity type "${activityType}" on ${date}`,
            };
          }
        }
      } else if (raw?.activityType !== undefined && String(raw.activityType) !== "") {
        const activityType = String(raw.activityType);
        if (!(HOLIDAY_ACTIVITY_TYPES as readonly string[]).includes(activityType)) {
          return {
            ok: false,
            code: "invalid_activity",
            message: `Unknown activity type "${activityType}" on ${date}`,
          };
        }
      }
      if (raw?.minutes !== undefined || !hasIdentifier) {
        const minutes = Number.parseInt(String(raw?.minutes ?? ""), 10);
        if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) {
          return { ok: false, code: "invalid_activity", message: `Activity minutes on ${date} must be 1-240` };
        }
        dayMinutes += minutes;
        total += minutes;
      }
      activityCount += 1;
    }
    if (dayMinutes > cap) {
      return {
        ok: false,
        code: overCapCode,
        message: `Day ${date} plans ${dayMinutes} minutes — the limit for this age is ${cap}`,
      };
    }
  }
  return { ok: true, totalMinutes: total, activityCount };
}

export function itemRowsFromDays(
  planId: string,
  days: Array<Record<string, unknown>>,
  opts: { provenanceSource?: string } = {},
): any[] {
  const provenanceSource = opts.provenanceSource ?? "brain_preview_v2";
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
      const selectionBasis = inferSelectionBasisFromCandidate(raw);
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
        adaptationPlan: {
          adaptationExpected: String(raw.adaptationExpected ?? "").slice(0, 500),
          objectiveText: String(raw.objectiveText ?? "").slice(0, 1000),
          sourceRef: {
            kind: String(sourceRef.kind ?? "maintenance").slice(0, 32),
            label: String(sourceRef.label ?? "").slice(0, 300),
          },
          provenance_source: provenanceSource,
          selection_basis: selectionBasis,
          selectionBasis,
          quarantined: false,
        },
        rationale: String(raw.whySelected ?? "").slice(0, 1000),
        status: "planned",
      });
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Plan + lifecycle assembly (contract HolidayPlan shape, §19)
// ---------------------------------------------------------------------------
function itemToActivity(
  item: any,
  opts: { learnerSelfRead?: boolean } = {},
): Record<string, unknown> {
  const snapshot = (item.adaptationPlan ?? {}) as Record<string, unknown>;
  const sourceRef = (snapshot.sourceRef ?? {}) as Record<string, unknown>;
  const selectionBasis = normalizeSelectionBasis(
    snapshot.selectionBasis ?? snapshot.selection_basis,
  );
  return {
    id: item.id,
    subject: item.subject,
    tutor: tutorForSubject(item.subject),
    objectiveId: Array.isArray(item.objectiveIds) && item.objectiveIds.length > 0 ? item.objectiveIds[0] : null,
    objectiveText: String(snapshot.objectiveText ?? ""),
    activityType: item.activityType,
    minutes: item.minutes,
    whySelected: opts.learnerSelfRead
      ? HOLIDAY_PLAN_LEARNER_WHY_SELECTED
      : (item.rationale ?? ""),
    adaptationExpected: String(snapshot.adaptationExpected ?? ""),
    optional: item.requiredOrOptional !== "required",
    status: item.status,
    completedAt: item.completedAt ? new Date(item.completedAt).toISOString() : null,
    movedFromDate: item.movedFromDate ?? null,
    sourceRef: {
      kind: String(sourceRef.kind ?? (item.sourceItemId ? "lms_due" : "maintenance")),
      label: String(sourceRef.label ?? item.subject),
    },
    selectionBasis,
  };
}

export async function buildLifecyclesForPlans(
  db: any,
  plans: any[],
): Promise<Map<string, HolidayPlanLifecycle>> {
  const out = new Map<string, HolidayPlanLifecycle>();
  if (plans.length === 0) return out;
  const planIds = plans.map((p) => String(p.id));

  let events: any[] = [];
  let supersededSet = new Set<string>();
  try {
    events = await db
      .select()
      .from(holidayLearningProgressEvents)
      .where(
        and(
          inArray(holidayLearningProgressEvents.planId, planIds),
          inArray(holidayLearningProgressEvents.eventType, [
            "plan_activated",
            "plan_replanned",
            "plan_ended",
          ]),
        ),
      )
      .orderBy(asc(holidayLearningProgressEvents.createdAt));

    const endedPlanIds = plans.filter((p) => p.status === "ENDED").map((p) => String(p.id));
    if (endedPlanIds.length > 0) {
      const children = await db
        .select({ supersedesPlanId: holidayLearningPlans.supersedesPlanId })
        .from(holidayLearningPlans)
        .where(inArray(holidayLearningPlans.supersedesPlanId, endedPlanIds));
      supersededSet = new Set(
        children.map((c: any) => String(c.supersedesPlanId ?? "")).filter(Boolean),
      );
    }
  } catch {
    events = [];
  }

  const eventsByPlan = new Map<string, any[]>();
  for (const ev of events) {
    const pid = String(ev.planId);
    if (!eventsByPlan.has(pid)) eventsByPlan.set(pid, []);
    eventsByPlan.get(pid)!.push(ev);
  }

  for (const plan of plans) {
    const pid = String(plan.id);
    const planEvents = eventsByPlan.get(pid) ?? [];
    const snapshot = (plan.sourceSnapshot ?? {}) as Record<string, unknown>;
    const proposed = snapshot.proposedBy === "system";

    let activation: HolidayPlanLifecycle["activation"] = null;
    if (plan.activatedAt) {
      const at = new Date(plan.activatedAt).toISOString();
      const replannedEv = planEvents.find((e) => e.eventType === "plan_replanned");
      const firstActivatedEv = planEvents.find((e) => e.eventType === "plan_activated");
      let by: HolidayActivationActor = "parent";
      let basis: HolidayActivationBasis = "parent_started";

      if (plan.supersedesPlanId || replannedEv) {
        by = "parent";
        basis = "replanned";
      } else if (firstActivatedEv) {
        const p = (firstActivatedEv.payload ?? {}) as Record<string, unknown>;
        const sys =
          p.actor === "system" ||
          p.activatedBy === "system" ||
          p.actorId === "system";
        if (sys) {
          by = "system";
          basis =
            p.approvalBasis === "parent_approved" ||
            p.activationBasis === "parent_approved" ||
            Boolean(plan.parentApprovedAt)
              ? "parent_approved"
              : "automatic";
        } else {
          by = "parent";
          basis = p.activationBasis === "replanned" ? "replanned" : "parent_started";
        }
      } else if (proposed && !plan.parentApprovedAt) {
        by = "system";
        basis = "automatic";
      } else if (proposed && snapshot.activatedBy === "system") {
        by = "system";
        basis = "parent_approved";
      }

      activation = { at, by, basis };
    }

    const pausedAt =
      plan.status === "PAUSED" && plan.pausedAt
        ? new Date(plan.pausedAt).toISOString()
        : null;

    let endedAt: string | null = null;
    let endReason: HolidayPlanEndReason | null = null;
    if (plan.status === "ENDED") {
      const endedEvents = planEvents.filter((e) => e.eventType === "plan_ended");
      const lastEnded = endedEvents.length > 0 ? endedEvents[endedEvents.length - 1] : null;
      endedAt = plan.completedAt
        ? new Date(plan.completedAt).toISOString()
        : lastEnded?.createdAt
          ? new Date(lastEnded.createdAt).toISOString()
          : null;
      const rawReason = String((lastEnded?.payload as Record<string, unknown> | undefined)?.reason ?? "");
      const rawVia = String((lastEnded?.payload as Record<string, unknown> | undefined)?.via ?? "");
      if ((HOLIDAY_PLAN_END_REASONS as readonly string[]).includes(rawReason)) {
        endReason = rawReason as HolidayPlanEndReason;
      } else if (rawReason === "preference_disabled" || rawVia === "holiday_learning_off") {
        endReason = "declined";
      } else if (supersededSet.has(pid)) {
        endReason = "replanned";
      } else if (proposed && !plan.activatedAt && !plan.parentApprovedAt) {
        endReason = "declined";
      } else if (plan.activatedAt) {
        endReason = "break_over";
      } else {
        endReason = "archived";
      }
    }

    out.set(pid, { activation, pausedAt, endedAt, endReason });
  }

  return out;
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

async function assemblePlan(
  db: any,
  plan: any,
  prefsRow: any,
  opts: { learnerSelfRead?: boolean; lifecycle?: HolidayPlanLifecycle } = {},
): Promise<Record<string, unknown>> {
  const rawItems = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, plan.id))
    .orderBy(asc(holidayLearningPlanItems.plannedDate), asc(holidayLearningPlanItems.orderIndex));

  // FAM-HOL (§19/0419): quarantined legacy items are withheld from learner
  // self-reads completely and withheld from planned delivery on adult reads
  // (preserving completed/skipped historical evidence on adult views).
  const items = rawItems.filter((item: any) => {
    if (!isItemQuarantined(item)) return true;
    if (opts.learnerSelfRead) return false;
    return item.status === "completed" || item.status === "skipped";
  });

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
    days.push({
      date,
      kind,
      activities: dayItems.map((item) => itemToActivity(item, { learnerSelfRead: opts.learnerSelfRead })),
    });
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
  const lifecycle =
    opts.lifecycle ??
    (await buildLifecyclesForPlans(db, [plan])).get(String(plan.id)) ?? {
      activation: null,
      pausedAt: null,
      endedAt: null,
      endReason: null,
    };

  return {
    id: plan.id,
    learnerId: plan.learnerId,
    breakRef: await loadBreakRef(db, plan),
    status: plan.status,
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
    lifecycle,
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

/**
 * Server-only helper for `revise_holiday_plan_draft` (Planning Assistant):
 * replaces a DRAFT plan's items with a fresh server-verified recommendation,
 * keeping public `PATCH` strictly existing-activity-IDs-only (§19).
 */
export async function replaceHolidayPlanDraftFromServerPreview(
  db: any,
  args: {
    learnerId: string;
    planId: string;
    expectedVersion: number;
    actorId: string;
    actorRole: string;
    preview: Record<string, unknown>;
  },
): Promise<
  | { ok: true; plan: Record<string, unknown> }
  | { ok: false; status: number; code: string; error: string }
> {
  const [learner] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, args.learnerId))
    .limit(1);
  if (!learner) return { ok: false, status: 404, code: "learner_not_found", error: "Learner not found" };
  if (!(await isFamilyTenantFlagEnabled(db, learner.tenantId ?? null, "holidayPlans"))) {
    return { ok: false, status: 409, code: "feature_disabled", error: "feature_disabled" };
  }
  const [plan] = await db
    .select()
    .from(holidayLearningPlans)
    .where(and(eq(holidayLearningPlans.id, args.planId), eq(holidayLearningPlans.learnerId, args.learnerId)));
  if (!plan) return { ok: false, status: 404, code: "plan_not_found", error: "Plan not found" };
  if (plan.status !== "DRAFT") {
    return { ok: false, status: 409, code: "not_draft", error: `A ${plan.status} plan cannot be edited — replan instead` };
  }
  if (plan.planVersion !== args.expectedVersion) {
    return { ok: false, status: 409, code: "version_conflict", error: "The plan changed since you loaded it — reload and retry" };
  }
  const cap = workloadCapForGrade(learner.gradeLevel);
  const previewDays = Array.isArray(args.preview.days)
    ? (args.preview.days as Array<Record<string, unknown>>)
    : [];
  const verdict = validateDaysPayload(
    previewDays,
    { start: String(plan.startDate), end: String(plan.endDate) },
    cap,
  );
  if (!verdict.ok) {
    return { ok: false, status: 422, code: verdict.code, error: verdict.message };
  }

  let authoritativeDays = previewDays;
  let totalMinutes = verdict.totalMinutes;
  if (verdict.activityCount > 0 && plan.breakId) {
    const [prefsRow] = await db
      .select()
      .from(holidayLearningPreferences)
      .where(eq(holidayLearningPreferences.learnerId, args.learnerId));
    const prefs = sanitizePreferences(prefsRow ? preferencesToContract(prefsRow) : {});
    const rec = await fetchBrainHolidayRecommendation(args.learnerId, String(plan.breakId), prefs);
    if (!rec.ok) {
      return {
        ok: false,
        status: 503,
        code: "recommendation_unavailable",
        error: "The plan recommendation service is unavailable — try again shortly.",
      };
    }
    const resolved = resolveClientDaysAgainstRecommendation(
      previewDays,
      Array.isArray(rec.recommendation.days) ? rec.recommendation.days : [],
    );
    if (!resolved.ok) {
      return { ok: false, status: 422, code: resolved.code, error: resolved.message };
    }
    authoritativeDays = resolved.days;
    totalMinutes = resolved.totalMinutes;
  }

  const newVersion = plan.planVersion + 1;
  await db.transaction(async (tx: any) => {
    await tx.delete(holidayLearningPlanItems).where(eq(holidayLearningPlanItems.planId, plan.id));
    const rows = itemRowsFromDays(plan.id, authoritativeDays, {
      provenanceSource: verdict.activityCount > 0 ? "brain_preview_v2" : "rest_only",
    });
    if (rows.length > 0) await tx.insert(holidayLearningPlanItems).values(rows);
    await tx
      .update(holidayLearningPlans)
      .set({ planVersion: newVersion, totalMinutes, updatedAt: new Date() })
      .where(eq(holidayLearningPlans.id, plan.id));
    await tx
      .insert(holidayLearningProgressEvents)
      .values({
        tenantId: plan.tenantId ?? null,
        planId: plan.id,
        itemId: null,
        learnerId: plan.learnerId,
        eventType: "plan_edited",
        payload: { actorId: args.actorId, version: newVersion, via: "planning_assistant_preview" },
        idempotencyKey: `holiday-plan-edited|${plan.id}|v${newVersion}`,
      })
      .onConflictDoNothing({ target: holidayLearningProgressEvents.idempotencyKey });
  });

  const [updated] = await db
    .select()
    .from(holidayLearningPlans)
    .where(eq(holidayLearningPlans.id, plan.id));
  const [prefsRow] = await db
    .select()
    .from(holidayLearningPreferences)
    .where(eq(holidayLearningPreferences.learnerId, args.learnerId));
  return {
    ok: true,
    plan: {
      ...(await assemblePlan(db, updated, prefsRow ?? null, { learnerSelfRead: false })),
      readOnly: false,
    },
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
    learnerSelfRead: boolean;
  }

  /**
   * Authenticate + decide the learner READ canonically + enforce kill switch
   * and per-tenant `holidayPlans` (`district_settings.feature_overrides`)
   * without creating any learner-existence oracle.
   */
  async function readContext(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<Ctx | null> {
    if (isFamilyFlagKilled("holidayPlans")) {
      reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
      return null;
    }
    if (
      !request.headers.authorization &&
      !resolveEnterpriseFlags(process.env as Record<string, string | undefined>).holidayPlans
    ) {
      reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
      return null;
    }
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) {
      if (!(await isFamilyTenantFlagEnabled(db, claims.tenantId ?? null, "holidayPlans"))) {
        reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
        return null;
      }
      reply.code(400).send({ error: "Invalid learner id" });
      return null;
    }
    const decision = await authorizeLearnerRead(db, claims, learnerId, HOLIDAY_PLAN_READ);
    if (!decision.allow) {
      if (decision.reason === "authorization_unavailable") {
        sendLearnerReadDenied(reply, decision);
        return null;
      }
      if (!(await isFamilyTenantFlagEnabled(db, claims.tenantId ?? null, "holidayPlans"))) {
        reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
        return null;
      }
      sendLearnerReadDenied(reply, decision);
      return null;
    }
    const [learner] = await runScoped(db, claims, (tx) =>
      tx.select().from(learners).where(eq(learners.id, learnerId)).limit(1),
    );
    if (!learner) {
      if (!(await isFamilyTenantFlagEnabled(db, claims.tenantId ?? null, "holidayPlans"))) {
        reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
        return null;
      }
      if (decision.via === "platform_admin") {
        reply.code(404).send({ error: "Learner not found" });
      } else {
        sendLearnerReadDenied(reply, { allow: false, reason: "no_relationship" });
      }
      return null;
    }
    if (!(await isFamilyTenantFlagEnabled(db, learner.tenantId ?? claims.tenantId ?? null, "holidayPlans"))) {
      reply.code(409).send({ error: "feature_disabled", feature: "holidayPlans" });
      return null;
    }
    const owns =
      decision.via === "owner" &&
      (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId));
    const learnerSelfRead =
      decision.via === "self" || String(claims.role ?? "").toUpperCase() === "LEARNER";
    return { claims, learner, owns, learnerSelfRead };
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
      const lifecycles = await buildLifecyclesForPlans(db, plans);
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
          lifecycle: lifecycles.get(String(p.id)) ?? {
            activation: null,
            pausedAt: null,
            endedAt: null,
            endReason: null,
          },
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
      const plan_ = await assemblePlan(db, plan, await prefsFor(learnerId), {
        learnerSelfRead: ctx.learnerSelfRead,
      });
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

      const rec = await fetchBrainHolidayRecommendation(learnerId, String(brk.id), prefs);
      if (!rec.ok) {
        // Preferences stay saved — the parent retries without re-entering
        // anything. Never a faked recommendation.
        return reply.code(503).send({
          error: "The plan recommendation service is unavailable — your preferences are saved, try again shortly.",
          code: "recommendation_unavailable",
          retryable: true,
        });
      }
      const recommendation = rec.recommendation;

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

  // ── Create DRAFT (FAM-HOL §19: server-authoritative recommendation) ───────
  app.post(
    "/api/family/learners/:learnerId/holiday-plans",
    { schema: holidaySchema("createHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans", { params: learnerParams, body: passthroughObject }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId } = request.params as { learnerId: string };
      const body = (request.body ?? {}) as {
        breakId?: string;
        mode?: unknown;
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
      const isRestOnlyMode =
        body.mode === "rest_only" || body.provenance?.periodGoal === "rest_only";
      const submittedDays =
        body.days === undefined && isRestOnlyMode
          ? dateRange(String(brk.startDate), String(brk.endDate)).map((date) => ({
              date,
              kind: "rest",
              activities: [],
            }))
          : body.days;

      let clientVerdict: DayValidationSuccess | null = null;
      if (submittedDays !== undefined) {
        const verdict = validateDaysPayload(
          submittedDays,
          { start: String(brk.startDate), end: String(brk.endDate) },
          cap,
          { allowIdentifierOnly: true },
        );
        if (!verdict.ok) {
          return reply.code(422).send({ error: verdict.message, code: verdict.code });
        }
        clientVerdict = verdict;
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

      let authoritativeDays: Array<Record<string, unknown>>;
      let totalMinutes = 0;
      let serverProvenance: { recommendationInputs?: unknown; generatedAt?: unknown } | null = null;
      let serverWorkloadWarning: { reason?: unknown } | null = null;
      let serverPolicyVersion: string | null = null;
      let provenanceSource = "rest_only";

      if (clientVerdict && clientVerdict.activityCount === 0) {
        // Zero-activity (rest_only) plan: legal without calling brain-svc.
        authoritativeDays = submittedDays as Array<Record<string, unknown>>;
        totalMinutes = 0;
      } else {
        const prefsRow = await prefsFor(learnerId);
        const effectivePrefs = sanitizePreferences(
          body.preferences !== undefined
            ? body.preferences
            : prefsRow
              ? preferencesToContract(prefsRow)
              : {},
        );
        const rec = await fetchBrainHolidayRecommendation(learnerId, String(brk.id), effectivePrefs);
        if (!rec.ok) {
          return reply.code(503).send({
            error: "The plan recommendation service is unavailable — try again shortly.",
            code: "recommendation_unavailable",
            retryable: true,
          });
        }
        const recDays = Array.isArray(rec.recommendation.days)
          ? (rec.recommendation.days as Array<Record<string, unknown>>)
          : [];
        if (submittedDays !== undefined) {
          const resolved = resolveClientDaysAgainstRecommendation(
            submittedDays as Array<Record<string, unknown>>,
            recDays,
          );
          if (!resolved.ok) {
            return reply.code(422).send({ error: resolved.message, code: resolved.code });
          }
          authoritativeDays = resolved.days;
        } else {
          const resolved = resolveClientDaysAgainstRecommendation(recDays, recDays);
          if (!resolved.ok) {
            return reply.code(422).send({ error: resolved.message, code: resolved.code });
          }
          authoritativeDays = resolved.days;
        }
        const authVerdict = validateDaysPayload(
          authoritativeDays,
          { start: String(brk.startDate), end: String(brk.endDate) },
          cap,
        );
        if (!authVerdict.ok) {
          return reply.code(422).send({ error: authVerdict.message, code: authVerdict.code });
        }
        totalMinutes = authVerdict.totalMinutes;
        serverProvenance =
          rec.recommendation.provenance && typeof rec.recommendation.provenance === "object"
            ? (rec.recommendation.provenance as { recommendationInputs?: unknown; generatedAt?: unknown })
            : null;
        serverWorkloadWarning =
          rec.recommendation.workloadWarning && typeof rec.recommendation.workloadWarning === "object"
            ? (rec.recommendation.workloadWarning as { reason?: unknown })
            : null;
        serverPolicyVersion = rec.recommendation.generationPolicyVersion
          ? String(rec.recommendation.generationPolicyVersion).slice(0, 64)
          : null;
        provenanceSource = "brain_preview_v2";
      }

      const snapshot = {
        recommendationInputs: strArray(
          serverProvenance?.recommendationInputs ?? body.provenance?.recommendationInputs,
          32,
          120,
        ),
        generatedAt: serverProvenance?.generatedAt
          ? String(serverProvenance.generatedAt).slice(0, 40)
          : body.provenance?.generatedAt
            ? String(body.provenance.generatedAt).slice(0, 40)
            : null,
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
        ...(serverWorkloadWarning?.reason
          ? { workloadWarning: { reason: String(serverWorkloadWarning.reason).slice(0, 300) } }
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
              generationPolicyVersion:
                serverPolicyVersion ??
                (body.generationPolicyVersion
                  ? String(body.generationPolicyVersion).slice(0, 64)
                  : null),
              sourceSnapshot: snapshot,
              totalMinutes,
              rationale: body.rationale ? String(body.rationale).slice(0, 2000) : null,
            })
            .returning();
          const rows = itemRowsFromDays(created.id, authoritativeDays, { provenanceSource });
          if (rows.length > 0) await tx.insert(holidayLearningPlanItems).values(rows);
          await writeProgressEvent(tx, {
            plan: created,
            eventType: "plan_drafted",
            idempotencyKey: `holiday-plan-drafted|${created.id}`,
            payload: { actorId: ctx.claims.sub, breakId: brk.id, totalMinutes },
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
        details: { breakId: brk.id, totalMinutes, version: 1 },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      const assembled = await assemblePlan(db, plan, await prefsFor(learnerId));
      return reply.code(201).send({ ...assembled, readOnly: false });
    },
  );

  // ── Edit DRAFT (FAM-HOL §19: existing item IDs only; server-authored fields preserved)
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
      if (!Array.isArray(body.days) || body.days.length === 0) {
        return reply.code(422).send({ error: "The plan needs at least one day", code: "days_required" });
      }

      const storedItems = await db
        .select()
        .from(holidayLearningPlanItems)
        .where(eq(holidayLearningPlanItems.planId, plan.id));
      const storedById = new Map<string, any>();
      for (const item of storedItems) {
        if (!isItemQuarantined(item)) {
          storedById.set(String(item.id), item);
        }
      }

      const cap = workloadCapForGrade(ctx.learner.gradeLevel);
      const startBound = String(plan.startDate);
      const endBound = String(plan.endDate);
      const seenDates = new Set<string>();
      const seenActivityIds = new Set<string>();
      const itemMutations: Array<{
        id: string;
        plannedDate: string;
        orderIndex: number;
        minutes: number;
        requiredOrOptional: "required" | "optional";
      }> = [];
      let totalMinutes = 0;

      for (const day of body.days as Array<Record<string, unknown>>) {
        const date = String(day?.date ?? "");
        if (!ISO_DATE.test(date)) {
          return reply.code(422).send({ error: "Every day needs a YYYY-MM-DD date", code: "invalid_day_date" });
        }
        if (date < startBound || date > endBound) {
          return reply.code(422).send({ error: `Day ${date} is outside the break window`, code: "day_outside_break" });
        }
        if (seenDates.has(date)) {
          return reply.code(422).send({ error: `Day ${date} appears twice`, code: "duplicate_day" });
        }
        seenDates.add(date);
        const kind = String(day?.kind ?? "activity");
        if (!(HOLIDAY_DAY_KINDS as readonly string[]).includes(kind)) {
          return reply.code(422).send({ error: `Unknown day kind "${kind}"`, code: "invalid_day_kind" });
        }
        const activities = Array.isArray(day?.activities) ? (day.activities as Array<Record<string, unknown>>) : [];
        if (kind !== "activity" && activities.length > 0) {
          return reply.code(422).send({
            error: `A ${kind} day cannot carry activities (${date})`,
            code: "activities_on_rest_day",
          });
        }
        let dayMinutes = 0;
        for (let idx = 0; idx < activities.length; idx += 1) {
          const raw = activities[idx];
          const actId = raw?.id;
          if (!isUuid(actId)) {
            return reply.code(422).send({
              error: `Activity on ${date} must reference an existing activity id`,
              code: "invalid_activity",
            });
          }
          const activityId = String(actId);
          const stored = storedById.get(activityId);
          if (!stored) {
            return reply.code(422).send({
              error: `Activity ${activityId} is not part of this plan`,
              code: "unknown_activity",
              activityId,
            });
          }
          if (seenActivityIds.has(activityId)) {
            return reply.code(422).send({
              error: `Activity ${activityId} appears more than once`,
              code: "duplicate_activity",
              activityId,
            });
          }
          seenActivityIds.add(activityId);

          const minutes =
            raw.minutes !== undefined
              ? Number.parseInt(String(raw.minutes), 10)
              : Number(stored.minutes) || 15;
          if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) {
            return reply.code(422).send({
              error: `Activity minutes on ${date} must be 1-240`,
              code: "invalid_activity",
            });
          }
          const isProviderRequired = Boolean(stored.sourceItemId);
          const requiredOrOptional: "required" | "optional" = isProviderRequired
            ? "required"
            : typeof raw.optional === "boolean"
              ? raw.optional
                ? "optional"
                : "required"
              : stored.requiredOrOptional === "required"
                ? "required"
                : "optional";

          dayMinutes += minutes;
          totalMinutes += minutes;
          itemMutations.push({
            id: activityId,
            plannedDate: date,
            orderIndex: idx,
            minutes,
            requiredOrOptional,
          });
        }
        if (dayMinutes > cap) {
          return reply.code(422).send({
            error: `Day ${date} plans ${dayMinutes} minutes — the limit for this age is ${cap}`,
            code: "day_over_cap",
          });
        }
      }

      if (body.preferences !== undefined) {
        await upsertPreferences(db, {
          learnerId,
          tenantId: ctx.learner.tenantId ?? null,
          parentId: ctx.claims.sub,
          timezone: String(plan.timezone ?? "America/Chicago"),
          prefs: sanitizePreferences(body.preferences),
        });
      }

      const removedIds = [...storedById.keys()].filter((id) => !seenActivityIds.has(id));
      const newVersion = plan.planVersion + 1;
      await db.transaction(async (tx: any) => {
        if (removedIds.length > 0) {
          await tx
            .delete(holidayLearningPlanItems)
            .where(
              and(
                eq(holidayLearningPlanItems.planId, plan.id),
                inArray(holidayLearningPlanItems.id, removedIds),
              ),
            );
        }
        for (const mut of itemMutations) {
          await tx
            .update(holidayLearningPlanItems)
            .set({
              plannedDate: mut.plannedDate,
              orderIndex: mut.orderIndex,
              minutes: mut.minutes,
              requiredOrOptional: mut.requiredOrOptional,
              updatedAt: new Date(),
            })
            .where(eq(holidayLearningPlanItems.id, mut.id));
        }
        await tx
          .update(holidayLearningPlans)
          .set({ planVersion: newVersion, totalMinutes, updatedAt: new Date() })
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
        details: { version: newVersion, totalMinutes },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      const updated = await loadPlan(learnerId, planId);
      const assembled = await assemblePlan(db, updated, await prefsFor(learnerId));
      return { ...assembled, readOnly: false };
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
      if (!item || isItemQuarantined(item)) return reply.code(404).send({ error: "Item not found" });
      if (String(item.plannedDate) === toDate) {
        return reply.code(200).send({ moved: false, planVersion: plan.planVersion, toDate });
      }
      const siblings = await db
        .select()
        .from(holidayLearningPlanItems)
        .where(eq(holidayLearningPlanItems.planId, plan.id));
      const targetMinutes = siblings
        .filter((s: any) => !isItemQuarantined(s) && String(s.plannedDate) === toDate && s.id !== itemId)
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
      }, "HOLIDAY_PLAN_ACTIVATED", {
        activatedBy: "parent",
        activationBasis: "parent_started",
      });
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

  // ── Replan: NEW plan row; server-authoritative future days; completed history preserved
  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/replan",
    { schema: holidaySchema("replanHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/replan", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      const ctx = await ownerContext(request, reply);
      if (!ctx) return;
      const { learnerId, planId } = request.params as { learnerId: string; planId: string };
      if (!isUuid(planId)) return reply.code(400).send({ error: "Invalid plan id" });
      const body = (request.body ?? {}) as {
        reason?: unknown;
        days?: unknown;
        preferences?: unknown;
        expectedVersion?: unknown;
      };
      const plan = await loadPlan(learnerId, planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
      if (!["ACTIVE", "PAUSED"].includes(plan.status)) {
        return reply.code(409).send({
          error: `Only an active or paused plan can be replanned (this one is ${plan.status})`,
          code: "not_replannable",
        });
      }
      if (body.expectedVersion !== undefined) {
        const expectedVersion = Number.parseInt(String(body.expectedVersion), 10);
        if (!Number.isFinite(expectedVersion)) {
          return reply.code(400).send({ error: "expectedVersion must be an integer" });
        }
        if (expectedVersion !== plan.planVersion) {
          return reply.code(409).send({
            error: "The plan changed since you loaded it — reload and retry",
            code: "version_conflict",
            currentVersion: plan.planVersion,
          });
        }
      }

      const rawFinished = await db
        .select()
        .from(holidayLearningPlanItems)
        .where(
          and(
            eq(holidayLearningPlanItems.planId, plan.id),
            inArray(holidayLearningPlanItems.status, ["completed", "skipped"]),
          ),
        )
        .orderBy(asc(holidayLearningPlanItems.plannedDate), asc(holidayLearningPlanItems.orderIndex));
      const finished = rawFinished.filter((item: any) => !isItemQuarantined(item));
      const finishedMinutesByDate = new Map<string, number>();
      const finishedObjectiveIds = new Set<string>();
      const finishedSourceItemIds = new Set<string>();
      for (const item of finished) {
        const key = String(item.plannedDate);
        finishedMinutesByDate.set(key, (finishedMinutesByDate.get(key) ?? 0) + (item.minutes ?? 0));
        if (Array.isArray(item.objectiveIds)) {
          for (const oid of item.objectiveIds) {
            if (oid) finishedObjectiveIds.add(String(oid));
          }
        }
        if (item.sourceItemId) finishedSourceItemIds.add(String(item.sourceItemId));
      }

      const cap = workloadCapForGrade(ctx.learner.gradeLevel);
      let clientVerdict: DayValidationSuccess | null = null;
      if (body.days !== undefined) {
        const verdict = validateDaysPayload(
          body.days,
          { start: String(plan.startDate), end: String(plan.endDate) },
          cap,
          {
            overCapCode: "day_over_cap",
            extraMinutesByDate: finishedMinutesByDate,
            allowIdentifierOnly: true,
          },
        );
        if (!verdict.ok) return reply.code(422).send({ error: verdict.message, code: verdict.code });
        clientVerdict = verdict;
      }

      if (body.preferences !== undefined) {
        await upsertPreferences(db, {
          learnerId,
          tenantId: ctx.learner.tenantId ?? null,
          parentId: ctx.claims.sub,
          timezone: String(plan.timezone ?? "America/Chicago"),
          prefs: sanitizePreferences(body.preferences),
        });
      }

      let authoritativeDays: Array<Record<string, unknown>>;
      let newPlannedMinutes = 0;
      let provenanceSource = "brain_preview_v2";
      let nextSnapshot = plan.sourceSnapshot;
      let nextPolicyVersion = plan.generationPolicyVersion;

      if (clientVerdict && clientVerdict.activityCount === 0) {
        authoritativeDays = body.days as Array<Record<string, unknown>>;
        newPlannedMinutes = 0;
        provenanceSource = "rest_only";
      } else {
        if (!plan.breakId) {
          return reply.code(503).send({
            error: "The plan recommendation service is unavailable — try again shortly.",
            code: "recommendation_unavailable",
            retryable: true,
          });
        }
        const prefsRow = await prefsFor(learnerId);
        const effectivePrefs = sanitizePreferences(
          body.preferences !== undefined
            ? body.preferences
            : prefsRow
              ? preferencesToContract(prefsRow)
              : {},
        );
        const rec = await fetchBrainHolidayRecommendation(
          learnerId,
          String(plan.breakId),
          effectivePrefs,
        );
        if (!rec.ok) {
          return reply.code(503).send({
            error: "The plan recommendation service is unavailable — try again shortly.",
            code: "recommendation_unavailable",
            retryable: true,
          });
        }
        const recDays = Array.isArray(rec.recommendation.days)
          ? (rec.recommendation.days as Array<Record<string, unknown>>)
          : [];

        if (body.days !== undefined) {
          const resolved = resolveClientDaysAgainstRecommendation(
            body.days as Array<Record<string, unknown>>,
            recDays,
          );
          if (!resolved.ok) {
            return reply.code(422).send({ error: resolved.message, code: resolved.code });
          }
          authoritativeDays = resolved.days;
        } else {
          const todayIso = todayInTimezone(String(plan.timezone ?? "America/Chicago"));
          const minFutureDate =
            todayIso > String(plan.startDate) && todayIso <= String(plan.endDate)
              ? todayIso
              : String(plan.startDate);
          const candidateDays: Array<Record<string, unknown>> = [];
          const span = dateRange(String(plan.startDate), String(plan.endDate));
          const recByDate = new Map<string, Record<string, unknown>>();
          for (const d of recDays) {
            if (d?.date) recByDate.set(String(d.date), d);
          }
          for (const date of span) {
            if (date < minFutureDate) {
              candidateDays.push({ date, kind: "rest", activities: [] });
              continue;
            }
            const rDay = recByDate.get(date);
            const rawActs = Array.isArray(rDay?.activities)
              ? (rDay!.activities as Array<Record<string, unknown>>)
              : [];
            let usedMinutes = finishedMinutesByDate.get(date) ?? 0;
            const fitActs: Array<Record<string, unknown>> = [];
            for (const act of rawActs) {
              if (act.sourceItemId && finishedSourceItemIds.has(String(act.sourceItemId))) continue;
              if (act.objectiveId && finishedObjectiveIds.has(String(act.objectiveId))) continue;
              const mins = Number.parseInt(String(act.minutes ?? 15), 10) || 15;
              if (usedMinutes + mins > cap) continue;
              usedMinutes += mins;
              fitActs.push(act);
            }
            candidateDays.push({
              date,
              kind: fitActs.length > 0 ? "activity" : String(rDay?.kind ?? "rest") === "offline" ? "offline" : "rest",
              activities: fitActs,
            });
          }
          const resolved = resolveClientDaysAgainstRecommendation(candidateDays, recDays);
          if (!resolved.ok) {
            return reply.code(422).send({ error: resolved.message, code: resolved.code });
          }
          authoritativeDays = resolved.days;
        }

        const authVerdict = validateDaysPayload(
          authoritativeDays,
          { start: String(plan.startDate), end: String(plan.endDate) },
          cap,
          { overCapCode: "day_over_cap", extraMinutesByDate: finishedMinutesByDate },
        );
        if (!authVerdict.ok) {
          return reply.code(422).send({ error: authVerdict.message, code: authVerdict.code });
        }
        newPlannedMinutes = authVerdict.totalMinutes;
        const prevSnapshot =
          plan.sourceSnapshot && typeof plan.sourceSnapshot === "object"
            ? (plan.sourceSnapshot as Record<string, unknown>)
            : {};
        const recProv =
          rec.recommendation.provenance && typeof rec.recommendation.provenance === "object"
            ? (rec.recommendation.provenance as Record<string, unknown>)
            : {};
        nextSnapshot = {
          ...prevSnapshot,
          recommendationInputs: strArray(
            recProv.recommendationInputs ?? prevSnapshot.recommendationInputs,
            32,
            120,
          ),
          generatedAt: recProv.generatedAt
            ? String(recProv.generatedAt).slice(0, 40)
            : (prevSnapshot.generatedAt ?? null),
        };
        if (rec.recommendation.generationPolicyVersion) {
          nextPolicyVersion = String(rec.recommendation.generationPolicyVersion).slice(0, 64);
        }
      }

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
          payload: { actorId: ctx.claims.sub, reason: "replanned", endedReason: "replanned" },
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
            generationPolicyVersion: nextPolicyVersion,
            sourceSnapshot: nextSnapshot,
            totalMinutes: newPlannedMinutes + finishedMinutes,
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
        const rows = itemRowsFromDays(next.id, authoritativeDays, { provenanceSource });
        if (rows.length > 0) await tx.insert(holidayLearningPlanItems).values(rows);

        await writeProgressEvent(tx, {
          plan: next,
          eventType: "plan_replanned",
          idempotencyKey: `holiday-plan-replanned|${next.id}`,
          payload: {
            actorId: ctx.claims.sub,
            activatedBy: "parent",
            activationBasis: "replanned",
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
      const assembled = await assemblePlan(db, created, await prefsFor(learnerId));
      return { ...assembled, readOnly: false };
    },
  );

  // ── Archive / Decline: any live status → ENDED (§19 envelope) ────────────
  // BX08 + FAM-HOL (§19): declining a proposal (or archiving an unactivated
  // system proposal) records `reason: "declined"` and returns
  // `{ planId, status: "ENDED", from, idempotent, reason?: "declined" }`.
  async function archiveOrDecline(
    request: FastifyRequest,
    reply: FastifyReply,
    mode: "archive" | "decline",
  ) {
    const ctx = await ownerContext(request, reply);
    if (!ctx) return;
    const { learnerId, planId } = request.params as { learnerId: string; planId: string };
    if (!isUuid(planId)) return reply.code(400).send({ error: "Invalid plan id" });
    const plan = await loadPlan(learnerId, planId);
    if (!plan) return reply.code(404).send({ error: "Plan not found", code: "plan_not_found" });
    if (plan.status === "ENDED") {
      const lc = (await buildLifecyclesForPlans(db, [plan])).get(String(plan.id));
      const wasDeclined = lc?.endReason === "declined" || mode === "decline";
      return {
        planId,
        status: "ENDED",
        from: "ENDED",
        idempotent: true,
        ...(wasDeclined ? { reason: "declined" } : {}),
      };
    }
    const declined = mode === "decline" || (isSystemProposed(plan) && !plan.activatedAt);
    const endReason: HolidayPlanEndReason = declined ? "declined" : "archived";
    if (["ACTIVE", "PAUSED"].includes(plan.status)) {
      const body = (request.body ?? {}) as { expectedVersion?: unknown };
      const expectedVersion = Number.parseInt(String(body.expectedVersion ?? ""), 10);
      const outcome = await transitionHolidayPlan(db, {
        planId,
        tenantId: ctx.learner.tenantId ?? null,
        to: "ENDED",
        actorId: ctx.claims.sub,
        actorRole: ctx.claims.role,
        ...(Number.isFinite(expectedVersion) ? { expectedVersion } : {}),
        details: { reason: endReason },
        requestContext: {
          ip: request.ip ?? null,
          userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
        },
      });
      if (!outcome.ok) return sendTransitionFailure(reply, outcome);
      await emitFamilyAudit({
        db,
        request,
        eventType: "HOLIDAY_PLAN_ARCHIVED",
        tenantId: ctx.learner.tenantId ?? null,
        learnerId,
        resourceId: planId,
        details: {
          from: outcome.from,
          to: outcome.status,
          version: outcome.planVersion,
          idempotent: outcome.idempotent,
          reason: endReason,
        },
        actor: { userId: ctx.claims.sub, role: ctx.claims.role },
      });
      return {
        planId,
        status: "ENDED",
        from: outcome.from,
        idempotent: outcome.idempotent,
        ...(declined ? { reason: "declined" } : {}),
      };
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
        payload: { actorId: ctx.claims.sub, from: plan.status, reason: endReason },
      });
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: "HOLIDAY_PLAN_ARCHIVED",
      tenantId: ctx.learner.tenantId ?? null,
      learnerId,
      resourceId: plan.id,
      details: { from: plan.status, reason: endReason },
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
      return archiveOrDecline(request, reply, "archive");
    },
  );

  app.post(
    "/api/family/learners/:learnerId/holiday-plans/:planId/decline",
    { schema: holidaySchema("declineHolidayPlan", "POST /api/family/learners/:learnerId/holiday-plans/:planId/decline", { params: planParams, body: passthroughObject }) },
    async (request, reply) => {
      return archiveOrDecline(request, reply, "decline");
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
      const [existingItem] = await db
        .select()
        .from(holidayLearningPlanItems)
        .where(
          and(
            eq(holidayLearningPlanItems.id, itemId),
            eq(holidayLearningPlanItems.planId, planId),
          ),
        );
      if (existingItem && isItemQuarantined(existingItem)) {
        return reply.code(404).send({ error: "Item not found", code: "item_not_found" });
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
