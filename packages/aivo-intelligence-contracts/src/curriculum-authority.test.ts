/**
 * Curriculum authority graph contract tests (CC-12).
 *
 * Parity is proven on REAL producer output: the golden file curriculum-svc
 * commits (`data/authority_resolver_golden_cases.json`) carries every
 * resolver response, every authority record in wire shape, and sampled
 * coverage blocks. Each is validated here against the frozen Zod contracts;
 * the Python suite validates the same objects against the generated JSON
 * Schema artifacts. Three descriptions, one wire shape.
 *
 * Invariants asserted by shape and by test:
 * - a resolution is `resolved` with every pin, or `unresolved` with a closed
 *   reason and candidates — never a third state, never a guessed default;
 * - a lossy legacy country alias has candidates and no default;
 * - `registered` is the floor: no golden record claims coverage the
 *   catalogue did not earn, and `training_eligible` / `certified` never
 *   appear without provider evidence.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  CURRICULUM_AUTHORITY_GRAPH_TYPES,
  CURRICULUM_COVERAGE_STATES,
  CURRICULUM_RESOLUTION_EVIDENCE,
  CURRICULUM_UNRESOLVED_REASONS,
  type CurriculumAuthorityResolution,
} from "./curriculum-authority.js";
import {
  curriculumAuthorityCoverageFixture,
  curriculumAuthorityRecordFixture,
  curriculumAuthorityResolutionFixture,
  curriculumAuthorityUnresolvedFixture,
} from "./fixtures.js";
import {
  CONTRACT_SCHEMAS,
  curriculumAuthorityCoverageSchema,
  curriculumAuthorityRecordSchema,
  curriculumAuthorityResolutionSchema,
} from "./schema.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const goldenPath = join(
  repoRoot,
  "services",
  "curriculum-svc",
  "src",
  "curriculum_svc",
  "data",
  "authority_resolver_golden_cases.json",
);
const graphPath = join(
  repoRoot,
  "services",
  "curriculum-svc",
  "src",
  "curriculum_svc",
  "data",
  "curriculum_authorities.json",
);

interface GoldenCase {
  id: string;
  expect: Record<string, unknown>;
  response: CurriculumAuthorityResolution;
}
interface GoldenDoc {
  graphVersion: string;
  cases: GoldenCase[];
  authorities: unknown[];
  coverageSamples: unknown[];
}

const golden = JSON.parse(readFileSync(goldenPath, "utf8")) as GoldenDoc;
const graph = JSON.parse(readFileSync(graphPath, "utf8")) as {
  graphVersion: string;
  authorityTypes: string[];
  coverageStates: string[];
  aliases: Array<{ alias: string; lossy: boolean; defaultAuthorityId: string | null; candidateAuthorityIds: string[] }>;
  countries: Array<{ code: string; defaultAuthorityId: string | null }>;
};

describe("registry", () => {
  it("publishes the three CC-12 contracts", () => {
    expect(CONTRACT_SCHEMAS.CurriculumAuthorityRecord).toBe(curriculumAuthorityRecordSchema);
    expect(CONTRACT_SCHEMAS.CurriculumAuthorityCoverage).toBe(curriculumAuthorityCoverageSchema);
    expect(CONTRACT_SCHEMAS.CurriculumAuthorityResolution).toBe(curriculumAuthorityResolutionSchema);
  });

  it("vocabularies mirror the Python producer's artifact exactly", () => {
    expect([...CURRICULUM_AUTHORITY_GRAPH_TYPES]).toEqual(graph.authorityTypes);
    expect([...CURRICULUM_COVERAGE_STATES]).toEqual(graph.coverageStates);
    expect(golden.graphVersion).toBe(graph.graphVersion);
  });

  it("golden fixtures validate", () => {
    expect(curriculumAuthorityRecordSchema.safeParse(curriculumAuthorityRecordFixture).success).toBe(true);
    expect(curriculumAuthorityCoverageSchema.safeParse(curriculumAuthorityCoverageFixture).success).toBe(true);
    expect(curriculumAuthorityResolutionSchema.safeParse(curriculumAuthorityResolutionFixture).success).toBe(true);
    expect(curriculumAuthorityResolutionSchema.safeParse(curriculumAuthorityUnresolvedFixture).success).toBe(true);
  });
});

describe("parity with real curriculum-svc output", () => {
  it("has a meaningful golden corpus", () => {
    expect(golden.cases.length).toBeGreaterThanOrEqual(40);
    expect(golden.authorities.length).toBeGreaterThanOrEqual(130);
    expect(golden.coverageSamples.length).toBeGreaterThanOrEqual(5);
  });

  for (const c of golden.cases) {
    it(`resolution ${c.id} validates against the frozen contract`, () => {
      const result = curriculumAuthorityResolutionSchema.safeParse(c.response);
      if (!result.success) throw new Error(`${c.id}: ${result.error.message}`);
      // The hand-written expectation and the committed response agree on status.
      expect(c.response.status).toBe(c.expect.status);
    });
  }

  it("every authority record validates", () => {
    for (const record of golden.authorities) {
      const result = curriculumAuthorityRecordSchema.safeParse(record);
      if (!result.success) {
        throw new Error(`${JSON.stringify((record as { authorityId?: string }).authorityId)}: ${result.error.message}`);
      }
    }
  });

  it("every coverage sample validates", () => {
    for (const cov of golden.coverageSamples) {
      const result = curriculumAuthorityCoverageSchema.safeParse(cov);
      if (!result.success) throw new Error(result.error.message);
    }
  });

  it("covers every evidence kind and every reason the bundled graph can produce", () => {
    const evidence = new Set(
      golden.cases.map((c) => (c.response.status === "resolved" ? c.response.evidence : null)).filter(Boolean),
    );
    expect([...CURRICULUM_RESOLUTION_EVIDENCE].every((e) => evidence.has(e))).toBe(true);
    const reasons = new Set(
      golden.cases.map((c) => (c.response.status === "unresolved" ? c.response.reason : null)).filter(Boolean),
    );
    const needsSyntheticGraph = new Set(["edition_ambiguous", "district_multiple_frameworks"]);
    for (const r of CURRICULUM_UNRESOLVED_REASONS) {
      if (!needsSyntheticGraph.has(r)) expect(reasons.has(r), r).toBe(true);
    }
  });
});

describe("invariants", () => {
  it("a resolved result always carries every pin, and the language pin is exact (never defaulted)", () => {
    for (const c of golden.cases) {
      if (c.response.status !== "resolved") continue;
      expect(c.response.authorityId).toBeTruthy();
      expect(c.response.authorityVersionId).toBeTruthy();
      expect(c.response.language.length).toBeGreaterThanOrEqual(2);
      expect(c.response.availableLanguages).toContain(c.response.language);
      // Exact: either the edition has ONE language, or the case requested this one.
      const requested = (c as unknown as { input: { language?: string } }).input.language;
      expect(c.response.availableLanguages.length === 1 || requested === c.response.language).toBe(true);
      expect("languageDefaulted" in c.response).toBe(false);
      expect(typeof c.response.gradeScheme.mapped).toBe("boolean");
      expect(c.response.coverage).not.toBeNull();
    }
  });

  it("a multilingual edition with no requested language is an explicit language_selection_required", () => {
    const cases = golden.cases.filter(
      (c) => c.response.status === "unresolved" && c.response.reason === "language_selection_required",
    );
    expect(cases.length).toBeGreaterThanOrEqual(4);
    for (const c of cases) {
      if (c.response.status !== "unresolved") continue;
      expect(c.response.selectionRequired).toBe(true);
      expect(c.response.availableLanguages.length).toBeGreaterThan(1);
      expect(c.response.candidates.length).toBe(1);
    }
    // The resolved twin of each selection case pins exactly the requested language.
    const sa = golden.cases.find((x) => x.id === "sa-national-registered-only");
    expect(sa?.response.status).toBe("resolved");
    if (sa?.response.status === "resolved") expect(sa.response.language).toBe("ar-SA");
  });

  it("every authority and edition carries evidenced subjects, and the empty case says why", () => {
    const records = golden.authorities as Array<{
      authorityId: string;
      subjects: string[];
      subjectsEvidence: string;
      editions: Array<{ subjects: string[] }>;
    }>;
    let evidenced = 0;
    for (const r of records) {
      expect(Array.isArray(r.subjects)).toBe(true);
      if (r.subjects.length === 0) expect(r.subjectsEvidence).toBe("not_evidenced");
      else {
        evidenced += 1;
        expect(r.subjectsEvidence).not.toBe("not_evidenced");
      }
      for (const e of r.editions) expect(Array.isArray(e.subjects)).toBe(true);
    }
    // The content-grounded authorities declare their served subjects; the rest are honest.
    expect(evidenced).toBeGreaterThanOrEqual(5);
    const rec = curriculumAuthorityRecordFixture;
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, subjects: [], subjectsEvidence: "catalogue" }).success).toBe(false);
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, subjects: ["math"], subjectsEvidence: "not_evidenced" }).success).toBe(false);
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, subjects: [], subjectsEvidence: "not_evidenced" }).success).toBe(true);
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, subjects: ["Math"] }).success).toBe(false);
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, languages: [] }).success).toBe(false);
  });

  it("the legacy region code and the subdivision display name are separate fields", () => {
    const us = golden.cases.find((x) => x.id === "us-zip-maps-to-district-served-framework");
    expect(us?.response.status).toBe("resolved");
    if (us?.response.status === "resolved") {
      expect(us.response.resolvedJurisdiction?.subdivision).toBe("US-MN");
      expect(us.response.resolvedJurisdiction?.subdivisionName).toBe("Minnesota");
    }
  });

  it("an unresolved result never smuggles pins, and names candidates when a selection is required", () => {
    for (const c of golden.cases) {
      if (c.response.status !== "unresolved") continue;
      expect("authorityId" in c.response).toBe(false);
      expect("authorityVersionId" in c.response).toBe(false);
      if (c.response.selectionRequired && c.response.reason.endsWith("selection_required")) {
        expect(c.response.candidates.length).toBeGreaterThan(0);
      }
      // A country-level candidate list never offers a non-selectable row.
      expect(c.response.candidates.every((cand) => cand.selectable)).toBe(true);
    }
  });

  it("registry presence never reads as seeded: registered is the floor and no provider states appear", () => {
    const states = new Set<string>();
    for (const c of golden.cases) {
      if (c.response.status === "resolved" && c.response.coverage) states.add(c.response.coverage.state);
      if (c.response.status === "unresolved") for (const cand of c.response.candidates) states.add(cand.coverageState);
    }
    expect(states.has("registered")).toBe(true);
    expect(states.has("training_eligible")).toBe(false);
    expect(states.has("certified")).toBe(false);
    // The Saudi and Qatari national records resolve — and say plainly they have no content.
    for (const id of ["sa-national-registered-only", "qa-national-english-pin"]) {
      const c = golden.cases.find((x) => x.id === id);
      expect(c?.response.status).toBe("resolved");
      if (c?.response.status === "resolved") {
        expect(c.response.coverage?.state).toBe("registered");
        expect(c.response.coverage?.contentServed).toBe(false);
      }
    }
  });

  it("legacy country aliases: every lossy alias has candidates and no default; subnational countries have no country default", () => {
    const lossy = graph.aliases.filter((a) => a.lossy).map((a) => a.alias).sort();
    expect(lossy).toEqual(["AE", "AU", "CA", "CA_INT", "DE", "GB", "IN", "US"]);
    for (const a of graph.aliases) {
      if (a.lossy) {
        expect(a.defaultAuthorityId).toBeNull();
        expect(a.candidateAuthorityIds.length).toBeGreaterThan(1);
      } else {
        expect(a.defaultAuthorityId).not.toBeNull();
      }
    }
    for (const code of ["US", "GB", "CA", "AU", "DE", "IN", "AE"]) {
      expect(graph.countries.find((c) => c.code === code)?.defaultAuthorityId).toBeNull();
    }
  });

  it("rejects a third status, a missing pin, and an unknown reason", () => {
    const resolved = curriculumAuthorityResolutionFixture;
    expect(curriculumAuthorityResolutionSchema.safeParse({ ...resolved, status: "seeded" }).success).toBe(false);
    expect(
      curriculumAuthorityResolutionSchema.safeParse({ ...resolved, authorityVersionId: undefined }).success,
    ).toBe(false);
    expect(curriculumAuthorityResolutionSchema.safeParse({ ...resolved, language: null }).success).toBe(false);
    expect(
      curriculumAuthorityResolutionSchema.safeParse({ ...resolved, languageDefaulted: true }).success,
    ).toBe(false);
    expect(curriculumAuthorityResolutionSchema.safeParse({ ...resolved, certifiedCurriculum: true }).success).toBe(
      false,
    );
    const unresolved = curriculumAuthorityUnresolvedFixture;
    expect(curriculumAuthorityResolutionSchema.safeParse({ ...unresolved, reason: "guessed" }).success).toBe(false);
    expect(
      curriculumAuthorityResolutionSchema.safeParse({ ...unresolved, authorityId: "gb-eng-dfe" }).success,
    ).toBe(false);
    expect(
      curriculumAuthorityResolutionSchema.safeParse({ ...unresolved, availableLanguages: undefined }).success,
    ).toBe(false);
  });

  it("rejects a coverage block claiming an unknown ladder state or a non-ISO jurisdiction path", () => {
    const cov = curriculumAuthorityCoverageFixture;
    expect(curriculumAuthorityCoverageSchema.safeParse({ ...cov, state: "seeded" }).success).toBe(false);
    const rec = curriculumAuthorityRecordFixture;
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, jurisdictionPath: ["UK"] }).success).toBe(true);
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, jurisdictionPath: ["CA_INT"] }).success).toBe(false);
    expect(curriculumAuthorityRecordSchema.safeParse({ ...rec, editions: [] }).success).toBe(false);
  });
});
