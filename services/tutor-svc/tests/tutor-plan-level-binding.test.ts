/**
 * B05/B06 — the legacy generic plan route (POST /api/tutors/:tutorKey/plan)
 * selects content at the resolved level, not "the first default pack", and
 * validates every pack binding on the entry point.
 *
 * Service-caller lane (the route's db is unused for service callers, as in
 * tutor-session-route.test.ts). Each case FAILED on the audit baseline:
 *   - a grade-5 band planned from Nova's FIRST default pack (math-k) because
 *     the pack was chosen before the grade was resolved;
 *   - a caller-supplied pack from another subject (science) was planned by
 *     the math tutor as sent;
 *   - the response carried no pack identity or level provenance.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import type { ContentPack } from "@aivo/content-pack";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";

const ROUTE_TENANT = { "x-tenant-id": "t-route" };

function foreignSubjectPack(): ContentPack {
  return {
    id: "science-pack", title: "Science", version: "1.0.0", schemaVersion: 1, subject: "science", gradeBand: "3",
    skillGraphRefs: ["ngss-3"], publisher: { name: "AIVO" }, license: "Proprietary", publishedAt: "2026-01-01T00:00:00Z", assets: [],
    activities: [{ id: "s1", title: "Plants", skillId: "ngss-3.LS1", type: "tap", prompt: "Tap the leaf.", difficulty: "intro", choices: [{ id: "ok", label: "OK", correct: true }] }],
  } as ContentPack;
}

describe("legacy plan route binds content to the resolved level", () => {
  let app: FastifyInstance;
  let priorDevConsents: string | undefined;
  before(async () => {
    priorDevConsents = process.env.TUTOR_DEV_CONSENTS;
    process.env.TUTOR_DEV_CONSENTS = "t-route:l1:c1";
    app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      const tenantHeader = req.headers["x-tenant-id"];
      (req as any).auth = { sub: "service", role: "service", tenantId: typeof tenantHeader === "string" ? tenantHeader.trim() : "", serviceName: "web-bff" };
    });
    registerTutorSessionRoutes(app, null);
    await app.ready();
  });
  after(async () => {
    if (priorDevConsents === undefined) delete process.env.TUTOR_DEV_CONSENTS; else process.env.TUTOR_DEV_CONSENTS = priorDevConsents;
    await app.close();
  });

  const plan = (payload: Record<string, unknown>, tutorKey = "nova") =>
    app.inject({ method: "POST", url: `/api/tutors/${tutorKey}/plan`, headers: { ...ROUTE_TENANT, "x-internal-service": "web-bff" }, payload: { learnerId: "l1", consentRecordId: "c1", ...payload } });

  it("a grade-5 band plans from the grade-5 authored pack, not the first default (K) pack", async () => {
    const res = await plan({ gradeBand: "5" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.contentPackSource, "authored");
    assert.equal(body.contentPackRef.gradeBand, "5", JSON.stringify(body.contentPackRef));
    assert.equal(body.contentPackRef.subject, "math");
    assert.equal(body.instructionalLevel.planningBand, "5");
    assert.equal(body.instructionalLevel.planningBandSource, "trusted_service_override");
  });

  it("a band with no exact pack falls to its band GROUP, never to K: grade 10 → the 9-12 pack", async () => {
    const res = await plan({ gradeBand: "10" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.contentPackRef.gradeBand, "9");
    assert.equal(body.contentPackRef.id, "math-9-12-fall-2026");
  });

  it("a caller-supplied pack from another subject is refused on the entry point", async () => {
    const res = await plan({ gradeBand: "3", contentPack: foreignSubjectPack() });
    assert.equal(res.statusCode, 400, res.body);
    assert.equal(res.json().code, "content_pack_subject_mismatch");
  });

  it("a caller-supplied pack at an undeclared band is refused", async () => {
    const res = await plan({ gradeBand: "3", contentPack: { ...foreignSubjectPack(), subject: "math", gradeBand: "ADULT" } });
    assert.equal(res.statusCode, 400, res.body);
    assert.equal(res.json().code, "content_pack_band_not_declared");
  });

  it("different subjects for the same learner select their own level's pack", async () => {
    const science = (await plan({ gradeBand: "5" }, "spark")).json() as any;
    const math = (await plan({ gradeBand: "7" })).json() as any;
    assert.equal(science.contentPackRef.subject, "science");
    assert.equal(science.contentPackRef.gradeBand, "5", "science exact grade-5 pack");
    assert.equal(math.contentPackRef.subject, "math");
    assert.equal(math.contentPackRef.gradeBand, "7", "math exact grade-7 pack");
  });
});
