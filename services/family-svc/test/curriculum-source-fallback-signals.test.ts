import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  curriculumFallbackForHubState,
  sweepCurriculumSourceFallbackSignals,
} from "../src/lib/curriculum-source-fallback-signals.js";
import { deriveState } from "../src/routes/curriculum-hub.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
let shared: { db: any; schema: any; teardown: () => Promise<void> } | null = null;

async function bootstrap() {
  if (shared) return shared;
  const schema = await import("@aivo/db");
  const { db, teardown } = await schema.provisionTestDatabase();
  shared = { db, schema, teardown };
  return shared;
}

after(async () => {
  if (shared) await shared.teardown();
  shared = null;
});

async function makeLearner(db: any, schema: any, tenantId: string, mode: string) {
  const [parent] = await db
    .insert(schema.users)
    .values({ tenantId, name: "Curriculum Parent", role: "PARENT", email: `${RUN}-${mode}-parent@test.local` } as any)
    .returning();
  const [user] = await db
    .insert(schema.users)
    .values({ tenantId, name: "Curriculum Learner", role: "LEARNER", email: `${RUN}-${mode}-learner@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({
      tenantId,
      userId: user.id,
      parentId: parent.id,
      name: "Curriculum Learner",
      schoolingMode: mode,
    } as any)
    .returning();
  return { parent, user, learner };
}

test("curriculum fallback sweep emits each honest kind, enrollment action, and stable weekly idempotency key against Postgres", { skip: SKIP }, async () => {
  const { db, schema } = await bootstrap();
  const { eq, inArray } = await import("drizzle-orm");
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `fallback-signal-${RUN}`, type: "B2C_FAMILY" })
    .returning();
  const home = await makeLearner(db, schema, tenant.id, "homeschool");
  const school = await makeLearner(db, schema, tenant.id, "in_school");
  const contexts = new Map<string, any>([
    [`${home.learner.id}:math`, {
      curriculumSource: "jurisdictional_curriculum",
      framework: "CCSS",
      honesty: { state: "label_only" },
    }],
    [`${home.learner.id}:reading`, {
      curriculumSource: "jurisdictional_curriculum",
      framework: "CCSS",
      honesty: { state: "stand_in" },
    }],
    [`${home.learner.id}:science`, {
      curriculumSource: "jurisdictional_curriculum",
      framework: null,
      honesty: { state: "fallback" },
    }],
    [`${home.learner.id}:social_studies`, {
      curriculumSource: "teacher_uploaded_plan",
      sourceStatus: "legacy_active_upload",
      objectiveDetails: [
        { mappingStatus: "proposed" },
        { mappingStatus: "unmapped" },
        { mappingStatus: "confirmed" },
      ],
    }],
    [`${school.learner.id}:math`, {
      curriculumSource: "jurisdictional_curriculum",
      framework: "CCSS",
      honesty: { state: "label_only" },
    }],
  ]);
  const calls: Array<{ learnerId: string; idempotencyKey: string; signals: any[] }> = [];
  const options = {
    now: new Date(),
    learnerIds: [home.learner.id, school.learner.id],
    contextFor: async (learnerId: string, subject: string) => contexts.get(`${learnerId}:${subject}`) ?? null,
    send: async (input: { learnerId: string; idempotencyKey: string; signals: any[] }) => {
      calls.push(input);
      return true;
    },
  };
  try {
    const first = await sweepCurriculumSourceFallbackSignals(db, options);
    const firstCalls = calls.slice();
    const second = await sweepCurriculumSourceFallbackSignals(db, options);
    assert.equal(first.signals, 5);
    assert.equal(first.delivered, 5);
    assert.equal(second.signals, 5);
    assert.deepEqual(
      calls.slice(firstCalls.length).map((call) => call.idempotencyKey),
      firstCalls.map((call) => call.idempotencyKey),
    );
    const allSignals = firstCalls.flatMap((call) => call.signals);
    assert.deepEqual(
      new Set(allSignals.map((signal) => signal.metadata.fallbackKind)),
      new Set(["label_only", "stand_in", "grade_level_fallback", "unmapped_objectives"]),
    );
    assert.equal(
      allSignals.find((signal) => signal.metadata.fallbackKind === "unmapped_objectives")?.metadata.unmappedObjectiveCount,
      2,
    );
    assert.equal(
      firstCalls.find((call) => call.learnerId === home.learner.id)?.signals[0]?.metadata.schoolEnrolled,
      false,
    );
    assert.equal(
      firstCalls.find((call) => call.learnerId === school.learner.id)?.signals[0]?.metadata.schoolEnrolled,
      true,
    );
  } finally {
    const missingHonestyContext = {
      curriculumSource: "jurisdictional_curriculum",
      framework: "CCSS",
      honesty: null,
    };
    const unverifiedState = deriveState({
      context: missingHonestyContext,
      request: null,
      scheduled: false,
      expiredOnly: false,
      lms: null,
      lmsHasSubjectWork: false,
    });
    assert.equal(unverifiedState, "ALIGNMENT_UNVERIFIED");
    assert.equal(
      curriculumFallbackForHubState(unverifiedState, missingHonestyContext),
      null,
    );
    assert.equal(
      curriculumFallbackForHubState("NO_MATCH", {
        honesty: null,
        fallbackUsed: false,
        curriculumSource: null,
      }),
      null,
    );
    assert.equal(curriculumFallbackForHubState("LABEL_ONLY", { honesty: null }), null);
    assert.equal(curriculumFallbackForHubState("STANDARDS_STAND_IN", { honesty: null }), null);
    await db.delete(schema.learners).where(inArray(schema.learners.id, [home.learner.id, school.learner.id]));
    await db.delete(schema.users).where(inArray(schema.users.id, [home.parent.id, home.user.id, school.parent.id, school.user.id]));
    await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
  }
});
