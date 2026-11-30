/**
 * Profile Visibility & Recap pack §1 — the BFF owns the adult notification
 * for safety-routed replies from the service-side learner chats (tutor-svc
 * homework helper / tutor chat), and serves the shared deterministic safe
 * line itself when the service cannot answer. REAL proxy handler; the
 * escalation owner is spied at its module boundary.
 */
import { describe, it, expect, beforeAll, afterEach, onTestFinished, vi } from "vitest";
import { CHAT_SAFETY_REPLY } from "@aivo/aivo-intelligence-contracts";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const recorded: Array<{ learnerId: string | null; channel: string; message: string }> = [];
const turns: Array<{ sessionRef?: string | null; idempotencyKey?: string | null }> = [];
/** BE-02: what the escalation owner does next — "recorded", "not_recorded", or throw. */
let ownerBehaviour: "recorded" | "not_recorded" | "throw" = "recorded";
vi.mock("@/server/services/safety/service-safety-route", () => ({
  recordServiceSafetyRoute: vi.fn(async (args: { learnerId: string | null; channel: string; message: string; sessionRef?: string | null; idempotencyKey?: string | null }) => {
    recorded.push({ learnerId: args.learnerId, channel: args.channel, message: args.message });
    turns.push({ sessionRef: args.sessionRef, idempotencyKey: args.idempotencyKey });
    if (ownerBehaviour === "throw") throw new Error("synthetic escalation owner failure");
    return ownerBehaviour;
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
const post = (message: string) =>
  new Request(`http://localhost/api/bff/tutor/${HOMEWORK_MESSAGE.join("/")}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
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
  turns.length = 0;
  ownerBehaviour = "recorded";
  delete process.env.TUTOR_SVC_URL;
});

describe("BFF learner safety route", () => {
  it("escalates a safety-routed service reply with the learner the service named, passing the reply through", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ response: CHAT_SAFETY_REPLY, safetyRoute: true, learnerId: LEARNER_ID }), { status: 200, headers: { "content-type": "application/json" } })));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const res = await POST(post("I feel scared and alone"), ctx());
    expect(res.status).toBe(200);
    expect((await res.json()).response).toBe(CHAT_SAFETY_REPLY);
    expect(recorded).toEqual([{ learnerId: LEARNER_ID, channel: "homework_helper", message: "I feel scared and alone" }]);
  });

  it("serves the safe line itself when the service is unreachable — never a 502 for a child asking for help", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const res = await POST(post("nobody likes me"), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ response: CHAT_SAFETY_REPLY, safetyRoute: true });
    expect(recorded).toHaveLength(1);
    expect(recorded[0].channel).toBe("homework_helper");
  });

  it("serves the safe line on an upstream 5xx too", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "boom" }), { status: 503 })));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const res = await POST(post("I want to disappear"), ctx());
    expect(res.status).toBe(200);
    expect((await res.json()).safetyRoute).toBe(true);
  });

  it("BE-02: hands the escalation owner the turn's session segment and client idempotency key", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const req = post("nobody likes me");
    req.headers.set("idempotency-key", "client-turn-be02-0001");
    await POST(req, ctx());
    expect(turns).toEqual([{ sessionRef: SESSION, idempotencyKey: "client-turn-be02-0001" }]);
  });

  it.each(["not_recorded", "throw"] as const)(
    "BE-02: a persistent escalation failure (%s) still answers the learner with the safe line, and pages without the learner's words",
    async (behaviour) => {
      ownerBehaviour = behaviour;
      const lines: string[] = [];
      const spy = vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => { lines.push(a.map(String).join(" ")); });
      onTestFinished(() => spy.mockRestore());
      process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ response: CHAT_SAFETY_REPLY, safetyRoute: true, learnerId: LEARNER_ID }), { status: 200, headers: { "content-type": "application/json" } })));
      const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
      const res = await POST(post("synthetic-be02 I want to disappear"), ctx());
      expect(res.status).toBe(200);
      expect((await res.json()).response).toBe(CHAT_SAFETY_REPLY);
      expect(recorded).toHaveLength(1);
      if (behaviour === "throw") {
        const page = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((l) => l?.msg === "safety_escalation_handoff_failed");
        expect(page).toMatchObject({ level: "error", alert: "page", reason: "escalation_error", channel: "homework_helper" });
      }
      expect(lines.join("\n")).not.toContain("synthetic-be02");
      expect(lines.join("\n")).not.toContain(LEARNER_ID);
    },
  );

  it("leaves ordinary messages untouched (no escalation, upstream errors relayed)", async () => {
    process.env.TUTOR_SVC_URL = "http://tutor-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    const { POST } = await import("../../app/api/bff/[svc]/[...path]/route");
    const res = await POST(post("how do I add 1/2 and 1/4?"), ctx());
    expect(res.status).toBe(502);
    expect(recorded).toHaveLength(0);
  });
});
