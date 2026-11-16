/**
 * P2 (D02 handoff): canonical scope binding on the serve pin.
 *
 * A tutor_served_surfaces row that states a sessionId/segmentId binding
 * (migration 0363) grades ONLY submits naming the same scope:
 *   - pinned submit with the bound session + step → receipt;
 *   - pinned submit naming another session, another step, or omitting the
 *     bound value → 409 stale_surface_revision (absent counts as mismatch);
 *   - unpinned (latest-serve) resolution never resolves a serve bound to a
 *     DIFFERENT session — plan-local surface ids cannot collide across
 *     sessions into a wrong key; with no resolvable serve the result stays
 *     honestly unreceipted;
 *   - rows with null bindings (pre-0363) keep the legacy
 *     tenant/learner/surface behaviour.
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

run("P2/D02: session/step binding on the serve pin", () => {
  it("bound pins grade only their own scope", async () => {
    const suffix = crypto.randomBytes(4).toString("hex");
    const { createDb, closeDb, tenants, users, learners, tutorServedSurfaces } = await import("@aivo/db");
    const { registerTutorSurfaceSubmitRoute } = await import("../src/routes/surfaceSubmit.js");
    const db = createDb(process.env.DATABASE_URL!);

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `p2 bind ${suffix}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `p2b-p-${suffix}@aivo.test`, name: "P", role: "PARENT" } as any)
      .returning();
    const [lUser] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `p2b-l-${suffix}@aivo.test`, name: "L", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: lUser.id, parentId: parent.id, name: "P2 Bind Learner", gradeLevel: "3" } as any)
      .returning();

    const surfaceId = `surface-recall-1`; // plan-local, shared across sessions
    const sessionA = `sess-${suffix}-a`;
    const sessionB = `sess-${suffix}-b`;
    // Session A's serve expects "opt-1"; session B's serve of the SAME
    // surface id expects "opt-2" and is newer.
    const [serveA] = await db
      .insert(tutorServedSurfaces)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        tutorKey: "nova",
        surfaceId,
        scoring: { mode: "exact", correctAnswer: "opt-1" },
        sessionId: sessionA,
        segmentId: "recall-1",
        contentVersion: "cv-a",
        createdAt: new Date(Date.now() - 60_000),
      } as any)
      .returning();
    await db.insert(tutorServedSurfaces).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      tutorKey: "nova",
      surfaceId,
      scoring: { mode: "exact", correctAnswer: "opt-2" },
      sessionId: sessionB,
      segmentId: "recall-1",
      contentVersion: "cv-b",
    } as any);

    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "svc", role: "service", tenantId: tenant.id, serviceName: "web-bff" };
    });
    registerTutorSurfaceSubmitRoute(app, db);
    await app.ready();

    const post = (payload: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url: "/api/tutor/surface-submit",
        payload: {
          learnerId: learner.id,
          tutorKey: "nova",
          surface: { id: surfaceId, type: "choice_grid", scoring: { mode: "exact" } },
          response: { surfaceId, selectedChoiceId: "opt-1" },
          ...payload,
        },
      });

    try {
      // Bound pin + matching scope → graded against session A's key.
      const ok = await post({
        operationId: `p2-${suffix}-ok`,
        servedSurfaceId: serveA.id,
        sessionId: sessionA,
        segmentId: "recall-1",
      });
      assert.equal(ok.statusCode, 200, ok.body);
      assert.equal(ok.json().correct, true, ok.body);
      assert.ok(ok.json().receiptId, "bound pin in scope mints a receipt");

      // Same pin, another session → refused, typed.
      const wrongSession = await post({
        operationId: `p2-${suffix}-ws`,
        servedSurfaceId: serveA.id,
        sessionId: sessionB,
        segmentId: "recall-1",
      });
      assert.equal(wrongSession.statusCode, 409, wrongSession.body);
      assert.equal(wrongSession.json().code, "stale_surface_revision");

      // Omitting a bound session is a mismatch (fail closed), as is a
      // foreign step.
      const noSession = await post({
        operationId: `p2-${suffix}-ns`,
        servedSurfaceId: serveA.id,
        segmentId: "recall-1",
      });
      assert.equal(noSession.statusCode, 409, noSession.body);
      const wrongStep = await post({
        operationId: `p2-${suffix}-wstep`,
        servedSurfaceId: serveA.id,
        sessionId: sessionA,
        segmentId: "recall-2",
      });
      assert.equal(wrongStep.statusCode, 409, wrongStep.body);

      // Unpinned resolution scoped to session A finds A's serve — the newer
      // session-B serve of the same surface id never becomes "latest" for A.
      const unpinnedA = await post({
        operationId: `p2-${suffix}-ua`,
        sessionId: sessionA,
        segmentId: "recall-1",
      });
      assert.equal(unpinnedA.statusCode, 200, unpinnedA.body);
      assert.equal(unpinnedA.json().correct, true, "session A's key graded, not B's");
      assert.ok(unpinnedA.json().receiptId);

      // Unpinned with NO session: every serve of this surface is
      // session-bound, so nothing resolves — honestly unreceipted.
      const unpinnedNone = await post({ operationId: `p2-${suffix}-un` });
      assert.equal(unpinnedNone.statusCode, 200, unpinnedNone.body);
      assert.equal(unpinnedNone.json().receiptId, null, unpinnedNone.body);
    } finally {
      const { and, eq } = await import("drizzle-orm");
      const { tutorScoringReceipts, tutorSurfaceOperations } = await import("@aivo/db");
      await db.delete(tutorSurfaceOperations).where(eq(tutorSurfaceOperations.learnerId, learner.id));
      await db.delete(tutorScoringReceipts).where(eq(tutorScoringReceipts.learnerId, learner.id));
      await db
        .delete(tutorServedSurfaces)
        .where(and(eq(tutorServedSurfaces.learnerId, learner.id), eq(tutorServedSurfaces.tenantId, tenant.id)));
      await db.delete(learners).where(eq(learners.id, learner.id));
      await app.close();
      await closeDb(db);
    }
  });
});
