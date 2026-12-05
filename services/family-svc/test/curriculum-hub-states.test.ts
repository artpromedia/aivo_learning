/**
 * Parent Curriculum Hub — state truth model unit coverage (ADR 0044 fix).
 *
 * Pins the Classroom Sync semantics correction: a legacy teacher weekly
 * upload (curriculum_uploads, sourceStatus != "published") must derive
 * TEACHER_CURRICULUM — it is a real teacher signal but NOT a published
 * classroom connection. A published teacher plan keeps CLASSROOM_CONNECTED,
 * and LMS_* states only pass through when a live canonical LMS connection
 * has approved subject work for the learner.
 *
 * No database required: deriveState is pure, and resolveLmsStatus is
 * exercised against a minimal drizzle-shaped stub (chain methods return the
 * builder; awaiting resolves the per-table rows) — so this file runs even
 * when the DB-gated suites skip.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { deriveState, resolveLmsStatus, type LmsStatus } from "../src/routes/curriculum-hub.js";
import {
  externalLearnerAssignments,
  integrationConnections,
  integrationSyncLogs,
} from "@aivo/db";

// ── deriveState (pure) ─────────────────────────────────────────────────────

function derive(overrides: Partial<Parameters<typeof deriveState>[0]> = {}) {
  return deriveState({
    context: null,
    request: null,
    scheduled: false,
    expiredOnly: false,
    lms: null,
    lmsHasSubjectWork: false,
    ...overrides,
  });
}

const lmsStatus = (state: string): LmsStatus => ({
  state,
  provider: "google_classroom",
  connectionId: "conn-1",
  mappedCourseCount: 1,
  lastSuccessAt: "2026-08-05T00:00:00.000Z",
});

test("legacy teacher weekly upload derives TEACHER_CURRICULUM, not CLASSROOM_CONNECTED", () => {
  const state = derive({
    context: {
      curriculumSource: "teacher_uploaded_plan",
      sourceStatus: "legacy_active_upload",
      framework: "CCSS",
      fallbackUsed: false,
    },
  });
  assert.equal(state, "TEACHER_CURRICULUM");
});

test("a PUBLISHED teacher plan still derives CLASSROOM_CONNECTED", () => {
  const state = derive({
    context: { curriculumSource: "teacher_uploaded_plan", sourceStatus: "published" },
  });
  assert.equal(state, "CLASSROOM_CONNECTED");
});

test("published school/district curriculum derives DISTRICT_CONNECTED", () => {
  assert.equal(
    derive({ context: { curriculumSource: "school_curriculum", sourceStatus: "published" } }),
    "DISTRICT_CONNECTED",
  );
  assert.equal(
    derive({ context: { curriculumSource: "district_curriculum", sourceStatus: "published" } }),
    "DISTRICT_CONNECTED",
  );
});

test("every LMS_* state passes through when the learner has LMS subject work", () => {
  for (const state of [
    "LMS_CONNECTED",
    "LMS_SYNC_STALE",
    "LMS_PERMISSION_REQUIRED",
    "LMS_NO_MAPPED_COURSES",
    "LMS_PARTIAL_SYNC",
  ]) {
    assert.equal(derive({ lms: lmsStatus(state), lmsHasSubjectWork: true }), state);
  }
});

test("the LMS truth-state outranks a published teacher plan for that subject", () => {
  const state = derive({
    context: { curriculumSource: "teacher_uploaded_plan", sourceStatus: "published" },
    lms: lmsStatus("LMS_CONNECTED"),
    lmsHasSubjectWork: true,
  });
  assert.equal(state, "LMS_CONNECTED");
});

test("an LMS connection WITHOUT subject work never claims an LMS state", () => {
  const state = derive({
    context: { curriculumSource: "teacher_uploaded_plan", sourceStatus: "published" },
    lms: lmsStatus("LMS_CONNECTED"),
    lmsHasSubjectWork: false,
  });
  assert.equal(state, "CLASSROOM_CONNECTED");
});

test("request lifecycle states outrank the LMS pass-through", () => {
  assert.equal(
    derive({ request: { status: "IN_PROGRESS" }, lms: lmsStatus("LMS_CONNECTED"), lmsHasSubjectWork: true }),
    "TEACHER_WORKING",
  );
  assert.equal(
    derive({ request: { status: "NEEDS_REVIEW" }, lms: lmsStatus("LMS_CONNECTED"), lmsHasSubjectWork: true }),
    "NEEDS_REVIEW",
  );
});

test("an open request labels the row only while nothing published resolves", () => {
  assert.equal(derive({ request: { status: "SENT" } }), "TEACHER_REQUESTED");
  // A live published connection outranks a request-in-flight.
  assert.equal(
    derive({
      request: { status: "SENT" },
      context: { curriculumSource: "teacher_uploaded_plan", sourceStatus: "published" },
    }),
    "CLASSROOM_CONNECTED",
  );
});

// BX08: brain-svc's context on a break day whose preview comes from the skill
// graph — the class's assignment still governs, but no version is pinned, so
// the status is standards_catalogue and there is no unit or objective.
const skillGraphBreak = (curriculumSource: string, assignmentId: string | null = "asg-1") => ({
  curriculumSource,
  sourceStatus: "standards_catalogue",
  curriculumVersionId: null,
  activeUnit: null,
  objectiveDetails: [],
  framework: "CCSS",
  fallbackUsed: false,
  breakTarget: { mode: "summer_bridge", nextTermSource: "skill_graph" },
  provenance: { assignmentId, curriculumVersionId: null },
});

test("a skill-graph break preview keeps the class's connected state, also with an open request", () => {
  for (const request of [null, { status: "SENT" }, { status: "DELIVERED" }, { status: "ACCEPTED" }]) {
    assert.equal(derive({ context: skillGraphBreak("district_curriculum"), request }), "DISTRICT_CONNECTED");
    assert.equal(derive({ context: skillGraphBreak("school_curriculum"), request }), "DISTRICT_CONNECTED");
    assert.equal(derive({ context: skillGraphBreak("teacher_uploaded_plan"), request }), "CLASSROOM_CONNECTED");
  }
  // The request lifecycle states the teacher is acting on still outrank it,
  // and so does LMS subject work.
  assert.equal(
    derive({ context: skillGraphBreak("district_curriculum"), request: { status: "IN_PROGRESS" } }),
    "TEACHER_WORKING",
  );
  assert.equal(
    derive({
      context: skillGraphBreak("district_curriculum"),
      lms: lmsStatus("LMS_SYNC_STALE"),
      lmsHasSubjectWork: true,
    }),
    "LMS_SYNC_STALE",
  );
});

test("a break day without a live assignment never claims a connection", () => {
  // No assignment in provenance (a legacy weekly upload over the break).
  assert.equal(
    derive({ context: { ...skillGraphBreak("teacher_uploaded_plan", null), sourceStatus: "legacy_active_upload" } }),
    "TEACHER_CURRICULUM",
  );
  assert.equal(
    derive({ context: skillGraphBreak("district_curriculum", null), request: { status: "SENT" } }),
    "TEACHER_REQUESTED",
  );
  // Pre-CX7 contexts without an honesty verdict never claim alignment.
  assert.equal(derive({ context: skillGraphBreak("jurisdictional_curriculum") }), "ALIGNMENT_UNVERIFIED");
  // The same unpinned context on a school day (no breakTarget) is not a
  // published connection either.
  assert.equal(
    derive({ context: { ...skillGraphBreak("district_curriculum"), breakTarget: null }, request: { status: "SENT" } }),
    "TEACHER_REQUESTED",
  );
});

test("scheduled / expired-only assignment windows derive SCHEDULED / STALE_OR_EXPIRED", () => {
  assert.equal(derive({ scheduled: true }), "SCHEDULED");
  assert.equal(derive({ expiredOnly: true }), "STALE_OR_EXPIRED");
});

test("standards-only sources use honest states for jurisdictional and homeschool contexts", () => {
  const alignedHonesty = {
    state: "aligned",
    fallbackUsed: false,
    standardsStandIn: null,
    unverifiedStandards: ["unverified-code"],
  };
  for (const curriculumSource of ["jurisdictional_curriculum", "homeschool_framework"]) {
    const context = { curriculumSource, framework: "CCSS" };
    assert.equal(derive({ context: { ...context, honesty: alignedHonesty } }), "STANDARDS_ALIGNED");
    assert.equal(
      derive({ context: { ...context, honesty: { ...alignedHonesty, state: "label_only", fallbackUsed: true } } }),
      "LABEL_ONLY",
    );
    assert.equal(
      derive({
        context: {
          ...context,
          honesty: {
            ...alignedHonesty,
            state: "stand_in",
            fallbackUsed: true,
            standardsStandIn: { framework: "CCSS", reason: "jurisdiction unavailable" },
          },
        },
      }),
      "STANDARDS_STAND_IN",
    );
    assert.equal(
      derive({ context: { ...context, honesty: { ...alignedHonesty, state: "fallback", fallbackUsed: true } } }),
      "FALLBACK",
    );
    assert.equal(
      derive({
        context: {
          curriculumSource,
          honesty: { ...alignedHonesty, state: "fallback", fallbackUsed: true },
        },
      }),
      "NO_MATCH",
    );
    assert.equal(derive({ context }), "ALIGNMENT_UNVERIFIED");
  }
  assert.equal(
    derive({
      context: {
        curriculumSource: "jurisdictional_curriculum",
        framework: "CCSS",
        honesty: { ...alignedHonesty, fallbackUsed: true },
      },
    }),
    "ALIGNMENT_UNVERIFIED",
  );
});

test("no context derives NO_MATCH; grade-level fallback with a framework derives FALLBACK", () => {
  assert.equal(derive({}), "NO_MATCH");
  assert.equal(
    derive({ context: { curriculumSource: "grade_level_fallback", framework: "CCSS", fallbackUsed: true } }),
    "FALLBACK",
  );
  assert.equal(
    derive({ context: { curriculumSource: "grade_level_fallback", fallbackUsed: true } }),
    "NO_MATCH",
  );
});

// ── resolveLmsStatus (drizzle-shaped stub) ─────────────────────────────────

interface LmsWorld {
  connections?: Array<Record<string, unknown>>;
  mappedCourseCount?: number;
  syncLogs?: Array<Record<string, unknown>>;
}

/** Minimal drizzle chain: every builder method returns the builder; awaiting
 *  it (or .limit()) resolves the rows for the FROM table. */
function makeDb(world: LmsWorld) {
  function rowsFor(table: unknown): unknown[] {
    if (table === integrationConnections) return world.connections ?? [];
    if (table === externalLearnerAssignments) return [{ n: world.mappedCourseCount ?? 0 }];
    if (table === integrationSyncLogs) return world.syncLogs ?? [];
    return [];
  }
  function builder(rows: unknown[]) {
    const b: Record<string, unknown> = {
      where: () => b,
      innerJoin: () => b,
      orderBy: () => b,
      limit: () => Promise.resolve(rows),
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(rows).then(resolve, reject),
    };
    return b;
  }
  return {
    select: () => ({ from: (table: unknown) => builder(rowsFor(table)) }),
  };
}

const CONNECTION = { id: "conn-1", tenantId: "tenant-1", connectorId: "google_classroom", status: "active" };

test("resolveLmsStatus: no canonical LMS connection → null (never inferred from affiliation)", async () => {
  const status = await resolveLmsStatus(makeDb({ connections: [] }), "tenant-1", "learner-1");
  assert.equal(status, null);
});

test("resolveLmsStatus: connection in error → LMS_PERMISSION_REQUIRED", async () => {
  const status = await resolveLmsStatus(
    makeDb({ connections: [{ ...CONNECTION, status: "error" }] }),
    "tenant-1",
    "learner-1",
  );
  assert.equal(status?.state, "LMS_PERMISSION_REQUIRED");
  assert.equal(status?.provider, "google_classroom");
  assert.equal(status?.connectionId, "conn-1");
  assert.equal(status?.mappedCourseCount, 0);
});

test("resolveLmsStatus: healthy connection but nothing mapped → LMS_NO_MAPPED_COURSES", async () => {
  const status = await resolveLmsStatus(
    makeDb({ connections: [CONNECTION], mappedCourseCount: 0 }),
    "tenant-1",
    "learner-1",
  );
  assert.equal(status?.state, "LMS_NO_MAPPED_COURSES");
});

test("resolveLmsStatus: mapped courses but no successful sync ever → LMS_SYNC_STALE", async () => {
  const status = await resolveLmsStatus(
    makeDb({ connections: [CONNECTION], mappedCourseCount: 2, syncLogs: [] }),
    "tenant-1",
    "learner-1",
  );
  assert.equal(status?.state, "LMS_SYNC_STALE");
  assert.equal(status?.mappedCourseCount, 2);
  assert.equal(status?.lastSuccessAt, null);
});

test("resolveLmsStatus: recent completed sync → LMS_CONNECTED", async () => {
  const completedAt = new Date(Date.now() - 3600_000);
  const status = await resolveLmsStatus(
    makeDb({
      connections: [CONNECTION],
      mappedCourseCount: 2,
      syncLogs: [{ status: "completed", completedAt }],
    }),
    "tenant-1",
    "learner-1",
  );
  assert.equal(status?.state, "LMS_CONNECTED");
  assert.equal(status?.lastSuccessAt, completedAt.toISOString());
});

test("resolveLmsStatus: recent PARTIAL sync → LMS_PARTIAL_SYNC", async () => {
  const status = await resolveLmsStatus(
    makeDb({
      connections: [CONNECTION],
      mappedCourseCount: 1,
      syncLogs: [{ status: "partial", completedAt: new Date(Date.now() - 3600_000) }],
    }),
    "tenant-1",
    "learner-1",
  );
  assert.equal(status?.state, "LMS_PARTIAL_SYNC");
});

test("resolveLmsStatus: last success older than 48h → LMS_SYNC_STALE", async () => {
  const status = await resolveLmsStatus(
    makeDb({
      connections: [CONNECTION],
      mappedCourseCount: 1,
      syncLogs: [{ status: "completed", completedAt: new Date(Date.now() - 72 * 3600_000) }],
    }),
    "tenant-1",
    "learner-1",
  );
  assert.equal(status?.state, "LMS_SYNC_STALE");
});
