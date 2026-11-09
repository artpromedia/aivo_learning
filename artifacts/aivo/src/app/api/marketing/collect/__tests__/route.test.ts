/**
 * R11 — POST /api/marketing/collect driven through the REAL handler, the real
 * in-process rate limiter, the real shared schema and the real structured
 * logger, with console captured as the log sink. Proves at the mounted
 * boundary (not just the helper):
 *   • constructor/toString/__proto__ names, unknown names, malformed JSON,
 *     arrays, non-objects → non-throwing 4xx with a CONSTANT reason;
 *   • every catalogued event (incl. trust_document_requested) is accepted and
 *     the sink line holds only enumerated facts;
 *   • missing / extra fields, invalid enums, bounded ints, PII-shaped values
 *     under allowed names, dynamic learner routes, PII-like field names;
 *   • oversized declared body → 413; oversized CHUNKED body with no
 *     content-length → 413 with the stream cancelled early (never fully read);
 *   • a body already locked or consumed upstream → 400 unreadable_body, never
 *     a thrown TypeError (the route contract is "never throws");
 *   • nothing a rejected request carried — key or value — reaches the sink,
 *     the response body or the aggregate counters;
 *   • bounded aggregate counters count by event name / reason code only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import {
  MARKETING_EVENTS,
  MARKETING_EVENT_NAMES,
  RECOGNIZED_CAMPAIGN_IDS,
  REJECTION_REASONS,
  TRUST_DOCUMENTS,
  type FieldSpec,
  type MarketingEventName,
} from "@/lib/marketing/event-schema";
import { _resetRateLimits } from "@/server/core/ratelimit";
import { _resetMarketingCollectorMetrics, getMarketingCollectorMetrics } from "@/server/core/observability";

const URL_ = "http://localhost/api/marketing/collect";
const IP = "203.0.113.77";
const CAMPAIGN = RECOGNIZED_CAMPAIGN_IDS[0];
/** Synthetic sentinels: none may ever appear in the sink or a response. */
const PII_VALUE = "SENTINEL_jane.doe@example.com";
const PII_KEY = "SENTINEL_learnerEmail";
const PII_ROUTE = "/parent/learners/SENTINEL_l-123/iep";

function sampleValue(spec: FieldSpec): string | number {
  return spec.kind === "int" ? spec.min : spec.values[0];
}
function sampleEvent(name: MarketingEventName): Record<string, unknown> {
  const out: Record<string, unknown> = { name };
  for (const [k, spec] of Object.entries(MARKETING_EVENTS[name].required)) out[k] = sampleValue(spec);
  return out;
}

function post(body: unknown, init: { headers?: Record<string, string>; ip?: string } = {}) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return POST(
    new Request(URL_, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": init.ip ?? IP, ...(init.headers ?? {}) },
      body: raw,
    }),
  );
}
type Envelope = { status?: string; ok?: boolean; error?: { code: string; message: string } };
const json = (res: Response) => res.json() as Promise<Envelope>;

/** Capture every console line: this IS the log sink (logEvent writes JSON lines to console). */
let sink: string[];
function sinkText() {
  return sink.join("\n");
}
function sinkLines(msg: string) {
  return sink
    .map((l) => {
      try {
        return JSON.parse(l) as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .filter((l): l is Record<string, unknown> => !!l && l.msg === msg);
}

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

describe("POST /api/marketing/collect — accepted events", () => {
  it.each(MARKETING_EVENT_NAMES)("%s → 200 and one PII-free sink line with only declared keys", async (name) => {
    const payload = { ...sampleEvent(name), ts: 1_720_000_000_000, campaign: CAMPAIGN };
    const res = await post(payload);
    expect(res.status, name).toBe(200);
    expect(await json(res)).toEqual({ ok: true, received: true });
    expect(res.headers.get("cache-control")).toBe("no-store");
    const lines = sinkLines("marketing_event");
    expect(lines).toHaveLength(1);
    const event = lines[0].event as Record<string, unknown>;
    expect(event.name).toBe(name);
    expect(event.campaign).toBe(CAMPAIGN);
    const declared = new Set(["name", "ts", "campaign", "partner", ...Object.keys(MARKETING_EVENTS[name].required), ...Object.keys(MARKETING_EVENTS[name].optional)]);
    for (const k of Object.keys(event)) expect(declared.has(k), `${name} leaked ${k}`).toBe(true);
    expect(typeof lines[0].correlationId).toBe("string");
    expect(getMarketingCollectorMetrics()).toMatchObject({ accepted: 1, rejected: 0, acceptedByEvent: { [name]: 1 } });
  });

  it("trust_document_requested is accepted for each public trust resource", async () => {
    for (const document of TRUST_DOCUMENTS) {
      const res = await post({ name: "trust_document_requested", document });
      expect(res.status, document).toBe(200);
    }
    expect(sinkLines("marketing_event").map((l) => (l.event as { document: string }).document)).toEqual([...TRUST_DOCUMENTS]);
  });
});

describe("POST /api/marketing/collect — non-throwing 4xx rejections with constant reasons", () => {
  async function expectRejected(body: unknown, reason: string, status = 400) {
    const res = await post(body);
    expect(res.status).toBe(status);
    const env = await json(res);
    expect(env.error?.code).toBe(status === 413 ? "PAYLOAD_TOO_LARGE" : "EVENT_REJECTED");
    if (status === 400) expect(env.error?.message).toBe(`Event rejected: ${reason}`);
    const warn = sinkLines("marketing_event_rejected");
    expect(warn.at(-1)?.reason).toBe(reason);
    expect(sinkLines("marketing_event")).toHaveLength(0);
    return env;
  }

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])("inherited event name %s → 400 unknown_event", async (name) => {
    await expectRejected({ name }, "unknown_event");
  });

  it("malformed JSON, arrays, scalars, empty and prototype-injected bodies → 400", async () => {
    await expectRejected("{not json", "bad_json");
    await expectRejected('{"name":"plan_selected","plan":"free"', "bad_json");
    await expectRejected([{ name: "plan_selected", plan: "free" }], "not_an_object");
    await expectRejected('"plan_selected"', "not_an_object");
    await expectRejected("null", "not_an_object");
    await expectRejected("", "empty_body");
    await expectRejected('{"__proto__":{"admin":true},"name":"plan_selected","plan":"free"}', "unknown_field");
    const noBody = await POST(new Request(URL_, { method: "POST", headers: { "x-forwarded-for": IP } }));
    expect(noBody.status).toBe(400);
    expect((await json(noBody)).error?.message).toBe("Event rejected: empty_body");
  });

  it("missing and extra fields", async () => {
    await expectRejected({ name: "plan_selected" }, "missing_field");
    await expectRejected({ name: "product_tour_opened", plan: "pro" }, "unknown_field");
    await expectRejected({ name: "plan_selected", plan: "free", a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7 }, "too_many_fields");
  });

  it("invalid enums and out-of-bounds integers", async () => {
    await expectRejected({ name: "plan_selected", plan: "platinum" }, "invalid_enum");
    await expectRejected({ name: "tour_step_viewed", step: 99 }, "invalid_integer");
    await expectRejected({ name: "tour_step_viewed", step: "2" }, "invalid_type");
    await expectRejected({ name: "account_verified", ts: 9.9e300 }, "invalid_integer");
  });

  it("PII-shaped values under otherwise-allowed fields, and dynamic learner routes", async () => {
    await expectRejected({ name: "plan_selected", plan: PII_VALUE }, "invalid_enum");
    await expectRejected({ name: "landing_page_viewed", route: PII_ROUTE }, "invalid_enum");
    await expectRejected({ name: "landing_page_viewed", route: "/learner/SENTINEL_l-1/lesson" }, "invalid_enum");
    await expectRejected({ name: "family_signup_started", from: "SENTINEL_Jane Doe" }, "invalid_enum");
  });

  it("arbitrary PII-like field names", async () => {
    await expectRejected({ name: "landing_page_viewed", route: "/", [PII_KEY]: PII_VALUE }, "sensitive_field");
    await expectRejected({ name: "landing_page_viewed", route: "/", learnerId: "SENTINEL_l-9" }, "sensitive_field");
    await expectRejected({ name: "landing_page_viewed", route: "/", childName: "SENTINEL_Ada" }, "sensitive_field");
    await expectRejected({ name: "landing_page_viewed", route: "/", SENTINEL_colour: "blue" }, "unknown_field");
  });

  it("non-catalogued attribution", async () => {
    await expectRejected({ name: "plan_selected", plan: "free", campaign: "SENTINEL_spring-2026" }, "invalid_attribution");
    await expectRejected({ name: "partner_referral_source", partner: "SENTINEL_acme" }, "invalid_attribution");
  });

  it("no rejected raw content ever reaches the sink, the response, or the counters", async () => {
    const probes: unknown[] = [
      { name: PII_VALUE },
      { name: "plan_selected", plan: PII_VALUE },
      { name: "plan_selected", plan: "free", [PII_KEY]: PII_VALUE },
      { name: "landing_page_viewed", route: PII_ROUTE },
      { name: "campaign_source", campaign: PII_VALUE },
      `{"name":"plan_selected","plan":"free","${PII_KEY}":"${PII_VALUE}"`, // malformed too
    ];
    const bodies: string[] = [];
    for (const p of probes) {
      const res = await post(p);
      expect(res.status).toBe(400);
      bodies.push(await res.text());
    }
    expect(sink.length).toBeGreaterThanOrEqual(probes.length); // the sink was actually written to
    expect(sinkText()).not.toContain("SENTINEL");
    expect(bodies.join("\n")).not.toContain("SENTINEL");
    const metrics = getMarketingCollectorMetrics();
    expect(JSON.stringify(metrics)).not.toContain("SENTINEL");
    expect(metrics.accepted).toBe(0);
    expect(metrics.rejected).toBe(probes.length);
    for (const reason of Object.keys(metrics.rejectedByReason)) {
      expect([...REJECTION_REASONS, "bad_json"]).toContain(reason);
    }
  });
});

describe("POST /api/marketing/collect — bounded body reads", () => {
  it("declared oversized body → 413 without reading it", async () => {
    const res = await post({ name: "plan_selected", plan: "free" }, { headers: { "content-length": String(1024 * 1024) } });
    expect(res.status).toBe(413);
    expect((await json(res)).error?.code).toBe("PAYLOAD_TOO_LARGE");
    expect(sinkLines("marketing_event_rejected").at(-1)?.reason).toBe("payload_too_large");
  });

  it("an oversized body with a truthful content-length → 413", async () => {
    const big = JSON.stringify({ name: "plan_selected", plan: "free", pad: "x".repeat(8 * 1024) });
    const res = await post(big);
    expect(res.status).toBe(413);
  });

  it("an oversized CHUNKED body (no content-length) → 413, and the stream is cancelled before it is fully read", async () => {
    const CHUNK = 512;
    const TOTAL_CHUNKS = 200; // 100 KiB if fully read; the cap is 4 KiB
    let pulled = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled >= TOTAL_CHUNKS) {
          controller.close();
          return;
        }
        pulled += 1;
        controller.enqueue(new TextEncoder().encode((pulled === 1 ? '{"name":"plan_selected","plan":"' : "").padEnd(CHUNK, "S")));
      },
      cancel() {
        cancelled = true;
      },
    });
    const req = new Request(URL_, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": IP },
      body: stream,
      // Node's fetch requires half-duplex for streamed request bodies.
      ...({ duplex: "half" } as Record<string, unknown>),
    });
    expect(req.headers.get("content-length")).toBeNull();
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect((await json(res)).error?.code).toBe("PAYLOAD_TOO_LARGE");
    expect(cancelled).toBe(true);
    // Bounded: stopped within a chunk or two of the cap, nowhere near the full stream.
    expect(pulled).toBeLessThanOrEqual(Math.ceil((4 * 1024) / CHUNK) + 2);
    expect(pulled).toBeLessThan(TOTAL_CHUNKS);
    expect(sinkText()).not.toContain("SSSS"); // no chunk content in the sink
  });

  it("a body already LOCKED or CONSUMED by an upstream reader → 400 unreadable_body, never a throw", async () => {
    const build = () =>
      new Request(URL_, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": IP },
        body: JSON.stringify({ name: "plan_selected", plan: "free", marker: "SENTINEL_locked_body" }),
      });

    // Locked: another reader holds the stream. getReader() would throw
    // "Invalid state: ReadableStream is locked" if called again.
    const locked = build();
    const held = locked.body!.getReader();
    expect(locked.body!.locked).toBe(true);
    const lockedRes = await POST(locked); // must resolve, not reject
    expect(lockedRes.status).toBe(400);
    expect((await json(lockedRes)).error).toMatchObject({ code: "EVENT_REJECTED", message: "Event rejected: unreadable_body" });
    held.releaseLock();

    // Consumed: the body was already fully read (e.g. a wrapper called req.text()).
    const consumed = build();
    await consumed.text();
    expect(consumed.bodyUsed).toBe(true);
    const consumedRes = await POST(consumed);
    expect(consumedRes.status).toBe(400);
    expect((await json(consumedRes)).error?.message).toBe("Event rejected: unreadable_body");

    // Both are counted under the constant reason; no error text, stack or
    // body content reaches the sink.
    expect(sinkLines("marketing_event_rejected").map((l) => l.reason)).toEqual(["unreadable_body", "unreadable_body"]);
    expect(getMarketingCollectorMetrics().rejectedByReason.unreadable_body).toBe(2);
    expect(sinkText()).not.toContain("SENTINEL_locked_body");
    expect(sinkText()).not.toMatch(/Invalid state|locked|TypeError/);
  });

  it("a chunked body under the cap is read and validated normally", async () => {
    const text = JSON.stringify({ name: "plan_selected", plan: "free" });
    const parts = [text.slice(0, 10), text.slice(10)];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const p of parts) controller.enqueue(new TextEncoder().encode(p));
        controller.close();
      },
    });
    const req = new Request(URL_, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": IP },
      body: stream,
      ...({ duplex: "half" } as Record<string, unknown>),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
  });
});

describe("POST /api/marketing/collect — rate limit and aggregation", () => {
  it("the per-IP window returns 429 with retry-after once exhausted, keyed on the rightmost forwarded hop", async () => {
    const ip = "198.51.100.5";
    for (let i = 0; i < 120; i += 1) {
      const res = await post({ name: "account_verified" }, { ip: `10.0.0.1, ${ip}` });
      expect(res.status).toBe(200);
    }
    const denied = await post({ name: "account_verified" }, { ip: `10.0.0.2, ${ip}` }); // rotating the leftmost hop doesn't reset it
    expect(denied.status).toBe(429);
    expect((await json(denied)).error?.code).toBe("RATE_LIMITED");
    expect(Number(denied.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    const other = await post({ name: "account_verified" }, { ip: "198.51.100.6" });
    expect(other.status).toBe(200);
  });

  it("aggregate counters are bounded to event names and reason codes", async () => {
    await post({ name: "account_verified" });
    await post({ name: "plan_selected", plan: "free" });
    await post({ name: "plan_selected", plan: "nope" });
    await post({ name: PII_VALUE });
    await post("{");
    expect(getMarketingCollectorMetrics()).toEqual({
      accepted: 2,
      rejected: 3,
      acceptedByEvent: { account_verified: 1, plan_selected: 1 },
      rejectedByReason: { invalid_enum: 1, unknown_event: 1, bad_json: 1 },
    });
  });
});
