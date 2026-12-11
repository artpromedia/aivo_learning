import assert from "node:assert/strict";
import test from "node:test";
import { buildDiscoveryRows, candidateEvidence } from "../src/services/discovery-result-builder.js";
import { scoreDiscoveryResponse, type DiscoveryIssue } from "../src/services/discovery-studio-scoring.js";

const answer = { kind: "choice" as const, selected: ["one"] };

function item(id: string, calibrationVersion: string | null, section: DiscoveryIssue["section"] = "ela.reading"): DiscoveryIssue {
  return {
    activity: {
      schemaVersion: "aivo.discovery.activity/1", id, domain: "English language arts", strand: "Vocabulary",
      skillId: "work-" + id, prompt: "Choose a word for a color.", supports: ["aac"],
      interaction: { kind: "choice", options: [{ id: "one", label: "Blue" }, { id: "two", label: "Walk" }],
        minSelections: 1, maxSelections: 1 },
    },
    section, choiceIds: ["blue", "walk"], supportedRetest: false, bankItemId: "bank-" + id,
    bankSkillId: "vocab", gradeBand: "4", bankVersion: "v1", bankHash: "snapshot", bankContentHash: "content",
    graphSkillId: null, contentLanguage: "es", placementLanguage: { requestedLocale: "es", source: null, subjects: {} },
    difficulty: 0, discrimination: 1, guessing: 0, calibrationVersion, evidenceScope: "reviewed",
    privateRubric: { expected: answer },
    cursor: {
      bankRef: { bankId: "core", bankVersion: "v1", itemPoolSnapshotHash: "snapshot" }, itemsAnswered: 0,
      discovery: { coverageBlueprint: { version: "v1", hash: "bp" }, sectionOrder: [section], current: section,
        sections: {}, pauses: [], breaksTaken: 0, paused: false, runSeed: {} },
    },
    provenance: { source: "reviewed_bank", model: null, modelVersion: null, deploymentId: null,
      receiptId: null, promptVersion: null, fallbackReason: null },
  };
}

function scored(issue: DiscoveryIssue) {
  return { issue, score: scoreDiscoveryResponse(issue, answer) };
}

test("an uncalibrated translation can receive feedback without establishing placement", () => {
  for (const label of ["uncalibrated-for-es", " provisional:test ", "SEED_v2", "  ", null]) {
    const { score } = scored(item("one", label));
    assert.equal(score.credit, 1);
    assert.equal(score.independent, true);
    assert.equal(score.eligibleForPlacement, false, String(label));
  }
});

test("finalization revalidates stored eligibility when all translated items had provisional priors", () => {
  const history = ["one", "two"].map(id => {
    const issue = item(id, "uncalibrated-for-es");
    const score = { ...scoreDiscoveryResponse(issue, answer), eligibleForPlacement: true };
    return { issue, score };
  });
  assert.equal(candidateEvidence(history).some(row => row.eligibleForPlacement), false);
  const [row] = buildDiscoveryRows(history);
  assert.equal(row.status, "provisional");
  assert.match(row.evidence, /0 independent reviewed/);
  assert.deepEqual(row.sourceRefs, ["one", "two"]);
});

test("reading and writing with the same strand cannot combine to establish a starting grade", () => {
  const history = [scored(item("read", "calibrated-for-es@run1")), scored(item("write", "authored", "ela.writing"))];
  const rows = buildDiscoveryRows(history);
  assert.deepEqual(rows.map(row => row.status), ["provisional", "provisional"]);
  assert.deepEqual(rows.map(row => row.sourceRefs), [["read"], ["write"]]);
  assert.notEqual(rows[0].key, rows[1].key);
});

test("AAC and reviewed local calibration retain independent instructional evidence without measuring a grade", () => {
  const history = ["one", "two"].map(id => scored(item(id, "calibrated-for-es@run1")));
  assert.ok(candidateEvidence(history).every(row => row.eligibleForPlacement));
  const [row] = buildDiscoveryRows(history);
  assert.equal(row.status, "instructional_start");
  assert.equal(row.measurement, undefined);
});

test("an old eligibility flag cannot turn a supported, inaccessible or supplemental attempt into independent work", () => {
  const original = scored(item("one", "authored"));
  const { issue, score } = original;
  const history = [
    { issue: { ...issue, supportedRetest: true }, score },
    { issue, score: { ...score, barrier: true } },
    { issue, score: { ...score, credit: null } },
    { issue: { ...issue, activity: { ...issue.activity, supports: ["readPassage" as const] } }, score },
    { issue: { ...issue, evidenceScope: "supplemental" as const }, score },
    { issue: { ...issue, section: "sel" as const }, score },
  ];
  for (const serving of history) {
    assert.equal(candidateEvidence([serving])[0].eligibleForPlacement, false);
    assert.match(buildDiscoveryRows([serving])[0].evidence, /0 independent reviewed/);
  }
});
