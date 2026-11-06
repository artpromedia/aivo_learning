/**
 * BK-F3 placement areas on the web data layer: the structural parser
 * (`parsePlacementAreas`) and the model reader (`placementAreasOf`).
 *
 * A subject the server did not report has no row and so no state: nothing
 * here (or in FE-S4 on top of it) may fill one with a guess, a sibling's
 * value or "not started".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  familyLearningProfileViewV2Fixture,
  familyLearningProfileViewV2_1Fixture,
  placementAreasFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import { parsePlacementAreas, type FamilyLearningProfileView } from "./family-learning-profile";
import { placementAreasOf } from "@/lib/family/learning-profile-model";

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const view21 = () => clone(familyLearningProfileViewV2_1Fixture) as unknown as FamilyLearningProfileView;
const view20 = () => clone(familyLearningProfileViewV2Fixture) as unknown as FamilyLearningProfileView;

afterEach(() => vi.restoreAllMocks());

describe("parsePlacementAreas", () => {
  it("parses the served rows without loss", () => {
    expect(parsePlacementAreas(placementAreasFixture)).toEqual(placementAreasFixture);
  });

  it("absent is null (a 2.0 / 1.0 server), silently", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parsePlacementAreas(undefined)).toBeNull();
    expect(parsePlacementAreas(null)).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it("refuses a malformed envelope or a rule version it does not know", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const bad of [
      "rows",
      [],
      { ...clone(placementAreasFixture), version: "placement-areas/2" },
      { ...clone(placementAreasFixture), areas: "math" },
      { ...clone(placementAreasFixture), servedBank: { bankId: 3 } },
      { version: "placement-areas/1", areas: [] },
    ]) {
      expect(parsePlacementAreas(bad)).toBeNull();
    }
    expect(warn).toHaveBeenCalled();
  });

  it("drops an unknown subject, a wrong area, a malformed row and a duplicate — never renders them", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const input = clone(placementAreasFixture) as unknown as { areas: Array<Record<string, unknown>> };
    input.areas.push(
      { subject: "ela", discoveryArea: "ela", state: "sufficient", reason: "stopped_precise", placementSubjectKey: null },
      { subject: "art", discoveryArea: "math", state: "not_started", reason: "no_placement_yet", placementSubjectKey: null },
      { subject: "music", discoveryArea: null, state: "great", reason: "no_placement_yet", placementSubjectKey: null },
      { subject: "geography", discoveryArea: null, state: "not_started", reason: "made_up", placementSubjectKey: null },
      { ...input.areas[0], state: "insufficient" },
    );
    // social studies served as SEL is malformed
    input.areas = input.areas.map((a) => (a.subject === "social-studies" ? { ...a, discoveryArea: "sel" } : a));
    const parsed = parsePlacementAreas(input);
    expect(parsed?.areas.map((a) => a.subject)).toEqual(["math", "reading", "writing", "science", "speech", "social"]);
    expect(parsed?.areas[0]).toEqual(placementAreasFixture.areas[0]);
    expect(warn).toHaveBeenCalledTimes(6);
  });

  it("puts rows in SUBJECT_IDS order whatever the wire order, and keeps a null bank", () => {
    const input = { ...clone(placementAreasFixture), servedBank: null };
    input.areas = [...input.areas].reverse();
    const parsed = parsePlacementAreas(input);
    expect(parsed?.servedBank).toBeNull();
    expect(parsed?.areas).toEqual(placementAreasFixture.areas);
  });
});

describe("placementAreasOf", () => {
  it("a 2.1 view: the server's own rows", () => {
    const rows = placementAreasOf(view21());
    expect(rows).toEqual({ basis: "served", servedBank: placementAreasFixture.servedBank, areas: placementAreasFixture.areas });
  });

  it("a 2.0 view: the Discovery and placed subjects only, exactly as the 2.1 server would send them", () => {
    const rows = placementAreasOf(view20());
    expect(rows.basis).toBe("derived");
    expect(rows.servedBank).toBeNull();
    const served = new Map(placementAreasFixture.areas.map((a) => [a.subject, a]));
    expect(rows.areas.map((a) => a.subject)).toEqual(["math", "reading", "writing", "science", "speech", "social"]);
    for (const a of rows.areas) expect(a).toEqual(served.get(a.subject));
    // social studies has bank items but no placement: a 2.0 server never said so.
    expect(rows.areas.some((a) => a.subject === "social-studies")).toBe(false);
  });

  it("an unusable 2.1 list is reported, then read like a 2.0 view (never a guessed bank subject)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const v = view21();
    v.placementAreas = { version: "placement-areas/9" } as never;
    const rows = placementAreasOf(v);
    expect(rows.basis).toBe("derived");
    expect(rows.areas.some((a) => a.subject === "social-studies")).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  it("a 2.0 view missing an ELA subdomain or an area gives those subjects no row — never a sibling's state", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const v = view20() as unknown as { discovery: { areas: Array<Record<string, unknown>> } };
    v.discovery.areas = v.discovery.areas
      .filter((a) => a.key !== "speech")
      .map((a) => (a.key === "ela" ? { ...a, subdomains: (a.subdomains as Array<{ key: string }>).filter((s) => s.key === "reading") } : a));
    const rows = placementAreasOf(v as unknown as FamilyLearningProfileView);
    const subjects = rows.areas.map((a) => a.subject);
    expect(subjects).toContain("reading");
    expect(subjects).not.toContain("writing");
    expect(subjects).not.toContain("speech");
  });

  it("a 1.0 view: the legacy rule — placed subjects provisional, Speech/SEL never given a level", () => {
    const v1 = {
      ...view20(),
      familyViewVersion: "family-learning-profile/1.0",
      discovery: undefined,
      academicPlacements: [
        { subjectKey: "math", targetGrade: "7", currentIndependentLevel: "5", currentSupportedLevel: "5", currentInstructionalLevel: "5", confidence: 0.6, evidenceSources: [], calibration: "band", bandLabel: "4-6", exactGradeEquivalent: null, precisionReason: null, lastUpdatedAt: null },
        { subjectKey: "sel", targetGrade: "7", currentIndependentLevel: "4", currentSupportedLevel: "4", currentInstructionalLevel: "4", confidence: 0.6, evidenceSources: [], calibration: "band", bandLabel: "3-5", exactGradeEquivalent: null, precisionReason: null, lastUpdatedAt: null },
        { subjectKey: "art", targetGrade: "7", currentIndependentLevel: "6", currentSupportedLevel: "6", currentInstructionalLevel: "6", confidence: 0.6, evidenceSources: [], calibration: "band", bandLabel: "5-7", exactGradeEquivalent: null, precisionReason: null, lastUpdatedAt: null },
      ],
    } as unknown as FamilyLearningProfileView;
    const rows = new Map(placementAreasOf(v1).areas.map((a) => [a.subject, a]));
    expect(rows.get("math")).toMatchObject({ state: "provisional", reason: "legacy_placement_inferred", placementSubjectKey: "math" });
    expect(rows.get("art")).toMatchObject({ state: "provisional", reason: "legacy_placement_inferred", placementSubjectKey: "art" });
    expect(rows.get("social")).toMatchObject({ state: "not_started", reason: "legacy_academic_items_only", placementSubjectKey: null });
    expect(rows.has("music")).toBe(false);
  });
});
