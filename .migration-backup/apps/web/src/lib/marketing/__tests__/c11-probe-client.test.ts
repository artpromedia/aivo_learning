/**
 * C11 verifier probes — the browser tracker with `navigator.sendBeacon`
 * PRESENT (the primary transport real browsers use; the network test of
 * record only exercises the fetch fallback because Node has no sendBeacon).
 * Proves the consent gate holds on the beacon path, that every beacon body is
 * one the real route accepts, and that prototype-shaped attribution never
 * reaches the wire. Plus validator edge probes the suite of record skips.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetRateLimits } from "@/server/core/ratelimit";
import { RECOGNIZED_CAMPAIGN_IDS, TS_MAX, TS_MIN, validateMarketingEvent } from "../event-schema";

const COLLECT = "/api/marketing/collect";
const CAMPAIGN = RECOGNIZED_CAMPAIGN_IDS[0];

let beacons: Array<{ url: string; blob: Blob }>;
let fetches: number;
let store: Map<string, string>;

function installBrowser() {
  store = new Map<string, string>();
  beacons = [];
  fetches = 0;
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    location: { search: "" },
  };
  vi.stubGlobal("navigator", {
    sendBeacon: (url: string, data: Blob) => {
      beacons.push({ url, blob: data });
      return true;
    },
  });
  vi.stubGlobal("fetch", () => {
    fetches += 1;
    return Promise.resolve(new Response(null, { status: 200 }));
  });
}

async function freshModule() {
  vi.resetModules();
  const mod = await import("../analytics");
  mod.initMarketingCollector();
  return mod;
}

async function replay(b: { url: string; blob: Blob }) {
  const { POST } = await import("@/app/api/marketing/collect/route");
  return POST(
    new Request(`http://localhost${b.url}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
      body: await b.blob.text(),
    }),
  );
}

beforeEach(() => {
  installBrowser();
  _resetRateLimits();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "debug").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("C11 probe — consent gates the sendBeacon transport too", () => {
  it("with sendBeacon available: nothing is beaconed or fetched before consent, nor after essential-only", async () => {
    const a = await freshModule();
    a.setAttribution({ campaign: CAMPAIGN, partner: "foundations" });
    a.track({ name: "landing_page_viewed", route: "/pricing" });
    a.track({ name: "plan_selected", plan: "free" });
    expect(beacons).toHaveLength(0);
    expect(fetches).toBe(0);
    a.setConsent("essential");
    a.track({ name: "account_verified" });
    expect(beacons).toHaveLength(0);
    expect(fetches).toBe(0);
  });

  it("analytics consent: buffered + later events go out as beacons (fetch untouched), each body accepted by the real route; withdrawal stops it", async () => {
    const a = await freshModule();
    a.setAttribution({ campaign: CAMPAIGN });
    a.track({ name: "trust_document_requested", document: "subprocessors" });
    a.setConsent("analytics");
    a.track({ name: "tour_step_viewed", step: 7 });
    expect(beacons).toHaveLength(2);
    expect(fetches).toBe(0);
    for (const b of beacons) {
      expect(b.url).toBe(COLLECT);
      expect(b.blob.type).toBe("application/json");
      const res = await replay(b);
      expect(res.status, await b.blob.text()).toBe(200);
    }
    const first = JSON.parse(await beacons[0].blob.text()) as Record<string, unknown>;
    expect(first).toMatchObject({ name: "trust_document_requested", document: "subprocessors", campaign: CAMPAIGN });
    a.setConsent("essential");
    a.track({ name: "account_verified" });
    expect(beacons).toHaveLength(2);
  });

  it("prototype-shaped or non-catalog attribution never reaches the beacon", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    a.setAttribution({ campaign: "__proto__", partner: "constructor" });
    a.track({ name: "account_verified" });
    expect(beacons).toHaveLength(1);
    const body = JSON.parse(await beacons[0].blob.text()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["name", "ts"]);
    expect((await replay(beacons[0])).status).toBe(200);
  });
});

describe("C11 probe — validator edges the suite of record skips", () => {
  const reasonOf = (r: ReturnType<typeof validateMarketingEvent>) => (r.ok ? "ok" : r.reason);

  it("a null-prototype object is a plain payload; an array-valued name is unknown", () => {
    const nullProto = Object.create(null) as Record<string, unknown>;
    nullProto.name = "plan_selected";
    nullProto.plan = "free";
    expect(validateMarketingEvent(nullProto)).toEqual({ ok: true, event: { name: "plan_selected", plan: "free" } });
    expect(reasonOf(validateMarketingEvent({ name: ["plan_selected"] }))).toBe("unknown_event");
  });

  it("a common optional field promoted to required by an event is really required", () => {
    expect(reasonOf(validateMarketingEvent({ name: "campaign_source" }))).toBe("missing_field");
    expect(reasonOf(validateMarketingEvent({ name: "campaign_source", campaign: null }))).toBe("missing_field");
    expect(reasonOf(validateMarketingEvent({ name: "partner_referral_source", partner: "foundations" }))).toBe("ok");
  });

  it("timestamp bounds are inclusive and exact", () => {
    expect(reasonOf(validateMarketingEvent({ name: "account_verified", ts: TS_MIN }))).toBe("ok");
    expect(reasonOf(validateMarketingEvent({ name: "account_verified", ts: TS_MAX }))).toBe("ok");
    expect(reasonOf(validateMarketingEvent({ name: "account_verified", ts: TS_MAX + 1 }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "account_verified", ts: TS_MIN - 1 }))).toBe("invalid_integer");
    expect(reasonOf(validateMarketingEvent({ name: "account_verified", ts: 1_720_000_000_000.5 }))).toBe("invalid_integer");
  });

  it("enum comparison is byte-exact: whitespace, case and homoglyphs are invalid", () => {
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "free " }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "FREE" }))).toBe("invalid_enum");
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "frее" }))).toBe("invalid_enum"); // Cyrillic е
    expect(reasonOf(validateMarketingEvent({ name: "plan_selected", plan: "free\u0000" }))).toBe("invalid_enum");
  });
});
