/**
 * The regulation registry (design handoff D5, board 3b).
 *
 * The locks:
 *  1. Nine tools, in board order, with the exact ids the learner-analytics
 *     plane accepts as its closed `tool` vocabulary. A drift here refuses
 *     whole telemetry batches at the intake, silently.
 *  2. Every tool is offline. The hub must open and work in flight mode.
 *  3. The filter WIDENS on an unknown band or mode, so a surface that has not
 *     resolved a profile still offers the whole menu instead of guessing at a
 *     shorter one.
 *  4. The symbol board and adult help survive EVERY filter combination. A
 *     learner must always be able to ask for a person.
 *  5. No clinical or banned vocabulary in any id or key.
 */
import { describe, it, expect } from "vitest";
import {
  LEARNER_AGE_BANDS,
  LEARNER_PRESENTATION_MODES,
} from "@aivo/learner-ui/presentation";
import { REGULATION_TOOLS as ANALYTICS_TOOL_VOCAB } from "@/lib/learner-analytics";
import {
  REGULATION_TOOLS,
  REGULATION_TOOL_IDS,
  isRegulationToolId,
  regulationToolById,
  regulationToolsFor,
} from "./registry";

describe("regulation registry", () => {
  it("offers the nine board-3b tools in board order", () => {
    expect(REGULATION_TOOLS.map((tool) => tool.id)).toEqual([
      "breathe",
      "quiet_timer",
      "grounding",
      "move",
      "stretch",
      "calm_audio",
      "low_stim",
      "aac_need",
      "get_my_adult",
    ]);
  });

  it("uses ids the learner-analytics tool vocabulary already accepts", () => {
    // A `tool` value outside this set makes the intake refuse the whole batch,
    // taking every co-batched compliant event with it.
    expect([...REGULATION_TOOL_IDS].sort()).toEqual([...ANALYTICS_TOOL_VOCAB].sort());
  });

  it("marks every tool offline: the hub works with no network at all", () => {
    for (const tool of REGULATION_TOOLS) expect(tool.offline).toBe(true);
  });

  it("gives every tool a word, never an emoji alone", () => {
    for (const tool of REGULATION_TOOLS) {
      expect(tool.labelKey.length).toBeGreaterThan(0);
      expect(tool.subKey.length).toBeGreaterThan(0);
      expect(tool.emoji.length).toBeGreaterThan(0);
    }
  });

  it("carries no clinical or banned vocabulary in ids or keys", () => {
    const banned = /level\s?[1-5]|functioning|deficit|disorder|therapy|treatment|regulate_deficit/i;
    for (const tool of REGULATION_TOOLS) {
      expect(`${tool.id} ${tool.labelKey} ${tool.subKey}`).not.toMatch(banned);
    }
  });

  it("widens on an unknown band or mode rather than narrowing", () => {
    expect(regulationToolsFor()).toHaveLength(9);
    expect(regulationToolsFor({ ageBand: null, mode: null })).toHaveLength(9);
  });

  it("renders per age band: the youngest register skips the listing game", () => {
    const prek2 = regulationToolsFor({ ageBand: "prek2", mode: "standard" }).map((t) => t.id);
    expect(prek2).not.toContain("grounding");
    expect(prek2).toContain("breathe");
    expect(prek2).toContain("move");

    for (const band of ["g35", "g68", "g912"] as const) {
      const ids = regulationToolsFor({ ageBand: band, mode: "standard" }).map((t) => t.id);
      expect(ids).toContain("grounding");
      expect(ids).toHaveLength(9);
    }
  });

  it("renders per mode: the reduced-choice modes get the six that ask least", () => {
    for (const mode of ["pre_symbolic", "safe_unknown"] as const) {
      const ids = regulationToolsFor({ ageBand: "g35", mode }).map((t) => t.id);
      expect(ids).toEqual([
        "breathe",
        "quiet_timer",
        "move",
        "low_stim",
        "aac_need",
        "get_my_adult",
      ]);
    }
    for (const mode of ["standard", "supported", "low_verbal", "non_verbal"] as const) {
      expect(regulationToolsFor({ ageBand: "g35", mode })).toHaveLength(9);
    }
  });

  it("never removes the symbol board or adult help, at any band in any mode", () => {
    for (const band of LEARNER_AGE_BANDS) {
      for (const mode of LEARNER_PRESENTATION_MODES) {
        const ids = regulationToolsFor({ ageBand: band, mode }).map((t) => t.id);
        expect(ids).toContain("aac_need");
        expect(ids).toContain("get_my_adult");
      }
    }
    // And with nothing known at all.
    const ids = regulationToolsFor().map((t) => t.id);
    expect(ids).toContain("aac_need");
    expect(ids).toContain("get_my_adult");
  });

  it("keeps board order after filtering", () => {
    const filtered = regulationToolsFor({ ageBand: "prek2", mode: "low_verbal" }).map((t) => t.id);
    const expected = REGULATION_TOOL_IDS.filter((id) => filtered.includes(id));
    expect(filtered).toEqual(expected);
  });

  it("resolves and guards deep-link ids", () => {
    expect(regulationToolById("aac_need")?.id).toBe("aac_need");
    expect(regulationToolById("not_a_tool")).toBeNull();
    expect(regulationToolById(null)).toBeNull();
    expect(isRegulationToolId("breathe")).toBe(true);
    expect(isRegulationToolId("breathe ")).toBe(false);
    expect(isRegulationToolId(7)).toBe(false);
  });
});
