import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { ACCESS_STATUSES, GRADES, ROW_STATUSES, buildCells, deliveryFor, emptyDeliveryContext, indexReceipts, normalizeSkillId, SCORED_REVIEW_RECORD_KIND, scoredLessonReviewFor } from "../k12-7-delivery.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const readJson = (rel) => JSON.parse(readFileSync(join(REPO, rel), "utf8"));

const SKILL = "ccss.math.3.nf.a.3a";
const loop = (over = {}) => ({
  packId: "math-3-fall-2026", packGradeBand: "3", exactGrade: true, skillId: SKILL,
  phases: ["instruction", "guided_practice", "independent_practice", "formative_check", "reteach", "transfer", "summative"],
  plannerLoopLevels: ["STANDARD", "SUPPORTED"], responseModes: ["selection"], activityTypes: ["multiple_choice"],
  scorers: { choiceKeyed: 4, voiceKeyed: 0, rubric: 1, freeForm: 0, activities: 7 },
  ...over,
});
const depth = (over = {}) => ({ skills: [{ id: SKILL }], templates: [], classification: "mapping_only", missing: ["reviewed teaching activities for the covering skill (no pack, no template)"], teaching: { boundPackLoops: [], draftPhases: [] }, ...over });
const row = (over = {}) => ({
  id: "u.math.ccss.3-nf-a-3a", subject: "math", grade: "3", tutor: "nova", anchor: { grade: "3", bandFlag: null },
  serving: { packs: [{ id: "math-3-fall-2026", version: "1.0.0", contentDigest: "a".repeat(64) }] },
  evidence: { acceptedForImport: 0 }, loop: { declaredLevelsNotBound: [] },
  review: { graphServable: true, packs: [{ id: "math-3-fall-2026", reviewOfRecord: { kind: "sealed_code_review", date: "2026-11-06" } }] },
  ...over,
});
const ctx = (over = {}) => {
  const c = emptyDeliveryContext();
  c.present = true;
  c.flags = new Map([
    ["AIVO_FEATURE_STUDIO_PRACTICE_LESSONS", { production: "true" }],
    ["AIVO_FEATURE_TEACHING_PROGRAMS", { production: "false" }],
    ["AIVO_FEATURE_SCORED_LESSONS", { production: "false" }],
    ["AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT", { production: "record" }],
  ]);
  c.routes = new Map([["tutor_agent_plan", { production: { enabled: true } }]]);
  return Object.assign(c, over);
};
const complete = () => depth({ classification: "complete", missing: [], teaching: { boundPackLoops: [loop()], draftPhases: [] } });
const practice = new Map([[SKILL, [{ id: "nova.studio-practice.fraction_ops.v1", tutor: "nova", kind: "fraction_ops", version: 1, gradeBand: "3", pinnedStudio: false }]]]);
const scored = new Map([[SKILL, [{ id: "nova.equivalent-fractions.v1", key: "nova.equivalent-fractions", version: 1, tutor: "nova", gradeBand: "3", locale: "en", passedCompletenessGate: true, forms: { guided: 1, independent: 1, transfer: 1, recheck: 1, delayed: 1 }, responseMethods: ["touch"], responseMethodsNotSupported: ["speech"], replacesStudioPractice: null }]]]);

describe("delivery status is computed from evidence, one per row", () => {
  test("nothing teaches the skill: missing content, owed as content work", () => {
    const d = deliveryFor(row(), depth(), ctx());
    assert.equal(d.status, "missing_content");
    assert.equal(d.access.status, "not_applicable");
    assert.deepEqual(d.work.map((w) => w.type), ["content"]);
    assert.equal(d.delivery.served.executedJourney, "none");
  });

  test("teaching exists elsewhere and is not bound at the grade: missing content, owed as runtime work", () => {
    const d = deliveryFor(row(), depth({ classification: "partial_loop", missing: ["teaching exists (math-4-fall-2026) but no runtime-bound pack at grade 3 carries the skill"] }), ctx());
    assert.equal(d.status, "missing_content");
    assert.equal(d.work[0].type, "runtime");
  });

  test("a reviewed loop with keyed scoring: scored teaching, not qualified, with what it still owes", () => {
    const d = deliveryFor(row(), complete(), ctx());
    assert.equal(d.status, "scored_teaching_unqualified");
    assert.match(d.statusReason, /no assessment item is accepted/);
    assert.match(d.statusReason, /no serving coverage cell is `supported`/);
    assert.match(d.statusReason, /no executed learner journey/);
    const tutor = d.delivery.paths.find((p) => p.route === "tutor_agent_plan");
    assert.equal(tutor.eligibleToServe, true);
    assert.equal(tutor.evidenceUnderCommittedPolicy, "scored");
    assert.deepEqual(tutor.inventory[0].reviewOfRecord, { kind: "sealed_code_review", date: "2026-11-06" });
    assert.deepEqual(d.work.map((w) => w.type).sort(), ["device", "review"]);
  });

  test("qualified needs an accepted assessment item AND a supported serving cell; neither alone is enough", () => {
    const supported = new Map([["math|3", { serving: { effective: "supported" } }]]);
    assert.equal(deliveryFor(row({ evidence: { acceptedForImport: 2 } }), complete(), ctx()).status, "scored_teaching_unqualified");
    assert.equal(deliveryFor(row(), complete(), ctx({ registerCells: supported })).status, "scored_teaching_unqualified");
    assert.equal(deliveryFor(row({ evidence: { acceptedForImport: 2 } }), complete(), ctx({ registerCells: supported })).status, "qualified_scored_teaching");
  });

  test("a loop judged by rubric only is rubric-based; a loop with no scored activity is unscored practice", () => {
    const rubric = depth({ classification: "complete", missing: [], teaching: { boundPackLoops: [loop({ scorers: { choiceKeyed: 0, voiceKeyed: 0, rubric: 3, freeForm: 0, activities: 7 } })], draftPhases: [] } });
    assert.equal(deliveryFor(row(), rubric, ctx()).status, "observed_or_rubric");
    const none = depth({ classification: "complete", missing: [], teaching: { boundPackLoops: [loop({ scorers: { choiceKeyed: 0, voiceKeyed: 0, rubric: 0, freeForm: 2, activities: 7 } })], draftPhases: [] } });
    assert.equal(deliveryFor(row(), none, ctx()).status, "unscored_practice");
  });

  test("Pre-K: an adult observation, never a scored status, and one route of its own", () => {
    const d = deliveryFor(row({ grade: "PreK" }), complete(), ctx());
    assert.equal(d.status, "observed_or_rubric");
    const obs = d.delivery.paths.find((p) => p.route === "prek_observation");
    assert.equal(obs.evidenceUnderCommittedPolicy, "adult_observation");
    assert.match(obs.evidenceNote, /only independent counts as demonstrated/);
    assert.equal(deliveryFor(row({ grade: "PreK" }), depth(), ctx()).status, "missing_content");
  });

  test("a studio practice lesson alone is unscored practice, with its owner attestation named for what it is", () => {
    const d = deliveryFor(row(), depth(), ctx({ studioPracticeBySkill: practice, studioPracticeReview: { attested: "owner-attested:2026-11-14" } }));
    assert.equal(d.status, "unscored_practice");
    const shell = d.delivery.paths.find((p) => p.route === "lesson_shell_prepare");
    assert.equal(shell.eligibleToServe, true);
    assert.equal(shell.evidenceUnderCommittedPolicy, "practice_only");
    assert.equal(shell.inventory[0].reviewOfRecord.kind, "owner_attested");
    assert.match(shell.inventory[0].reviewOfRecord.note, /not a qualified-educator review/);
  });

  test("a pinned-studio practice lesson is pending, never attested", () => {
    const pinned = new Map([[SKILL, [{ ...practice.get(SKILL)[0], pinnedStudio: true }]]]);
    const d = deliveryFor(row(), depth(), ctx({ studioPracticeBySkill: pinned, studioPracticeReview: { attested: "owner-attested:2026-11-14" } }));
    assert.equal(d.delivery.paths.find((p) => p.route === "lesson_shell_prepare").inventory[0].reviewOfRecord.kind, "pending");
  });

  test("a scored lesson with no recorded review is review pending: disabled by its gate, never counted as scored", () => {
    const d = deliveryFor(row(), depth(), ctx({ studioPracticeBySkill: practice, scoredLessonsBySkill: scored, reviewDigests: new Map([["scored_lesson_forms:nova.equivalent-fractions", { version: 1, digest: "b".repeat(64) }]]) }));
    assert.equal(d.status, "review_pending");
    const shell = d.delivery.paths.find((p) => p.route === "lesson_shell_prepare");
    const lesson = shell.inventory.find((i) => i.kind === "scored_lesson");
    assert.equal(lesson.gateOpenInCommittedConfig, false);
    assert.equal(lesson.review.status, "draft_pending_review");
    assert.equal(lesson.review.recordedReviews, 0);
    assert.equal(lesson.review.contentDigest, "b".repeat(64));
    // What a completion records today is the studio practice lesson's: nothing.
    assert.equal(shell.evidenceUnderCommittedPolicy, "practice_only");
    assert.equal(d.forms.delayedFormAvailable, true);
    assert.deepEqual(d.forms.scoredLesson, { independent: 1, transfer: 1, reserveRecheck: 1, reserveDelayed: 1 });
    assert.equal(d.work[0].type, "review");
    assert.match(d.work[0].reason, /bbbbbbbbbbbb/);
  });

  // A review of record reaches the work order through the exported record only.
  const digests = new Map([["scored_lesson_forms:nova.equivalent-fractions", { version: 1, digest: "b".repeat(64) }]]);
  const reviewRecord = (item = {}, source = {}) => ({
    kind: SCORED_REVIEW_RECORD_KIND,
    source: { environment: "staging", class: "deployed", exportedAt: "2026-11-18T10:00:00.000Z", ...source },
    items: [{
      kind: "scored_lesson_forms", key: "nova.equivalent-fractions", version: 1, digest: "b".repeat(64), status: "reviewed",
      requiredGroups: ["subject_teacher", "access_specialist"], satisfiedGroups: ["subject_teacher", "access_specialist"], missingGroups: [], changesRequested: 0,
      approvals: [{ qualification: "certified_teacher", reviewedAt: "2026-11-16T12:00:00.000Z" }, { qualification: "sped_specialist", reviewedAt: "2026-11-17T12:00:00.000Z" }],
      ...item,
    }],
  });
  const reviewed = (over = {}) => ctx({ studioPracticeBySkill: practice, scoredLessonsBySkill: scored, reviewDigests: digests, scoredReviewRecord: reviewRecord(), ...over });

  test("a review of record for the current digest, gate off: held by the rollout gate, and the skill keeps its practice lesson", () => {
    const d = deliveryFor(row(), depth(), reviewed());
    assert.equal(d.status, "policy_held");
    assert.match(d.statusReason, /review is on record for its current digest; AIVO_FEATURE_SCORED_LESSONS is off/);
    const shell = d.delivery.paths.find((p) => p.route === "lesson_shell_prepare");
    const lesson = shell.inventory.find((i) => i.kind === "scored_lesson");
    assert.equal(lesson.review.status, "reviewed");
    assert.equal(lesson.review.recordedReviews, 2);
    assert.deepEqual(lesson.review.record, { environment: "staging", class: "deployed", exportedAt: "2026-11-18T10:00:00.000Z" });
    assert.equal(shell.evidenceUnderCommittedPolicy, "practice_only", "what a completion records under the committed configuration is still the practice lesson's");
    assert.deepEqual(d.work.map((w) => w.type), ["runtime"]);
  });

  test("a review of record for the current digest, gate on: scored and unqualified, and the review alone never qualifies it", () => {
    const open = reviewed();
    open.flags.set("AIVO_FEATURE_SCORED_LESSONS", { production: "true" });
    const d = deliveryFor(row(), depth(), open);
    assert.equal(d.status, "scored_teaching_unqualified");
    assert.match(d.statusReason, /scored lesson whose current digest has a review of record/);
    assert.match(d.statusReason, /no assessment item is accepted/);
    assert.equal(d.delivery.paths.find((p) => p.route === "lesson_shell_prepare").evidenceUnderCommittedPolicy, "scored_unqualified_practice");
    assert.equal(d.delivery.served.executedJourney, "none");
    // Accepted items and a supported serving cell still leave the executed journey owed.
    const best = reviewed({ registerCells: new Map([["math|3", { serving: { effective: "supported" } }]]) });
    best.flags.set("AIVO_FEATURE_SCORED_LESSONS", { production: "true" });
    assert.equal(deliveryFor(row({ evidence: { acceptedForImport: 2 } }), depth(), best).status, "scored_teaching_unqualified");
  });

  test("a record that is not a deployed review of the current digest leaves the lesson review pending, and says why", () => {
    const cases = [
      [reviewRecord({}, { class: "local" }), /synthetic run/],
      [reviewRecord({}, { class: "ci-local-synthetic" }), /synthetic run/],
      [reviewRecord({}, { environment: null }), /does not say which environment/],
      [reviewRecord({ digest: "c".repeat(64) }), /lesson changed after it was reviewed/],
      [reviewRecord({ version: 2 }), /lesson changed after it was reviewed/],
      [reviewRecord({ key: "another.lesson" }), /holds no decision for this lesson/],
      [reviewRecord({ satisfiedGroups: ["access_specialist"], missingGroups: ["subject_teacher"], status: "draft_pending_review" }), /no approval is on record from: subject_teacher/],
      // A hand-edited status with a role missing is not a review.
      [reviewRecord({ satisfiedGroups: ["subject_teacher"] }), /no approval is on record from: access_specialist/],
      [reviewRecord({ changesRequested: 1, status: "draft_pending_review" }), /requests changes/],
      [reviewRecord({ status: "draft_pending_review" }), /does not derive `reviewed`/],
      [{ ...reviewRecord(), kind: "something/else" }, /not a scored-lesson review record/],
    ];
    for (const [record, why] of cases) {
      const open = reviewed({ scoredReviewRecord: record });
      open.flags.set("AIVO_FEATURE_SCORED_LESSONS", { production: "true" });
      const d = deliveryFor(row(), depth(), open);
      assert.equal(d.status, "review_pending", String(why));
      assert.match(d.statusReason, why);
      const shell = d.delivery.paths.find((p) => p.route === "lesson_shell_prepare");
      assert.equal(shell.inventory.find((i) => i.kind === "scored_lesson").review.status, "draft_pending_review");
      assert.equal(shell.evidenceUnderCommittedPolicy, "practice_only");
      assert.equal(d.work[0].type, "review");
    }
    // No digest to compare against (the packet is missing): never reviewed.
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, null, reviewRecord()).status, "draft_pending_review");
    // A lesson the completeness gate refuses is not served as evidence whatever its review says.
    const refused = new Map([[SKILL, scored.get(SKILL).map((l) => ({ ...l, passedCompletenessGate: false }))]]);
    const held = reviewed({ scoredLessonsBySkill: refused });
    held.flags.set("AIVO_FEATURE_SCORED_LESSONS", { production: "true" });
    assert.equal(deliveryFor(row(), depth(), held).status, "review_pending");
  });

  test("opening the scored-lesson gate does not make an unreviewed lesson scored", () => {
    const open = ctx({ scoredLessonsBySkill: scored });
    open.flags.set("AIVO_FEATURE_SCORED_LESSONS", { production: "true" });
    const d = deliveryFor(row(), depth(), open);
    assert.equal(d.status, "review_pending");
    assert.equal(d.delivery.paths.find((p) => p.route === "lesson_shell_prepare").evidenceUnderCommittedPolicy, "practice_only");
  });

  test("a draft graph is policy-held; a teaching program behind a closed gate with nothing else is policy-held", () => {
    assert.equal(deliveryFor(row({ review: { graphServable: false, packs: [] } }), depth(), ctx()).status, "policy_held");
    const program = ctx({ templatesById: new Map([["nova.unit-fractions.v1", { id: "nova.unit-fractions.v1", tutor: "nova", version: 1, gradeBand: "3", evidenceRole: "graph", teachingProgram: "nova.unit-fractions@1", scoredSteps: 4, checks: 1 }]]) });
    const d = deliveryFor(row(), depth({ templates: ["nova.unit-fractions.v1"], classification: "partial_loop" }), program);
    assert.equal(d.status, "policy_held");
    assert.equal(d.delivery.paths.find((p) => p.route === "lesson_shell_prepare").eligibleToServe, false);
  });

  test("an authored lesson-shell lesson that records graph evidence is scored and unqualified, and says a review of record is owed", () => {
    const authored = ctx({ templatesById: new Map([["nova.comparing-fractions.v1", { id: "nova.comparing-fractions.v1", tutor: "nova", version: 1, gradeBand: "3", evidenceRole: "graph", teachingProgram: null, scoredSteps: 6, checks: 1 }]]) });
    const d = deliveryFor(row(), depth({ templates: ["nova.comparing-fractions.v1"], classification: "partial_loop" }), authored);
    assert.equal(d.status, "scored_teaching_unqualified");
    assert.match(d.statusReason, /a content review of record for the lesson/);
    assert.equal(d.delivery.paths.find((p) => p.route === "lesson_shell_prepare").evidenceUnderCommittedPolicy, "scored_unqualified_practice");
  });

  test("a lesson bound by graph skill id is found even when the ledger, which matches by display code, lists none", () => {
    const c = ctx({
      templatesById: new Map([["nova.comparing-fractions.v1", { id: "nova.comparing-fractions.v1", tutor: "nova", version: 1, gradeBand: "3", evidenceRole: "graph", teachingProgram: null, scoredSteps: 6, checks: 1 }]]),
      templatesBySkill: new Map([[SKILL, ["nova.comparing-fractions.v1"]]]),
    });
    const d = deliveryFor(row(), depth({ templates: [] }), c);
    assert.equal(d.status, "scored_teaching_unqualified");
    assert.deepEqual(d.delivery.paths.find((p) => p.route === "lesson_shell_prepare").inventory.map((i) => i.id), ["nova.comparing-fractions.v1"]);
  });

  test("a kindergarten objective whose loop is in a grade-1 pack is in inventory and not eligible on the kindergarten route", () => {
    const later = depth({ classification: "complete", missing: [], teaching: { boundPackLoops: [loop({ packGradeBand: "1" })], draftPhases: [] } });
    const k = deliveryFor(row({ grade: "K" }), later, ctx()).delivery.paths.find((p) => p.route === "k_lesson_session");
    assert.equal(k.inventory.length, 1);
    assert.equal(k.eligibleToServe, false);
    assert.match(k.heldBy, /no committed caller assigns one/);
  });

  test("a declared level with no bound loop is an inaccessible response method, owed as content work", () => {
    const d = deliveryFor(row({ loop: { declaredLevelsNotBound: ["NON_VERBAL"] } }), complete(), ctx());
    assert.equal(d.access.status, "inaccessible_response_method");
    assert.deepEqual(d.access.levelsNotBound, ["NON_VERBAL"]);
    assert.ok(d.work.some((w) => w.type === "content" && /NON_VERBAL/.test(w.reason)));
    assert.equal(d.status, "scored_teaching_unqualified", "the access gap does not change the status at the standard level");
  });

  test("a high-school objective carries its draft course; a band standard carries its band; a learner record carries neither", () => {
    const hs = ctx({ hsCourses: new Map([["u.math.ccss.3-nf-a-3a", { traditional: "Algebra I", integrated: "Mathematics I", assignmentState: "draft_pending_review" }]]) });
    assert.deepEqual(deliveryFor(row(), depth(), hs).course, { kind: "high_school_course", traditional: "Algebra I", integrated: "Mathematics I", assignment: "draft_pending_review" });
    const band = row({ anchor: { grade: "K", bandFlag: "band_scope_sequence_pending", bandGrades: ["K", "1", "2"], sequencedGrades: ["1"] } });
    assert.equal(deliveryFor(band, depth(), ctx()).course.kind, "grade_band");
    assert.deepEqual(deliveryFor(row(), depth(), ctx()).course, { kind: "grade", grade: "3", assignment: "grade" });
  });
});

describe("receipts are listed as what they are", () => {
  test("a receipt is indexed by the catalogue skills it names, with its own evidence class", () => {
    const known = new Set([SKILL, "ccss.ela.1.rf.4c"]);
    const index = indexReceipts([
      { path: "a.receipt.json", route: "lesson_shell_prepare", kind: "local_route_receipt", json: { evidenceClass: "ci-local-synthetic", observed: { skillId: "ccss-math.3.NF.A.3a", note: "prerequisite on the path to (ccss-ela.1.RF.4c, 2 steps up)" } } },
      { path: "b.json", route: "tutor_agent_plan", kind: "planner_audit", json: { evidenceClass: "static-audit", objectives: [{ skill: "ccss-math.3.NF.A.3a" }] } },
    ], known);
    assert.deepEqual(index.get(SKILL).map((r) => `${r.path}:${r.kind}:${r.evidenceClass}`), ["a.receipt.json:local_route_receipt:ci-local-synthetic", "b.json:planner_audit:static-audit"]);
    assert.equal(index.get("ccss.ela.1.rf.4c").length, 1);
    assert.equal(normalizeSkillId("ccss-ela.1.RF.4c"), "ccss.ela.1.rf.4c");
  });

  test("a receipt never becomes an executed journey", () => {
    const c = ctx({ receiptsBySkill: new Map([[SKILL, [{ path: "a.receipt.json", route: "lesson_shell_prepare", kind: "local_route_receipt", evidenceClass: "ci-local-synthetic" }]]]) });
    const served = deliveryFor(row(), depth(), c).delivery.served;
    assert.equal(served.executedJourney, "none");
    assert.equal(served.localRouteReceipts.length, 1);
  });
});

describe("the grade and subject cells", () => {
  const mk = (id, grade, status, anchor = { grade, bandFlag: null }) => ({ id, subject: "coding", grade, tutor: "pixel", status, anchor, access: { status: "not_applicable" }, forms: {}, delivery: { served: { localRouteReceipts: [] } } });
  const band = (id, sequenced, status) => mk(id, "K", status, { grade: "K", bandFlag: "band_scope_sequence_pending", bandGrades: ["K", "1", "2"], sequencedGrades: sequenced });

  test("every grade is a cell; a cell with no exact-grade objective resolves to its band sequence or records missing coverage", () => {
    const rows = [band("a", ["K"], "scored_teaching_unqualified"), band("b", ["1"], "scored_teaching_unqualified"), mk("c", "3", "missing_content")];
    const cells = buildCells(rows, ["coding"], emptyDeliveryContext());
    assert.equal(cells.length, GRADES.length);
    const at = (g) => cells.find((c) => c.grade === g);
    assert.equal(at("K").resolution.kind, "exact_grade_objectives");
    assert.equal(at("K").objectivesAnchored, 2);
    assert.equal(at("1").resolution.kind, "resolved_to_band_sequence");
    assert.equal(at("1").resolution.taughtAtThisGrade, 1);
    assert.deepEqual(at("1").resolution.objectiveIds, ["b"]);
    assert.deepEqual(at("1").resolution.taughtAtThisGradeByStatus, { scored_teaching_unqualified: 1 });
    // The band covers grade 2 and the graph places nothing there.
    assert.equal(at("2").resolution.kind, "missing_coverage");
    assert.equal(at("2").resolution.bandStandardsCoveringGrade, 2);
    // No band covers grade 4.
    assert.equal(at("4").resolution.kind, "missing_coverage");
    assert.match(at("4").resolution.note, /no band standard covers this grade/);
    assert.ok(cells.every((c) => c.executedJourneys === 0));
  });
});

describe("the committed work order", () => {
  const index = readJson("docs/curriculum/k12-7/work-order.json");
  const rows = index.shards.flatMap((s) => readJson(`docs/curriculum/k12-7/${s.file}`).rows);

  test("accounts for all 4,428 objectives, each with one status and one access status", () => {
    assert.equal(rows.length, 4428);
    assert.equal(index.scope.objectives, 4428);
    for (const r of rows) {
      assert.ok(ROW_STATUSES.includes(r.status), `${r.id}: ${r.status}`);
      assert.ok(ACCESS_STATUSES.includes(r.access.status), r.id);
      assert.equal(r.delivery.served.executedJourney, "none", r.id);
      assert.ok(r.statusReason && r.course && Array.isArray(r.work), r.id);
    }
    assert.equal(Object.values(index.delivery.byStatus).reduce((a, b) => a + b, 0), 4428);
    assert.equal(Object.values(index.delivery.byAccess).reduce((a, b) => a + b, 0), 4428);
  });

  test("keeps each count's meaning: the reviewed-planner counts are the audit baseline's, and no status is called qualified", () => {
    const counts = index.scope.auditBaseline.counts;
    assert.deepEqual([counts.reviewedPlannerComplete.baseline, counts.partialLoop.baseline, counts.mappingOnly.baseline, counts.structuralComplete.baseline], [683, 133, 3612, 698]);
    assert.equal(index.totals.reviewedPlannerComplete, counts.reviewedPlannerComplete.now);
    assert.deepEqual(index.scope.auditBaseline.added, []);
    assert.deepEqual(index.scope.auditBaseline.removed, []);
    assert.equal(index.delivery.byStatus.qualified_scored_teaching, 0);
    // A scored status needs a reviewed-of-record path: never more than the complete loops plus authored lesson-shell lessons.
    assert.ok(index.delivery.byStatus.scored_teaching_unqualified <= index.totals.reviewedPlannerComplete + index.delivery.byRoute.lesson_shell_prepare.inInventory);
    for (const route of Object.values(index.delivery.byRoute)) assert.equal(route.executedJourneys, 0);
  });

  test("keeps all 224 cells, the 16 without an exact-grade objective each resolved or recorded as missing", () => {
    assert.equal(index.cells.length, 224);
    assert.equal(new Set(index.cells.map((c) => `${c.subject}|${c.grade}`)).size, 224);
    const anchorless = index.cells.filter((c) => c.objectivesAnchored === 0);
    assert.equal(anchorless.length, 16);
    for (const c of anchorless) assert.ok(["resolved_to_band_sequence", "missing_coverage"].includes(c.resolution.kind), `${c.subject}@${c.grade}`);
    assert.equal(index.cells.reduce((n, c) => n + c.objectivesAnchored, 0), 4428);
  });

  test("labels the studio practice wrappers and the scored lessons accurately", () => {
    const policy = readJson("docs/release/adaptive-runtime-policy.json");
    const scoredFlag = policy.flags.find((f) => f.flag === "AIVO_FEATURE_SCORED_LESSONS");
    const scoredGateOn = String(scoredFlag?.production?.value ?? "").toLowerCase().startsWith("true");
    assert.equal(index.delivery.studioPracticeWrappers.ownerAttested, 126);
    assert.equal(index.delivery.studioPracticeWrappers.pendingReview, 2);
    assert.match(index.delivery.studioPracticeWrappers.attestation, /^owner-attested:/);
    const packet = readFileSync(join(REPO, "docs/learning-experience/content-review-packet.md"), "utf8");
    // Six lessons; C22, C23, C8 and C24 list version 2 of four of them
    // beside version 1, each its own review item keyed by its template id.
    assert.equal(index.delivery.scoredLessons.length, 10);
    for (const l of index.delivery.scoredLessons) {
      assert.equal(l.reviewStatus, "draft_pending_review");
      assert.equal(l.reviewKey, l.version === 1 ? l.key : l.id);
      assert.ok(packet.includes(`key \`${l.reviewKey}\` · version ${l.version} · fingerprint \`${l.contentDigest}\``), `${l.reviewKey}: the work order and the review packet name the same digest`);
      const hit = rows.filter((r) => r.delivery.paths.some((p) => p.inventory.some((i) => i.id === l.id)));
      assert.ok(hit.length > 0, l.id);
      for (const r of hit) {
        const scoredPath = r.delivery.paths.find((p) => p.inventory.some((i) => i.id === l.id));
        assert.ok(scoredPath, `${r.id}: missing scored-lesson delivery path`);
        const scoredItem = scoredPath.inventory.find((i) => i.id === l.id);
        const hasPracticeFallbackOnPath = scoredPath.inventory.some(
          (i) => i.kind === "studio_practice_lesson" && i.gateOpenInCommittedConfig === true,
        );
        const hasOtherEligiblePath = r.delivery.paths.some((p) => p !== scoredPath && p.eligibleToServe);
        if (hasOtherEligiblePath) {
          assert.equal(r.status, "scored_teaching_unqualified", r.id);
          // The rollout gate follows the committed production switch (the
          // owner turned AIVO_FEATURE_SCORED_LESSONS on, 17 Dec 2026). The gate
          // never makes review evidence: an unreviewed lesson stays
          // draft_pending_review and its path records practice only.
          assert.equal(scoredItem.gateOpenInCommittedConfig, scoredGateOn, `${r.id}: the scored-lesson gate is the committed switch`);
          assert.equal(scoredItem.review?.status, "draft_pending_review", `${r.id}: unreviewed scored lesson stays draft_pending_review`);
          if (hasPracticeFallbackOnPath) {
            assert.equal(scoredPath.evidenceUnderCommittedPolicy, "practice_only", `${r.id}: unreviewed scored lesson with studio practice fallback must stay practice_only`);
          } else if (scoredGateOn) {
            const servesAuthoredGraph = scoredPath.inventory.some((i) => i.kind === "authored_lesson" && i.evidenceRole === "graph");
            assert.equal(
              scoredPath.evidenceUnderCommittedPolicy,
              servesAuthoredGraph ? "scored_unqualified_practice" : "practice_only",
              `${r.id}: an unreviewed scored lesson served behind the open gate records practice only`,
            );
          } else {
            assert.equal(scoredPath.eligibleToServe, false, `${r.id}: unreviewed scored-lesson path must stay ineligible`);
            assert.match(scoredPath.heldBy ?? "", /no review of record/i, r.id);
          }
        } else {
          assert.equal(r.status, "review_pending", r.id);
        }
      }
    }
  });
});
