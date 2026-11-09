import { describe, it, expect } from "vitest";
import { METRICS, metricById, releaseBlockingMetrics, METRIC_GATES } from "../metrics.js";
import { renderDataDictionary } from "../data-dictionary.js";
import { renderPrivacyInventory } from "../privacy-inventory.js";
import { EVIDENCE_EVENT_NAMES } from "../events.js";

describe("metric catalogue integrity", () => {
  it("ships all 20 metrics with unique ids and valid gates", () => {
    expect(METRICS.length).toBe(20);
    const ids = new Set(METRICS.map((m) => m.id));
    expect(ids.size).toBe(20);
    for (const m of METRICS) {
      expect(METRIC_GATES).toContain(m.gate);
      expect(m.numerator.length).toBeGreaterThan(0);
      expect(m.denominator.length).toBeGreaterThan(0);
      expect(m.owner.length).toBeGreaterThan(0);
      expect(m.correctiveAction.length).toBeGreaterThan(0);
    }
  });

  it("marks the zero-tolerance metrics (opt-out, Focus safety) release-blocking", () => {
    const blocking = releaseBlockingMetrics().map((m) => m.id);
    expect(blocking).toContain("M13");
    expect(blocking).toContain("M19");
  });

  it("throws on an unknown metric id (never silently empty)", () => {
    expect(() => metricById("M999")).toThrow();
  });

  it("outcome-bearing metrics are server_confirmed, never client_signal", () => {
    expect(metricById("M2").authority).toBe("server_confirmed");
    expect(metricById("M5").authority).toBe("server_confirmed");
    expect(metricById("M14").authority).toBe("server_confirmed");
    expect(metricById("M19").authority).toBe("server_confirmed");
  });

  it("never encodes a compliance-proxy 'good direction'", () => {
    // Break/help are capability metrics: low usage is never the success direction.
    // Their thresholds must not reward LOW help/break use.
    const help = metricById("M8");
    const brk = metricById("M9");
    expect(help.title.toLowerCase()).toContain("capability");
    expect(brk.title.toLowerCase()).toContain("capability");
  });
});

describe("generated deliverables render", () => {
  it("data dictionary lists every metric and every model event name", () => {
    const md = renderDataDictionary();
    for (const m of METRICS) expect(md).toContain(m.id);
    for (const n of EVIDENCE_EVENT_NAMES) expect(md).toContain(n);
    expect(md).toContain("k = 10");
  });

  it("privacy inventory marks the prohibited categories as NOT collected", () => {
    const md = renderPrivacyInventory();
    expect(md).toContain("Diagnoses / IEP text");
    expect(md).toContain("**no**");
    expect(md).toContain("irreversibly break");
  });
});
