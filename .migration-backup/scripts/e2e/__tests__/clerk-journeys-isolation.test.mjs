/**
 * Isolation guard for e2e/tests/staging/clerk-adult-journeys.spec.ts. Run
 * 38675319380 lost J17 because it read a module-level object J2/J5 wrote in
 * an earlier worker process (Playwright discards the worker after a failing
 * test). Every journey must establish its own fixture and exchange.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SPEC = join(dirname(fileURLToPath(import.meta.url)), "../../../e2e/tests/staging/clerk-adult-journeys.spec.ts");
const src = readFileSync(SPEC, "utf8");

function testBody(id) {
  const start = src.indexOf(`test("${id} `);
  assert.ok(start > -1, `${id} must exist`);
  const next = src.indexOf("\n  test(", start + 1);
  return src.slice(start, next === -1 ? undefined : next);
}

test("no module-level mutable state is written from inside a journey", () => {
  const moduleObjects = [...src.matchAll(/^(?:const|let)\s+(\w+)\s*(?::[^=]+)?=\s*(?:\{\s*\}|\[\s*\]|new Map\(|new Set\()/gm)].map((m) => m[1]);
  const moduleLets = [...src.matchAll(/^let\s+(\w+)/gm)].map((m) => m[1]);
  const offenders = [...new Set([...moduleObjects, ...moduleLets])].filter((name) =>
    new RegExp(`\\b${name}(?:\\.\\w+|\\[[^\\]]+\\])?\\s*(?:\\?\\?=|\\|\\|=|=(?!=)|\\.push\\(|\\.set\\()`).test(
      src.slice(src.indexOf("test(")),
    ),
  );
  assert.deepEqual(offenders, [], `cross-test module state: ${offenders.join(", ")}`);
});

test("J17 seeds its own fixture and performs its own real exchange before asserting the link ledger", () => {
  const body = testBody("J17");
  const seed = body.indexOf("seedCohort(");
  const exchange = body.search(/signInWithClerk\w+\(/);
  const ledger = body.indexOf("clerkState(");
  assert.ok(seed > -1 && exchange > seed && ledger > exchange, "J17 order must be seed → real exchange → ledger read");
  assert.match(body, /toBe\(1\)/);
  assert.match(body, /toBe\(seed\.userId\)/);
  assert.match(body, /toBe\("active"\)/);
  assert.doesNotMatch(body, /parity|J2\/J5|test\.describe\.configure|serial/);
  assert.doesNotMatch(body.split("\n")[0], /mobile\/web parity/, "a DB invariant must not be titled device parity");
});
