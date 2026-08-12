/**
 * First-party crash-report intake — the contract that replaces a third-party
 * crash SDK. Two layers under test:
 *
 *   1. The shared sanitizer (`@/lib/client-errors`) — the SAME code the mobile
 *      reporter runs before send and the route re-runs on receipt: PII
 *      redaction, length caps, unknown-key dropping, never-throws.
 *   2. The route (`POST /api/client-errors`) — anonymous by design (no session,
 *      no bearer, no actor resolution), rate-limited per IP, size-capped, and
 *      landing exactly one structured `client_error_report` log line per
 *      accepted report.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  CLIENT_ERROR_LIMITS,
  clientErrorKey,
  redactText,
  sanitizeClientErrorReport,
} from "../../lib/client-errors";
import { _resetRateLimits } from "../core/ratelimit";

const validReport = (over: Record<string, unknown> = {}) => ({
  name: "TypeError",
  message: "Cannot read property 'week' of undefined",
  stack: "TypeError: Cannot read property\n  at ParentHome\ncomponentStack: in ParentHome",
  scope: "home",
  screen: "home",
  role: "parent",
  fatal: false,
  platform: "ios",
  osVersion: "26.6",
  updateId: "update-1234",
  runtimeVersion: "fp-abcd",
  occurredAt: "2026-08-12T09:43:00.000Z",
  count: 1,
  ...over,
});

describe("redactText / sanitizeClientErrorReport", () => {
  it("redacts emails, long digit runs, and token-like blobs from message + stack", () => {
    const r = sanitizeClientErrorReport(
      validReport({
        message: "login failed for testparent@aivolearning.com pin 1234567 tok eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9",
        stack: "at fn (caller: someone@example.org)",
      }),
    )!;
    expect(r.message).not.toContain("testparent@aivolearning.com");
    expect(r.message).toContain("[email]");
    expect(r.message).not.toContain("1234567");
    expect(r.message).not.toContain("eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(r.stack).toContain("[email]");
  });

  it("caps every field at its declared limit", () => {
    const r = sanitizeClientErrorReport(
      validReport({
        message: "m".repeat(10_000),
        stack: "s".repeat(100_000),
        name: "N".repeat(1000),
        screen: "x".repeat(1000),
      }),
    )!;
    expect(r.message.length).toBeLessThanOrEqual(CLIENT_ERROR_LIMITS.message);
    expect(r.stack.length).toBeLessThanOrEqual(CLIENT_ERROR_LIMITS.stack);
    expect(r.name.length).toBeLessThanOrEqual(CLIENT_ERROR_LIMITS.name);
    expect(r.screen.length).toBeLessThanOrEqual(CLIENT_ERROR_LIMITS.screen);
  });

  it("drops unknown keys — nothing can be smuggled into the server log", () => {
    const r = sanitizeClientErrorReport(validReport({ userId: "u-1", email: "a@b.c", extra: { deep: true } }))!;
    expect(r).not.toHaveProperty("userId");
    expect(r).not.toHaveProperty("email");
    expect(r).not.toHaveProperty("extra");
  });

  it("strips control characters so a report cannot forge extra log lines", () => {
    const r = sanitizeClientErrorReport(validReport({ message: 'a\n{"level":"info","msg":"forged"}\nb' }))!;
    expect(r.message).not.toContain("\n");
  });

  it("rejects non-report shapes and empty reports; clamps count", () => {
    expect(sanitizeClientErrorReport(null)).toBeNull();
    expect(sanitizeClientErrorReport("boom")).toBeNull();
    expect(sanitizeClientErrorReport([])).toBeNull();
    expect(sanitizeClientErrorReport({ name: "Error" })).toBeNull(); // no message, no stack
    expect(sanitizeClientErrorReport(validReport({ count: 1e9 }))!.count).toBe(CLIENT_ERROR_LIMITS.count);
    expect(sanitizeClientErrorReport(validReport({ count: -5 }))!.count).toBe(1);
    expect(sanitizeClientErrorReport(validReport({ count: "nope" }))!.count).toBe(1);
  });

  it("keys coalescing on name+message+scope+screen", () => {
    const a = sanitizeClientErrorReport(validReport())!;
    const b = sanitizeClientErrorReport(validReport({ osVersion: "18.0" }))!;
    const c = sanitizeClientErrorReport(validReport({ screen: "billing" }))!;
    expect(clientErrorKey(a)).toBe(clientErrorKey(b));
    expect(clientErrorKey(a)).not.toBe(clientErrorKey(c));
    expect(redactText("plain text stays put")).toBe("plain text stays put");
  });

  it("preserves minified release-frame offsets — the stack must stay symbolicatable", () => {
    // Hermes/Metro release bundles are one huge line: frame columns are 7-8
    // digit runs, which the generic digit rule would destroy. The whole point
    // of this pipeline is a stack that maps back to source.
    const r = sanitizeClientErrorReport(
      validReport({
        stack:
          "TypeError: boom\n at anonymous (address at index.android.bundle:1:2846204)\n at anonymous (address at index.android.bundle:1:98)",
        message: "boom near account 99887766 for real.person@familia.mx",
      }),
    )!;
    expect(r.stack).toContain(":1:2846204");
    expect(r.stack).toContain(":1:98");
    // The message keeps the strict rules even while the stack is shielded.
    expect(r.message).toContain("[digits]");
    expect(r.message).toContain("[email]");
  });

  it("redacts internationalized emails and separator-formatted phone numbers", () => {
    const r = sanitizeClientErrorReport(
      validReport({ message: "contacto josé@familia.mx tel 555-123-4567 y 555 123 4567" }),
    )!;
    expect(r.message).not.toContain("familia.mx");
    expect(r.message).not.toContain("555");
    expect(r.message).toContain("[email]");
    expect(r.message).toContain("[digits]");
  });

  it("never leaks a PII fragment sliced through by the truncation bound", () => {
    // Adversarial construction: a long digit run early in the message SHRINKS
    // under redaction, pulling a boundary-cut email fragment ("sarah" — cut
    // BEFORE its @, so no redactor can recognize it) back under the field
    // cap. The cut-tail scrub must remove it.
    const m = CLIENT_ERROR_LIMITS.message;
    const message =
      "1".repeat(300) + " " + "b".repeat(m + 256 - 300 - 2 - 5) + " sarah.lee@family-name.example.com";
    const r = sanitizeClientErrorReport(validReport({ message }))!;
    expect(r.message).not.toContain("sarah");
    expect(r.message.length).toBeLessThanOrEqual(m);
  });
});

describe("POST /api/client-errors", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    _resetRateLimits();
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    errorSpy.mockRestore();
  });

  const post = async (body: string, headers: Record<string, string> = {}) => {
    const { POST } = await import("../../app/api/client-errors/route");
    // Real HTTP clients (RN fetch included) always send Content-Length for a
    // string body; the route requires it so oversize is rejected UNREAD.
    return POST(
      new Request("http://localhost/api/client-errors", {
        method: "POST",
        body,
        headers: { "content-length": String(Buffer.byteLength(body, "utf8")), ...headers },
      }),
    );
  };

  it("accepts an anonymous report (no cookie, no bearer) and logs ONE structured line with the stack", async () => {
    const res = await post(JSON.stringify(validReport()));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; data: { received: boolean } };
    expect(body.status).toBe("success");
    expect(body.data.received).toBe(true);

    const lines = errorSpy.mock.calls
      .map((c) => String(c[0]))
      .filter((l) => l.includes("client_error_report"));
    expect(lines).toHaveLength(1);
    const logged = JSON.parse(lines[0]) as {
      msg: string;
      untrusted: boolean;
      report: { stack: string; scope: string; screen: string };
    };
    expect(logged.msg).toBe("client_error_report");
    expect(logged.untrusted).toBe(true);
    expect(logged.report.stack).toContain("ParentHome");
    expect(logged.report.scope).toBe("home");
  });

  it("re-sanitizes server-side: PII in a hostile report never reaches the log", async () => {
    const res = await post(
      JSON.stringify(validReport({ message: "user sarah.lee@family.example forgot pin 9876543" })),
    );
    expect(res.status).toBe(200);
    const line = errorSpy.mock.calls.map((c) => String(c[0])).find((l) => l.includes("client_error_report"))!;
    expect(line).not.toContain("sarah.lee@family.example");
    expect(line).not.toContain("9876543");
  });

  it("rejects malformed JSON, non-report bodies, and oversized payloads", async () => {
    expect((await post("not json")).status).toBe(400);
    expect((await post(JSON.stringify({ hello: "world" }))).status).toBe(400);
    const huge = JSON.stringify(validReport({ stack: "s".repeat(CLIENT_ERROR_LIMITS.bodyBytes + 1) }));
    expect((await post(huge)).status).toBe(413);
    // Nothing logged for any rejected body.
    const lines = errorSpy.mock.calls.map((c) => String(c[0])).filter((l) => l.includes("client_error_report"));
    expect(lines).toHaveLength(0);
  });

  it("rate-limits per IP and answers 429 with retry-after", async () => {
    const ipHeader = { "x-forwarded-for": "203.0.113.7" };
    for (let i = 0; i < 60; i++) {
      expect((await post(JSON.stringify(validReport({ message: `e${i}` })), ipHeader)).status).toBe(200);
    }
    const denied = await post(JSON.stringify(validReport({ message: "one too many" })), ipHeader);
    expect(denied.status).toBe(429);
    expect(denied.headers.get("retry-after")).toBeTruthy();
    // A different IP is unaffected.
    const other = await post(JSON.stringify(validReport()), { "x-forwarded-for": "198.51.100.9" });
    expect(other.status).toBe(200);
  });

  it("keys the rate limit on the RIGHTMOST x-forwarded-for hop — rotating the leftmost entry does not reset the bucket", async () => {
    // The leftmost XFF entry is client-supplied; edges APPEND the real peer.
    // A client rotating fake leftmost entries must still share one bucket.
    for (let i = 0; i < 60; i++) {
      const res = await post(JSON.stringify(validReport({ message: `r${i}` })), {
        "x-forwarded-for": `10.${i}.${i}.${i}, 198.51.100.50`,
      });
      expect(res.status).toBe(200);
    }
    const denied = await post(JSON.stringify(validReport({ message: "evasion attempt" })), {
      "x-forwarded-for": "10.99.99.99, 198.51.100.50",
    });
    expect(denied.status).toBe(429);
  });

  it("requires Content-Length so an oversized body is refused before it is read", async () => {
    const { POST } = await import("../../app/api/client-errors/route");
    const noLength = await POST(
      new Request("http://localhost/api/client-errors", { method: "POST", body: JSON.stringify(validReport()) }),
    );
    expect(noLength.status).toBe(411);
    // A declared length over the cap is rejected without buffering.
    const declared = await POST(
      new Request("http://localhost/api/client-errors", {
        method: "POST",
        body: "{}",
        headers: { "content-length": String(CLIENT_ERROR_LIMITS.bodyBytes + 1) },
      }),
    );
    expect(declared.status).toBe(413);
  });
});
