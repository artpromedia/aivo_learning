/**
 * area-meta — the four areas' identity stays tied to the contracts:
 *   • exactly the four Discovery areas, in DISCOVERY_AREA_KEYS order;
 *   • each area's tutor is the contracts' owner of its subject (SEL is the
 *     `social` subject → Harmony; social studies is never an area), and the
 *     spelled-out token classes name that same tutor;
 *   • each area label resolves in the English catalog.
 */
import { describe, expect, it } from "vitest";
import { DISCOVERY_AREA_KEYS } from "@aivo/aivo-intelligence-contracts";
import enMessages from "../../../../messages/en.json";
import { AREA_META, AREA_ORDER } from "./area-meta";

describe("AREA_META", () => {
  it("covers exactly the four Discovery areas, in display order", () => {
    expect(AREA_ORDER.map((a) => a.key)).toEqual([...DISCOVERY_AREA_KEYS]);
    expect(Object.keys(AREA_META).sort()).toEqual([...DISCOVERY_AREA_KEYS].sort());
  });

  it("takes each tutor from the contracts, and its classes name the same tutor", () => {
    expect(AREA_ORDER.map((a) => a.tutor)).toEqual(["nova", "sage", "echo", "harmony"]);
    for (const area of AREA_ORDER) {
      expect(area.dotClass).toBe(`bg-tutor-${area.tutor}`);
      expect(area.borderClass).toBe(`border-tutor-${area.tutor}`);
    }
  });

  it("labels every area from the catalog", () => {
    const subjects = enMessages.parent.learningProfile.subjects as Record<string, string>;
    expect(AREA_ORDER.map((a) => subjects[a.labelLeaf])).toEqual([
      "Math",
      "English Language Arts",
      "Speech & language",
      "Social-emotional learning",
    ]);
  });
});
