import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as s from "@aivo/db";
import { eq } from "drizzle-orm";
import {
  allocateDayWorkload,
  civilDayWindow,
} from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { readLearnerDayContext } from "../src/services/learner-day-context.js";
import { readSpeechCapturePolicy } from "../src/services/speech-capture-policy.js";
import {
  learnerCapturePolicySchema,
  learnerDayContextSchema,
} from "../src/routes/next-stage-schemas.js";
const skip = dbSuiteSkip();
async function roundTrip(schema: any, payload: unknown) {
  const Fastify = (await import("fastify")).default;
  const app = Fastify({ logger: false });
  try {
    app.get("/read", { schema }, async () => payload);
    const result = await app.inject("/read");
    assert.equal(result.statusCode, 200, result.body);
    assert.deepEqual(result.json(), JSON.parse(JSON.stringify(payload)));
  } finally {
    await app.close();
  }
}
async function seed() {
  const db = s.createDb(process.env.DATABASE_URL!);
  const [tenant] = await db
    .insert(s.tenants)
    .values({ name: "N2/N3 synthetic", type: "B2C_FAMILY" } as any)
    .returning();
  const [user] = await db
    .insert(s.users)
    .values({
      tenantId: tenant.id,
      name: "Synthetic",
      role: "LEARNER",
      email: `${randomUUID()}@test.local`,
      timezone: "America/Chicago",
    } as any)
    .returning();
  const [learner] = await db
    .insert(s.learners)
    .values({
      tenantId: tenant.id,
      userId: user.id,
      parentId: user.id,
      name: "Synthetic",
    } as any)
    .returning();
  return { db, tenant, user, learner };
}
test(
  "T04/T06 canonical capture policy rechecks purpose consent, active persisted turn and response language",
  { skip },
  async () => {
    const { db, tenant, learner } = await seed();
    const previous = process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE;
    process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = "true";
    try {
      const shell = {
        lesson: {
          steps: [
            { id: "turn-A", kind: "speak" },
            { id: "turn-B", kind: "speak" },
          ],
          languages: { responseLanguage: "ar" },
        },
        state: { stepIndex: 0, responseMethod: "voice", paused: false },
      };
      const [session] = await db
        .insert(s.lessonSessions)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          tutorSku: "nova",
          subject: "math",
          status: "IN_PROGRESS",
          contentType: "LESSON",
          sessionData: { lessonShell: shell },
        } as any)
        .returning();
      const input = { sessionId: session.id, turnId: "turn-A" };
      assert.equal(
        (await readSpeechCapturePolicy(db, learner.id, input)).allowed,
        false,
      );
      const [consent] = await db
        .insert(s.consents)
        .values({
          tenantId: tenant.id,
          subjectId: learner.id,
          consentType: "speech_capture",
          granted: true,
        })
        .returning();
      assert.equal(
        (await readSpeechCapturePolicy(db, learner.id, input)).responseLanguage,
        "ar",
      );
      await roundTrip(
        learnerCapturePolicySchema,
        await readSpeechCapturePolicy(db, learner.id, input),
      );
      await roundTrip(
        learnerCapturePolicySchema,
        await readSpeechCapturePolicy(db, learner.id, { legacy: "true" }),
      );
      assert.equal(
        (await readSpeechCapturePolicy(db, learner.id, { legacy: "true" }))
          .allowed,
        true,
      );
      shell.state.stepIndex = 1;
      await db
        .update(s.lessonSessions)
        .set({ sessionData: { lessonShell: shell } })
        .where(eq(s.lessonSessions.id, session.id));
      assert.equal(
        (await readSpeechCapturePolicy(db, learner.id, input)).allowed,
        false,
      );
      await db
        .update(s.consents)
        .set({ revokedAt: new Date() })
        .where(eq(s.consents.id, consent.id));
      assert.equal(
        (await readSpeechCapturePolicy(db, learner.id, { legacy: "true" }))
          .allowed,
        false,
      );
      assert.equal(
        (
          await readSpeechCapturePolicy(db, learner.id, {
            sessionId: session.id,
            turnId: "turn-B",
          })
        ).allowed,
        false,
      );
    } finally {
      if (previous === undefined)
        delete process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE;
      else process.env.AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE = previous;
      await (db as any).$client?.end?.();
    }
  },
);
test(
  "T07/T08 saved family capacity, school work and completed activity constrain the same local day",
  { skip },
  async () => {
    const { db, tenant, user, learner } = await seed();
    const now = new Date("2026-10-20T00:30:00Z");
    await db.insert(s.holidayLearningPreferences).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      parentId: user.id,
      timezone: "America/Chicago",
      maxMinutesPerDay: 15,
      restDays: ["2026-10-19"],
    });
    await db.insert(s.teacherLessonAssignments).values({
      tenantId: tenant.id,
      teacherId: user.id,
      title: "Synthetic school work",
      subject: "math",
      learnerIds: [learner.id],
      metadata: { estimatedMinutes: 20 },
      dueAt: new Date(now.getTime() + 60 * 60_000),
    });
    await db.insert(s.lessonSessions).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      tutorSku: "nova",
      subject: "math",
      status: "COMPLETED",
      contentType: "LESSON",
      durationSeconds: 600,
      completedAt: new Date(now.getTime() - 30 * 60_000),
    } as any);
    const context = await readLearnerDayContext(db, learner.id, tenant.id, now);
    await roundTrip(learnerDayContextSchema, context);
    assert.equal(context.availableMinutes, 15);
    assert.equal(context.assignments.length, 1);
    assert.equal(context.completed[0].minutes, 10);
    const window = civilDayWindow(now, context.timezone);
    assert.equal(window.day, "2026-10-19");
    const plan = allocateDayWorkload({
      availableMinutes: context.availableMinutes,
      completedMinutes: context.completed[0].minutes,
      restDay: context.restDays.includes(window.day),
      items: [
        ...context.assignments.map((a: any) => ({ ...a, priority: 0 })),
        ...Array.from({ length: 10 }, (_, i) => ({
          id: `review:${i}`,
          minutes: 3,
          required: false,
          priority: 1,
        })),
      ],
    });
    assert.equal(plan.recommendedMinutes, 0);
    assert.equal(plan.conflict?.kind, "adult_reprioritization_required");
    assert.equal(plan.requiredIds.length, 1);
    await (db as any).$client?.end?.();
  },
);
