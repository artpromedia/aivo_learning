import { afterEach, describe, expect, it, vi } from "vitest";
import { adaptDeal, createQuoteRevision, isCommerciallyAuthorized, listDealsForLead, retryFulfillment } from "../deals";

describe("sales deal contract adapter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never treats a won lead as commercially authorized without an authorization record", () => {
    const d = adaptDeal({ id: "d1", pipeline: "closed_won", order: { id: "o1", status: "active", authorization: {} } });
    expect(d.pipeline).toBe("closed_won");
    expect(isCommerciallyAuthorized(d.order)).toBe(false);
    expect(isCommerciallyAuthorized(adaptDeal({ order: { authorization: { kind: "net_terms", at: "2027-01-01" } } }).order)).toBe(true);
  });

  it("treats a quote without server validation as invalid and sorts newest revision first", () => {
    const d = adaptDeal({ quotes: [{ id: "q1", revision: 1 }, { id: "q2", revision: 2, validation: { ok: true } }] });
    expect(d.quotes.map((q) => q.id)).toEqual(["q2", "q1"]);
    expect(d.quotes[1].validation.ok).toBe(false);
  });

  it("keeps partner inventory to counts only", () => {
    const d = adaptDeal({ order: { partnerInventory: { purchased: 10, assigned: 4, redeemed: 3, remaining: 6, learners: [{ name: "x" }] } } });
    expect(d.order?.partnerInventory).toEqual({ purchased: 10, assigned: 4, redeemed: 3, remaining: 6 });
  });

  it("sends only offer references — never client-computed prices — on a quote revision", async () => {
    const calls: { url: string; body?: unknown }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response("[]", { status: 200 });
    }));
    await listDealsForLead("lead 1");
    await createQuoteRevision("d1", { expectedVersion: 3, lines: [{ offerId: "district", offerVersion: "2027.1", seats: 500 }], termStart: "2027-08-01", termEnd: "2028-07-31", billing: "invoice_net_terms", netTermsDays: 30, poReference: null });
    await retryFulfillment("o1", "seat_pool");
    expect(calls[0].url).toBe("/api/bff/admin/api/admin-svc/leads/lead%201/deals");
    expect(JSON.stringify(calls[1].body)).not.toMatch(/Minor|price|amount/i);
    expect(calls[2]).toEqual({ url: "/api/bff/admin/api/admin-svc/orders/o1/fulfillment/retry", body: { step: "seat_pool" } });
  });
});
