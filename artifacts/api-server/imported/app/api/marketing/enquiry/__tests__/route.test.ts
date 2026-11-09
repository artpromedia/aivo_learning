/**
 * /api/marketing/enquiry — the discovery / partner-enquiry BFF, driven through
 * the REAL handler with global fetch and the rate limiter mocked at their
 * module boundaries:
 *   • validation is a 400 VALIDATION that names every failing field;
 *   • the honeypot answers 200 with a null reference and never forwards;
 *   • a denied window is 429 with retry-after (header and details), no forward;
 *   • COMMS_SVC_URL unset → 503 COMMS_UNCONFIGURED; unreachable → 502;
 *   • upstream 5xx → 502 and 4xx → 400 ENQUIRY_FAILED; a 2xx with no reference is 502;
 *   • success maps reference + duplicate, each kind reaches its own upstream
 *     path with organization forwarded as company, and hp never leaves the BFF;
 *   • C12: the upstream wait is bounded (a hung comms-svc is 502 COMMS_UNREACHABLE
 *     with reason "timeout"); an upstream 409 is 409 ENQUIRY_CONFLICT carrying the
 *     original reference and the correction path; an upstream 429 is passed
 *     through as RATE_LIMITED with retry-after.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { RateLimitResult } from "@/server/core/ratelimit";

const rlMock = vi.fn<(...args: unknown[]) => Promise<RateLimitResult>>();
vi.mock("@/server/core/ratelimit", () => ({ checkRateLimitPolicy: (...args: unknown[]) => rlMock(...args) }));

const fetchMock = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>();
const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const VALID = {
  kind: "discovery",
  name: "Jordan Ellis",
  email: "jordan@district.example",
  organization: "Lincoln Unified School District",
  role: "district",
  message: "Exploring a readiness pilot for next term.",
  idempotencyKey: "0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
  hp: "",
};

async function post(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("../route");
  return POST(
    new Request("http://localhost/api/marketing/enquiry", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}
type Envelope = { status: string; data?: Record<string, unknown>; error?: { code: string; details?: Record<string, unknown> } };
const json = (res: Response) => res.json() as Promise<Envelope>;
const forwardedBody = () => JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as Record<string, unknown>;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  rlMock.mockReset();
  rlMock.mockResolvedValue({ ok: true, remaining: 4, resetAt: Date.now() + 60_000, retryAfterSeconds: 0 });
  process.env.COMMS_SVC_URL = "http://comms.test";
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.COMMS_SVC_URL;
});

describe("POST /api/marketing/enquiry", () => {
  it("400 VALIDATION lists every failing field and forwards nothing", async () => {
    const res = await post({
      kind: "family",
      name: "",
      email: "not-an-email",
      organization: "   ",
      role: "parent",
      message: "x".repeat(5001),
      idempotencyKey: "short",
    });
    expect(res.status).toBe(400);
    const body = await json(res);
    expect(body.error?.code).toBe("VALIDATION");
    expect(body.error?.details?.fields).toEqual(["kind", "name", "email", "organization", "role", "message", "idempotencyKey"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a non-JSON body is a 400 and a missing optional message is fine", async () => {
    expect((await post("{not json")).status).toBe(400);
    fetchMock.mockResolvedValue(ok({ success: true, reference: "AIVO-0A1B2C3D", duplicate: false }));
    const { message: _omit, ...withoutMessage } = VALID;
    expect((await post(withoutMessage)).status).toBe(200);
    expect("message" in forwardedBody()).toBe(false);
  });

  it("honeypot: 200 with a null reference, nothing forwarded", async () => {
    const res = await post({ ...VALID, hp: "http://spam.example" });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      status: "success",
      data: {
        success: true, reference: null, duplicate: false, status: "received", appointment: null,
        nextStep: { code: "team_reply_with_proposed_times", replyWithinBusinessDays: 1 },
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rate limited: 429 with retry-after in the header and the envelope, nothing forwarded", async () => {
    rlMock.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 37_000, retryAfterSeconds: 37 });
    const res = await post(VALID);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("37");
    const body = await json(res);
    expect(body.error?.code).toBe("RATE_LIMITED");
    expect(body.error?.details?.retryAfterSeconds).toBe(37);
    expect(rlMock).toHaveBeenCalledWith([
      { scope: "ip", id: "203.0.113.9", bucket: "mkt:enquiry", limit: 5, windowMs: 60_000 },
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("COMMS_SVC_URL unset: 503 COMMS_UNCONFIGURED, nothing forwarded", async () => {
    delete process.env.COMMS_SVC_URL;
    const res = await post(VALID);
    expect(res.status).toBe(503);
    expect((await json(res)).error?.code).toBe("COMMS_UNCONFIGURED");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("comms-svc unreachable: 502 COMMS_UNREACHABLE", async () => {
    fetchMock.mockRejectedValue(new Error("ECONNREFUSED"));
    const res = await post(VALID);
    expect(res.status).toBe(502);
    expect((await json(res)).error?.code).toBe("COMMS_UNREACHABLE");
  });

  it("upstream failures: 5xx → 502, 4xx → 400, a 2xx without a reference → 502 (all ENQUIRY_FAILED)", async () => {
    fetchMock.mockResolvedValueOnce(ok({ error: "boom" }, 500));
    let res = await post(VALID);
    expect(res.status).toBe(502);
    expect((await json(res)).error?.code).toBe("ENQUIRY_FAILED");

    fetchMock.mockResolvedValueOnce(ok({ error: "bad" }, 400));
    res = await post(VALID);
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("ENQUIRY_FAILED");

    fetchMock.mockResolvedValueOnce(ok({ success: true }));
    res = await post(VALID);
    expect(res.status).toBe(502);
    expect((await json(res)).error?.code).toBe("ENQUIRY_FAILED");
  });

  it("discovery success maps reference + duplicate and forwards to demo-request without hp", async () => {
    fetchMock.mockResolvedValue(ok({ success: true, reference: "AIVO-1A2B3C4D", duplicate: false }));
    const res = await post({ ...VALID, name: "  Jordan Ellis  " });
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      status: "success",
      data: {
        success: true, reference: "AIVO-1A2B3C4D", duplicate: false, status: "received", appointment: null,
        nextStep: { code: "team_reply_with_proposed_times", replyWithinBusinessDays: 1 },
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe("http://comms.test/api/comms/public/demo-request");
    const forwarded = forwardedBody();
    expect(forwarded).toEqual({
      name: "Jordan Ellis",
      email: VALID.email,
      company: VALID.organization,
      role: "district",
      message: VALID.message,
      source: "discovery_page",
      idempotencyKey: VALID.idempotencyKey,
    });
    expect("hp" in forwarded).toBe(false);
    expect("kind" in forwarded).toBe(false);
  });

  it("a replay comes back as duplicate:true with the original reference", async () => {
    fetchMock.mockResolvedValue(ok({ success: true, reference: "AIVO-1A2B3C4D", duplicate: true }));
    const body = await json(await post(VALID));
    expect(body.data).toMatchObject({ success: true, reference: "AIVO-1A2B3C4D", duplicate: true, status: "received", appointment: null });
  });

  it("C12: the upstream wait is bounded — a hung comms-svc is 502 COMMS_UNREACHABLE (timeout), never a spinner", async () => {
    const { ENQUIRY_UPSTREAM_TIMEOUT_MS } = await import("@/components/marketing/intake/enquiry-contract");
    expect(ENQUIRY_UPSTREAM_TIMEOUT_MS).toBeGreaterThan(0);
    expect(ENQUIRY_UPSTREAM_TIMEOUT_MS).toBeLessThanOrEqual(15_000);
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          expect(signal).toBeInstanceOf(AbortSignal);
          // Simulate the platform firing the bounded timeout (the real one is ENQUIRY_UPSTREAM_TIMEOUT_MS).
          const err = new DOMException("The operation was aborted due to timeout", "TimeoutError");
          setTimeout(() => reject(err), 5);
        }),
    );
    const res = await post(VALID);
    expect(res.status).toBe(502);
    const body = await json(res);
    expect(body.error?.code).toBe("COMMS_UNREACHABLE");
    expect(body.error?.details?.reason).toBe("timeout");
    expect(fetchMock.mock.calls[0]![1]!.signal).toBeInstanceOf(AbortSignal);
  });

  it("C12: upstream 409 (same key, changed payload) → 409 ENQUIRY_CONFLICT with the original reference and correction path", async () => {
    fetchMock.mockResolvedValue(ok({ error: "idempotency_conflict", reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" }, 409));
    const res = await post({ ...VALID, message: "edited after a lost response" });
    expect(res.status).toBe(409);
    const body = await json(res);
    expect(body.error?.code).toBe("ENQUIRY_CONFLICT");
    expect(body.error?.details).toEqual({ reference: "AIVO-1A2B3C4D", correction: "resubmit_with_new_key" });
  });

  it("C12: upstream 429 is passed through as RATE_LIMITED with retry-after", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 429, headers: { "retry-after": "12" } }));
    const res = await post(VALID);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("12");
    const body = await json(res);
    expect(body.error?.code).toBe("RATE_LIMITED");
    expect(body.error?.details?.retryAfterSeconds).toBe(12);
  });

  it("partner kind reaches partner-enquiry with its own source, trailing slash tolerated", async () => {
    process.env.COMMS_SVC_URL = "http://comms.test/";
    fetchMock.mockResolvedValue(ok({ success: true, reference: "AIVO-9F8E7D6C", duplicate: false }));
    const res = await post({ ...VALID, kind: "partner", role: "foundation" });
    expect(res.status).toBe(200);
    expect(fetchMock.mock.calls[0]![0]).toBe("http://comms.test/api/comms/public/partner-enquiry");
    const forwarded = forwardedBody();
    expect(forwarded.source).toBe("partner_enquiry_page");
    expect(forwarded.role).toBe("foundation");
    expect("hp" in forwarded).toBe(false);
  });

  // ── UX pack 2026-10-19 (M-2): truthful receipt + recoverable failures ──────

  it("a receipt is a received request with its genuine next step — never an appointment", async () => {
    fetchMock.mockResolvedValue(ok({ success: true, reference: "AIVO-5E6F7A8B", duplicate: false }));
    const body = await json(await post({ ...VALID, kind: "partner", role: "foundation" }));
    expect(body.data).toEqual({
      success: true,
      reference: "AIVO-5E6F7A8B",
      duplicate: false,
      status: "received",
      appointment: null,
      nextStep: { code: "partnerships_team_reply", replyWithinBusinessDays: 1 },
    });
  });

  it("a failed rate-limit store answers a JSON envelope (503 unavailable), fails closed, forwards nothing", async () => {
    rlMock.mockRejectedValue(new Error("REDIS_URL unset"));
    const res = await post(VALID);
    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = await json(res);
    expect(body.error?.code).toBe("COMMS_UNREACHABLE");
    expect(body.error?.details?.reason).toBe("protection_unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an upstream schema rejection naming a visitor field comes back as VALIDATION with the FORM field", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({ statusCode: 400, code: "FST_ERR_VALIDATION", error: "Bad Request", message: 'body/email must match format "email"' }, 400),
    );
    let body = await json(await post(VALID));
    expect(body.error?.code).toBe("VALIDATION");
    expect(body.error?.details?.fields).toEqual(["email"]);

    fetchMock.mockResolvedValueOnce(
      ok({ statusCode: 400, code: "FST_ERR_VALIDATION", error: "Bad Request", message: "body/company must NOT have more than 255 characters" }, 400),
    );
    body = await json(await post(VALID));
    expect(body.error?.details?.fields).toEqual(["organization"]);

    fetchMock.mockResolvedValueOnce(
      ok({ statusCode: 400, code: "FST_ERR_VALIDATION", error: "Bad Request", message: "body must have required property 'name'" }, 400),
    );
    body = await json(await post(VALID));
    expect(body.error?.details?.fields).toEqual(["name"]);
  });

  it("an upstream rejection of an INTERNAL field stays ENQUIRY_FAILED (nothing for the visitor to fix)", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({ statusCode: 400, code: "FST_ERR_VALIDATION", error: "Bad Request", message: "body/source must NOT have more than 100 characters" }, 400),
    );
    const res = await post(VALID);
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("ENQUIRY_FAILED");
  });
});
