/**
 * C11 verifier probes — refutation attempts against the MOUNTED
 * POST /api/marketing/collect handler (real route, real in-process limiter,
 * real shared schema, console captured as the log sink). Each case is a way
 * the original audit finding could still be true after the repair:
 *   • a content-length that LIES under the cap must not bypass the streamed bound;
 *   • a body stream that errors mid-read must be a 4xx, never a throw, and the
 *     transport error text must never reach the sink;
 *   • invalid UTF-8 and prototype-shaped JSON are 4xx and pollute nothing;
 *   • the cap boundary is exact (4096 read + validated, 4097 refused);
 *   • a multi-KiB sensitive key name never reaches sink/response/counters;
 *   • the bounded counters are visible on GET /api/health (aggregation
 *     evidence produced locally, with only the DB probe stubbed).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import { _resetRateLimits } from "@/server/core/ratelimit";
import { _resetMarketingCollectorMetrics, getMarketingCollectorMetrics } from "@/server/core/observability";

// /api/health verifies DB connectivity before it reports metrics; only that
// probe is stubbed — the route handler, counters and collector are real.
vi.mock("@/server/db/client", () => ({
  getDb: async () => ({ execute: async () => [] }),
}));

const URL_ = "http://localhost/api/marketing/collect";
const IP = "203.0.113.99";
const CAP = 4 * 1024;
const enc = (s: string) => new TextEncoder().encode(s);

let sink: string[];
const sinkText = () => sink.join("\n");

beforeEach(() => {
  sink = [];
  for (const level of ["log", "warn", "error", "info", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      sink.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    });
  }
  _resetRateLimits();
  _resetMarketingCollectorMetrics();
});
afterEach(() => {
  vi.restoreAllMocks();
});

function req(body: BodyInit | null, headers: Record<string, string> = {}) {
  return new Request(URL_, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP, ...headers },
    body,
    // Node's fetch requires half-duplex for streamed request bodies.
    ...(body instanceof ReadableStream ? ({ duplex: "half" } as Record<string, unknown>) : {}),
  });
}
type Envelope = { status?: string; data?: Record<string, unknown>; error?: { code: string; message: string } };
const json = (res: Response) => res.json() as Promise<Envelope>;

describe("C11 probe — bounded streamed read cannot be talked around", () => {
  it("a content-length that LIES under the cap still hits the streamed bound → 413, chunk content never logged", async () => {
    const big = JSON.stringify({ name: "plan_selected", plan: "free", pad: "S".repeat(8 * 1024) });
    const r = req(big, { "content-length": "10" });
    expect(r.headers.get("content-length")).toBe("10"); // the lie is really on the wire
    const res = await POST(r);
    expect(res.status).toBe(413);
    expect((await json(res)).error?.code).toBe("PAYLOAD_TOO_LARGE");
    expect(sinkText()).not.toContain("SSSS");
    expect(getMarketingCollectorMetrics()).toMatchObject({ accepted: 0, rejected: 1, rejectedByReason: { payload_too_large: 1 } });
  });

  it("a body stream that errors mid-read → 400 unreadable_body, no throw, transport error text never reaches the sink", async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled++ === 0) controller.enqueue(enc('{"name":"plan_selected","plan":"fr'));
        else controller.error(new Error("SENTINEL_socket_reset"));
      },
    });
    const res = await POST(req(stream));
    expect(res.status).toBe(400);
    expect((await json(res)).error?.message).toBe("Event rejected: unreadable_body");
    expect(sinkText()).not.toContain("SENTINEL");
    expect(sinkText()).not.toContain("plan_selected"); // the partial body is not logged either
  });

  it("invalid UTF-8 bytes → 400 bad_json without throwing", async () => {
    const res = await POST(req(new Uint8Array([0xff, 0xfe, 0x7b, 0x22, 0x6e, 0x22, 0x7d])));
    expect(res.status).toBe(400);
    expect((await json(res)).error?.message).toBe("Event rejected: bad_json");
  });

  it("the cap boundary is exact: 4096 bytes is read and validated, 4097 bytes is refused", async () => {
    const bodyOfSize = (n: number) => {
      const head = '{"name":"account_verified","k":"';
      const tail = '"}';
      return head + "x".repeat(n - head.length - tail.length) + tail;
    };
    const atCap = bodyOfSize(CAP);
    expect(Buffer.byteLength(atCap, "utf8")).toBe(CAP);
    const okRead = await POST(req(atCap));
    expect(okRead.status).toBe(400); // fully read, then the schema rejects the padding key
    expect((await json(okRead)).error?.message).toBe("Event rejected: unknown_field");
    const over = await POST(req(bodyOfSize(CAP + 1)));
    expect(over.status).toBe(413);
  });
});

describe("C11 probe — hostile shapes pollute nothing and leak nothing", () => {
  it("prototype-pollution shaped bodies → 400 unknown_field and Object.prototype is untouched", async () => {
    const bodies = [
      '{"__proto__":{"SENTINEL_polluted":true},"name":"account_verified"}',
      '{"constructor":{"prototype":{"SENTINEL_polluted":true}},"name":"account_verified"}',
      '{"name":"account_verified","__proto__":{"name":"landing_page_viewed","route":"/parent/learners/SENTINEL_l/iep"}}',
    ];
    for (const body of bodies) {
      const res = await POST(req(body));
      expect(res.status, body).toBe(400);
      expect((await json(res)).error?.message).toBe("Event rejected: unknown_field");
    }
    expect(({} as Record<string, unknown>).SENTINEL_polluted).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty("SENTINEL_polluted");
    expect(sinkText()).not.toContain("SENTINEL");
    expect(getMarketingCollectorMetrics().accepted).toBe(0);
  });

  it("a multi-KiB sensitive key name never reaches the sink, the response or the counters", async () => {
    const key = `SENTINEL_learner_${"k".repeat(3000)}`;
    const res = await POST(req(JSON.stringify({ name: "account_verified", [key]: "SENTINEL_value" })));
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(text).toContain("Event rejected: sensitive_field");
    expect(text).not.toContain("SENTINEL");
    expect(sinkText()).not.toContain("SENTINEL");
    expect(JSON.stringify(getMarketingCollectorMetrics())).not.toContain("SENTINEL");
    expect(sinkText()).toContain('"reason":"sensitive_field"'); // the sink WAS written to, with the code only
  });

  it("key order does not matter: a sensitive key listed before `name` is still classified by the event first", async () => {
    // name is looked up by own-property, not by iteration order.
    const res = await POST(req('{"SENTINEL_learnerId":"x","name":"nope"}'));
    expect((await json(res)).error?.message).toBe("Event rejected: unknown_event");
    const res2 = await POST(req('{"SENTINEL_learnerId":"x","name":"plan_selected","plan":"free"}'));
    expect((await json(res2)).error?.message).toBe("Event rejected: sensitive_field");
    expect(sinkText()).not.toContain("SENTINEL");
  });
});

describe("C11 probe — aggregation evidence on GET /api/health", () => {
  it("one synthetic accepted event and one rejection are visible as bounded counters on /api/health, with no raw content", async () => {
    const { GET } = await import("@/app/api/health/route");
    const accepted = await POST(req('{"name":"trust_document_requested","document":"dpa"}'));
    expect(accepted.status).toBe(200);
    expect(await json(accepted)).toEqual({ ok: true, received: true });
    const rejected = await POST(req('{"name":"plan_selected","plan":"SENTINEL_jane@example.com"}'));
    expect(rejected.status).toBe(400);

    const health = await GET();
    expect(health.status).toBe(200);
    const body = await json(health);
    expect(body.status).toBe("success");
    expect(body.data?.marketingCollector).toEqual({
      accepted: 1,
      rejected: 1,
      acceptedByEvent: { trust_document_requested: 1 },
      rejectedByReason: { invalid_enum: 1 },
    });
    expect(JSON.stringify(body)).not.toContain("SENTINEL");
    // The accepted sink line is the synthetic receipt: exactly the enumerated facts.
    const receipt = sink.map((l) => { try { return JSON.parse(l) as Record<string, unknown>; } catch { return null; } }).find((l) => l?.msg === "marketing_event");
    expect(receipt?.event).toEqual({ name: "trust_document_requested", document: "dpa" });
  });
});
