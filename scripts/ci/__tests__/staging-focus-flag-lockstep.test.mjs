// The fleet Focus flag on staging is read in four places that must agree:
//
//   - the web overlay (aivo-web-flags), which decides whether a NEW browser
//     Focus session may start and what the public /focus page shows;
//   - the Helm staging values files the backend services deploy from;
//   - the strict-lock journey, which Deploy — Staging runs and which starts a
//     real browser Focus session. A start is refused FOCUS_UNAVAILABLE with
//     the flag off, with the v2 protocol flag off, or with a Focus kill
//     switch set (apps/web/src/server/services/focus/browserSessions.ts and
//     sessions.ts), and no seed, fixture route or journey writes the tenant
//     override that would admit it;
//   - the release persona gate, whose S16 check is told what /focus shows.
//
// 2026-11-27: the INFRA-0 staging profile turned the flag off while the
// journey stayed in the lane, and no check compared the two.
//
// The files are read as text. A setting written in a form these readers do
// not understand (a block-style patch op, a single-quoted value, an env list)
// fails the test: it would otherwise change what is deployed without being
// compared.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

const FLAG = "AIVO_FEATURE_FOCUS_SESSIONS";
const V2_FLAG = "AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL";
const DEVICE_TIER_FLAGS = ["AIVO_FEATURE_FOCUS_IOS_SHIELDS", "AIVO_FEATURE_FOCUS_ANDROID_PINNING", "AIVO_FEATURE_FOCUS_MANAGED_ANDROID"];
/** The global Focus kill and the per-flag kills derived from it (AIVO_KILL_FOCUS_SESSIONS and the rest). */
const FOCUS_KILL = "AIVO_KILL_FOCUS[A-Z0-9_]*";
const WEB_BASE = "infra/k8s/web/base/feature-flags-configmap.yaml";
const ENTERPRISE_BASE = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
const WEB_STAGING_OVERLAY = "infra/k8s/web/overlays/staging/kustomization.yaml";
const WEB_PRODUCTION_OVERLAY = "infra/k8s/web/overlays/production/kustomization.yaml";
const HELM_DIR = "infra/helm/aivo-service";
/** The two staging values files that must set the flag. Every other values-staging*.yaml is read too. */
const HELM_STAGING_REQUIRED = [`${HELM_DIR}/values-staging.yaml`, `${HELM_DIR}/values-staging-billing-svc.yaml`];
const GATE = ".github/workflows/adaptive-persona-release-gate.yml";
const FOCUS_SPEC = "e2e/tests/staging/focus-browser-strict-lock.spec.ts";
const EXPECTED_JOURNEYS = "e2e/fixtures/staging-journeys.expected.json";

const helmValuesFiles = (environment) =>
  fs
    .readdirSync(path.join(ROOT, HELM_DIR))
    .filter((name) => new RegExp(`^values-${environment}.*\\.ya?ml$`).test(name))
    .sort()
    .map((name) => `${HELM_DIR}/${name}`);

/** Lines that are not comments, without a trailing comment. */
const liveLines = (text) =>
  text
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .map((line) => line.replace(/\s+#.*$/, ""));

/** `key` is a regular expression source for the key: an exact name, or FOCUS_KILL. */
const mentions = (key) => new RegExp(`(?<![A-Z0-9_])(?:${key})(?![A-Z0-9_])`);

/**
 * Every `{ key, value }` a kustomize JSON patch gives `/data/<key>` in an
 * overlay, in file order. Throws on an op for that key it cannot read.
 */
function overlayOps(rel, key) {
  const op = new RegExp(`^\\s*-\\s*\\{\\s*op:\\s*(?:add|replace)\\s*,\\s*path:\\s*/data/(${key})\\s*,\\s*value:\\s*"([^"]*)"\\s*\\}\\s*$`);
  return liveLines(read(rel))
    .filter((line) => mentions(key).test(line))
    .map((line) => {
      const match = op.exec(line);
      assert.ok(
        match,
        `${rel}: this line names a Focus setting in a form this test does not read: ${line.trim()}\n` +
          `Write it as one line, { op: replace, path: /data/NAME, value: "..." }, so the value can be compared.`,
      );
      return { key: match[1], value: match[2] };
    });
}

/**
 * Every `{ key, value }` a Helm values file or a ConfigMap gives `<key>`, in
 * file order. Throws on a mention of that key it cannot read.
 */
function mapEntries(rel, key) {
  const entry = new RegExp(`^\\s+(${key}):\\s*"?([^"\\s]*)"?\\s*$`);
  return liveLines(read(rel))
    .filter((line) => mentions(key).test(line))
    .map((line) => {
      const match = entry.exec(line);
      assert.ok(
        match,
        `${rel}: this line names a Focus setting in a form this test does not read: ${line.trim()}\n` +
          `Write it as NAME: "value" on one line, so the value can be compared.`,
      );
      return { key: match[1], value: match[2] };
    });
}

const overlayValues = (rel, name) => overlayOps(rel, name).map((op) => op.value);
const mapValues = (rel, name) => mapEntries(rel, name).map((entry) => entry.value);

function single(values, where, name = FLAG) {
  assert.equal(values.length, 1, `${where} must set ${name} exactly once, found ${values.length}`);
  assert.ok(values[0] === "true" || values[0] === "false", `${where} must set ${name} to "true" or "false"`);
  return values[0];
}

/** The staging web overlay's value for the fleet flag. Read inside each test, so a malformed overlay fails a named test. */
const overlayValue = () => single(overlayValues(WEB_STAGING_OVERLAY, FLAG), WEB_STAGING_OVERLAY);

/** What the staging web ConfigMap ends up holding for `name`: the overlay's last op, else the base map's value. */
function stagingWebValue(name) {
  const fromOverlay = overlayValues(WEB_STAGING_OVERLAY, name);
  if (fromOverlay.length > 0) return fromOverlay[fromOverlay.length - 1];
  const fromBase = mapValues(WEB_BASE, name);
  return fromBase.length > 0 ? fromBase[fromBase.length - 1] : undefined;
}

/** A kill switch counts as set unless it is plainly off. */
const killIsOff = (value) => value === "false" || value === "0" || value === "";

/** True while Deploy — Staging still runs the strict-lock journey, whichever Playwright project picks it up. */
function strictLockJourneyRuns() {
  return exists(FOCUS_SPEC) || read(EXPECTED_JOURNEYS).includes(path.basename(FOCUS_SPEC));
}

test("every Helm staging values file that sets the fleet Focus flag carries the web overlay's value", () => {
  const overlay = overlayValue();
  for (const rel of HELM_STAGING_REQUIRED) {
    assert.equal(single(mapValues(rel, FLAG), rel), overlay, `${rel} disagrees with ${WEB_STAGING_OVERLAY}`);
  }
  const files = helmValuesFiles("staging");
  for (const required of HELM_STAGING_REQUIRED) assert.ok(files.includes(required), `${required} was not found`);
  // A per-service file is loaded after the shared one and wins for its service.
  for (const rel of files) {
    for (const value of mapValues(rel, FLAG)) assert.equal(value, overlay, `${rel} disagrees with ${WEB_STAGING_OVERLAY}`);
  }
});

test("staging admits a browser Focus start while Deploy — Staging runs the strict-lock journey", () => {
  if (!strictLockJourneyRuns()) return;
  const remedy =
    `${FOCUS_SPEC} starts a real browser Focus session on staging. Restore the setting, or retire the journey ` +
    `(the spec and its entries in ${EXPECTED_JOURNEYS}) in the same change.`;
  assert.equal(overlayValue(), "true", `${FLAG} is off in ${WEB_STAGING_OVERLAY}: a new start is refused FOCUS_UNAVAILABLE. ${remedy}`);
  assert.equal(stagingWebValue(V2_FLAG), "true", `${V2_FLAG} does not resolve to "true" for staging web: a new start is refused. ${remedy}`);
  for (const rel of helmValuesFiles("staging")) {
    for (const value of mapValues(rel, V2_FLAG)) assert.equal(value, "true", `${rel} turns ${V2_FLAG} off. ${remedy}`);
  }
  const kills = [
    ...overlayOps(WEB_STAGING_OVERLAY, FOCUS_KILL).map((op) => ({ ...op, rel: WEB_STAGING_OVERLAY })),
    ...mapEntries(WEB_BASE, FOCUS_KILL).map((entry) => ({ ...entry, rel: WEB_BASE })),
    ...helmValuesFiles("staging").flatMap((rel) => mapEntries(rel, FOCUS_KILL).map((entry) => ({ ...entry, rel }))),
  ];
  for (const kill of kills) {
    assert.ok(killIsOff(kill.value), `${kill.rel} sets ${kill.key}: Focus starts are refused and /focus shows the notice. ${remedy}`);
  }
});

test("the three device-tier flags stay off on staging; the Aivo Pad tier follows the master gate", () => {
  for (const name of DEVICE_TIER_FLAGS) {
    // Staging web inherits the base map for every key its overlay does not patch.
    assert.equal(stagingWebValue(name), "false", `${name} does not resolve to "false" for staging web`);
    assert.deepEqual(overlayValues(WEB_STAGING_OVERLAY, name).filter((value) => value !== "false"), [], `${WEB_STAGING_OVERLAY} turns ${name} on`);
    for (const rel of helmValuesFiles("staging")) {
      assert.deepEqual(mapValues(rel, name).filter((value) => value !== "false"), [], `${rel} turns ${name} on`);
    }
  }
});

test("no production values file and no base map turns the fleet Focus flag on", () => {
  const production = helmValuesFiles("production");
  assert.ok(production.length > 1, "the production values files were not found");
  for (const rel of [WEB_BASE, ENTERPRISE_BASE, ...production]) {
    assert.deepEqual(mapValues(rel, FLAG).filter((value) => value !== "false"), [], `${rel} turns ${FLAG} on`);
  }
  // The base maps are where production gets its value, so each must state it.
  for (const rel of [WEB_BASE, ENTERPRISE_BASE]) assert.equal(single(mapValues(rel, FLAG), rel), "false");
  assert.deepEqual(
    overlayValues(WEB_PRODUCTION_OVERLAY, FLAG).filter((value) => value !== "false"),
    [],
    "the production web overlay turns the flag on",
  );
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
  // The gate is dispatched from release branches, where ci.yml does not run. It runs this test itself.
  assert.match(gate, /node --test scripts\/ci\/__tests__\/staging-focus-flag-lockstep\.test\.mjs/);
});

test("S16 asks for the declared state and the helper accepts exactly the gate's two options", () => {
  const spec = read("e2e/tests/adaptive-persona.spec.ts");
  assert.match(spec, /await publicTruth\(page, focusPublicState\(\)\);/);
  const helper = read("e2e/utils/focus-public-state.ts");
  assert.match(helper, /export const FOCUS_PUBLIC_STATE_ENV = "E2E_FOCUS_PUBLIC_STATE";/);
  assert.match(helper, /const STATES: readonly FocusPublicState\[\] = \["available", "unavailable"\];/);
  // Each state asserts its own page and the absence of the other. An empty branch would pass on either page.
  const commercial = read("e2e/persona/commercial.ts");
  const branches = /if \(focus === "available"\) \{\n([\s\S]*?)\n  \} else \{\n([\s\S]*?)\n  \}\n/.exec(commercial);
  assert.ok(branches, "publicTruth must branch on the declared Focus state");
  const [, available, unavailable] = branches;
  for (const line of ["await expect(focusProduct).toBeVisible();", "await expect(focusUnavailable).toHaveCount(0);", "await expect(content).not.toContainText(/not available for purchase/i);"]) {
    assert.ok(available.includes(line), `the "available" branch of publicTruth must keep: ${line}`);
  }
  for (const line of ["await expect(focusUnavailable).toBeVisible();", "await expect(content.getByText(/not available for purchase/i)).toBeVisible();", "await expect(focusProduct).toHaveCount(0);"]) {
    assert.ok(unavailable.includes(line), `the "unavailable" branch of publicTruth must keep: ${line}`);
  }
});

test("the readers refuse a Focus setting written in a form they cannot compare", () => {
  const scratch = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "focus-lockstep-"));
  try {
    const overlay = path.join(scratch, "kustomization.yaml");
    const relOverlay = path.relative(ROOT, overlay);
    const write = (file, text) => fs.writeFileSync(file, text);
    // A block-style op is what kustomize applies last, so it decides the rendered value.
    write(overlay, `patches:\n  - patch: |-\n      - { op: replace, path: /data/${FLAG}, value: "true" }\n      - op: replace\n        path: /data/${FLAG}\n        value: "false"\n`);
    assert.throws(() => overlayValues(relOverlay, FLAG), /in a form this test does not read/);
    write(overlay, `patches:\n  - patch: |-\n      - { op: replace, path: /data/${FLAG}, value: 'true' }\n`);
    assert.throws(() => overlayValues(relOverlay, FLAG), /in a form this test does not read/);
    write(overlay, `patches:\n  - patch: |-\n      # - { op: replace, path: /data/${FLAG}, value: "false" }\n      - { op: replace, path: /data/${FLAG}, value: "true" } # on for staging\n      - { op: add, path: /data/AIVO_KILL_FOCUS_SESSIONS, value: "1" }\n`);
    assert.deepEqual(overlayValues(relOverlay, FLAG), ["true"]);
    assert.deepEqual(overlayOps(relOverlay, FOCUS_KILL), [{ key: "AIVO_KILL_FOCUS_SESSIONS", value: "1" }]);
    // A longer name that starts the same way is another flag.
    assert.deepEqual(overlayValues(relOverlay, "AIVO_KILL_FOCUS"), []);

    const values = path.join(scratch, "values.yaml");
    const relValues = path.relative(ROOT, values);
    write(values, `env:\n  ${FLAG}: "true"\n  ${V2_FLAG}: true # unquoted\n  AIVO_KILL_FOCUS: "0"\n`);
    assert.deepEqual(mapValues(relValues, FLAG), ["true"]);
    assert.deepEqual(mapValues(relValues, V2_FLAG), ["true"]);
    assert.deepEqual(mapEntries(relValues, FOCUS_KILL), [{ key: "AIVO_KILL_FOCUS", value: "0" }]);
    write(values, `env:\n  - name: ${FLAG}\n    value: "false"\n`);
    assert.throws(() => mapValues(relValues, FLAG), /in a form this test does not read/);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
  assert.equal(killIsOff("false"), true);
  assert.equal(killIsOff("0"), true);
  assert.equal(killIsOff("1"), false);
  assert.equal(killIsOff("true"), false);
});
