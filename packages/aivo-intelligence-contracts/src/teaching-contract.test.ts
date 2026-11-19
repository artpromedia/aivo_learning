/**
 * `teaching-contract/1` against its shared golden corpus
 * (schemas/golden/teaching-contract.cases.json — generated from real builder
 * output by packages/pedagogy/src/__tests__/teaching-contract.test.ts and
 * also consumed by the Python twin in ai-svc).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  EXACT_GRADES,
  TEACHING_CONTRACT_ISSUE_CODES,
  TEACHING_CONTRACT_VERSION,
  computeTeachingContractDigest,
  computeTeachingSupportsFingerprint,
  normalizeExactGrade,
  teachingContractCacheScope,
  teachingContractIssues,
  teachingContractModelView,
  teachingContractReceiptView,
  type TeachingContract,
} from "./teaching-contract.js";
import { OPERATIONAL_GRADE_BANDS } from "./subject-measurement.js";
import { SUBJECT_IDS } from "./vocabulary.js";

interface Corpus {
  contractVersion: string;
  cases: Array<{ id: string; contract: TeachingContract }>;
  rejectCases: Array<{ id: string; rule: string; contract: unknown }>;
  gradeNormalizations: Array<{ input: string | number | null; exactGrade: string | null }>;
}

const corpus = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../schemas/golden/teaching-contract.cases.json"), "utf8"),
) as Corpus;

describe("teaching-contract/1 golden corpus", () => {
  it("is pinned to this contract version", () => {
    expect(corpus.contractVersion).toBe(TEACHING_CONTRACT_VERSION);
    expect(corpus.cases.length).toBeGreaterThanOrEqual(15);
  });

  it("accepts every case and reproduces both digests", () => {
    for (const c of corpus.cases) {
      expect(teachingContractIssues(c.contract), c.id).toEqual([]);
      expect(c.contract.digest, c.id).toBe(computeTeachingContractDigest(c.contract));
      expect(c.contract.supports.fingerprint, c.id).toBe(computeTeachingSupportsFingerprint(c.contract.supports));
    }
  });

  it("rejects every reject case with exactly its rule", () => {
    for (const r of corpus.rejectCases) {
      expect(TEACHING_CONTRACT_ISSUE_CODES as readonly string[], r.id).toContain(r.rule);
      expect([...new Set(teachingContractIssues(r.contract).map((i) => i.code))], r.id).toEqual([r.rule]);
    }
  });

  it("exercises every cross-field rule at least once", () => {
    const covered = new Set(corpus.rejectCases.map((r) => r.rule));
    // Two rules are structural consequences of others in a sealed contract
    // and are pinned by the direct tests below instead.
    const direct = new Set(["supports_not_canonical", "objective_fields_inconsistent"]);
    for (const code of TEACHING_CONTRACT_ISSUE_CODES) {
      expect(covered.has(code) || direct.has(code), code).toBe(true);
    }
  });

  it("normalizes every grade spelling as the corpus states", () => {
    for (const row of corpus.gradeNormalizations) {
      expect(normalizeExactGrade(row.input), JSON.stringify(row.input)).toBe(row.exactGrade);
    }
  });
});

describe("teaching-contract/1 rules not reachable through the builder", () => {
  const base = corpus.cases.find((c) => c.id === "g3-required-aac-and-visual")!.contract;
  const reseal = (draft: TeachingContract): TeachingContract => {
    draft.supports.fingerprint = computeTeachingSupportsFingerprint(draft.supports);
    draft.digest = computeTeachingContractDigest(draft);
    return draft;
  };
  const clone = (): TeachingContract => JSON.parse(JSON.stringify(base)) as TeachingContract;

  it("rejects required supports that are unsorted or duplicated", () => {
    const unsorted = clone();
    unsorted.supports.required.reverse();
    expect(teachingContractIssues(reseal(unsorted)).map((i) => i.code)).toEqual(["supports_not_canonical"]);
    const duplicated = clone();
    duplicated.supports.required.push({ ...duplicated.supports.required[0]! });
    expect(teachingContractIssues(reseal(duplicated)).map((i) => i.code)).toContain("supports_not_canonical");
  });

  it("rejects a pack pinned without its version and a practice turn that binds a target", () => {
    const noVersion = clone();
    noVersion.objective.packId = "pack.nova.ccss-math.3.NF.A.3a";
    expect(teachingContractIssues(reseal(noVersion)).map((i) => i.code)).toEqual(["objective_fields_inconsistent"]);
    const practice = clone();
    practice.objective.kind = "unbound_practice";
    practice.scoring = { mode: "unavailable", reason: "objective_practice_only" };
    expect(teachingContractIssues(reseal(practice)).map((i) => i.code)).toEqual(["objective_fields_inconsistent"]);
  });

  it("rejects anything that is not an object, without throwing", () => {
    for (const value of [null, undefined, 3, "contract", [], {}]) {
      expect(teachingContractIssues(value).map((i) => i.code)).toEqual(["structure_invalid"]);
    }
  });
});

describe("teaching-contract/1 vocabulary", () => {
  it("adds Pre-K to the operational bands and nothing else", () => {
    expect(EXACT_GRADES).toEqual(["PRE_K", ...OPERATIONAL_GRADE_BANDS]);
  });

  it("carries one of the 16 canonical subjects in every case", () => {
    for (const c of corpus.cases) expect(SUBJECT_IDS as readonly string[], c.id).toContain(c.contract.subject.id);
  });

  it("derives views that never contain the plan revision id", () => {
    for (const c of corpus.cases) {
      const revision = c.contract.plan.revisionId;
      if (!revision) continue;
      expect(JSON.stringify(teachingContractModelView(c.contract)), c.id).not.toContain(revision);
      expect(teachingContractCacheScope(c.contract), c.id).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(teachingContractReceiptView(c.contract).planRevisionId, c.id).toBe(revision);
    }
  });
});
