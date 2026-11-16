/**
 * B02.10 + B09 handoff: operator status endpoints answer from the planner's
 * and runtime's own authorities.
 *
 * Pins:
 *   - /api/tutors/coverage-matrix serves the resolver-computed matrix with
 *     the CMS catalog included and every cell present;
 *   - /api/tutors/certification-state reports the deployed evidence-gate
 *     decision (flag off → blocked with the flag reason; flag on without a
 *     verified scorecard → blocked with the gate reason) and persisted
 *     lifecycle rows — never a certification minted from CI success;
 *   - auth: anonymous service callers are refused; a customer role is
 *     refused with the canonical ai.read denial; SECURITY (ai:read) and a
 *     named service pass.
 *
 * DB-gated: skips without DATABASE_URL.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const run = SKIP ? describe.skip : describe;

async function buildApp(auth: Record<string, unknown> | null) {
  const { createDb } = await import("@aivo/db");
  const { registerTutorOpsStatusRoutes } = await import("../src/routes/tutorOpsStatus.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  if (auth) {
    app.addHook("onRequest", async (req) => {
      (req as any).auth = auth;
    });
  }
  registerTutorOpsStatusRoutes(app, db);
  await app.ready();
  return { app, db };
}

run("B02.10/B09: tutor ops status endpoints", () => {
  it("serves the coverage matrix from the planner authority to authorized callers", async () => {
    const { _resetCoverageMatrixCacheForTest } = await import("../src/routes/tutorOpsStatus.js");
    _resetCoverageMatrixCacheForTest();
    const named = await buildApp({ sub: "svc", role: "service", serviceName: "web-bff" });
    const anonymous = await buildApp({ sub: "svc", role: "service" });
    const { closeDb } = await import("@aivo/db");
    const { signJWT } = await import("@aivo/security");
    try {
      const res = await named.app.inject({ method: "GET", url: "/api/tutors/coverage-matrix" });
      assert.equal(res.statusCode, 200, res.body);
      const matrix = res.json();
      assert.equal(matrix.includesCmsCatalog, true);
      assert.ok(matrix.summary.total > 0);
      assert.equal(matrix.cells.length, matrix.summary.total);

      const denied = await anonymous.app.inject({ method: "GET", url: "/api/tutors/coverage-matrix" });
      assert.equal(denied.statusCode, 403, denied.body);

      // Human callers go through the canonical capability decision.
      const teacher = `Bearer ${await signJWT({ sub: "t", role: "TEACHER", email: "t@aivo.test" } as any)}`;
      const human = await buildApp(null);
      try {
        const customer = await human.app.inject({
          method: "GET",
          url: "/api/tutors/coverage-matrix",
          headers: { authorization: teacher },
        });
        assert.equal(customer.statusCode, 403, customer.body);
        assert.equal(customer.json().required_capability, "ai.read");

        const security = `Bearer ${await signJWT({ sub: "s", role: "SECURITY", email: "s@aivo.test" } as any)}`;
        const operator = await human.app.inject({
          method: "GET",
          url: "/api/tutors/coverage-matrix",
          headers: { authorization: security },
        });
        assert.equal(operator.statusCode, 200, operator.body);
      } finally {
        await human.app.close();
        await closeDb(human.db);
      }
    } finally {
      await named.app.close();
      await anonymous.app.close();
      await closeDb(named.db);
      await closeDb(anonymous.db);
    }
  });

  it("certification-state reports the evidence gate honestly", async () => {
    const flagBefore = process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
    const gateBefore = process.env.TUTOR_AGENTIC_ENABLED;
    const { _resetAgenticGateForTest } = await import("../src/agent/eval-gate.js");
    const { _resetTutorLifecycleCacheForTest } = await import("../src/agent/tutor-lifecycle.js");
    const { closeDb, tutorAgentLifecycle } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { app, db } = await buildApp({ sub: "svc", role: "service", serviceName: "web-bff" });
    try {
      // Flag off → blocked with the operator-flag reason.
      delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
      const off = await app.inject({ method: "GET", url: "/api/tutors/certification-state" });
      assert.equal(off.statusCode, 200, off.body);
      assert.equal(off.json().state, "blocked");
      assert.match(off.json().gate.reason, /flag/i);
      assert.match(off.json().authority, /never maps generic CI/);

      // Flag on but no verified scorecard → still blocked, with the gate's
      // own reason: the flag can never substitute for evidence.
      process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = "true";
      delete process.env.TUTOR_AGENTIC_ENABLED;
      _resetAgenticGateForTest();
      const unproven = await app.inject({ method: "GET", url: "/api/tutors/certification-state" });
      assert.equal(unproven.json().state, "blocked");
      assert.equal(unproven.json().gate.enabled, false);
      assert.equal(unproven.json().gate.scorecardSha, null);

      // A persisted lifecycle row is reported verbatim.
      await db
        .insert(tutorAgentLifecycle)
        .values({
          tutorKey: "nova",
          stage: "shadow",
          rolloutPercent: 5,
          recertRequired: true,
          reason: "b02 ops test",
          updatedBy: "b02-test@aivo.test",
        } as any)
        .onConflictDoNothing();
      _resetTutorLifecycleCacheForTest();
      const withRow = await app.inject({ method: "GET", url: "/api/tutors/certification-state" });
      const nova = withRow.json().lifecycles.find((l: any) => l.tutorKey === "nova");
      assert.equal(nova?.stage, "shadow");
      assert.equal(nova?.recertRequired, true);
      await db.delete(tutorAgentLifecycle).where(eq(tutorAgentLifecycle.tutorKey, "nova"));
      _resetTutorLifecycleCacheForTest();
    } finally {
      if (flagBefore === undefined) delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
      else process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = flagBefore;
      if (gateBefore === undefined) delete process.env.TUTOR_AGENTIC_ENABLED;
      else process.env.TUTOR_AGENTIC_ENABLED = gateBefore;
      _resetAgenticGateForTest();
      await app.close();
      await closeDb(db);
    }
  });
});
