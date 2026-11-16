/**
 * B04 (BR05): GET /api/tutors/:tutorKey/availability answers from the REAL
 * authorities, with typed states — never the static capability list.
 *
 * Pins:
 *   - content state comes from the planner's own resolver (available for a
 *     band with reviewed candidates; unsupported_band outside the tutor's
 *     declared scope);
 *   - the agentic surface reads disabled while the rollout flag is off, and
 *     unreviewed when the flag is on but the evidence gate has no current
 *     scorecard — the flag can never substitute for evidence;
 *   - a persisted per-tool kill switch surfaces that exact tool as disabled
 *     with the operator's reason, while every other tool stays available;
 *   - with a learnerId the same scope gate as a session open applies (a
 *     service caller scoped to the wrong tenant is refused);
 *   - an unknown tutor is a 404.
 *
 * DB-gated: skips without DATABASE_URL.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const run = SKIP ? describe.skip : describe;

// The per-learner entitlement gate is exercised as "allowed" via the dev
// ungated switch; the gate's own denial logic has its own suites.
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";

async function buildApp(auth: Record<string, unknown>) {
  const { createDb } = await import("@aivo/db");
  const { registerTutorAvailabilityRoutes } = await import("../src/routes/tutorAvailability.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerTutorAvailabilityRoutes(app, db);
  await app.ready();
  return { app, db };
}

describe("B04: requested band codes map onto the tutor's declared grades", () => {
  it("covers learner band codes and single grades, never undeclared bands", async () => {
    const { declaredGradesInBand } = await import("../src/routes/tutorAvailability.js");
    const { getTutorDefinition } = await import("../src/modes/registry.js");
    const nova = getTutorDefinition("nova")!.gradeBands;
    assert.deepEqual(declaredGradesInBand("g35", nova), ["3", "4", "5"]);
    assert.deepEqual(declaredGradesInBand("k2", nova), ["K", "1", "2"]);
    assert.deepEqual(declaredGradesInBand("g68", nova), ["6", "7", "8"]);
    assert.deepEqual(declaredGradesInBand("g912", nova), ["9", "10", "11", "12"]);
    assert.deepEqual(declaredGradesInBand("preK", nova), ["PRE_K"]);
    assert.deepEqual(declaredGradesInBand("K", nova), ["K"]);
    assert.deepEqual(declaredGradesInBand("3", nova), ["3"]);
    assert.deepEqual(declaredGradesInBand("ADULT", nova), []);
    assert.deepEqual(declaredGradesInBand("g99", nova), []);
    assert.deepEqual(declaredGradesInBand("g35", ["K", "1", "2"]), []);
    assert.deepEqual(declaredGradesInBand("g35", ["4", "5"]), ["4", "5"]);
  });
});

run("B04: per-tutor effective availability", () => {
  it("reports typed states from the real authorities", async () => {
    const { app, db } = await buildApp({ sub: "svc", role: "service", serviceName: "web-bff" });
    const { closeDb, tutorAgentToolControls } = await import("@aivo/db");
    const { _resetTutorLifecycleCacheForTest } = await import("../src/agent/tutor-lifecycle.js");
    const { getTutorDefinition } = await import("../src/modes/registry.js");
    const flagBefore = process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
    try {
      // ── Content: nova K has reviewed candidates; ADULT is undeclared. ──
      delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
      const k = await app.inject({ method: "GET", url: "/api/tutors/nova/availability?gradeBand=K" });
      assert.equal(k.statusCode, 200, k.body);
      const kBody = k.json();
      assert.equal(kBody.content.state, "available");
      assert.ok(kBody.content.sources.length > 0);
      // Flag off → the agentic surface is operator-disabled, with a reason.
      assert.equal(kBody.agenticSession.state, "disabled");
      assert.match(kBody.agenticSession.reason, /flag/i);
      // Every declared tool is reported individually.
      const def = getTutorDefinition("nova")!;
      assert.equal(kBody.tools.length, def.toolset!.length);
      assert.ok(kBody.tools.every((t: any) => t.state === "available"));

      const adult = await app.inject({
        method: "GET",
        url: "/api/tutors/nova/availability?gradeBand=ADULT",
      });
      assert.equal(adult.json().content.state, "unsupported_band");

      // Learner profiles send band codes (k2, g35): inside nova's declared grades,
      // so the content authority answers instead of unsupported_band.
      const k2 = await app.inject({ method: "GET", url: "/api/tutors/nova/availability?gradeBand=k2" });
      assert.equal(k2.statusCode, 200, k2.body);
      assert.equal(k2.json().gradeBand, "k2");
      assert.equal(k2.json().content.state, "available", k2.body);
      const g35 = await app.inject({ method: "GET", url: "/api/tutors/nova/availability?gradeBand=g35" });
      assert.equal(g35.statusCode, 200, g35.body);
      assert.notEqual(g35.json().content.state, "unsupported_band", g35.body);

      // ── Flag on, no scorecard → unreviewed (flag never substitutes). ──
      process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = "true";
      const gated = await app.inject({ method: "GET", url: "/api/tutors/nova/availability" });
      assert.equal(gated.json().agenticSession.state, "unreviewed", gated.body);

      // ── Kill switch: exactly that tool reads disabled with the reason. ──
      const toolId = def.toolset![0];
      await db
        .insert(tutorAgentToolControls)
        .values({
          tutorKey: "nova",
          toolId,
          disabled: true,
          reason: "b04 test kill switch",
          updatedBy: "b04-test@aivo.test",
        } as any)
        .onConflictDoUpdate?.({
          target: [tutorAgentToolControls.tutorKey, tutorAgentToolControls.toolId],
          set: { disabled: true, reason: "b04 test kill switch" },
        })
        .catch(async () => {
          // Fallback when no upsert target exists: plain insert.
          await db.insert(tutorAgentToolControls).values({
            tutorKey: "nova",
            toolId,
            disabled: true,
            reason: "b04 test kill switch",
            updatedBy: "b04-test@aivo.test",
          } as any);
        });
      _resetTutorLifecycleCacheForTest();
      const killed = await app.inject({ method: "GET", url: "/api/tutors/nova/availability" });
      const killedTool = killed.json().tools.find((t: any) => t.toolId === toolId);
      assert.equal(killedTool?.state, "disabled");
      assert.equal(killedTool?.reason, "b04 test kill switch");
      const others = killed.json().tools.filter((t: any) => t.toolId !== toolId);
      assert.ok(others.every((t: any) => t.state === "available"));

      // Cleanup the kill switch.
      const { and, eq } = await import("drizzle-orm");
      await db
        .delete(tutorAgentToolControls)
        .where(
          and(eq(tutorAgentToolControls.tutorKey, "nova"), eq(tutorAgentToolControls.toolId, toolId)),
        );
      _resetTutorLifecycleCacheForTest();

      // ── Unknown tutor → 404. ───────────────────────────────────────────
      const unknown = await app.inject({ method: "GET", url: "/api/tutors/nope/availability" });
      assert.equal(unknown.statusCode, 404);
    } finally {
      if (flagBefore === undefined) delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
      else process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = flagBefore;
      await app.close();
      await closeDb(db);
    }
  });

  it("learner-scoped answers enforce the session scope gate", async () => {
    const suffix = crypto.randomBytes(4).toString("hex");
    const { createDb, closeDb, tenants, users, learners } = await import("@aivo/db");
    const seedDb = createDb(process.env.DATABASE_URL!);
    const [tenant] = await seedDb
      .insert(tenants)
      .values({ name: `b04 tenant ${suffix}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parent] = await seedDb
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `b04-parent-${suffix}@aivo.test`,
        name: "B04 Parent",
        role: "PARENT",
      } as any)
      .returning();
    const [learnerUser] = await seedDb
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `b04-learner-${suffix}@aivo.test`,
        name: "B04 Learner",
        role: "LEARNER",
      } as any)
      .returning();
    const [learner] = await seedDb
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: learnerUser.id,
        parentId: parent.id,
        name: "B04 Learner",
        gradeLevel: "3",
      } as any)
      .returning();

    // Correctly scoped named service: allowed, with a session verdict.
    const scoped = await buildApp({
      sub: "svc",
      role: "service",
      serviceName: "web-bff",
      tenantId: tenant.id,
    });
    // Wrong tenant scope: refused before any entitlement fact leaks.
    const foreign = await buildApp({
      sub: "svc",
      role: "service",
      serviceName: "web-bff",
      tenantId: crypto.randomUUID(),
    });
    try {
      const ok = await scoped.app.inject({
        method: "GET",
        url: `/api/tutors/nova/availability?gradeBand=3&learnerId=${learner.id}`,
      });
      assert.equal(ok.statusCode, 200, ok.body);
      assert.equal(ok.json().session?.state, "allowed");

      const denied = await foreign.app.inject({
        method: "GET",
        url: `/api/tutors/nova/availability?learnerId=${learner.id}`,
      });
      assert.equal(denied.statusCode, 403, denied.body);
    } finally {
      await scoped.app.close();
      await foreign.app.close();
      await closeDb(scoped.db);
      await closeDb(foreign.db);
      const { eq } = await import("drizzle-orm");
      await seedDb.delete(learners).where(eq(learners.id, learner.id));
      await closeDb(seedDb);
    }
  });
});
