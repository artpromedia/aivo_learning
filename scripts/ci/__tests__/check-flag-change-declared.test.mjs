import assert from "node:assert/strict";
import { test } from "node:test";
import { changedKeys, declaredSection, isFlagFile, undeclared } from "../check-flag-change-declared.mjs";

test("flag files: the flag maps and staging/production values, nothing else", () => {
  assert.ok(isFlagFile("infra/k8s/web/base/feature-flags-configmap.yaml"));
  assert.ok(isFlagFile("infra/k8s/base/enterprise/feature-flags-configmap.yaml"));
  assert.ok(isFlagFile("infra/helm/aivo-service/values-staging-learning-svc.yaml"));
  assert.ok(isFlagFile("infra/helm/aivo-service/values-production.yaml"));
  assert.ok(!isFlagFile("infra/helm/aivo-service/values.yaml"));
  assert.ok(!isFlagFile("apps/web/src/lib/auth/access-entry.ts"));
});

test("an edited value is a change; a moved or re-commented line is not", () => {
  const flipped = ['-  AIVO_AUTH_ENTRY_V2: "false"', '+  AIVO_AUTH_ENTRY_V2: "true"'].join("\n");
  assert.deepEqual(changedKeys(flipped), ["AIVO_AUTH_ENTRY_V2"]);
  const moved = ['-  AIVO_AUTH_ENTRY_V2: "true"', '+  AIVO_AUTH_ENTRY_V2: "true" # rollout'].join("\n");
  assert.deepEqual(changedKeys(moved), []);
});

test("added and removed keys are changes; lower-case yaml keys are ignored", () => {
  const diff = ['+  AIVO_NEW_FLAG: "true"', '-  AIVO_OLD_FLAG: "true"', "+  replicas: 3", "+++ b/x.yaml"].join("\n");
  assert.deepEqual(changedKeys(diff), ["AIVO_NEW_FLAG", "AIVO_OLD_FLAG"]);
});

test("the declared section ends at the next heading", () => {
  const body = "## Summary\nx\n\n## Flag changes\n- AIVO_A on\n\n## Test plan\nAIVO_B";
  assert.equal(declaredSection(body).includes("AIVO_A"), true);
  assert.equal(declaredSection(body).includes("AIVO_B"), false);
  assert.equal(declaredSection("no heading"), null);
});

test("every changed key must be named, as a whole word, under the heading", () => {
  const changes = [{ file: "f.yaml", keys: ["AIVO_AUTH_ENTRY_V2", "AIVO_AUTH_ENTRY"] }];
  assert.deepEqual(undeclared(changes, ""), [
    { file: "f.yaml", key: "AIVO_AUTH_ENTRY_V2" },
    { file: "f.yaml", key: "AIVO_AUTH_ENTRY" },
  ]);
  assert.deepEqual(undeclared(changes, "## Flag changes\n`AIVO_AUTH_ENTRY_V2` false to true"), [
    { file: "f.yaml", key: "AIVO_AUTH_ENTRY" },
  ]);
  assert.deepEqual(undeclared(changes, "### Flag changes\nAIVO_AUTH_ENTRY_V2, AIVO_AUTH_ENTRY"), []);
});
