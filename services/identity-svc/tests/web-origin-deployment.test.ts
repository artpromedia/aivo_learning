import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { assertBootEnv } from "../../../packages/security/src/boot-env.js";
import { parseYamlDocuments } from "../../../scripts/ci/check-network-policy-render.mjs";
import { bootEnvContract } from "../src/boot-env.js";
import { canonicalWebOrigin } from "../src/lib/auth-abuse.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));

for (const [environment, origin] of [
  ["staging", "https://app.staging.aivolearning.com"],
  ["production", "https://app.aivolearning.com"],
]) {
  test(`${environment} identity Deployment supplies the canonical recovery origin`, () => {
    const chart = "infra/helm/aivo-service";
    const rendered = execFileSync("helm", [
      "template", "identity-svc", chart,
      "--namespace", `aivo-${environment}`,
      "-f", `${chart}/values-${environment}.yaml`,
      "-f", `${chart}/values-${environment}-identity-svc.yaml`,
      "--set", "serviceName=identity-svc",
      "--set", "image.repository=ghcr.io/artpromedia/aivo-identity-svc",
      "--set", `image.digest=sha256:${"a".repeat(64)}`,
    ], { cwd: root, encoding: "utf8" });
    const deployment = parseYamlDocuments(rendered).find(
      (document: any) => document.kind === "Deployment",
    );
    const container = deployment.spec.template.spec.containers.find(
      (candidate: any) => candidate.name === "identity-svc",
    );
    const env = Object.fromEntries(container.env.map(
      (entry: { name: string; value: string }) => [entry.name, entry.value],
    ));
    assert.equal(env.WEB_APP_URL, origin);
    assert.equal(canonicalWebOrigin(env), origin);
    assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "postgresql://localhost/identity_origin_test",
        COMMS_SVC_URL: "http://comms-svc:3000",
        ...env,
      },
    });
    assert.equal(container.readinessProbe.httpGet.path, "/ready");
    assert.equal(container.livenessProbe.httpGet.path, "/health");
    assert.equal(container.startupProbe.httpGet.path, "/health");
  });

  test(`${environment} identity boot retains APP_URL fallback and WEB_APP_URL precedence`, () => {
    const env = {
      NODE_ENV: environment,
      DATABASE_URL: "postgresql://localhost/identity_origin_test",
      COMMS_SVC_URL: "http://comms-svc:3000",
      APP_URL: origin,
    };
    for (const WEB_APP_URL of [undefined, ""]) {
      const fallback = { ...env, WEB_APP_URL };
      assertBootEnv(bootEnvContract, { env: fallback });
      assert.equal(canonicalWebOrigin(fallback), origin);
    }
    const override = { ...env, WEB_APP_URL: "https://override.example.test" };
    assertBootEnv(bootEnvContract, { env: override });
    assert.equal(canonicalWebOrigin(override), override.WEB_APP_URL);
  });

  test(`${environment} identity boot rejects missing both origin settings`, () => {
    const env = {
      NODE_ENV: environment,
      DATABASE_URL: "postgresql://localhost/identity_origin_test",
      COMMS_SVC_URL: "http://comms-svc:3000",
    };
    assert.throws(() => {
      assertBootEnv(bootEnvContract, { env });
      canonicalWebOrigin(env);
    }, /configured canonical origin/);
  });

  test(`${environment} recovery origin still rejects unsafe configuration`, () => {
    for (const value of [
      "http://app.example.test",
      "https://user:pass@app.example.test",
      "https://app.example.test/reset",
      "https://app.example.test?next=elsewhere",
      "https://app.example.test/#fragment",
      "not-a-url",
    ]) {
      assert.throws(() => canonicalWebOrigin({ NODE_ENV: environment, WEB_APP_URL: value }));
      assert.throws(() => canonicalWebOrigin({ NODE_ENV: environment, APP_URL: value }));
      assert.throws(() => canonicalWebOrigin({ NODE_ENV: environment, WEB_APP_URL: value, APP_URL: origin }));
    }
  });
}

test("local identity development retains its localhost origin fallback", () => {
  assert.equal(canonicalWebOrigin({ NODE_ENV: "development" }), "http://localhost:3000");
});
