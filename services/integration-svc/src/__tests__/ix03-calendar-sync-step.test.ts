/**
 * IX03 item 2 — the classroom-sync calendar step, against real Postgres and a
 * local HTTP double of brain-svc's service-only import route (contract §A.3,
 * §A.6, §A.7, §A.10).
 *
 * Proves, through the production runner (`runInstructionalJob`), the readiness
 * route and the reconcile producer:
 *
 *   - D-29: with every AIVO_FEATURE_CLASSROOM_SYNC* env flag OFF, a district
 *     override ON runs the job (before IX03 every job answered "classroomSync
 *     feature disabled"); a tenant without the override is still skipped;
 *   - classroomSyncCalendars off → coursework syncs, no calendar is read and
 *     brain-svc is never called;
 *   - published → the CALENDAR cursor stores the fingerprint; a second full
 *     run with the same provider calendar is decided locally (zero brain
 *     calls) and keeps the last decided outcome; the nightly reconcile always
 *     re-asks (a district calendar that starts governing after the import is
 *     yielded to, and the LMS calendar returns once it stops governing);
 *   - the request carries the service identity + tenant and EXACTLY the import
 *     body brain-svc's model accepts;
 *   - brain 503 → failed/brain_unavailable, cursor ERROR, run partial, the
 *     course's coursework still persisted; brain's own 404 →
 *     skipped/classroom_not_found (re-asked), a route-level 404 →
 *     failed/brain_unavailable; 422/skipped map to their typed outcomes;
 *   - Google Classroom → unsupported/provider_exposes_no_term_dates (no read);
 *     a mapping without a classroom → skipped/no_mapped_classroom;
 *   - readiness row 4 is per mapped classroom: READY (LMS / school / district
 *     governed), CALENDAR_MISSING with each reason text, or STALE when the
 *     course that imported a classroom's LMS calendar no longer feeds it
 *     (a reconnect mints a new connection);
 *   - the nightly reconcile producer honours the tenant flag (and the kill).
 *
 * The brain double does on `published` what brain-svc does to the row the
 * readiness check reads (a CLASSROOM calendar with source 'lms' and terms);
 * brain-svc's own precedence/publish logic is pinned by its own suites
 * (tests/test_ix03_lms_calendar_import*.py). Skips without a DB; FAILS without
 * one under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { and, eq, inArray, sql } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  classroomEnrollments,
  classrooms,
  closeDb,
  createDb,
  districtSettings,
  externalClassworkItems,
  externalCourseMappings,
  externalCourses,
  integrationConnections,
  integrationSyncCursors,
  integrationSyncLogs,
  learners,
  schoolCalendars,
  schoolCalendarTerms,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { buildApp } from "../server.js";
import { InMemorySyncQueue } from "../queue/retry.js";
import { enqueueClassroomSyncReconciliation, runInstructionalJob } from "../instructional/sync-runner.js";
import { canvasInstructional } from "../instructional/canvas.js";
import { calendarFingerprint } from "../instructional/calendar-sync.js";
import { GC_SCOPES } from "../instructional/google-classroom.js";
import type { ConnectorContext } from "../instructional/contract.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL_ = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const describeIf = URL_ ? describe : describe.skip;

const SERVICE_TOKEN = "ix03-integ-service-token";
const CANVAS = "https://district.instructure.com";
const COURSE_EXTERNAL_ID = "4401";
const ENV_KEYS = [
  "AIVO_FEATURE_CLASSROOM_SYNC",
  "AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS",
  "AIVO_FEATURE_CLASSROOM_SYNC_FOCUS",
  "AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS",
  "AIVO_FEATURE_CLASSROOM_SYNC_CALENDARS",
  "AIVO_KILL_CLASSROOM_SYNC",
  "AIVO_KILL_CLASSROOM_SYNC_CALENDARS",
  "BRAIN_SVC_URL",
  "INTERNAL_SERVICE_TOKEN",
] as const;
const savedEnv: Record<string, string | undefined> = {};

// ── Recorded Canvas fixtures (shapes as in ix03-calendar-provider-fetch) ────

const COURSE = {
  id: 4401,
  name: "Grade 5 Math",
  course_code: "MATH5",
  workflow_state: "available",
  time_zone: "America/Chicago",
  term: { id: 77, name: "2026–27", start_at: "2026-08-17T05:00:00Z", end_at: "2027-05-29T04:59:59Z" },
};
const PERIODS = [
  { id: 901, title: "Term 1", start_date: "2026-08-17T05:00:00Z", end_date: "2026-12-19T05:59:59Z" },
  { id: 902, title: "Term 2", start_date: "2027-01-04T06:00:00Z", end_date: "2027-05-29T04:59:59Z" },
];
const winterBreak = (days: string[], idBase = 5000) =>
  days.map((d, i) => ({ id: idBase + i, title: "Winter Break", all_day: true, all_day_date: d, workflow_state: "active" }));
const EVENTS = [
  ...winterBreak(["2026-12-21", "2026-12-22", "2026-12-23"]),
  { id: 5300, title: "Thanksgiving Day", all_day: true, all_day_date: "2026-11-26", workflow_state: "active" },
];
const ASSIGNMENT = {
  id: 61,
  name: "Fractions practice",
  workflow_state: "published",
  submission_types: ["online_text_entry"],
  points_possible: 10,
  html_url: `${CANVAS}/courses/4401/assignments/61`,
};

interface CanvasState {
  course?: Record<string, unknown>;
  periods?: Array<Record<string, unknown>>;
  events?: Array<Record<string, unknown>>;
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Provider boundary for one run: Canvas (calendar + coursework) and Google Classroom (empty classwork). */
function providerFetch(state: CanvasState, calls: string[] = []): typeof fetch {
  return (async (input: string | URL) => {
    const url = new URL(String(input));
    calls.push(`${url.host}${url.pathname}`);
    if (url.host === "classroom.googleapis.com") return jsonResponse(200, {});
    if (url.origin !== CANVAS) return jsonResponse(404, {});
    switch (url.pathname) {
      case `/api/v1/courses/${COURSE_EXTERNAL_ID}`:
        return jsonResponse(200, state.course ?? COURSE);
      case `/api/v1/courses/${COURSE_EXTERNAL_ID}/grading_periods`:
        return jsonResponse(200, { grading_periods: state.periods ?? PERIODS });
      case "/api/v1/calendar_events":
        return jsonResponse(200, state.events ?? EVENTS);
      case `/api/v1/courses/${COURSE_EXTERNAL_ID}/modules`:
        return jsonResponse(200, []);
      case `/api/v1/courses/${COURSE_EXTERNAL_ID}/assignments`:
        return jsonResponse(200, [ASSIGNMENT]);
      default:
        return jsonResponse(404, {});
    }
  }) as unknown as typeof fetch;
}

/** The fingerprint the adapter computes for a Canvas state (the cursor must store exactly this). */
async function expectedFingerprint(state: CanvasState): Promise<string> {
  const ctx: ConnectorContext = {
    tenantId: "t",
    connectionId: "c",
    credentials: { apiToken: "x" },
    config: { canvasUrl: CANVAS },
    fetchImpl: providerFetch(state),
  };
  return calendarFingerprint(await canvasInstructional.fetchCourseCalendar!(ctx, COURSE_EXTERNAL_ID));
}

// ── brain-svc double ────────────────────────────────────────────────────────

type BrainMode =
  | { kind: "publish" }
  | { kind: "unchanged" }
  | { kind: "yield"; scopeType: string; calendarId: string }
  | { kind: "status"; status: number; body?: unknown }
  | { kind: "skip"; reason: string };

/** brain-svc's error envelope for its own `HTTPException(404, "classroom not found")`. */
const BRAIN_CLASSROOM_NOT_FOUND = { error: { code: "not-found", message: "classroom not found", retryable: false } };
/** What a brain-svc image WITHOUT the import route answers (FastAPI's route 404, enveloped). */
const BRAIN_ROUTE_NOT_FOUND = { error: { code: "not-found", message: "Not Found", retryable: false } };

interface BrainCall {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: any;
}

describeIf("IX03 classroom-sync calendar step (real Postgres + brain-svc double)", () => {
  let db: ReturnType<typeof createDb>;
  let app: FastifyInstance;
  let brain: Server;
  let brainMode: BrainMode = { kind: "publish" };
  const brainCalls: BrainCall[] = [];
  const created = { tenants: [] as string[], connections: [] as string[], schools: [] as string[] };

  interface World {
    label: string;
    tenantId: string;
    schoolId: string;
    classroomId: string;
    connectionId: string;
    courseRowId: string;
    adminToken: string;
  }

  async function seedWorld(
    label: string,
    opts: {
      overrides?: Record<string, boolean> | null;
      provider?: "canvas_lms" | "google_classroom";
      mapClassroom?: boolean;
      mappingStatus?: string;
    } = {},
  ): Promise<World> {
    const provider = opts.provider ?? "canvas_lms";
    const [tenant] = await db.insert(tenants).values({ name: `IX03 ${label}`, type: "B2B_DISTRICT" }).returning();
    created.tenants.push(tenant.id);
    const [admin] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: `Admin ${label}`, role: "DISTRICT_ADMIN", email: `ix03-${label}-${tenant.id}@test.local` })
      .returning();
    const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `School ${label}` }).returning();
    created.schools.push(school.id);
    const [classroom] = await db
      .insert(classrooms)
      .values({ schoolId: school.id, tenantId: tenant.id, name: `Grade 5 ${label}`, gradeLevel: "5", subject: "math" })
      .returning();
    const overrides = opts.overrides === undefined ? { classroomSync: true, classroomSyncCalendars: true } : opts.overrides;
    if (overrides) await db.insert(districtSettings).values({ tenantId: tenant.id, featureOverrides: overrides });
    const [connection] = await db
      .insert(integrationConnections)
      .values({
        tenantId: tenant.id,
        connectorId: provider,
        connectorName: provider === "canvas_lms" ? "Canvas" : "Google Classroom",
        connectorType: "lms",
        status: "active",
        config: provider === "canvas_lms" ? { canvasUrl: CANVAS, syncMode: "classwork" } : { syncMode: "classwork" },
        // Legacy plaintext credentials (decrypt passthrough) — test-only.
        credentials:
          provider === "canvas_lms"
            ? { apiToken: `canvas-token-${label}` }
            : { accessToken: `gc-token-${label}`, scope: `${GC_SCOPES.coursesRead} ${GC_SCOPES.courseworkStudentsRead}` },
      })
      .returning();
    created.connections.push(connection.id);
    const [course] = await db
      .insert(externalCourses)
      .values({
        tenantId: tenant.id,
        connectionId: connection.id,
        provider,
        externalId: COURSE_EXTERNAL_ID,
        name: "Grade 5 Math",
        gradeLevels: ["5"],
      })
      .returning();
    await db.insert(externalCourseMappings).values({
      tenantId: tenant.id,
      externalCourseId: course.id,
      aivoClassId: opts.mapClassroom === false ? null : classroom.id,
      schoolId: school.id,
      mappingStatus: opts.mappingStatus ?? "CONFIRMED",
      mappedBy: admin.id,
      mappedAt: new Date(),
    });
    return {
      label,
      tenantId: tenant.id,
      schoolId: school.id,
      classroomId: classroom.id,
      connectionId: connection.id,
      courseRowId: course.id,
      adminToken: await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", tenantId: tenant.id }),
    };
  }

  async function run(world: World, state: CanvasState = {}, calls: string[] = [], type: "instructional.full" | "instructional.reconcile" = "instructional.full") {
    const [connection] = await db.select().from(integrationConnections).where(eq(integrationConnections.id, world.connectionId));
    return runInstructionalJob(db, connection, { type }, { fetchImpl: providerFetch(state, calls) });
  }

  async function calendarCursor(world: World) {
    const [row] = await db
      .select()
      .from(integrationSyncCursors)
      .where(
        and(
          eq(integrationSyncCursors.connectionId, world.connectionId),
          eq(integrationSyncCursors.resourceType, "CALENDAR"),
          eq(integrationSyncCursors.courseKey, COURSE_EXTERNAL_ID),
        ),
      );
    return row ?? null;
  }

  async function readiness(world: World) {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${world.connectionId}/readiness`,
      headers: { authorization: `Bearer ${world.adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    const row = res.json().rows.find((r: any) => r.key === "calendar");
    expect(row).toBeTruthy();
    expect(row.actionTab).toBe("calendar");
    return row as { state: string; detail: string };
  }

  async function insertCalendar(tenantId: string, scopeType: string, scopeId: string, withTerm: boolean, source = "manual") {
    const [cal] = await db
      .insert(schoolCalendars)
      .values({ tenantId, scopeType, scopeId, name: `${scopeType} calendar` })
      .returning();
    if (source !== "manual") await db.execute(sql`UPDATE school_calendars SET source = ${source} WHERE id = ${cal.id}`);
    if (withTerm) {
      await db.insert(schoolCalendarTerms).values({ calendarId: cal.id, termNumber: 1, title: "Term 1", startDate: "2026-08-17", endDate: "2026-12-18" });
    }
    return cal.id as string;
  }

  /** A learner of `districtId`, live-enrolled in the world's classroom. */
  async function enrollDistrictLearner(world: World, districtId: string): Promise<string> {
    const [parent] = await db
      .insert(users)
      .values({ tenantId: world.tenantId, name: "Parent", role: "PARENT", email: `ix03-p-${world.label}-${world.tenantId}@test.local` })
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId: world.tenantId, name: "Learner", role: "LEARNER", email: `ix03-l-${world.label}-${world.tenantId}@test.local` })
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: world.tenantId, userId: learnerUser.id, parentId: parent.id, name: "Learner", districtId })
      .returning();
    await db.insert(classroomEnrollments).values({ classroomId: world.classroomId, learnerId: learner.id });
    return learner.id as string;
  }

  /**
   * What a Canvas reconnect does (routes/connectors.ts: a disconnected row is
   * never reused — a NEW connection row is inserted): the same course,
   * rediscovered and re-confirmed against the same classroom.
   */
  async function reconnect(world: World, label: string): Promise<World> {
    const [connection] = await db
      .insert(integrationConnections)
      .values({
        tenantId: world.tenantId,
        connectorId: "canvas_lms",
        connectorName: "Canvas",
        connectorType: "lms",
        status: "active",
        config: { canvasUrl: CANVAS, syncMode: "classwork" },
        credentials: { apiToken: `canvas-token-${label}` },
      })
      .returning();
    created.connections.push(connection.id);
    const [course] = await db
      .insert(externalCourses)
      .values({
        tenantId: world.tenantId,
        connectionId: connection.id,
        provider: "canvas_lms",
        externalId: COURSE_EXTERNAL_ID,
        name: "Grade 5 Math",
        gradeLevels: ["5"],
      })
      .returning();
    await db.insert(externalCourseMappings).values({
      tenantId: world.tenantId,
      externalCourseId: course.id,
      aivoClassId: world.classroomId,
      schoolId: world.schoolId,
      mappingStatus: "CONFIRMED",
      mappedAt: new Date(),
    });
    return { ...world, label, connectionId: connection.id, courseRowId: course.id };
  }

  let worldA: World; // overrides on; Canvas; published
  let worldNoOverride: World; // no override at all (env off) → job skipped
  let worldCalOff: World; // classroomSync on, calendars off
  let worldGc: World; // Google Classroom

  beforeAll(async () => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;

    db = createDb(URL_);
    brain = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", async () => {
        const path = (req.url ?? "").split("?")[0];
        if (req.method === "GET" && path === "/health") {
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true }));
          return;
        }
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : null;
        brainCalls.push({ method: req.method ?? "", path, headers: req.headers, body });
        if (path !== "/api/brain/pacing/internal/calendars/lms-import") {
          res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ detail: "not found" }));
          return;
        }
        const mode = brainMode;
        if (mode.kind === "status") {
          res.writeHead(mode.status, { "content-type": "application/json" }).end(JSON.stringify(mode.body ?? { detail: "double" }));
          return;
        }
        if (mode.kind === "skip") {
          res
            .writeHead(200, { "content-type": "application/json" })
            .end(JSON.stringify({ outcome: "skipped", reason: mode.reason, fingerprint: null, skipped: [], warnings: [] }));
          return;
        }
        // brain-svc's source_ref for an LMS row: the import's source + fingerprint.
        const sourceRef = JSON.stringify({ ...body.source, fingerprint: "a".repeat(64), timezoneSource: "provider" });
        if (mode.kind === "unchanged") {
          const [current] = await db
            .select({ id: schoolCalendars.id })
            .from(schoolCalendars)
            .where(and(eq(schoolCalendars.scopeType, "CLASSROOM"), eq(schoolCalendars.scopeId, body.classroomId)))
            .orderBy(sql`created_at DESC`)
            .limit(1);
          res
            .writeHead(200, { "content-type": "application/json" })
            .end(JSON.stringify({ outcome: "unchanged", calendarId: current?.id ?? null, fingerprint: "a".repeat(64) }));
          return;
        }
        if (mode.kind === "yield") {
          // brain-svc's yield row: zero terms, source 'lms', source_ref + yieldedTo.
          const [row] = await db
            .insert(schoolCalendars)
            .values({ tenantId: body.tenantId, scopeType: "CLASSROOM", scopeId: body.classroomId, name: body.name })
            .returning();
          const ref = JSON.stringify({ ...JSON.parse(sourceRef), yieldedTo: { scopeType: mode.scopeType, calendarId: mode.calendarId } });
          await db.execute(sql`UPDATE school_calendars SET source = 'lms', source_ref = CAST(${ref} AS jsonb) WHERE id = ${row.id}`);
          res.writeHead(200, { "content-type": "application/json" }).end(
            JSON.stringify({
              outcome: "yielded",
              calendarId: row.id,
              governedBy: { scopeType: mode.scopeType, calendarId: mode.calendarId },
              pacingRefresh: {},
            }),
          );
          return;
        }
        // published: write what brain-svc writes for the readiness read.
        const [cal] = await db
          .insert(schoolCalendars)
          .values({ tenantId: body.tenantId, scopeType: "CLASSROOM", scopeId: body.classroomId, name: body.name, timezone: body.timezone ?? "America/Chicago" })
          .returning();
        await db.execute(sql`UPDATE school_calendars SET source = 'lms', source_ref = CAST(${sourceRef} AS jsonb) WHERE id = ${cal.id}`);
        for (const [i, t] of (body.terms as any[]).entries()) {
          await db.insert(schoolCalendarTerms).values({ calendarId: cal.id, termNumber: i + 1, title: t.title, startDate: t.startDate, endDate: t.endDate });
        }
        res.writeHead(200, { "content-type": "application/json" }).end(
          JSON.stringify({
            outcome: "published",
            calendarId: cal.id,
            scope: { type: "CLASSROOM", id: body.classroomId },
            fingerprint: "a".repeat(64),
            learnersInScope: 0,
            pacingPlansFlagged: 0,
            unitPacing: {},
            pacingRefresh: {},
            terms: body.terms,
            breaks: [{ name: "Winter Break", kind: "break", start_date: "2026-12-21", end_date: "2026-12-23" }],
            skipped: [{ item: "Thanksgiving Day", reason: "not recognized as a school closure (double)" }],
            warnings: [],
          }),
        );
      });
    });
    await new Promise<void>((resolve) => brain.listen(0, "127.0.0.1", resolve));
    process.env.BRAIN_SVC_URL = `http://127.0.0.1:${(brain.address() as AddressInfo).port}`;

    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();

    worldA = await seedWorld("a");
    worldNoOverride = await seedWorld("no-override", { overrides: null });
    worldCalOff = await seedWorld("cal-off", { overrides: { classroomSync: true } });
    worldGc = await seedWorld("gc", { provider: "google_classroom" });
  });

  afterAll(async () => {
    await app?.close();
    await new Promise<void>((resolve) => (brain ? brain.close(() => resolve()) : resolve()));
    for (const tenantId of created.tenants) {
      const tenantLearners = await db.select({ id: learners.id }).from(learners).where(eq(learners.tenantId, tenantId));
      if (tenantLearners.length) {
        await db.delete(classroomEnrollments).where(inArray(classroomEnrollments.learnerId, tenantLearners.map((l) => l.id)));
        await db.delete(learners).where(eq(learners.tenantId, tenantId));
      }
      await db.delete(schoolCalendars).where(eq(schoolCalendars.tenantId, tenantId));
    }
    for (const connectionId of created.connections) {
      await db.delete(integrationSyncLogs).where(eq(integrationSyncLogs.connectionId, connectionId)).catch(() => undefined);
      await db.delete(integrationConnections).where(eq(integrationConnections.id, connectionId)).catch(() => undefined);
    }
    for (const tenantId of created.tenants) {
      await db.delete(classrooms).where(eq(classrooms.tenantId, tenantId)).catch(() => undefined);
      await db.delete(schools).where(eq(schools.tenantId, tenantId)).catch(() => undefined);
      await db.delete(districtSettings).where(eq(districtSettings.tenantId, tenantId)).catch(() => undefined);
      await db.delete(users).where(eq(users.tenantId, tenantId)).catch(() => undefined);
      await db.delete(tenants).where(eq(tenants.id, tenantId)).catch(() => undefined);
    }
    await closeDb(db);
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  it("D-29: env flags OFF + a district override ON → the job runs and imports the Canvas calendar; no override → still skipped", async () => {
    const skipped = await run(worldNoOverride);
    expect(skipped.status).toBe("skipped");
    expect(skipped.errors[0].message).toBe("classroomSync feature disabled");
    expect(brainCalls).toHaveLength(0);

    const result = await run(worldA);
    expect(result.status).toBe("completed");
    expect(result.errors).toEqual([]);
    expect(result.counts.itemsCreated).toBe(1);
    expect(result.counts.calendarsPublished).toBe(1);
    expect(brainCalls).toHaveLength(1);

    const call = brainCalls[0];
    const fp = await expectedFingerprint({});
    expect(call.method).toBe("POST");
    expect(call.path).toBe("/api/brain/pacing/internal/calendars/lms-import");
    expect(call.headers["x-service-token"]).toBe(SERVICE_TOKEN);
    expect(call.headers["x-internal-service"]).toBe("integration-svc");
    expect(call.headers["x-aivo-audience"]).toBe("brain-svc");
    expect(call.headers["x-tenant-id"]).toBe(worldA.tenantId);
    expect(call.headers["x-idempotency-key"]).toBe(`lms-calendar|${worldA.connectionId}|${COURSE_EXTERNAL_ID}|${fp}`);

    const cursor = await calendarCursor(worldA);
    expect(cursor?.status).toBe("IDLE");
    expect(cursor?.lastError).toBeNull();
    expect(cursor?.cursor).toMatchObject({
      fingerprint: fp,
      outcome: "published",
      reason: null,
      classroomId: worldA.classroomId,
      provider: "canvas_lms",
      termCount: 2,
      breakCount: 1,
      skippedCount: 1,
    });
    expect((cursor?.cursor as any).calendarId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("the request body's key set equals brain-svc's import model exactly (and carries the normalized calendar)", () => {
    const body = brainCalls[0].body;
    expect(Object.keys(body).sort()).toEqual(["classroomId", "events", "name", "source", "tenantId", "terms", "timezone"]);
    expect(Object.keys(body.source).sort()).toEqual(["connectionId", "externalCourseId", "externalCourseRowId", "provider"]);
    expect(body).toMatchObject({
      tenantId: worldA.tenantId,
      classroomId: worldA.classroomId,
      source: {
        provider: "canvas_lms",
        connectionId: worldA.connectionId,
        externalCourseId: COURSE_EXTERNAL_ID,
        externalCourseRowId: worldA.courseRowId,
      },
      name: "Grade 5 Math (Canvas)",
      timezone: "America/Chicago",
      terms: [
        { title: "Term 1", startDate: "2026-08-17", endDate: "2026-12-18", externalRef: "901" },
        { title: "Term 2", startDate: "2027-01-04", endDate: "2027-05-28", externalRef: "902" },
      ],
      events: [
        { title: "Thanksgiving Day", startDate: "2026-11-26", endDate: "2026-11-26", externalRef: "5300" },
        { title: "Winter Break", startDate: "2026-12-21", endDate: "2026-12-23", externalRef: "5000,5001,5002" },
      ],
    });
    for (const row of [...body.terms, ...body.events]) {
      expect(Object.keys(row).sort()).toEqual(["endDate", "externalRef", "startDate", "title"]);
    }
    expect(JSON.stringify(body)).not.toContain("canvas-token");
  });

  it("a second full run with the same calendar is decided locally (zero brain calls, the cursor keeps its decided outcome); the nightly reconcile re-asks brain-svc", async () => {
    const before = await calendarCursor(worldA);
    const result = await run(worldA);
    expect(result.status).toBe("completed");
    expect(result.counts.calendarsUnchanged).toBe(1);
    expect(result.counts.calendarsPublished).toBeUndefined();
    expect(brainCalls).toHaveLength(1);
    const after = await calendarCursor(worldA);
    expect(after?.cursor).toMatchObject({ outcome: "published", fingerprint: (before?.cursor as any).fingerprint });
    expect((after?.cursor as any).calendarId).toBe((before?.cursor as any).calendarId);

    // Reconcile never decides locally: precedence depends on state outside
    // the LMS calendar, and only brain-svc re-checks it (here: unchanged).
    brainMode = { kind: "unchanged" };
    try {
      const reconcile = await run(worldA, {}, [], "instructional.reconcile");
      expect(reconcile.counts.calendarsUnchanged).toBe(1);
      expect(brainCalls).toHaveLength(2);
      expect(brainCalls[1].headers["x-idempotency-key"]).toBe(brainCalls[0].headers["x-idempotency-key"]);
    } finally {
      brainMode = { kind: "publish" };
    }
    expect((await calendarCursor(worldA))?.cursor).toMatchObject({
      outcome: "unchanged",
      calendarId: (before?.cursor as any).calendarId,
      breakCount: 1,
      skippedCount: 1,
    });
  });

  it("reconcile re-checks precedence for an unchanged calendar: a district calendar that starts governing after the import yields it, and it publishes again once the district stops governing", async () => {
    const world = await seedWorld("late-district");
    expect((await run(world)).counts.calendarsPublished).toBe(1);
    const districtId = `D-${world.tenantId.slice(0, 8)}`;
    const districtCal = await insertCalendar(world.tenantId, "DISTRICT", districtId, true);
    // The district learner is enrolled AFTER the import (roster sync / BX10's
    // ZIP → district), so the district's own publish yielded nothing.
    const learnerId = await enrollDistrictLearner(world, districtId);

    // A full "Sync now" with the same LMS calendar still decides locally…
    const calls = brainCalls.length;
    expect((await run(world)).counts.calendarsUnchanged).toBe(1);
    expect(brainCalls.length).toBe(calls);

    // …but the nightly reconcile asks, and brain-svc yields to the district.
    brainMode = { kind: "yield", scopeType: "DISTRICT", calendarId: districtCal };
    try {
      const reconcile = await run(world, {}, [], "instructional.reconcile");
      expect(reconcile.counts.calendarsYielded).toBe(1);
      expect(brainCalls.length).toBe(calls + 1);
    } finally {
      brainMode = { kind: "publish" };
    }
    expect((await calendarCursor(world))?.cursor).toMatchObject({ outcome: "yielded" });
    expect((await readiness(world)).detail).toBe(
      "1/1 mapped classroom(s) have term dates (0 LMS-imported · 0 classroom · 0 school · 1 district)",
    );

    // The learner leaves: the district no longer governs, and the same LMS
    // calendar publishes again on the next reconcile.
    await db.execute(sql`UPDATE classroom_enrollments SET removed_at = now() WHERE learner_id = ${learnerId}`);
    const back = await run(world, {}, [], "instructional.reconcile");
    expect(back.counts.calendarsPublished).toBe(1);
    expect(brainCalls.length).toBe(calls + 2);
    expect((await readiness(world)).detail).toBe(
      "1/1 mapped classroom(s) have term dates (1 LMS-imported · 0 classroom · 0 school · 0 district)",
    );
  });

  it("classroomSyncCalendars off for the tenant → coursework syncs, but no calendar is read and brain-svc is never called", async () => {
    const calls: string[] = [];
    const before = brainCalls.length;
    const result = await run(worldCalOff, {}, calls);
    expect(result.status).toBe("completed");
    expect(result.counts.itemsCreated).toBe(1);
    expect(Object.keys(result.counts).filter((k) => k.startsWith("calendars"))).toEqual([]);
    expect(calls.some((c) => c.includes("/grading_periods") || c.includes("/calendar_events"))).toBe(false);
    expect(brainCalls.length).toBe(before);
    expect(await calendarCursor(worldCalOff)).toBeNull();
  });

  it("brain 503 → failed/brain_unavailable after bounded retries, cursor ERROR, run partial, coursework still persisted; recovery re-asks", async () => {
    const world = await seedWorld("brain-down");
    brainMode = { kind: "status", status: 503 };
    const callsBefore = brainCalls.length;
    try {
      const result = await run(world);
      expect(result.status).toBe("partial");
      expect(result.counts.calendarsFailed).toBe(1);
      expect(result.counts.itemsCreated).toBe(1);
      expect(result.errors).toEqual([
        { message: `calendar ${COURSE_EXTERNAL_ID}: brain_unavailable`, courseId: COURSE_EXTERNAL_ID, code: "brain_unavailable" },
      ]);
      // One attempt + the client's two bounded retries (503 is retryable).
      expect(brainCalls.length - callsBefore).toBe(3);
    } finally {
      brainMode = { kind: "publish" };
    }
    const cursor = await calendarCursor(world);
    expect(cursor?.status).toBe("ERROR");
    expect(cursor?.lastError).toContain("brain_unavailable");
    expect(cursor?.cursor).toMatchObject({ outcome: "failed", reason: "brain_unavailable" });
    const [coursework] = await db
      .select()
      .from(integrationSyncCursors)
      .where(and(eq(integrationSyncCursors.connectionId, world.connectionId), eq(integrationSyncCursors.resourceType, "COURSEWORK")));
    expect(coursework.status).toBe("IDLE");
    const items = await db.select().from(externalClassworkItems).where(eq(externalClassworkItems.connectionId, world.connectionId));
    expect(items).toHaveLength(1);

    // failed is not a decided outcome: the same fingerprint asks brain again.
    const recovered = await run(world);
    expect(recovered.counts.calendarsPublished).toBe(1);
    expect((await calendarCursor(world))?.status).toBe("IDLE");
  });

  it("brain's own 404 → skipped/classroom_not_found (always re-asked); a route-level 404 → failed/brain_unavailable; 422 → failed/brain_rejected_payload; a skipped decision keeps its reason through unchanged runs", async () => {
    const world = await seedWorld("brain-says");
    try {
      // A brain-svc image without the import route (version skew / rollback)
      // is not a decision about the classroom.
      brainMode = { kind: "status", status: 404, body: BRAIN_ROUTE_NOT_FOUND };
      const noRoute = await run(world);
      expect(noRoute.counts.calendarsFailed).toBe(1);
      expect(noRoute.errors[0].code).toBe("brain_unavailable");
      expect((await calendarCursor(world))?.cursor).toMatchObject({ outcome: "failed", reason: "brain_unavailable" });

      brainMode = { kind: "status", status: 404, body: BRAIN_CLASSROOM_NOT_FOUND };
      const notFound = await run(world);
      expect(notFound.counts.calendarsSkipped).toBe(1);
      expect((await calendarCursor(world))?.cursor).toMatchObject({ outcome: "skipped", reason: "classroom_not_found" });
      // Not a precedence decision: the same fingerprint asks brain-svc again.
      const asked = brainCalls.length;
      expect((await run(world)).counts.calendarsSkipped).toBe(1);
      expect(brainCalls.length).toBe(asked + 1);

      brainMode = { kind: "status", status: 422 };
      const rejected = await run(world, { events: [...EVENTS, ...winterBreak(["2026-12-24"], 5010)] });
      expect(rejected.counts.calendarsFailed).toBe(1);
      expect(rejected.errors[0].code).toBe("brain_rejected_payload");

      brainMode = { kind: "skip", reason: "manual_calendar_exists" };
      const manual = await run(world, { events: [...EVENTS, ...winterBreak(["2026-12-24", "2026-12-25"], 5010)] });
      expect(manual.counts.calendarsSkipped).toBe(1);
      expect((await calendarCursor(world))?.cursor).toMatchObject({ outcome: "skipped", reason: "manual_calendar_exists" });

      const calls = brainCalls.length;
      const again = await run(world, { events: [...EVENTS, ...winterBreak(["2026-12-24", "2026-12-25"], 5010)] });
      expect(again.counts.calendarsUnchanged).toBe(1);
      expect(brainCalls.length).toBe(calls);
      expect((await calendarCursor(world))?.cursor).toMatchObject({ outcome: "skipped", reason: "manual_calendar_exists" });
    } finally {
      brainMode = { kind: "publish" };
    }
  });

  it("Google Classroom → unsupported/provider_exposes_no_term_dates: nothing read, nothing imported", async () => {
    const calls: string[] = [];
    const before = brainCalls.length;
    const result = await run(worldGc, {}, calls);
    expect(result.status).toBe("completed");
    expect(result.counts.calendarsUnsupported).toBe(1);
    expect(brainCalls.length).toBe(before);
    expect(calls.every((c) => c.startsWith("classroom.googleapis.com"))).toBe(true);
    expect((await calendarCursor(worldGc))?.cursor).toMatchObject({
      outcome: "unsupported",
      reason: "provider_exposes_no_term_dates",
      provider: "google_classroom",
    });
  });

  it("a confirmed course mapping without a classroom → skipped/no_mapped_classroom (no calendar read)", async () => {
    const world = await seedWorld("unmapped", { mapClassroom: false });
    const calls: string[] = [];
    const before = brainCalls.length;
    const result = await run(world, {}, calls);
    expect(result.counts.calendarsSkipped).toBe(1);
    expect(brainCalls.length).toBe(before);
    expect(calls.some((c) => c.includes("/calendar_events"))).toBe(false);
    expect((await calendarCursor(world))?.cursor).toMatchObject({ outcome: "skipped", reason: "no_mapped_classroom" });
  });

  it("readiness row 4: per mapped classroom — READY (LMS / school / district) or CALENDAR_MISSING with the reason", async () => {
    // LMS-imported (worldA published above).
    expect(await readiness(worldA)).toMatchObject({
      state: "READY",
      detail: "1/1 mapped classroom(s) have term dates (1 LMS-imported · 0 classroom · 0 school · 0 district)",
    });

    // Google Classroom: honest provider truth, then a school calendar governs.
    expect(await readiness(worldGc)).toMatchObject({
      state: "CALENDAR_MISSING",
      detail:
        "1 of 1 mapped classroom(s) have no term dates — Google Classroom exposes no term or break dates; publish a school or district calendar",
    });
    await insertCalendar(worldGc.tenantId, "SCHOOL", worldGc.schoolId, true);
    expect((await readiness(worldGc)).detail).toBe(
      "1/1 mapped classroom(s) have term dates (0 LMS-imported · 0 classroom · 1 school · 0 district)",
    );

    // Calendars flag off for the district.
    expect((await readiness(worldCalOff)).detail).toBe(
      "1 of 1 mapped classroom(s) have no term dates — LMS calendar import is off for this district (classroomSyncCalendars)",
    );

    // The LMS course has no term dates (Canvas "Default Term", no periods).
    const noTerms = await seedWorld("no-terms");
    const ran = await run(noTerms, { periods: [], course: { ...COURSE, term: { id: 1, name: "Default Term", start_at: null, end_at: null } } });
    expect(ran.counts.calendarsSkipped).toBe(1);
    expect((await readiness(noTerms)).detail).toBe(
      "1 of 1 mapped classroom(s) have no term dates — the LMS course has no term dates",
    );

    // Last import failed.
    const failing = await seedWorld("failing");
    brainMode = { kind: "status", status: 422 };
    try {
      await run(failing);
    } finally {
      brainMode = { kind: "publish" };
    }
    expect((await readiness(failing)).detail).toBe(
      "1 of 1 mapped classroom(s) have no term dates — last calendar import failed (brain_rejected_payload)",
    );

    // Never ran; then a hand-entered classroom calendar WITH a term governs,
    // while a term-less one does not.
    const fresh = await seedWorld("fresh");
    await insertCalendar(fresh.tenantId, "CLASSROOM", fresh.classroomId, false);
    expect((await readiness(fresh)).detail).toBe(
      "1 of 1 mapped classroom(s) have no term dates — no calendar import has run yet",
    );
    await insertCalendar(fresh.tenantId, "CLASSROOM", fresh.classroomId, true);
    expect((await readiness(fresh)).detail).toBe(
      "1/1 mapped classroom(s) have term dates (0 LMS-imported · 1 classroom · 0 school · 0 district)",
    );

    // District-governed through a live-enrolled learner's district.
    const district = await seedWorld("district");
    const [parent] = await db
      .insert(users)
      .values({ tenantId: district.tenantId, name: "Parent", role: "PARENT", email: `ix03-p-${district.tenantId}@test.local` })
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId: district.tenantId, name: "Learner", role: "LEARNER", email: `ix03-l-${district.tenantId}@test.local` })
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: district.tenantId,
        userId: learnerUser.id,
        parentId: parent.id,
        name: "Learner",
        districtId: `D-${district.tenantId.slice(0, 8)}`,
      })
      .returning();
    await db.insert(classroomEnrollments).values({ classroomId: district.classroomId, learnerId: learner.id });
    await insertCalendar(district.tenantId, "DISTRICT", `D-${district.tenantId.slice(0, 8)}`, true);
    expect((await readiness(district)).detail).toBe(
      "1/1 mapped classroom(s) have term dates (0 LMS-imported · 0 classroom · 0 school · 1 district)",
    );
    // A newer term-less row for the same scope replaces it (newest row per scope).
    await insertCalendar(district.tenantId, "DISTRICT", `D-${district.tenantId.slice(0, 8)}`, false);
    expect((await readiness(district)).state).toBe("CALENDAR_MISSING");

    // No confirmed mapping at all.
    const pending = await seedWorld("pending", { mappingStatus: "PENDING" });
    expect(await readiness(pending)).toMatchObject({ state: "PENDING", detail: "no confirmed course mapping yet" });
  });

  it("readiness row 4: an LMS calendar whose importing course no longer feeds the classroom (a reconnect) is STALE, not READY; a school calendar recovers it", async () => {
    const world = await seedWorld("reconnect");
    expect((await run(world)).counts.calendarsPublished).toBe(1);
    const again = await reconnect(world, "reconnect-2");
    // While the original connection is live and its course still mapped, it owns the calendar legitimately.
    expect(await readiness(again)).toMatchObject({
      state: "READY",
      detail: "1/1 mapped classroom(s) have term dates (1 LMS-imported · 0 classroom · 0 school · 0 district)",
    });

    await db.update(integrationConnections).set({ status: "disconnected" }).where(eq(integrationConnections.id, world.connectionId));
    // brain-svc keys ownership on connectionId + externalCourseId, so it refuses the new connection.
    brainMode = { kind: "skip", reason: "other_lms_source_owns_calendar" };
    try {
      expect((await run(again)).counts.calendarsSkipped).toBe(1);
    } finally {
      brainMode = { kind: "publish" };
    }
    expect((await calendarCursor(again))?.cursor).toMatchObject({ outcome: "skipped", reason: "other_lms_source_owns_calendar" });
    expect(await readiness(again)).toMatchObject({
      state: "STALE",
      detail:
        "1 of 1 mapped classroom(s) keep LMS term dates that can no longer refresh — the course that imported them no longer feeds the classroom (other_lms_source_owns_calendar: reconnected or re-mapped); see docs/runbooks/classroom-sync-tenant-enablement.md §8",
    });

    // Runbook §8: the school publishes its calendar and brain-svc yields the
    // LMS classroom calendar to it (a zero-term LMS row) — the school governs.
    await insertCalendar(world.tenantId, "SCHOOL", world.schoolId, true);
    await insertCalendar(world.tenantId, "CLASSROOM", world.classroomId, false, "lms");
    expect(await readiness(again)).toMatchObject({
      state: "READY",
      detail: "1/1 mapped classroom(s) have term dates (0 LMS-imported · 0 classroom · 1 school · 0 district)",
    });
  });

  it("the nightly reconcile producer enqueues only connections whose tenant resolves classroomSync on (the kill switch wins)", async () => {
    const ours = new Set([worldA.connectionId, worldNoOverride.connectionId, worldCalOff.connectionId, worldGc.connectionId]);
    const queue = new InMemorySyncQueue();
    await enqueueClassroomSyncReconciliation(db, queue);
    const enqueued = queue.jobs.map((j) => j.job).filter((j) => ours.has(String(j.connectionId)));
    expect(enqueued.map((j) => j.connectionId).sort()).toEqual(
      [worldA.connectionId, worldCalOff.connectionId, worldGc.connectionId].sort(),
    );
    for (const job of enqueued) {
      expect(job.type).toBe("instructional.reconcile");
      expect(job.attempt).toBe(1);
    }

    process.env.AIVO_KILL_CLASSROOM_SYNC = "true";
    try {
      const killed = new InMemorySyncQueue();
      await enqueueClassroomSyncReconciliation(db, killed);
      expect(killed.jobs.filter((j) => ours.has(String(j.job.connectionId)))).toEqual([]);
    } finally {
      delete process.env.AIVO_KILL_CLASSROOM_SYNC;
    }
  });
});
