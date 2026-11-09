/**
 * R11 — consent gates the NETWORK, end to end. The real client tracker with
 * the real installed collector (`initMarketingCollector`) against a stubbed
 * `fetch` (no sendBeacon in this environment, so the collector's fetch
 * fallback is the transport), then the captured request body is fed to the
 * REAL /api/marketing/collect handler:
 *   • no consent → no request; essential-only → no request, before or after;
 *   • analytics consent → exactly one POST per event to the collector, with
 *     keepalive, whose body the mounted route accepts (200);
 *   • withdrawal stops the network again;
 *   • attribution from the URL is a catalog lookup: an unrecognised
 *     `utm_campaign` never reaches the wire, a recognised one does;
 *   • an event the shared schema rejects never reaches the wire at all.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RECOGNIZED_CAMPAIGN_IDS } from "../event-schema";
import { _resetRateLimits } from "@/server/core/ratelimit";

const COLLECT = "/api/marketing/collect";
const CAMPAIGN = RECOGNIZED_CAMPAIGN_IDS[0];

type Sent = { url: string; init: RequestInit };
let sent: Sent[];
let store: Map<string, string>;

function installBrowser() {
  store = new Map<string, string>();
  sent = [];
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    location: { search: "" },
  };
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return Promise.resolve(new Response(null, { status: 200 }));
  });
}

async function freshModule() {
  vi.resetModules();
  const mod = await import("../analytics");
  mod.initMarketingCollector();
  return mod;
}

/** Replay a captured client request through the real route handler. */
async function replay(s: Sent) {
  const { POST } = await import("@/app/api/marketing/collect/route");
  return POST(new Request(`http://localhost${s.url}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" }, body: s.init.body as string }));
}

beforeEach(() => {
  installBrowser();
  _resetRateLimits();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("consent gates the collector network", () => {
  it("no choice: no network; essential-only: no network before or after the choice", async () => {
    const a = await freshModule();
    a.track({ name: "landing_page_viewed", route: "/" });
    a.track({ name: "pricing_viewed", surface: "family" });
    expect(sent).toHaveLength(0);
    a.setConsent("essential");
    expect(sent).toHaveLength(0); // the buffer is discarded, not flushed
    a.track({ name: "plan_selected", plan: "free" });
    expect(sent).toHaveLength(0);
    expect(store.get("aivo.marketing.consent")).toBe("essential");
  });

  it("analytics consent: buffered + later events POST to the collector and the real route accepts them", async () => {
    const a = await freshModule();
    a.track({ name: "landing_page_viewed", route: "/" });
    a.track({ name: "trust_document_requested", document: "dpa" });
    expect(sent).toHaveLength(0);

    a.setConsent("analytics");
    expect(sent).toHaveLength(2);
    a.track({ name: "app_download_click", store: "apple", surface: "auth", locale: "de" });
    expect(sent).toHaveLength(3);

    for (const s of sent) {
      expect(s.url).toBe(COLLECT);
      expect(s.init.method).toBe("POST");
      expect(s.init.keepalive).toBe(true);
      const body = JSON.parse(s.init.body as string) as Record<string, unknown>;
      expect(typeof body.ts).toBe("number");
      const res = await replay(s);
      expect(res.status, JSON.stringify(body)).toBe(200);
    }
    expect((JSON.parse(sent[1].init.body as string) as { document: string }).document).toBe("dpa");
  });

  it("withdrawal (analytics → essential) stops the network again and discards anything queued", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    a.track({ name: "product_tour_opened" });
    expect(sent).toHaveLength(1);
    a.setConsent("essential");
    a.track({ name: "tour_step_viewed", step: 2 });
    a.track({ name: "account_verified" });
    expect(sent).toHaveLength(1);
  });
});

describe("attribution and schema at the client choke point", () => {
  it("an unrecognised campaign never reaches the wire; a catalogued one does (query/fragment stripped)", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    a.setAttribution({ campaign: "SENTINEL_jane.doe-1990?token=secret", partner: "SENTINEL_acme" });
    a.track({ name: "account_verified" });
    expect(sent).toHaveLength(1);
    expect(sent[0].init.body as string).not.toContain("SENTINEL");
    expect(JSON.parse(sent[0].init.body as string)).toEqual(expect.not.objectContaining({ campaign: expect.anything() }));

    a.setAttribution({ campaign: `${CAMPAIGN}?utm_source=meta#top`, partner: "foundations" });
    a.track({ name: "account_verified" });
    const body = JSON.parse(sent[1].init.body as string) as Record<string, unknown>;
    expect(body.campaign).toBe(CAMPAIGN);
    expect(body.partner).toBe("foundations");
    expect((await replay(sent[1])).status).toBe(200);
  });

  it("an event the shared schema rejects is dropped client-side — nothing is sent", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    a.track({ name: "plan_selected", plan: "free", learnerId: "SENTINEL_l-1" } as never);
    a.track({ name: "landing_page_viewed", route: "/parent/learners/SENTINEL_l-1/iep" } as never);
    a.track({ name: "results_viewed" } as never);
    expect(sent).toHaveLength(0);
    a.track({ name: "landing_page_viewed", route: "/" });
    expect(sent).toHaveLength(1);
  });
});
