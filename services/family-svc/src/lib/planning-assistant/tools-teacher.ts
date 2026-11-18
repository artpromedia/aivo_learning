/**
 * Planning Assistant — teacher_syllabus tools (WS6/WS7).
 *
 * 12 read + 7 draft-write tools. Identity/scope (document, version,
 * request, classroom) is pinned on the SESSION row — the model can never
 * choose whose resource a tool touches. Domain reads/writes self-inject
 * the existing authenticated teacher routes (the manual plane) with the
 * live actor's credentials, so auth, validation, rate limits and audits
 * all rerun; publish/archive have no tool and never will.
 */

import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  curriculumDocuments,
  curriculumParseJobs,
  curriculumRequests,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  planningAssistantProposals,
} from "@aivo/db";
import {
  type ArgValidation,
  type PlanningToolContext,
  type PlanningToolDefinition,
  boundJson,
  registerTool,
  selfInject,
} from "./tool-registry.js";
import { checkCompleteness, blockingFacts } from "./completeness.js";
import { sanitizeSourceExcerpt } from "./source-sanitizer.js";
import { widerCalendarForClassroom } from "../holiday-calendar.js";

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL || "http://localhost:8010";
const INTEGRATION_SVC_URL = process.env.INTEGRATION_SVC_URL || "http://localhost:3068";
const INTERNAL_SERVICE_TOKEN = internalSenderSecret("INTERNAL_SERVICE_TOKEN");

const OPEN_STATES = [
  "CREATED",
  "COLLECTING_CONTEXT",
  "PROCESSING_SOURCE",
  "NEEDS_INPUT",
  "TOOL_RUNNING",
  "PROPOSAL_READY",
  "VALIDATING",
  "READY_FOR_REVIEW",
] as const;

const TEACHER_ROLES = ["TEACHER"] as const;

const noArgs = (args: Record<string, unknown>): ArgValidation =>
  Object.keys(args).length === 0
    ? { ok: true, args: {} }
    : { ok: false, error: "this tool takes no arguments" };

const str = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

function requireVersion(ctx: PlanningToolContext): string {
  const id = ctx.session.curriculumVersionId;
  if (!id) throw new Error("session has no curriculum version yet");
  return id;
}

/**
 * IX03: the classroom's own calendar governs its terms only when its newest
 * row holds some. With no row at all, or a zero-term row — an LMS calendar
 * that yielded to a hand-entered SCHOOL/DISTRICT calendar is one carrying
 * `sourceRef.yieldedTo` (brain-svc `_yield_lms_classroom_calendars`) — the
 * wider calendar's terms govern, as brain-svc unit pacing walks past a
 * scope without terms (`resolve_version_calendar`).
 */
function classroomTermsComeFromWider(calendar: any): boolean {
  if (!calendar) return true;
  if (calendar.sourceRef?.yieldedTo) return true;
  return !Array.isArray(calendar.terms) || calendar.terms.length === 0;
}

async function versionUnitsDetail(ctx: PlanningToolContext, versionId: string) {
  const units = await ctx.db
    .select()
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, versionId))
    .orderBy(curriculumVersionUnits.termNumber, curriculumVersionUnits.orderIndex);
  const unitIds = units.map((u: any) => u.id);
  const objectives = unitIds.length
    ? await ctx.db
        .select()
        .from(curriculumUnitObjectives)
        .where(inArray(curriculumUnitObjectives.unitId, unitIds))
    : [];
  return { units, objectives };
}

// ---------------------------------------------------------------------------
// READ TOOLS (12)
// ---------------------------------------------------------------------------

registerTool({
  name: "get_teacher_curriculum_context",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "The teacher's current curriculum workspace: draft/published version counts and this session's pinned resources.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.context_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const res = await selfInject(ctx, "GET", "/api/teacher/curriculum/versions");
    const versions: any[] = Array.isArray(res.body?.versions) ? res.body.versions : [];
    return {
      versionCounts: {
        needsReview: versions.filter((v) => v.status === "NEEDS_REVIEW").length,
        published: versions.filter((v) => v.status === "PUBLISHED").length,
        total: versions.length,
      },
      session: {
        documentId: ctx.session.curriculumDocumentId,
        versionId: ctx.session.curriculumVersionId,
        requestId: ctx.session.curriculumRequestId,
      },
    };
  },
});

registerTool({
  name: "get_curriculum_request",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description: "The parent curriculum request this session started from (if any).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 5_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.request_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    if (!ctx.session.curriculumRequestId) return { request: null };
    const [row] = await ctx.db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, ctx.session.curriculumRequestId));
    if (!row || row.teacherUserId !== ctx.session.actorUserId) return { request: null };
    return {
      request: {
        id: row.id,
        subject: row.subject,
        gradeLevel: row.gradeLevel ?? null,
        status: row.status,
        courseName: row.courseName ?? null,
      },
    };
  },
});

registerTool({
  name: "list_assignable_targets",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "Learners/classrooms this teacher could publish to (counts + subjects; publication itself happens outside the assistant).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.targets_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const res = await selfInject(ctx, "GET", "/api/teacher/curriculum/assignable-learners");
    if (res.status !== 200) return { error: "targets_unavailable", status: res.status };
    const learners: any[] = Array.isArray(res.body?.learners) ? res.body.learners : [];
    const classrooms: any[] = Array.isArray(res.body?.classrooms) ? res.body.classrooms : [];
    return {
      learnerCount: learners.length,
      classrooms: classrooms
        .slice(0, 20)
        .map((c) => ({ name: c.name, gradeLevel: c.gradeLevel ?? null, subject: c.subject ?? null })),
    };
  },
});

registerTool({
  name: "get_curriculum_document_status",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "Pipeline state of this session's source document (scan → extraction → parse), including a sanitized excerpt.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.document_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const docId = ctx.session.curriculumDocumentId;
    if (!docId) return { document: null };
    const [doc] = await ctx.db
      .select()
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.id, docId));
    if (!doc || doc.uploadedBy !== ctx.session.actorUserId) return { document: null };
    const [job] = await ctx.db
      .select()
      .from(curriculumParseJobs)
      .where(eq(curriculumParseJobs.documentId, docId))
      .orderBy(desc(curriculumParseJobs.createdAt))
      .limit(1);
    const sanitized = doc.extractedText ? sanitizeSourceExcerpt(String(doc.extractedText)) : null;
    if (sanitized && sanitized.injectionSignals.length > 0) {
      ctx.snapshotPatch.injectionSignals = sanitized.injectionSignals;
    }
    return {
      document: {
        fileName: doc.originalFileName,
        malwareScanStatus: doc.malwareScanStatus,
        extractionStatus: doc.extractionStatus ?? "pending",
        parseStatus: job?.status ?? "none",
        parseError: job?.errorCode ?? null,
      },
      // The sanitized, delimited excerpt is the ONLY path source text may
      // take toward a prompt.
      sourceExcerpt: sanitized ? sanitized.delimited.slice(0, 6_000) : null,
      injectionSignalsDetected: sanitized ? sanitized.injectionSignals.length : 0,
    };
  },
});

async function readVersionWithFacts(ctx: PlanningToolContext): Promise<Record<string, unknown>> {
  const versionId = requireVersion(ctx);
  const res = await selfInject(ctx, "GET", `/api/teacher/curriculum/versions/${versionId}`);
  if (res.status !== 200) return { error: "version_unavailable", status: res.status };
  const v = res.body?.version ?? {};
  const units: any[] = Array.isArray(res.body?.units) ? res.body.units : [];
  const confirmed = (ctx.session.contextSnapshot.confirmedFacts as string[]) ?? [];
  const inferred = (ctx.session.contextSnapshot.inferredFacts as string[]) ?? [];
  const facts = checkCompleteness({
    version: {
      title: v.title ?? null,
      subject: v.subject ?? null,
      gradeLevel: v.gradeLevel ?? null,
      academicYear: v.academicYear ?? null,
      termCount: v.termCount ?? null,
      status: v.status ?? "NEEDS_REVIEW",
    },
    units: units.map((u) => ({
      title: u.title ?? null,
      termNumber: u.termNumber ?? null,
      durationWeeks: u.durationWeeks ?? null,
      pacingStart: u.pacingStart ?? null,
      pacingEnd: u.pacingEnd ?? null,
      objectives: (u.objectives ?? []).map((o: any) => ({
        text: String(o.text ?? o.objectiveText ?? ""),
        standards: (o.standards ?? []).map((s: any) => ({
          code: String(s.code ?? ""),
          validationStatus: String(s.validationStatus ?? "pending"),
        })),
      })),
    })),
    confirmedFacts: confirmed,
    inferredFacts: inferred,
    calendarAvailable: Boolean(ctx.session.contextSnapshot.calendarAvailable),
  });
  return {
    version: {
      id: versionId,
      title: v.title ?? null,
      subject: v.subject ?? null,
      gradeLevel: v.gradeLevel ?? null,
      academicYear: v.academicYear ?? null,
      termCount: v.termCount ?? null,
      status: v.status ?? null,
      unitCount: units.length,
    },
    units: units.slice(0, 40).map((u) => ({
      title: u.title,
      termNumber: u.termNumber,
      durationWeeks: u.durationWeeks,
      objectiveCount: (u.objectives ?? []).length,
    })),
    completeness: facts,
    blockers: blockingFacts(facts).map((f) => f.fact),
  };
}

registerTool({
  name: "get_curriculum_version",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "This session's draft curriculum version: metadata, units, objectives, standards statuses, and the deterministic completeness facts.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.version_read",
  validateArgs: noArgs,
  redact: (r) => boundJson(r, 8_000),
  handler: (ctx) => readVersionWithFacts(ctx),
});

registerTool({
  name: "get_effective_school_calendar",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "The effective published school calendar for this session's classroom scope (server-verified; never overridable by chat). When the classroom has no calendar of its own, or its own holds no terms (e.g. its LMS calendar yielded), the governing school or district calendar (its terms and breaks) is returned with `governedBy`.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.calendar_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const classroomId = ctx.session.classroomId;
    if (!classroomId) {
      ctx.snapshotPatch.calendarAvailable = false;
      return { calendar: null, reason: "session has no classroom scope" };
    }
    try {
      const res = await fetch(
        `${BRAIN_SVC_URL}/api/brain/pacing/calendars/CLASSROOM/${encodeURIComponent(classroomId)}`,
        {
          headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
          signal: AbortSignal.timeout(6_000),
        },
      );
      if (!res.ok) throw new Error(`calendar responded ${res.status}`);
      const body: any = await res.json();
      let calendar = body?.calendar ?? null;
      let governedBy: { scopeType: string; scopeId: string; classroomCalendarId: string | null } | null = null;
      if (classroomTermsComeFromWider(calendar) && ctx.session.tenantId) {
        const wider = await widerCalendarForClassroom(ctx.db, ctx.session.tenantId, classroomId);
        if (wider) {
          governedBy = {
            scopeType: String(wider.calendar.scopeType),
            scopeId: String(wider.calendar.scopeId),
            classroomCalendarId: calendar ? String(calendar.id) : null,
          };
          calendar = {
            id: String(wider.calendar.id),
            name: wider.calendar.name ?? null,
            academicYear: wider.calendar.academicYear ?? null,
            timezone: wider.calendar.timezone,
            source: wider.calendar.source ?? "manual",
            // LMS imports write CLASSROOM rows only; a wider row's
            // source_ref is never projected here (no connection ids).
            sourceRef: null,
            terms: wider.terms,
            // The governing calendar's breaks only, never the zero-term
            // classroom row's: brain-svc lays the published version's unit
            // dates on them alone (`_calendar_terms_breaks`), so
            // simulate_pacing pauses exactly where the stored dates do.
            breaks: wider.breaks,
          };
        }
      }
      ctx.snapshotPatch.calendarAvailable = Boolean(calendar);
      if (calendar?.breaks) {
        ctx.snapshotPatch.calendarBreaks = calendar.breaks;
      }
      return governedBy ? { calendar, governedBy } : { calendar };
    } catch {
      ctx.snapshotPatch.calendarAvailable = false;
      return { error: "calendar_unavailable", calendar: null };
    }
  },
});

registerTool({
  name: "get_current_published_version",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description: "The teacher's currently PUBLISHED version for this draft's subject, if any.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 6_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.published_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const versionId = ctx.session.curriculumVersionId;
    let subject: string | null = null;
    if (versionId) {
      const [v] = await ctx.db
        .select({ subject: curriculumVersions.subject })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, versionId));
      subject = v?.subject ?? null;
    }
    const res = await selfInject(ctx, "GET", "/api/teacher/curriculum/versions");
    const versions: any[] = Array.isArray(res.body?.versions) ? res.body.versions : [];
    const published = versions.find(
      (v) => v.status === "PUBLISHED" && (!subject || v.subject === subject),
    );
    return published
      ? {
          published: {
            id: published.id,
            title: published.title,
            subject: published.subject,
            versionNumber: published.versionNumber ?? null,
          },
        }
      : { published: null };
  },
});

registerTool({
  name: "get_lms_course_curriculum_source",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "Confirmed LMS course mapping + approved classwork topics for this session's classroom (read-only; sync freshness included).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.lms_read",
  validateArgs: noArgs,
  redact: (r) => boundJson(r, 4_000),
  async handler(ctx) {
    const classroomId = ctx.session.classroomId;
    if (!classroomId) return { lms: null, reason: "session has no classroom scope" };
    try {
      const res = await fetch(
        `${INTEGRATION_SVC_URL}/api/classroom-sync/internal/classrooms/${encodeURIComponent(classroomId)}/curriculum-source`,
        {
          headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
          signal: AbortSignal.timeout(6_000),
        },
      );
      if (res.status === 404) return { lms: null, reason: "no confirmed mapping" };
      if (!res.ok) throw new Error(`integration responded ${res.status}`);
      const body: any = await res.json();
      // LMS titles/descriptions are untrusted external text.
      const sanitizedTopics = (Array.isArray(body?.topics) ? body.topics : [])
        .slice(0, 30)
        .map((t: any) => sanitizeSourceExcerpt(String(t?.title ?? "")).text.slice(0, 160));
      return {
        lms: {
          provider: body?.provider ?? null,
          courseName: sanitizeSourceExcerpt(String(body?.courseName ?? "")).text.slice(0, 160),
          topics: sanitizedTopics,
          lastSyncAt: body?.lastSyncAt ?? null,
        },
      };
    } catch {
      return { error: "lms_unavailable", lms: null };
    }
  },
});

registerTool({
  name: "compare_curriculum_versions",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "Diff this session's draft against the teacher's published version for the same subject (unit-level adds/removes/changes).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.versions_compared",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const versionId = requireVersion(ctx);
    const { units: draftUnits } = await versionUnitsDetail(ctx, versionId);
    const [draft] = await ctx.db
      .select()
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId));
    const [published] = await ctx.db
      .select()
      .from(curriculumVersions)
      .where(
        and(
          eq(curriculumVersions.createdBy, ctx.session.actorUserId),
          eq(curriculumVersions.subject, draft?.subject ?? ""),
          eq(curriculumVersions.status, "PUBLISHED"),
        ),
      )
      .orderBy(desc(curriculumVersions.updatedAt))
      .limit(1);
    if (!published) return { comparison: null, reason: "no published version to compare" };
    const { units: pubUnits } = await versionUnitsDetail(ctx, published.id);
    const draftTitles = new Set(draftUnits.map((u: any) => String(u.title).toLowerCase()));
    const pubTitles = new Set(pubUnits.map((u: any) => String(u.title).toLowerCase()));
    return {
      comparison: {
        publishedVersionId: published.id,
        added: [...draftTitles].filter((t) => !pubTitles.has(t)).length,
        removed: [...pubTitles].filter((t) => !draftTitles.has(t)).length,
        common: [...draftTitles].filter((t) => pubTitles.has(t)).length,
      },
    };
  },
});

registerTool({
  name: "validate_curriculum_standard_codes",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "Validate every standard code on the draft against the district catalogue (curriculum-svc). The ONLY source of validity.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 12_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.standards_validated",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const versionId = requireVersion(ctx);
    const res = await selfInject(
      ctx,
      "POST",
      `/api/teacher/curriculum/versions/${versionId}/validate-standards`,
      {},
    );
    if (res.status !== 200) return { error: "validation_unavailable", status: res.status };
    return {
      validated: res.body?.validated ?? 0,
      valid: res.body?.valid ?? 0,
      invalid: res.body?.invalid ?? 0,
      catalogueAvailable: res.body?.catalogueAvailable ?? false,
    };
  },
});

registerTool({
  name: "simulate_curriculum_pacing",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "Deterministically lay the draft's units onto the effective calendar from a start date; returns per-unit date ranges and conflicts. Never mutates anything.",
  parameters: {
    type: "object",
    properties: { startDate: { type: "string", description: "ISO date (YYYY-MM-DD)" } },
    required: ["startDate"],
    additionalProperties: false,
  },
  timeoutMs: 8_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.pacing_simulated",
  validateArgs: (args) => {
    const startDate = str(args.startDate, 10);
    if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return { ok: false, error: "startDate must be an ISO date (YYYY-MM-DD)" };
    }
    return { ok: true, args: { startDate } };
  },
  redact: (r) => boundJson(r, 6_000),
  async handler(ctx, args) {
    const versionId = requireVersion(ctx);
    const { units } = await versionUnitsDetail(ctx, versionId);
    const breaks = (ctx.session.contextSnapshot.calendarBreaks as any[]) ?? [];
    const overlaps = (ws: Date, we: Date) =>
      breaks.find((b) => {
        const bs = new Date(String(b.startDate ?? b.start_date));
        const be = new Date(String(b.endDate ?? b.end_date));
        return ws <= be && bs <= we;
      });
    const DAY = 86_400_000;
    let cursor = new Date(`${args.startDate}T00:00:00Z`);
    const laid: any[] = [];
    const conflicts: string[] = [];
    for (const u of units) {
      let weeksLeft = Math.max(1, Number(u.durationWeeks) || 1);
      const unitStart = new Date(cursor);
      let guard = 0;
      while (weeksLeft > 0 && guard++ < 120) {
        const ws = new Date(cursor);
        const we = new Date(cursor.getTime() + 6 * DAY);
        const brk = overlaps(ws, we);
        if (brk) {
          conflicts.push(
            `unit "${u.title}" pauses for ${String(brk.name ?? "a school break")}`,
          );
        } else {
          weeksLeft -= 1;
        }
        cursor = new Date(we.getTime() + DAY);
      }
      const locked = Boolean(u.pacingStart);
      if (locked && String(u.pacingStart) !== unitStart.toISOString().slice(0, 10)) {
        conflicts.push(
          `unit "${u.title}" is locked to ${u.pacingStart} but simulation lands ${unitStart
            .toISOString()
            .slice(0, 10)}`,
        );
      }
      laid.push({
        title: u.title,
        simulatedStart: unitStart.toISOString().slice(0, 10),
        simulatedEnd: new Date(cursor.getTime() - DAY).toISOString().slice(0, 10),
        locked,
      });
    }
    return { simulated: laid.slice(0, 40), conflicts: conflicts.slice(0, 20) };
  },
});

registerTool({
  name: "preview_curriculum_impact",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "What-AIVO-will-teach preview: current published resolution per learner via the canonical resolver, alongside this draft's PROPOSED objective for a date — clearly separated, never authoritative.",
  parameters: {
    type: "object",
    properties: { on: { type: "string", description: "ISO date (YYYY-MM-DD)" } },
    additionalProperties: false,
  },
  timeoutMs: 12_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.impact_previewed",
  validateArgs: (args) => {
    const on = args.on === undefined ? null : str(args.on, 10);
    if (args.on !== undefined && (!on || !/^\d{4}-\d{2}-\d{2}$/.test(on))) {
      return { ok: false, error: "on must be an ISO date (YYYY-MM-DD)" };
    }
    return { ok: true, args: on ? { on } : {} };
  },
  redact: (r) => boundJson(r, 6_000),
  async handler(ctx, args) {
    const versionId = requireVersion(ctx);
    const [draft] = await ctx.db
      .select()
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId));
    if (!draft) return { error: "version_unavailable" };
    const qs = new URLSearchParams({ subject: draft.subject ?? "math" });
    if (args.on) qs.set("on", String(args.on));
    const res = await selfInject(ctx, "GET", `/api/teacher/will-teach?${qs.toString()}`);
    const { units } = await versionUnitsDetail(ctx, versionId);
    const onDate = String(args.on ?? new Date().toISOString().slice(0, 10));
    const proposedUnit =
      units.find(
        (u: any) =>
          u.pacingStart && u.pacingEnd && u.pacingStart <= onDate && onDate <= u.pacingEnd,
      ) ?? units[0] ?? null;
    return {
      currentResolution:
        res.status === 200
          ? {
              rows: (res.body?.rows ?? []).length,
              failures: (res.body?.failures ?? []).length,
            }
          : { error: "will_teach_unavailable", status: res.status },
      proposedFromDraft: proposedUnit
        ? {
            unitTitle: proposedUnit.title,
            termNumber: proposedUnit.termNumber,
            authoritative: false,
          }
        : null,
      note: "The draft column is a PROPOSAL — learners keep receiving the published resolution until publication.",
    };
  },
});

registerTool({
  name: "get_missing_information",
  workflow: "teacher_syllabus",
  toolClass: "read",
  allowedStates: OPEN_STATES,
  allowedRoles: TEACHER_ROLES,
  description:
    "The deterministic completeness checker's verdict: which publication facts are present / inferred / missing / conflicting / invalid.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 8_000,
  idempotent: false,
  auditEvent: "planning_assistant.tool.completeness_read",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const full = await readVersionWithFacts(ctx);
    return {
      completeness: (full as any).completeness ?? [],
      blockers: (full as any).blockers ?? [],
    };
  },
});

// ---------------------------------------------------------------------------
// DRAFT-WRITE TOOLS (7)
// ---------------------------------------------------------------------------

registerTool({
  name: "create_curriculum_document_from_text",
  workflow: "teacher_syllabus",
  toolClass: "draft_write",
  allowedStates: ["CREATED", "COLLECTING_CONTEXT", "PROCESSING_SOURCE", "NEEDS_INPUT"],
  allowedRoles: TEACHER_ROLES,
  description:
    "Persist pasted/authored source text as a REAL curriculum document (existing storage + scan + parse pipeline).",
  parameters: {
    type: "object",
    properties: {
      text: { type: "string", description: "the source text (<= 200000 chars)" },
      title: { type: "string" },
      subject: { type: "string" },
      gradeLevel: { type: "string" },
      academicYear: { type: "string" },
      termCount: { type: "number" },
    },
    required: ["text"],
    additionalProperties: false,
  },
  timeoutMs: 20_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.document_created",
  validateArgs: (args) => {
    const text = typeof args.text === "string" ? args.text.slice(0, 200_000) : "";
    if (text.trim().length < 20) {
      return { ok: false, error: "text must be at least 20 characters" };
    }
    return {
      ok: true,
      args: {
        text,
        title: str(args.title, 200) ?? "Assistant-authored syllabus",
        subject: str(args.subject, 64),
        gradeLevel: str(args.gradeLevel, 20),
        academicYear: str(args.academicYear, 20),
        termCount: Math.min(4, Math.max(1, Number(args.termCount) || 1)),
      },
    };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    const res = await selfInject(ctx, "POST", "/api/teacher/curriculum/documents", {
      filename: `${String(args.title).replace(/[^\w.-]+/g, "_").slice(0, 80)}.txt`,
      contentType: "text/plain",
      contentBase64: Buffer.from(String(args.text), "utf8").toString("base64"),
      subject: args.subject ?? undefined,
      title: args.title,
      gradeLevel: args.gradeLevel ?? undefined,
      academicYear: args.academicYear ?? undefined,
      termCount: args.termCount,
      curriculumRequestId: ctx.session.curriculumRequestId ?? undefined,
    });
    if (res.status !== 201) {
      return { error: "document_rejected", status: res.status, detail: res.body?.error ?? null };
    }
    ctx.snapshotPatch.curriculumDocumentId = res.body?.document?.id ?? null;
    return {
      documentId: res.body?.document?.id ?? null,
      parseJobId: res.body?.parseJobId ?? null,
      parseStatus: "queued",
    };
  },
});

registerTool({
  name: "enqueue_curriculum_parse",
  workflow: "teacher_syllabus",
  toolClass: "draft_write",
  allowedStates: ["PROCESSING_SOURCE", "NEEDS_INPUT", "COLLECTING_CONTEXT"],
  allowedRoles: TEACHER_ROLES,
  description: "Re-run the parse pipeline for this session's document (retry path).",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  timeoutMs: 10_000,
  idempotent: true,
  auditEvent: "planning_assistant.tool.parse_enqueued",
  validateArgs: noArgs,
  redact: (r) => r,
  async handler(ctx) {
    const docId = ctx.session.curriculumDocumentId;
    if (!docId) return { error: "no_document" };
    const res = await selfInject(
      ctx,
      "POST",
      `/api/teacher/curriculum/documents/${docId}/parse`,
      {},
    );
    return res.status === 200 || res.status === 201 || res.status === 202
      ? { enqueued: true }
      : { error: "parse_enqueue_failed", status: res.status };
  },
});

const UNIT_ARG_SCHEMA = {
  type: "object",
  properties: {
    units: {
      type: "array",
      description: "full replacement unit list (max 40)",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          termNumber: { type: "number" },
          durationWeeks: { type: "number" },
          topics: { type: "array", items: { type: "string" } },
          vocabulary: { type: "array", items: { type: "string" } },
          objectives: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                requirement: { type: "string", enum: ["required", "optional"] },
                standards: { type: "array", items: { type: "string" } },
              },
              required: ["text"],
            },
          },
        },
        required: ["title"],
      },
    },
  },
  required: ["units"],
  additionalProperties: false,
} as const;

function validateUnitsArg(args: Record<string, unknown>): ArgValidation {
  if (!Array.isArray(args.units) || args.units.length === 0 || args.units.length > 40) {
    return { ok: false, error: "units must be a non-empty array of at most 40 entries" };
  }
  const units = args.units.map((u: any, i: number) => ({
    title: str(u?.title, 255) ?? `Unit ${i + 1}`,
    termNumber: Math.max(1, Math.min(12, Number(u?.termNumber) || 1)),
    durationWeeks: Math.max(1, Math.min(52, Number(u?.durationWeeks) || 1)),
    topics: Array.isArray(u?.topics) ? u.topics.slice(0, 50).map((t: any) => String(t).slice(0, 200)) : [],
    vocabulary: Array.isArray(u?.vocabulary)
      ? u.vocabulary.slice(0, 100).map((t: any) => String(t).slice(0, 100))
      : [],
    objectives: Array.isArray(u?.objectives)
      ? u.objectives.slice(0, 50).map((o: any) => ({
          text: String(o?.text ?? "").slice(0, 4000),
          requirement: o?.requirement === "optional" ? "optional" : "required",
          // AI-suggested codes enter as PENDING — the units route stamps
          // every code pending; only curriculum-svc validation upgrades.
          standards: Array.isArray(o?.standards)
            ? o.standards.slice(0, 25).map((s: any) => String(s).slice(0, 64))
            : [],
        }))
      : [],
  }));
  return { ok: true, args: { units } };
}

registerTool({
  name: "create_guided_curriculum_draft",
  workflow: "teacher_syllabus",
  toolClass: "draft_write",
  allowedStates: ["CREATED", "COLLECTING_CONTEXT", "NEEDS_INPUT", "PROCESSING_SOURCE"],
  allowedRoles: TEACHER_ROLES,
  description:
    "Create a REAL authored source document + NEEDS_REVIEW curriculum version from conversation-collected facts and units. Never a client-only proposal.",
  parameters: {
    type: "object",
    properties: {
      title: { type: "string" },
      subject: { type: "string" },
      gradeLevel: { type: "string" },
      academicYear: { type: "string" },
      termCount: { type: "number" },
      units: (UNIT_ARG_SCHEMA.properties as any).units,
    },
    required: ["title", "subject", "units"],
    additionalProperties: false,
  },
  timeoutMs: 25_000,
  idempotent: true,
  auditEvent: "syllabus_assistant.draft_created",
  validateArgs: (args) => {
    const unitCheck = validateUnitsArg({ units: args.units });
    if (!unitCheck.ok) return unitCheck;
    const title = str(args.title, 255);
    const subject = str(args.subject, 64);
    if (!title || !subject) return { ok: false, error: "title and subject are required" };
    return {
      ok: true,
      args: {
        title,
        subject: subject.toLowerCase(),
        gradeLevel: str(args.gradeLevel, 20),
        academicYear: str(args.academicYear, 20),
        termCount: Math.min(12, Math.max(1, Number(args.termCount) || 1)),
        units: (unitCheck.args as any).units,
      },
    };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    // 1. Durable authored source document through the existing pipeline
    //    (storage + scan + audit) — the conversation IS the source.
    const units = args.units as any[];
    const sourceText = [
      `${args.title}`,
      `Subject: ${args.subject}  Grade: ${args.gradeLevel ?? "-"}  Year: ${args.academicYear ?? "-"}`,
      "",
      ...units.map(
        (u, i) =>
          `Unit ${i + 1}: ${u.title} (term ${u.termNumber}, ${u.durationWeeks}w)\n` +
          u.objectives.map((o: any) => `  - ${o.text}`).join("\n"),
      ),
    ].join("\n");
    const doc = await selfInject(ctx, "POST", "/api/teacher/curriculum/documents", {
      filename: "guided-authoring.txt",
      contentType: "text/plain",
      contentBase64: Buffer.from(sourceText, "utf8").toString("base64"),
      subject: args.subject,
      title: args.title,
      gradeLevel: args.gradeLevel ?? undefined,
      academicYear: args.academicYear ?? undefined,
      termCount: args.termCount,
      curriculumRequestId: ctx.session.curriculumRequestId ?? undefined,
    });
    if (doc.status !== 201) {
      return { error: "document_rejected", status: doc.status, detail: doc.body?.error ?? null };
    }
    const documentId = doc.body?.document?.id ?? null;

    // 2. A REAL NEEDS_REVIEW version bound to that document. The parse job
    //    queued by the upload is redundant for the guided path — the units
    //    come from the teacher's own confirmed statements.
    const [docRow] = await ctx.db
      .select()
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.id, documentId));
    const [version] = await ctx.db
      .insert(curriculumVersions)
      .values({
        sourceId: docRow.sourceId,
        tenantId: docRow.tenantId,
        documentId,
        title: args.title,
        academicYear: args.academicYear ?? null,
        subject: args.subject,
        gradeLevel: args.gradeLevel ?? null,
        termCount: args.termCount,
        status: "NEEDS_REVIEW",
        versionNumber: 1,
        provenance: {
          parser: "planning_assistant_guided",
          documentId,
          assistantSessionId: ctx.session.id,
        },
        createdBy: ctx.session.actorUserId,
      })
      .returning();

    // 3. Units through the SAME route the ReviewEditor saves with (stamps
    //    every standard code pending, audits, bumps NEEDS_REVIEW).
    const unitsRes = await selfInject(
      ctx,
      "PUT",
      `/api/teacher/curriculum/versions/${version.id}/units`,
      { units },
    );
    if (unitsRes.status !== 200) {
      return { error: "units_rejected", status: unitsRes.status, detail: unitsRes.body?.error ?? null };
    }
    ctx.snapshotPatch.curriculumDocumentId = documentId;
    ctx.snapshotPatch.curriculumVersionId = version.id;
    return {
      documentId,
      versionId: version.id,
      status: "NEEDS_REVIEW",
      unitCount: units.length,
    };
  },
});

registerTool({
  name: "update_curriculum_draft_metadata",
  workflow: "teacher_syllabus",
  toolClass: "draft_write",
  allowedStates: ["NEEDS_INPUT", "PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW"],
  allowedRoles: TEACHER_ROLES,
  description: "Update the draft version's metadata (title/subject/grade/year/term) via the review editor's own route.",
  parameters: {
    type: "object",
    properties: {
      title: { type: "string" },
      subject: { type: "string" },
      gradeLevel: { type: "string" },
      academicYear: { type: "string" },
      term: { type: "string" },
    },
    additionalProperties: false,
  },
  timeoutMs: 8_000,
  idempotent: true,
  auditEvent: "syllabus_assistant.draft_updated",
  validateArgs: (args) => {
    const out: Record<string, unknown> = {};
    if (args.title !== undefined) out.title = str(args.title, 255);
    if (args.subject !== undefined) out.subject = str(args.subject, 64);
    if (args.gradeLevel !== undefined) out.gradeLevel = str(args.gradeLevel, 20);
    if (args.academicYear !== undefined) out.academicYear = str(args.academicYear, 20);
    if (args.term !== undefined) out.term = str(args.term, 32);
    if (Object.keys(out).length === 0) return { ok: false, error: "no fields to update" };
    return { ok: true, args: out };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    const versionId = requireVersion(ctx);
    const res = await selfInject(ctx, "PATCH", `/api/teacher/curriculum/versions/${versionId}`, args);
    return res.status === 200
      ? { updated: true, fields: Object.keys(args) }
      : { error: "update_rejected", status: res.status, detail: res.body?.error ?? null };
  },
});

registerTool({
  name: "replace_curriculum_draft_units",
  workflow: "teacher_syllabus",
  toolClass: "draft_write",
  allowedStates: ["NEEDS_INPUT", "PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW"],
  allowedRoles: TEACHER_ROLES,
  description:
    "Replace the draft's full unit structure via the ReviewEditor's own save route (standards re-enter pending).",
  parameters: UNIT_ARG_SCHEMA as unknown as Record<string, unknown>,
  timeoutMs: 15_000,
  idempotent: true,
  auditEvent: "syllabus_assistant.draft_updated",
  validateArgs: validateUnitsArg,
  redact: (r) => r,
  async handler(ctx, args) {
    const versionId = requireVersion(ctx);
    const res = await selfInject(
      ctx,
      "PUT",
      `/api/teacher/curriculum/versions/${versionId}/units`,
      { units: args.units },
    );
    return res.status === 200
      ? { saved: true, unitCount: (args.units as any[]).length }
      : { error: "units_rejected", status: res.status, detail: res.body?.error ?? null };
  },
});

registerTool({
  name: "save_curriculum_pacing_dates",
  workflow: "teacher_syllabus",
  toolClass: "draft_write",
  allowedStates: ["NEEDS_INPUT", "PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW"],
  allowedRoles: TEACHER_ROLES,
  description:
    "Persist simulated pacing dates onto draft units (by unit title match). Locked units (already dated) are never moved.",
  parameters: {
    type: "object",
    properties: {
      dates: {
        type: "array",
        items: {
          type: "object",
          properties: {
            unitTitle: { type: "string" },
            start: { type: "string" },
            end: { type: "string" },
          },
          required: ["unitTitle", "start", "end"],
        },
      },
    },
    required: ["dates"],
    additionalProperties: false,
  },
  timeoutMs: 10_000,
  idempotent: true,
  auditEvent: "syllabus_assistant.draft_updated",
  validateArgs: (args) => {
    if (!Array.isArray(args.dates) || args.dates.length === 0 || args.dates.length > 60) {
      return { ok: false, error: "dates must be a non-empty array (max 60)" };
    }
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const dates = [] as Array<{ unitTitle: string; start: string; end: string }>;
    for (const d of args.dates as any[]) {
      const unitTitle = str(d?.unitTitle, 255);
      const start = str(d?.start, 10);
      const end = str(d?.end, 10);
      if (!unitTitle || !start || !end || !iso.test(start) || !iso.test(end) || end < start) {
        return { ok: false, error: `invalid date row for "${d?.unitTitle ?? "?"}"` };
      }
      dates.push({ unitTitle, start, end });
    }
    return { ok: true, args: { dates } };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    const versionId = requireVersion(ctx);
    const { units } = await versionUnitsDetail(ctx, versionId);
    let updated = 0;
    const skippedLocked: string[] = [];
    for (const d of args.dates as Array<{ unitTitle: string; start: string; end: string }>) {
      const unit = units.find(
        (u: any) => String(u.title).toLowerCase() === d.unitTitle.toLowerCase(),
      );
      if (!unit) continue;
      if (unit.pacingStart) {
        // Locked dates are immutable to the assistant.
        skippedLocked.push(String(unit.title));
        continue;
      }
      await ctx.db
        .update(curriculumVersionUnits)
        .set({ pacingStart: d.start, pacingEnd: d.end })
        .where(eq(curriculumVersionUnits.id, unit.id));
      updated += 1;
    }
    return { updated, skippedLocked };
  },
});

registerTool({
  name: "save_curriculum_assistant_proposal",
  workflow: "teacher_syllabus",
  toolClass: "draft_write",
  allowedStates: ["NEEDS_INPUT", "PROPOSAL_READY", "VALIDATING", "READY_FOR_REVIEW"],
  allowedRoles: TEACHER_ROLES,
  description:
    "Persist a revision PROPOSAL (units patch + summary) as a DRAFT proposal row the teacher applies explicitly with a diff.",
  parameters: {
    type: "object",
    properties: {
      summary: { type: "string" },
      units: (UNIT_ARG_SCHEMA.properties as any).units,
    },
    required: ["summary", "units"],
    additionalProperties: false,
  },
  timeoutMs: 10_000,
  idempotent: true,
  auditEvent: "planning_assistant.proposal_created",
  validateArgs: (args) => {
    const unitCheck = validateUnitsArg({ units: args.units });
    if (!unitCheck.ok) return unitCheck;
    const summary = str(args.summary, 900);
    if (!summary) return { ok: false, error: "summary is required" };
    return { ok: true, args: { summary, units: (unitCheck.args as any).units } };
  },
  redact: (r) => r,
  async handler(ctx, args) {
    const versionId = requireVersion(ctx);
    const [version] = await ctx.db
      .select({ id: curriculumVersions.id, updatedAt: curriculumVersions.updatedAt })
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId));
    const { units: current } = await versionUnitsDetail(ctx, versionId);
    const proposedTitles = new Set<string>(
      (args.units as any[]).map((u) => String(u.title).toLowerCase()),
    );
    const currentTitles = new Set<string>(
      (current as any[]).map((u: any) => String(u.title).toLowerCase()),
    );
    const diff = {
      added: [...proposedTitles].filter((t) => !currentTitles.has(t)),
      removed: [...currentTitles].filter((t) => !proposedTitles.has(t)),
      kept: [...proposedTitles].filter((t) => currentTitles.has(t)).length,
    };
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
        proposalType: "curriculum_units_revision",
        targetResourceType: "curriculum_version",
        targetResourceId: versionId,
        targetResourceVersion: ctx.session.sessionVersion,
        payload: { summary: args.summary, units: args.units, versionUpdatedAt: version?.updatedAt ?? null },
        diff,
        validation: serving ? { serving } : null,
        status: "DRAFT",
      })
      .returning({ id: planningAssistantProposals.id });
    return { proposalId: proposal.id, diff };
  },
});
