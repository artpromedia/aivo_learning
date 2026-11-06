import { describe, it, expect } from "vitest";
import { GRADE_RULE_VERSION, cutoffFor, parseCalendarDate, resolveGradeForCreate, resolveLocation, suggestGrade } from "../index.js";
import { US_STATE_CUTOFFS, US_STATE_CUTOFFS_VERSION } from "../data/us-state-cutoffs.js";
import { US_ZIP3_MULTI_STATE, US_ZIP3_TABLE_VERSION, US_ZIP3_TO_STATE } from "../data/us-zip3-states.js";

// School year 2026-27; every cutoff below falls in calendar 2026.
const TODAY = "2026-11-05";
const opts = { today: TODAY };

/** ISO 3166-2 codes for the 50 states and the District of Columbia. */
const US_50_PLUS_DC = [
  "US-AL", "US-AK", "US-AZ", "US-AR", "US-CA", "US-CO", "US-CT", "US-DE", "US-DC", "US-FL", "US-GA", "US-HI", "US-ID",
  "US-IL", "US-IN", "US-IA", "US-KS", "US-KY", "US-LA", "US-ME", "US-MD", "US-MA", "US-MI", "US-MN", "US-MS", "US-MO",
  "US-MT", "US-NE", "US-NV", "US-NH", "US-NJ", "US-NM", "US-NY", "US-NC", "US-ND", "US-OH", "US-OK", "US-OR", "US-PA",
  "US-RI", "US-SC", "US-SD", "US-TN", "US-TX", "US-UT", "US-VT", "US-VA", "US-WA", "US-WV", "US-WI", "US-WY",
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function plusOneYear(iso: string): string {
  return `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;
}

function suggestion(dateOfBirth: string, zip?: string) {
  const r = suggestGrade({ dateOfBirth, location: zip ? { zip } : null }, opts);
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.suggestion;
}

describe("US state cutoff table: provenance", () => {
  it("has exactly 51 rows, one per state plus DC", () => {
    const codes = US_STATE_CUTOFFS.map((r) => r.jurisdiction);
    expect(codes).toHaveLength(51);
    expect(new Set(codes).size).toBe(51);
    expect([...codes].sort()).toEqual([...US_50_PLUS_DC].sort());
  });

  it("every row has a source, a retrieval date and a review date one year later", () => {
    expect(US_STATE_CUTOFFS.length).toBeGreaterThan(0);
    for (const r of US_STATE_CUTOFFS) {
      expect(r.source, r.jurisdiction).toMatch(/https:\/\/\S+/);
      expect(r.retrieved, r.jurisdiction).toMatch(ISO_DATE);
      expect(parseCalendarDate(r.retrieved).ok, r.jurisdiction).toBe(true);
      expect(r.reviewBy, r.jurisdiction).toBe(plusOneYear(r.retrieved as string));
      expect(["cited", "local_option"], r.jurisdiction).toContain(r.status);
      expect(r.kindergartenEntryAge, r.jurisdiction).toBe(5);
    }
  });

  it("every cutoff is a real month-day", () => {
    expect(US_STATE_CUTOFFS.length).toBeGreaterThan(0);
    for (const r of US_STATE_CUTOFFS) {
      expect(r.cutoff, r.jurisdiction).toMatch(/^\d{2}-\d{2}$/);
      // 2024 is a leap year, so 02-29 would also parse; nothing else invalid can.
      expect(parseCalendarDate(`2024-${r.cutoff}`).ok, `${r.jurisdiction} ${r.cutoff}`).toBe(true);
    }
  });

  it("local-option rows explain themselves; disagreements and normalised dates carry a note", () => {
    const local = US_STATE_CUTOFFS.filter((r) => r.status === "local_option");
    expect(local.map((r) => r.jurisdiction).sort()).toEqual(["US-MA", "US-NH", "US-NY", "US-OH", "US-PA"]);
    for (const r of local) expect(r.note, r.jurisdiction).toMatch(/^Local option/);
    for (const r of US_STATE_CUTOFFS.filter((x) => /Differs from/.test(x.source ?? ""))) {
      expect(r.note, r.jurisdiction).toMatch(/Disagreement/);
    }
    const az = US_STATE_CUTOFFS.find((r) => r.jurisdiction === "US-AZ");
    expect(az).toMatchObject({ cutoff: "08-31", status: "cited" });
    expect(az?.note).toMatch(/prior to September 1.*Normalised to 08-31/);
  });

  it("names its retrieval date in the table version and the rule version", () => {
    const retrieved = new Set(US_STATE_CUTOFFS.map((r) => r.retrieved));
    expect(retrieved.size).toBe(1);
    expect(US_STATE_CUTOFFS_VERSION).toBe(`us-cutoffs/${[...retrieved][0]}`);
    expect(US_ZIP3_TABLE_VERSION).toMatch(/^zip3\/census-2020-zcta-\d{4}-\d{2}-\d{2}$/);
    expect(GRADE_RULE_VERSION).toBe(`grade-placement/1+${US_STATE_CUTOFFS_VERSION}+${US_ZIP3_TABLE_VERSION}`);
  });
});

describe("ZIP prefix to state", () => {
  it("resolves known ZIPs to their state (checked against the derived Census data)", () => {
    const cases: Array<[string, string]> = [
      ["90210", "US-CA"],
      ["10001", "US-NY"],
      ["60601", "US-IL"],
      // 30301 has no ZCTA (no delivery area of its own): it falls back to its prefix, 303.
      ["30301", "US-GA"],
      ["20001", "US-DC"],
      ["00901", "US-PR"],
      ["60601-1234", "US-IL"],
    ];
    for (const [zip, state] of cases) {
      expect(resolveLocation({ zip }), zip).toEqual({ ok: true, jurisdiction: state, country: "US" });
    }
    expect(US_ZIP3_TO_STATE["303"]).toBe("US-GA");
    expect(US_ZIP3_MULTI_STATE["303"]).toBeUndefined();
  });

  it("a prefix that spans states resolves only its listed ZCTAs; the rest stay at country level", () => {
    // 063 is Connecticut except 06390 (Fishers Island, Suffolk County, New York).
    expect(US_ZIP3_TO_STATE["063"]).toBeUndefined();
    expect(US_ZIP3_MULTI_STATE["063"]?.["06390"]).toBe("US-NY");
    expect(resolveLocation({ zip: "06390" })).toEqual({ ok: true, jurisdiction: "US-NY", country: "US" });
    expect(resolveLocation({ zip: "06360" })).toEqual({ ok: true, jurisdiction: "US-CT", country: "US" });
    expect(US_ZIP3_MULTI_STATE["063"]?.["06399"]).toBeUndefined();
    expect(resolveLocation({ zip: "06399" })).toEqual({ ok: true, jurisdiction: "US", country: "US" });
    // 42223 is itself split between Kentucky and Tennessee; Tennessee holds the larger land share.
    expect(US_ZIP3_MULTI_STATE["422"]?.["42223"]).toBe("US-TN");
    expect(resolveLocation({ zip: "42201" })).toEqual({ ok: true, jurisdiction: "US", country: "US" });
    // An ambiguous ZIP uses the default rule.
    const s = suggestion("2018-03-01", "06399");
    expect(s.confidence).toBe("default_rule");
    expect(s.cutoff.jurisdiction).toBe("default");
  });

  it("every multi-state prefix really spans states and is not also in the single-state table", () => {
    const prefixes = Object.keys(US_ZIP3_MULTI_STATE);
    expect(prefixes.length).toBeGreaterThan(0);
    expect(Object.keys(US_ZIP3_TO_STATE).length).toBeGreaterThan(800);
    for (const p of prefixes) {
      expect(US_ZIP3_TO_STATE[p], p).toBeUndefined();
      const entries = Object.entries(US_ZIP3_MULTI_STATE[p]);
      expect(new Set(entries.map(([, s]) => s)).size, p).toBeGreaterThan(1);
      for (const [zcta, state] of entries) {
        expect(zcta.startsWith(p), zcta).toBe(true);
        expect(state, zcta).toMatch(/^US-[A-Z]{2}$/);
      }
    }
  });
});

describe("cutoff rule by state", () => {
  it("a cited state uses its cutoff and says cutoff_rule", () => {
    const s = suggestion("2018-03-01", "90210");
    expect(s.confidence).toBe("cutoff_rule");
    expect(s.cutoff).toMatchObject({ jurisdiction: "US-CA", date: "2026-09-01", kindergartenEntryAge: 5, reviewBy: "2027-11-05" });
    expect(s.cutoff.source).toMatch(/reports\.ecs\.org/);
    const r = resolveGradeForCreate({ dateOfBirth: "2018-03-01", location: { zip: "90210" } }, opts);
    expect(r.ok && r.value).toMatchObject({ gradeLevel: "Grade 3", gradeSource: "suggested_auto", needsGradeConfirmation: false });
  });

  it("a local-option state uses the default rule, says default_rule, and still cites why", () => {
    const s = suggestion("2018-03-01", "10001");
    expect(s.confidence).toBe("default_rule");
    expect(s.cutoff).toMatchObject({ jurisdiction: "US-NY", date: "2026-09-01", kindergartenEntryAge: 5 });
    expect(s.cutoff.source).toMatch(/reports\.ecs\.org/);
    expect(cutoffFor("US-NY")).toMatchObject({ cited: false, row: { status: "default", jurisdiction: "US-NY" } });
    const r = resolveGradeForCreate({ dateOfBirth: "2018-03-01", location: { zip: "10001" } }, opts);
    expect(r.ok && r.value.needsGradeConfirmation).toBe(true);
  });

  // Born on the cutoff in 2021: 5 on the cutoff, kindergarten. Born the day after: PreK.
  const boundaries: Array<{ state: string; zip: string; cutoff: string; dayAfter: string }> = [
    { state: "US-HI", zip: "96813", cutoff: "07-31", dayAfter: "2021-08-01" },
    { state: "US-NV", zip: "89501", cutoff: "08-01", dayAfter: "2021-08-02" },
    { state: "US-TN", zip: "37203", cutoff: "08-15", dayAfter: "2021-08-16" },
    { state: "US-AZ", zip: "85004", cutoff: "08-31", dayAfter: "2021-09-01" },
    { state: "US-MT", zip: "59601", cutoff: "09-10", dayAfter: "2021-09-11" },
    { state: "US-IA", zip: "50309", cutoff: "09-15", dayAfter: "2021-09-16" },
    { state: "US-DC", zip: "20001", cutoff: "09-30", dayAfter: "2021-10-01" },
    { state: "US-CO", zip: "80202", cutoff: "10-01", dayAfter: "2021-10-02" },
    { state: "US-ME", zip: "04101", cutoff: "10-15", dayAfter: "2021-10-16" },
    { state: "US-VT", zip: "05401", cutoff: "12-31", dayAfter: "2022-01-01" },
  ];

  for (const b of boundaries) {
    it(`${b.state}: born on ${b.cutoff} is K, born the day after is PreK`, () => {
      const on = suggestion(`2021-${b.cutoff}`, b.zip);
      expect(on.cutoff).toMatchObject({ jurisdiction: b.state, date: `2026-${b.cutoff}` });
      expect(on.suggestedGrade).toBe("K");
      expect(on.confidence).toBe("near_cutoff");
      expect(on.alternatives).toEqual(["PreK"]);
      const after = suggestion(b.dayAfter, b.zip);
      expect(after.cutoff).toMatchObject({ jurisdiction: b.state, date: `2026-${b.cutoff}` });
      expect(after.suggestedGrade).toBe("PreK");
      expect(after.confidence).toBe("near_cutoff");
      expect(after.alternatives).toEqual(["K"]);
    });
  }

  it("the boundary cases cover at least five different cited cutoff dates", () => {
    expect(new Set(boundaries.map((b) => b.cutoff)).size).toBeGreaterThanOrEqual(5);
    for (const b of boundaries) {
      expect(US_STATE_CUTOFFS.find((r) => r.jurisdiction === b.state), b.state).toMatchObject({ cutoff: b.cutoff, status: "cited" });
    }
  });
});

describe("states where districts may set a different date", () => {
  const TODAY = { today: "2026-11-05" };
  it("New Jersey, Vermont and Missouri use the state date and ask the parent once", async () => {
    const { resolveGradeForCreate, suggestGrade } = await import("../index.js");
    for (const zip of ["07030", "05401", "63101"]) {
      const s = suggestGrade({ dateOfBirth: "2018-03-01", location: { zip } }, TODAY);
      expect(s.ok && s.suggestion.confidence).toBe("cutoff_rule");
      expect(s.ok && s.suggestion.cutoff.districtMayVary).toBe(true);
      const r = resolveGradeForCreate({ dateOfBirth: "2018-03-01", location: { zip } }, TODAY);
      expect(r.ok && r.value).toMatchObject({ gradeSource: "suggested_auto", needsGradeConfirmation: true });
    }
  });

  it("a cited state without that caveat does not ask", async () => {
    const { resolveGradeForCreate } = await import("../index.js");
    const r = resolveGradeForCreate({ dateOfBirth: "2018-03-01", location: { zip: "90210" } }, TODAY);
    expect(r.ok && r.value).toMatchObject({ gradeSource: "suggested_auto", needsGradeConfirmation: false });
  });
});
