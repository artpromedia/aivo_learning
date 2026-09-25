/**
 * evaluateDiscoveryCoverage — the §4 / §6 rules, exhaustively.
 *
 * The sufficiency rule is injected (the bundle wiring passes @aivo/scoring
 * `assessEvidenceSufficiency`). These tests inject `contractSufficiency`, a
 * TEST-ONLY transcription of that rule (contract §4, evidence-sufficiency/1,
 * reusing the engine's SUBJECT_THETA_MIN_ITEMS and SE_STOP) written against
 * the same contracts `SubjectMeasurement` field names it reads
 * (`independentCount`, `standardError`, a non-"estimated" basis is never
 * more than insufficient), so the real function plugs into the seam
 * unchanged. Every case proves the evaluator's own layer: workflow states,
 * the "closed academic section = its sufficiency level" rule, SEL / Speech
 * evidence rules, the ELA roll-up, and that skips / barriers / supported
 * answers are never independent. Every result is validated against the
 * contracts' Zod schema.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import type { DiscoveryBundleCoverage, DiscoverySectionKey } from "@aivo/aivo-intelligence-contracts";
import { discoveryBundleCoverageSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { assessSnapshotCoverage, type SnapshotCoverageReport } from "../src/services/baseline-bank-readiness.js";
import { makeSnapshot, type ScoredBankItem } from "../src/services/baseline-bank.js";
import {
  DISCOVERY_COVERAGE_BLUEPRINT_V1,
  DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH,
} from "../src/services/discovery-coverage-blueprint.js";
import {
  evaluateDiscoveryCoverage,
  type AcademicSectionMeasurement,
  type AssessEvidenceSufficiency,
  type DiscoverySectionEvidence,
  type DiscoverySectionServing,
  type EvaluateDiscoveryCoverageInput,
  type EvidenceSufficiencyInput,
} from "../src/services/discovery-coverage-evaluator.js";

const BP = DISCOVERY_COVERAGE_BLUEPRINT_V1;

/**
 * TEST-ONLY: the @aivo/scoring evidence-sufficiency/1 rule (contract §4),
 * over exactly the fields its `SufficiencyEvidence` picks from the contracts'
 * `SubjectMeasurement`.
 */
/** The engine's SE_STOP (module-private in @aivo/adaptive-baseline). */
const SE_STOP = 0.5;
const contractSufficiency: AssessEvidenceSufficiency = (e) => {
  const version = "evidence-sufficiency/1";
  const n = Number.isFinite(e.independentCount) ? Math.max(0, e.independentCount) : 0;
  if (e.basis === "prior_only" || n === 0) return { level: "not_assessed", reasons: ["no_independent_evidence"], version };
  if (e.basis !== "estimated" || n < SUBJECT_THETA_MIN_ITEMS) return { level: "insufficient", reasons: ["below_min_items"], version };
  const reasons: string[] = [];
  if (e.standardError === null || !Number.isFinite(e.standardError)) reasons.push("no_standard_error");
  else if (e.standardError > SE_STOP) reasons.push("se_above_stop");
  if (e.floorBound) reasons.push("floor_bound");
  if (e.ceilingBound) reasons.push("ceiling_bound");
  if (!e.converged) reasons.push("not_converged");
  if (!(e.distinctSkills >= 2)) reasons.push("few_distinct_skills");
  return reasons.length > 0 ? { level: "provisional", reasons, version } : { level: "sufficient", reasons, version };
};

/* ------------------------------- fixtures ------------------------------- */

function item(id: string, subject: string, grade: string, role: ScoredBankItem["role"]): ScoredBankItem {
  return {
    baseline: { id, skillId: `${subject}.x`, difficulty: 0, modalities: ["visual"], lightReading: false, subjectId: subject, gradeBand: grade },
    prompt: id,
    choices: [
      { id: "a", label: "1" },
      { id: "b", label: "2" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
    role,
  };
}

/** A Grade-7 discovery snapshot: math/reading/writing near + ladder, SEL tasks (unless `noSel`). */
function snapshotReport(opts: { noSel?: boolean; noWriting?: boolean; noMath?: boolean } = {}): SnapshotCoverageReport {
  const items: ScoredBankItem[] = [];
  const subjects = [...(opts.noMath ? [] : ["math"]), "reading", ...(opts.noWriting ? [] : ["writing"])];
  for (const s of subjects) {
    ["7", "7", "7", "6", "6", "6"].forEach((g, i) => items.push(item(`${s}-n${i}`, s, g, "near")));
    ["6", "5", "4", "3"].forEach((g) => items.push(item(`${s}-p${g}`, s, g, "prerequisite_probe")));
  }
  if (!opts.noSel) ["6", "6", "5", "5", "4", "4"].forEach((g, i) => items.push(item(`sel-${i}`, "sel", g, "sel_task")));
  return assessSnapshotCoverage(makeSnapshot({ bankId: "baseline-core", bankVersion: "v2.0.0", items }), BP, {
    gradeBand: "7",
  });
}

const independent = (n: number): DiscoverySectionServing[] => Array.from({ length: n }, () => ({}));
const skipped = (n: number): DiscoverySectionServing[] => Array.from({ length: n }, () => ({ skipped: true }));
const barrier = (n: number): DiscoverySectionServing[] =>
  Array.from({ length: n }, () => ({ skipped: true, accessBarrier: true }));
const supported = (n: number): DiscoverySectionServing[] => Array.from({ length: n }, () => ({ supported: true }));

const precise: AcademicSectionMeasurement = {
  basis: "estimated",
  standardError: 0.42,
  converged: true,
  floorBound: false,
  ceilingBound: false,
  distinctSkills: 3,
};

function closed(key: DiscoverySectionKey, servings: DiscoverySectionServing[], extra: Partial<DiscoverySectionEvidence> = {}): DiscoverySectionEvidence {
  return { key, status: "closed", closedReason: "placement_stable", servings, measurement: precise, ...extra };
}

function run(overrides: Partial<EvaluateDiscoveryCoverageInput> = {}): DiscoveryBundleCoverage {
  const input: EvaluateDiscoveryCoverageInput = {
    bp: BP,
    bundle: { bundleId: "0b7a8f0e-5d1c-4f55-9d41-7e8f7a1c2b3d", breaksTaken: 1, paused: false, evaluatedAt: "2026-09-25T12:00:00.000Z" },
    snapshotReport: snapshotReport(),
    sections: [],
    barriers: [],
    externalEvidence: [],
    adultObservations: [],
    finalized: false,
    assessSufficiency: contractSufficiency,
    ...overrides,
  };
  const out = evaluateDiscoveryCoverage(input);
  const parsed = discoveryBundleCoverageSchema.safeParse(out);
  assert.ok(parsed.success, `contract schema: ${parsed.success ? "" : JSON.stringify(parsed.error.issues)}`);
  return out;
}

const area = (c: DiscoveryBundleCoverage, key: string) => c.areas.find((a) => a.key === key)!;
const sub = (c: DiscoveryBundleCoverage, key: "reading" | "writing") => area(c, "ela").subdomains!.find((s) => s.key === key)!;
const stateOf = (c: DiscoveryBundleCoverage) => ({
  math: [area(c, "math").state, area(c, "math").reason],
  reading: [sub(c, "reading").state, sub(c, "reading").reason],
  writing: [sub(c, "writing").state, sub(c, "writing").reason],
  ela: [area(c, "ela").state, area(c, "ela").reason],
  speech: [area(c, "speech").state, area(c, "speech").reason],
  sel: [area(c, "sel").state, area(c, "sel").reason],
});

/* --------------------------------- shape -------------------------------- */

test("an untouched bundle: exactly four areas in contract order, typed not-started / unsupported states", () => {
  const c = run();
  assert.deepEqual(c.areas.map((a) => a.key), ["math", "ela", "speech", "sel"]);
  assert.deepEqual(area(c, "ela").subdomains!.map((s) => s.key), ["reading", "writing"]);
  assert.equal(c.coverageBlueprintVersion, "discovery-coverage/1");
  assert.equal(c.coverageBlueprintHash, DISCOVERY_COVERAGE_BLUEPRINT_V1_HASH);
  assert.equal(c.basis, "persisted");
  assert.equal(c.status, "not_started");
  assert.equal(c.resumable, true);
  assert.equal(c.breaksTaken, 1);
  assert.deepEqual(stateOf(c), {
    math: ["not_started", "section_pending"],
    reading: ["not_started", "section_pending"],
    writing: ["not_started", "section_pending"],
    ela: ["not_started", "section_pending"],
    speech: ["unsupported", "no_reviewed_speech_tasks"],
    sel: ["not_started", "section_pending"],
  });
  assert.deepEqual(
    c.areas.map((a) => [a.key, a.itemsNeeded]),
    [
      ["math", 4],
      ["ela", 8],
      ["speech", 0],
      ["sel", 4],
    ],
  );
});

/* ------------------------- academic: §4 truth table --------------------- */

test("closed academic section = its sufficiency level (contract §4 truth table)", () => {
  const cases: Array<[string, DiscoverySectionEvidence, [string, string]]> = [
    ["precise stop, SE 0.42", closed("math", independent(6), { closedReason: "se_below_threshold" }), ["sufficient", "stopped_precise"]],
    ["placement-stable stop, SE 0.42", closed("math", independent(6)), ["sufficient", "stopped_stable"]],
    // THE contract example: placement_stable at SE 0.8 is provisional, never "sufficient".
    ["placement-stable stop, SE 0.8", closed("math", independent(6), { measurement: { ...precise, standardError: 0.8 } }), ["provisional", "stopped_stable"]],
    ["SE unknown", closed("math", independent(6), { measurement: { ...precise, standardError: null } }), ["provisional", "stopped_stable"]],
    ["floor bound", closed("math", independent(6), { measurement: { ...precise, floorBound: true } }), ["provisional", "floor_bound"]],
    ["ceiling bound", closed("math", independent(6), { measurement: { ...precise, ceilingBound: true } }), ["provisional", "ceiling_bound"]],
    ["not converged", closed("math", independent(6), { measurement: { ...precise, converged: false } }), ["provisional", "stopped_stable"]],
    ["one skill", closed("math", independent(6), { measurement: { ...precise, distinctSkills: 1 } }), ["provisional", "stopped_stable"]],
    ["section cap, precise", closed("math", independent(8), { closedReason: "max_items" }), ["sufficient", "stopped_item_cap"]],
    [
      "bank exhausted at 5, SE 0.7",
      closed("math", independent(5), { closedReason: "bank_exhausted", measurement: { ...precise, standardError: 0.7 } }),
      ["provisional", "bank_exhausted"],
    ],
    [
      "skip streak after 3",
      closed("math", [...independent(3), ...skipped(2)], { closedReason: "skip_streak", measurement: { ...precise, basis: "insufficient" } }),
      ["insufficient", "skip_streak"],
    ],
    // not_assessed → insufficient once closed.
    ["closed with nothing answered", closed("math", skipped(2), { closedReason: "skip_streak", measurement: undefined }), ["insufficient", "skip_streak"]],
    [
      "prior-only basis",
      closed("math", independent(4), { measurement: { ...precise, basis: "prior_only" } }),
      ["insufficient", "stopped_stable"],
    ],
    // A non-"estimated" basis is never counted, whatever the answer count (§5.1).
    [
      "insufficient basis despite 5 answers",
      closed("math", independent(5), { closedReason: "bank_exhausted", measurement: { ...precise, basis: "insufficient" } }),
      ["insufficient", "bank_exhausted"],
    ],
  ];
  for (const [name, ev, expected] of cases) {
    const c = run({ sections: [ev] });
    assert.deepEqual([area(c, "math").state, area(c, "math").reason], expected, name);
  }
});

test("a closed academic section without a measurement is never given an invented one", () => {
  const calls: EvidenceSufficiencyInput[] = [];
  const spy: AssessEvidenceSufficiency = (e) => {
    calls.push(e);
    return contractSufficiency(e);
  };
  // Nothing answered independently, nothing measured → not_assessed → insufficient, without consulting the rule.
  const empty = run({
    sections: [closed("math", skipped(2), { closedReason: "skip_streak", measurement: undefined })],
    assessSufficiency: spy,
  });
  assert.deepEqual([area(empty, "math").state, area(empty, "math").reason], ["insufficient", "skip_streak"]);
  assert.equal(area(empty, "math").itemsIndependent, 0);
  assert.equal(calls.length, 0, "no fabricated measurement reaches the sufficiency rule");
  // Independent answers but no measurement: the kernel always records one, so this is a wiring defect — refused.
  for (const n of [1, 4, 6]) {
    assert.throws(
      () => run({ sections: [closed("math", independent(n), { measurement: undefined })], assessSufficiency: spy }),
      new RegExp(`closed section math has ${n} independent answer\\(s\\) but no measurement`),
    );
  }
  assert.equal(calls.length, 0);
});

test("skips, barriers and supported answers are NEVER independent — the evaluator counts, not the caller", () => {
  const seen: EvidenceSufficiencyInput[] = [];
  const spy: AssessEvidenceSufficiency = (e) => {
    seen.push(e);
    return contractSufficiency(e);
  };
  const servings = [...independent(3), ...skipped(4), ...supported(5), { skipped: true }, { supported: true, skipped: true }];
  // The wiring may hand over the persisted SubjectMeasurement record as-is,
  // including its own counts: the evaluator's count still wins.
  const record = { ...precise, independentCount: 14, supportedCount: 5, theta: 1.2 };
  const c = run({ sections: [closed("math", servings, { closedReason: "max_items", measurement: record })], assessSufficiency: spy });
  assert.equal(area(c, "math").itemsIndependent, 3);
  // Exactly the SubjectMeasurement fields @aivo/scoring's SufficiencyEvidence reads, nothing else.
  assert.deepEqual(seen[0], { ...precise, independentCount: 3 }, "the sufficiency rule sees only independent items");
  assert.deepEqual([area(c, "math").state, area(c, "math").reason], ["insufficient", "stopped_item_cap"]);
  // Twelve supported successes still cannot make a section sufficient.
  const helped = run({ sections: [closed("math", supported(12), { closedReason: "max_items" })] });
  assert.equal(area(helped, "math").itemsIndependent, 0);
  assert.equal(area(helped, "math").state, "insufficient");
});

test("barriers: below the minimum a closed section is INACCESSIBLE (never low ability); with enough evidence sufficiency applies", () => {
  const viaServing = run({ sections: [closed("math", [...independent(2), ...barrier(2)], { closedReason: "skip_streak" })] });
  assert.deepEqual([area(viaServing, "math").state, area(viaServing, "math").reason], ["inaccessible", "access_barrier"]);
  // A barrier event recorded against the section (no barrier serving) counts too.
  const viaEvent = run({
    sections: [closed("ela.reading", independent(1), { closedReason: "bank_exhausted" })],
    barriers: [{ section: "ela.reading", barrierKind: "device-failure" }],
  });
  assert.deepEqual([sub(viaEvent, "reading").state, sub(viaEvent, "reading").reason], ["inaccessible", "access_barrier"]);
  // A barrier elsewhere does not touch this section.
  const elsewhere = run({
    sections: [closed("math", independent(1), { closedReason: "bank_exhausted" })],
    barriers: [{ section: "ela.reading", barrierKind: "fatigue" }],
  });
  assert.equal(area(elsewhere, "math").state, "insufficient");
  // Enough independent evidence despite a barrier → the sufficiency level.
  const enough = run({ sections: [closed("math", [...independent(6), ...barrier(1)])] });
  assert.deepEqual([area(enough, "math").state, area(enough, "math").reason], ["sufficient", "stopped_stable"]);
});

test("workflow states: active, paused (below / at minimum), deferred, unsupported by the snapshot", () => {
  const c = run({
    sections: [
      { key: "math", status: "active", servings: independent(2) },
      { key: "ela.reading", status: "paused", servings: independent(2) },
      { key: "ela.writing", status: "paused", servings: independent(5) },
    ],
  });
  assert.deepEqual(stateOf(c).math, ["assessing", "section_active"]);
  assert.deepEqual(stateOf(c).reading, ["assessing", "paused_below_minimum"]);
  assert.deepEqual(stateOf(c).writing, ["assessing", "section_active"]);
  assert.deepEqual(stateOf(c).ela, ["assessing", "paused_below_minimum"]);
  assert.equal(c.status, "in_progress");

  const deferred = run({ sections: [{ key: "ela.writing", status: "deferred", servings: [] }] });
  assert.deepEqual(stateOf(deferred).writing, ["deferred", "deferred_by_adult"]);

  // No writing items in the selected snapshot → writing is unsupported, visibly.
  const noWriting = run({ snapshotReport: snapshotReport({ noWriting: true }) });
  assert.deepEqual(stateOf(noWriting).writing, ["unsupported", "no_items_for_grade"]);
});

test("an academic section the snapshot holds no item for stays UNSUPPORTED once closed or finalized — never a learner deficit", () => {
  const noWriting = snapshotReport({ noWriting: true });
  const noMath = snapshotReport({ noMath: true });
  const emptyClose = (key: DiscoverySectionKey): DiscoverySectionEvidence => ({
    key,
    status: "closed",
    closedReason: "bank_exhausted",
    servings: [],
  });
  // Pending, closed empty, active-then-finalized, and closed empty with a
  // barrier recorded against it: the same explicit state (§1.6, §6) in every case.
  assert.deepEqual(stateOf(run({ snapshotReport: noWriting, finalized: true })).writing, ["unsupported", "no_items_for_grade"]);
  assert.deepEqual(stateOf(run({ snapshotReport: noWriting, sections: [emptyClose("ela.writing")] })).writing, [
    "unsupported",
    "no_items_for_grade",
  ]);
  assert.deepEqual(
    stateOf(run({ snapshotReport: noWriting, finalized: true, sections: [{ key: "ela.writing", status: "active", servings: [] }] })).writing,
    ["unsupported", "no_items_for_grade"],
  );
  assert.deepEqual(
    stateOf(
      run({
        snapshotReport: noWriting,
        sections: [emptyClose("ela.writing")],
        barriers: [{ section: "ela.writing", barrierKind: "device-failure" }],
      }),
    ).writing,
    ["unsupported", "no_items_for_grade"],
  );
  assert.deepEqual(stateOf(run({ snapshotReport: noMath, sections: [emptyClose("math")] })).math, [
    "unsupported",
    "no_items_for_grade",
  ]);
  // ELA shows the unsupported writing, not an "insufficient" one, beside a sufficient reading.
  const ela = run({ snapshotReport: noWriting, sections: [closed("ela.reading", independent(6)), emptyClose("ela.writing")] });
  assert.deepEqual(stateOf(ela).ela, ["unsupported", "no_items_for_grade"]);
  // With items in the snapshot, closing empty is an honest insufficient (not unsupported).
  assert.deepEqual(stateOf(run({ sections: [emptyClose("ela.writing")] })).writing, ["insufficient", "bank_exhausted"]);
  assert.deepEqual(stateOf(run({ finalized: true, sections: [{ key: "math", status: "active", servings: [] }] })).math, [
    "insufficient",
    "finalized_early",
  ]);
});

test("a precise Math result never marks unfinished ELA, Speech or SEL sufficient", () => {
  const c = run({ sections: [closed("math", independent(8), { closedReason: "se_below_threshold" })] });
  assert.deepEqual(stateOf(c), {
    math: ["sufficient", "stopped_precise"],
    reading: ["not_started", "section_pending"],
    writing: ["not_started", "section_pending"],
    ela: ["not_started", "section_pending"],
    speech: ["unsupported", "no_reviewed_speech_tasks"],
    sel: ["not_started", "section_pending"],
  });
});

test("ELA roll-up is never an average: both counted → sufficient only if both are; else the precedence rule", () => {
  const both = run({ sections: [closed("ela.reading", independent(6)), closed("ela.writing", independent(6))] });
  assert.deepEqual(stateOf(both).ela, ["sufficient", "stopped_stable"]);
  assert.equal(area(both, "ela").itemsIndependent, 12);
  assert.equal(area(both, "ela").itemsNeeded, 8);

  const oneProvisional = run({
    sections: [closed("ela.reading", independent(6)), closed("ela.writing", independent(6), { measurement: { ...precise, standardError: 0.9 } })],
  });
  assert.deepEqual(stateOf(oneProvisional).ela, ["provisional", "stopped_stable"]);

  // Reading sufficient, writing never started → ELA is NOT counted.
  const readingOnly = run({ sections: [closed("ela.reading", independent(6))] });
  assert.deepEqual(stateOf(readingOnly).ela, ["not_started", "section_pending"]);
  // Reading sufficient, writing unsupported by the bank → ELA unsupported (visible), not "sufficient".
  const writingUnsupported = run({
    snapshotReport: snapshotReport({ noWriting: true }),
    sections: [closed("ela.reading", independent(6))],
  });
  assert.deepEqual(stateOf(writingUnsupported).ela, ["unsupported", "no_items_for_grade"]);
});

/* --------------------------------- finalize ------------------------------ */

test("finalizing an unfinished bundle: open sections close as finalized_early; coverage shows the truth", () => {
  const c = run({
    finalized: true,
    sections: [
      { key: "math", status: "active", servings: independent(2), measurement: { ...precise, basis: "insufficient" } },
      { key: "ela.reading", status: "paused", servings: independent(7), measurement: precise },
    ],
  });
  assert.equal(c.status, "complete");
  assert.equal(c.resumable, false);
  assert.deepEqual(stateOf(c).math, ["insufficient", "finalized_early"]);
  // Enough evidence gathered before finalize → its sufficiency level stands.
  assert.deepEqual(stateOf(c).reading, ["sufficient", "finalized_early"]);
  assert.deepEqual(stateOf(c).writing, ["not_started", "finalized_early"]);
  assert.deepEqual(stateOf(c).sel, ["not_started", "finalized_early"]);
  for (const a of c.areas) assert.notEqual(a.state, "assessing", `${a.key} cannot still be assessing after finalize`);
});

test("bundle status: not_started → in_progress → paused → complete", () => {
  assert.equal(run().status, "not_started");
  assert.equal(run({ sections: [{ key: "math", status: "active", servings: [] }] }).status, "in_progress");
  const paused = run({
    bundle: { bundleId: "0b7a8f0e-5d1c-4f55-9d41-7e8f7a1c2b3d", breaksTaken: 2, paused: true, pausedAfterSection: 1, evaluatedAt: "2026-09-25T12:00:00.000Z" },
    sections: [closed("math", independent(6))],
  });
  assert.equal(paused.status, "paused");
  assert.equal(paused.pausedAfterSection, 1);
  assert.equal(paused.resumable, true);
  assert.equal(run({ finalized: true }).status, "complete");
});

/* ----------------------------------- SEL --------------------------------- */

test("SEL (§6): unscored learner tasks alone are at most provisional; + governed adult observation → sufficient", () => {
  const obs = (governed = true) => [{ area: "sel" as const, role: "caregiver" as const, governed, observedAt: "2026-09-20T00:00:00.000Z" }];
  const sel = (sections: DiscoverySectionEvidence[], adultObservations = [] as ReturnType<typeof obs>, extra: Partial<EvaluateDiscoveryCoverageInput> = {}) =>
    stateOf(run({ sections, adultObservations, ...extra })).sel;
  const closedSel = (servings: DiscoverySectionServing[]): DiscoverySectionEvidence => ({
    key: "sel",
    status: "closed",
    closedReason: "bank_exhausted",
    servings,
  });

  assert.deepEqual(sel([closedSel(independent(6))]), ["provisional", "learner_tasks_only"]);
  assert.deepEqual(sel([closedSel(independent(6))], obs()), ["sufficient", "learner_and_adult_evidence"]);
  assert.deepEqual(sel([closedSel(independent(2))], obs()), ["provisional", "learner_and_adult_evidence"]);
  assert.deepEqual(sel([closedSel(independent(2))]), ["insufficient", "bank_exhausted"]);
  assert.deepEqual(sel([], obs()), ["provisional", "adult_observation_only"]);
  // An ungoverned observation is not evidence.
  assert.deepEqual(sel([closedSel(independent(6))], obs(false)), ["provisional", "learner_tasks_only"]);
  assert.deepEqual(sel([], obs(false)), ["not_started", "section_pending"]);
  // Skipped / barrier / supported SEL servings are not task responses.
  assert.deepEqual(sel([closedSel([...independent(3), ...skipped(3), ...supported(3)])]), ["insufficient", "bank_exhausted"]);
  assert.deepEqual(sel([closedSel([...independent(1), ...barrier(2)])]), ["inaccessible", "access_barrier"]);
  // No in-window SEL items and no observations → unsupported; an observation still counts.
  const noSel = snapshotReport({ noSel: true });
  assert.deepEqual(sel([], [], { snapshotReport: noSel }), ["unsupported", "no_age_appropriate_sel_tasks"]);
  assert.deepEqual(sel([], obs(), { snapshotReport: noSel }), ["provisional", "adult_observation_only"]);
  // ...whether the section is pending or was CLOSED empty (e.g. Grade 11: the bank has no in-window SEL task) —
  // never an "insufficient" learner result for tasks that did not exist.
  assert.deepEqual(sel([closedSel([])], [], { snapshotReport: noSel }), ["unsupported", "no_age_appropriate_sel_tasks"]);
  assert.deepEqual(
    sel([closedSel([])], [], { snapshotReport: noSel, barriers: [{ section: "sel", barrierKind: "fatigue" }] }),
    ["unsupported", "no_age_appropriate_sel_tasks"],
  );
  assert.deepEqual(
    sel([{ key: "sel", status: "active", servings: [] }], [], { snapshotReport: noSel, finalized: true }),
    ["unsupported", "no_age_appropriate_sel_tasks"],
  );
  assert.deepEqual(sel([closedSel([])], obs(), { snapshotReport: noSel }), ["provisional", "adult_observation_only"]);
  // With tasks in the snapshot, closing empty is an honest insufficient (not unsupported).
  assert.deepEqual(sel([closedSel([])]), ["insufficient", "bank_exhausted"]);
  // Workflow states.
  assert.deepEqual(sel([{ key: "sel", status: "active", servings: independent(2) }]), ["assessing", "section_active"]);
  assert.deepEqual(sel([{ key: "sel", status: "deferred", servings: [] }]), ["deferred", "deferred_by_adult"]);
  assert.deepEqual(sel([{ key: "sel", status: "deferred", servings: [] }], obs()), ["provisional", "adult_observation_only"]);
  // Tasks responded are counted, never scored.
  const c = run({ sections: [closedSel(independent(5))] });
  assert.equal(area(c, "sel").itemsIndependent, 5);
  assert.equal(area(c, "sel").itemsNeeded, 4);
});

/* ---------------------------------- Speech -------------------------------- */

test("Speech (§6): governed external evidence per its record; pending requirement → deferred; else unsupported", () => {
  const speech = (externalEvidence: EvaluateDiscoveryCoverageInput["externalEvidence"], sections: DiscoverySectionEvidence[] = []) =>
    stateOf(run({ externalEvidence, sections })).speech;
  assert.deepEqual(speech([]), ["unsupported", "no_reviewed_speech_tasks"]);
  assert.deepEqual(speech([{ area: "speech", status: "pending_requirement" }]), ["deferred", "awaiting_external_evidence"]);
  assert.deepEqual(speech([{ area: "speech", status: "governed", sufficiency: "provisional" }]), ["provisional", "external_evidence_governed"]);
  assert.deepEqual(
    speech([
      { area: "speech", status: "governed", sufficiency: "provisional" },
      { area: "speech", status: "governed", sufficiency: "sufficient" },
    ]),
    ["sufficient", "external_evidence_governed"],
  );
  assert.deepEqual(
    speech([{ area: "speech", status: "pending_requirement" }, { area: "speech", status: "governed", sufficiency: "provisional" }]),
    ["provisional", "external_evidence_governed"],
  );
  assert.deepEqual(speech([], [{ key: "speech", status: "deferred", servings: [] }]), ["deferred", "deferred_by_adult"]);
  // No learner tasks exist: a Speech serving means reading items were relabelled — refused.
  assert.throws(() => run({ sections: [{ key: "speech", status: "closed", closedReason: "max_items", servings: independent(6) }] }), /governed external evidence only/);
  assert.equal(area(run(), "speech").itemsNeeded, 0);
});

/* ------------------------------- refusals -------------------------------- */

test("inputs that would make the result a lie are refused", () => {
  // A snapshot judged against a different blueprint.
  const report = snapshotReport();
  assert.throws(() => run({ snapshotReport: { ...report, blueprintHash: `sha256:${"0".repeat(64)}` } }), /judged against/);
  // Science / social studies are not sections.
  assert.throws(
    () => run({ sections: [{ key: "science" as DiscoverySectionKey, status: "closed", closedReason: "max_items", servings: independent(6) }] }),
    /"science" is not a Discovery section/,
  );
  assert.throws(() => run({ sections: [closed("math", independent(6)), closed("math", independent(6))] }), /given twice/);
  assert.throws(() => run({ sections: [{ key: "math", status: "closed", servings: independent(6) }] }), /closed without a closedReason/);
});

test("pure: the same input evaluates to the same record (no clock, no randomness)", () => {
  const sections = [closed("math", independent(6)), closed("ela.reading", independent(5), { measurement: { ...precise, standardError: 0.6 } })];
  assert.deepEqual(run({ sections }), run({ sections }));
});
