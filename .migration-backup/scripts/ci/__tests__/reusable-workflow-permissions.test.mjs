// Pins scripts/ci/check-reusable-workflow-permissions.mjs: a called reusable
// workflow's job may never request more GITHUB_TOKEN permission than its
// caller grants. CI run #2789 (78f40f86) never started because ci.yml's
// migration-cycle granted `contents: read` while migrations.yml's P01 job
// verify-migration-evidence requested `actions: read` — GitHub rejected the
// whole ci.yml as an invalid workflow file.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  checkWorkflows,
  loadWorkflows,
  normalizePermissions,
  excess,
} from "../check-reusable-workflow-permissions.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..", "..");
const CLI = path.join(REPO_ROOT, "scripts", "ci", "check-reusable-workflow-permissions.mjs");

function fixtureDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rwp-"));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
  return dir;
}

const CALLED_NEEDS_ACTIONS = `
name: Called
on:
  workflow_call:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  plan:
    runs-on: ubuntu-latest
    steps: [{ run: "true" }]
  evidence:
    if: \${{ github.event_name == 'workflow_dispatch' }}
    runs-on: ubuntu-latest
    permissions:
      actions: read
      contents: read
    steps: [{ run: "true" }]
`;

test("the committed workflows have no reusable-workflow permission escalation", () => {
  const violations = checkWorkflows(loadWorkflows(path.join(REPO_ROOT, ".github", "workflows")));
  assert.deepEqual(violations, []);
});

test("the exact #2789 shape is detected: workflow-level contents:read caller, nested actions:read job", () => {
  const dir = fixtureDir({
    "caller.yml": `
name: CI
on: { push: {} }
permissions:
  contents: read
jobs:
  cycle:
    uses: ./.github/workflows/called.yml
`,
    "called.yml": CALLED_NEEDS_ACTIONS,
  });
  const v = checkWorkflows(loadWorkflows(dir));
  assert.equal(v.length, 1);
  assert.equal(v[0].kind, "escalation");
  assert.equal(v[0].scope, "actions");
  assert.equal(v[0].requested, "read");
  assert.equal(v[0].granted, "none");
  assert.match(v[0].path, /caller\.yml:cycle -> called\.yml:evidence/);
});

test("a job-level grant on the calling job satisfies the nested request (the fix)", () => {
  const dir = fixtureDir({
    "caller.yml": `
name: CI
on: { push: {} }
permissions:
  contents: read
jobs:
  cycle:
    permissions:
      contents: read
      actions: read
    uses: ./.github/workflows/called.yml
`,
    "called.yml": CALLED_NEEDS_ACTIONS,
  });
  assert.deepEqual(checkWorkflows(loadWorkflows(dir)), []);
});

test("escalation is found through a pass-through nested call and for write over read", () => {
  const dir = fixtureDir({
    "root.yml": `
on: { workflow_dispatch: {} }
jobs:
  go:
    permissions: { contents: read, packages: read }
    uses: ./.github/workflows/middle.yml
`,
    "middle.yml": `
on: { workflow_call: {} }
jobs:
  hop:
    uses: ./.github/workflows/leaf.yml
`,
    "leaf.yml": `
on: { workflow_call: {} }
jobs:
  push-image:
    runs-on: ubuntu-latest
    permissions: { contents: read, packages: write }
    steps: [{ run: "true" }]
`,
  });
  const v = checkWorkflows(loadWorkflows(dir));
  assert.equal(v.length, 1);
  assert.equal(v[0].scope, "packages");
  assert.equal(v[0].requested, "write");
  assert.equal(v[0].granted, "read");
  assert.match(v[0].path, /root\.yml:go -> middle\.yml:hop -> leaf\.yml:push-image/);
});

test("a root caller with no declared permissions is an unverifiable grant, not a pass", () => {
  const dir = fixtureDir({
    "root.yml": `
on: { push: {} }
jobs:
  go:
    uses: ./.github/workflows/called.yml
`,
    "called.yml": CALLED_NEEDS_ACTIONS,
  });
  const v = checkWorkflows(loadWorkflows(dir));
  assert.deepEqual(v.map((x) => x.kind), ["unknown-grant"]);
});

test("a missing called workflow file is reported", () => {
  const dir = fixtureDir({
    "root.yml": `
on: { push: {} }
permissions: { contents: read }
jobs:
  go:
    uses: ./.github/workflows/nope.yml
`,
  });
  assert.deepEqual(checkWorkflows(loadWorkflows(dir)).map((x) => x.kind), ["missing-target"]);
});

test("permission shorthands and empty maps normalise correctly", () => {
  assert.equal(normalizePermissions("write-all").packages, "write");
  assert.equal(normalizePermissions("read-all").actions, "read");
  assert.equal(normalizePermissions("read-all")["id-token"], "none");
  assert.equal(normalizePermissions({}).contents, "none");
  assert.equal(normalizePermissions(undefined), null);
  assert.deepEqual(excess({ "id-token": "write" }, normalizePermissions("read-all")), [
    { scope: "id-token", requested: "write", granted: "none" },
  ]);
  assert.throws(() => normalizePermissions({ contents: "admin" }));
});

test("CLI exits non-zero on a violation and zero on the committed tree", () => {
  const bad = fixtureDir({
    "caller.yml": `
on: { push: {} }
permissions: { contents: read }
jobs:
  cycle:
    uses: ./.github/workflows/called.yml
`,
    "called.yml": CALLED_NEEDS_ACTIONS,
  });
  const r1 = spawnSync(process.execPath, [CLI, "--dir", bad], { encoding: "utf8" });
  assert.equal(r1.status, 1, r1.stdout + r1.stderr);
  assert.match(r1.stderr, /requests actions: read, but the caller grants only actions: none/);
  const r2 = spawnSync(process.execPath, [CLI], { encoding: "utf8" });
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
});
