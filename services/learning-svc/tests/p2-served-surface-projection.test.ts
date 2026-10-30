/**
 * P2 (D02 handoff): the learning session read projects its PERSISTED serve
 * pins — never recomputed, never joined client side.
 *
 *   - GET /api/learning/sessions/:sessionId returns
 *     `servedSurfaces: [{surfaceId, servedSurfaceId}]` for the
 *     tutor_served_surfaces rows bound to THAT session;
 *   - a session with no pins (served before pin persistence) carries no
 *     servedSurfaces key at all — absence is honest, never an empty guess;
 *   - the redacted stagePlan still carries no answer keys alongside the pins.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { buildStagePlan, servedSurfaceSpecsFrom } from "../src/services/stageplan-builder.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

const SAMPLE = `# Counting by tens

Counting by tens is a fast way to count big groups. Instead of one, two, three, we jump: ten, twenty, thirty.

## Why it helps

When you count coins or stars, grouping by ten saves time and keeps you from losing your place.

Let's try it together with a row of ten blocks.`;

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

test("the session read projects persisted serve pins; pinless sessions stay pinless", { skip: SKIP }, async () => {
  const { tenants, users, learners, lessonSessions, tutorServedSurfaces } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `p2-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "P2 Parent", email: `p2-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "P2 Learner", email: `p2-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "P2 Learner", gradeLevel: "3" } as any)
    .returning();
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });

  // The STORED (keyed) plan this session served.
  const stagePlan = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens" });
  const specs = servedSurfaceSpecsFrom(stagePlan.beats as unknown[]);
  assert.ok(specs.length > 0, "fixture content yields pinnable surfaces");

  const [session] = await db
    .insert(lessonSessions)
    .values({
      tenantId: t.id,
      learnerId: learner.id,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Math",
      status: "CONTENT_READY",
      sessionData: { stagePlan },
    } as any)
    .returning();

  // The pins the serve recorded (what the create flow persists).
  const pinRows = await db
    .insert(tutorServedSurfaces)
    .values(
      specs.map((s) => ({
        tenantId: t.id,
        learnerId: learner.id,
        tutorKey: "nova",
        surfaceId: s.surfaceId,
        scoring: s.scoring,
        sessionId: session.id,
        segmentId: s.segmentId,
        contentVersion: "cv-test",
      })),
    )
    .returning({ id: tutorServedSurfaces.id, surfaceId: tutorServedSurfaces.surfaceId });

  const res = await app.inject({
    method: "GET",
    url: `/api/learning/sessions/${session.id}`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(res.statusCode, 200, res.body.slice(0, 400));
  const body = res.json();
  assert.ok(Array.isArray(body.servedSurfaces), "pins are projected");
  assert.deepEqual(
    [...body.servedSurfaces].sort((a: any, b: any) => a.surfaceId.localeCompare(b.surfaceId)),
    pinRows
      .map((r: any) => ({ surfaceId: r.surfaceId, servedSurfaceId: r.id }))
      .sort((a: any, b: any) => a.surfaceId.localeCompare(b.surfaceId)),
    "projected pins are the persisted rows, verbatim",
  );
  // The wire plan next to the pins still carries no keys.
  assert.doesNotMatch(JSON.stringify(body.stagePlan), /"correct(Answer)?"|"gradingKey"/);

  // A session served before pin persistence carries no servedSurfaces key.
  const [bare] = await db
    .insert(lessonSessions)
    .values({
      tenantId: t.id,
      learnerId: learner.id,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Math",
      status: "CONTENT_READY",
      sessionData: { stagePlan },
    } as any)
    .returning();
  const bareRes = await app.inject({
    method: "GET",
    url: `/api/learning/sessions/${bare.id}`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(bareRes.statusCode, 200, bareRes.body.slice(0, 400));
  assert.equal("servedSurfaces" in bareRes.json(), false, "no pins → no servedSurfaces key");
});
