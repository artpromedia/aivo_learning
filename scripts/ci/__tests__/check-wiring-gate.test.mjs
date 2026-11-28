import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractAddedExportsFromDiff,
  isScopedSourceFile,
  runSelfTest,
} from "../check-wiring-gate.mjs";

test("check-wiring-gate self-test catches unwired & test-only exports and accepts wired or allowlisted exports", () => {
  assert.doesNotThrow(() => runSelfTest());
});

test("extractAddedExportsFromDiff scopes to non-test packages/*/src and services/*/src files only", () => {
  assert.equal(isScopedSourceFile("packages/scoring/src/delivery.ts"), true);
  assert.equal(isScopedSourceFile("services/ai-svc/src/ai_svc/services/bridge.py"), true);
  assert.equal(isScopedSourceFile("packages/scoring/src/__tests__/delivery.test.ts"), false);
  assert.equal(isScopedSourceFile("packages/scoring/src/index.ts"), false);
  assert.equal(isScopedSourceFile("apps/web/src/app/page.tsx"), false);

  const diff = [
    "+++ b/packages/scoring/src/delivery.ts",
    "-export function existingFn(a: number) {}",
    "+export function existingFn(a: number, b?: number) {}",
    "+export function computeV2Band() { return 4; }",
    "+export const POLICY_V2 = 2;",
    "+++ b/services/ai-svc/src/ai_svc/services/bridge.py",
    "+def _internal_helper(): pass",
    "+async def invoke_bridge(): pass",
    "+++ b/packages/scoring/src/__tests__/delivery.test.ts",
    "+export function testOnlyHelper() {}",
  ].join("\n");

  const found = extractAddedExportsFromDiff(diff);
  assert.deepEqual(found, [
    { file: "packages/scoring/src/delivery.ts", symbol: "computeV2Band" },
    { file: "packages/scoring/src/delivery.ts", symbol: "POLICY_V2" },
    { file: "services/ai-svc/src/ai_svc/services/bridge.py", symbol: "invoke_bridge" },
  ]);
});
