/**
 * C11 verify-1 probes — refutation attempts made after fix round 1, against
 * the REAL route, the REAL validator and the REAL client tracker:
 *   • compile-time: the DERIVED client type closes every string field (a
 *     learner URL, a plain `string`, an uncatalogued placement/locale/campaign,
 *     an excess sensitive property, an inherited name are all compile errors —
 *     tsc --noEmit over this file enforces the @ts-expect-error lines);
 *   • JSON shapes that could make JSON.parse or the validator throw (deep
 *     nesting within the 4 KiB cap, unterminated nesting, hundreds of keys)
 *     resolve to a constant-reason 4xx;
 *   • duplicate keys: a PII value that JSON.parse discards never reaches the
 *     sink even though the event is accepted;
 *   • odd content-length values (negative, non-numeric) fall through to the
 *     streamed bound rather than bypassing or breaking it;
 *   • the client-side drop path logs a constant string only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/marketing/collect/route";
import { _resetRateLimits } from "@/server/core/ratelimit";
import { _resetMarketingCollectorMetrics, getMarketingCollectorMetrics } from "@/server/core/observability";
import { validateMarketingEvent, type MarketingEvent, type MarketingRouteId, type SignupPlacement } from "../event-schema";

/* ── compile-time closure of the derived client type ── */
// @ts-expect-error — a learner/IEP URL is not a MarketingRouteId
const R_LEARNER_URL: MarketingEvent = { name: "landing_page_viewed", route: "/parent/learners/l-1/iep" };
// @ts-expect-error — a plain `string` is not assignable to the route catalog
const R_PLAIN_STRING: MarketingEvent = { name: "landing_page_viewed", route: "/" as string };
// @ts-expect-error — placement outside SIGNUP_PLACEMENTS
const R_PLACEMENT: MarketingEvent = { name: "family_signup_started", from: "anywhere" };
// @ts-expect-error — locale outside SUPPORTED_LOCALES
const R_LOCALE: MarketingEvent = { name: "app_download_click", store: "apple", surface: "auth", locale: "xx" };
// @ts-expect-error — excess (sensitive) property on the object literal
const R_EXCESS: MarketingEvent = { name: "plan_selected", plan: "free", learnerId: "l-1" };
// @ts-expect-error — an inherited name is not an event
const R_INHERITED: MarketingEvent = { name: "constructor" };
// @ts-expect-error — campaign outside RECOGNIZED_CAMPAIGN_IDS
const R_CAMPAIGN: MarketingEvent = { name: "campaign_source", campaign: "spring-2026" };
const OK_ROUTE: MarketingRouteId = "/pricing";
const OK_PLACEMENT: SignupPlacement = "homepage_hero";

const URL_ = "http://localhost/api/marketing/collect";
const IP = "203.0.113.120";
let sink: string[];
const sinkText = () => sink.join("\n");

function req(body: string, headers: Record<string, string> = {}) {
  return new Request(URL_, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP, ...headers },
    body,
  });
}
type Envelope = { ok?: boolean; error?: { code: string; message: string } };
const json = (res: Response) => res.json() as Promise<Envelope>;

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
  vi.unstubAllGlobals();
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("C11 verify-1 — the derived client type is closed (runtime agrees with the compile-time rejects)", () => {
  it("every compile-time reject above is also a runtime reject, and the catalogued literals validate", () => {
    for (const bad of [R_LEARNER_URL, R_PLACEMENT, R_LOCALE, R_EXCESS, R_INHERITED, R_CAMPAIGN]) {
      expect(validateMarketingEvent(bad).ok).toBe(false);
    }
    expect(validateMarketingEvent(R_PLAIN_STRING).ok).toBe(true); // "/" itself is catalogued; only the TYPE was too wide
    expect(validateMarketingEvent({ name: "landing_page_viewed", route: OK_ROUTE }).ok).toBe(true);
    expect(validateMarketingEvent({ name: "family_signup_started", from: OK_PLACEMENT }).ok).toBe(true);
  });
});

describe("C11 verify-1 — JSON shapes that could throw resolve to constant 4xx", () => {
  it("deeply nested arrays/objects within the cap, unterminated nesting, hundreds of keys", async () => {
    const cases: Array<[string, string]> = [
      ["[".repeat(1500) + "]".repeat(1500), "not_an_object"],
      ['{"a":'.repeat(600) + "1" + "}".repeat(600), "unknown_event"],
      ['{"name":"plan_selected","plan":' + "[".repeat(1000) + "]".repeat(1000) + "}", "invalid_type"],
      ["[".repeat(4000), "bad_json"],
      ["{" + Array.from({ length: 300 }, (_, i) => `"k${i}":${i}`).join(",") + "}", "too_many_fields"],
    ];
    for (const [body, reason] of cases) {
      expect(Buffer.byteLength(body, "utf8")).toBeLessThanOrEqual(4096);
      const res = await POST(req(body)); // must resolve, never reject
      expect(res.status, reason).toBe(400);
      expect((await json(res)).error?.message).toBe(`Event rejected: ${reason}`);
    }
    expect(getMarketingCollectorMetrics().accepted).toBe(0);
  });

  it("a duplicate key whose first (PII) value JSON.parse discards never reaches the sink, even though the event is accepted", async () => {
    const res = await POST(req('{"name":"plan_selected","plan":"SENTINEL_jane@example.com","plan":"free"}'));
    expect(res.status).toBe(200);
    expect(sinkText()).toContain('"plan":"free"');
    expect(sinkText()).not.toContain("SENTINEL");
  });

  it("a unicode-escaped `name` key is still the name (JSON semantics, not string matching)", async () => {
    const res = await POST(req('{"\\u006eame":"account_verified"}'));
    expect(res.status).toBe(200);
    expect(getMarketingCollectorMetrics().acceptedByEvent.account_verified).toBe(1);
  });

  it("negative / non-numeric content-length falls through to the streamed bound (no bypass, no crash)", async () => {
    const small = '{"name":"account_verified"}';
    expect((await POST(req(small, { "content-length": "-5" }))).status).toBe(200);
    expect((await POST(req(small, { "content-length": "abc" }))).status).toBe(200);
    const big = JSON.stringify({ name: "account_verified", pad: "S".repeat(8 * 1024) });
    expect((await POST(req(big, { "content-length": "-5" }))).status).toBe(413);
    expect(sinkText()).not.toContain("SSSS");
  });
});

describe("C11 verify-1 — the client drop path logs a constant string only", () => {
  it("a schema-rejected track() in non-production logs neither the event name nor any value", async () => {
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: { getItem: () => "analytics", setItem: () => undefined, removeItem: () => undefined },
      aivoAnalytics: { track: () => undefined },
    };
    vi.resetModules();
    const a = await import("../analytics");
    a.track({ name: "plan_selected", plan: "free", SENTINEL_learnerId: "SENTINEL_l-1" } as never);
    a.track({ name: "SENTINEL_exfiltrate" } as never);
    const errors = sink.filter((l) => l.includes("[marketing:analytics]"));
    expect(errors.length).toBe(2);
    expect(sinkText()).not.toContain("SENTINEL");
    expect(sinkText()).not.toContain("plan_selected");
  });
});
