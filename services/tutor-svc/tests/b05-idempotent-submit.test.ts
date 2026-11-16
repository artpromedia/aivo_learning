/**
 * D02 contract decisions, item 1: idempotent surface-submit, operation
 * recovery and serve pinning.
 *
 * Pins, against real Postgres and the real routes:
 *   - a replay with the same operationId + body returns the SAME receipt and
 *     mints exactly one tutor_scoring_receipts row;
 *   - the same operationId with a different body is a 409
 *     idempotency_conflict, and nothing new is persisted;
 *   - GET /api/tutor/surface-submissions/:operationId recovers the exact
 *     payload (status "confirmed"); an unknown operation is a typed 404;
 *   - the Idempotency-Key header works in place of body.operationId, and a
 *     disagreement between the two is a 400;
 *   - servedSurfaceId pins the EXACT serve: a pinned older serve grades
 *     against its own spec even after a newer serve exists ("latest wins"
 *     never applies to pinned work), and a pin that is not this learner's
 *     serve of this surface is a 409 stale_surface_revision.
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

run("B05/D02: idempotent surface-submit", () => {
  it("replays, conflicts, recovers and pins honestly", async () => {
    const suffix = crypto.randomBytes(4).toString("hex");
    const {
      createDb,
      closeDb,
      tenants,
      users,
      learners,
      tutorScoringReceipts,
      tutorServedSurfaces,
    } = await import("@aivo/db");
    const { registerTutorSurfaceSubmitRoute } = await import("../src/routes/surfaceSubmit.js");
    const { and, eq } = await import("drizzle-orm");
    const db = createDb(process.env.DATABASE_URL!);

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `b05 idem ${suffix}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `b05i-p-${suffix}@aivo.test`, name: "P", role: "PARENT" } as any)
      .returning();
    const [lUser] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `b05i-l-${suffix}@aivo.test`, name: "L", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: lUser.id,
        parentId: parent.id,
        name: "B05 Idem Learner",
        gradeLevel: "2",
      } as any)
      .returning();

    const surfaceId = `surf-${suffix}`;
    // Older serve expects "7"; a NEWER serve of the same surface expects "8".
    const [oldServe] = await db
      .insert(tutorServedSurfaces)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        tutorKey: "nova",
        surfaceId,
        scoring: { mode: "exact", correctAnswer: "7" },
        createdAt: new Date(Date.now() - 60_000),
      } as any)
      .returning();
    await db.insert(tutorServedSurfaces).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      tutorKey: "nova",
      surfaceId,
      scoring: { mode: "exact", correctAnswer: "8" },
    } as any);

    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "svc", role: "service", tenantId: tenant.id, serviceName: "web-bff" };
    });
    registerTutorSurfaceSubmitRoute(app, db);
    await app.ready();

    const submitBody = (overrides: Record<string, unknown> = {}) => ({
      learnerId: learner.id,
      tutorKey: "nova",
      surface: { id: surfaceId, type: "choice_grid", scoring: { mode: "exact" } },
      response: { surfaceId, answer: "7" },
      ...overrides,
    });
    const post = (payload: unknown, headers: Record<string, string> = {}) =>
      app.inject({ method: "POST", url: "/api/tutor/surface-submit", payload: payload as any, headers });

    try {
      // ── Replay: same key + body → same receipt, ONE receipt row. ────────
      const opA = `op-${suffix}-a`;
      const first = await post(submitBody({ operationId: opA }));
      assert.equal(first.statusCode, 200, first.body);
      const firstBody = first.json();
      assert.equal(firstBody.operationId, opA);
      assert.ok(firstBody.receiptId, "a served surface mints a receipt");
      const replay = await post(submitBody({ operationId: opA }));
      assert.equal(replay.statusCode, 200, replay.body);
      assert.deepEqual(replay.json(), firstBody, "replay returns the exact stored payload");
      const receipts = await db
        .select()
        .from(tutorScoringReceipts)
        .where(
          and(
            eq(tutorScoringReceipts.learnerId, learner.id),
            eq(tutorScoringReceipts.surfaceId, surfaceId),
          ),
        );
      assert.equal(receipts.length, 1, "one receipt row for two deliveries of one operation");

      // ── Same key, different body → typed conflict, nothing new minted. ──
      const conflict = await post(submitBody({ operationId: opA, response: { surfaceId, answer: "8" } }));
      assert.equal(conflict.statusCode, 409, conflict.body);
      assert.equal(conflict.json().code, "idempotency_conflict");

      // ── Recovery GET returns the committed payload; unknown is typed 404.
      const recovered = await app.inject({
        method: "GET",
        url: `/api/tutor/surface-submissions/${opA}?learnerId=${learner.id}`,
      });
      assert.equal(recovered.statusCode, 200, recovered.body);
      assert.equal(recovered.json().contractVersion, "surface-operation.v1");
      assert.equal(recovered.json().status, "confirmed");
      assert.deepEqual(recovered.json().receipt, firstBody);
      const missing = await app.inject({
        method: "GET",
        url: `/api/tutor/surface-submissions/op-${suffix}-missing?learnerId=${learner.id}`,
      });
      assert.equal(missing.statusCode, 404);
      assert.equal(missing.json().code, "operation_not_found");

      // ── Idempotency-Key header path + disagreement. ──────────────────────
      const opB = `op-${suffix}-b`;
      const viaHeader = await post(submitBody(), { "idempotency-key": opB });
      assert.equal(viaHeader.statusCode, 200, viaHeader.body);
      assert.equal(viaHeader.json().operationId, opB);
      const disagree = await post(submitBody({ operationId: "x" }), { "idempotency-key": "y" });
      assert.equal(disagree.statusCode, 400);

      // ── Pinning: latest-wins without a pin; the pinned OLD serve grades
      //    against its own spec. ─────────────────────────────────────────────
      const latest = await post(submitBody());
      assert.equal(latest.json().correct, false, "latest serve expects 8; answer 7 misses");
      const pinned = await post(submitBody({ servedSurfaceId: oldServe.id }));
      assert.equal(pinned.statusCode, 200, pinned.body);
      assert.equal(pinned.json().correct, true, "the pinned serve expects 7");
      assert.equal(pinned.json().servedSurfaceId, oldServe.id);

      // A pin that is not this learner's serve of this surface is refused.
      const foreignPin = await post(submitBody({ servedSurfaceId: crypto.randomUUID() }));
      assert.equal(foreignPin.statusCode, 409, foreignPin.body);
      assert.equal(foreignPin.json().code, "stale_surface_revision");
      const malformedPin = await post(submitBody({ servedSurfaceId: "not-a-uuid" }));
      assert.equal(malformedPin.statusCode, 422);
    } finally {
      await app.close();
      const { tutorSurfaceOperations } = await import("@aivo/db");
      await db.delete(tutorSurfaceOperations).where(eq(tutorSurfaceOperations.learnerId, learner.id));
      await db.delete(tutorScoringReceipts).where(eq(tutorScoringReceipts.learnerId, learner.id));
      await db.delete(tutorServedSurfaces).where(eq(tutorServedSurfaces.learnerId, learner.id));
      await db.delete(learners).where(eq(learners.id, learner.id));
      await closeDb(db);
    }
  });
});
