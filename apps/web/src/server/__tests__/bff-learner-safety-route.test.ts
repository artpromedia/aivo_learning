/**
 * Profile Visibility & Recap pack §1 — the BFF owns the adult notification
 * for safety-routed replies from the service-side learner chats (tutor-svc
 * homework helper / tutor chat), and serves the shared deterministic safe
 * line itself when the service cannot answer. REAL proxy handler; the
 * escalation owner is spied at its module boundary.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { LEARNER_SAFETY_ROUTE_VERSION, screenLearnerMessage } from "@aivo/aivo-intelligence-contracts";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const recorded: Array<{ learnerId: string | null; channel: string; message: string; safetyCategory?: string; lexiconEntryId?: string }> = [];
vi.mock("@/server/services/safety/service-safety-route", () => ({
  recordServiceSafetyRoute: vi.fn(async (args: { learnerId: string | null; channel: string; message: string; safetyCategory?: string; lexiconEntryId?: string }) => {
    recorded.push({
      learnerId: args.learnerId,
      channel: args.channel,
      message: args.message,
      safetyCategory: args.safetyCategory,
      lexiconEntryId: args.lexiconEntryId,
    });
    return "recorded";
  }),
}));

const LEARNER_USER = "5a0c1e2f-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const LEARNER_ID = "6b1d2f3a-4c5e-4f6a-9b0c-1d2e3f4a5b6c";
const SESSION = "7c2e3a4b-5d6f-4a7b-8c9d-0e1f2a3b4c5d";

function fakeBearer(sub: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, tenantId: TENANT, role: "LEARNER", exp: 9_999_999_999 })}.sig`;
}

const HOMEWORK_MESSAGE = ["api", "tutors", "homework", "session", SESSION, "message"];
const post = (message: string, headers: Record<string, string> = {}) =>
  new Request(`http://localhost/api/bff/tutor/${HOMEWORK_MESSAGE.join("/")}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ message }),
  });
const ctx = () => ({ params: Promise.resolve({ svc: "tutor", path: HOMEWORK_MESSAGE }) });

beforeAll(async () => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER_USER, role: "learner", tenantId: TENANT, accessToken: fakeBearer(LEARNER_USER) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  recorded.length = 0;
  delete process.env.TUTOR_SVC_URL;
});

describe("BFF learner safety route", () => {
  it("escalates a safety-routed service reply with category and lexiconEntryId, passing the reply through", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    const expected = screenLearnerMessage("I feel scared and alone");
    expect(expected.route).toBe("safety_route");
    const reply = expected.route === "safety_route" ? expected.reply : "";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ response: reply, safetyRoute: true, learnerId: LEARNER_ID }), { status: 200, headers: { "content-type": "application/json" } })));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const res = await POST(post("I feel scared and alone"), ctx());
    expect(res.status).toBe(200);
    expect((await res.json()).response).toBe(reply);
    expect(recorded).toEqual([
      {
        learnerId: LEARNER_ID,
        channel: "homework_helper",
        message: "I feel scared and alone",
        safetyCategory: "distress",
        lexiconEntryId: expected.route === "safety_route" ? expected.lexiconEntryId : undefined,
      },
    ]);
  });

  it("serves the category-specific safe line itself when the service is unreachable — never a 502 for a child asking for help", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const expected = screenLearnerMessage("I want to kill myself");
    expect(expected.route).toBe("safety_route");
    const res = await POST(post("I want to kill myself"), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      response: expected.route === "safety_route" ? expected.reply : "",
      safetyRoute: true,
      safetyCategory: "suicide",
      language: "en",
      resources: [],
      safetyVersion: LEARNER_SAFETY_ROUTE_VERSION,
    });
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({ channel: "homework_helper", safetyCategory: "suicide" });
  });

  it("routes abuse disclosures and Spanish phrases with the matching category and language on upstream 5xx", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "boom" }), { status: 503 })));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");

    const abuseRes = await POST(post("my dad hits me"), ctx());
    expect(abuseRes.status).toBe(200);
    const abuseJson = await abuseRes.json();
    const expectedAbuse = screenLearnerMessage("my dad hits me");
    expect(abuseJson).toMatchObject({
      response: expectedAbuse.route === "safety_route" ? expectedAbuse.reply : "",
      safetyRoute: true,
      safetyCategory: "abuse_disclosure",
      language: "en",
    });
    expect(recorded[0]).toMatchObject({ safetyCategory: "abuse_disclosure" });

    const esRes = await POST(post("quiero morirme"), ctx());
    expect(esRes.status).toBe(200);
    const esJson = await esRes.json();
    const expectedEs = screenLearnerMessage("quiero morirme");
    expect(esJson).toMatchObject({
      response: expectedEs.route === "safety_route" ? expectedEs.reply : "",
      safetyRoute: true,
      safetyCategory: "suicide",
      language: "es",
    });
  });

  it("leaves ordinary messages untouched (no escalation, upstream errors relayed)", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const res = await POST(post("how do crystals form in a standalone beaker?"), ctx());
    expect(res.status).toBe(502);
    expect(recorded).toHaveLength(0);
  });
});
