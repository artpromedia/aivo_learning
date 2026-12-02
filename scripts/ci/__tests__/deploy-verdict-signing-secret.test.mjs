// The deploy verifies that the served-review verdict signing key reached the
// cluster before it rolls anything out.
//
// Why: learning-svc refuses to sign a review verdict without
// AIVO_REDTEAM_VERDICT_SECRET in a production-like environment, so a missing
// key refuses every lesson. The key is added by hand to a Vault doc that the
// ExternalSecret takes through `dataFrom.extract`, which reports Ready
// whatever fields the doc holds. Staging refused every lesson from Deploy 1251
// to Deploy 1265 and no step could say whether the key was there.
//
// These tests run the step's own script (read from the workflow file) against
// a stub kubectl, and hold the properties the step depends on: it runs before
// the rollout, it reads a length and never a value, and no environment that
// mounts the secret can skip it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const WORKFLOW = ".github/workflows/reusable-deploy.yml";
const STEP = "Verify served-review verdict signing secret (length only — fail closed)";
const SECRET = "aivo-test-bridge-secrets";
const KEY = "AIVO_REDTEAM_VERDICT_SECRET";

const parsed = spawnSync("python3", ["-c", `
import json, sys, yaml
print(json.dumps(yaml.safe_load(open(sys.argv[1]))))
`, join(root, WORKFLOW)], { encoding: "utf8" });
assert.equal(parsed.status, 0, parsed.stderr);
const steps = JSON.parse(parsed.stdout).jobs.deploy.steps;
const indexOf = (name) => steps.findIndex((s) => s.name === name);
const step = steps[indexOf(STEP)];

const manifestOf = (environment) => `infra/k8s/external-secrets/${environment}/externalsecrets.yaml`;

/** Run the step's script with a kubectl that answers `answer` (or fails) and records its arguments. */
function runStep(t, { manifest, answer = "0", kubectlExit = 0, namespace = "aivo-staging" }) {
  const dir = mkdtempSync(join(tmpdir(), "deploy-verdict-secret-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const calls = join(dir, "kubectl.calls");
  const kubectl = join(dir, "kubectl");
  writeFileSync(kubectl, `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "${calls}"
if [ "${kubectlExit}" -ne 0 ]; then
  echo 'Error from server (NotFound): secrets "${SECRET}" not found' >&2
  exit ${kubectlExit}
fi
printf '%s' "${answer}"
`);
  chmodSync(kubectl, 0o755);
  const result = spawnSync("bash", ["-c", step.run], {
    cwd: root,
    encoding: "utf8",
    env: { PATH: `${dir}:${process.env.PATH}`, NS: namespace, ES_PATH: manifest },
  });
  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
    calls: existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : [],
  };
}

test("the deploy checks the verdict signing key after the secret sync and before anything is applied", () => {
  assert.ok(step, `${WORKFLOW} has no step named "${STEP}"`);
  const sync = indexOf("Sync ExternalSecrets (apply + wait — fail closed)");
  const apply = indexOf("Apply (server-side)");
  assert.ok(sync >= 0 && apply >= 0, "the sync and apply steps this test orders against were renamed");
  assert.ok(indexOf(STEP) > sync, "the key can only be read after the ExternalSecret has synced");
  assert.ok(indexOf(STEP) < apply, "a missing key must stop the deploy before the rollout");
  // Same condition as the sync: where no manifest is applied there is no synced secret to read.
  assert.equal(step.if, steps[sync].if);
  assert.notEqual(step["continue-on-error"], true, "the check must block");
  assert.deepEqual(Object.keys(step.env).sort(), ["ES_PATH", "NS"]);
});

test("the step reads the length of the key and never its value", () => {
  const kubectlLines = step.run.split("\n").filter((line) => /\bkubectl\b/.test(line));
  assert.equal(kubectlLines.length, 1, "one kubectl read, so there is one place a value could leak from");
  const [read] = kubectlLines;
  assert.match(read, new RegExp(`get secret ${SECRET} -o go-template=`));
  const template = read.match(/go-template='([^']+)'/)?.[1] ?? "";
  // Every output action of the template is a length or the literal 0.
  const actions = [...template.matchAll(/\{\{\s*(.*?)\s*\}\}/g)].map((m) => m[1]);
  const printed = actions.filter((a) => !/^(if |else$|end$)/.test(a));
  assert.deepEqual(printed, [`len (index .data "${KEY}")`], "the template may print the length only");
  assert.doesNotMatch(read, /jsonpath|base64|-o\s+(yaml|json)\b|describe/, "no form of read that returns the value");
});

test("a synced secret without the key fails the deploy and says what to add and where", (t) => {
  const missing = runStep(t, { manifest: manifestOf("staging"), answer: "0" });
  assert.equal(missing.status, 1, missing.output);
  assert.match(missing.output, /::error title=Verdict signing secret missing::/);
  assert.match(missing.output, new RegExp(KEY));
  assert.match(missing.output, /aivo-staging\/test-bridge Vault doc/);
  assert.match(missing.output, /restart learning-svc/);
  assert.deepEqual(missing.calls.length, 1);
  assert.match(missing.calls[0], new RegExp(`^-n aivo-staging get secret ${SECRET} -o go-template=`));
});

test("a secret that carries the key passes and reports its length only", (t) => {
  const present = runStep(t, { manifest: manifestOf("staging"), answer: "88" });
  assert.equal(present.status, 0, present.output);
  assert.match(present.output, new RegExp(`${KEY} length=88 \\(base64 chars\\)`));
  assert.doesNotMatch(present.output, /::error/);
});

test("a secret that cannot be read fails closed instead of passing as unknown", (t) => {
  const unreadable = runStep(t, { manifest: manifestOf("staging"), kubectlExit: 1 });
  assert.equal(unreadable.status, 1, unreadable.output);
  assert.match(unreadable.output, /::error title=Verdict signing secret unreadable::/);
});

test("an environment whose manifest declares no such secret is left alone", (t) => {
  const production = runStep(t, { manifest: manifestOf("production"), namespace: "aivo-prod" });
  assert.equal(production.status, 0, production.output);
  assert.deepEqual(production.calls, [], "no cluster read where the secret is not declared");
  assert.match(production.output, /declares no aivo-test-bridge-secrets ExternalSecret/);
});

test("no environment that mounts the secret into learning-svc can skip the check", () => {
  // The step decides from the ExternalSecret manifest. If an environment's
  // learning-svc mounts the secret while its manifest does not declare it, the
  // step would skip exactly where the key is needed.
  const declares = (file) => /^\s*name:\s*aivo-test-bridge-secrets\s*$/m.test(readFileSync(join(root, file), "utf8"));
  let mounted = 0;
  for (const environment of ["staging", "production"]) {
    const values = readFileSync(join(root, `infra/helm/aivo-service/values-${environment}-learning-svc.yaml`), "utf8");
    const mounts = values.split("\n").some((line) => !/^\s*#/.test(line) && line.includes(SECRET));
    if (!mounts) continue;
    mounted += 1;
    assert.ok(declares(manifestOf(environment)),
      `${environment}: learning-svc mounts ${SECRET} but ${manifestOf(environment)} does not declare it, so the deploy would not verify ${KEY}`);
  }
  assert.ok(mounted >= 1, "staging mounts the secret today; if that moved, point this test at the new place");
});

test("the staging secret is synced by extract, which is why Ready does not prove the key", () => {
  // If this ExternalSecret ever names the key in `data:` with a `property`,
  // the sync itself fails on a missing key and the step becomes a second
  // check of the same thing: keep it or remove it on purpose, not by drift.
  const doc = spawnSync("python3", ["-c", `
import json, sys, yaml
docs = [d for d in yaml.safe_load_all(open(sys.argv[1])) if d and d.get("kind") == "ExternalSecret" and d["metadata"]["name"] == sys.argv[2]]
print(json.dumps(docs))
`, join(root, manifestOf("staging")), SECRET], { encoding: "utf8" });
  assert.equal(doc.status, 0, doc.stderr);
  const [externalSecret, ...rest] = JSON.parse(doc.stdout);
  assert.ok(externalSecret && rest.length === 0, "exactly one ExternalSecret of that name in staging");
  assert.deepEqual(externalSecret.spec.dataFrom, [{ extract: { key: "aivo-staging/test-bridge" } }]);
  assert.equal(externalSecret.spec.data, undefined);
});
