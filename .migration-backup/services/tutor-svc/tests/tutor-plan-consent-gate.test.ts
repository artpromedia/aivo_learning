/**
 * `/api/tutors/:tutorKey/plan` consent gate — the guardian's decision is
 * always verified server-side.
 *
 * Regression cover for three holes in the old gate
 * (`if (requiresConsent && !body.consentRecordId && body.tenantId)`):
 *   (a) a caller-supplied `consentRecordId` skipped the family-svc check;
 *   (b) a request with no `body.tenantId` skipped the check entirely;
 *   (c) the TUTOR_DEV_CONSENTS / SPEECH_BUDDY_DEV_CONSENTS allow-lists
 *       answered "granted" even with NODE_ENV=production.
 *
 * Service callers authenticate through the real auth hook (x-service-token
 * + x-internal-service + x-tenant-id), so the tenant the check runs in is
 * the one the hook put on `req.auth`, never the body. family-svc is a
 * mocked `fetch` on its internal verify route.
 */
import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";
import { registerAuthHook } from "../src/lib/tenant.js";
import {
  ConsentError,
  devConsentsDisabled,
  verifyConsent,
  verifyTutorConsent,
  __testing,
} from "../src/lib/familyConsent.js";

const ORIGINAL_FETCH = globalThis.fetch;
const SERVICE_TOKEN = "aivo-internal-dev-token";
const TENANT = "tenant-plan-consent";

interface FamilyCall {
  url: string;
  body: Record<string, unknown>;
}

/** Mock family-svc: answers its consent verify routes, records each call. */
function mockFamilySvc(answer: { status: number; body: Record<string, unknown> }): FamilyCall[] {
  const calls: FamilyCall[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (!/\/api\/family\/internal\/(tutor|speech-buddy)\/consent\/verify$/.test(url)) {
      throw new Error(`unexpected fetch in test: ${url}`);
    }
    calls.push({ url, body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return calls;
}

const GRANTED = (id: string) => ({ status: 200, body: { granted: true, consentRecordId: id } });
const NO_RECORD = {
  status: 404,
  body: { granted: false, code: "tutor_consent_required", reason: "no_record" },
};

function serviceHeaders(tenant: string | null): Record<string, string> {
  return {
    "x-service-token": SERVICE_TOKEN,
    "x-internal-service": "web-bff",
    ...(tenant ? { "x-tenant-id": tenant } : {}),
  };
}

const ENV_KEYS = [
  "NODE_ENV",
  "TUTOR_DEV_CONSENTS",
  "SPEECH_BUDDY_DEV_CONSENTS",
  "INTERNAL_SERVICE_TOKEN",
] as const;

describe("tutor plan route — consent is always verified server-side", () => {
  let app: FastifyInstance;
  let envSnapshot: Record<string, string | undefined>;

  before(async () => {
    app = Fastify({ logger: false });
    registerAuthHook(app);
    registerTutorSessionRoutes(app, {} as any);
    await app.ready();
  });

  after(async () => {
    await app.close();
  });

  beforeEach(() => {
    envSnapshot = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    delete process.env.TUTOR_DEV_CONSENTS;
    delete process.env.SPEECH_BUDDY_DEV_CONSENTS;
    __testing.resetDevConsentsWarning();
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(envSnapshot)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    globalThis.fetch = ORIGINAL_FETCH;
  });

  const plan = (tutorKey: string, tenant: string | null, payload: Record<string, unknown>) =>
    app.inject({
      method: "POST",
      url: `/api/tutors/${tutorKey}/plan`,
      headers: serviceHeaders(tenant),
      payload,
    });

  it("a forged consentRecordId gets 403 when family-svc has no consent on file", async () => {
    const calls = mockFamilySvc(NO_RECORD);
    const res = await plan("harmony", TENANT, {
      learnerId: "learner-forged",
      consentRecordId: "forged-consent-id",
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "consent_check_failed");
    assert.equal(res.json().reason, "no_record");
    assert.equal(calls.length, 1, "the body consentRecordId must not skip the family-svc check");
    assert.equal(calls[0].body.tenantId, TENANT);
    assert.equal(calls[0].body.learnerId, "learner-forged");
  });

  it("a consentRecordId that is not the verified record is refused even when consent exists", async () => {
    const calls = mockFamilySvc(GRANTED("rec-real"));
    const res = await plan("harmony", TENANT, {
      learnerId: "learner-mismatch",
      consentRecordId: "forged-consent-id",
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "consent_record_mismatch");
    assert.equal(calls.length, 1);
  });

  it("a missing tenant fails closed: no tenant scope, forged consentRecordId → 403", async () => {
    // family-svc would grant anything here; the request must still be refused
    // because there is no authenticated tenant to verify consent in.
    const calls = mockFamilySvc(GRANTED("rec-any"));
    const res = await plan("harmony", null, {
      learnerId: "learner-no-tenant",
      consentRecordId: "forged-consent-id",
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "consent_missing");
    assert.equal(calls.length, 0);
  });

  it("a body tenantId alone is not a tenant scope (fails closed)", async () => {
    const calls = mockFamilySvc(GRANTED("rec-any"));
    const res = await plan("harmony", null, {
      learnerId: "learner-body-tenant",
      tenantId: TENANT,
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "consent_missing");
    assert.equal(calls.length, 0, "an unauthenticated body tenant must never reach family-svc");
  });

  it("a body tenantId that conflicts with the caller's tenant scope is refused", async () => {
    const calls = mockFamilySvc(GRANTED("rec-any"));
    const res = await plan("harmony", TENANT, {
      learnerId: "learner-conflict",
      tenantId: "some-other-tenant",
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "tenant_scope_mismatch");
    assert.equal(calls.length, 0);
  });

  it("dev consents are ignored under NODE_ENV=production", async () => {
    const calls = mockFamilySvc(NO_RECORD);
    process.env.TUTOR_DEV_CONSENTS = `${TENANT}:learner-prod:dev-consent`;
    process.env.SPEECH_BUDDY_DEV_CONSENTS = `${TENANT}:learner-prod:dev-consent`;
    process.env.NODE_ENV = "production";
    const res = await plan("harmony", TENANT, { learnerId: "learner-prod", tenantId: TENANT });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().code, "consent_check_failed");
    assert.equal(calls.length, 1, "production must ask family-svc, not the env allow-list");
  });

  it("a legitimate grant still proceeds, verified in the caller's tenant scope", async () => {
    const calls = mockFamilySvc(GRANTED("rec-7"));
    const res = await plan("harmony", TENANT, { learnerId: "learner-granted" });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().tutorDefinitionId.length > 0, true);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/api\/family\/internal\/tutor\/consent\/verify$/);
    assert.equal(calls[0].body.tenantId, TENANT);
    assert.equal(calls[0].body.tutorKey, "harmony");
  });

  it("a consentRecordId hint that names the verified record proceeds (and is still verified)", async () => {
    const calls = mockFamilySvc(GRANTED("rec-8"));
    const res = await plan("harmony", TENANT, {
      learnerId: "learner-hint",
      tenantId: TENANT,
      consentRecordId: "rec-8",
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(calls.length, 1, "a matching hint is still checked with family-svc");
  });

  it("a dev consent outside production still grants (non-production dev path)", async () => {
    const calls = mockFamilySvc(NO_RECORD);
    process.env.NODE_ENV = "test";
    process.env.TUTOR_DEV_CONSENTS = `${TENANT}:learner-dev:dev-consent`;
    const res = await plan("harmony", TENANT, { learnerId: "learner-dev" });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(calls.length, 0);
  });
});

describe("familyConsent dev short-circuits under NODE_ENV=production", () => {
  let envSnapshot: Record<string, string | undefined>;

  beforeEach(() => {
    envSnapshot = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    __testing.resetDevConsentsWarning();
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(envSnapshot)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    globalThis.fetch = ORIGINAL_FETCH;
  });

  it("verifyTutorConsent ignores TUTOR_DEV_CONSENTS and asks family-svc", async () => {
    const calls = mockFamilySvc(NO_RECORD);
    process.env.TUTOR_DEV_CONSENTS = "t1:l1:dev-consent";
    process.env.NODE_ENV = "production";
    await assert.rejects(
      verifyTutorConsent({ tenantId: "t1", learnerId: "l1", tutorKey: "harmony" }),
      (err: unknown) => err instanceof ConsentError && err.status === 403,
    );
    assert.equal(calls.length, 1);
  });

  it("verifyConsent (Speech Buddy) ignores SPEECH_BUDDY_DEV_CONSENTS and asks family-svc", async () => {
    const calls = mockFamilySvc({ status: 404, body: { granted: false } });
    process.env.SPEECH_BUDDY_DEV_CONSENTS = "t1:l1:dev-consent";
    process.env.NODE_ENV = "production";
    await assert.rejects(
      verifyConsent({ tenantId: "t1", learnerId: "l1", ageBand: "6-9" }),
      (err: unknown) => err instanceof ConsentError && err.status === 403,
    );
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/api\/family\/internal\/speech-buddy\/consent\/verify$/);
  });

  it("devLookup returns nothing in production", () => {
    process.env.TUTOR_DEV_CONSENTS = "t1:l1:dev-consent";
    process.env.NODE_ENV = "production";
    assert.equal(__testing.devLookup("t1", "l1", "harmony"), null);
    process.env.NODE_ENV = "test";
    assert.equal(__testing.devLookup("t1", "l1", "harmony"), "dev-consent");
  });

  it("warns once, naming the env (never its value), when set in production", () => {
    const warnings: Array<Record<string, unknown>> = [];
    const warn = (_m: string, meta: Record<string, unknown>) => warnings.push(meta);
    const env = { NODE_ENV: "production", TUTOR_DEV_CONSENTS: "t1:l1:secret-consent" };
    assert.equal(devConsentsDisabled(env, warn), true);
    assert.equal(devConsentsDisabled(env, warn), true);
    assert.equal(warnings.length, 1, "the warning is logged once per process");
    assert.deepEqual(warnings[0].envs, ["TUTOR_DEV_CONSENTS"]);
    assert.ok(!JSON.stringify(warnings[0]).includes("secret-consent"));
    // Outside production nothing is disabled and nothing is logged.
    assert.equal(devConsentsDisabled({ NODE_ENV: "development", TUTOR_DEV_CONSENTS: "x:y:z" }, warn), false);
    assert.equal(warnings.length, 1);
  });
});
