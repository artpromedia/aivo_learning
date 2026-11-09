/**
 * Web ↔ assessment-svc wire compatibility for the family learning profile.
 *
 * The golden below is NOT hand-written: assessment-svc's projector test
 * (services/assessment-svc/test/family-view-projection.test.ts) produces it
 * from `projectFamilyLearningProfile` and fails whenever the projector's
 * output drifts from the checked-in file, and it also proves the route's
 * closed serialization schema loses none of it. This suite reads the same
 * file, so a server wire change that the web parsers/model cannot carry
 * fails here, not in production.
 *
 *   - a family-learning-profile/2.0 payload parses into the typed states
 *     without loss: Discovery coverage (persisted, four areas, counts), the
 *     sections (measured Speech absent → null; reported communication; SEL),
 *     assessment dates, per-placement precision (the contracts point rule),
 *     ELA subdomain rows and the server's staleness flag;
 *   - the same revision served as 1.0 (no 2.0 keys, the adult-reported
 *     communication shape on `communicationProfile`) still renders the legacy
 *     path: the contracts legacy coverage rule, no typed sections, 1.0 band
 *     labels — and the retained 1.0 tile display is identical for both;
 *   - family-learning-profile/2.1 (BK-F3, the projector's current output,
 *     family-learning-profile-2.1.wire.json): every reader written for 2.0
 *     gives identical results for the 2.0 and 2.1 payloads, and
 *     `placementAreasOf` reads the served rows from 2.1 and, from the 2.0
 *     payload, only what that server reported — the same rows the 2.1
 *     server sends for those subjects.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  DISCOVERY_AREA_KEYS,
  legacyInferredCoverage,
  type FamilyLearningProfileViewV2,
  type FamilyLearningProfileViewV2_1,
} from "@aivo/aivo-intelligence-contracts";
import {
  familyLearningProfileViewV2Schema,
  familyLearningProfileViewV2_1Schema,
} from "@aivo/aivo-intelligence-contracts/schema";
import { familyViewSections, type FamilyLearningProfileView } from "./family-learning-profile";
import {
  discoveryAreasFor,
  discoveryCoverageCount,
  isEvidenceStale,
  placementAreasOf,
  placementLevelDisplay,
  precisionLabelFor,
  subdomainRows,
} from "@/lib/family/learning-profile-model";

const GOLDEN = path.resolve(
  __dirname,
  "../../../../../packages/aivo-intelligence-contracts/schemas/golden/family-learning-profile-2.0.wire.json",
);
const golden = JSON.parse(fs.readFileSync(GOLDEN, "utf8")) as FamilyLearningProfileViewV2;
const GOLDEN_2_1 = path.resolve(
  __dirname,
  "../../../../../packages/aivo-intelligence-contracts/schemas/golden/family-learning-profile-2.1.wire.json",
);
const golden21 = JSON.parse(fs.readFileSync(GOLDEN_2_1, "utf8")) as FamilyLearningProfileViewV2_1;
/** The 2.1 payload as the web client receives it. */
const served21 = golden21 as unknown as FamilyLearningProfileView;

/** The payload as the web client receives it (the BFF passes the body through). */
const served2 = golden as unknown as FamilyLearningProfileView;

/** The same revision as a 1.0 server served it: no 2.0 keys, the adult-reported shape on communicationProfile. */
function servedAsV1(): FamilyLearningProfileView {
  const {
    discovery: _discovery,
    assessment: _assessment,
    newerRevisions: _newer,
    selProfile: _sel,
    reportedCommunication,
    authorization: _authorization,
    ...rest
  } = structuredClone(golden);
  return {
    ...rest,
    familyViewVersion: "family-learning-profile/1.0",
    communicationProfile: reportedCommunication,
    academicPlacements: golden.academicPlacements.map((p) => ({
      subjectKey: p.subjectKey,
      targetGrade: p.targetGrade,
      currentIndependentLevel: p.currentIndependentLevel,
      currentSupportedLevel: p.currentSupportedLevel,
      currentInstructionalLevel: p.currentInstructionalLevel,
      confidence: p.confidence,
      evidenceSources: p.evidenceSources,
      calibration: p.calibration,
      bandLabel: p.bandLabel,
      exactGradeEquivalent: p.exactGradeEquivalent,
      precisionReason: p.precisionReason,
      lastUpdatedAt: p.lastUpdatedAt,
    })),
  } as FamilyLearningProfileView;
}

const byKey = (view: FamilyLearningProfileView, key: string) => {
  const p = view.academicPlacements.find((x) => x.subjectKey === key);
  if (!p) throw new Error(`no ${key} placement in the payload`);
  return p;
};

describe("assessment-svc family-learning-profile/2.0 payload", () => {
  it("is a valid contracts 2.0 view (the server validated the same bytes)", () => {
    const parsed = familyLearningProfileViewV2Schema.safeParse(golden);
    expect(parsed.success).toBe(true);
    expect(golden.familyViewVersion).toBe("family-learning-profile/2.0");
  });

  // K-T4: each placement carries the language it was measured in, for the
  // report to show (FE-T2); the BFF passes the body through.
  it("carries the language each placement was measured in through the contracts parse", () => {
    const parsed = familyLearningProfileViewV2Schema.safeParse(golden);
    expect(parsed.success).toBe(true);
    const languages = Object.fromEntries(
      (parsed.success ? parsed.data.academicPlacements : []).map((p) => [p.subjectKey, p.measuredInLanguage]),
    );
    expect(languages.math).toBe("es");
    expect(languages.reading).toBe("en");
    expect(Object.values(languages).every((l) => l === null || typeof l === "string")).toBe(true);
    expect(byKey(served2, "math")).toMatchObject({ measuredInLanguage: "es" });
  });

  it("parses every typed section without loss", () => {
    const sections = familyViewSections(served2);
    // Measured Speech section: none exists — the typed "not yet" state.
    expect(sections.communicationProfile).toBeNull();
    expect(sections.reportedCommunication).toEqual(golden.reportedCommunication);
    expect(sections.selProfile).toEqual(golden.selProfile);
    expect(sections.assessment).toEqual(golden.assessment);
    expect(sections.discovery).not.toBeNull();
    const { areas, ...envelope } = golden.discovery;
    const { areas: parsedAreas, ...parsedEnvelope } = sections.discovery!;
    expect(parsedEnvelope).toEqual(envelope);
    for (const area of areas) {
      const parsed = parsedAreas[area.key];
      expect(parsed, area.key).toBeDefined();
      const { subdomains, ...rest } = area;
      expect(parsed).toMatchObject(rest);
      if (subdomains) {
        for (const sub of subdomains) expect(parsed?.subdomains?.[sub.key]).toEqual(sub);
      }
    }
  });

  it("renders exactly the four served areas with the served states and counts", () => {
    const rows = discoveryAreasFor(served2);
    expect(rows.map((r) => r.key)).toEqual([...DISCOVERY_AREA_KEYS]);
    rows.forEach((row, i) => {
      const served = golden.discovery.areas[i];
      expect(row.basis).toBe("persisted");
      expect(row.state).toBe(served.state);
      expect(row.reason).toBe(served.reason);
      expect(row.counts).toEqual({ independent: served.itemsIndependent, needed: served.itemsNeeded });
    });
    expect(discoveryCoverageCount(rows)).toBe(
      golden.discovery.areas.filter((a) => a.state === "sufficient" || a.state === "provisional").length,
    );
  });

  it("maps every placement's precision, ELA rows and staleness from the server's facts", () => {
    const reading = precisionLabelFor(byKey(served2, "reading"));
    expect(reading).toMatchObject({ kind: "point", labelKey: "pointTestOnly", value: 5, lower: 4.5, upper: 5.5 });
    expect(precisionLabelFor(byKey(served2, "math"))).toMatchObject({ kind: "band", bandLabel: "4-6" });
    expect(precisionLabelFor(byKey(served2, "science"))).toMatchObject({ kind: "none", reason: "legacy" });
    // A record-less WS5 row: its 1.0 label is capped at enrollment, so the
    // server's claim is the stored level — never upgraded to that band here.
    expect(byKey(served2, "writing").bandLabel).toBe("3-5");
    expect(precisionLabelFor(byKey(served2, "writing"))).toMatchObject({ kind: "none", reason: "legacy" });

    const rows = subdomainRows(served2);
    expect(rows.map((r) => [r.key, r.placement?.subjectKey ?? null])).toEqual([
      ["reading", "reading"],
      ["writing", "writing"],
    ]);
    for (const p of golden.academicPlacements) {
      expect(isEvidenceStale(byKey(served2, p.subjectKey)), p.subjectKey).toBe(p.evidence.stale);
    }
    expect(isEvidenceStale(byKey(served2, "writing"))).toBe(true);
  });
});

describe("the same revision from a 1.0 server", () => {
  it("still renders the legacy path", () => {
    const v1 = servedAsV1();
    const sections = familyViewSections(v1);
    expect(sections.discovery).toBeNull();
    expect(sections.selProfile).toBeNull();
    expect(sections.assessment).toBeNull();
    // The adult-reported shape on the 1.0 key is never read as a measured section.
    expect(sections.communicationProfile).toBeNull();
    expect(sections.reportedCommunication).toEqual(golden.reportedCommunication);

    const rows = discoveryAreasFor(v1);
    const rule = legacyInferredCoverage(
      v1.academicPlacements.map((p) => p.subjectKey),
      {
        bundleId: "x",
        coverageBlueprintVersion: "x",
        coverageBlueprintHash: "x",
        status: "not_started",
        resumable: false,
        breaksTaken: 0,
        evaluatedAt: "x",
        itemsNeeded: { math: 0, "ela.reading": 0, "ela.writing": 0, speech: 0, sel: 0 },
      },
    );
    expect(rows.map((r) => [r.key, r.state, r.basis])).toEqual(
      rule.areas.map((a) => [a.key, a.state, "legacy_inferred"]),
    );
    // No 2.0 claim: a 1.0 band renders as its band, a 1.0 point without an
    // artifact never renders as a point.
    expect(precisionLabelFor(byKey(v1, "math"))).toMatchObject({ kind: "band", bandLabel: "4-6", reason: "v1_band" });
    expect(precisionLabelFor(byKey(v1, "reading")).kind).toBe("none");
  });

  it("the retained 1.0 tile display is identical for the 1.0 and 2.0 payloads", () => {
    const v1 = servedAsV1();
    for (const p of golden.academicPlacements) {
      expect(placementLevelDisplay(byKey(served2, p.subjectKey))).toEqual(placementLevelDisplay(byKey(v1, p.subjectKey)));
    }
  });
});

describe("assessment-svc family-learning-profile/2.1 payload (BK-F3)", () => {
  it("is a valid contracts 2.1 view, and exactly the 2.0 payload plus placementAreas", () => {
    expect(familyLearningProfileViewV2_1Schema.safeParse(golden21).success).toBe(true);
    expect(golden21.familyViewVersion).toBe("family-learning-profile/2.1");
    const { placementAreas: _rows, familyViewVersion: _v, ...rest21 } = golden21;
    const { familyViewVersion: _v2, ...rest20 } = golden;
    expect(rest21).toEqual(rest20);
  });

  it("a reader written for 2.0 gives identical results for the 2.0 and 2.1 payloads", () => {
    expect(familyViewSections(served21)).toEqual(familyViewSections(served2));
    expect(discoveryAreasFor(served21)).toEqual(discoveryAreasFor(served2));
    expect(discoveryCoverageCount(discoveryAreasFor(served21))).toBe(discoveryCoverageCount(discoveryAreasFor(served2)));
    expect(subdomainRows(served21)).toEqual(subdomainRows(served2));
    for (const p of golden.academicPlacements) {
      expect(precisionLabelFor(byKey(served21, p.subjectKey))).toEqual(precisionLabelFor(byKey(served2, p.subjectKey)));
      expect(placementLevelDisplay(byKey(served21, p.subjectKey))).toEqual(placementLevelDisplay(byKey(served2, p.subjectKey)));
      expect(isEvidenceStale(byKey(served21, p.subjectKey))).toBe(isEvidenceStale(byKey(served2, p.subjectKey)));
    }
  });

  it("a 2.0 reader whose discovery is unusable still treats a 2.1 view as 2.x, never as a 1.0 legacy revision", () => {
    const rows = discoveryAreasFor({ ...served21, discovery: { broken: true } as never });
    expect(rows.every((r) => r.state === null && r.basis === "not_reported")).toBe(true);
  });

  it("placementAreasOf reads the served rows from 2.1", () => {
    const view = placementAreasOf(served21);
    expect(view.basis).toBe("served");
    expect(view.servedBank).toEqual(golden21.placementAreas.servedBank);
    expect(view.areas).toEqual(golden21.placementAreas.areas);
  });

  it("from the 2.0 payload it reports only what that server reported — the same rows 2.1 sends for those subjects", () => {
    const derived = placementAreasOf(served2);
    expect(derived.basis).toBe("derived");
    expect(derived.servedBank).toBeNull();
    const served = new Map(golden21.placementAreas.areas.map((a) => [a.subject, a]));
    for (const row of derived.areas) expect(row).toEqual(served.get(row.subject));
    // A subject only the served bank holds (no placement) is not reported by a 2.0 server.
    const bankOnly = golden21.placementAreas.areas.filter((a) => a.reason === "no_placement_yet").map((a) => a.subject);
    for (const subject of bankOnly) expect(derived.areas.some((a) => a.subject === subject)).toBe(false);
  });

  it("from the 1.0 payload it applies the legacy rule, and never gives SEL or Speech a level", () => {
    const derived = placementAreasOf(servedAsV1());
    expect(derived.basis).toBe("derived");
    const rows = new Map(derived.areas.map((a) => [a.subject, a]));
    expect(rows.get("math")).toMatchObject({ state: "provisional", reason: "legacy_placement_inferred", placementSubjectKey: "math" });
    expect(rows.get("science")).toMatchObject({ state: "provisional", reason: "legacy_placement_inferred" });
    expect(rows.get("social")?.placementSubjectKey).toBeNull();
    expect(rows.get("speech")?.placementSubjectKey).toBeNull();
  });
});
