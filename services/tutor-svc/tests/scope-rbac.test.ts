/**
 * RBAC scope-check regression: every learner-touching route in tutor-svc
 * must reject an unrelated authenticated caller (not parent, not learner,
 * not service-token). Proves the loadAuthorizedLearner gate is wired
 * to every route that accepts a learnerId in path or body.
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

const LEARNER = "lrn-victim";
const ATTACKER = "user-attacker";

/** A drizzle fake that returns a learner row owned by a *different* parent. */
function makeFakeDbForVictim() {
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where() {
              if (table === learners) {
                // Owned by some-other-parent — attacker is NOT this parent.
                return Promise.resolve([
                  {
                    id: LEARNER,
                    tenantId: "ten-victim",
                    parentId: "parent-victim",
                    userId: "user-victim",
                  },
                ]);
              }
              return Promise.resolve([]);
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
    // PARENT role but NOT the victim's parent.
    (req as any).auth = { sub: ATTACKER, role: "PARENT", tenantId: "ten-attacker" };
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
