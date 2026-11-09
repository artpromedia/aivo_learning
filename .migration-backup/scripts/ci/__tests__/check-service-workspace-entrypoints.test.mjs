/**
 * check-service-workspace-entrypoints.test.mjs — the gate must catch every
 * planted source-entry shape, stay quiet on compiled entries, resolve the
 * runtime entry the way Node does (exports beat main), and pass on the real
 * repository at HEAD.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateRepo, runSelfTest, runtimeEntry } from "../check-service-workspace-entrypoints.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

test("runtimeEntry prefers exports['.'] conditions over main, in Node's order", () => {
  assert.equal(runtimeEntry({ main: "dist/index.js" }), "dist/index.js");
  assert.equal(runtimeEntry({ main: "dist/index.js", exports: "./src/index.ts" }), "./src/index.ts");
  assert.equal(runtimeEntry({ exports: { ".": "./dist/a.js" } }), "./dist/a.js");
  assert.equal(
    runtimeEntry({ exports: { ".": { types: "./src/index.ts", import: "./dist/index.js", default: "./src/index.ts" } } }),
    "./dist/index.js",
  );
  assert.equal(runtimeEntry({ exports: { ".": { require: "./dist/index.cjs" } } }), "./dist/index.cjs");
  assert.equal(runtimeEntry({ exports: { import: "./dist/flat.js" } }), "./dist/flat.js");
  assert.equal(runtimeEntry({}), null);
});

test("self-test: planted offenders caught, healthy shapes quiet", () => {
  assert.equal(runSelfTest(), true);
});

test("real repository at HEAD has no service runtime dep resolving to TypeScript source", () => {
  const { checked, offenders } = evaluateRepo(REPO_ROOT);
  assert.ok(checked > 0, "expected at least one service→workspace runtime dependency");
  assert.deepEqual(offenders, []);
});
