/**
 * RBAC scope-check regression: every learner-touching route in tutor-svc
 * must reject an unrelated authenticated caller (not parent, not learner,
 * not a delegated service principal). Proves the loadAuthorizedLearner
 * gate is wired to every route that accepts a learnerId in path or body.
 * (The relationship/tenant/support-reason matrix itself lives in
 * scope-cross-tenant.test.ts.)
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { learners } from "@aivo/db";
import { registerChatRoutes } from "../src/routes/chat.js";
import { registerAgentSessionRoutes } from "../src/routes/agentSession.js";
import { registerTutorSurfaceSubmitRoute } from "../src/routes/surfaceSubmit.js";
import { registerTutorSurfaceRoutes } from "../src/routes/tutorSurface.js";
import { registerTutorRecommendationCandidatesRoute } from "../src/routes/recommendationCandidates.js";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";
import { registerStoreRoutes } from "../src/routes/store.js";

// UUID fixtures — the canonical learner-access resolver rejects non-UUID
// learner ids outright, and these tests must exercise the real
// cross-tenant denial, not the input-shape guard.
const LEARNER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VICTIM_TENANT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ATTACKER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ATTACKER_TENANT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

/** A drizzle fake that returns a learner row owned by a *different* parent
 *  in a *different* tenant. Query chains are awaitable at every step so the
 *  resolver's .limit(1) lookups work; every relationship table is empty. */
function makeFakeDbForVictim() {
  const thenable = (rows: any[]): any => {
    const p: any = Promise.resolve(rows);
    p.limit = () => Promise.resolve(rows);
    p.orderBy = () => thenable(rows);
    return p;
  };
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where() {
              if (table === learners) {
                // Owned by some-other-parent — attacker is NOT this parent.
                return thenable([
                  {
                    id: LEARNER,
                    tenantId: VICTIM_TENANT,
                    parentId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
                    userId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
                  },
                ]);
              }
              return thenable([]);
            },
          };
        },
      };
    },
    insert() {
      return {
        values() {
          return { returning: () => Promise.resolve([{ id: "x" }]) };
        },
      };
    },
    update() {
      return { set: () => ({ where: () => Promise.resolve(undefined) }) };
    },
    delete() {
      return { where: () => ({ returning: () => Promise.resolve([]) }) };
    },
  };
}

function makeAttackerApp(register: (app: FastifyInstance, db: any) => void): FastifyInstance {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    // PARENT role but NOT the victim's parent, from another tenant.
    (req as any).auth = { sub: ATTACKER, role: "PARENT", tenantId: ATTACKER_TENANT };
  });
  register(app, makeFakeDbForVictim());
  return app;
}

describe("tutor-svc scope checks — cross-learner attacker is rejected", () => {
  it("POST /api/tutor/session/start 403s when caller is not the learner's parent", async () => {
    const app = makeAttackerApp(registerChatRoutes);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/session/start",
      payload: { learnerId: LEARNER, tutorSku: "ADDON_TUTOR_MATH" },
    });
    assert.equal(res.statusCode, 403);
  });

  it("POST /api/tutor/agent/session/open 403s for a non-owning parent", async () => {
    const app = makeAttackerApp((a, db) => registerAgentSessionRoutes(a, db));
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: { learnerId: LEARNER, tutorKey: "nova" },
    });
    assert.equal(res.statusCode, 403);
  });

  it("POST /api/tutor/surface-submit 403s for a non-owning parent", async () => {
    const app = makeAttackerApp((a, db) => registerTutorSurfaceSubmitRoute(a, db));
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/surface-submit",
      payload: {
        learnerId: LEARNER,
        surface: { id: "s1", scoring: { mode: "exact", expected: "1" } },
        response: { surfaceId: "s1", answer: "1" },
      },
    });
    assert.equal(res.statusCode, 403);
  });

  it("POST /api/tutor/:tutorKey/surface-beats 403s for a non-owning parent", async () => {
    const app = makeAttackerApp((a, db) => registerTutorSurfaceRoutes(a, db));
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/nova/surface-beats",
      payload: { learnerId: LEARNER },
    });
    assert.equal(res.statusCode, 403);
  });

  it("POST /api/tutor/recommendation-candidates 403s for a non-owning parent", async () => {
    const app = makeAttackerApp((a, db) =>
      registerTutorRecommendationCandidatesRoute(a, db),
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/recommendation-candidates",
      payload: { learnerId: LEARNER, samples: [] },
    });
    assert.equal(res.statusCode, 403);
  });

  it("POST /api/tutors/:tutorKey/plan 403s for a non-owning parent", async () => {
    const app = makeAttackerApp((a, db) => registerTutorSessionRoutes(a, db));
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      payload: { learnerId: LEARNER },
    });
    assert.equal(res.statusCode, 403);
  });

  it("GET /api/tutors/active/:userId 403s when caller is a different user", async () => {
    const app = makeAttackerApp((a, db) => registerStoreRoutes(a, db));
    const res = await app.inject({
      method: "GET",
      url: `/api/tutors/active/some-other-user`,
    });
    assert.equal(res.statusCode, 403);
  });
});
