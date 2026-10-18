/**
 * Serve modes & honest sourcing — pure derivation tests.
 *
 * The panel's whole contract is that absent telemetry produces an explicit
 * unknown: no default authored_only, no 0% fallback rate, no green gateway.
 * These tests pin that contract from the input side.
 */
import { describe, expect, it } from "vitest";
import { parsePrometheusText, pickGenerationFamilies } from "@/lib/generation-health/parse";
import {
  gatewayTone,
  isSilentFallback,
  normalizeServeRecords,
  observedServeMode,
  observeSourceModes,
  parseGatewayHealth,
  resolveEnvironmentIdentity,
  serveModeNotes,
  serveModeTone,
  summarizeAuthoredFallback,
  type ServeModeRow,
} from "../parse";

const families = (text: string) => pickGenerationFamilies(parsePrometheusText(text));

const METRICS = `
# TYPE lesson_generation_total counter
lesson_generation_total{source_mode="generated",model="claude",tutor="nova"} 80
lesson_generation_total{source_mode="authored",model="none",tutor="muse"} 18
lesson_generation_total{source_mode="authored_fallback",model="none",tutor="cadence"} 2
# TYPE lesson_authored_fallback_total counter
lesson_authored_fallback_total{reason="schema_invalid"} 1
lesson_authored_fallback_total{reason="ai_unreachable"} 1
`;

describe("resolveEnvironmentIdentity", () => {
  it("prefers an explicit environment variable", () => {
    expect(resolveEnvironmentIdentity({ AIVO_ENV: "staging", NODE_ENV: "production" })).toEqual({
      name: "staging",
      source: "AIVO_ENV",
    });
  });

  it("derives the cluster namespace from a configured service URL", () => {
    expect(
      resolveEnvironmentIdentity({
        NODE_ENV: "production",
        LEARNING_SVC_URL: "http://learning-svc.aivo-prod.svc.cluster.local:3000",
      }),
    ).toEqual({ name: "aivo-prod", source: "LEARNING_SVC_URL namespace" });
  });

  it("derives the cluster namespace from the family service URL", () => {
    expect(
      resolveEnvironmentIdentity({
        FAMILY_SVC_URL: "http://family-svc.aivo-staging.svc.cluster.local:3000",
      }),
    ).toEqual({ name: "aivo-staging", source: "FAMILY_SVC_URL namespace" });
  });

  it("strips the surface prefix from SENTRY_ENVIRONMENT", () => {
    expect(resolveEnvironmentIdentity({ SENTRY_ENVIRONMENT: "platform-admin-prod" }).name).toBe("prod");
  });

  it("refuses to call NODE_ENV=production an environment (staging runs it too)", () => {
    expect(resolveEnvironmentIdentity({ NODE_ENV: "production" })).toEqual({ name: null, source: null });
    expect(resolveEnvironmentIdentity({ NODE_ENV: "development" })).toEqual({
      name: "development",
      source: "NODE_ENV",
    });
  });
});

describe("observeSourceModes", () => {
  it("reads the committed-serve mix from the real counter", () => {
    const obs = observeSourceModes(families(METRICS));
    expect(obs.exported).toBe(true);
    expect(obs.totalServes).toBe(100);
    expect(obs.fallbackServes).toBe(2);
    expect(obs.bySource[0]).toEqual({ label: "generated", value: 80 });
    expect(obs.unknownSourceServes).toBe(0);
  });

  it("an absent family is unknown, NOT zero", () => {
    const obs = observeSourceModes([]);
    expect(obs.exported).toBe(false);
    expect(obs.totalServes).toBeNull();
    expect(obs.fallbackServes).toBeNull();
  });

  it("counts serves whose source mode fell outside the closed union", () => {
    const obs = observeSourceModes(
      families(`lesson_generation_total{source_mode="unknown",model="none",tutor="nova"} 3\n`),
    );
    expect(obs.unknownSourceServes).toBe(3);
  });
});

describe("summarizeAuthoredFallback", () => {
  it("derives the rate and the typed-reason breakdown from real counters", () => {
    const s = summarizeAuthoredFallback(families(METRICS));
    expect(s.exported).toBe(true);
    expect(s.window).toBe("process_lifetime");
    expect(s.ratePct).toBeCloseTo(2);
    expect(s.byReason).toEqual([
      { label: "schema_invalid", value: 1 },
      { label: "ai_unreachable", value: 1 },
    ]);
    // Every counted fallback is accounted for by a typed reason.
    expect(s.untypedFallbacks).toBe(0);
    expect(s.hasUnlabelledReason).toBe(false);
  });

  it("flags untyped fallbacks as the schema violation they are", () => {
    const s = summarizeAuthoredFallback(
      families(`
lesson_generation_total{source_mode="authored_fallback",model="none",tutor="cadence"} 5
lesson_authored_fallback_total{reason="invalid_json"} 2
`),
    );
    expect(s.untypedFallbacks).toBe(3);
  });

  it("detects a fallback counted with no reason label at all", () => {
    const s = summarizeAuthoredFallback(families(`lesson_authored_fallback_total 4\n`));
    expect(s.hasUnlabelledReason).toBe(true);
  });

  it("reports null (not 0%) when nothing is exported", () => {
    const s = summarizeAuthoredFallback([]);
    expect(s.exported).toBe(false);
    expect(s.ratePct).toBeNull();
    expect(s.fallbackServes).toBeNull();
    expect(s.untypedFallbacks).toBeNull();
    expect(s.byReason).toEqual([]);
  });

  it("does not divide by an empty denominator", () => {
    const s = summarizeAuthoredFallback(families(`lesson_generation_total{source_mode="authored"} 0\n`));
    expect(s.totalServes).toBe(0);
    expect(s.ratePct).toBeNull();
  });
});

describe("parseGatewayHealth / gatewayTone", () => {
  const doc = {
    status: "ok",
    service: "ai-svc",
    providersConfigured: { anthropic: true, gemini: false, openai: true },
    modelPriority: ["claude-a", "gpt-b", "gemini-c"],
    circuitBreakerDisabled: [],
    mockMode: false,
  };

  it("reads keys present and lockouts without any live probe input", () => {
    const h = parseGatewayHealth(doc);
    expect(h.state).toBe("read");
    if (h.state !== "read") return;
    expect(h.keysPresent).toBe(2);
    expect(h.providersConfigured).toHaveLength(3);
    expect(h.lockedOutModels).toEqual([]);
    expect(gatewayTone(h)).toBe("ok");
  });

  it("no provider key is danger, not ok", () => {
    const h = parseGatewayHealth({ ...doc, providersConfigured: { anthropic: false } });
    expect(gatewayTone(h)).toBe("danger");
  });

  it("every model locked out is danger; some locked out is warn", () => {
    expect(gatewayTone(parseGatewayHealth({ ...doc, circuitBreakerDisabled: ["claude-a"] }))).toBe("warn");
    expect(
      gatewayTone(parseGatewayHealth({ ...doc, circuitBreakerDisabled: ["claude-a", "gpt-b", "gemini-c"] })),
    ).toBe("danger");
  });

  it("mock mode is never reported as healthy", () => {
    expect(gatewayTone(parseGatewayHealth({ ...doc, mockMode: true }))).toBe("warn");
  });

  it("an unreadable document is unreachable, and unreachable is not ok", () => {
    expect(parseGatewayHealth(null).state).toBe("unreachable");
    expect(gatewayTone({ state: "unreachable", detail: "x" })).toBe("warn");
    expect(gatewayTone({ state: "not_configured" })).toBe("neutral");
  });
});

describe("serve records", () => {
  const wire = {
    serves: [
      {
        tutorSlug: "cadence",
        contentSource: "authored_fallback",
        generationMode: "llm_preferred",
        fallbackReason: "schema_invalid",
        servedAt: "2026-08-09T09:11:00Z",
      },
      { tutorSlug: "nova", contentSource: "generated", generationMode: "llm_preferred", servedAt: "2026-08-09T09:14:00Z" },
      { contentSource: "authored_fallback", generationMode: "llm_preferred" },
      "not an object",
    ],
  };

  it("normalises rows without inventing missing fields", () => {
    const rows = normalizeServeRecords(wire);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual({
      tutor: "nova",
      contentSource: "generated",
      generationMode: "llm_preferred",
      fallbackReason: null,
      servedAt: "2026-08-09T09:14:00Z",
    });
    expect(rows[2].tutor).toBeNull();
    expect(rows[2].servedAt).toBeNull();
  });

  it("accepts a bare array and an items[] envelope", () => {
    expect(normalizeServeRecords([{ tutor: "sage" }])).toHaveLength(1);
    expect(normalizeServeRecords({ items: [{ tutor: "sage" }] })).toHaveLength(1);
    expect(normalizeServeRecords(null)).toEqual([]);
  });

  it("names a fallback with no reason as a silent fallback", () => {
    const rows = normalizeServeRecords(wire);
    expect(isSilentFallback(rows[0])).toBe(false);
    expect(isSilentFallback(rows[1])).toBe(false);
    expect(isSilentFallback(rows[2])).toBe(true);
  });

  it("takes the effective mode from the newest record that carries one", () => {
    expect(observedServeMode(normalizeServeRecords(wire))).toBe("llm_preferred");
    expect(observedServeMode([])).toBeNull();
    expect(
      observedServeMode(normalizeServeRecords([{ tutor: "nova", generationMode: "not_a_mode" }])),
    ).toBeNull();
  });
});

describe("serveModeTone", () => {
  it("never paints an unknown mode as healthy", () => {
    expect(serveModeTone(null)).toBe("neutral");
    expect(serveModeTone("llm_preferred")).toBe("ok");
    expect(serveModeTone("llm_required")).toBe("warn");
  });
});

describe("serveModeNotes", () => {
  const base: ServeModeRow = {
    environment: { name: "aivo-prod", source: "LEARNING_SVC_URL namespace" },
    mode: null,
    modeSource: null,
    modeUnknownReason: "no endpoint publishes it",
    killSwitch: { state: "unknown", detail: "admin-svc feature-flag inventory unavailable (timeout)" },
    sourceModes: observeSourceModes([]),
    scorecard: { state: "not certification-bound", detail: "LESSON_SCORECARD_PATH is unset" },
  };

  it("says unknown when the kill switch and the mix cannot be read", () => {
    const notes = serveModeNotes(base).join(" | ");
    expect(notes).toContain("Kill-switch state unknown");
    expect(notes).toContain("unknown, not zero");
  });

  it("distinguishes a measured empty mix from an unreadable one", () => {
    const notes = serveModeNotes({
      ...base,
      sourceModes: observeSourceModes(families("lesson_generation_total 0\n")),
      killSwitch: { state: "engaged", source: "admin-svc feature-flag inventory" },
    }).join(" | ");
    expect(notes).toContain("No lesson serve has been committed");
    expect(notes).toContain("kill switch is engaged");
  });
});
