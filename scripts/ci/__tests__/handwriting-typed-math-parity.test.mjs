// HW-L1-4: the handwriting evaluation scores readings with a Python port of
// compareTypedMath (ml/evals/handwriting_ink/typed_math.py). This test holds
// the TypeScript to the verdicts in typed_math_parity.json; the ml pytest run
// holds the port to the same file. A change to the product's equivalence rule
// that is not carried into the evaluation, or the other way round, fails here
// or there. Run with --experimental-strip-types (the source is TypeScript).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const PARITY = path.join(ROOT, "ml/evals/handwriting_ink/typed_math_parity.json");
const SOURCE = path.join(ROOT, "packages/scoring/src/math-equivalence.ts");

test("compareTypedMath gives the verdicts the evaluation's port is held to", async () => {
  const { compareTypedMath } = await import(pathToFileURL(SOURCE).href);
  const { cases } = JSON.parse(fs.readFileSync(PARITY, "utf8"));
  assert.ok(cases.length >= 60, "the parity set keeps its breadth");
  const statuses = new Set(cases.map((c) => c.expected));
  for (const s of ["equivalent", "not_equivalent", "not_simplified", "unreadable"]) {
    assert.ok(statuses.has(s), `the parity set covers ${s}`);
  }
  const mismatches = cases
    .map((c) => ({ c, got: compareTypedMath(c.response, c.accepted, c.opts ?? {}).status }))
    .filter(({ c, got }) => got !== c.expected)
    .map(({ c, got }) => `${JSON.stringify(c.response)} vs ${JSON.stringify(c.accepted)} ${JSON.stringify(c.opts ?? {})}: file says ${c.expected}, TypeScript says ${got}`);
  assert.deepEqual(mismatches, [], "update typed_math.py and typed_math_parity.json together with math-equivalence.ts");
});
