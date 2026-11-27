/**
 * J4 / D2 — /api/recommendations/internal/placement-consent: assessment-svc
 * only, one PENDING placement recommendation per measured subject, replay-safe.
 */
import { describe, expect, it } from "vitest";
import Fastify from "fastify";
import { registerInternalPlacementConsentRoutes, PLACEMENT_CONSENT_PATH } from "../routes/internal-placement-consent.js";
import type { ProfileRecommendation } from "../services/types.js";

const LEARNER = "22222222-2222-4222-8222-222222222222";
const TOKEN = "aivo-internal-dev-token";

function buildApp() {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    const name = req.headers["x-internal-service"];
    if (name && req.headers["x-service-token"] === TOKEN) {
      (req as { enterpriseContext?: unknown }).enterpriseContext = { actorRole: "service", serviceName: name };
    }
  });
  const rows: ProfileRecommendation[] = [];
  const notified: ProfileRecommendation[][] = [];
  const db = {
    select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve([{ tenantId: "t1" }]) }) }) }),
  };
  const store = {
    listOpenByLearner: async (learnerId: string, dedupKey: string) =>
      rows.filter((r) => r.learnerId === learnerId && r.dedupKey === dedupKey && r.status === "PENDING"),
    create: async (rec: ProfileRecommendation) => {
      rows.push(rec);
      return rec;
    },
  };
  registerInternalPlacementConsentRoutes(app as never, db, {
    store,
    notify: (async (_db: unknown, _log: unknown, input: { recommendations: ProfileRecommendation[] }) => {
      notified.push(input.recommendations);
    }) as never,
  });
  return { app, rows, notified };
}

const envelope = {
  eventType: "baseline.placement_consent_requested",
  tenantId: "t1",
  learnerId: LEARNER,
  idempotencyKey: "placement_consent:s1",
  payload: {
    learnerId: LEARNER,
    sessionId: "s1",
    enrolledGrade: "7",
    subjectThetas: { math: 0.0, ela: 1.65 },
    currentDeliveryLevels: { math: "6", reading: "7" },
    currentGlobalDeliveryLevel: "6",
  },
};

const headers = { "x-service-token": TOKEN, "x-internal-service": "assessment-svc", "content-type": "application/json" };

describe("internal placement consent", () => {
  it("creates one PENDING delivery-policy/2 recommendation per subject and notifies once", async () => {
    const { app, rows, notified } = buildApp();
    const res = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers, payload: envelope });
    expect(res.statusCode).toBe(201);
    expect(rows).toHaveLength(2);
    for (const rec of rows) {
      expect(rec.status).toBe("PENDING");
      expect(rec.tenantId).toBe("t1");
      expect(rec.policyVersion).toBe("delivery-policy/2");
      expect(rec.proposedValue).toMatchObject({ changeKind: "baseline_placement_v2_consent" });
    }
    expect(notified).toHaveLength(1);

    const replay = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers, payload: envelope });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().replayedIds).toHaveLength(2);
    expect(rows).toHaveLength(2);
  });

  it("rejects other callers and incomplete payloads", async () => {
    const { app } = buildApp();
    const other = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers: { ...headers, "x-internal-service": "family-svc" }, payload: envelope });
    expect(other.statusCode).toBe(403);
    const none = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, payload: envelope });
    expect(none.statusCode).toBe(401);
    const bad = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers, payload: { ...envelope, payload: { learnerId: LEARNER } } });
    expect(bad.statusCode).toBe(400);
  });

  it("turns a learning-svc placement probe into one PENDING probe consent recommendation", async () => {
    const { app, rows, notified } = buildApp();
    const probeEnvelope = {
      eventType: "learning.placement_probe_consent_requested",
      tenantId: "t1",
      learnerId: LEARNER,
      idempotencyKey: "placement_probe_consent:ls1:coding",
      payload: {
        learnerId: LEARNER,
        tenantId: "t1",
        probe: { subjectKey: "coding", band: "2", currentBand: "3", reason: "not_measured", sessionId: "ls1" },
      },
    };
    const learningHeaders = { ...headers, "x-internal-service": "learning-svc" };
    const res = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers: learningHeaders, payload: probeEnvelope });
    expect(res.statusCode, res.body).toBe(201);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe("PENDING");
    expect(rows[0]!.type).toBe("delivery_level_change");
    expect(rows[0]!.proposedValue).toMatchObject({
      changeKind: "placement_probe_consent",
      subjectKey: "coding",
      from: "3",
      to: "2",
    });
    expect(notified).toHaveLength(1);

    const replay = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers: learningHeaders, payload: probeEnvelope });
    expect(replay.statusCode).toBe(200);
    expect(rows).toHaveLength(1);

    // A probe must come from learning-svc; a baseline from assessment-svc.
    const wrongProbeCaller = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers, payload: probeEnvelope });
    expect(wrongProbeCaller.statusCode).toBe(403);
    const wrongBaselineCaller = await app.inject({ method: "POST", url: PLACEMENT_CONSENT_PATH, headers: learningHeaders, payload: envelope });
    expect(wrongBaselineCaller.statusCode).toBe(403);
  });
});
