import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeTeachingScopeRegistry,
  EXACT_GRADES,
  MODALITIES,
  MODELS,
  OUTPUT_CSV,
  OUTPUT_JSON,
  ROW_STATES,
  SCHEMA,
  SUBJECTS,
  toCsv,
} from "../teaching-scope-registry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const INPUTS = [
  "docs/curriculum/k12-7/work-order.json",
  "docs/curriculum/k12-7/work-order",
  "docs/release/unserved-coverage-cells.generated.json",
  "ml/evals/coverage/supported-matrix.json",
  "services/model-serving-svc/src/model_serving_svc/serving_ceiling.py",
];

const registry = computeTeachingScopeRegistry({ repoRoot: REPO_ROOT });
const rowsOf = (r) => r.cells.flatMap((c) => MODELS.flatMap(({ modelId }) => MODALITIES.map((m) => ({ cell: c, modelId, modality: m, row: c.ownedModel[modelId][m] }))));

/** A copy of the generator's inputs with an edited supported matrix. */
function fixtureWith(editMatrix) {
  const root = mkdtempSync(path.join(tmpdir(), "teaching-scope-"));
  for (const rel of INPUTS) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    cpSync(path.join(REPO_ROOT, rel), path.join(root, rel), { recursive: true });
  }
  const file = path.join(root, "ml/evals/coverage/supported-matrix.json");
  const matrix = JSON.parse(readFileSync(file, "utf8"));
  editMatrix(matrix);
  writeFileSync(file, JSON.stringify(matrix));
  return root;
}

test("keeps 14 individual grades × 16 canonical subjects and every objective", () => {
  assert.equal(registry.schema, SCHEMA);
  assert.equal(EXACT_GRADES.length, 14);
  assert.equal(SUBJECTS.length, 16);
  assert.equal(registry.cells.length, 224);
  assert.equal(new Set(registry.cells.map((c) => c.cellId)).size, 224);
  assert.equal(registry.denominators.rows, 224 * MODELS.length * MODALITIES.length);
  assert.equal(registry.cells.reduce((n, c) => n + c.objectives.anchored, 0), registry.denominators.objectives);
  assert.equal(registry.denominators.objectives, 4428);
});

test("Pre-K is its own grade, and reading/writing and executive-function/life are separate cells", () => {
  const prek = registry.cells.filter((c) => c.grade === "PRE_K");
  const k = registry.cells.filter((c) => c.grade === "K");
  assert.equal(prek.length, 16);
  assert.equal(k.length, 16);
  for (const c of prek) for (const { modelId } of MODELS) assert.equal(c.ownedModel[modelId].text.state, "missing", c.cellId);
  for (const subject of ["reading", "writing", "executive-function", "life"]) {
    assert.equal(registry.cells.filter((c) => c.subject === subject).length, 14, subject);
  }
  const reading = registry.cells.find((c) => c.cellId === "reading:4");
  const writing = registry.cells.find((c) => c.cellId === "writing:4");
  assert.notEqual(reading.objectives.idsSha256, writing.objectives.idsSha256);
  // Both read the same pooled ELA cell, and the reason says it cannot tell them apart.
  assert.equal(reading.ownedModel["aivo-tutor"].text.pooledSubject, "ela");
  assert.equal(writing.ownedModel["aivo-tutor"].text.pooledSubject, "ela");
});

test("each cell links to its objective rows and pins the exact id set", () => {
  for (const cell of registry.cells) {
    if (cell.objectives.anchored === 0) continue;
    const shard = JSON.parse(readFileSync(path.join(REPO_ROOT, cell.objectives.shard), "utf8"));
    const grade = cell.grade === "PRE_K" ? "PreK" : cell.grade;
    const ids = shard.rows.filter((r) => r.grade === grade).map((r) => r.id).sort();
    assert.equal(ids.length, cell.objectives.anchored, cell.cellId);
    assert.equal(createHash("sha256").update(ids.join("\n")).digest("hex"), cell.objectives.idsSha256, cell.cellId);
  }
});

test("published counts add up and every row is in a closed state", () => {
  const rows = rowsOf(registry);
  assert.equal(rows.length, registry.denominators.rows);
  const tally = Object.fromEntries(ROW_STATES.map((s) => [s, 0]));
  for (const { row } of rows) {
    assert.ok(ROW_STATES.includes(row.state));
    assert.ok(typeof row.reason === "string" && row.reason.length > 0);
    tally[row.state] += 1;
  }
  assert.deepEqual(registry.countsAcrossAllRows, tally);
  for (const { modelId } of MODELS) {
    for (const modality of MODALITIES) {
      const sum = Object.values(registry.counts[modelId][modality]).reduce((a, b) => a + b, 0);
      assert.equal(sum, 224, `${modelId} ${modality}`);
    }
  }
});

test("a row is served or evaluated only where the supported matrix says so, and never per grade", () => {
  const matrix = JSON.parse(readFileSync(path.join(REPO_ROOT, "ml/evals/coverage/supported-matrix.json"), "utf8"));
  for (const { cell, modelId, modality, row } of rowsOf(registry)) {
    if (modality !== "text") {
      const entry = matrix.pools[modelId].modalities[modality];
      if (!entry || entry.state === "unsupported") assert.equal(row.state, "missing", `${cell.cellId} ${modelId} ${modality}`);
      continue;
    }
    // Band-pooled evidence carries no per-grade sample count.
    assert.equal(row.perGradeSampleCount, null);
    if (row.state === "served" || row.state === "evaluated_limited" || row.state === "held") {
      const pooled = matrix.pools[modelId].cells.find((c) => c.subject === row.pooledSubject && c.gradeBand === row.pooledBand);
      assert.ok(pooled, `${cell.cellId} ${modelId} has a pooled cell`);
      const expected = { supported: "served", "evaluated-limited": "evaluated_limited", unsupported: "held" }[pooled.state];
      assert.equal(row.state, expected, cell.cellId);
    }
  }
  // The reasoner has no serving evaluation at all: it is identified separately and has no evaluated row.
  assert.deepEqual(registry.counts["aivo-reasoner"].text, { served: 0, evaluated_limited: 0, held: 0, missing: 224 });
});

test("the generator reports `served` when — and only where — the evidence says supported", () => {
  const root = fixtureWith((matrix) => {
    const cell = matrix.pools["aivo-tutor"].cells.find((c) => c.subject === "math" && c.gradeBand === "3-5");
    cell.state = "supported";
  });
  try {
    const fixture = computeTeachingScopeRegistry({ repoRoot: root });
    const served = rowsOf(fixture).filter((r) => r.row.state === "served");
    assert.deepEqual(served.map((r) => `${r.cell.cellId}/${r.modelId}/${r.modality}`).sort(), ["math:3/aivo-tutor/text", "math:4/aivo-tutor/text", "math:5/aivo-tutor/text"]);
    assert.equal(fixture.countsAcrossAllRows.served, 3);
    // Still band-pooled: a supported band is not three per-grade samples.
    for (const r of served) assert.equal(r.row.perGradeSampleCount, null);
    // Neighbouring grades, other subjects and the other model are untouched.
    assert.notEqual(fixture.cells.find((c) => c.cellId === "math:6").ownedModel["aivo-tutor"].text.state, "served");
    assert.equal(fixture.cells.find((c) => c.cellId === "math:4").ownedModel["aivo-reasoner"].text.state, "missing");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a new pooled cell for one subject does not qualify another subject or modality", () => {
  const root = fixtureWith((matrix) => {
    matrix.pools["aivo-tutor"].cells.push({
      subject: "ela",
      gradeBand: "9-12",
      language: "en",
      jurisdiction: "US",
      curriculum: "us-ccss",
      state: "evaluated-limited",
      reason: "fixture",
    });
  });
  try {
    const fixture = computeTeachingScopeRegistry({ repoRoot: root });
    const changed = fixture.cells.filter((c) => c.ownedModel["aivo-tutor"].text.state === "evaluated_limited").map((c) => c.cellId).sort();
    assert.deepEqual(changed, ["math:3", "math:4", "math:5", "reading:10", "reading:11", "reading:12", "reading:9", "writing:10", "writing:11", "writing:12", "writing:9"]);
    for (const c of fixture.cells) assert.equal(c.ownedModel["aivo-tutor"].speech.state, "missing");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the registry names the ceilings without copying who signed them", () => {
  assert.equal(registry.signedCeilings["aivo-tutor"].maxStage, "shadow");
  assert.deepEqual(registry.signedCeilings["aivo-tutor"].allowedDataClasses, ["synthetic"]);
  assert.deepEqual(registry.signedCeilings["aivo-reasoner"].allowedDataClasses, ["synthetic"]);
  assert.ok(registry.signedCeilings["aivo-tutor"].liftCondition.length > 20);
  assert.equal(JSON.stringify(registry).includes("@"), false, "no signer identity in the generated registry");
});

test("the committed registry and matrix are current", () => {
  assert.equal(readFileSync(path.join(REPO_ROOT, OUTPUT_JSON), "utf8"), `${JSON.stringify(registry, null, 2)}\n`);
  const csv = toCsv(registry);
  assert.equal(readFileSync(path.join(REPO_ROOT, OUTPUT_CSV), "utf8"), csv);
  assert.equal(csv.trimEnd().split("\n").length, 225);
});
