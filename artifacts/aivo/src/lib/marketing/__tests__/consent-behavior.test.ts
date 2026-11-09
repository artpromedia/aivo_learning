/**
 * L-C4 — the cookie/consent behavior the Cookie Policy now describes must be
 * the behavior that actually runs:
 *   • default (no choice): optional analytics do NOT send; events buffer only;
 *   • accept: the buffered events flush and later events send;
 *   • decline (essential): the buffer is DISCARDED and nothing sends, before or
 *     after;
 *   • reopen + withdraw (accept → decline): sending stops and anything queued
 *     is discarded, with no leak after withdrawal;
 *   • the choice persists in the `aivo.marketing.consent` key named in the
 *     policy inventory.
 *
 * The module keeps a process-local buffer, so each case re-imports it fresh
 * against a stubbed window + localStorage.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CONSENT_KEY = "aivo.marketing.consent";

function installWindow() {
  const store = new Map<string, string>();
  const sent: unknown[] = [];
  const win = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    aivoAnalytics: { track: (p: unknown) => void sent.push(p) },
  };
  (globalThis as unknown as { window: unknown }).window = win;
  return { store, sent };
}

async function freshModule() {
  vi.resetModules();
  return import("../analytics");
}

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
  vi.restoreAllMocks();
});

describe("marketing consent behavior", () => {
  let sent: unknown[];
  let store: Map<string, string>;
  beforeEach(() => {
    ({ store, sent } = installWindow());
  });

  it("default (no choice): nothing sends; events buffer in memory only", async () => {
    const a = await freshModule();
    expect(a.getConsent()).toBe("unknown");
    a.track({ name: "pricing_viewed", surface: "family" });
    expect(sent).toHaveLength(0);
    expect(store.has(CONSENT_KEY)).toBe(false); // no storage write before a choice
  });

  it("accept flushes the pre-consent buffer and sends later events", async () => {
    const a = await freshModule();
    a.track({ name: "landing_page_viewed", route: "/" });
    a.track({ name: "plan_selected", plan: "free" });
    expect(sent).toHaveLength(0);

    a.setConsent("analytics");
    expect(sent).toHaveLength(2); // buffer flushed on opt-in
    expect(store.get(CONSENT_KEY)).toBe("analytics");

    a.track({ name: "account_verified" });
    expect(sent).toHaveLength(3); // later events send immediately
  });

  it("decline discards the buffer and never sends, before or after the choice", async () => {
    const a = await freshModule();
    a.track({ name: "landing_page_viewed", route: "/" });
    a.setConsent("essential");
    expect(sent).toHaveLength(0); // queued events discarded, not flushed
    expect(store.get(CONSENT_KEY)).toBe("essential");

    a.track({ name: "pricing_viewed", surface: "family" });
    expect(sent).toHaveLength(0); // and nothing sends afterwards
  });

  it("withdraw (accept → reopen → decline) stops sending and discards the queue", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    a.track({ name: "product_tour_opened" });
    expect(sent).toHaveLength(1);

    // Visitor reopens the banner and withdraws.
    a.setConsent("essential");
    const afterWithdraw = sent.length;
    a.track({ name: "tour_step_viewed", step: 2 });
    expect(sent).toHaveLength(afterWithdraw); // no further sends after withdrawal
    expect(a.getConsent()).toBe("essential");
  });

  it("persists the choice under the policy-named key across a reload", async () => {
    const a1 = await freshModule();
    a1.setConsent("analytics");
    expect(store.get(CONSENT_KEY)).toBe("analytics");

    // Simulate a fresh page load: the module re-imports, storage persists.
    const a2 = await freshModule();
    expect(a2.getConsent()).toBe("analytics");
    a2.track({ name: "account_verified" });
    expect(sent).toHaveLength(1); // consent restored from storage → sends
  });

  it("survives storage being blocked (private mode): consent still applies, no crash", async () => {
    // localStorage throws on every access.
    const win = (globalThis as unknown as { window: { localStorage: Storage } }).window;
    win.localStorage.getItem = () => {
      throw new Error("blocked");
    };
    win.localStorage.setItem = () => {
      throw new Error("blocked");
    };
    const a = await freshModule();
    expect(() => a.getConsent()).not.toThrow();
    expect(a.getConsent()).toBe("unknown"); // unreadable storage = no consent
    expect(() => a.setConsent("analytics")).not.toThrow();
    // consent still applies in-memory for this page view
    a.track({ name: "pricing_viewed", surface: "family" });
    expect(sent).toHaveLength(1);
  });
});

describe("marketing payload safety (M-C4)", () => {
  let sent: Array<Record<string, unknown>>;
  beforeEach(() => {
    ({ sent } = installWindow() as unknown as { sent: Array<Record<string, unknown>> });
  });

  it("strips query strings and fragments from string fields (no query leakage)", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    // R11: attribution is a catalog lookup after the strip — a recognised id
    // survives without its query; an unrecognised one is dropped entirely.
    a.setAttribution({ campaign: "AIVO_US_FAMILIES_FREE_TEST_01?token=secret&uid=abc" });
    // A caller that passes a raw location (the type forbids it) still can't leak the query.
    a.track({ name: "landing_page_viewed", route: "/families/get-started?ref=email#top" } as never);
    expect(sent).toHaveLength(1);
    expect(sent[0].route).toBe("/families/get-started");
    expect(sent[0].campaign).toBe("AIVO_US_FAMILIES_FREE_TEST_01");

    a.setAttribution({ campaign: "spring?token=secret&uid=abc" });
    a.track({ name: "account_verified" });
    expect(sent).toHaveLength(2);
    expect(sent[1].campaign).toBe("AIVO_US_FAMILIES_FREE_TEST_01"); // unrecognised id ignored; earlier valid one kept
  });

  it("drops any payload that carries a sensitive key, never sends it", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    // A malformed caller sneaks a learner id past the types via a cast.
    a.track({ name: "plan_selected", plan: "free", learnerId: "l-123" } as never);
    expect(sent).toHaveLength(0); // fail-closed: the whole event is dropped
  });

  it("ignores non-primitive attribution values instead of forwarding them", async () => {
    const a = await freshModule();
    a.setConsent("analytics");
    // Malformed attribution: an object value must not ride along.
    a.setAttribution({ campaign: { nested: "x" } as never });
    a.track({ name: "product_tour_opened" });
    // event still sends (its own fields are clean); the object attribution was dropped
    expect(sent).toHaveLength(1);
    expect(sent[0].campaign).toBeUndefined();
  });

  it("does not crash the journey when the collector is absent", async () => {
    const win = (globalThis as unknown as { window: Record<string, unknown> }).window;
    delete win.aivoAnalytics; // collector never initialized
    const a = await freshModule();
    a.setConsent("analytics");
    expect(() => a.track({ name: "results_viewed" as never })).not.toThrow();
  });
});
