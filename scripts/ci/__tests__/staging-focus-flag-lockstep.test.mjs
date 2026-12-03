// The fleet Focus flag on staging is read in four places that must agree:
//
//   - the web overlay (aivo-web-flags), which decides whether a NEW browser
//     Focus session may start and what the public /focus page shows;
//   - the two Helm staging values files the backend services deploy from;
//   - the staging fixture lane, whose strict-lock journey starts a real
//     browser Focus session and is refused FOCUS_UNAVAILABLE with the flag off
//     (apps/web/src/server/services/focus/browserSessions.ts; no staging path
//     writes a tenant override);
//   - the release persona gate, whose S16 check is told what /focus shows.
//
// 2026-11-27 to 2026-12-02: the INFRA-0 staging profile turned the flag off
// while the journey stayed in the lane, and nothing in CI objected.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const FLAG = "AIVO_FEATURE_FOCUS_SESSIONS";
const DEVICE_TIER_FLAGS = ["AIVO_FEATURE_FOCUS_IOS_SHIELDS", "AIVO_FEATURE_FOCUS_ANDROID_PINNING", "AIVO_FEATURE_FOCUS_MANAGED_ANDROID"];
const WEB_STAGING_OVERLAY = "infra/k8s/web/overlays/staging/kustomization.yaml";
const HELM_DIR = "infra/helm/aivo-service";
const HELM_STAGING = [`${HELM_DIR}/values-staging.yaml`, `${HELM_DIR}/values-staging-billing-svc.yaml`];
const GATE = ".github/workflows/adaptive-persona-release-gate.yml";
const PLAYWRIGHT_CONFIG = "e2e/playwright.config.ts";
const FOCUS_JOURNEY = "focus-browser-strict-lock";

/** Lines that are not comments. */
const liveLines = (text) => text.split("\n").filter((line) => !/^\s*#/.test(line));

/** Every value a kustomize JSON patch gives `/data/<name>` in an overlay. */
function overlayValues(text, name) {
  const pattern = new RegExp(`path:\\s*/data/${name}\\s*,\\s*value:\\s*"([^"]*)"`);
  return liveLines(text).map((line) => pattern.exec(line)?.[1]).filter((value) => value !== undefined);
}

/** Every value a Helm values file or a ConfigMap gives the key `<name>`. */
function mapValues(text, name) {
  const pattern = new RegExp(`^\\s+${name}:\\s*"?([^"\\s#]*)"?\\s*(?:#.*)?$`);
  return liveLines(text).map((line) => pattern.exec(line)?.[1]).filter((value) => value !== undefined);
}

function single(values, where) {
  assert.equal(values.length, 1, `${where} must set ${FLAG} exactly once, found ${values.length}`);
  assert.ok(values[0] === "true" || values[0] === "false", `${where} must set ${FLAG} to "true" or "false"`);
  return values[0];
}

/** The staging web overlay's value. Read inside each test, so a malformed overlay fails a named test. */
const overlayValue = () => single(overlayValues(read(WEB_STAGING_OVERLAY), FLAG), WEB_STAGING_OVERLAY);

test("the Helm staging values carry the web overlay's value for the fleet Focus flag", () => {
  const overlay = overlayValue();
  for (const rel of HELM_STAGING) {
    assert.equal(single(mapValues(read(rel), FLAG), rel), overlay, `${rel} disagrees with ${WEB_STAGING_OVERLAY}`);
  }
});

test("the flag is on for staging while the strict-lock journey runs in the staging fixture lane", () => {
  const config = read(PLAYWRIGHT_CONFIG);
  const lane = /const STAGING_FIXTURE_SPECS =\s*\n?\s*(\/.*\/);/.exec(config);
  assert.ok(lane, `${PLAYWRIGHT_CONFIG} must define STAGING_FIXTURE_SPECS`);
  if (!lane[1].includes(FOCUS_JOURNEY)) return;
  assert.equal(
    overlayValue(),
    "true",
    `${FOCUS_JOURNEY} is in STAGING_FIXTURE_SPECS, and a new browser Focus session is refused FOCUS_UNAVAILABLE ` +
      `while ${FLAG} is off. Turn the flag on in ${WEB_STAGING_OVERLAY} and the Helm staging values, or take the ` +
      `journey out of the lane (and out of scripts/ci/staging-journeys-expected.json) in the same change.`,
  );
});

test("the device tiers stay off on staging: only the master gate is on", () => {
  const web = read(WEB_STAGING_OVERLAY);
  for (const name of DEVICE_TIER_FLAGS) {
    assert.deepEqual(overlayValues(web, name).filter((value) => value !== "false"), [], `${WEB_STAGING_OVERLAY} turns ${name} on`);
    for (const rel of HELM_STAGING) {
      assert.deepEqual(mapValues(read(rel), name).filter((value) => value !== "false"), [], `${rel} turns ${name} on`);
    }
  }
});

test("no production values file and no base map turns the fleet Focus flag on", () => {
  const files = [
    "infra/k8s/web/base/feature-flags-configmap.yaml",
    "infra/k8s/base/enterprise/feature-flags-configmap.yaml",
    ...fs.readdirSync(path.join(ROOT, HELM_DIR)).filter((name) => /^values-production.*\.ya?ml$/.test(name)).map((name) => `${HELM_DIR}/${name}`),
  ];
  assert.ok(files.length > 3, "the production values files were not found");
  for (const rel of files) {
    assert.deepEqual(mapValues(read(rel), FLAG).filter((value) => value !== "false"), [], `${rel} turns ${FLAG} on`);
  }
  const production = read("infra/k8s/web/overlays/production/kustomization.yaml");
  assert.deepEqual(overlayValues(production, FLAG).filter((value) => value !== "false"), [], "the production web overlay turns the flag on");
});

test("the persona gate's default Focus state is the staging overlay's, and S16 receives the input as given", () => {
  const gate = read(GATE);
  const input = /\n      focus_public_state:\n((?:        .*\n)+)/.exec(gate);
  assert.ok(input, `${GATE} must declare the focus_public_state dispatch input`);
  assert.match(input[1], /type: choice/);
  assert.match(input[1], /options: \[available, unavailable\]/);
  const overlay = overlayValue();
  const expected = overlay === "true" ? "available" : "unavailable";
  assert.match(
    input[1],
    new RegExp(`default: ${expected}\\n`),
    `the default must be "${expected}": ${WEB_STAGING_OVERLAY} sets ${FLAG} to "${overlay}"`,
  );
  const job = gate.slice(gate.indexOf("\n  adaptive-persona-staging-e2e:"), gate.indexOf("\n  adaptive-persona-staging-receipt:"));
  const step = job.slice(job.indexOf("- name: Run S1–S16 through the staging user interface"), job.indexOf("- name: Run the existing WS8 service diagnostics"));
  assert.ok(step.length > 0, "the S1–S16 step was not found");
  // No `|| 'available'`: an undeclared state must fail S16, not pass as a guess.
  assert.match(step, /\n          E2E_FOCUS_PUBLIC_STATE: \$\{\{ inputs\.focus_public_state \}\}\n/);
});

test("S16 asks for the declared state and the helper accepts exactly the gate's two options", () => {
  const spec = read("e2e/tests/adaptive-persona.spec.ts");
  assert.match(spec, /await publicTruth\(page, focusPublicState\(\)\);/);
  const helper = read("e2e/utils/focus-public-state.ts");
  assert.match(helper, /export const FOCUS_PUBLIC_STATE_ENV = "E2E_FOCUS_PUBLIC_STATE";/);
  assert.match(helper, /const STATES: readonly FocusPublicState\[\] = \["available", "unavailable"\];/);
});
