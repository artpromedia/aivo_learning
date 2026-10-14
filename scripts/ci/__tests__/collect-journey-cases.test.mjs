import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collectJourneyCases } from "../collect-journey-cases.mjs";

const manifestBytes = readFileSync(new URL("../../../docs/release/p07-journey-producers.json", import.meta.url));
const requirementsBytes = readFileSync(new URL("../../../docs/release/production-certificate-requirements.json", import.meta.url));
const declaration = JSON.parse(manifestBytes).producers[0];
const root = "/fixture/repo";
const report = () => ({ success: true, startTime: 1_760_000_000_000, numTotalTests: 3, numPassedTests: 3, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0, testResults: [{ name: `${root}/${declaration.cases[0].spec}`, status: "passed", assertionResults: declaration.cases.map(({ title }) => ({ fullName: title, status: "passed" })) }] });
const collect = (doc = report(), overrides = {}) => collectJourneyCases({ reportBytes: JSON.stringify(doc), manifestBytes, requirementsBytes, checkId: declaration.checkId, repoRoot: root, identity: { sha: "a".repeat(40), runId: "123", attempt: "2", workflowPath: declaration.workflowPath, source: declaration.source, observedAt: new Date(1_760_000_001_000).toISOString() }, ...overrides });

test("collects all canonical named cases and immutable source digests without claiming provenance", () => {
  const record = collect();
  assert.equal(record.workflowRun.attempt, 2);
  assert.deepEqual(Object.values(record.cases)[0], Object.fromEntries(declaration.cases.map(({title}) => [title, "passed"])));
  assert.match(record.collection.reportSha256, /^[a-f0-9]{64}$/);
  assert.equal(record.collection.provenance, "requires-independent-actions-verification");
});
for (const [name, mutate] of [
  ["missing named case", (doc) => { doc.testResults[0].assertionResults.pop(); doc.numTotalTests = doc.numPassedTests = 2; }],
  ["failed case", (doc) => { doc.testResults[0].assertionResults[0].status = "failed"; }],
  ["skipped case", (doc) => { doc.testResults[0].assertionResults[0].status = "pending"; }],
  ["todo case", (doc) => { doc.numTodoTests = 1; }],
  ["runtime error", (doc) => { doc.numRuntimeErrorTestSuites = 1; }],
  ["duplicate case", (doc) => { doc.testResults[0].assertionResults[1] = doc.testResults[0].assertionResults[0]; }],
  ["retry", (doc) => { doc.testResults[0].assertionResults[0].retryReasons = ["timeout"]; }],
  ["count-only success", (doc) => { doc.testResults = []; }],
  ["duplicate file", (doc) => { doc.testResults.push(doc.testResults[0]); }],
  ["failed suite", (doc) => { doc.testResults[0].status = "failed"; }],
  ["misreported totals", (doc) => { doc.numPassedTests = 500; }],
  ["outside repo", (doc) => { doc.testResults[0].name = "/outside/test.ts"; }],
  ["wrong file", (doc) => { doc.testResults[0].name += ".wrong"; }],
]) test(`refuses ${name}`, () => { const doc = report(); mutate(doc); assert.throws(() => collect(doc)); });

test("refuses caller-controlled incomplete run identities and alternate declarations", () => {
  for (const identity of [{}, { sha: "short" }, { runId: "0" }, { attempt: "0" }, { workflowPath: "attacker.yml" }]) assert.throws(() => collect(report(), { identity }));
  const manifest = JSON.parse(manifestBytes);
  manifest.producers[0].cases[0].spec = "other.test.ts";
  assert.throws(() => collect(report(), { manifestBytes: JSON.stringify(manifest) }));
});
