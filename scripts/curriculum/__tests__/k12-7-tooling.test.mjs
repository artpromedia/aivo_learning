/**
 * K12-7 curriculum tooling: the band sequence and the objective work order
 * read decisions out of reviewed sources and never make one.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { BAND_FLAGS, bandGradesFor, buildBandSequence, placementOf, renderMarkdown } from "../k12-7-band-sequence.mjs";
import { FRAMEWORK_AUTHORITY, SEVEN_PHASES, buildWorkOrder, gradeGroupOf, layout } from "../k12-7-objective-work-order.mjs";

const universeEntry = (id, over = {}) => ({
  id, subject: "coding", subDomain: "algorithms-programming", grade: "K",
  source: { framework: "CSTA", code: id.toUpperCase(), url: "https://example.invalid/csta.pdf" },
  descriptor: `descriptor of ${id}`, flags: ["band_scope_sequence_pending"], status: "proposed", ...over,
});
const skill = (id, gradeBand, refs) => ({ id, subject: "coding", gradeBand, label: id, universeRefs: refs, evidenceStatements: ["a", "b"] });
const depthRow = (id, over = {}) => ({
  id, subject: "coding", grade: "K", subDomain: "algorithms-programming", tutor: "pixel",
  skills: [], templates: [], boundPackIds: [], items: { complete: true, missingSlots: [], missingCount: 0 },
  teaching: { reviewedPhasesAnywhere: [], reviewedPacksAnywhere: [], draftPhases: [], boundPackLoops: [] },
  graphServable: true, classification: "mapping_only", missing: ["reviewed teaching activities"], ...over,
});
const loop = (packId, packGradeBand, skillId, levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL"]) => ({
  packId, source: `default:${packId}`, skillId, phases: [...SEVEN_PHASES], sevenPhases: true, plannerLoopLevels: levels,
  plannerStandard: "bound", packGradeBand, exactGrade: packGradeBand === "K", review: { reviewerId: "r", reviewedAt: "2026-11-16T00:00:00Z" },
  responseModes: ["pointing", "selection"], activityTypes: ["multiple_choice", "narration"], scorers: null,
});

describe("band sequence", () => {
  test("a band is named by its anchor and flag", () => {
    assert.deepEqual(bandGradesFor("K", ["band_scope_sequence_pending"]), ["K", "1", "2"]);
    assert.deepEqual(bandGradesFor("3", ["band_scope_sequence_pending"]), ["3", "4", "5"]);
    assert.deepEqual(bandGradesFor("6", ["band_scope_sequence_pending"]), ["6", "7", "8"]);
    assert.deepEqual(bandGradesFor("11", ["band_scope_sequence_pending"]), ["11", "12"]);
    assert.deepEqual(bandGradesFor("9", ["hs_band_scope_sequence_pending"]), ["9", "10", "11", "12"]);
    assert.deepEqual(BAND_FLAGS, ["band_scope_sequence_pending", "hs_band_scope_sequence_pending"]);
  });

  test("placement comes from the grades of the covering skills, and only from them", () => {
    assert.equal(placementOf("K", ["K"]), "anchor_grade");
    assert.equal(placementOf("K", ["1"]), "later_in_band");
    assert.equal(placementOf("K", ["K", "2"]), "anchor_and_later");
    assert.equal(placementOf("K", []), "unsequenced");
  });

  const inputs = () => ({
    universeDocs: [{ subject: "coding", version: "0.1.0", entries: [
      universeEntry("u.coding.csta.1a-ap-08"),
      universeEntry("u.coding.csta.1a-ap-11"),
      universeEntry("u.coding.aivo.k.own-scope", { flags: [], source: { aivoScope: true } }),
      universeEntry("u.coding.adult", { grade: "ADULT" }),
    ] }],
    catalogue: { skills: [skill("csta.1a.ap.8", "K", ["u.coding.csta.1a-ap-08"]), skill("csta.depth.1.ap.11", "1", ["u.coding.csta.1a-ap-11"])] },
    depthBySubject: new Map([["coding", { entries: [
      depthRow("u.coding.csta.1a-ap-08", { classification: "complete", teaching: { reviewedPhasesAnywhere: [], reviewedPacksAnywhere: [], draftPhases: [], boundPackLoops: [loop("coding-k2-fall-2026", "K", "csta.1a.ap.8")] } }),
      depthRow("u.coding.csta.1a-ap-11", { classification: "complete", teaching: { reviewedPhasesAnywhere: [], reviewedPacksAnywhere: [], draftPhases: [], boundPackLoops: [loop("coding-1-depth-fall-2026", "1", "csta.depth.1.ap.11")] } }),
    ] }]]),
  });

  test("only flagged Pre-K–12 standards are reported, with the pack that binds each and that pack's own grade label", () => {
    const doc = buildBandSequence(inputs());
    assert.deepEqual(doc.entries.map((e) => e.id), ["u.coding.csta.1a-ap-08", "u.coding.csta.1a-ap-11"]);
    const later = doc.entries.find((e) => e.id === "u.coding.csta.1a-ap-11");
    assert.equal(later.anchorGrade, "K");
    assert.deepEqual(later.sequencedGrades, ["1"]);
    assert.equal(later.placement, "later_in_band");
    assert.deepEqual(later.outsideBand, []);
    assert.deepEqual(later.teaching.boundLoops.map((l) => `${l.packId}:${l.packGradeBand}`), ["coding-1-depth-fall-2026:1"]);
    assert.deepEqual(doc.totals.byPlacement, { anchor_grade: 1, later_in_band: 1, anchor_and_later: 0, unsequenced: 0 });
  });

  test("a covering skill graded outside the framework's band is surfaced, not absorbed", () => {
    const x = inputs();
    x.catalogue.skills[1].gradeBand = "3";
    const doc = buildBandSequence(x);
    assert.equal(doc.totals.sequencedOutsideBand, 1);
    assert.deepEqual(doc.entries.find((e) => e.id === "u.coding.csta.1a-ap-11").outsideBand, ["3"]);
  });

  test("a standard with no covering skill stays unsequenced", () => {
    const x = inputs();
    x.catalogue.skills.pop();
    const doc = buildBandSequence(x);
    assert.equal(doc.entries.find((e) => e.id === "u.coding.csta.1a-ap-11").placement, "unsequenced");
    assert.match(renderMarkdown(doc), /unsequenced: 1/);
  });
});

describe("objective work order", () => {
  const inputs = (over = {}) => {
    const entries = [universeEntry("u.coding.csta.1a-ap-11"), universeEntry("u.coding.aivo.k.own-scope", { flags: [], source: { aivoScope: true } }), universeEntry("u.coding.adult", { grade: "ADULT" })];
    const depth = [
      depthRow("u.coding.csta.1a-ap-11", {
        skills: [{ id: "csta.depth.1.ap.11", label: "x", graph: "coding-k12-depth", graphStatus: "reviewed", evidenceStatements: 2, prerequisites: [], entryPoint: true }],
        classification: "complete",
        teaching: { reviewedPhasesAnywhere: [...SEVEN_PHASES], reviewedPacksAnywhere: ["coding-1-depth-fall-2026"], draftPhases: [], boundPackLoops: [loop("coding-1-depth-fall-2026", "1", "csta.depth.1.ap.11")] },
        missing: [],
      }),
      depthRow("u.coding.aivo.k.own-scope", { skills: [{ id: "aivo.coding.k.own", label: "y", graph: "k12w2-coding-k-8", graphStatus: "reviewed", evidenceStatements: 1, prerequisites: [], entryPoint: true }] }),
      depthRow("u.coding.adult", { grade: "ADULT" }),
    ];
    return {
      universeDocs: [{ subject: "coding", version: "0.1.0-proposed", entries }],
      frameworkEditions: new Map([["csta.json", "CSTA K-12 Computer Science Standards (Revised 2017)"]]),
      catalogue: { skills: [skill("csta.depth.1.ap.11", "1", ["u.coding.csta.1a-ap-11"]), skill("aivo.coding.k.own", "K", ["u.coding.aivo.k.own-scope"])] },
      ledger: {
        denominators: { universeEntriesAdult: 1 },
        tutorLevels: { pixel: ["STANDARD", "SUPPORTED", "LOW_VERBAL"] },
        packInventory: [{ id: "coding-1-depth-fall-2026", version: "1.0.0", contentDigest: "a".repeat(64), reviewOfRecord: { kind: "owner_attested", date: "2026-11-16" } }],
      },
      depthBySubject: new Map([["coding", { entries: depth }]]),
      coverageBySubject: new Map([["coding", { entries: [{ id: "u.coding.csta.1a-ap-11", complete: true }, { id: "u.coding.aivo.k.own-scope", complete: false }] }]]),
      handoff: new Map([["csta.depth.1.ap.11", { items: 6, accepted: 0 }]]),
      graphs: new Map([["csta.depth.1.ap.11", { id: "coding-k12-depth", version: "1.0.0", status: "reviewed" }]]),
      handoffPresent: true,
      ...over,
    };
  };

  test("every Pre-K–12 objective is a row; ADULT entries never enter the denominator", () => {
    const doc = buildWorkOrder(inputs());
    assert.deepEqual(doc.rows.map((r) => r.id).sort(), ["u.coding.aivo.k.own-scope", "u.coding.csta.1a-ap-11"]);
    assert.equal(doc.totals.objectives, 2);
    assert.equal(doc.totals.adultCountedSeparately, 1);
    assert.equal(doc.totals.reviewedPlannerComplete, 1);
    assert.equal(doc.totals.remaining, 1);
  });

  test("a row carries authority and edition, the band anchor and sequence, exact serving revisions, levels and review of record", () => {
    const row = buildWorkOrder(inputs()).rows.find((r) => r.id === "u.coding.csta.1a-ap-11");
    assert.deepEqual(row.authority, { kind: "framework", jurisdiction: "US", framework: "CSTA", edition: "CSTA K-12 Computer Science Standards (Revised 2017)", code: "U.CODING.CSTA.1A-AP-11", url: "https://example.invalid/csta.pdf" });
    assert.deepEqual(row.anchor, { grade: "K", bandFlag: "band_scope_sequence_pending", bandGrades: ["K", "1", "2"], sequencedGrades: ["1"], placement: "later_in_band" });
    assert.deepEqual(row.serving.packs, [{ id: "coding-1-depth-fall-2026", version: "1.0.0", contentDigest: "a".repeat(64), gradeLabel: "1", exactGrade: false, skillId: "csta.depth.1.ap.11", levels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"] }]);
    assert.deepEqual(row.loop.missingPhases, []);
    assert.deepEqual(row.loop.declaredLevelsNotBound, []);
    assert.deepEqual(row.review.packs, [{ id: "coding-1-depth-fall-2026", reviewOfRecord: { kind: "owner_attested", date: "2026-11-16" } }]);
    assert.equal(row.evidence.acceptedForImport, 0, "authored evidence slots are not import acceptance");
    assert.equal(row.remaining, false);
  });

  test("an AIVO-scope objective names AIVO as its authority and no external jurisdiction; an untaught one lists all seven phases as missing", () => {
    const row = buildWorkOrder(inputs()).rows.find((r) => r.id === "u.coding.aivo.k.own-scope");
    assert.equal(row.authority.kind, "aivo_scope");
    assert.equal(row.authority.jurisdiction, null);
    assert.match(row.authority.edition, /0\.1\.0-proposed/);
    assert.deepEqual(row.anchor, { grade: "K", bandFlag: null });
    assert.deepEqual(row.loop.missingPhases, SEVEN_PHASES);
    assert.deepEqual(row.loop.declaredLevelsNotBound, ["STANDARD", "SUPPORTED", "LOW_VERBAL"]);
    assert.equal(row.remaining, true);
  });

  test("the delta names newly complete and regressed objectives against the frozen base and keeps the denominator honest", () => {
    const baseline = {
      sha: "d".repeat(40),
      totals: { objectives: 3, reviewedPlannerComplete: 1, structuralComplete: 1 },
      entries: [
        { id: "u.coding.csta.1a-ap-11", subject: "coding", grade: "K", classification: "mapping_only", structuralComplete: false },
        { id: "u.coding.aivo.k.own-scope", subject: "coding", grade: "K", classification: "complete", structuralComplete: true },
        { id: "u.coding.removed", subject: "coding", grade: "K", classification: "mapping_only", structuralComplete: false },
      ],
    };
    const { delta } = buildWorkOrder(inputs(), baseline);
    assert.deepEqual(delta.newlyComplete.map((n) => n.id), ["u.coding.csta.1a-ap-11"]);
    assert.deepEqual(delta.newlyComplete[0].packs, ["coding-1-depth-fall-2026@1.0.0"]);
    assert.deepEqual(delta.regressed.map((n) => n.id), ["u.coding.aivo.k.own-scope"], "a loss is reported, never hidden");
    assert.deepEqual(delta.denominator, { before: 3, after: 2, added: [], removed: ["u.coding.removed"] });
  });

  test("the layout shards per subject and the index cites each shard's digest", () => {
    const files = layout(buildWorkOrder(inputs()));
    assert.deepEqual(Object.keys(files).sort(), ["work-order.json", "work-order.md", "work-order/coding.json"]);
    const index = JSON.parse(files["work-order.json"]);
    assert.equal(index.rows, undefined, "rows live in the shards");
    assert.equal(index.shards[0].rows, 2);
    assert.match(index.shards[0].sha256, /^[0-9a-f]{64}$/);
  });

  test("grade groups and the framework table", () => {
    assert.deepEqual(["PreK", "K", "2", "3", "5", "6", "8", "9", "12"].map(gradeGroupOf), ["PreK", "K-2", "K-2", "3-5", "3-5", "6-8", "6-8", "9-12", "9-12"]);
    assert.deepEqual(Object.keys(FRAMEWORK_AUTHORITY).sort(), ["C3", "CCSS-ELA", "CCSS-M", "CSTA", "NGSS"]);
  });
});
