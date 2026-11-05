import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkOverlays, configMapPatchData } from "../check-platform-admin-cf-access.mjs";

const overlay = (data) => `
patches:
  - target: { kind: Deployment, name: web-platform-admin }
    patch: |
      - op: replace
        path: /spec/replicas
        value: 1
  - target: { kind: ConfigMap, name: web-platform-admin-config }
    patch: |
      apiVersion: v1
      kind: ConfigMap
      metadata:
        name: web-platform-admin-config
      data:
${Object.entries(data).map(([k, v]) => `        ${k}: "${v}"`).join("\n")}
`;

function fixture(prod, staging) {
  const root = mkdtempSync(path.join(tmpdir(), "cf-access-gate-"));
  for (const [env, body] of [["production", prod], ["staging", staging]]) {
    const dir = path.join(root, "infra/k8s/web/platform-admin/overlays", env);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "kustomization.yaml"), body);
  }
  return root;
}

test("parses the ConfigMap patch data", () => {
  assert.deepEqual(configMapPatchData(overlay({ CF_ACCESS_ENFORCE: "true", A: "b" })), { CF_ACCESS_ENFORCE: "true", A: "b" });
});

test("fails when production leaves enforcement off (the 4 Nov finding)", () => {
  const root = fixture(overlay({ CF_ACCESS_TEAM_DOMAIN: "aivo.cloudflareaccess.com" }), overlay({ AIVO_DEPLOY_ENV: "staging" }));
  const problems = checkOverlays(root);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /CF_ACCESS_ENFORCE/);
});

test("fails when production sets it to false explicitly", () => {
  const root = fixture(
    overlay({ CF_ACCESS_TEAM_DOMAIN: "aivo.cloudflareaccess.com", CF_ACCESS_ENFORCE: "false" }),
    overlay({ AIVO_DEPLOY_ENV: "staging" }),
  );
  assert.match(checkOverlays(root).join(" "), /CF_ACCESS_ENFORCE/);
});

test("fails when staging is not labelled staging", () => {
  const root = fixture(overlay({ CF_ACCESS_TEAM_DOMAIN: "x", CF_ACCESS_ENFORCE: "true" }), overlay({}));
  assert.match(checkOverlays(root).join(" "), /staging overlay/);
});

test("passes on enforced production and labelled staging", () => {
  const root = fixture(
    overlay({ CF_ACCESS_TEAM_DOMAIN: "aivo.cloudflareaccess.com", CF_ACCESS_ENFORCE: "true", AIVO_DEPLOY_ENV: "production" }),
    overlay({ AIVO_DEPLOY_ENV: "staging" }),
  );
  assert.deepEqual(checkOverlays(root), []);
});

test("the repository's own overlays pass", () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
  assert.deepEqual(checkOverlays(root), []);
});
