/**
 * M04 — the collector's server-side allowlist. Proves the receiving contract
 * (not just a client spy): learner PII, unknown events/fields, oversized values
 * and non-opaque attribution are all rejected; a legitimate event is accepted
 * and reduced to allowlisted primitives.
 */
import { describe, it, expect } from "vitest";
import { validateMarketingEvent } from "../event-schema";

describe("validateMarketingEvent (M04 server allowlist)", () => {
  it("accepts a known event with permitted fields + opaque attribution", () => {
    const r = validateMarketingEvent({ name: "plan_selected", plan: "pro", campaign: "spring-2026", ts: 1720000000000 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.event.name).toBe("plan_selected");
      expect(r.event.plan).toBe("pro");
      expect(r.event.campaign).toBe("spring-2026");
    }
  });

  it("rejects an unknown event name", () => {
    const r = validateMarketingEvent({ name: "exfiltrate_everything" });
    expect(r).toEqual({ ok: false, reason: "unknown_event" });
  });

  it("rejects a sensitive key (learner PII can never enter analytics)", () => {
    for (const key of ["learnerId", "childName", "answer", "email", "diagnosis", "iepGoal"]) {
      const r = validateMarketingEvent({ name: "landing_page_viewed", route: "/", [key]: "x" });
      expect(r.ok, `${key} must be rejected`).toBe(false);
      if (!r.ok) expect(r.reason).toBe("sensitive_key");
    }
  });

  it("rejects a field not permitted for the event", () => {
    const r = validateMarketingEvent({ name: "product_tour_opened", plan: "pro" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("unexpected_field:plan");
  });

  it("rejects oversized string values and query/fragment-strips the rest", () => {
    const big = validateMarketingEvent({ name: "landing_page_viewed", route: "x".repeat(500) });
    expect(big.ok).toBe(false);
    const stripped = validateMarketingEvent({ name: "landing_page_viewed", route: "/pricing?utm=leak#frag" });
    expect(stripped.ok).toBe(true);
    if (stripped.ok) expect(stripped.event.route).toBe("/pricing");
  });

  it("rejects non-opaque campaign/partner ids", () => {
    const r = validateMarketingEvent({ name: "campaign_source", campaign: "drop table users; --" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("bad_attribution:campaign");
  });

  it("rejects a non-primitive field value", () => {
    const r = validateMarketingEvent({ name: "landing_page_viewed", route: { nested: true } });
    expect(r.ok).toBe(false);
  });
});
