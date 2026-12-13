// Pins the learner-surface flag gate (lead item L2-3): a pull request that
// changes what a learner sees through a flag changes the matching flows, or
// records the run that walked the surface with the new value.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  EVIDENCE_DIR,
  LEARNER_SURFACE_FLAGS,
  changedSurfaceFlags,
  flagValues,
  isFlagFile,
  unaccompanied,
} from "../check-learner-surface-flag-flows.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const WEB_MAP = "infra/k8s/web/base/feature-flags-configmap.yaml";
const STAGING = "infra/k8s/web/overlays/staging/kustomization.yaml";
const EAS = "apps/mobile/eas.json";
const STAGE = "AIVO_FEATURE_LEARNER_STAGE_V1";
const STUDIO_WEB = "NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO";
const STUDIO_MOBILE = "EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO";
const V2 = "AIVO_FEATURE_LEARNER_EXPERIENCE_V2";

const configMap = (data) => `apiVersion: v1\nkind: ConfigMap\ndata:\n${data}`;
const eas = (build) => JSON.stringify({ build }, null, 2);
const sides = (base, head) => (side, file) => (side === "base" ? base : head)[file] ?? null;
const keysOf = (changes) => changes.map((c) => `${c.key}@${c.file}`);

test("flag files: maps, overlays, staging and production values, and the mobile build profiles", () => {
  for (const file of [WEB_MAP, STAGING, EAS, "infra/k8s/base/enterprise/feature-flags-configmap.yaml", "infra/helm/aivo-service/values-production-ai-svc.yaml"]) {
    assert.ok(isFlagFile(file), file);
    assert.ok(fs.existsSync(path.join(repoRoot, file)), `${file} exists`);
  }
  assert.equal(isFlagFile("infra/helm/aivo-service/values.yaml"), false);
  assert.equal(isFlagFile("apps/mobile/app.json"), false);
});

test("values: a map entry, quoted or not, and never a comment", () => {
  assert.deepEqual(flagValues(WEB_MAP, configMap(`  ${STAGE}: "false"\n`), STAGE, "false"), ["false"]);
  assert.deepEqual(flagValues(WEB_MAP, configMap(`  ${STAGE}: true # pilot\n`), STAGE, "false"), ["true"]);
  assert.deepEqual(flagValues(WEB_MAP, configMap(`  # ${STAGE}: "true" was tried in March\n`), STAGE, "false"), ["false"]);
  assert.deepEqual(flagValues(WEB_MAP, configMap(`  ${STAGE}_KILL: "true"\n`), STAGE, "false"), ["false"]);
  assert.deepEqual(flagValues(WEB_MAP, null, STAGE, "false"), ["false"]);
});

test("values: kustomize patches, inline and block form, add, replace and remove", () => {
  const inline = `patches:\n  - patch: |-\n      - { op: add, path: /data/${STUDIO_WEB}, value: "true" }\n      - { op: replace, path: /data/OTHER, value: "false" }\n`;
  assert.deepEqual(flagValues(STAGING, inline, STUDIO_WEB, "false"), ["true"]);
  const block = `      - op: replace\n        path: /data/${STUDIO_WEB}\n        value: "true"\n      - op: replace\n        path: /data/OTHER\n        value: "false"\n`;
  assert.deepEqual(flagValues(STAGING, block, STUDIO_WEB, "false"), ["true"]);
  const removed = `      - { op: remove, path: /data/${STUDIO_WEB} }\n      - { op: add, path: /data/OTHER, value: "true" }\n`;
  assert.deepEqual(flagValues(STAGING, removed, STUDIO_WEB, "false"), ["false"]);
  const removedBlock = `      - op: remove\n        path: /data/${STUDIO_WEB}\n      - op: add\n        path: /data/OTHER\n        value: "true"\n`;
  assert.deepEqual(flagValues(STAGING, removedBlock, STUDIO_WEB, "false"), ["false"]);
  const longer = `      - { op: add, path: /data/${STUDIO_WEB}_PREVIEW, value: "true" }\n`;
  assert.deepEqual(flagValues(STAGING, longer, STUDIO_WEB, "false"), ["false"]);
});

test("values: a container env entry", () => {
  const env = `env:\n  - name: ${STAGE}\n    value: "true"\n  - name: OTHER\n    value: "false"\n`;
  assert.deepEqual(flagValues("infra/helm/aivo-service/values-staging.yaml", env, STAGE, "false"), ["true"]);
});

test("values: each mobile build profile, following extends", () => {
  const text = eas({
    preview: { env: { [STUDIO_MOBILE]: "true" } },
    production: { env: { [STUDIO_MOBILE]: "false" } },
    "production-focus-future": { extends: "production", env: {} },
    development: {},
  });
  assert.deepEqual(flagValues(EAS, text, STUDIO_MOBILE, "false"), [
    "development=false",
    "preview=true",
    "production=false",
    "production-focus-future=false",
  ]);
  assert.deepEqual(flagValues(EAS, "{ not json", STUDIO_MOBILE, "false"), ["(unreadable)"]);
});

test("the mobile build profiles in this repository read as the README states them", () => {
  const text = fs.readFileSync(path.join(repoRoot, EAS), "utf8");
  const values = flagValues(EAS, text, STUDIO_MOBILE, "false");
  assert.ok(values.includes("preview=true"), values.join(", "));
  assert.ok(values.includes("production=false"), values.join(", "));
});

test("a change of value is a change; declaring the default, a comment or another flag is not", () => {
  const base = { [WEB_MAP]: configMap(`  ${STAGE}: "false"\n  OTHER: "false"\n`) };
  const flipped = { [WEB_MAP]: configMap(`  ${STAGE}: "true"\n  OTHER: "false"\n`) };
  assert.deepEqual(keysOf(changedSurfaceFlags([WEB_MAP], sides(base, flipped))), [`${STAGE}@${WEB_MAP}`]);

  // The 2026-12-13 change itself: learnerExperienceV2 declared at its default.
  const declared = { [WEB_MAP]: configMap(`  ${STAGE}: "false"\n  OTHER: "false"\n  ${V2}: "false"\n`) };
  assert.deepEqual(changedSurfaceFlags([WEB_MAP], sides(base, declared)), []);

  const commented = { [WEB_MAP]: configMap(`  # Stays dark.\n  ${STAGE}: "false"\n  OTHER: "true"\n`) };
  assert.deepEqual(changedSurfaceFlags([WEB_MAP], sides(base, commented)), []);

  const removed = { [WEB_MAP]: configMap(`  OTHER: "false"\n`) };
  assert.deepEqual(changedSurfaceFlags([WEB_MAP], sides(base, removed)), [], "removing a flag that was at its default");
  assert.deepEqual(
    keysOf(changedSurfaceFlags([WEB_MAP], sides(flipped, removed))),
    [`${STAGE}@${WEB_MAP}`],
    "removing a flag that was on turns it off",
  );
});

test("a change in a build profile or an overlay is a change", () => {
  const before = { [EAS]: eas({ preview: { env: { [STUDIO_MOBILE]: "true" } }, production: { env: { [STUDIO_MOBILE]: "false" } } }) };
  const after = { [EAS]: eas({ preview: { env: { [STUDIO_MOBILE]: "true" } }, production: { env: { [STUDIO_MOBILE]: "true" } } }) };
  const change = changedSurfaceFlags([EAS], sides(before, after));
  assert.deepEqual(keysOf(change), [`${STUDIO_MOBILE}@${EAS}`]);
  assert.deepEqual(change[0].to, ["preview=true", "production=true"]);

  const overlayOff = { [STAGING]: "patches: []\n" };
  const overlayOn = { [STAGING]: `      - { op: add, path: /data/${V2}, value: "true" }\n` };
  assert.deepEqual(keysOf(changedSurfaceFlags([STAGING], sides(overlayOff, overlayOn))), [`${V2}@${STAGING}`]);
  assert.deepEqual(changedSurfaceFlags(["apps/web/src/page.tsx"], sides(overlayOff, overlayOn)), [], "only flag files are read");
});

test("a change passes with a matching flow, and not with an unrelated one", () => {
  const base = { [WEB_MAP]: configMap(`  ${STAGE}: "false"\n`) };
  const head = { [WEB_MAP]: configMap(`  ${STAGE}: "true"\n`) };
  const changes = changedSurfaceFlags([WEB_MAP], sides(base, head));
  const none = () => null;

  assert.equal(unaccompanied(changes, [WEB_MAP], none).length, 1);
  assert.equal(unaccompanied(changes, [WEB_MAP, "apps/mobile/.maestro/flows/learner-stage-today.yaml"], none).length, 0);
  assert.equal(unaccompanied(changes, [WEB_MAP, "e2e/tests/learning-loop/learner-stage-v1.e2e.spec.ts"], none).length, 0);
  // A lesson flow walks the Studio, not the Learner Stage.
  assert.equal(unaccompanied(changes, [WEB_MAP, "apps/mobile/.maestro/flows/learner-lesson-complete.yaml"], none).length, 1);
  assert.equal(unaccompanied(changes, [WEB_MAP, "apps/mobile/.maestro/flows/login-parent.yaml", "docs/notes.md"], none).length, 1);
});

test("a change passes with an evidence record that names the flag and links a run", () => {
  const base = { [EAS]: eas({ production: { env: { [STUDIO_MOBILE]: "false" } } }) };
  const head = { [EAS]: eas({ production: { env: { [STUDIO_MOBILE]: "true" } } }) };
  const changes = changedSurfaceFlags([EAS], sides(base, head));
  const record = `${EVIDENCE_DIR}2027-01-05-studio-production.md`;
  const run = "https://github.com/example-org/example-repo/actions/runs/123456789";
  const withRecord = (text) => unaccompanied(changes, [EAS, record], (file) => (file === record ? text : null)).length;

  assert.equal(withRecord(`# ${STUDIO_MOBILE}: false to true in production\n\n- Run: ${run}\n`), 0);
  assert.equal(withRecord(`# Studio on in production\n\n- Run: ${run}\n`), 1, "the record names the flag");
  assert.equal(withRecord(`# ${STUDIO_MOBILE}: false to true\n\nThe flows pass.\n`), 1, "the record links the run");
  assert.equal(withRecord(`# ${STUDIO_MOBILE}_OLD\n\n- Run: ${run}\n`), 1, "a longer key is another flag");
  // The folder's README and files elsewhere are not records.
  const readme = `${EVIDENCE_DIR}README.md`;
  assert.equal(unaccompanied(changes, [EAS, readme], () => `${STUDIO_MOBILE} ${run}`).length, 1);
  assert.equal(unaccompanied(changes, [EAS, "docs/notes.md"], () => `${STUDIO_MOBILE} ${run}`).length, 1);
});

test("every flag names a surface and a default, and every flow pattern matches a file that exists", () => {
  const tracked = execFileSync("git", ["ls-files", "apps/mobile/.maestro", "e2e"], { cwd: repoRoot, encoding: "utf8" }).split("\n");
  const keys = new Set();
  for (const flag of LEARNER_SURFACE_FLAGS) {
    assert.ok(flag.surface && ["true", "false"].includes(flag.default), flag.keys.join());
    for (const key of flag.keys) {
      assert.match(key, /^[A-Z][A-Z0-9_]+$/);
      assert.ok(!keys.has(key), `${key} is listed twice`);
      keys.add(key);
    }
    for (const pattern of flag.flows) {
      assert.ok(tracked.some((file) => pattern.test(file)), `${pattern} matches no tracked flow or spec`);
    }
  }
});

test("the enterprise flags listed here default as the flag package says", () => {
  const source = fs.readFileSync(path.join(repoRoot, "packages/feature-flags/src/enterprise-flags.ts"), "utf8");
  for (const flag of LEARNER_SURFACE_FLAGS) {
    for (const key of flag.keys.filter((k) => k.startsWith("AIVO_FEATURE_"))) {
      const name = new RegExp(`^\\s*([A-Za-z0-9]+):\\s*"${key}"`, "m").exec(source)?.[1];
      assert.ok(name, `${key} is not an enterprise flag`);
      const read = new RegExp(`${name}:\\s*readBooleanFromSource\\(\\s*source,\\s*ENTERPRISE_FLAG_ENV_VARS\\.${name},\\s*(true|false)`).exec(source);
      assert.equal(read?.[1], flag.default, `${key} default`);
    }
  }
});

test("the evidence folder documents the record the gate accepts", () => {
  const readme = fs.readFileSync(path.join(repoRoot, EVIDENCE_DIR, "README.md"), "utf8");
  assert.match(readme, /check-learner-surface-flag-flows\.mjs/);
  assert.match(readme, /actions\/runs\//);
});
