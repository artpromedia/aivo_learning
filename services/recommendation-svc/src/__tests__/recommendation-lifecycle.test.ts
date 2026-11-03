/**
 * End-to-end lifecycle over the persisted store (ADR 0011 contract).
 *
 * Candidate generation requires a verified evidence-producing SERVICE
 * identity; reads and decisions require a verified human context with an
 * appropriate relationship; body actorRole is rejected. These tests run the
 * real enterprise auth hook (dev fallbacks) against the shared in-memory
 * store.
 */
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../server.js";
import { clearRecommendationStoreForTest } from "../routes/recommendations.js";
import { actorHeaders, serviceHeaders } from "./test-auth-headers.js";

const SURFACE_SIGNALS = {
  learnerId: "learner-lifecycle-1",
  tenantId: "tenant-1",
  signals: [
    {
      source: "lesson",
      metric: "scratchpad_success_rate",
      value: 0.85,
      summary: "Scratchpad success rate is high.",
    },
    {
      source: "lesson",
      metric: "no_scratchpad_success_rate",
      value: 0.3,
      summary: "Success drops without scratchpad.",
    },
  ],
  currentProfile: {},
};

afterEach(() => {
  clearRecommendationStoreForTest();
});

describe("recommendation lifecycle (persisted store)", () => {
  it("persists generated candidates so they are retrievable + acceptable", async () => {
    // inMemory: these tests stage state on the shared in-memory store; a
    // DATABASE_URL in the environment must not switch the app to Postgres.
    const app = await buildApp({ inMemory: true });
    try {
      const gen = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: serviceHeaders(),
        payload: SURFACE_SIGNALS,
      });
      expect(gen.statusCode).toBe(200);
      const { recommendations } = gen.json() as any;
      expect(recommendations).toHaveLength(1);
      const id = recommendations[0].id as string;

      const got = await app.inject({
        method: "GET",
        url: `/api/recommendations/${id}`,
        headers: actorHeaders("parent"),
      });
      expect(got.statusCode).toBe(200);
      expect((got.json() as any).id).toBe(id);

      // Accept — the actor comes from the verified context, not the body.
      const accepted = await app.inject({
        method: "POST",
        url: `/api/recommendations/${id}/accept`,
        headers: actorHeaders("parent"),
        payload: {},
      });
      expect(accepted.statusCode).toBe(200);
      const body = accepted.json() as any;
      expect(["APPLIED", "FAILED"]).toContain(body.recommendation.status);

      const refetched = await app.inject({
        method: "GET",
        url: `/api/recommendations/${id}`,
        headers: actorHeaders("parent"),
      });
      expect((refetched.json() as any).status).toBe(body.recommendation.status);
    } finally {
      await app.close();
    }
  });

  it("rejects a browser-user call to candidate generation", async () => {
    const app = await buildApp({ inMemory: true });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: actorHeaders("teacher"),
        payload: SURFACE_SIGNALS,
      });
      expect(res.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("rejects an unauthorized service on candidate generation", async () => {
    const app = await buildApp({ inMemory: true });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: serviceHeaders("billing-svc"),
        payload: SURFACE_SIGNALS,
      });
      expect(res.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("no longer accepts regression_check signals from brain-svc (its emitter is retired; the monitor owns regression)", async () => {
    const app = await buildApp({ inMemory: true });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: serviceHeaders("brain-svc"),
        payload: {
          ...SURFACE_SIGNALS,
          signals: [
            {
              source: "regression_check",
              metric: "mastery_signal",
              value: -0.3,
              summary: "Sustained regression in math",
              metadata: { subjectKey: "math", drop: 0.3 },
            },
          ],
        },
      });
      expect(res.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("rejects a service reporting sources outside its authorization", async () => {
    const app = await buildApp({ inMemory: true });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: serviceHeaders("homework-svc"),
        payload: {
          ...SURFACE_SIGNALS,
          signals: SURFACE_SIGNALS.signals, // "lesson" not allowed for homework-svc
        },
      });
      expect(res.statusCode).toBe(403);
      expect((res.json() as any).error).toBe("signal_source_not_authorized");
    } finally {
      await app.close();
    }
  });

  it("rejects a body-supplied actorRole on decisions", async () => {
    const app = await buildApp({ inMemory: true });
    try {
      const gen = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: serviceHeaders(),
        payload: SURFACE_SIGNALS,
      });
      const id = (gen.json() as any).recommendations[0].id as string;
      const res = await app.inject({
        method: "POST",
        url: `/api/recommendations/${id}/accept`,
        headers: actorHeaders("parent"),
        payload: { actorRole: "parent" },
      });
      expect(res.statusCode).toBe(400);
      expect((res.json() as any).error).toContain("actorRole");
    } finally {
      await app.close();
    }
  });

  it("rejects a non-parent actor on accept", async () => {
    const app = await buildApp({ inMemory: true });
    try {
      const gen = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: serviceHeaders(),
        payload: SURFACE_SIGNALS,
      });
      const id = (gen.json() as any).recommendations[0].id as string;
      const res = await app.inject({
        method: "POST",
        url: `/api/recommendations/${id}/accept`,
        headers: actorHeaders("teacher"),
        payload: {},
      });
      expect(res.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("rejects unauthenticated reads of a recommendation by id", async () => {
    const app = await buildApp({ inMemory: true });
    try {
      const gen = await app.inject({
        method: "POST",
        url: "/api/recommendations/candidates",
        headers: serviceHeaders(),
        payload: SURFACE_SIGNALS,
      });
      const id = (gen.json() as any).recommendations[0].id as string;
      const res = await app.inject({ method: "GET", url: `/api/recommendations/${id}` });
      expect(res.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });
});
