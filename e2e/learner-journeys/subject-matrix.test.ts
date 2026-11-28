import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BAND_GROUPS, SUBJECTS, entryPath, getSubjectFixture, subjectCellKey, subjectMatrixCells } from "./subject-matrix.ts";

test("the matrix is the 16 subjects by the 4 band groups of the scoring package", () => {
  assert.equal(SUBJECTS.length, 16);
  assert.equal(new Set(SUBJECTS.map((s) => s.tutor)).size, 14);
  const source = readFileSync(new URL("../../packages/scoring/src/delivery-level.ts", import.meta.url), "utf8");
  assert.ok(source.includes(`export const GRADE_BAND_GROUPS = ${JSON.stringify(BAND_GROUPS).replace(/,/g, ", ")} as const;`));
  const full = subjectMatrixCells("full", 0);
  assert.equal(new Set(full.map(subjectCellKey)).size, 64);
});

test("four sample rotations cover the full matrix, one band per subject each", () => {
  const seen = new Set<string>();
  for (let rotation = 0; rotation < BAND_GROUPS.length; rotation++) {
    const sample = subjectMatrixCells("sample", rotation);
    assert.equal(sample.length, 16);
    assert.equal(new Set(sample.map((c) => c.subject)).size, 16);
    // Every band is exercised in every rotation.
    assert.deepEqual(new Set(sample.map((c) => c.band)), new Set(BAND_GROUPS));
    for (const cell of sample) seen.add(subjectCellKey(cell));
  }
  assert.deepEqual(seen, new Set(subjectMatrixCells("full", 0).map(subjectCellKey)));
  assert.throws(() => subjectMatrixCells("nightly", 0));
  assert.throws(() => subjectMatrixCells("sample", -1));
});

test("fixtures must match their band and stay on learner routes", () => {
  const cell = { subject: "music", tutor: "cadence", band: "6-8" } as const;
  const ok = { learnerId: "synthetic", pin: "2468", grade: "7" };
  assert.equal(getSubjectFixture({ "music/6-8": ok }, cell), ok);
  assert.equal(entryPath(cell, ok), "/learner/stage/cadence");
  assert.equal(entryPath(cell, { ...ok, entry: { todayTaskId: "t1" } }), null);
  assert.throws(() => getSubjectFixture({ "music/6-8": { ...ok, grade: "4" } }, cell), /6-8 grade/);
  assert.throws(() => getSubjectFixture({ "music/6-8": { ...ok, pin: "12" } }, cell), /pin/);
  assert.throws(() => getSubjectFixture({ "music/6-8": { ...ok, entry: { path: "https://x" } } }, cell), /learner route/);
  assert.throws(() => getSubjectFixture({}, cell), /music\/6-8/);
});
