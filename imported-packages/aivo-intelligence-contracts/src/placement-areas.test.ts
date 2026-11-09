/**
 * BK-F3 placement areas (contracts 1.7.0): the vocabulary, THE rule
 * (`derivePlacementAreas`) and the 2.1 wire schemas.
 * Design: docs/assessment/four-area-discovery/bk-f3-discovery-areas-design.md.
 */
import { describe, expect, it } from "vitest";

import {
  COVERAGE_REASONS,
  DISCOVERY_AREA_KEYS,
  DISCOVERY_AREA_SUBJECTS,
  DISCOVERY_SUBJECT_IDS,
  OUT_OF_BLUEPRINT_AREA_REASONS,
  PLACEMENT_AREAS_VERSION,
  PLACEMENT_AREA_GROUPS,
  PLACEMENT_AREA_GROUP_SUBJECTS,
  PLACEMENT_AREA_REASONS,
  derivePlacementAreas,
  isDiscoverySubject,
  legacyInferredCoverage,
  placementAreaGroupOf,
  placementAreaSourceOf,
  type DiscoveryBundleCoverage,
  type PlacementArea,
  type PlacementAreaPlacementInput,
} from "./discovery.js";
import { FAMILY_VIEW_VERSION_2, FAMILY_VIEW_VERSION_2_1, isFamilyViewVersion2x } from "./family-profile.js";
import {
  completeDiscoveryBundleCoverageFixture,
  discoveryBundleCoverageFixture,
  familyLearningProfileViewV2Fixture,
  familyLearningProfileViewV2_1Fixture,
  placementAreasFixture,
} from "./four-area-fixtures.js";
import {
  familyLearningProfileViewV2Schema,
  familyLearningProfileViewV2_1Schema,
  placementAreasSchema,
} from "./schema.js";
import { SUBJECT_IDS } from "./vocabulary.js";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const V2_BANK = ["math", "reading", "writing", "science", "social_studies", "sel"];
const placed = (subjectKey: string, sufficiency = "provisional"): PlacementAreaPlacementInput => ({
  subjectKey,
  evidence: { sufficiency },
});
const bySubject = (rows: readonly PlacementArea[]) => Object.fromEntries(rows.map((r) => [r.subject, r]));

describe("placement-area vocabulary", () => {
  it("the Discovery subjects are exactly the four areas' subjects, in SUBJECT_IDS order", () => {
    const fromAreas = DISCOVERY_AREA_KEYS.flatMap((k) => DISCOVERY_AREA_SUBJECTS[k]);
    expect([...DISCOVERY_SUBJECT_IDS]).toEqual(SUBJECT_IDS.filter((s) => fromAreas.includes(s)));
    expect(DISCOVERY_SUBJECT_IDS).not.toContain("social-studies");
    expect(DISCOVERY_SUBJECT_IDS).not.toContain("science");
    expect(isDiscoverySubject("social")).toBe(true);
    expect(isDiscoverySubject("social-studies")).toBe(false);
    expect(isDiscoverySubject(undefined)).toBe(false);
  });

  it("each Discovery subject names its own section — reading and writing are subdomains, never the roll-up", () => {
    expect(placementAreaSourceOf("math")).toEqual({ area: "math" });
    expect(placementAreaSourceOf("reading")).toEqual({ area: "ela", subdomain: "reading" });
    expect(placementAreaSourceOf("writing")).toEqual({ area: "ela", subdomain: "writing" });
    expect(placementAreaSourceOf("speech")).toEqual({ area: "speech" });
    expect(placementAreaSourceOf("social")).toEqual({ area: "sel" });
    for (const s of SUBJECT_IDS.filter((x) => !isDiscoverySubject(x))) expect(placementAreaSourceOf(s)).toBeNull();
  });

  it("reasons are the coverage reasons plus two out-of-blueprint ones, all distinct", () => {
    expect(OUT_OF_BLUEPRINT_AREA_REASONS).toEqual(["placement_evidence", "no_placement_yet"]);
    expect(PLACEMENT_AREA_REASONS).toEqual([...COVERAGE_REASONS, ...OUT_OF_BLUEPRINT_AREA_REASONS]);
    expect(new Set(PLACEMENT_AREA_REASONS).size).toBe(PLACEMENT_AREA_REASONS.length);
  });

  it("the five FE-S4 groups hold every subject exactly once, in SUBJECT_IDS order within a group", () => {
    expect(PLACEMENT_AREA_GROUPS).toEqual([
      "core_academics",
      "communication_sel",
      "stem_making",
      "arts_movement",
      "life_independence",
    ]);
    const all = PLACEMENT_AREA_GROUPS.flatMap((g) => PLACEMENT_AREA_GROUP_SUBJECTS[g]);
    expect([...all].sort()).toEqual([...SUBJECT_IDS].sort());
    for (const g of PLACEMENT_AREA_GROUPS) {
      const subjects = PLACEMENT_AREA_GROUP_SUBJECTS[g];
      expect([...subjects]).toEqual(SUBJECT_IDS.filter((s) => subjects.includes(s)));
      for (const s of subjects) expect(placementAreaGroupOf(s)).toBe(g);
    }
  });

  it("isFamilyViewVersion2x accepts every 2.x minor and nothing else", () => {
    for (const v of [FAMILY_VIEW_VERSION_2, FAMILY_VIEW_VERSION_2_1, "family-learning-profile/2.17"]) {
      expect(isFamilyViewVersion2x(v)).toBe(true);
    }
    for (const v of ["family-learning-profile/1.0", "family-learning-profile/3.0", "family-learning-profile/2", "family-learning-profile/2.01", "family-learning-profile/2.1 ", "", null, 2.1]) {
      expect(isFamilyViewVersion2x(v)).toBe(false);
    }
  });
});

describe("derivePlacementAreas — THE rule", () => {
  it("reproduces the 2.1 fixture from the 2.0 fixture and the v2 bank", () => {
    expect(
      derivePlacementAreas({
        discoveryAreas: familyLearningProfileViewV2Fixture.discovery.areas,
        placements: familyLearningProfileViewV2Fixture.academicPlacements,
        bankSubjects: V2_BANK,
      }),
    ).toEqual(placementAreasFixture.areas);
  });

  it("Discovery subjects copy their section as reported; reading and writing never borrow from each other", () => {
    const rows = bySubject(
      derivePlacementAreas({
        discoveryAreas: completeDiscoveryBundleCoverageFixture.areas,
        placements: [placed("reading", "sufficient")],
        bankSubjects: [],
      }),
    );
    expect(rows.reading).toMatchObject({ state: "sufficient", reason: "stopped_precise", placementSubjectKey: "reading" });
    // writing is insufficient in the coverage and has no placement of its own: never reading's key
    expect(rows.writing).toMatchObject({ state: "insufficient", reason: "finalized_early", placementSubjectKey: null });
    // the ELA roll-up ("insufficient") is never a subject's state on its own
    expect(Object.values(rows).some((r) => r.subject === ("ela" as never))).toBe(false);
  });

  it("an umbrella `ela` placement stands for reading only; an exact key wins over an alias", () => {
    const umbrella = bySubject(
      derivePlacementAreas({ discoveryAreas: discoveryBundleCoverageFixture.areas, placements: [placed("ela")], bankSubjects: null }),
    );
    expect(umbrella.reading.placementSubjectKey).toBe("ela");
    expect(umbrella.writing.placementSubjectKey).toBeNull();
    const both = bySubject(
      derivePlacementAreas({
        discoveryAreas: discoveryBundleCoverageFixture.areas,
        placements: [placed("ela"), placed("reading"), placed("Mathematics")],
        bankSubjects: null,
      }),
    );
    expect(both.reading.placementSubjectKey).toBe("reading");
    expect(both.math.placementSubjectKey).toBe("Mathematics");
  });

  it("an academic `sel` or `speech` placement never gives SEL or Speech a level, nor a second row", () => {
    const rows = derivePlacementAreas({
      discoveryAreas: completeDiscoveryBundleCoverageFixture.areas,
      placements: [placed("sel", "sufficient"), placed("speech", "sufficient")],
      bankSubjects: ["sel", "speech"],
    });
    const map = bySubject(rows);
    expect(map.social).toMatchObject({ discoveryArea: "sel", reason: "learner_and_adult_evidence", placementSubjectKey: null });
    expect(map.speech).toMatchObject({ discoveryArea: "speech", reason: "external_evidence_governed", placementSubjectKey: null });
    expect(rows.filter((r) => r.subject === "social" || r.subject === "speech")).toHaveLength(2);
  });

  it("out-of-blueprint subjects: their own evidence level when placed, no_placement_yet when only the bank has them", () => {
    const rows = bySubject(
      derivePlacementAreas({
        discoveryAreas: completeDiscoveryBundleCoverageFixture.areas,
        placements: [placed("science", "sufficient"), placed("social_studies", "not_assessed"), placed("life_skills", "insufficient")],
        bankSubjects: ["art", "Music", "science"],
      }),
    );
    expect(rows.science).toMatchObject({ discoveryArea: null, state: "sufficient", reason: "placement_evidence", placementSubjectKey: "science" });
    // contract §4: a closed section that is not_assessed reads insufficient
    expect(rows["social-studies"]).toMatchObject({ state: "insufficient", reason: "placement_evidence", placementSubjectKey: "social_studies" });
    expect(rows.life).toMatchObject({ state: "insufficient", reason: "placement_evidence", placementSubjectKey: "life_skills" });
    expect(rows.art).toEqual({ subject: "art", discoveryArea: null, state: "not_started", reason: "no_placement_yet", placementSubjectKey: null });
    expect(rows.music.reason).toBe("no_placement_yet");
  });

  it("a subject with neither a placement nor bank items is never reported (no guessed state)", () => {
    const rows = derivePlacementAreas({
      discoveryAreas: completeDiscoveryBundleCoverageFixture.areas,
      placements: [],
      bankSubjects: V2_BANK,
    });
    expect(rows.map((r) => r.subject)).toEqual(["math", "reading", "writing", "science", "social-studies", "speech", "social"]);
    for (const s of ["coding", "geography", "music", "physical-education", "world-languages", "engineering", "executive-function", "life", "art"]) {
      expect(rows.some((r) => r.subject === s)).toBe(false);
    }
  });

  it("an unknown area set (null bank) reports Discovery and placed subjects only", () => {
    const rows = derivePlacementAreas({
      discoveryAreas: completeDiscoveryBundleCoverageFixture.areas,
      placements: [placed("science")],
      bankSubjects: null,
    });
    expect(rows.map((r) => r.subject)).toEqual(["math", "reading", "writing", "science", "speech", "social"]);
  });

  it("a section the server did not report leaves its subject without a row", () => {
    const [math, ela, , sel] = clone(completeDiscoveryBundleCoverageFixture.areas);
    const partial = [math, { ...ela, subdomains: ela.subdomains!.filter((s) => s.key === "reading") }, sel];
    const rows = derivePlacementAreas({ discoveryAreas: partial, placements: [placed("writing")], bankSubjects: null });
    expect(rows.map((r) => r.subject)).toEqual(["math", "reading", "social"]);
    expect(derivePlacementAreas({ discoveryAreas: null, placements: [], bankSubjects: null })).toEqual([]);
  });

  it("a 1.0 placement (no evidence block) is provisional by the legacy rule; an unknown level is not reported", () => {
    const rows = bySubject(
      derivePlacementAreas({
        discoveryAreas: null,
        placements: [{ subjectKey: "science" }, { subjectKey: "coding", evidence: { sufficiency: "excellent" } }],
        bankSubjects: null,
      }),
    );
    expect(rows.science).toMatchObject({ state: "provisional", reason: "legacy_placement_inferred", placementSubjectKey: "science" });
    expect(rows.coding).toBeUndefined();
  });

  it("legacy-inferred coverage flows through unchanged, and unknown spellings are ignored, never guessed", () => {
    const legacy = legacyInferredCoverage(["math", "science"], {
      bundleId: "legacy:x",
      coverageBlueprintVersion: "discovery-coverage/1",
      coverageBlueprintHash: `sha256:${"0".repeat(64)}`,
      status: "complete",
      resumable: false,
      breaksTaken: 0,
      evaluatedAt: "2026-09-20T15:05:00.000Z",
      itemsNeeded: { math: 4, "ela.reading": 4, "ela.writing": 4, speech: 0, sel: 4 },
    });
    const rows = derivePlacementAreas({
      discoveryAreas: legacy.areas,
      placements: [placed("math"), placed("science"), placed("all"), placed("basket weaving")],
      bankSubjects: ["underwater-basket-weaving", "sel"],
    });
    expect(bySubject(rows).math).toMatchObject({ state: "provisional", reason: "legacy_placement_inferred" });
    expect(rows.map((r) => r.subject)).toEqual(["math", "reading", "writing", "science", "speech", "social"]);
  });

  it("rows are always in SUBJECT_IDS order, one per subject", () => {
    const rows = derivePlacementAreas({
      discoveryAreas: completeDiscoveryBundleCoverageFixture.areas,
      placements: [placed("art"), placed("coding"), placed("science")],
      bankSubjects: [...SUBJECT_IDS].reverse(),
    });
    expect(rows.map((r) => r.subject)).toEqual([...SUBJECT_IDS]);
  });
});

describe("placementAreasSchema", () => {
  const ok = (v: unknown) => placementAreasSchema.safeParse(v).success;
  const withAreas = (edit: (areas: PlacementArea[]) => PlacementArea[]) => {
    const v = clone(placementAreasFixture);
    v.areas = edit(v.areas);
    return v;
  };

  it("accepts the fixture and its version tag", () => {
    expect(ok(placementAreasFixture)).toBe(true);
    expect(placementAreasFixture.version).toBe(PLACEMENT_AREAS_VERSION);
  });

  it("rejects rows out of SUBJECT_IDS order, duplicates and a missing Discovery subject", () => {
    expect(ok(withAreas((a) => [a[1], a[0], ...a.slice(2)]))).toBe(false);
    expect(ok(withAreas((a) => [a[0], ...a]))).toBe(false);
    expect(ok(withAreas((a) => a.filter((r) => r.subject !== "speech")))).toBe(false);
    expect(ok(withAreas((a) => a.filter((r) => r.subject !== "writing")))).toBe(false);
  });

  it("the area follows the subject: no science area, no social-studies SEL, reading is the ELA reading subdomain", () => {
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "science" ? { ...r, discoveryArea: "math" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "social-studies" ? { ...r, discoveryArea: "sel" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "reading" ? { ...r, subdomain: "writing" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "math" ? { ...r, subdomain: "reading" } : r))))).toBe(false);
  });

  it("reasons split Discovery and out-of-blueprint rows", () => {
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "math" ? { ...r, reason: "placement_evidence" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "science" ? { ...r, reason: "stopped_stable" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "science" ? { ...r, reason: "legacy_placement_inferred" } : r))))).toBe(false);
  });

  it("placement_evidence needs a placed evidence level and key; no_placement_yet is not_started with no key", () => {
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "science" ? { ...r, state: "not_started" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "science" ? { ...r, placementSubjectKey: null } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "social-studies" ? { ...r, state: "provisional" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "social-studies" ? { ...r, placementSubjectKey: "x" } : r))))).toBe(false);
  });

  it("speech and SEL rows never carry a placement key", () => {
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "social" ? { ...r, placementSubjectKey: "sel" } : r))))).toBe(false);
    expect(ok(withAreas((a) => a.map((r) => (r.subject === "speech" ? { ...r, placementSubjectKey: "speech" } : r))))).toBe(false);
  });

  it("without a served bank no subject is reported as no_placement_yet", () => {
    expect(ok({ ...clone(placementAreasFixture), servedBank: null })).toBe(false);
    expect(ok({ ...withAreas((a) => a.filter((r) => r.reason !== "no_placement_yet")), servedBank: null })).toBe(true);
  });

  it("rejects unknown subjects, keys, versions and bank shapes", () => {
    expect(ok(withAreas((a) => [...a, { ...a[0], subject: "ela" as never }]))).toBe(false);
    expect(ok({ ...clone(placementAreasFixture), version: "placement-areas/2" })).toBe(false);
    expect(ok({ ...clone(placementAreasFixture), extra: true })).toBe(false);
    expect(ok({ ...clone(placementAreasFixture), servedBank: { bankId: "baseline-core" } })).toBe(false);
    expect(ok(withAreas((a) => a.map((r, i) => (i === 0 ? { ...r, score: 3 } : r) as PlacementArea)))).toBe(false);
  });
});

describe("family-learning-profile/2.1 schema", () => {
  const ok21 = (v: unknown) => familyLearningProfileViewV2_1Schema.safeParse(v).success;

  it("accepts the 2.1 fixture; 2.1 is exactly 2.0 plus placementAreas", () => {
    expect(ok21(familyLearningProfileViewV2_1Fixture)).toBe(true);
    const { placementAreas: _rows, familyViewVersion: _v, ...rest21 } = familyLearningProfileViewV2_1Fixture;
    const { familyViewVersion: _v2, ...rest20 } = familyLearningProfileViewV2Fixture;
    expect(rest21).toEqual(rest20);
    expect(familyLearningProfileViewV2Schema.safeParse({ ...rest21, familyViewVersion: FAMILY_VIEW_VERSION_2 }).success).toBe(true);
  });

  it("the 2.0 schema is unchanged: it still refuses a 2.1 payload, and 2.1 refuses a 2.0 one", () => {
    expect(familyLearningProfileViewV2Schema.safeParse(familyLearningProfileViewV2_1Fixture).success).toBe(false);
    expect(ok21(familyLearningProfileViewV2Fixture)).toBe(false);
    expect(ok21({ ...clone(familyLearningProfileViewV2Fixture), familyViewVersion: FAMILY_VIEW_VERSION_2_1 })).toBe(false);
  });

  it("rows must agree with the view's own Discovery coverage", () => {
    const v = clone(familyLearningProfileViewV2_1Fixture);
    v.placementAreas.areas = v.placementAreas.areas.map((r) =>
      r.subject === "writing" ? { ...r, state: "sufficient", reason: "stopped_precise" } : r,
    );
    expect(placementAreasSchema.safeParse(v.placementAreas).success).toBe(true);
    expect(ok21(v)).toBe(false);
  });

  it("a placement key must name the view's placement, and a placed subject is never no_placement_yet", () => {
    const wrongKey = clone(familyLearningProfileViewV2_1Fixture);
    wrongKey.placementAreas.areas = wrongKey.placementAreas.areas.map((r) =>
      r.subject === "writing" ? { ...r, placementSubjectKey: "reading" } : r,
    );
    expect(ok21(wrongKey)).toBe(false);
    const hidden = clone(familyLearningProfileViewV2_1Fixture);
    hidden.placementAreas.areas = hidden.placementAreas.areas.map((r) =>
      r.subject === "science" ? { ...r, state: "not_started", reason: "no_placement_yet", placementSubjectKey: null } : r,
    );
    expect(ok21(hidden)).toBe(false);
    const dropped = clone(familyLearningProfileViewV2_1Fixture);
    dropped.placementAreas.areas = dropped.placementAreas.areas.filter((r) => r.subject !== "science");
    expect(ok21(dropped)).toBe(false);
  });

  it("still refuses a fifth Discovery area: placement areas are subject rows, never areas", () => {
    const v = clone(familyLearningProfileViewV2_1Fixture) as unknown as { discovery: DiscoveryBundleCoverage };
    (v.discovery.areas as unknown[]).push({ key: "science", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 0 });
    expect(ok21(v)).toBe(false);
  });

  it("a bank-only subject may be reported with no placement; dropping it is still a valid (smaller) bank", () => {
    const v = clone(familyLearningProfileViewV2_1Fixture);
    v.placementAreas.areas = v.placementAreas.areas.filter((r) => r.subject !== "social-studies");
    expect(ok21(v)).toBe(true);
  });
});
