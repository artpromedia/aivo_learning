/**
 * B05 (frontend audit F09) — the speak-step `speechTarget` survives the REAL
 * prepare payload: a Lingua serve's wire lesson carries the target language
 * on every speak step (the step serializer/projection must not strip it),
 * so the client can call TTS with speechTarget.lang independent of the UI
 * locale. Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("a Lingua serve's wire payload keeps speechTarget on speak steps", { skip: SKIP }, async () => {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const grade = "3";
  const [t] = await db.insert(tenants).values({ name: `b05i-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `b05i-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "L", email: `b05i-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "L", gradeLevel: grade } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: grade, delivery_level: grade },
    approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });

  // The served Lingua template can rotate; across a few fresh serves at
  // least one carries speak steps, and EVERY served speak step must carry
  // its target language on the wire.
  let sawSpeakStep = false;
  for (let i = 0; i < 4 && !sawSpeakStep; i++) {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: learner.id, tutorSlug: "lingua", startFresh: true },
    });
    const body = res.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
    const speakSteps = (body.lesson.steps as Array<Record<string, unknown>>).filter((s) => s.kind === "speak");
    for (const step of speakSteps) {
      const target = step.speechTarget as { lang?: string } | undefined;
      assert.equal(target?.lang, "es-ES", `speak step ${step.id} kept speechTarget on the prepare payload`);
      sawSpeakStep = true;
    }
  }
  assert.ok(sawSpeakStep, "at least one Lingua serve carried speak steps");
});
