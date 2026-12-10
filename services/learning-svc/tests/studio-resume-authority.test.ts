/** Studio resume must refer to the authorized learner, assignment and saved session. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { brainStates, learners, lessonStudioAssignments, lessonStudioGenerations } from "@aivo/db";
import { LESSON_STUDIO_FORMAT } from "@aivo/lesson-studio";
import { resolveStudioPlan, type StudioAssignmentRow } from "../src/services/lesson-studio-plan.js";
import { studioTodayResumeEntry } from "../src/services/lesson-studio-resume.js";

const tenantId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const learnerId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const assignmentId = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const scope = { tenantId, learnerId };
const assignment = {
  ...scope, id: assignmentId, assignmentId: "assignment", status: "active", tutorSlug: "nova",
  lessonSessionId: "current", authorizedGenerationId: "generation", approvalVersion: 1,
} as StudioAssignmentRow;
const dialect = new PgDialect();
const now = new Date("2026-12-09T08:00:00.000Z");

for (const [local, foreign, expected] of [
  ["declined", "approved", "pending_parent_approval"],
  ["approved", "declined", "profile_temporarily_unavailable"],
  [null, "approved", "no_brain_state"],
] as const) {
  test(`Studio resolves only the learner's own tenant approval (${local ?? "missing"})`, async () => {
    let profileReads = 0;
    const db = {
      select: () => ({ from: (table: unknown) => ({ where: (filter: SQL) => {
        const { sql, params } = dialect.sqlToQuery(filter);
        assert.ok(params.includes(learnerId));
        if (table === learners) return { limit: () => [{ id: learnerId }] };
        assert.equal(table, brainStates);
        const scoped = sql.includes('"tenant_id"') && params.includes(tenantId);
        const approvalStatus = scoped ? local : foreign;
        return { orderBy: () => ({ limit: () => approvalStatus ? [{ approvalStatus }] : [] }) };
      } }) }),
    };
    const result = await resolveStudioPlan(db, assignment, {
      lookupProfile: async () => {
        profileReads++;
        return { status: "temporarily_unavailable", error: "probe ends at the authorized profile lookup" };
      },
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, expected);
    assert.equal(profileReads, local === "approved" ? 1 : 0);
  });
}

async function resume(sessionId: string, generationId = "generation", completed = false) {
  const filters: Array<{ sql: string; params: unknown[] }> = [];
  let profileReads = 0;
  const db = { select: () => ({ from: (table: unknown) => ({ where: (filter: SQL) => ({ limit: () => {
    if (table === lessonStudioAssignments) return [assignment];
    if (table === lessonStudioGenerations) filters.push(dialect.sqlToQuery(filter));
    if (table === learners) profileReads++;
    return [];
  } }) }) }) };
  const sessionData = {
    format: LESSON_STUDIO_FORMAT, studio: {
      assignmentRowId: assignmentId, generationId, cursor: { stepIndex: 0, complete: completed },
      updatedAt: now.toISOString(), stepOccurrences: ["step-a"],
      steps: { "step-a": { revision: 3, savedAt: now.toISOString(), hintUsed: true, privateText: "do not project" } },
    },
  };
  const entry = await studioTodayResumeEntry(db, scope, { id: sessionId, sessionData, startedAt: now }, now);
  return { entry, filters, profileReads };
}

test("the generation read is scoped to the same tenant, learner and assignment", async () => {
  const { entry, filters, profileReads } = await resume("current");
  assert.equal(filters.length, 1);
  for (const value of [tenantId, learnerId, assignmentId, "generation"]) assert.ok(filters[0].params.includes(value));
  for (const column of ["tenant_id", "learner_id", "assignment_row_id", "generation_id"]) assert.ok(filters[0].sql.includes(`"${column}"`));
  assert.equal(profileReads, 0, "a missing generation must not resolve a new plan");
  assert.equal(entry?.resume.contentChanged, true);
  assert.equal(entry?.resume.workRevision, 3);
  assert.doesNotMatch(JSON.stringify(entry), /do not project/);
});

for (const [id, generationId] of [["replaced", "generation"], ["current", "superseded"]]) {
  test(`saved work on ${id}/${generationId} remains visible only as changed content`, async () => {
    const { entry, filters, profileReads } = await resume(id, generationId);
    assert.equal(entry?.resume.contentChanged, true);
    assert.equal(entry?.resume.helpUsed, true);
    assert.equal(entry?.resume.stepId, "step-a");
    assert.equal(filters.length, 0);
    assert.equal(profileReads, 0);
  });
}

test("a completed Studio cursor is never offered again", async () => {
  assert.equal((await resume("current", "generation", true)).entry, null);
});
