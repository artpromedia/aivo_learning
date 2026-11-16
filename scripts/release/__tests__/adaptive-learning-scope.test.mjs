/**
 * K12-7 adaptive learning release scope: the matrix can never claim more than
 * the evidence. Pure-core tests with planted overclaims, plus (when the
 * generated inputs are present) the tracked matrix itself.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  FORBIDDEN_ROW_FIELDS, REASON, ROW_STATUS, SOURCE_SCHEMA,
  claimDecisions, computeRow, profileToLevel, resolveObjectives, summarize, validateSource,
} from "../adaptive-learning-scope-core.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const CANDIDATE = "a".repeat(40);
const OTHER = "b".repeat(40);

/** One work-order row (the shape scripts/curriculum/k12-7-objective-work-order.mjs emits). */
function objective(id, over = {}) {
  const complete = over.classification ? over.classification === "complete" : true;
  return {
    id, subject: "math", grade: "1", gradeGroup: "K-2", subDomain: "number", tutor: "nova",
    authority: { jurisdiction: "US", framework: "CCSS-M", edition: "CCSS-M (2010)", code: id, url: null },
    skills: [{ id: `skill.${id}`, grade: "1", graph: "ccss-math-1-8", graphVersion: "1.0.0", graphStatus: "reviewed", prerequisites: [], entryPoint: true }],
    serving: { packs: complete ? [{ id: "math-1-fall-2026", version: "2.1.0", contentDigest: "d".repeat(64), gradeLabel: "1", exactGrade: true, skillId: `skill.${id}`, levels: ["STANDARD", "SUPPORTED"] }] : [], templates: [] },
    evidence: { kind: "item", bank: "assessment-bank-v3", statements: 2, slotsComplete: true, missingSlots: 0, acceptedForImport: 0 },
    loop: { phasesPresent: [], missingPhases: [], levelsBound: complete ? ["STANDARD", "SUPPORTED"] : [], declaredLevelsNotBound: [], responseModes: [], activityTypes: [] },
    review: { graphServable: true, packs: complete ? [{ id: "math-1-fall-2026", reviewOfRecord: { kind: "owner_attested", date: "2026-11-16" } }] : [], draftPhases: [] },
    classification: "complete", structuralComplete: complete, remaining: !complete, missing: [], owner: "curriculum-math",
    ...over,
  };
}

function sequence(over = {}) {
  return {
    id: "seq.g1.math.ladder", title: "Grade 1 numeracy ladder", owner: "curriculum-math", subject: "math",
    enrolled: { grades: ["1"] },
    objectives: ["o1", "o2"],
    entrypoints: [{ product: "family", role: "learner", route: "tutor_agent_plan" }],
    profiles: ["functioning:standard", "functioning:supported"],
    platforms: ["web"], connectivity: ["online"],
    measurement: { kind: "frozen_bank" },
    links: { rights: "rights:ok", journey: "journey.family-learning" },
    provisionalMode: { mode: "supported_practice", evidence: [{ class: "ci-real-db", path: "tests/ok.test.ts" }], deferred: ["placement interpretation: on-grade start, no frozen-bank evidence"] },
    ...over,
  };
}

const ctx = (over = {}) => ({
  rights: new Map([["rights:ok", { status: "cleared" }], ["rights:partial", { status: "partial" }]]),
  fileExists: (p) => p !== "tests/missing.test.ts",
  candidateSha: null,
  measuredEnforce: () => "S",
  routeState: () => ({ enabled: true, detail: "" }),
  ...over,
});

describe("status is computed from evidence", () => {
  test("a row with every objective complete and a declared, evidenced practice mode is provisionally usable — and never more in a static run", () => {
    const row = computeRow({ ...sequence(), kind: "sequence" }, [objective("o1"), objective("o2")], ctx());
    assert.equal(row.status, ROW_STATUS.PROVISIONALLY_USABLE);
    assert.deepEqual(row.reasons.toAuthored, []);
    assert.deepEqual(row.reasons.toProvisionallyUsable, []);
    const codes = row.reasons.toQualified.map((r) => r.code);
    assert.ok(codes.includes(REASON.JOURNEY_NOT_EXECUTED), "a static evaluation never satisfies a journey");
    assert.ok(codes.includes(REASON.MEASUREMENT_NOT_ACCEPTED), "no v3 item is accepted for import");
    assert.equal(row.counts.executedQualifyingJourneys, 0);
  });

  test("one objective without a reviewed loop keeps the whole row at mapped", () => {
    const row = computeRow({ ...sequence(), kind: "sequence" }, [objective("o1"), objective("o2", { classification: "mapping_only" })], ctx());
    assert.equal(row.status, ROW_STATUS.MAPPED);
    assert.equal(row.counts.reviewedPlannerComplete, 1);
    assert.ok(row.reasons.toAuthored.some((r) => r.code === REASON.LOOP_MISSING && /1 of 2/.test(r.detail)));
  });

  test("a pack with no review of record blocks authored", () => {
    const o = objective("o1");
    o.review.packs[0].reviewOfRecord = null;
    const row = computeRow({ ...sequence({ objectives: ["o1"] }), kind: "sequence" }, [o], ctx());
    assert.equal(row.status, ROW_STATUS.MAPPED);
    assert.ok(row.reasons.toAuthored.some((r) => r.code === REASON.REVIEW_OF_RECORD_MISSING));
  });

  test("an unmapped objective blocks the row", () => {
    const row = computeRow({ ...sequence({ objectives: ["o1"] }), kind: "sequence" }, [objective("o1", { skills: [], classification: "full_gap" })], ctx());
    assert.equal(row.status, ROW_STATUS.BLOCKED);
  });

  test("authored without a declared practice mode stays authored", () => {
    const row = computeRow({ ...sequence({ provisionalMode: null }), kind: "sequence" }, [objective("o1"), objective("o2")], ctx());
    assert.equal(row.status, ROW_STATUS.AUTHORED);
    assert.ok(row.reasons.toProvisionallyUsable.some((r) => r.code === REASON.PROVISIONAL_MODE_UNDECLARED));
  });

  test("a profile whose level the planner does not bind is refused for the tutor route", () => {
    const row = computeRow({ ...sequence({ profiles: ["functioning:standard", "functioning:non-verbal"] }), kind: "sequence" }, [objective("o1"), objective("o2")], ctx());
    assert.equal(row.status, ROW_STATUS.AUTHORED);
    assert.ok(row.reasons.toProvisionallyUsable.some((r) => r.code === REASON.LEVEL_NOT_BOUND && /NON_VERBAL/.test(r.detail)));
  });

  test("the lesson-shell route needs a measured objective-bound enforce-mode prepare for every enrolled grade", () => {
    const decl = sequence({ entrypoints: [{ product: "family", role: "learner", route: "lesson_shell_prepare" }] });
    const refused = computeRow({ ...decl, kind: "sequence" }, [objective("o1"), objective("o2")], ctx({ measuredEnforce: () => "E" }));
    assert.equal(refused.status, ROW_STATUS.AUTHORED);
    assert.ok(refused.reasons.toProvisionallyUsable.some((r) => r.code === REASON.ROUTE_NOT_BOUND && /is E/.test(r.detail)));
    const served = computeRow({ ...decl, kind: "sequence" }, [objective("o1"), objective("o2")], ctx());
    assert.equal(served.status, ROW_STATUS.PROVISIONALLY_USABLE);
  });

  test("a route the candidate's production flags switch off is not usable", () => {
    const row = computeRow({ ...sequence(), kind: "sequence" }, [objective("o1"), objective("o2")], ctx({ routeState: () => ({ enabled: false, detail: "AIVO_TUTOR_AGENT is off in production" }) }));
    assert.equal(row.status, ROW_STATUS.AUTHORED);
    assert.ok(row.reasons.toProvisionallyUsable.some((r) => r.code === REASON.ROUTE_NOT_ENABLED));
  });

  test("the kindergarten lesson route serves the K band only; a grade-1 or grade-2 pack is reached only by a service assignment that a committed caller supplies", () => {
    const decl = sequence({ enrolled: { grades: ["K"] }, entrypoints: [{ product: "family", role: "learner", route: "k_lesson_session" }] });
    const kPack = (id) => objective(id, { grade: "K", serving: { packs: [{ id: "math-k-lessons-fall-2026", version: "1.0.0", contentDigest: "d".repeat(64), gradeLabel: "K", exactGrade: true, skillId: `skill.${id}`, levels: ["STANDARD", "SUPPORTED"] }], templates: [] }, review: { graphServable: true, packs: [{ id: "math-k-lessons-fall-2026", reviewOfRecord: { kind: "owner_attested", date: "2026-11-14" } }], draftPhases: [] } });
    const usable = computeRow({ ...decl, kind: "sequence" }, [kPack("o1"), kPack("o2")], ctx());
    assert.equal(usable.status, ROW_STATUS.PROVISIONALLY_USABLE, JSON.stringify(usable.reasons));
    // objective("o2") is bound only by a grade-1 pack: the rotation over the
    // kindergarten packs never reaches it, and no committed caller assigns it.
    const noCaller = { enabled: null, detail: "", serviceAssignmentHasProductionCaller: false };
    const mixed = computeRow({ ...decl, kind: "sequence" }, [kPack("o1"), objective("o2")], ctx({ routeState: () => noCaller }));
    assert.equal(mixed.status, ROW_STATUS.AUTHORED);
    assert.ok(mixed.reasons.toProvisionallyUsable.some((r) => r.code === REASON.ROUTE_NOT_BOUND && /only through a service-assigned objective/.test(r.detail)));
    // An unknown route state is treated the same way: absence of a caller is the default.
    const unknown = computeRow({ ...decl, kind: "sequence" }, [kPack("o1"), objective("o2")], ctx());
    assert.ok(unknown.reasons.toProvisionallyUsable.some((r) => r.code === REASON.ROUTE_NOT_BOUND && /only through a service-assigned objective/.test(r.detail)));
    // With a committed caller the grade-1 pack is reachable through the K-2 band group.
    const withCaller = computeRow({ ...decl, kind: "sequence" }, [kPack("o1"), objective("o2")], ctx({ routeState: () => ({ ...noCaller, serviceAssignmentHasProductionCaller: true }) }));
    assert.equal(withCaller.status, ROW_STATUS.PROVISIONALLY_USABLE, JSON.stringify(withCaller.reasons));
    // A pack outside the K-2 band group is never reachable, caller or not.
    const grade3 = objective("o3", { serving: { packs: [{ id: "math-3-fall-2026", version: "1.0.0", contentDigest: "d".repeat(64), gradeLabel: "3", exactGrade: false, skillId: "skill.o3", levels: ["STANDARD", "SUPPORTED"] }], templates: [] }, review: { graphServable: true, packs: [{ id: "math-3-fall-2026", reviewOfRecord: { kind: "owner_attested", date: "2026-11-14" } }], draftPhases: [] } });
    const outside = computeRow({ ...decl, kind: "sequence" }, [kPack("o1"), grade3], ctx({ routeState: () => ({ ...noCaller, serviceAssignmentHasProductionCaller: true }) }));
    assert.ok(outside.reasons.toProvisionallyUsable.some((r) => r.code === REASON.ROUTE_NOT_BOUND && /K-2 band group only/.test(r.detail)), JSON.stringify(outside.reasons));
    const otherBand = computeRow({ ...decl, enrolled: { grades: ["K", "1"] }, kind: "sequence" }, [kPack("o1")], ctx());
    assert.ok(otherBand.reasons.toProvisionallyUsable.some((r) => r.code === REASON.ROUTE_NOT_BOUND && /K planning band only/.test(r.detail)));
    // An entry point may be declared for only some of the row's grades: the K route for K.
    const scoped = computeRow({ ...decl, enrolled: { grades: ["K", "1"] }, entrypoints: [{ product: "family", role: "learner", route: "k_lesson_session", grades: ["K"] }], kind: "sequence" }, [kPack("o1"), kPack("o2")], ctx());
    assert.ok(!scoped.reasons.toProvisionallyUsable.some((r) => /K planning band only/.test(r.detail)), JSON.stringify(scoped.reasons));
  });

  test("an inventory row is never more than authored", () => {
    const row = computeRow({ id: "inv.math.1", kind: "inventory", title: "math 1", owner: "curriculum-math", enrolled: { grades: ["1"] } }, [objective("o1")], ctx());
    assert.equal(row.status, ROW_STATUS.AUTHORED);
    assert.equal(row.objectiveSequence, null);
  });

  test("a declared block is reported with owner, dependency and learner-facing response", () => {
    const blocked = { owner: "curriculum-science", missingDependency: "no reviewed Grade 5 → Grade 7 bridge", learnerFacingResponse: "typed unavailability" };
    const row = computeRow({ ...sequence({ blocked }), kind: "sequence" }, [objective("o1", { classification: "mapping_only" })], ctx());
    assert.equal(row.status, ROW_STATUS.BLOCKED);
    assert.equal(row.next, blocked.missingDependency);
  });
});

describe("qualified needs everything, for the exact candidate", () => {
  const accepted = () => [objective("o1", { evidence: { kind: "item", bank: "assessment-bank-v3", statements: 2, slotsComplete: true, missingSlots: 0, acceptedForImport: 3 } }), objective("o2", { evidence: { kind: "item", bank: "assessment-bank-v3", statements: 2, slotsComplete: true, missingSlots: 0, acceptedForImport: 3 } })];
  const evidence = [{ row: "seq.g1.math.ladder", candidateSha: CANDIDATE, class: "deployed", certificate: "cert.json", journey: "journey.family-learning" }];
  const cert = (over = {}) => () => ({ candidateSha: CANDIDATE, status: "SATISFIED", deviceClasses: new Set(["web"]), profiles: new Set(["functioning:supported"]), ...over });

  test("rights cleared + accepted measurement + a satisfied journey for the candidate on the row's devices and profiles = qualified", () => {
    const row = computeRow({ ...sequence(), kind: "sequence" }, accepted(), ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert() }));
    assert.equal(row.status, ROW_STATUS.QUALIFIED, JSON.stringify(row.reasons));
    assert.equal(row.counts.executedQualifyingJourneys, 1);
  });

  test("journey evidence for another commit is never carried forward", () => {
    const row = computeRow({ ...sequence(), kind: "sequence" }, accepted(), ctx({ candidateSha: OTHER, journeyEvidence: evidence, certificateJourney: cert() }));
    assert.equal(row.status, ROW_STATUS.PROVISIONALLY_USABLE);
    assert.ok(row.reasons.toQualified.some((r) => /never carried forward/.test(r.detail)));
  });

  test("a journey that is not SATISFIED, or ran on the wrong device class, or skipped a profile, does not qualify", () => {
    const red = computeRow({ ...sequence(), kind: "sequence" }, accepted(), ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert({ status: "MISSING" }) }));
    assert.equal(red.status, ROW_STATUS.PROVISIONALLY_USABLE);
    const mobile = computeRow({ ...sequence({ platforms: ["web", "ios-phone"] }), kind: "sequence" }, accepted(), ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert() }));
    assert.ok(mobile.reasons.toQualified.some((r) => /executed on mobile/.test(r.detail)));
    const profile = computeRow({ ...sequence(), kind: "sequence" }, accepted(), ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert({ profiles: new Set() }) }));
    assert.ok(profile.reasons.toQualified.some((r) => /functioning:supported/.test(r.detail)));
  });

  test("partial rights, or no accepted assessment item, hold the row below qualified", () => {
    const rights = computeRow({ ...sequence({ links: { rights: "rights:partial", journey: "journey.family-learning" } }), kind: "sequence" }, accepted(), ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert() }));
    assert.ok(rights.reasons.toQualified.some((r) => r.code === REASON.RIGHTS_NOT_CLEARED));
    const items = computeRow({ ...sequence(), kind: "sequence" }, [objective("o1"), objective("o2")], ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert() }));
    assert.ok(items.reasons.toQualified.some((r) => r.code === REASON.MEASUREMENT_NOT_ACCEPTED && /2 of 2/.test(r.detail)));
  });

  test("a qualified journey cannot rescue a row that is not authored", () => {
    const list = accepted();
    list[1].classification = "partial_loop";
    const row = computeRow({ ...sequence(), kind: "sequence" }, list, ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert() }));
    assert.equal(row.status, ROW_STATUS.MAPPED);
  });

  test("a draft entry check guides a lesson but never qualifies the row", () => {
    const decl = sequence({ measurement: { kind: "entry_check", contract: "tests/ok.test.ts", reviewStatus: "draft_pending_review" } });
    const row = computeRow({ ...decl, kind: "sequence" }, accepted(), ctx({ candidateSha: CANDIDATE, journeyEvidence: evidence, certificateJourney: cert() }));
    assert.equal(row.status, ROW_STATUS.PROVISIONALLY_USABLE);
    assert.ok(row.reasons.toQualified.some((r) => /keeps its provisional label/.test(r.detail)));
  });
});

describe("the source cannot declare what must be computed", () => {
  const rows = [objective("o1"), objective("o2")];
  const base = () => ({ schema: SOURCE_SCHEMA, version: "t", sequences: [sequence()], outOfScope: [], journeyEvidence: [] });
  const validate = (source) => validateSource(source, { workOrderRows: rows, fileExists: (p) => p !== "tests/missing.test.ts", rightsIds: new Set(["rights:ok"]), journeyIds: new Set(["journey.family-learning"]) });

  test("the base fixture is valid", () => assert.deepEqual(validate(base()), []));

  test("a selector may exclude objectives it matches, with a reason; nothing else", () => {
    const source = base();
    source.sequences[0].objectives = { subject: rows[0].subject, except: ["o2"], exceptReason: "left to another row" };
    assert.deepEqual(validate(source), []);
    assert.deepEqual(resolveObjectives(source.sequences[0], rows), ["o1"]);
    source.sequences[0].objectives = { subject: rows[0].subject, except: ["nope"], exceptReason: "x" };
    assert.ok(validate(source).some((m) => /objectives\.except names nope/.test(m)), validate(source).join("\n"));
    source.sequences[0].objectives = { subject: rows[0].subject, except: ["o2"] };
    assert.ok(validate(source).some((m) => /exceptReason is required/.test(m)));
  });

  test("supplementary evidence may be declared for a provisional mode, and is computed as insufficient", () => {
    const source = base();
    const mode = { mode: "on_grade_start", deferred: ["placement interpretation"], evidence: [{ path: "tests/ok.test.ts", class: "ci-job-conclusion" }] };
    source.sequences[0].provisionalMode = mode;
    assert.deepEqual(validate(source), []);
    const row = computeRow({ ...sequence({ provisionalMode: mode }), kind: "sequence" }, [objective("o1"), objective("o2")], ctx());
    assert.equal(row.status, ROW_STATUS.AUTHORED);
    assert.ok(row.reasons.toProvisionallyUsable.some((r) => r.code === REASON.PROVISIONAL_EVIDENCE_INSUFFICIENT && /ci-job-conclusion/.test(r.detail)), JSON.stringify(row.reasons));
    // One executed real-database suite beside it is enough.
    const withReal = { ...mode, evidence: [...mode.evidence, { path: "tests/ok.test.ts", class: "ci-real-db" }] };
    const usable = computeRow({ ...sequence({ provisionalMode: withReal }), kind: "sequence" }, [objective("o1"), objective("o2")], ctx());
    assert.equal(usable.status, ROW_STATUS.PROVISIONALLY_USABLE, JSON.stringify(usable.reasons));
    source.sequences[0].provisionalMode = { ...mode, evidence: [{ path: "tests/ok.test.ts", class: "rehearsal" }] };
    assert.ok(validate(source).some((m) => /provisional evidence class must be one of/.test(m)));
  });

  test("ci-real-db may be claimed only for a suite the database certification requires", () => {
    const source = base();
    source.sequences[0].provisionalMode = { mode: "on_grade_start", deferred: ["placement interpretation"], evidence: [{ path: "tests/ok.test.ts", class: "ci-real-db" }] };
    const withManifest = (suites) => validateSource(source, { workOrderRows: rows, fileExists: () => true, rightsIds: new Set(["rights:ok"]), journeyIds: new Set(["journey.family-learning"]), dbCertifiedSuites: new Set(suites) });
    assert.ok(withManifest(["services/x/tests/other.test.ts"]).some((m) => /declared ci-real-db but is not a required suite/.test(m)));
    assert.deepEqual(withManifest(["tests/ok.test.ts"]), []);
  });

  test("an entry point cannot name a grade the row does not enrol", () => {
    const source = base();
    source.sequences[0] = sequence({ enrolled: { grades: ["K"] }, entrypoints: [{ product: "family", role: "learner", route: "k_lesson_session", grades: ["K", "3"] }] });
    assert.ok(validate(source).some((m) => /names grade\(s\) 3 the row does not enrol/.test(m)), validate(source).join("\n"));
    source.sequences[0].entrypoints[0].grades = ["K"];
    assert.deepEqual(validate(source), []);
  });

  for (const field of FORBIDDEN_ROW_FIELDS) {
    test(`a row may not carry "${field}"`, () => {
      const source = base();
      source.sequences[0][field] = "qualified";
      assert.ok(validate(source).some((p) => p.includes(`"${field}" may not be declared`)));
    });
  }

  test("an unknown objective, an unknown rights record or journey, and a missing evidence file are refused", () => {
    const a = base(); a.sequences[0].objectives = ["o1", "nope"];
    assert.ok(validate(a).some((p) => /objective nope is not/.test(p)));
    const b = base(); b.sequences[0].links.rights = "rights:invented";
    assert.ok(validate(b).some((p) => /rights:invented/.test(p)));
    const c = base(); c.sequences[0].links.journey = "journey.invented";
    assert.ok(validate(c).some((p) => /journey.invented/.test(p)));
    const d = base(); d.sequences[0].provisionalMode.evidence[0].path = "tests/missing.test.ts";
    assert.ok(validate(d).some((p) => /does not exist/.test(p)));
  });

  test("a provisional mode must spell out what it defers and cite an executable evidence class", () => {
    const a = base(); a.sequences[0].provisionalMode.deferred = [];
    assert.ok(validate(a).some((p) => /spell out/.test(p)));
    // A class the certificate does not define, or one that is a record rather than an execution, is refused outright.
    for (const cls of ["record", "rehearsal", "release-artifact"]) {
      const b = base(); b.sequences[0].provisionalMode.evidence[0].class = cls;
      assert.ok(validate(b).some((p) => /evidence class/.test(p)), cls);
    }
    // A supplementary class may be declared (the record says what exists) but never carries the row.
    for (const cls of ["static-audit", "ci-in-process", "ci-job-conclusion"]) {
      const b = base(); b.sequences[0].provisionalMode.evidence[0].class = cls;
      assert.deepEqual(validate(b), [], cls);
      const row = computeRow({ ...b.sequences[0], kind: "sequence" }, rows, ctx());
      assert.notEqual(row.status, ROW_STATUS.PROVISIONALLY_USABLE, cls);
      assert.ok(row.reasons.toProvisionallyUsable.some((r) => r.code === REASON.PROVISIONAL_EVIDENCE_INSUFFICIENT), cls);
    }
  });

  test("journey evidence must be a real candidate journey: CI, simulator, device lab and staging do not qualify", () => {
    const source = base();
    source.journeyEvidence = [{ row: "seq.g1.math.ladder", candidateSha: CANDIDATE, class: "ci-real-service", certificate: "tests/ok.test.ts", journey: "journey.family-learning" }];
    assert.ok(validate(source).some((p) => /only a real candidate journey qualifies/.test(p)));
  });

  test("an out-of-scope row needs a scope decision and a learner-facing response", () => {
    const source = base();
    source.outOfScope = [{ id: "oos.x", title: "x", owner: "release", objectives: [], scopeDecision: { state: "recorded" } }];
    const problems = validate(source);
    assert.ok(problems.some((p) => /needs a reference/.test(p)));
    assert.ok(problems.some((p) => /learnerFacingResponse/.test(p)));
  });

  test("a blocked row must name owner, dependency and the learner-facing response", () => {
    const source = base();
    source.sequences[0].blocked = { owner: "x" };
    const problems = validate(source);
    assert.ok(problems.some((p) => /blocked.missingDependency/.test(p)));
    assert.ok(problems.some((p) => /blocked.learnerFacingResponse/.test(p)));
  });
});

describe("roll-ups keep the four counts apart and the denominator whole", () => {
  test("summarize never mixes structural, reviewed, assessment and journey counts", () => {
    const list = [objective("o1"), objective("o2", { classification: "mapping_only", structuralComplete: false }), objective("o3", { classification: "partial_loop", structuralComplete: true })];
    const inv = computeRow({ id: "inv.math.1", kind: "inventory", title: "t", owner: "o", enrolled: { grades: ["1"] } }, list, ctx());
    const seq = computeRow({ ...sequence({ objectives: ["o1"] }), kind: "sequence" }, [list[0]], ctx());
    const s = summarize([inv, seq], { workOrderTotals: { objectives: 3, adultCountedSeparately: 24 }, assessmentInventory: { v3ReviewHandoff: { items: 9, acceptedForImport: 0 } } });
    assert.deepEqual(s.counts.structuralCurriculumCoverage, { complete: 2, of: 3 });
    assert.deepEqual(s.counts.reviewedPlannerCoverage, { complete: 1, of: 3 });
    assert.equal(s.counts.executedQualifyingJourneys, 0);
    assert.equal(s.denominator.inventoryRowObjectives, s.denominator.prek12Objectives);
    assert.equal(s.objectivesInQualifiedSequences, 0);
  });

  test("selectors resolve by subject(s), grade and sub-domain; profiles map to planner levels", () => {
    const list = [objective("a"), objective("b", { grade: "2" }), objective("c", { subject: "reading" })];
    assert.deepEqual(resolveObjectives({ objectives: { subject: "math", grades: ["1"] } }, list), ["a"]);
    assert.deepEqual(resolveObjectives({ objectives: { subjects: ["math", "reading"] } }, list), ["a", "b", "c"]);
    assert.deepEqual(resolveObjectives({ objectives: ["b"] }, list), ["b"]);
    assert.equal(profileToLevel("functioning:low-verbal"), "LOW_VERBAL");
    assert.equal(profileToLevel("at:voiceover"), null);
  });

  test("an advertised claim is held until qualified rows exist; a withdrawn one stays withdrawn", () => {
    const decisions = claimDecisions([{ id: "audience-k12", state: "advertised", surfaces: ["web"] }, { id: "functioning-levels", state: "withdrawn", surfaces: ["web"] }], [], [{ claim: "audience-k12", change: "withdrawn", reference: "PR 449" }]);
    assert.match(decisions[0].decision, /^hold/);
    assert.equal(decisions[0].pendingChange.reference, "PR 449");
    assert.equal(decisions[1].decision, "withdrawn");
  });
});

describe("the tracked matrix", { skip: !existsSync(join(ROOT, "docs/release/adaptive-learning-scope-matrix.json")) }, () => {
  const matrix = () => JSON.parse(readFileSync(join(ROOT, "docs/release/adaptive-learning-scope-matrix.json"), "utf8"));

  test("is fresh and its source is valid", () => {
    const r = spawnSync(process.execPath, [join(ROOT, "scripts/release/adaptive-learning-scope.mjs"), "--check"], { encoding: "utf8", cwd: ROOT });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  });

  test("preserves the Pre-K–12 denominator and reports no qualified row from a static evaluation", () => {
    const m = matrix();
    assert.equal(m.summary.denominator.inventoryRowObjectives, m.summary.denominator.prek12Objectives);
    assert.equal(m.summary.candidateSha, null);
    assert.equal(m.rows.filter((r) => r.status === "qualified").length, 0);
    assert.equal(m.summary.counts.executedQualifyingJourneys, 0);
  });

  test("every row that is not qualified names an owner and its next requirement", () => {
    for (const row of matrix().rows) {
      assert.ok(row.owner, `${row.id} has no owner`);
      if (row.status !== "qualified" && !(row.kind === "out_of_scope" && row.scopeDecision.state === "recorded")) assert.ok(row.next, `${row.id} has no next requirement`);
    }
  });

  test("every advertised public claim is on hold", () => {
    for (const c of matrix().claimDecisions) if (c.state === "advertised") assert.match(c.decision, /^hold/);
  });
});
