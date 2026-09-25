/**
 * Discovery coverage blueprint `discovery-coverage/1` (contract §6).
 *
 * Pins the blueprint to the contract table (sections, measures, floors,
 * caps), proves the vocabulary is the contracts' own (four areas, ELA =
 * reading + writing, SEL = the `social` subject, science / social studies in
 * no section), that the content hash is canonical and changes with policy,
 * and that every module-load invariant rejects the malformed blueprint it
 * exists to catch.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import {
  DISCOVERY_AREA_KEYS,
  DISCOVERY_SECTION_KEYS,
  legacyInferredCoverage,
} from "@aivo/aivo-intelligence-contracts";
import { discoveryBundleCoverageSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { GRADE_WINDOW } from "../src/services/baseline-bank-readiness.js";
import {
  DISCOVERY_COVERAGE_BLUEPRINT_V1,
  DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH,
  DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
  DISCOVERY_V1_PROVISIONAL_POLICY,
  assertCoverageBlueprint,
  blueprintSection,
  coverageBlueprintHash,
  coverageItemsNeeded,
  sectionForBankSubject,
  type DiscoveryCoverageBlueprint,
} from "../src/services/discovery-coverage-blueprint.js";

const bp = DISCOVERY_COVERAGE_BLUEPRINT_V1;

function readBankJson(): { items: Array<{ subject: string }> } {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return JSON.parse(readFileSync(path.resolve(here, "../../../packages/item-bank/data/assessment-bank-v2.json"), "utf8"));
}

/** A mutable deep copy to break. */
function copy(): { version: string; gradeWindow: number; sections: any[] } {
  return JSON.parse(JSON.stringify(bp));
}

test("v1 is exactly the contract §6 table", () => {
  assert.equal(bp.version, "discovery-coverage/1");
  assert.equal(DISCOVERY_COVERAGE_BLUEPRINT_VERSION, "discovery-coverage/1");
  // The window is the existing readiness GRADE_WINDOW (±3), reused — not a new policy value.
  assert.equal(bp.gradeWindow, 3);
  assert.equal(bp.gradeWindow, GRADE_WINDOW);
  const table = bp.sections.map((s) => ({
    key: s.key,
    area: s.area,
    subdomain: s.subdomain ?? null,
    subjects: [...s.subjects],
    measure: s.measure,
    learnerTasks: s.learnerTasks,
    minItems: s.minItems,
    maxItems: s.maxItems,
    prerequisiteDepth: s.prerequisiteDepth,
    gatesStart: s.gatesStart,
  }));
  assert.deepEqual(table, [
    { key: "math", area: "math", subdomain: null, subjects: ["math"], measure: "academic_irt", learnerTasks: true, minItems: 4, maxItems: 8, prerequisiteDepth: 4, gatesStart: true },
    { key: "ela.reading", area: "ela", subdomain: "reading", subjects: ["reading"], measure: "academic_irt", learnerTasks: true, minItems: 4, maxItems: 8, prerequisiteDepth: 4, gatesStart: true },
    { key: "ela.writing", area: "ela", subdomain: "writing", subjects: ["writing"], measure: "academic_irt", learnerTasks: true, minItems: 4, maxItems: 6, prerequisiteDepth: 4, gatesStart: false },
    { key: "sel", area: "sel", subdomain: null, subjects: ["social"], measure: "sel_task", learnerTasks: true, minItems: 4, maxItems: null, prerequisiteDepth: 0, gatesStart: false },
    { key: "speech", area: "speech", subdomain: null, subjects: ["speech"], measure: "communication_measure", learnerTasks: false, minItems: 0, maxItems: 0, prerequisiteDepth: 0, gatesStart: false },
  ]);
  // Academic floors are the engine's subject-estimate minimum, not a new number.
  assert.equal(blueprintSection(bp, "math").minItems, SUBJECT_THETA_MIN_ITEMS);
  assert.deepEqual(blueprintSection(bp, "speech").externalEvidence, {
    evidenceTypes: ["therapist_assessment"],
    discipline: "speech",
  });
  // Every new constant is listed as provisional pending §9 Q4 sign-off.
  assert.deepEqual(DISCOVERY_V1_PROVISIONAL_POLICY.constants, {
    DISCOVERY_V1_MATH_ITEM_CAP: 8,
    DISCOVERY_V1_READING_ITEM_CAP: 8,
    DISCOVERY_V1_WRITING_ITEM_CAP: 6,
    DISCOVERY_V1_SEL_MIN_TASKS: 4,
    DISCOVERY_V1_PREREQUISITE_DEPTH: 4,
  });
  assert.match(DISCOVERY_V1_PROVISIONAL_POLICY.signOff, /§9 Q4/);
});

test("exactly the four contract areas; ELA holds reading + writing; every contract section once", () => {
  assert.deepEqual([...new Set(bp.sections.map((s) => s.area))].sort(), [...DISCOVERY_AREA_KEYS].sort());
  assert.deepEqual(
    bp.sections.filter((s) => s.area === "ela").map((s) => s.subdomain),
    ["reading", "writing"],
  );
  assert.deepEqual(bp.sections.map((s) => s.key).sort(), [...DISCOVERY_SECTION_KEYS].sort());
  assert.ok(Object.isFrozen(bp) && Object.isFrozen(bp.sections) && Object.isFrozen(bp.sections[0]));
});

test("sectionForBankSubject: the contracts' resolution — science / social studies land nowhere", () => {
  const cases: Array<[string, string | null]> = [
    ["math", "math"],
    ["Mathematics", "math"],
    ["reading", "ela.reading"],
    ["writing", "ela.writing"],
    // The ELA umbrella is the historical READING key (never writing).
    ["ela", "ela.reading"],
    ["English Language Arts", "ela.reading"],
    ["sel", "sel"],
    ["SEL", "sel"],
    ["social", "sel"],
    ["social-emotional learning", "sel"],
    ["speech", "speech"],
    ["Speech & Language Therapy", "speech"],
    ["science", null],
    ["social_studies", null],
    ["social-studies", null],
    ["Social Studies", null],
    ["history", null],
    ["life_skills", null],
    ["", null],
    ["not a subject", null],
  ];
  for (const [subject, section] of cases) {
    assert.equal(sectionForBankSubject(subject), section, `subject ${JSON.stringify(subject)}`);
  }
  assert.equal(sectionForBankSubject(null), null);
  assert.equal(sectionForBankSubject(undefined), null);
});

test("every v2 bank subject classifies: math/reading/writing/sel map to a section, science + social studies to none", () => {
  const bank = readBankJson();
  const bySection: Record<string, Set<string>> = {};
  for (const it of bank.items) {
    const key = sectionForBankSubject(it.subject) ?? "(excluded)";
    (bySection[key] ??= new Set()).add(it.subject);
  }
  assert.deepEqual(
    Object.fromEntries(Object.entries(bySection).map(([k, v]) => [k, [...v].sort()])),
    {
      math: ["math"],
      "ela.reading": ["reading"],
      "ela.writing": ["writing"],
      sel: ["sel"],
      "(excluded)": ["science", "social_studies"],
    },
  );
});

test("coverageBlueprintHash: canonical sha256, key-order independent, moves with any policy change", () => {
  assert.match(DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH, /^sha256:[0-9a-f]{64}$/);
  assert.equal(coverageBlueprintHash(bp), DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH);
  // Same content, keys in a different order → same hash.
  const reordered = {
    sections: bp.sections.map((s) => Object.fromEntries(Object.entries(s).reverse())),
    gradeWindow: bp.gradeWindow,
    version: bp.version,
  } as unknown as DiscoveryCoverageBlueprint;
  assert.equal(coverageBlueprintHash(reordered), DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH);
  // A changed cap is a different blueprint.
  const capped = copy();
  capped.sections[0].maxItems = 9;
  assert.notEqual(coverageBlueprintHash(capped as DiscoveryCoverageBlueprint), DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH);
  // So is a changed grade window: it moves in-window availability, the near
  // pool and the SEL tasks, so the hash must commit to it.
  const widened = copy();
  widened.gradeWindow = 4;
  assert.notEqual(coverageBlueprintHash(widened as DiscoveryCoverageBlueprint), DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH);
});

test("coverageItemsNeeded feeds the contracts' legacy rule and yields a schema-valid record", () => {
  const needed = coverageItemsNeeded(bp);
  assert.deepEqual(needed, { math: 4, "ela.reading": 4, "ela.writing": 4, speech: 0, sel: 4 });
  const legacy = legacyInferredCoverage(["math", "reading", "social"], {
    bundleId: "11111111-1111-4111-8111-111111111111",
    coverageBlueprintVersion: bp.version,
    coverageBlueprintHash: DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH,
    status: "complete",
    resumable: false,
    breaksTaken: 0,
    evaluatedAt: "2026-09-25T00:00:00.000Z",
    itemsNeeded: needed,
  });
  assert.ok(discoveryBundleCoverageSchema.safeParse(legacy).success);
  assert.equal(legacy.areas[1].itemsNeeded, 8, "ELA needs reading + writing minimums (summed, never averaged)");
});

test("the module-load invariants reject each malformed blueprint", () => {
  assert.doesNotThrow(() => assertCoverageBlueprint(bp));
  const broken: Array<[string, (b: ReturnType<typeof copy>) => void, RegExp]> = [
    ["no version", (b) => (b.version = ""), /version is required/],
    ["a fifth section", (b) => b.sections.push({ ...b.sections[0], key: "science", area: "science", subjects: ["science"] }), /sections must be exactly/],
    ["a missing area", (b) => (b.sections = b.sections.filter((s) => s.area !== "speech")), /sections must be exactly/],
    ["duplicate key", (b) => (b.sections[1].key = "math"), /duplicate section keys/],
    [
      "ELA without writing",
      (b) => {
        const w = b.sections.find((s) => s.key === "ela.writing");
        w.area = "math";
        delete w.subdomain;
      },
      /ELA must hold exactly/,
    ],
    ["subdomain outside ELA", (b) => (b.sections[0].subdomain = "reading"), /only ELA sections carry a subdomain/],
    // Only the duplicate-owner check can catch this one ("math" resolves to math).
    ["a subject listed twice", (b) => b.sections[0].subjects.push("math"), /subject "math" is in two sections \(math, math\)/],
    ["another area's subject in math", (b) => b.sections[0].subjects.push("reading"), /math: subject "reading" does not resolve/],
    ["no grade window", (b) => delete (b as any).gradeWindow, /gradeWindow must be a non-negative integer/],
    ["negative grade window", (b) => (b.gradeWindow = -1), /gradeWindow must be a non-negative integer/],
    ["social studies as SEL", (b) => (b.sections.find((s) => s.key === "sel").subjects = ["social-studies"]), /does not resolve/],
    ["science smuggled into math", (b) => b.sections[0].subjects.push("science"), /does not resolve/],
    ["SEL scored as academic IRT", (b) => (b.sections.find((s) => s.key === "sel").measure = "academic_irt"), /only math\/ELA sections/],
    ["SEL prerequisite ladder", (b) => (b.sections.find((s) => s.key === "sel").prerequisiteDepth = 2), /academic only/],
    ["cap below floor", (b) => (b.sections[0].maxItems = 3), /maxItems is below minItems/],
    ["learner section with no floor", (b) => (b.sections[0].minItems = 0), /needs a minimum/],
  ];
  for (const [name, mutate, message] of broken) {
    const b = copy();
    mutate(b);
    assert.throws(() => assertCoverageBlueprint(b as DiscoveryCoverageBlueprint), message, name);
  }
});
