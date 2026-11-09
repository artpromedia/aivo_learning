/**
 * Family learning-profile client — wire contract:
 *   • the read hits the BFF family-view path and resolves 404 (no revision
 *     yet) to success(null), an honest empty state;
 *   • acknowledge posts ONLY { decision, note? } — no levels can travel;
 *   • the typed failures: 409 revision_superseded (carrying the current
 *     revision facts) and 403 guardian-seat denial;
 *   • 2.0 sections parse by SHAPE: the measured Speech section is never read
 *     from a 1.0 server's adult-reported value, Speech/SEL sections with an
 *     academic key are refused, and Discovery coverage keeps only the four
 *     areas, keyed — a missing area stays absent (never typed as all four).
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import type { DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";
import {
  communicationProfileFixture,
  completeDiscoveryBundleCoverageFixture,
  discoveryBundleCoverageFixture,
  familyLearningProfileViewV2Fixture,
  reportedCommunicationFixture,
  selProfileFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import {
  acknowledgeFailure,
  acknowledgeProfileRevision,
  familyViewSections,
  getFamilyLearningProfile,
  parseAssessment,
  parseCommunicationProfile,
  parseDiscoveryCoverage,
  parseReportedCommunication,
  parseSelProfile,
  type FamilyAcademicPlacement,
  type FamilyLearningProfileView,
  type ParsedDiscoveryCoverage,
} from "./family-learning-profile";
import type { Result } from "@/lib/contracts/types";

/** A contract coverage value in the parser's keyed shape (areas by key, ELA
 *  subdomains by key). */
function keyed(coverage: DiscoveryBundleCoverage): ParsedDiscoveryCoverage {
  const { areas, ...envelope } = coverage;
  return {
    ...envelope,
    areas: Object.fromEntries(
      areas.map(({ subdomains, ...area }) => [
        area.key,
        subdomains ? { ...area, subdomains: Object.fromEntries(subdomains.map((s) => [s.key, s])) } : area,
      ]),
    ),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubFetch(responder: (url: string, init?: RequestInit) => { status: number; body: unknown }) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: unknown) => {
      const u = String(url);
      calls.push({ url: u, init: init as RequestInit });
      const { status, body } = responder(u, init as RequestInit);
      return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
      } as unknown as Response;
    }),
  );
  return calls;
}

describe("getFamilyLearningProfile", () => {
  it("reads the BFF family-view path", async () => {
    const calls = stubFetch(() => ({
      status: 200,
      body: { learnerId: "l1", revisionId: "r1", profileVersion: 3, academicPlacements: [] },
    }));
    const r = await getFamilyLearningProfile("l1");
    expect(calls[0].url).toContain(
      "/api/bff/assessment/api/assessments/learner/l1/profile/family-view",
    );
    expect(r.status).toBe("success");
    if (r.status === "success") expect(r.data?.revisionId).toBe("r1");
  });

  it("resolves 404 (no revision yet) to success(null) — an empty state, not an error", async () => {
    stubFetch(() => ({ status: 404, body: { error: "no_profile_revision" } }));
    const r = await getFamilyLearningProfile("l1");
    expect(r).toEqual({ status: "success", data: null });
  });

  it("keeps other failures as errors", async () => {
    stubFetch(() => ({ status: 500, body: {} }));
    const r = await getFamilyLearningProfile("l1");
    expect(r.status).toBe("error");
  });
});

describe("acknowledgeProfileRevision", () => {
  it("posts only the decision (and trimmed note) — never a placement", async () => {
    const calls = stubFetch(() => ({
      status: 200,
      body: {
        acknowledged: true,
        replayed: false,
        revisionId: "r1",
        profileVersion: 3,
        decision: "approved",
        guardianReviewStatus: "acknowledged",
      },
    }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(calls[0].url).toContain(
      "/api/bff/assessment/api/assessments/learner/l1/profile/revisions/r1/acknowledge",
    );
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ decision: "approved" });
    expect(r.status).toBe("success");
    if (r.status === "success") expect(r.data?.guardianReviewStatus).toBe("acknowledged");

    await acknowledgeProfileRevision("l1", "r1", "changes_requested", "  the math level looks off  ");
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({
      decision: "changes_requested",
      note: "the math level looks off",
    });
    for (const call of calls) {
      const body = String(call.init?.body);
      expect(body).not.toContain("placement");
      expect(body).not.toContain("Level");
    }
  });

  it("percent-encodes ids", async () => {
    const calls = stubFetch(() => ({ status: 200, body: {} }));
    await acknowledgeProfileRevision("l 1", "r/1", "approved");
    expect(calls[0].url).toContain("/learner/l%201/profile/revisions/r%2F1/acknowledge");
  });
});

describe("acknowledgeFailure", () => {
  it("types the 409 revision_superseded conflict with the current revision facts", async () => {
    stubFetch(() => ({
      status: 409,
      body: { error: "revision_superseded", currentRevisionId: "r2", currentProfileVersion: 4 },
    }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(r.status).toBe("error");
    expect(acknowledgeFailure(r)).toEqual({
      kind: "superseded",
      currentRevisionId: "r2",
      currentProfileVersion: 4,
    });
  });

  it("types the 403 guardian-seat denial", async () => {
    stubFetch(() => ({ status: 403, body: { error: "guardian_seat_required" } }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(acknowledgeFailure(r)).toEqual({ kind: "seat_denied" });
  });

  it("returns null for success and for non-typed failures", async () => {
    const okResult: Result<null> = { status: "success", data: null };
    expect(acknowledgeFailure(okResult as never)).toBeNull();
    stubFetch(() => ({ status: 500, body: {} }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(acknowledgeFailure(r)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// family-learning-profile/2.0 sections — structural parsers
// ---------------------------------------------------------------------------

/** The synthesizer's 1.0 adult-reported shape, as a 1.0 server serves it on
 *  `communicationProfile` (services/assessment-svc profile-synthesizer). */
const INTAKE_COMMUNICATION = {
  expressiveForms: ["spoken", "aac"],
  aacAvailable: true,
  bySetting: [{ setting: "home", forms: ["spoken"], sourceRole: "parent" }],
  languageOfInstruction: "en",
};

/** A 1.0 server's view: the contracts' 2.0 fixture minus every 2.0 key. */
function v1View(overrides: Partial<FamilyLearningProfileView> = {}): FamilyLearningProfileView {
  const {
    discovery: _discovery,
    reportedCommunication: _reported,
    selProfile: _sel,
    assessment: _assessment,
    newerRevisions: _newer,
    authorization: _auth,
    ...v1
  } = familyLearningProfileViewV2Fixture;
  return {
    ...v1,
    familyViewVersion: "family-learning-profile/1.0",
    academicPlacements: [],
    communicationProfile: INTAKE_COMMUNICATION,
    ...overrides,
  };
}

describe("parseCommunicationProfile — the MEASURED Speech section only", () => {
  it("parses the contracts' measured shape unchanged", () => {
    expect(parseCommunicationProfile(communicationProfileFixture)).toEqual(communicationProfileFixture);
  });

  it("a 1.0 server's adult-reported value (no measure / dimensions) parses to null", () => {
    expect(parseCommunicationProfile(INTAKE_COMMUNICATION)).toBeNull();
    expect(parseCommunicationProfile(null)).toBeNull();
    expect(parseCommunicationProfile({ ...communicationProfileFixture, dimensions: undefined })).toBeNull();
    expect(parseCommunicationProfile({ ...communicationProfileFixture, measure: undefined })).toBeNull();
  });

  it("refuses a section carrying an academic key anywhere — no grade is ever rendered for Speech", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const withGrade = {
      ...communicationProfileFixture,
      dimensions: [{ key: "receptive", level: "follows_directions", independent: true, gradeLevel: "3" }],
    };
    expect(parseCommunicationProfile(withGrade)).toBeNull();
    expect(parseCommunicationProfile({ ...communicationProfileFixture, score: 87 })).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("academic fields"));
  });

  it("keeps a grade equivalent ONLY when the measure declares it yields one, for that same measure", () => {
    const ge = { value: "3.1", measureId: communicationProfileFixture.measure.id };
    expect(
      parseCommunicationProfile({ ...communicationProfileFixture, gradeEquivalent: ge })?.gradeEquivalent,
    ).toBeUndefined();
    const yields = { ...communicationProfileFixture.measure, yieldsGradeEquivalent: true };
    expect(
      parseCommunicationProfile({ ...communicationProfileFixture, measure: yields, gradeEquivalent: ge })
        ?.gradeEquivalent,
    ).toEqual(ge);
    expect(
      parseCommunicationProfile({
        ...communicationProfileFixture,
        measure: yields,
        gradeEquivalent: { value: "3.1", measureId: "some-other-measure" },
      })?.gradeEquivalent,
    ).toBeUndefined();
  });

  it("drops malformed dimensions and unknown evidence sources rather than guessing", () => {
    const p = parseCommunicationProfile({
      ...communicationProfileFixture,
      dimensions: [
        { key: "receptive", level: "follows_directions", independent: true },
        { key: "reading_fluency", level: "x", independent: true },
        { key: "expressive", level: 3, independent: true },
      ],
      evidence: { ...communicationProfileFixture.evidence, sources: ["slp", "robot"] },
    });
    expect(p?.dimensions.map((d) => d.key)).toEqual(["receptive"]);
    expect(p?.evidence.sources).toEqual(["slp"]);
  });

  it("a supports value that is not a list refuses the section (never coerced)", () => {
    expect(parseCommunicationProfile({ ...communicationProfileFixture, supports: "visual schedule" })).toBeNull();
    expect(parseCommunicationProfile({ ...communicationProfileFixture, supports: undefined })).toBeNull();
  });
});

describe("parseReportedCommunication — the adult-reported synthesis", () => {
  it("parses the 1.0 intake shape and the contracts' reported fixture", () => {
    expect(parseReportedCommunication(INTAKE_COMMUNICATION)).toEqual(INTAKE_COMMUNICATION);
    expect(parseReportedCommunication(reportedCommunicationFixture)).toEqual(reportedCommunicationFixture);
  });

  it("never reads a measured Speech section as reported communication", () => {
    expect(parseReportedCommunication(communicationProfileFixture)).toBeNull();
  });

  it("drops a setting whose source role is outside the contracts' vocabulary", () => {
    const p = parseReportedCommunication({
      ...reportedCommunicationFixture,
      bySetting: [...reportedCommunicationFixture.bySetting, { setting: "clinic", forms: ["aac"], sourceRole: "robot" }],
    });
    expect(p?.bySetting).toEqual(reportedCommunicationFixture.bySetting);
  });
});

describe("parseSelProfile — described, never scored", () => {
  it("parses the contracts' SEL fixture unchanged (conflicts kept side by side)", () => {
    expect(parseSelProfile(selProfileFixture)).toEqual(selProfileFixture);
  });

  it("a numeric or blank description is 'not yet described', never shown", () => {
    const p = parseSelProfile({
      ...selProfileFixture,
      skills: [
        { key: "regulation", description: 4, sources: [] },
        { key: "emotional_awareness", description: "   ", sources: [] },
      ],
    });
    expect(p?.skills.map((s) => s.description)).toEqual([null, null]);
  });

  it("a one-sided 'conflict' is not a conflict", () => {
    const p = parseSelProfile({
      ...selProfileFixture,
      skills: [
        {
          key: "regulation",
          description: "Uses a break",
          sources: [],
          conflict: { entries: [{ role: "teacher", setting: "class", description: "Needs a prompt" }] },
        },
      ],
    });
    expect(p?.skills[0].conflict).toBeUndefined();
  });

  it("a conflict entry with no description is dropped — what remains is not a conflict", () => {
    const entries = selProfileFixture.skills[1].conflict!.entries;
    for (const broken of [{ ...entries[1], description: "   " }, { role: entries[1].role, setting: entries[1].setting }]) {
      const p = parseSelProfile({
        ...selProfileFixture,
        skills: [{ ...selProfileFixture.skills[1], conflict: { entries: [entries[0], broken] } }],
      });
      expect(p?.skills[0].conflict).toBeUndefined();
    }
  });

  it("keeps only the contracts' skill keys, once each (the first report wins)", () => {
    const [awareness, regulation] = selProfileFixture.skills;
    const p = parseSelProfile({
      ...selProfileFixture,
      skills: [
        { key: "diagnosis", description: "Anxious", sources: [] },
        regulation,
        { ...regulation, description: "A later, different report" },
        awareness,
      ],
    });
    // Display order is the contracts' SEL_SKILL_KEYS order, not wire order.
    expect(p?.skills.map((s) => s.key)).toEqual(["emotional_awareness", "regulation"]);
    expect(p?.skills[1].description).toBe(regulation.description);
  });

  it("learner task evidence is counts only — a non-count per skill drops it entirely", () => {
    expect(parseSelProfile(selProfileFixture)?.learnerTaskEvidence).toEqual(selProfileFixture.learnerTaskEvidence);
    for (const bySkill of [{ regulation: "high" }, { regulation: 2.5 }, { regulation: -1 }]) {
      const p = parseSelProfile({ ...selProfileFixture, learnerTaskEvidence: { tasksResponded: 4, bySkill } });
      expect(p).not.toBeNull();
      expect(p?.learnerTaskEvidence).toBeUndefined();
    }
  });

  it("refuses academic keys and malformed sections", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parseSelProfile({ ...selProfileFixture, emotionalAge: 6 })).toBeNull();
    expect(parseSelProfile({ ...selProfileFixture, observedAt: undefined })).toBeNull();
    expect(parseSelProfile({ ...selProfileFixture, supports: "breaks" })).toBeNull();
    expect(parseSelProfile(null)).toBeNull();
  });
});

describe("parseDiscoveryCoverage — only the four areas the server served, keyed", () => {
  it("parses the contracts' coverage fixtures into the keyed shape, values unchanged", () => {
    expect(parseDiscoveryCoverage(completeDiscoveryBundleCoverageFixture)).toEqual(
      keyed(completeDiscoveryBundleCoverageFixture),
    );
    expect(parseDiscoveryCoverage(discoveryBundleCoverageFixture)).toEqual(keyed(discoveryBundleCoverageFixture));
  });

  it("drops a non-Discovery area (science) and a duplicate with a warning; the first entry wins", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [math, ela, speech, sel] = completeDiscoveryBundleCoverageFixture.areas;
    const parsed = parseDiscoveryCoverage({
      ...completeDiscoveryBundleCoverageFixture,
      areas: [sel, { ...math, key: "science" }, speech, math, ela, { ...math, state: "sufficient" }],
    });
    expect(Object.keys(parsed?.areas ?? {}).sort()).toEqual(["ela", "math", "sel", "speech"]);
    expect(parsed?.areas.math?.state).toBe("provisional");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('non-Discovery area "science"'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('duplicate Discovery area "math"'));
  });

  it("a missing area stays absent — the parsed value is never typed as the four-area contract", () => {
    const [math, , speech, sel] = completeDiscoveryBundleCoverageFixture.areas;
    const parsed = parseDiscoveryCoverage({ ...completeDiscoveryBundleCoverageFixture, areas: [math, speech, sel] });
    expect(parsed).not.toBeNull();
    expect(parsed?.areas.ela).toBeUndefined();
    expect(Object.keys(parsed?.areas ?? {})).toHaveLength(3);
    // Only the model's `discoveryAreasFor` turns this into four rows.
    // @ts-expect-error — a parsed value (areas may be missing) is not a DiscoveryBundleCoverage.
    const asContract: DiscoveryBundleCoverage = parsed!;
    expect(asContract).toBe(parsed);
  });

  it("keeps subdomains on ELA only, and leaves a malformed one out (never its sibling)", () => {
    const [math, ela, speech, sel] = completeDiscoveryBundleCoverageFixture.areas;
    const parsed = parseDiscoveryCoverage({
      ...completeDiscoveryBundleCoverageFixture,
      areas: [
        { ...math, subdomains: ela.subdomains },
        { ...ela, subdomains: [ela.subdomains![0], { ...ela.subdomains![1], state: "averaged" }] },
        speech,
        sel,
      ],
    });
    expect(parsed?.areas.math?.subdomains).toBeUndefined();
    expect(Object.keys(parsed?.areas.ela?.subdomains ?? {})).toEqual(["reading"]);
    expect(parsed?.areas.ela?.subdomains?.writing).toBeUndefined();
  });

  it("ELA subdomains are keyed whatever the wire order; a duplicate subdomain keeps the first", () => {
    const ela = completeDiscoveryBundleCoverageFixture.areas[1];
    const [reading, writing] = ela.subdomains!;
    const parsed = parseDiscoveryCoverage({
      ...completeDiscoveryBundleCoverageFixture,
      areas: [{ ...ela, subdomains: [writing, reading, { ...reading, state: "deferred" }] }],
    });
    expect(parsed?.areas.ela?.subdomains).toEqual({ reading, writing });
  });

  it("refuses a malformed envelope — no default status, basis, date or pause point is invented", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parseDiscoveryCoverage({ ...completeDiscoveryBundleCoverageFixture, status: "done" })).toBeNull();
    expect(parseDiscoveryCoverage({ ...completeDiscoveryBundleCoverageFixture, basis: undefined })).toBeNull();
    expect(parseDiscoveryCoverage({ ...completeDiscoveryBundleCoverageFixture, evaluatedAt: undefined })).toBeNull();
    expect(parseDiscoveryCoverage({ ...discoveryBundleCoverageFixture, pausedAfterSection: -1 })).toBeNull();
    expect(parseDiscoveryCoverage({ ...discoveryBundleCoverageFixture, pausedAfterSection: "2" })).toBeNull();
    // The handoff's `blueprintVersion` is not a second wire spelling: the
    // server emits `coverageBlueprintVersion` only.
    const { coverageBlueprintVersion, ...rest } = completeDiscoveryBundleCoverageFixture;
    expect(parseDiscoveryCoverage({ ...rest, blueprintVersion: coverageBlueprintVersion })).toBeNull();
    expect(warn).toHaveBeenCalledTimes(6);
    expect(parseDiscoveryCoverage(undefined)).toBeNull();
    expect(parseDiscoveryCoverage(null)).toBeNull();
  });
});

describe("familyViewSections — one reader for either wire version", () => {
  it("2.0: measured Speech on communicationProfile, adult-reported on reportedCommunication", () => {
    expect(familyViewSections(familyLearningProfileViewV2Fixture)).toEqual({
      discovery: keyed(completeDiscoveryBundleCoverageFixture),
      communicationProfile: communicationProfileFixture,
      reportedCommunication: reportedCommunicationFixture,
      selProfile: selProfileFixture,
      assessment: familyLearningProfileViewV2Fixture.assessment,
    });
  });

  it("1.0: the intake value is reported communication, never a measured Speech section", () => {
    const sections = familyViewSections(v1View());
    expect(sections.communicationProfile).toBeNull();
    expect(sections.reportedCommunication).toEqual(INTAKE_COMMUNICATION);
    expect(sections.discovery).toBeNull();
    expect(sections.selProfile).toBeNull();
    expect(sections.assessment).toBeNull();
  });

  it("2.0 with no reported communication does not fall back to the measured section", () => {
    const sections = familyViewSections({ ...familyLearningProfileViewV2Fixture, reportedCommunication: null });
    expect(sections.reportedCommunication).toBeNull();
    expect(sections.communicationProfile).toEqual(communicationProfileFixture);
  });

  it("the 2.0 contract view is assignable to the web wire type (additive, nothing renamed)", () => {
    const wire: FamilyLearningProfileView = familyLearningProfileViewV2Fixture;
    const placement: FamilyAcademicPlacement = familyLearningProfileViewV2Fixture.academicPlacements[0];
    expect(wire.academicPlacements[0]).toBe(placement);
  });
});

describe("parseAssessment", () => {
  it("keeps the evidence dates as served, or null", () => {
    expect(parseAssessment({ assessedAt: "2026-09-20T15:05:00Z" })).toEqual({ assessedAt: "2026-09-20T15:05:00Z" });
    expect(parseAssessment({ assessedAt: "a", startedAt: "b" })).toEqual({ assessedAt: "a", startedAt: "b" });
    expect(parseAssessment({ startedAt: "b" })).toBeNull();
    expect(parseAssessment(undefined)).toBeNull();
  });
});
