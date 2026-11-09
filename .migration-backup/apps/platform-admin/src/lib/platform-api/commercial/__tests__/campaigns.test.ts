import { afterEach, describe, expect, it, vi } from "vitest";
import { adaptCampaign, createCampaignDraft, isRouteUnavailable, listCampaigns, publishCampaign } from "../campaigns";
import { offerSummary, validateDraft } from "@/app/platform/coupons/campaigns/CampaignsClient";

describe("campaign contract adapter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fails closed on unknown status and missing outcomes", () => {
    const c = adaptCampaign({ id: "c1", status: "live!!", offer: { kind: "percent_off", percentOff: 25 } });
    expect(c.status).toBe("draft");
    expect(c.outcomes).toBeNull();
    expect(c.capabilities).toEqual([]);
    expect(c.providerSync.state).toBe("pending");
  });

  it("drops unknown channels and keeps provider outcomes", () => {
    const c = adaptCampaign({
      id: "c2",
      eligibility: { channels: ["web_checkout", "fax"], planIds: ["pro"] },
      outcomes: { paidOrders: 3, discountMinor: 900, netRevenueMinor: 2700, currency: "USD" },
    });
    expect(c.eligibility.channels).toEqual(["web_checkout"]);
    expect(c.outcomes?.paidOrders).toBe(3);
  });

  it("treats an unshipped route as unavailable, never as an empty success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    const r = await listCampaigns();
    expect(r.status).toBe("error");
    expect(isRouteUnavailable(r)).toBe(true);
  });

  it("sends expectedVersion on publish and the draft body verbatim", async () => {
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init?.body)) });
      return new Response("{}", { status: 200 });
    }));
    await publishCampaign("c 1", 7);
    expect(calls[0]).toEqual({ url: "/api/bff/billing/api/billing/admin/campaigns/c%201/publish", body: { expectedVersion: 7 } });
    const draft = {
      name: "Black Friday", templateKey: "black_friday", offer: { kind: "percent_off" as const, percentOff: 30 }, code: "BF30",
      eligibility: { planIds: ["pro"], channels: ["web_checkout" as const] },
      window: { startsAt: "2027-11-26T00:00", endsAt: "2027-11-30T23:59", timezone: "America/New_York" },
      limits: { maxRedemptions: null, maxPerCustomer: 1 }, duration: { kind: "once" as const, months: null },
    };
    await createCampaignDraft(draft);
    expect(calls[1].body).toEqual(draft);
  });

  it("validates drafts without hard-coded seasonal values", () => {
    const ok = { name: "Christmas", code: "XMAS", amount: "20", startsAt: "2027-12-01T00:00", endsAt: "2027-12-26T00:00", channels: ["web_checkout" as const], planIds: "pro", kind: "percent_off" as const };
    expect(validateDraft(ok)).toBeNull();
    expect(validateDraft({ ...ok, amount: "120" })).toMatch(/100/);
    expect(validateDraft({ ...ok, endsAt: "2027-11-01T00:00" })).toMatch(/after/);
    expect(validateDraft({ ...ok, channels: [] })).toMatch(/channel/);
    expect(offerSummary({ offer: { kind: "percent_off", percentOff: 20 }, duration: { kind: "repeating", months: 3 } })).toBe("20% off · 3 months");
  });
});
