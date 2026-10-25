/**
 * B08: GET /api/data-governance/internal/consents/status — the read ai-svc
 * makes before every learner-bound model call. Service-token only, fail
 * closed, and it answers the CURRENT effective state (a revoked or expired
 * grant is `granted: false`).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { registerConsentRoutes } from "../routes/consent/index.js";
import {
  clearConsentStoreForTest,
  initConsentStoreFromDb,
  recordConsent,
  revokeConsent,
} from "../services/consent-store.js";

const LEARNER = "11111111-2222-4333-8444-555555555555";
const TOKEN = "unit-test-service-token";

async function app() {
  const a = Fastify({ logger: false });
  registerConsentRoutes(a as any, null);
  await a.ready();
  return a;
}

function status(a: Awaited<ReturnType<typeof app>>, headers: Record<string, string> = { "x-service-token": TOKEN }) {
  return a.inject({
    method: "GET",
    url: `/api/data-governance/internal/consents/status?subjectId=${LEARNER}&consentType=ai_personalization`,
    headers,
  });
}

describe("GET /api/data-governance/internal/consents/status", () => {
  const prev = process.env.INTERNAL_SERVICE_TOKEN;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    initConsentStoreFromDb(null);
    clearConsentStoreForTest();
  });
  afterEach(() => {
    if (prev === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prev;
  });

  it("answers granted:false when nothing was recorded", async () => {
    const res = await status(await app());
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ subjectId: LEARNER, consentType: "ai_personalization", granted: false });
  });

  it("answers granted:true for an active grant and false after revocation", async () => {
    const a = await app();
    await recordConsent({ subjectId: LEARNER, consentType: "ai_personalization", granted: true });
    expect((await status(a)).json().granted).toBe(true);
    await revokeConsent({ subjectId: LEARNER, consentType: "ai_personalization" });
    expect((await status(a)).json().granted).toBe(false);
  });

  it("an expired grant authorizes nothing", async () => {
    await recordConsent({
      subjectId: LEARNER,
      consentType: "ai_personalization",
      granted: true,
      effectiveUntil: new Date(Date.now() - 60_000).toISOString(),
      effectiveFrom: new Date(Date.now() - 120_000).toISOString(),
    });
    expect((await status(await app())).json().granted).toBe(false);
  });

  it("a grant of another consent type does not leak", async () => {
    await recordConsent({ subjectId: LEARNER, consentType: "child_data_collection", granted: true });
    expect((await status(await app())).json().granted).toBe(false);
  });

  it("requires the service token and fails closed when it is unconfigured", async () => {
    const a = await app();
    expect((await status(a, {})).statusCode).toBe(401);
    expect((await status(a, { "x-service-token": "wrong" })).statusCode).toBe(401);
    delete process.env.INTERNAL_SERVICE_TOKEN;
    expect((await status(a)).statusCode).toBe(503);
  });

  it("validates the subject id", async () => {
    const a = await app();
    const res = await a.inject({
      method: "GET",
      url: "/api/data-governance/internal/consents/status?subjectId=not-a-uuid&consentType=ai_personalization",
      headers: { "x-service-token": TOKEN },
    });
    expect(res.statusCode).toBe(400);
  });
});
