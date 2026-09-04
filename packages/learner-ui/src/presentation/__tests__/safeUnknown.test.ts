// @vitest-environment node
/**
 * LearnerPresentationResolution (D0). Runs in the NODE environment on
 * purpose: the module is bundled into React Native, so nothing in it may
 * depend on the jsdom globals the rest of this package's suites get.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import type {
  LearnerPresentationEnvelope,
  LearnerPresentationMode,
  LearnerPresentationProfile,
  SupportRepresentation,
} from "../safeUnknown.js";
import {
  LEARNER_AGE_BANDS,
  LEARNER_PRESENTATION_CACHE_KEY,
  LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS,
  LEARNER_PRESENTATION_ENVELOPE_SCHEMA_VERSION,
  LEARNER_PRESENTATION_MODES,
  LEARNER_PRESENTATION_PROFILES,
  LEARNER_PRESENTATION_STATES,
  SAFE_UNKNOWN_DENSITY,
  SUPPORT_FLOOR,
  SUPPORT_REPRESENTATION_IDS,
  envelopeFromProfile,
  isEnvelopeFresh,
  isLearnerPresentationAgeBand,
  isLearnerPresentationEnvelope,
  isLearnerPresentationMode,
  isLearnerPresentationProfile,
  learnerAgeBandFromGradeBand,
  learnerPresentationCacheKey,
  resolveLearnerPresentation,
  supportRepresentationForMode,
} from "../safeUnknown.js";

const NOW_MS = Date.parse("2026-03-10T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function envelope(
  profile: LearnerPresentationProfile,
  cachedAtMs: number,
): LearnerPresentationEnvelope {
  return envelopeFromProfile({
    profile,
    ageBand: "g35",
    nowIso: new Date(cachedAtMs).toISOString(),
  });
}

describe("closed vocabularies", () => {
  it("declares exactly the five profiles and the six modes", () => {
    expect([...LEARNER_PRESENTATION_PROFILES]).toEqual([
      "standard",
      "supported",
      "low_verbal",
      "non_verbal",
      "pre_symbolic",
    ]);
    expect([...LEARNER_PRESENTATION_MODES]).toEqual([
      "standard",
      "supported",
      "low_verbal",
      "non_verbal",
      "pre_symbolic",
      "safe_unknown",
    ]);
    expect([...LEARNER_PRESENTATION_STATES]).toEqual([
      "known",
      "cached_safe",
      "safe_unknown",
      "unavailable",
    ]);
    expect([...LEARNER_AGE_BANDS]).toEqual(["prek2", "g35", "g68", "g912"]);
  });

  it("declares the nine support floor ids in the D0 order", () => {
    expect([...SUPPORT_FLOOR]).toEqual([
      "help",
      "break",
      "read_aloud",
      "repeat",
      "show_differently",
      "scratchpad",
      "aac_input",
      "save_exit",
      "emergency_help",
    ]);
  });

  it("adds hint and ask_tutor to the floor for the representation record", () => {
    expect([...SUPPORT_REPRESENTATION_IDS]).toEqual([...SUPPORT_FLOOR, "hint", "ask_tutor"]);
    expect(SUPPORT_REPRESENTATION_IDS).toHaveLength(11);
  });

  it("pins the envelope cache key and schema version", () => {
    expect(LEARNER_PRESENTATION_CACHE_KEY).toBe("aivo.learner-presentation.v1");
    expect(LEARNER_PRESENTATION_ENVELOPE_SCHEMA_VERSION).toBe(1);
    expect(learnerPresentationCacheKey("learner-42")).toBe(
      "aivo.learner-presentation.v1.learner-42",
    );
  });

  it("pins the safe_unknown density at 72px targets with no motion", () => {
    expect(SAFE_UNKNOWN_DENSITY).toEqual({
      hitTarget: 72,
      motionBudget: 0,
      showSecondary: false,
      showTertiary: false,
      loopsAllowed: false,
    });
  });

  it("keeps the freshness bound at 30 days", () => {
    expect(LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS).toBe(30 * DAY_MS);
  });
});

describe("supportRepresentationForMode", () => {
  const expected: Record<LearnerPresentationMode, SupportRepresentation> = {
    standard: "full",
    supported: "full",
    low_verbal: "compact",
    non_verbal: "iconic",
    pre_symbolic: "iconic",
    safe_unknown: "full",
  };

  // Required mutation test 2: dropping ANY item from ANY mode must fail here.
  it("returns every support id for every mode, nothing omitted", () => {
    for (const mode of LEARNER_PRESENTATION_MODES) {
      const record = supportRepresentationForMode(mode);
      expect(Object.keys(record).sort()).toEqual([...SUPPORT_REPRESENTATION_IDS].sort());
      for (const id of SUPPORT_REPRESENTATION_IDS) {
        expect(record[id], `${mode} must carry ${id}`).toBe(expected[mode]);
      }
    }
  });

  it("covers every floor id plus hint and ask_tutor in all six modes", () => {
    for (const mode of LEARNER_PRESENTATION_MODES) {
      const record = supportRepresentationForMode(mode);
      for (const id of SUPPORT_FLOOR) {
        expect(record[id]).toBeDefined();
      }
      expect(record.hint).toBeDefined();
      expect(record.ask_tutor).toBeDefined();
      expect(Object.values(record).some((value) => value === undefined)).toBe(false);
    }
  });

  it("never emits a representation outside the closed set", () => {
    for (const mode of LEARNER_PRESENTATION_MODES) {
      for (const value of Object.values(supportRepresentationForMode(mode))) {
        expect(["full", "compact", "iconic"]).toContain(value);
      }
    }
  });

  it("gives safe_unknown the same full representation as standard", () => {
    expect(supportRepresentationForMode("safe_unknown")).toEqual(
      supportRepresentationForMode("standard"),
    );
  });

  it("falls back to the safe_unknown record for an unrecognized mode", () => {
    const record = supportRepresentationForMode("kindergarten" as LearnerPresentationMode);
    expect(record).toEqual(supportRepresentationForMode("safe_unknown"));
  });

  it("returns a frozen record so callers cannot filter it in place", () => {
    const record = supportRepresentationForMode("non_verbal");
    expect(Object.isFrozen(record)).toBe(true);
  });
});

describe("learnerAgeBandFromGradeBand", () => {
  it("maps the four adult facing bands", () => {
    expect(learnerAgeBandFromGradeBand("K-2")).toBe("prek2");
    expect(learnerAgeBandFromGradeBand("3-5")).toBe("g35");
    expect(learnerAgeBandFromGradeBand("6-8")).toBe("g68");
    expect(learnerAgeBandFromGradeBand("9-12")).toBe("g912");
  });

  it("returns null rather than guessing for anything else", () => {
    expect(learnerAgeBandFromGradeBand(null)).toBeNull();
    expect(learnerAgeBandFromGradeBand(undefined)).toBeNull();
    expect(learnerAgeBandFromGradeBand("")).toBeNull();
    expect(learnerAgeBandFromGradeBand("PreK")).toBeNull();
  });
});

describe("envelopeFromProfile", () => {
  it("builds the four field envelope and nothing else", () => {
    const built = envelopeFromProfile({
      profile: "low_verbal",
      ageBand: "g68",
      nowIso: "2026-03-10T12:00:00.000Z",
    });
    expect(built).toEqual({
      schemaVersion: 1,
      profile: "low_verbal",
      ageBand: "g68",
      cachedAt: "2026-03-10T12:00:00.000Z",
    });
    expect(Object.keys(built).sort()).toEqual([
      "ageBand",
      "cachedAt",
      "profile",
      "schemaVersion",
    ]);
  });

  it("round trips through JSON, the only way it is ever stored", () => {
    const built = envelopeFromProfile({
      profile: "pre_symbolic",
      ageBand: "prek2",
      nowIso: new Date(NOW_MS).toISOString(),
    });
    const parsed: unknown = JSON.parse(JSON.stringify(built));
    expect(isLearnerPresentationEnvelope(parsed)).toBe(true);
    expect(parsed).toEqual(built);
  });
});

describe("isLearnerPresentationEnvelope", () => {
  it("accepts a well formed envelope", () => {
    expect(isLearnerPresentationEnvelope(envelope("standard", NOW_MS))).toBe(true);
  });

  it("rejects junk, wrong schema versions and unknown vocabulary", () => {
    expect(isLearnerPresentationEnvelope(null)).toBe(false);
    expect(isLearnerPresentationEnvelope(undefined)).toBe(false);
    expect(isLearnerPresentationEnvelope("standard")).toBe(false);
    expect(isLearnerPresentationEnvelope({})).toBe(false);
    expect(
      isLearnerPresentationEnvelope({
        schemaVersion: 2,
        profile: "standard",
        ageBand: "g35",
        cachedAt: new Date(NOW_MS).toISOString(),
      }),
    ).toBe(false);
    expect(
      isLearnerPresentationEnvelope({
        schemaVersion: 1,
        profile: "level_one",
        ageBand: "g35",
        cachedAt: new Date(NOW_MS).toISOString(),
      }),
    ).toBe(false);
    expect(
      isLearnerPresentationEnvelope({
        schemaVersion: 1,
        profile: "standard",
        ageBand: "middle_school",
        cachedAt: new Date(NOW_MS).toISOString(),
      }),
    ).toBe(false);
    expect(
      isLearnerPresentationEnvelope({
        schemaVersion: 1,
        profile: "standard",
        ageBand: "g35",
        cachedAt: "not a date",
      }),
    ).toBe(false);
  });
});

describe("isEnvelopeFresh", () => {
  it("is true inside the 30 day bound", () => {
    expect(isEnvelopeFresh(envelope("standard", NOW_MS), NOW_MS)).toBe(true);
    expect(isEnvelopeFresh(envelope("standard", NOW_MS - 29 * DAY_MS), NOW_MS)).toBe(true);
    expect(isEnvelopeFresh(envelope("standard", NOW_MS - 30 * DAY_MS), NOW_MS)).toBe(true);
  });

  it("is false past the bound", () => {
    expect(isEnvelopeFresh(envelope("standard", NOW_MS - 30 * DAY_MS - 1), NOW_MS)).toBe(false);
    expect(isEnvelopeFresh(envelope("standard", NOW_MS - 365 * DAY_MS), NOW_MS)).toBe(false);
  });

  it("honors a caller supplied bound", () => {
    const cached = envelope("supported", NOW_MS - 2 * DAY_MS);
    expect(isEnvelopeFresh(cached, NOW_MS, DAY_MS)).toBe(false);
    expect(isEnvelopeFresh(cached, NOW_MS, 3 * DAY_MS)).toBe(true);
  });

  it("is false for a missing or malformed envelope", () => {
    expect(isEnvelopeFresh(null, NOW_MS)).toBe(false);
    expect(isEnvelopeFresh(undefined, NOW_MS)).toBe(false);
    expect(
      isEnvelopeFresh(
        { schemaVersion: 1, profile: "standard", ageBand: "g35", cachedAt: "" },
        NOW_MS,
      ),
    ).toBe(false);
  });

  it("is false when the device clock puts the envelope far in the future", () => {
    expect(isEnvelopeFresh(envelope("standard", NOW_MS + 31 * DAY_MS), NOW_MS)).toBe(false);
    expect(isEnvelopeFresh(envelope("standard", NOW_MS + 60 * 1000), NOW_MS)).toBe(true);
  });

  it("is false for a nonsense clock", () => {
    expect(isEnvelopeFresh(envelope("standard", NOW_MS), Number.NaN)).toBe(false);
    expect(isEnvelopeFresh(envelope("standard", NOW_MS), NOW_MS, -1)).toBe(false);
  });
});

describe("resolveLearnerPresentation, known", () => {
  it("resolves each level to its profile and mode", () => {
    const levels = [1, 2, 3, 4, 5] as const;
    const profiles = [...LEARNER_PRESENTATION_PROFILES];
    levels.forEach((level, index) => {
      const resolution = resolveLearnerPresentation({
        readState: "success",
        functioningLevel: level,
        gradeBand: "3-5",
        nowMs: NOW_MS,
      });
      expect(resolution.state).toBe("known");
      expect(resolution.mode).toBe(profiles[index]);
      expect(resolution.profile).toBe(profiles[index]);
      expect(resolution.ageBand).toBe("g35");
    });
  });

  it("returns the envelope to persist, stamped with the caller clock", () => {
    const resolution = resolveLearnerPresentation({
      readState: "success",
      functioningLevel: 4,
      gradeBand: "K-2",
      nowMs: NOW_MS,
    });
    expect(resolution.envelope).toEqual({
      schemaVersion: 1,
      profile: "non_verbal",
      ageBand: "prek2",
      cachedAt: new Date(NOW_MS).toISOString(),
    });
  });

  it("carries no numeric level and no clinical field in the output", () => {
    const resolution = resolveLearnerPresentation({
      readState: "success",
      functioningLevel: 5,
      gradeBand: "9-12",
      nowMs: NOW_MS,
    });
    expect(Object.keys(resolution).sort()).toEqual([
      "ageBand",
      "envelope",
      "mode",
      "profile",
      "state",
    ]);
    expect(JSON.stringify(resolution)).not.toMatch(/functioning|level|diagnos|iep|assessment/i);
  });

  it("omits the envelope when the grade band is not recognized, rather than inventing a band", () => {
    const resolution = resolveLearnerPresentation({
      readState: "success",
      functioningLevel: 2,
      gradeBand: "PreK",
      nowMs: NOW_MS,
    });
    expect(resolution.state).toBe("known");
    expect(resolution.profile).toBe("supported");
    expect(resolution.ageBand).toBeNull();
    expect(resolution.envelope).toBeNull();
  });

  it("recovers from a previous failure as soon as a read succeeds", () => {
    const resolution = resolveLearnerPresentation({
      readState: "success",
      functioningLevel: 3,
      gradeBand: "6-8",
      cached: envelope("standard", NOW_MS - DAY_MS),
      unavailableReason: "forbidden",
      nowMs: NOW_MS,
    });
    expect(resolution.state).toBe("known");
    expect(resolution.mode).toBe("low_verbal");
  });
});

describe("resolveLearnerPresentation, degraded states", () => {
  it("resolves loading with no cache to safe_unknown", () => {
    const resolution = resolveLearnerPresentation({ readState: "loading", nowMs: NOW_MS });
    expect(resolution).toEqual({
      state: "safe_unknown",
      mode: "safe_unknown",
      profile: null,
      ageBand: null,
      envelope: null,
    });
  });

  it("resolves error with no cache to safe_unknown", () => {
    const resolution = resolveLearnerPresentation({ readState: "error", nowMs: NOW_MS });
    expect(resolution.state).toBe("safe_unknown");
    expect(resolution.mode).toBe("safe_unknown");
    expect(resolution.profile).toBeNull();
    expect(resolution.envelope).toBeNull();
  });

  it("resolves loading or error with a fresh envelope to cached_safe", () => {
    for (const readState of ["loading", "error"] as const) {
      const cached = envelope("non_verbal", NOW_MS - 5 * DAY_MS);
      const resolution = resolveLearnerPresentation({ readState, cached, nowMs: NOW_MS });
      expect(resolution.state).toBe("cached_safe");
      expect(resolution.mode).toBe("non_verbal");
      expect(resolution.profile).toBe("non_verbal");
      expect(resolution.ageBand).toBe("g35");
      expect(resolution.envelope).toBe(cached);
    }
  });

  it("degrades a stale envelope to safe_unknown, never to the stale profile", () => {
    const stale = envelope("standard", NOW_MS - 31 * DAY_MS);
    const resolution = resolveLearnerPresentation({
      readState: "error",
      cached: stale,
      nowMs: NOW_MS,
    });
    expect(resolution.state).toBe("safe_unknown");
    expect(resolution.mode).toBe("safe_unknown");
    expect(resolution.profile).toBeNull();
    expect(resolution.envelope).toBeNull();
  });

  it("degrades a malformed cached value to safe_unknown", () => {
    const resolution = resolveLearnerPresentation({
      readState: "error",
      cached: { schemaVersion: 1, profile: "standard" } as unknown as LearnerPresentationEnvelope,
      nowMs: NOW_MS,
    });
    expect(resolution.state).toBe("safe_unknown");
    expect(resolution.mode).toBe("safe_unknown");
  });

  it("treats a successful read without a usable level as no evidence", () => {
    for (const functioningLevel of [null, undefined, 0, 6, Number.NaN]) {
      const resolution = resolveLearnerPresentation({
        readState: "success",
        functioningLevel: functioningLevel as 1 | 2 | 3 | 4 | 5 | null,
        gradeBand: "9-12",
        nowMs: NOW_MS,
      });
      expect(resolution.state).toBe("safe_unknown");
      expect(resolution.mode).toBe("safe_unknown");
      expect(resolution.profile).toBeNull();
      expect(resolution.ageBand).toBe("g912");
    }
  });

  it("prefers a fresh cache over safe_unknown when the level is unusable", () => {
    const cached = envelope("supported", NOW_MS - DAY_MS);
    const resolution = resolveLearnerPresentation({
      readState: "success",
      functioningLevel: null,
      cached,
      nowMs: NOW_MS,
    });
    expect(resolution.state).toBe("cached_safe");
    expect(resolution.mode).toBe("supported");
  });
});

describe("resolveLearnerPresentation, unavailable", () => {
  it("resolves 403 and 404 to unavailable rendering as safe_unknown", () => {
    for (const unavailableReason of ["forbidden", "not_found"] as const) {
      const resolution = resolveLearnerPresentation({
        readState: "error",
        unavailableReason,
        nowMs: NOW_MS,
      });
      expect(resolution.state).toBe("unavailable");
      expect(resolution.mode).toBe("safe_unknown");
      expect(resolution.profile).toBeNull();
      expect(resolution.envelope).toBeNull();
    }
  });

  it("ignores a fresh cache when the profile is explicitly unavailable", () => {
    const resolution = resolveLearnerPresentation({
      readState: "error",
      unavailableReason: "forbidden",
      cached: envelope("standard", NOW_MS - DAY_MS),
      nowMs: NOW_MS,
    });
    expect(resolution.state).toBe("unavailable");
    expect(resolution.mode).toBe("safe_unknown");
    expect(resolution.profile).toBeNull();
    expect(resolution.envelope).toBeNull();
  });
});

describe("the failure floor", () => {
  const failures: ReadonlyArray<Parameters<typeof resolveLearnerPresentation>[0]> = [
    { readState: "loading" },
    { readState: "error" },
    { readState: "loading", cached: null },
    { readState: "error", cached: undefined },
    { readState: "error", unavailableReason: "forbidden" },
    { readState: "error", unavailableReason: "not_found" },
    { readState: "success", functioningLevel: null },
    { readState: "success" },
    { readState: "error", cached: envelope("standard", NOW_MS - 400 * DAY_MS) },
    {
      readState: "error",
      cached: { schemaVersion: 1 } as unknown as LearnerPresentationEnvelope,
    },
  ];

  // The rule the whole slice exists for: no failure path may present a
  // learner with the least supported rendering.
  it("never resolves a failed or unusable read to standard", () => {
    for (const input of failures) {
      const resolution = resolveLearnerPresentation({ ...input, nowMs: NOW_MS });
      expect(resolution.mode, JSON.stringify(input)).not.toBe("standard");
      expect(resolution.profile).not.toBe("standard");
      expect(resolution.state).not.toBe("known");
    }
  });

  it("gives every failure path the full support representation", () => {
    for (const input of failures) {
      const resolution = resolveLearnerPresentation({ ...input, nowMs: NOW_MS });
      const record = supportRepresentationForMode(resolution.mode);
      for (const id of SUPPORT_REPRESENTATION_IDS) {
        expect(record[id]).toBe("full");
      }
    }
  });

  it("defaults the clock to the real one when no nowMs is supplied", () => {
    const resolution = resolveLearnerPresentation({
      readState: "success",
      functioningLevel: 1,
      gradeBand: "K-2",
    });
    expect(resolution.state).toBe("known");
    const cachedAt = Date.parse(resolution.envelope?.cachedAt ?? "");
    expect(Number.isFinite(cachedAt)).toBe(true);
    expect(Math.abs(Date.now() - cachedAt)).toBeLessThan(60 * 1000);
  });
});

describe("guards", () => {
  it("recognizes profiles, modes and age bands", () => {
    expect(isLearnerPresentationProfile("pre_symbolic")).toBe(true);
    expect(isLearnerPresentationProfile("safe_unknown")).toBe(false);
    expect(isLearnerPresentationMode("safe_unknown")).toBe(true);
    expect(isLearnerPresentationMode("unknown")).toBe(false);
    expect(isLearnerPresentationMode(3)).toBe(false);
    expect(isLearnerPresentationAgeBand("g912")).toBe(true);
    expect(isLearnerPresentationAgeBand("K-2")).toBe(false);
  });
});

describe("React Native safety", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../safeUnknown.ts", import.meta.url)),
    "utf8",
  );
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

  it("imports nothing, so the module can be aliased straight into the RN bundle", () => {
    expect(code).not.toMatch(/^\s*import\s/m);
    expect(code).not.toMatch(/\brequire\s*\(/);
    expect(code).not.toMatch(/\bfrom\s+["']/);
  });

  it("touches no platform API", () => {
    expect(code).not.toMatch(/\bdocument\b/);
    expect(code).not.toMatch(/\bwindow\b/);
    expect(code).not.toMatch(/\bnavigator\b/);
    expect(code).not.toMatch(/\blocalStorage\b/);
    expect(code).not.toMatch(/\bsessionStorage\b/);
    expect(code).not.toMatch(/\bfetch\s*\(/);
    expect(code).not.toMatch(/\bprocess\./);
  });

  it("keeps em-dashes out of the source", () => {
    expect(source).not.toMatch(/—/);
  });
});
