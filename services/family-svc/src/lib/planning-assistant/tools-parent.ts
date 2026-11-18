/**
 * Planning Assistant — parent_holiday_learning tools (WS6/WS9/WS10).
 *
 * 11 read + 7 draft-write tools. The learner is pinned on the SESSION row.
 * Deterministic authority stays where it lives: the brain-svc holiday
 * planner selects targets/workload (preview tool), the family-svc holiday
 * routes validate every write (self-injection — auth, break-window,
 * workload caps, version checks, audits all rerun). Approval, activation,
 * and completion marking have NO tool here and never will.
 *
 * Revision tools rebuild the PATCH `days` payload from the RAW item rows
 * (not the assembled read) so curriculum/unit/standard provenance
 * round-trips losslessly; the model supplies only small references
 * (an item id, a date) — never invented content.
 */

import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import {
  curriculumAssignments,
  curriculumVersionUnits,
  holidayLearningPlanItems,
  holidayLearningPlans,
  holidayLearningPreferences,
  planningAssistantProposals,
} from "@aivo/db";
import {
  isItemQuarantined,
  replaceHolidayPlanDraftFromServerPreview,
  workloadCapForGrade,
} from "../../routes/holiday-plans.js";
import { isFamilyTenantFlagEnabled } from "../tenant-flags.js";
import {
  type ArgValidation,
  type PlanningToolContext,
  type PlanningToolDefinition,
  boundJson,
  registerTool,
  selfInject,
} from "./tool-registry.js";
import { sanitizeSourceExcerpt } from "./source-sanitizer.js";

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL || "http://localhost:8010";
const INTEGRATION_SVC_URL = process.env.INTEGRATION_SVC_URL || "http://localhost:3068";
const INTERNAL_SERVICE_TOKEN = internalSenderSecret("INTERNAL_SERVICE_TOKEN");

const OPEN_STATES = [
  "CREATED",
  "COLLECTING_CONTEXT",
  "NEEDS_INPUT",
  "TOOL_RUNNING",
  "PROPOSAL_READY",
  "VALIDATING",
  "READY_FOR_REVIEW",
  "READY_FOR_APPROVAL",
] as const;

const PARENT_ROLES = ["PARENT"] as const;

const noArgs = (args: Record<string, unknown>): ArgValidation =>
  Object.keys(args).length === 0
    ? { ok: true, args: {} }
    : { ok: false, error: "this tool takes no arguments" };

const str = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireLearner(ctx: PlanningToolContext): string {
  const id = ctx.session.learnerId;
  if (!id) throw new Error("session has no learner scope");
  return id;
}

async function isLearnerHolidayPlansEnabled(ctx: PlanningToolContext): Promise<boolean> {
  return isFamilyTenantFlagEnabled(ctx.db, ctx.session.tenantId ?? null, "holidayPlans");
}

async function loadOwnPlanRaw(ctx: PlanningToolContext) {
  const planId = ctx.session.holidayPlanId;
  const learnerId = requireLearner(ctx);
  if (!planId) return null;
  const [plan] = await ctx.db
    .select()
    .from(holidayLearningPlans)
    .where(
      and(eq(holidayLearningPlans.id, planId), eq(holidayLearningPlans.learnerId, learnerId)),
    );
  return plan ?? null;
}

async function loadPlanItems(ctx: PlanningToolContext, planId: string) {
  const rows = await ctx.db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, planId))
    .orderBy(asc(holidayLearningPlanItems.plannedDate), asc(holidayLearningPlanItems.orderIndex));
  return rows.filter((r: any) => !isItemQuarantined(r));
}

/** Rebuild the §19 PATCH `days` payload (existing item IDs + schedule/minutes/optional) from raw rows. */
function rawItemsToDays(items: any[], fallbackDate?: string): Array<Record<string, unknown>> {
  const clean = items.filter((item) => !isItemQuarantined(item));
  if (clean.length === 0 && fallbackDate) {
    return [{ date: fallbackDate, kind: "rest", activities: [] }];
  }
  const byDate = new Map<string, any[]>();
  for (const item of clean) {
    const key = String(item.plannedDate);
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key)!.push(item);
  }
  return [...byDate.entries()].map(([date, dayItems]) => ({
    date,
    kind: "activity",
    activities: dayItems.map((i) => ({
      id: i.id,
      minutes: i.minutes,
      optional: i.requiredOrOptional !== "required",
    })),
  }));
}

function summarizeDays(days: Array<Record<string, unknown>>): Record<string, unknown> {
  const totalItems = days.reduce(
    (n, d) => n + (Array.isArray(d.activities) ? d.activities.length : 0),
    0,
  );
  const totalMinutes = days.reduce(
    (n, d) =>
      n +
      (Array.isArray(d.activities)
        ? d.activities.reduce((m: number, a: any) => m + (Number(a.minutes) || 0), 0)
        : 0),
    0,
  );
  return { dayCount: days.length, totalItems, totalMinutes };
}

// ---------------------------------------------------------------------------
// READ TOOLS (11)
// ---------------------------------------------------------------------------

registerTool({
  name: "get_holiday_plan_eligibility",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "Server-computed eligibility: the verified upcoming break (hierarchy calendar) or the typed reason none exists. The calendar is authoritative — chat never overrides it.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.eligibility_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const learnerId = requireLearner(ctx);
    const res = await selfInject(
      ctx,
      "GET",
      `/api/family/learners/${learnerId}/holiday-plans/eligibility`,
    );
    if (res.status !== 200) return { error: "eligibility_unavailable", status: res.status };
    if (res.body?.upcomingBreak?.breakId) {
      ctx.snapshotPatch.breakId = res.body.upcomingBreak.breakId;
      ctx.snapshotPatch.breakRef = res.body.upcomingBreak;
    }
    return res.body;
  },
});

registerTool({
  name: "get_effective_calendar_breaks",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description: "All verified breaks on the learner's effective calendar (server truth).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.calendar_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const learnerId = requireLearner(ctx);
    try {
      const res = await fetch(
        `${BRAIN_SVC_URL}/api/brain/pacing/${encodeURIComponent(learnerId)}/calendar`,
        {
          headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
          signal: AbortSignal.timeout(6_000),
        },
      );
      if (!res.ok) throw new Error(`calendar responded ${res.status}`);
      const body: any = await res.json();
      const cal = body?.calendar ?? null;
      return cal
        ? {
            calendar: {
              scope: cal.scope ?? null,
              timezone: cal.timezone ?? null,
              breaks: (cal.breaks ?? []).slice(0, 20),
            },
          }
        : { calendar: null };
    } catch {
      return { error: "calendar_unavailable", calendar: null };
    }
  },
});

registerTool({
  name: "get_learner_curriculum_context",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "The learner's current published curriculum per subject (the parent hub's own server-computed truth table).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 10_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.curriculum_read",
  validateArgs: noArgs,
  redact: (r) => boundJson(r, 4_000),
  async handler(ctx) {
    const learnerId = requireLearner(ctx);
    const res = await selfInject(ctx, "GET", `/api/family/learners/${learnerId}/curriculum`);
    if (res.status !== 200) return { error: "curriculum_unavailable", status: res.status };
    const subjects: any[] = Array.isArray(res.body?.subjects) ? res.body.subjects : [];
    return {
      subjects: subjects.slice(0, 12).map((s) => ({
        subject: s.subject ?? null,
        state: s.state ?? s.status ?? null,
        source: s.source ?? null,
      })),
    };
  },
});

async function fetchPlanningSummary(ctx: PlanningToolContext): Promise<Record<string, unknown>> {
  const learnerId = requireLearner(ctx);
  const res = await fetch(
    `${BRAIN_SVC_URL}/api/brain/internal/learners/${encodeURIComponent(learnerId)}/planning-summary`,
    {
      headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
      signal: AbortSignal.timeout(8_000),
    },
  );
  if (!res.ok) throw new Error(`planning summary responded ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

registerTool({
  name: "get_learner_mastery_summary",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "Privacy-safe derived mastery slice (objective ids to maintain/reinforce, prerequisite gaps). Functional labels only — no diagnoses, no raw evidence.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 10_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.mastery_summary_read",
  validateArgs: noArgs,
  redact: (r) => boundJson(r, 4_000),
  async handler(ctx) {
    try {
      const summary = await fetchPlanningSummary(ctx);
      return {
        masteredObjectiveIds: (summary.masteredObjectiveIds as string[])?.slice(0, 40) ?? [],
        reinforcementObjectiveIds:
          (summary.reinforcementObjectiveIds as string[])?.slice(0, 40) ?? [],
        prerequisiteSkillIds: (summary.prerequisiteSkillIds as string[])?.slice(0, 40) ?? [],
        profileRevisionId: summary.profileRevisionId ?? null,
        brainVersion: summary.brainVersion ?? null,
      };
    } catch {
      return { error: "summary_unavailable" };
    }
  },
});

registerTool({
  name: "get_learner_access_summary",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "Privacy-safe presentation/support slice (modality preferences, session minutes, workload sensitivity, approved accommodation labels).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 10_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.access_summary_read",
  validateArgs: noArgs,
  redact: (r) => boundJson(r, 4_000),
  async handler(ctx) {
    try {
      const summary = await fetchPlanningSummary(ctx);
      return {
        modalityPreferences: summary.modalityPreferences ?? [],
        readingDemand: summary.readingDemand ?? null,
        recommendedSessionMinutes: summary.recommendedSessionMinutes ?? null,
        breakSupport: summary.breakSupport ?? null,
        workloadSensitivity: summary.workloadSensitivity ?? null,
        approvedAccommodationLabels:
          (summary.approvedAccommodationLabels as string[])?.slice(0, 20) ?? [],
        profileRevisionId: summary.profileRevisionId ?? null,
      };
    } catch {
      return { error: "summary_unavailable" };
    }
  },
});

registerTool({
  name: "get_approved_due_classwork",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "Approved LMS classwork due inside the break window (read-only; provider assignments are never altered).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.classwork_read",
  validateArgs: noArgs,
  redact: (r) => boundJson(r, 4_000),
  async handler(ctx) {
    const learnerId = requireLearner(ctx);
    try {
      const res = await fetch(
        `${INTEGRATION_SVC_URL}/api/classroom-sync/internal/learners/${encodeURIComponent(learnerId)}/approved-classwork`,
        {
          headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
          signal: AbortSignal.timeout(6_000),
        },
      );
      if (res.status === 404) return { classwork: [] };
      if (!res.ok) throw new Error(`integration responded ${res.status}`);
      const body: any = await res.json();
      return {
        classwork: (Array.isArray(body?.items) ? body.items : []).slice(0, 20).map((i: any) => ({
          id: i.id,
          title: sanitizeSourceExcerpt(String(i.title ?? "")).text.slice(0, 160),
          dueAt: i.dueAt ?? null,
          subject: i.subject ?? null,
        })),
      };
    } catch {
      return { error: "classwork_unavailable", classwork: [] };
    }
  },
});

registerTool({
  name: "get_upcoming_published_unit",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "The next published curriculum unit after the break (authoritative source only; absent = no preview content).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.upcoming_unit_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const learnerId = requireLearner(ctx);
    const today = new Date().toISOString().slice(0, 10);
    const assignments = await ctx.db
      .select({ versionId: curriculumAssignments.curriculumVersionId })
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.scopeType, "LEARNER"),
          eq(curriculumAssignments.scopeId, learnerId),
          eq(curriculumAssignments.status, "active"),
        ),
      )
      .limit(5);
    if (assignments.length === 0) return { upcomingUnit: null, reason: "no_published_assignment" };
    const versionIds = assignments.map((a: any) => a.versionId).filter(Boolean);
    if (versionIds.length === 0) return { upcomingUnit: null, reason: "no_published_assignment" };
    const [unit] = await ctx.db
      .select()
      .from(curriculumVersionUnits)
      .where(
        and(
          inArray(curriculumVersionUnits.versionId, versionIds),
          gte(curriculumVersionUnits.pacingStart, today),
        ),
      )
      .orderBy(asc(curriculumVersionUnits.pacingStart))
      .limit(1);
    return unit
      ? {
          upcomingUnit: {
            title: unit.title,
            pacingStart: unit.pacingStart,
            termNumber: unit.termNumber,
          },
        }
      : { upcomingUnit: null, reason: "no_dated_upcoming_unit" };
  },
});

registerTool({
  name: "get_existing_holiday_preferences",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description: "The family's saved holiday preferences (availability, caps, rest days, priorities).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 5_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.preferences_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const learnerId = requireLearner(ctx);
    const [prefs] = await ctx.db
      .select()
      .from(holidayLearningPreferences)
      .where(eq(holidayLearningPreferences.learnerId, learnerId));
    if (!prefs) return { preferences: null };
    return {
      preferences: {
        maxMinutesPerDay: prefs.maxMinutesPerDay,
        restDays: prefs.restDays ?? [],
        offlineDays: prefs.travelOrOfflineDays ?? [],
        planningMode: prefs.planningMode ?? "balanced",
        subjectPriorities: prefs.subjectPriorities ?? {},
        reminderPreferences: prefs.reminderPreferences ?? "day_before",
      },
    };
  },
});

registerTool({
  name: "get_existing_holiday_plan",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description: "This learner's holiday plans (statuses + the session's pinned plan detail).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.plan_read",
  validateArgs: noArgs,
  redact: (r) => boundJson(r, 6_000),
  async handler(ctx) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const learnerId = requireLearner(ctx);
    const list = await selfInject(ctx, "GET", `/api/family/learners/${learnerId}/holiday-plans`);
    const plans = Array.isArray(list.body?.plans) ? list.body.plans : [];
    let pinned: Record<string, unknown> | null = null;
    if (ctx.session.holidayPlanId) {
      const detail = await selfInject(
        ctx,
        "GET",
        `/api/family/learners/${learnerId}/holiday-plans/${ctx.session.holidayPlanId}`,
      );
      if (detail.status === 200) {
        pinned = {
          id: detail.body.id,
          status: detail.body.status,
          version: detail.body.version,
          totals: detail.body.totals,
          days: (detail.body.days ?? []).length,
        };
      }
    }
    return { plans: plans.slice(0, 10), pinnedPlan: pinned };
  },
});

registerTool({
  name: "calculate_holiday_workload",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "Deterministic workload verdict: requested minutes/day vs the age-based policy cap. The policy decides; the assistant only explains.",
  parameters: {
    type: "object",
    properties: { requestedMinutesPerDay: { type: "number" } },
    required: ["requestedMinutesPerDay"],
    additionalProperties: false,
  },
  timeoutMs: 5_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.workload_calculated",
  validateArgs: (args) => {
    const n = Number(args.requestedMinutesPerDay);
    if (!Number.isFinite(n) || n < 0 || n > 1440) {
      return { ok: false, error: "requestedMinutesPerDay must be 0..1440" };
    }
    return { ok: true, args: { requestedMinutesPerDay: Math.round(n) } };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const learnerId = requireLearner(ctx);
    // Grade comes from the session snapshot (set at session creation from
    // the verified learner row) — never from the model.
    const gradeLevel = (ctx.session.contextSnapshot.gradeLevel as string) ?? null;
    const cap = workloadCapForGrade(gradeLevel);
    const requested = Number(args.requestedMinutesPerDay);
    return {
      learnerId,
      requestedMinutesPerDay: requested,
      policyCapMinutesPerDay: cap,
      withinPolicy: requested <= cap,
      effectiveMinutesPerDay: Math.min(requested, cap),
      policyCode: requested > cap ? "daily_minutes_cap" : null,
    };
  },
});

registerTool({
  name: "preview_holiday_plan",
  workflow: "parent_holiday_learning",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "Run the DETERMINISTIC holiday planner (brain-svc) for the verified break with the given preferences; saves preferences, returns the preview, persists it to the session for draft creation. Never persists a plan.",
  parameters: {
    type: "object",
    properties: {
      maxMinutesPerDay: { type: "number" },
      restDays: { type: "array", items: { type: "string" } },
      offlineDays: { type: "array", items: { type: "string" } },
      emphasizeSubjects: { type: "array", items: { type: "string" } },
      excludeSubjects: { type: "array", items: { type: "string" } },
      focus: { type: "string", enum: ["review", "preview", "balanced"] },
    },
    additionalProperties: false,
  },
  timeoutMs: 20_000,
  idempotent: false,
  auditEvent: "holiday_plan.preview_created",
  validateArgs: (args) => {
    const dates = (v: unknown) =>
      Array.isArray(v)
        ? v
            .slice(0, 31)
            .map((d) => String(d).slice(0, 10))
            .filter((d) => ISO_DATE.test(d))
        : [];
    const subjects = (v: unknown) =>
      Array.isArray(v) ? v.slice(0, 12).map((s) => String(s).slice(0, 64)) : [];
    const out: Record<string, unknown> = {
      restDays: dates(args.restDays),
      offlineDays: dates(args.offlineDays),
      emphasizeSubjects: subjects(args.emphasizeSubjects),
      excludeSubjects: subjects(args.excludeSubjects),
    };
    if (args.maxMinutesPerDay !== undefined) {
      const n = Number(args.maxMinutesPerDay);
      if (!Number.isFinite(n) || n < 5 || n > 240) {
        return { ok: false, error: "maxMinutesPerDay must be 5..240" };
      }
      out.maxMinutesPerDay = Math.round(n);
    }
    if (args.focus !== undefined) {
      if (!["review", "preview", "balanced"].includes(String(args.focus))) {
        return { ok: false, error: "focus must be review|preview|balanced" };
      }
      out.focus = args.focus;
    }
    return { ok: true, args: out };
  },
  redact: (r) => boundJson(r, 6_000),
  async handler(ctx, args) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const learnerId = requireLearner(ctx);
    const breakId = (ctx.session.contextSnapshot.breakId as string) ?? null;
    if (!breakId) return { error: "no_break_selected", message: "run get_holiday_plan_eligibility first" };
    const res = await selfInject(
      ctx,
      "POST",
      `/api/family/learners/${learnerId}/holiday-plans/preview`,
      { breakId, preferences: args },
    );
    if (res.status !== 200) {
      return {
        error: res.body?.code ?? "preview_failed",
        status: res.status,
        retryable: res.status === 503,
      };
    }
    // The FULL preview (planner-authored days) is pinned server-side; the
    // draft-create tool reads it from here — the model can present it but
    // never rewrite it.
    ctx.snapshotPatch.lastPreview = {
      breakId,
      days: res.body.days ?? [],
      totals: res.body.totals ?? {},
      workloadWarning: res.body.workloadWarning ?? null,
      provenance: res.body.provenance ?? {},
      generationPolicyVersion: res.body.generationPolicyVersion ?? null,
    };
    return {
      preview: true,
      totals: res.body.totals ?? {},
      workloadWarning: res.body.workloadWarning ?? null,
      dayCount: (res.body.days ?? []).length,
      sample: (res.body.days ?? []).slice(0, 3),
    };
  },
});

// ---------------------------------------------------------------------------
// DRAFT-WRITE TOOLS (7)
// ---------------------------------------------------------------------------

registerTool({
  name: "save_holiday_preferences_draft",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: OPEN_STATES,
  allowedRoles: PARENT_ROLES,
  description:
    "Persist the family's stated availability/priorities (the preview tool also saves them; this saves without recommending).",
  parameters: {
    type: "object",
    properties: {
      maxMinutesPerDay: { type: "number" },
      restDays: { type: "array", items: { type: "string" } },
      offlineDays: { type: "array", items: { type: "string" } },
      reminderPreference: { type: "string", enum: ["daily", "day_before", "none"] },
    },
    additionalProperties: false,
  },
  timeoutMs: 6_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.preferences_saved",
  validateArgs: (args) => {
    const out: Record<string, unknown> = {};
    if (args.maxMinutesPerDay !== undefined) {
      const n = Number(args.maxMinutesPerDay);
      if (!Number.isFinite(n) || n < 5 || n > 240) {
        return { ok: false, error: "maxMinutesPerDay must be 5..240" };
      }
      out.maxMinutesPerDay = Math.round(n);
    }
    for (const key of ["restDays", "offlineDays"] as const) {
      if (args[key] !== undefined) {
        if (!Array.isArray(args[key])) return { ok: false, error: `${key} must be an array` };
        out[key] = (args[key] as unknown[])
          .slice(0, 31)
          .map((d) => String(d).slice(0, 10))
          .filter((d) => ISO_DATE.test(d));
      }
    }
    if (args.reminderPreference !== undefined) {
      if (!["daily", "day_before", "none"].includes(String(args.reminderPreference))) {
        return { ok: false, error: "reminderPreference must be daily|day_before|none" };
      }
      out.reminderPreference = args.reminderPreference;
    }
    if (Object.keys(out).length === 0) return { ok: false, error: "no preferences to save" };
    return { ok: true, args: out };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const learnerId = requireLearner(ctx);
    // Grade-capped like every other write: the policy cap applies here too.
    const gradeLevel = (ctx.session.contextSnapshot.gradeLevel as string) ?? null;
    const cap = workloadCapForGrade(gradeLevel);
    const capped =
      args.maxMinutesPerDay !== undefined
        ? Math.min(Number(args.maxMinutesPerDay), cap)
        : undefined;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (capped !== undefined) update.maxMinutesPerDay = capped;
    if (args.restDays !== undefined) update.restDays = args.restDays;
    if (args.offlineDays !== undefined) update.travelOrOfflineDays = args.offlineDays;
    if (args.reminderPreference !== undefined) update.reminderPreferences = args.reminderPreference;
    const [existing] = await ctx.db
      .select({ id: holidayLearningPreferences.id })
      .from(holidayLearningPreferences)
      .where(eq(holidayLearningPreferences.learnerId, learnerId));
    if (existing) {
      await ctx.db
        .update(holidayLearningPreferences)
        .set(update)
        .where(eq(holidayLearningPreferences.id, existing.id));
    } else {
      await ctx.db.insert(holidayLearningPreferences).values({
        learnerId,
        tenantId: ctx.session.tenantId,
        parentId: ctx.session.actorUserId,
        timezone: String(
          (ctx.session.contextSnapshot.breakRef as any)?.timezone ?? "America/Chicago",
        ),
        maxMinutesPerDay: capped ?? 20,
        restDays: args.restDays ?? [],
        travelOrOfflineDays: args.offlineDays ?? [],
        reminderPreferences: (args.reminderPreference as string) ?? "day_before",
      });
    }
    return {
      saved: true,
      cappedToPolicy: args.maxMinutesPerDay !== undefined && capped !== Number(args.maxMinutesPerDay),
      effectiveMaxMinutesPerDay: capped,
    };
  },
});

registerTool({
  name: "create_holiday_plan_draft",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: ["NEEDS_INPUT", "PROPOSAL_READY", "VALIDATING"],
  allowedRoles: PARENT_ROLES,
  description:
    "Create the REAL DRAFT plan from the LAST DETERMINISTIC PREVIEW pinned on this session (the model never invents plan days).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 15_000,
  idempotent: true,
  auditEvent: "holiday_plan.draft_created",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const learnerId = requireLearner(ctx);
    const preview = ctx.session.contextSnapshot.lastPreview as Record<string, unknown> | undefined;
    if (!preview || !Array.isArray(preview.days) || preview.days.length === 0) {
      return { error: "no_preview", message: "run preview_holiday_plan first" };
    }
    const res = await selfInject(ctx, "POST", `/api/family/learners/${learnerId}/holiday-plans`, {
      breakId: preview.breakId,
      days: preview.days,
      provenance: preview.provenance ?? {},
      workloadWarning: preview.workloadWarning ?? null,
      generationPolicyVersion: preview.generationPolicyVersion ?? null,
    });
    if (res.status === 409 && res.body?.code === "plan_already_exists") {
      ctx.snapshotPatch.holidayPlanId = res.body.planId ?? null;
      return { error: "plan_already_exists", planId: res.body.planId ?? null };
    }
    if (res.status !== 201) {
      return { error: res.body?.code ?? "create_failed", status: res.status };
    }
    ctx.snapshotPatch.holidayPlanId = res.body?.id ?? null;
    return {
      planId: res.body?.id ?? null,
      status: res.body?.status ?? "DRAFT",
      totals: res.body?.totals ?? {},
    };
  },
});

/** Shared revise executor: transform raw items → PATCH days (lossless). */
async function reviseDraft(
  ctx: PlanningToolContext,
  transform: (items: any[], plan: any) => { items: any[]; note: string } | { error: string },
): Promise<Record<string, unknown>> {
  if (!(await isLearnerHolidayPlansEnabled(ctx))) {
    return { error: "feature_disabled", feature: "holidayPlans" };
  }
  const learnerId = requireLearner(ctx);
  const plan = await loadOwnPlanRaw(ctx);
  if (!plan) return { error: "no_plan", message: "create the draft plan first" };
  if (plan.status !== "DRAFT") {
    return { error: "not_draft", message: `a ${plan.status} plan is revised via replan, not edit` };
  }
  const items = await loadPlanItems(ctx, plan.id);
  const outcome = transform(items, plan);
  if ("error" in outcome) return outcome;
  const days = rawItemsToDays(outcome.items, String(plan.startDate));
  const res = await selfInject(
    ctx,
    "PATCH",
    `/api/family/learners/${learnerId}/holiday-plans/${plan.id}`,
    { days, expectedVersion: plan.planVersion },
  );
  if (res.status !== 200) {
    return { error: res.body?.code ?? "revise_failed", status: res.status, detail: res.body?.error ?? null };
  }
  return { revised: true, note: outcome.note, ...summarizeDays(days) };
}

registerTool({
  name: "revise_holiday_plan_draft",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: ["PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW", "READY_FOR_APPROVAL", "NEEDS_INPUT"],
  allowedRoles: PARENT_ROLES,
  description:
    "Re-run the deterministic planner with revised preferences and replace the DRAFT plan's days with the new preview (version-checked).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 15_000,
  idempotent: true,
  auditEvent: "holiday_plan.revised",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const learnerId = requireLearner(ctx);
    const plan = await loadOwnPlanRaw(ctx);
    if (!plan) return { error: "no_plan" };
    if (plan.status !== "DRAFT") return { error: "not_draft" };
    const preview = ctx.session.contextSnapshot.lastPreview as Record<string, unknown> | undefined;
    if (!preview || !Array.isArray(preview.days)) {
      return { error: "no_preview", message: "run preview_holiday_plan with the new preferences first" };
    }
    const replaced = await replaceHolidayPlanDraftFromServerPreview(ctx.db, {
      learnerId,
      planId: String(plan.id),
      expectedVersion: Number(plan.planVersion),
      actorId: ctx.session.actorUserId,
      actorRole: ctx.session.actorRole ?? "PARENT",
      preview,
    });
    if (!replaced.ok) {
      return { error: replaced.code ?? "revise_failed", status: replaced.status };
    }
    return { revised: true, totals: replaced.plan?.totals ?? {} };
  },
});

registerTool({
  name: "move_holiday_plan_item",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: ["PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW", "READY_FOR_APPROVAL", "NEEDS_INPUT"],
  allowedRoles: PARENT_ROLES,
  description:
    "Move one DRAFT plan item to another date inside the break (the plan routes re-validate window + workload).",
  parameters: {
    type: "object",
    properties: {
      itemId: { type: "string" },
      toDate: { type: "string", description: "ISO date inside the break" },
    },
    required: ["itemId", "toDate"],
    additionalProperties: false,
  },
  timeoutMs: 10_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.item_moved",
  validateArgs: (args) => {
    const itemId = str(args.itemId, 64);
    const toDate = str(args.toDate, 10);
    if (!itemId || !UUID.test(itemId)) return { ok: false, error: "itemId must be a uuid" };
    if (!toDate || !ISO_DATE.test(toDate)) return { ok: false, error: "toDate must be an ISO date" };
    return { ok: true, args: { itemId, toDate } };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    // First-class move route (PA-GAP-8): atomic, window + cap re-validated
    // by the manual plane, version-checked.
    const learnerId = requireLearner(ctx);
    const plan = await loadOwnPlanRaw(ctx);
    if (!plan) return { error: "no_plan", message: "create the draft plan first" };
    const res = await selfInject(
      ctx,
      "POST",
      `/api/family/learners/${learnerId}/holiday-plans/${plan.id}/items/${args.itemId}/move`,
      { toDate: args.toDate, expectedVersion: plan.planVersion },
    );
    if (res.status !== 200) {
      return { error: res.body?.code ?? "move_failed", status: res.status, detail: res.body?.error ?? null };
    }
    return { moved: res.body?.moved ?? true, toDate: args.toDate, planVersion: res.body?.planVersion };
  },
});

registerTool({
  name: "remove_optional_holiday_plan_item",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: ["PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW", "READY_FOR_APPROVAL", "NEEDS_INPUT"],
  allowedRoles: PARENT_ROLES,
  description:
    "Remove one OPTIONAL item from the DRAFT plan. Required items (due classwork, required objectives) are refused with alternatives — never silently deleted.",
  parameters: {
    type: "object",
    properties: { itemId: { type: "string" } },
    required: ["itemId"],
    additionalProperties: false,
  },
  timeoutMs: 10_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.item_removed",
  validateArgs: (args) => {
    const itemId = str(args.itemId, 64);
    if (!itemId || !UUID.test(itemId)) return { ok: false, error: "itemId must be a uuid" };
    return { ok: true, args: { itemId } };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    return reviseDraft(ctx, (items) => {
      const target = items.find((i) => i.id === args.itemId);
      if (!target) return { error: "item_not_found" };
      if (target.requiredOrOptional === "required" || target.sourceItemId) {
        // Scenario J: required due work is identified, never deleted —
        // the refusal names the honest alternatives.
        return {
          error: "item_required",
          reason: target.sourceItemId
            ? "this activity supports classwork with a real due date"
            : "this objective is required by the published curriculum",
          alternatives: ["move_holiday_plan_item to another date", "shorten it via revised preferences"],
        } as unknown as { error: string };
      }
      return {
        items: items.filter((i) => i.id !== args.itemId),
        note: `removed optional ${target.subject} on ${target.plannedDate}`,
      };
    });
  },
});

registerTool({
  name: "add_rest_day",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: ["PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW", "READY_FOR_APPROVAL", "NEEDS_INPUT"],
  allowedRoles: PARENT_ROLES,
  description:
    "Clear a DRAFT plan date into a rest day: optional items on that date redistribute to adjacent light days (never stacked onto one day); required items move to the nearest non-rest day.",
  parameters: {
    type: "object",
    properties: { date: { type: "string" } },
    required: ["date"],
    additionalProperties: false,
  },
  timeoutMs: 10_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.rest_day_added",
  validateArgs: (args) => {
    const date = str(args.date, 10);
    if (!date || !ISO_DATE.test(date)) return { ok: false, error: "date must be an ISO date" };
    return { ok: true, args: { date } };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    return reviseDraft(ctx, (items, plan) => {
      const dayItems = items.filter((i) => String(i.plannedDate) === args.date);
      if (dayItems.length === 0) {
        return { items, note: `${args.date} already has no activities` };
      }
      // Candidate landing dates, lightest-first, excluding the rest date —
      // deterministic redistribution, never a single overloaded day.
      const minutesByDate = new Map<string, number>();
      for (const i of items) {
        if (String(i.plannedDate) === args.date) continue;
        const key = String(i.plannedDate);
        minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + (i.minutes ?? 0));
      }
      const span: string[] = [];
      const start = new Date(`${String(plan.startDate)}T00:00:00Z`);
      const end = new Date(`${String(plan.endDate)}T00:00:00Z`);
      for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86_400_000)) {
        const iso = d.toISOString().slice(0, 10);
        if (iso !== args.date) span.push(iso);
      }
      if (span.length === 0) return { error: "no_other_days" };
      for (const item of dayItems) {
        span.sort((a, b) => (minutesByDate.get(a) ?? 0) - (minutesByDate.get(b) ?? 0));
        const target = span[0];
        item.plannedDate = target;
        minutesByDate.set(target, (minutesByDate.get(target) ?? 0) + (item.minutes ?? 0));
      }
      return { items, note: `cleared ${args.date}; ${dayItems.length} item(s) redistributed` };
    });
  },
});

registerTool({
  name: "reduce_holiday_plan_minutes",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: ["PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW", "READY_FOR_APPROVAL", "NEEDS_INPUT"],
  allowedRoles: PARENT_ROLES,
  description:
    "Reduce target minutes for a specific DRAFT item, a specific date, or across all dates within bounded grade limits (5 min floor, never increases existing minutes).",
  parameters: {
    type: "object",
    properties: {
      minutes: { type: "number" },
      itemId: { type: "string" },
      date: { type: "string" },
    },
    required: ["minutes"],
    additionalProperties: false,
  },
  timeoutMs: 10_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.minutes_reduced",
  validateArgs: (args) => {
    const n = Number(args.minutes);
    if (!Number.isFinite(n) || n < 5 || n > 240) {
      return { ok: false, error: "minutes must be between 5 and 240" };
    }
    const out: Record<string, unknown> = { minutes: Math.round(n) };
    if (args.itemId !== undefined) {
      const itemId = str(args.itemId, 64);
      if (!itemId || !UUID.test(itemId)) return { ok: false, error: "itemId must be a uuid" };
      out.itemId = itemId;
    }
    if (args.date !== undefined) {
      const date = str(args.date, 10);
      if (!date || !ISO_DATE.test(date)) return { ok: false, error: "date must be an ISO date" };
      out.date = date;
    }
    return { ok: true, args: out };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    const gradeCap = workloadCapForGrade(
      (ctx.session.contextSnapshot?.gradeLevel as string | null) ?? null,
    );
    const targetMinutes = Math.max(5, Math.min(Number(args.minutes), gradeCap));

    return reviseDraft(ctx, (items) => {
      if (args.itemId) {
        const target = items.find((i) => i.id === args.itemId);
        if (!target) return { error: "item_not_found" };
        const current = Math.max(5, Number(target.minutes) || targetMinutes);
        const nextMinutes = Math.max(5, Math.min(targetMinutes, current));
        target.minutes = nextMinutes;
        return {
          items,
          note: `set ${target.subject} on ${target.plannedDate} to ${nextMinutes} min`,
        };
      }

      const scaleDayItems = (dayItems: any[]): number => {
        const currentTotal = dayItems.reduce((sum, i) => sum + (Number(i.minutes) || 0), 0);
        if (currentTotal <= targetMinutes || dayItems.length === 0) return 0;
        // Bounded floor: every item keeps at least 5 minutes, and no item increases.
        const ratio = targetMinutes / currentTotal;
        let changed = 0;
        for (const item of dayItems) {
          const cur = Math.max(5, Number(item.minutes) || 5);
          const scaled = Math.max(5, Math.min(cur, Math.floor(cur * ratio)));
          if (scaled !== cur) {
            item.minutes = scaled;
            changed += 1;
          }
        }
        // Trim any remaining budget excess 1 min at a time down to 5 min per item (optional items first).
        const ordered = [...dayItems].sort((a, b) => {
          const aOpt = a.requiredOrOptional === "required" ? 1 : 0;
          const bOpt = b.requiredOrOptional === "required" ? 1 : 0;
          if (aOpt !== bOpt) return aOpt - bOpt;
          return (Number(b.minutes) || 0) - (Number(a.minutes) || 0);
        });
        let total = dayItems.reduce((sum, i) => sum + (Number(i.minutes) || 0), 0);
        while (total > targetMinutes) {
          const candidate = ordered.find((i) => (Number(i.minutes) || 0) > 5);
          if (!candidate) break;
          candidate.minutes = Number(candidate.minutes) - 1;
          total -= 1;
          changed += 1;
        }
        return changed;
      };

      if (args.date) {
        const dayItems = items.filter((i) => String(i.plannedDate) === args.date);
        if (dayItems.length === 0) {
          return { items, note: `${args.date} has no activities` };
        }
        scaleDayItems(dayItems);
        const newTotal = dayItems.reduce((sum, i) => sum + (Number(i.minutes) || 0), 0);
        return { items, note: `reduced ${args.date} workload to ${newTotal} min` };
      }

      const byDate = new Map<string, any[]>();
      for (const item of items) {
        const key = String(item.plannedDate);
        if (!byDate.has(key)) byDate.set(key, []);
        byDate.get(key)!.push(item);
      }
      let daysAdjusted = 0;
      for (const dayItems of byDate.values()) {
        if (scaleDayItems(dayItems) > 0) daysAdjusted += 1;
      }
      return {
        items,
        note: `capped daily target to ${targetMinutes} min (${daysAdjusted} day(s) adjusted)`,
      };
    });
  },
});

registerTool({
  name: "save_holiday_assistant_proposal",
  workflow: "parent_holiday_learning",
  toolClass: "draft_write",
  allowedStates: ["PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW", "READY_FOR_APPROVAL", "NEEDS_INPUT"],
  allowedRoles: PARENT_ROLES,
  description:
    "Persist a plan-change PROPOSAL (summary + intended changes) as a DRAFT proposal row the parent applies explicitly with a diff.",
  parameters: {
    type: "object",
    properties: {
      summary: { type: "string" },
      changes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["move", "remove_optional", "rest_day", "reduce_minutes"] },
            itemId: { type: "string" },
            date: { type: "string" },
            toDate: { type: "string" },
            minutes: { type: "number" },
          },
          required: ["kind"],
        },
      },
    },
    required: ["summary", "changes"],
    additionalProperties: false,
  },
  timeoutMs: 8_000,
  idempotent: true,
  auditEvent: "planning_assistant.proposal_created",
  validateArgs: (args) => {
    const summary = str(args.summary, 900);
    if (!summary) return { ok: false, error: "summary is required" };
    if (!Array.isArray(args.changes) || args.changes.length === 0 || args.changes.length > 20) {
      return { ok: false, error: "changes must be a non-empty array (max 20)" };
    }
    const changes = [] as Array<Record<string, unknown>>;
    for (const c of args.changes as any[]) {
      const kind = String(c?.kind ?? "");
      if (!["move", "remove_optional", "rest_day", "reduce_minutes"].includes(kind)) {
        return { ok: false, error: `unknown change kind ${kind}` };
      }
      const entry: Record<string, unknown> = { kind };
      if (c.itemId !== undefined) {
        if (!UUID.test(String(c.itemId))) return { ok: false, error: "itemId must be a uuid" };
        entry.itemId = String(c.itemId);
      }
      for (const key of ["date", "toDate"] as const) {
        if (c[key] !== undefined) {
          if (!ISO_DATE.test(String(c[key]))) return { ok: false, error: `${key} must be ISO` };
          entry[key] = String(c[key]);
        }
      }
      if (c.minutes !== undefined) {
        const n = Number(c.minutes);
        if (!Number.isFinite(n) || n < 5 || n > 240) return { ok: false, error: "minutes 5..240" };
        entry.minutes = Math.round(n);
      } else if (kind === "reduce_minutes") {
        return { ok: false, error: "minutes 5..240 required for reduce_minutes" };
      }
      changes.push(entry);
    }
    return { ok: true, args: { summary, changes } };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    if (!(await isLearnerHolidayPlansEnabled(ctx))) {
      return { error: "feature_disabled", feature: "holidayPlans" };
    }
    const plan = await loadOwnPlanRaw(ctx);
    if (!plan) return { error: "no_plan" };
    const rawServing =
      (ctx.snapshotPatch.lastModelServing as Record<string, unknown> | undefined) ??
      (ctx.session.contextSnapshot?.lastModelServing as Record<string, unknown> | undefined) ??
      null;
    const serving =
      rawServing && typeof rawServing === "object"
        ? {
            mode: typeof rawServing.mode === "string" ? rawServing.mode : null,
            model: typeof rawServing.model === "string" ? rawServing.model : null,
            receiptId: typeof rawServing.receiptId === "string" ? rawServing.receiptId : null,
          }
        : null;
    const [proposal] = await ctx.db
      .insert(planningAssistantProposals)
      .values({
        sessionId: ctx.session.id,
        proposalType: "holiday_plan_revision",
        targetResourceType: "holiday_plan",
        targetResourceId: plan.id,
        targetResourceVersion: plan.planVersion,
        payload: { summary: args.summary, changes: args.changes },
        diff: {
          moved: (args.changes as any[]).filter((c) => c.kind === "move").length,
          removed: (args.changes as any[]).filter((c) => c.kind === "remove_optional").length,
          restDays: (args.changes as any[]).filter((c) => c.kind === "rest_day").length,
          reducedMinutes: (args.changes as any[]).filter((c) => c.kind === "reduce_minutes").length,
        },
        validation: serving ? { serving } : null,
        status: "DRAFT",
      })
      .returning({ id: planningAssistantProposals.id });
    return { proposalId: proposal.id, planVersion: plan.planVersion };
  },
});
