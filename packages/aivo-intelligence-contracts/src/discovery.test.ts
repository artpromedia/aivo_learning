import { describe, expect, it } from "vitest";

import {
  COUNTED_COVERAGE_STATES,
  COVERAGE_REASONS,
  COVERAGE_STATES,
  DISCOVERY_AREA_KEYS,
  DISCOVERY_AREA_SUBJECTS,
  DISCOVERY_SECTION_KEYS,
  ELA_ROLLUP_PRECEDENCE,
  ELA_SUBDOMAIN_KEYS,
  discoveryAreaForSubject,
  isCountedCoverageState,
  legacyInferredCoverage,
  resolveDiscoverySubject,
  rollUpElaCoverage,
  type CoverageReason,
  type CoverageState,
  type DiscoveryBundleCoverage,
  type DiscoverySubdomainCoverage,
  type DiscoverySubjectResolution,
  type LegacyCoverageContext,
} from "./discovery.js";
import { completeDiscoveryBundleCoverageFixture, discoveryBundleCoverageFixture } from "./four-area-fixtures.js";
import { discoveryBundleCoverageSchema } from "./schema.js";
import { SUBJECT_IDS, canonicalizeSubject } from "./vocabulary.js";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe("four-area vocabulary", () => {
  it("has exactly four areas in display/wire order and two ELA subdomains", () => {
    expect(DISCOVERY_AREA_KEYS).toEqual(["math", "ela", "speech", "sel"]);
    expect(ELA_SUBDOMAIN_KEYS).toEqual(["reading", "writing"]);
    expect(DISCOVERY_SECTION_KEYS).toEqual(["math", "ela.reading", "ela.writing", "speech", "sel"]);
  });

  it("maps areas onto canonical subject ids — SEL is `social`, never `social-studies`", () => {
    expect(DISCOVERY_AREA_SUBJECTS).toEqual({
      math: ["math"],
      ela: ["reading", "writing"],
      speech: ["speech"],
      sel: ["social"],
    });
    for (const subjects of Object.values(DISCOVERY_AREA_SUBJECTS)) {
      for (const s of subjects) expect(SUBJECT_IDS).toContain(s);
    }
    expect(Object.values(DISCOVERY_AREA_SUBJECTS).flat()).not.toContain("social-studies");
    expect(Object.values(DISCOVERY_AREA_SUBJECTS).flat()).not.toContain("science");
  });

  it("area keys are not subject ids (ela/sel never leak into SUBJECT_IDS)", () => {
    expect(SUBJECT_IDS as readonly string[]).not.toContain("ela");
    expect(SUBJECT_IDS as readonly string[]).not.toContain("sel");
  });
});

describe("discoveryAreaForSubject truth table", () => {
  const table: Array<[string, ReturnType<typeof discoveryAreaForSubject>]> = [
    // math
    ["math", { area: "math" }],
    ["Math", { area: "math" }],
    ["mathematics", { area: "math" }],
    ["Mathematics", { area: "math" }],
    // ELA umbrella — area only, NEVER a subdomain
    ["ela", { area: "ela" }],
    ["ELA", { area: "ela" }],
    ["english", { area: "ela" }],
    ["English Language Arts", { area: "ela" }],
    ["english language arts", { area: "ela" }],
    ["english_language_arts", { area: "ela" }],
    ["Reading & Writing", { area: "ela" }],
    ["reading & writing", { area: "ela" }],
    ["Reading and Writing", { area: "ela" }],
    ["reading_and_writing", { area: "ela" }],
    // ELA subdomains
    ["reading", { area: "ela", subdomain: "reading" }],
    ["Reading", { area: "ela", subdomain: "reading" }],
    ["writing", { area: "ela", subdomain: "writing" }],
    ["WRITING", { area: "ela", subdomain: "writing" }],
    // speech
    ["speech", { area: "speech" }],
    ["Speech & Language Therapy", { area: "speech" }],
    ["speech and language therapy", { area: "speech" }],
    ["speech_and_language_therapy", { area: "speech" }],
    ["speech-language", { area: "speech" }],
    // SEL
    ["sel", { area: "sel" }],
    ["SEL", { area: "sel" }],
    ["social", { area: "sel" }],
    ["social-emotional", { area: "sel" }],
    ["social_emotional", { area: "sel" }],
    ["Social-Emotional Learning", { area: "sel" }],
    ["social emotional learning", { area: "sel" }],
    // never a Discovery area
    ["social_studies", null],
    ["social-studies", null],
    ["Social Studies", null],
    ["history", null],
    ["History & Social Studies", null],
    ["science", null],
    ["Science", null],
    ["coding", null],
    ["geography", null],
    ["life-skills", null],
    ["executive_function", null],
    ["underwater-basket-weaving", null],
    ["", null],
    ["   ", null],
  ];

  for (const [spelling, expected] of table) {
    it(`${JSON.stringify(spelling)} → ${JSON.stringify(expected)}`, () => {
      // toStrictEqual: an umbrella must not even carry `subdomain: undefined`.
      expect(discoveryAreaForSubject(spelling)).toStrictEqual(expected);
    });
  }

  it("null / undefined → null", () => {
    expect(discoveryAreaForSubject(null)).toBeNull();
    expect(discoveryAreaForSubject(undefined)).toBeNull();
  });

  it("goes through canonicalizeSubject: every canonical SubjectId maps per DISCOVERY_AREA_SUBJECTS", () => {
    for (const subject of SUBJECT_IDS) {
      const area = DISCOVERY_AREA_KEYS.find((a) =>
        (DISCOVERY_AREA_SUBJECTS[a] as readonly string[]).includes(subject),
      );
      const got = discoveryAreaForSubject(subject);
      expect(got?.area ?? null, subject).toBe(area ?? null);
      if (area === "ela") expect(got?.subdomain).toBe(subject);
    }
  });

  it("the ELA umbrella is not a reading request even though canonicalizeSubject folds ela → reading", () => {
    expect(canonicalizeSubject("ela")).toBe("reading");
    expect(discoveryAreaForSubject("ela")).toStrictEqual({ area: "ela" });
  });

  it("returns a fresh object (callers cannot mutate the shared table)", () => {
    const a = discoveryAreaForSubject("reading")!;
    a.subdomain = "writing";
    expect(discoveryAreaForSubject("reading")).toStrictEqual({ area: "ela", subdomain: "reading" });
  });
});

describe("resolveDiscoverySubject truth table", () => {
  const unrecognized: DiscoverySubjectResolution = { recognized: false, canonical: null, umbrella: false, assignment: null };
  const subject = (
    canonical: DiscoverySubjectResolution["canonical"],
    assignment: DiscoverySubjectResolution["assignment"] = null,
  ): DiscoverySubjectResolution => ({ recognized: true, canonical, umbrella: false, assignment });
  const umbrella: DiscoverySubjectResolution = { recognized: true, canonical: null, umbrella: true, assignment: { area: "ela" } };

  const table: Array<[string | null | undefined, DiscoverySubjectResolution]> = [
    ["math", subject("math", { area: "math" })],
    ["Mathematics", subject("math", { area: "math" })],
    ["reading", subject("reading", { area: "ela", subdomain: "reading" })],
    ["WRITING", subject("writing", { area: "ela", subdomain: "writing" })],
    // The umbrella spans two subjects: no canonical subject, no subdomain.
    ["ela", umbrella],
    ["English Language Arts", umbrella],
    ["reading_and_writing", umbrella],
    ["Speech & Language Therapy", subject("speech", { area: "speech" })],
    ["sel", subject("social", { area: "sel" })],
    ["Social-Emotional Learning", subject("social", { area: "sel" })],
    // Recognized, with NO area — so a consumer can pin them away from SEL / Math.
    ["social_studies", subject("social-studies")],
    ["social-studies", subject("social-studies")],
    ["Social Studies", subject("social-studies")],
    ["History & Social Studies", subject("social-studies")],
    ["history and social studies", subject("social-studies")],
    ["science", subject("science")],
    ["Science", subject("science")],
    ["coding", subject("coding")],
    // Free text: nothing is guessed.
    ["history", unrecognized],
    ["Civics", unrecognized],
    ["", unrecognized],
    ["   ", unrecognized],
    [null, unrecognized],
    [undefined, unrecognized],
  ];

  for (const [spelling, expected] of table) {
    it(`${JSON.stringify(spelling)} → ${JSON.stringify(expected)}`, () => {
      expect(resolveDiscoverySubject(spelling)).toStrictEqual(expected);
    });
  }

  it("discoveryAreaForSubject is exactly the resolver's assignment", () => {
    for (const spelling of [...table.map(([s]) => s), ...SUBJECT_IDS, "social_emotional", "speech-language", "Reading & Writing"]) {
      expect(discoveryAreaForSubject(spelling), String(spelling)).toStrictEqual(resolveDiscoverySubject(spelling).assignment);
    }
  });

  it("every canonical SubjectId resolves to itself", () => {
    for (const id of SUBJECT_IDS) expect(resolveDiscoverySubject(id).canonical, id).toBe(id);
  });
});

describe("isCountedCoverageState", () => {
  it("counts exactly sufficient and provisional", () => {
    expect(COUNTED_COVERAGE_STATES).toEqual(["sufficient", "provisional"]);
    for (const state of COVERAGE_STATES) {
      expect(isCountedCoverageState(state), state).toBe(state === "sufficient" || state === "provisional");
    }
  });

  it("never counts unknown input", () => {
    for (const v of [undefined, null, "", "complete", "SUFFICIENT", 1, {}]) {
      expect(isCountedCoverageState(v)).toBe(false);
    }
  });
});

const sub = (
  key: "reading" | "writing",
  state: CoverageState,
  reason: CoverageReason = key === "reading" ? "stopped_precise" : "stopped_stable",
): DiscoverySubdomainCoverage => ({ key, state, reason, itemsIndependent: 4, itemsNeeded: 4 });

describe("rollUpElaCoverage — never an average", () => {
  it("both sufficient → sufficient (reading's reason)", () => {
    expect(rollUpElaCoverage(sub("reading", "sufficient"), sub("writing", "sufficient"))).toEqual({
      state: "sufficient",
      reason: "stopped_precise",
    });
  });

  it("both counted, not both sufficient → provisional, reason of the provisional subdomain", () => {
    expect(rollUpElaCoverage(sub("reading", "sufficient"), sub("writing", "provisional", "floor_bound"))).toEqual({
      state: "provisional",
      reason: "floor_bound",
    });
    expect(rollUpElaCoverage(sub("reading", "provisional", "ceiling_bound"), sub("writing", "sufficient"))).toEqual({
      state: "provisional",
      reason: "ceiling_bound",
    });
    expect(
      rollUpElaCoverage(sub("reading", "provisional", "stopped_item_cap"), sub("writing", "provisional", "floor_bound")),
    ).toEqual({ state: "provisional", reason: "stopped_item_cap" });
  });

  it("a counted subdomain never lifts a non-counted one: reading sufficient + writing not_started → not_started", () => {
    expect(
      rollUpElaCoverage(sub("reading", "sufficient"), sub("writing", "not_started", "section_pending")),
    ).toEqual({ state: "not_started", reason: "section_pending" });
  });

  it("precedence is assessing > insufficient > deferred > inaccessible > unsupported > not_started", () => {
    expect(ELA_ROLLUP_PRECEDENCE).toEqual([
      "assessing",
      "insufficient",
      "deferred",
      "inaccessible",
      "unsupported",
      "not_started",
    ]);
    // Every ordered pair of non-counted states, in both subdomain positions.
    for (const [hi, higher] of ELA_ROLLUP_PRECEDENCE.entries()) {
      for (const lower of ELA_ROLLUP_PRECEDENCE.slice(hi + 1)) {
        const r1 = rollUpElaCoverage(sub("reading", higher, "section_active"), sub("writing", lower, "bank_exhausted"));
        expect(r1, `${higher} vs ${lower}`).toEqual({ state: higher, reason: "section_active" });
        const r2 = rollUpElaCoverage(sub("reading", lower, "section_active"), sub("writing", higher, "bank_exhausted"));
        expect(r2, `${lower} vs ${higher}`).toEqual({ state: higher, reason: "bank_exhausted" });
      }
    }
  });

  it("equal non-counted states take reading's reason", () => {
    expect(
      rollUpElaCoverage(sub("reading", "deferred", "deferred_by_adult"), sub("writing", "deferred", "access_barrier")),
    ).toEqual({ state: "deferred", reason: "deferred_by_adult" });
  });

  it("the full 8×8 matrix follows the rule (independent restatement)", () => {
    for (const r of COVERAGE_STATES) {
      for (const w of COVERAGE_STATES) {
        const got = rollUpElaCoverage(sub("reading", r), sub("writing", w)).state;
        const counted = (s: CoverageState) => s === "sufficient" || s === "provisional";
        let expected: CoverageState;
        if (counted(r) && counted(w)) expected = r === "sufficient" && w === "sufficient" ? "sufficient" : "provisional";
        else {
          const candidates = [r, w].filter((s) => !counted(s));
          expected = ELA_ROLLUP_PRECEDENCE.find((p) => candidates.includes(p))!;
        }
        expect(got, `reading=${r} writing=${w}`).toBe(expected);
      }
    }
  });

  it("refuses swapped subdomains", () => {
    expect(() => rollUpElaCoverage(sub("writing", "sufficient"), sub("reading", "sufficient"))).toThrow(TypeError);
  });
});

const legacyCtx: LegacyCoverageContext = {
  bundleId: "0b9e8d7c-6a5f-4e3d-8c2b-1a0f9e8d7c6b",
  coverageBlueprintVersion: "discovery-coverage/1",
  coverageBlueprintHash: `sha256:${"a".repeat(64)}`,
  status: "complete",
  resumable: false,
  breaksTaken: 0,
  evaluatedAt: "2026-09-25T00:00:00Z",
  itemsNeeded: { math: 4, "ela.reading": 4, "ela.writing": 4, speech: 0, sel: 4 },
};

const stateOf = (c: DiscoveryBundleCoverage) =>
  Object.fromEntries(
    c.areas.flatMap((a) => [
      [a.key, `${a.state}/${a.reason}`],
      ...(a.subdomains ?? []).map((s) => [`ela.${s.key}`, `${s.state}/${s.reason}`]),
    ]),
  );

describe("legacyInferredCoverage — THE single legacy rule", () => {
  it("math + reading placements → provisional/legacy_placement_inferred; writing not_started; ELA follows the roll-up", () => {
    const c = legacyInferredCoverage(["math", "reading"], legacyCtx);
    expect(stateOf(c)).toEqual({
      math: "provisional/legacy_placement_inferred",
      ela: "not_started/section_pending",
      "ela.reading": "provisional/legacy_placement_inferred",
      "ela.writing": "not_started/section_pending",
      speech: "not_started/section_pending",
      sel: "not_started/section_pending",
    });
    expect(c.basis).toBe("legacy_inferred");
    expect(discoveryBundleCoverageSchema.safeParse(c).success).toBe(true);
  });

  it("reading + writing → ELA provisional (both counted, neither sufficient)", () => {
    const c = legacyInferredCoverage(["reading", "writing"], legacyCtx);
    expect(c.areas[1]).toMatchObject({ key: "ela", state: "provisional", reason: "legacy_placement_inferred" });
  });

  it("an academic `social` placement is NEVER an SEL result; `speech` likewise", () => {
    const c = legacyInferredCoverage(["social", "speech"], legacyCtx);
    expect(c.areas[2]).toMatchObject({ key: "speech", state: "not_started", reason: "legacy_academic_items_only" });
    expect(c.areas[3]).toMatchObject({ key: "sel", state: "not_started", reason: "legacy_academic_items_only" });
    // Legacy aliases of SEL too.
    expect(legacyInferredCoverage(["sel"], legacyCtx).areas[3].reason).toBe("legacy_academic_items_only");
  });

  it("science and social studies are ignored — they never count and never block", () => {
    const c = legacyInferredCoverage(["science", "social-studies", "social_studies", "history"], legacyCtx);
    expect(c).toEqual(legacyInferredCoverage([], legacyCtx));
    expect(c.areas.every((a) => a.state === "not_started")).toBe(true);
  });

  it("an umbrella `ela` key is the historical READING key — never writing", () => {
    const c = legacyInferredCoverage(["ela"], legacyCtx);
    expect(stateOf(c)["ela.reading"]).toBe("provisional/legacy_placement_inferred");
    expect(stateOf(c)["ela.writing"]).toBe("not_started/section_pending");
  });

  it("scoring/brand spellings resolve (Mathematics, English Language Arts)", () => {
    const c = legacyInferredCoverage(["Mathematics", "English Language Arts"], legacyCtx);
    expect(stateOf(c).math).toBe("provisional/legacy_placement_inferred");
    expect(stateOf(c)["ela.reading"]).toBe("provisional/legacy_placement_inferred");
  });

  it("counts: nothing counted against a blueprint (0), itemsNeeded from the context, ELA summed", () => {
    const c = legacyInferredCoverage(["math"], legacyCtx);
    expect(c.areas.map((a) => a.itemsIndependent)).toEqual([0, 0, 0, 0]);
    expect(c.areas.map((a) => a.itemsNeeded)).toEqual([4, 8, 0, 4]);
    expect(c.areas[1].subdomains!.map((s) => s.itemsNeeded)).toEqual([4, 4]);
  });

  it("always four areas in order, ELA always carrying [reading, writing]; carries the context identity", () => {
    const c = legacyInferredCoverage(["math"], { ...legacyCtx, status: "paused", resumable: true, pausedAfterSection: 1 });
    expect(c.areas.map((a) => a.key)).toEqual(["math", "ela", "speech", "sel"]);
    expect(c.areas[1].subdomains!.map((s) => s.key)).toEqual(["reading", "writing"]);
    expect(c).toMatchObject({ bundleId: legacyCtx.bundleId, status: "paused", resumable: true, pausedAfterSection: 1 });
    expect("pausedAfterSection" in legacyInferredCoverage([], legacyCtx)).toBe(false);
  });
});

describe("DiscoveryBundleCoverage schema", () => {
  it("accepts the paused and complete fixtures", () => {
    expect(discoveryBundleCoverageSchema.safeParse(discoveryBundleCoverageFixture).success).toBe(true);
    expect(discoveryBundleCoverageSchema.safeParse(completeDiscoveryBundleCoverageFixture).success).toBe(true);
  });

  const rejects = (mutate: (c: Omit<DiscoveryBundleCoverage, "areas"> & { areas: unknown[] }) => void) => {
    const c = clone(discoveryBundleCoverageFixture) as Omit<DiscoveryBundleCoverage, "areas"> & { areas: unknown[] };
    mutate(c);
    return discoveryBundleCoverageSchema.safeParse(c).success === false;
  };
  const extraArea = (key: string) => ({ key, state: "sufficient", reason: "stopped_precise", itemsIndependent: 4, itemsNeeded: 4 });

  it("rejects five areas", () => {
    expect(rejects((c) => c.areas.push(extraArea("science")))).toBe(true);
    expect(rejects((c) => c.areas.push(clone(c.areas[0])))).toBe(true);
  });

  it("rejects a science (or social-studies) area in any position", () => {
    expect(rejects((c) => (c.areas[3] = extraArea("science")))).toBe(true);
    expect(rejects((c) => (c.areas[2] = extraArea("social_studies")))).toBe(true);
  });

  it("rejects three areas and a wrong order", () => {
    expect(rejects((c) => c.areas.pop())).toBe(true);
    expect(rejects((c) => c.areas.reverse())).toBe(true);
    expect(rejects((c) => ([c.areas[2], c.areas[3]] = [c.areas[3], c.areas[2]]))).toBe(true);
  });

  it("ELA carries exactly [reading, writing]; other areas carry none", () => {
    expect(rejects((c) => delete (c.areas[1] as { subdomains?: unknown }).subdomains)).toBe(true);
    expect(rejects((c) => (c.areas[1] as { subdomains: unknown[] }).subdomains.pop())).toBe(true);
    expect(rejects((c) => (c.areas[1] as { subdomains: unknown[] }).subdomains.reverse())).toBe(true);
    expect(
      rejects((c) =>
        (c.areas[1] as { subdomains: unknown[] }).subdomains.push(clone((c.areas[1] as { subdomains: unknown[] }).subdomains[0])),
      ),
    ).toBe(true);
    expect(
      rejects((c) => ((c.areas[0] as { subdomains?: unknown }).subdomains = clone((c.areas[1] as { subdomains: unknown }).subdomains))),
    ).toBe(true);
  });

  it("the ELA state is the roll-up, never an average or an override", () => {
    // reading sufficient + writing assessing → assessing; claiming provisional is rejected.
    expect(rejects((c) => ((c.areas[1] as { state: string }).state = "provisional"))).toBe(true);
    expect(rejects((c) => ((c.areas[1] as { reason: string }).reason = "stopped_precise"))).toBe(true);
  });

  it("rejects unknown states/reasons and negative or fractional counts", () => {
    expect(rejects((c) => ((c.areas[0] as { state: string }).state = "complete"))).toBe(true);
    expect(rejects((c) => ((c.areas[0] as { reason: string }).reason = "because"))).toBe(true);
    expect(rejects((c) => ((c.areas[0] as { itemsIndependent: number }).itemsIndependent = -1))).toBe(true);
    expect(rejects((c) => ((c.areas[0] as { itemsNeeded: number }).itemsNeeded = 2.5))).toBe(true);
  });

  it("a complete bundle is not resumable", () => {
    expect(rejects((c) => ((c.status = "complete"), (c.resumable = true)))).toBe(true);
  });

  it("legacy_inferred coverage is only provisional or not_started", () => {
    const legacy = legacyInferredCoverage(["math"], legacyCtx);
    expect(discoveryBundleCoverageSchema.safeParse(legacy).success).toBe(true);
    const bad = clone(legacy);
    bad.areas[0].state = "sufficient";
    expect(discoveryBundleCoverageSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an unmarked blueprint hash and unknown keys", () => {
    expect(rejects((c) => (c.coverageBlueprintHash = "a".repeat(64)))).toBe(true);
    expect(rejects((c) => ((c as unknown as Record<string, unknown>).blueprintVersion = "discovery-coverage/1"))).toBe(true);
  });

  it("every reason in the closed vocabulary is accepted on an area", () => {
    for (const reason of COVERAGE_REASONS) {
      const c = clone(discoveryBundleCoverageFixture);
      c.areas[3].reason = reason;
      expect(discoveryBundleCoverageSchema.safeParse(c).success, reason).toBe(true);
    }
  });
});
