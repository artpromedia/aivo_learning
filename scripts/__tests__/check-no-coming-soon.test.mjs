/**
 * Tests for the vaporware-copy gate (scripts/check-no-coming-soon.mjs).
 *   1. the gate passes on the real tree;
 *   2. planted "isn't available yet" / "not live yet" copy fails it, in source
 *      strings and through web and mobile catalog keys (FIX-1 widening);
 *   3. present-tense readiness copy ("not ready yet") stays out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-no-coming-soon.mjs");
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function runGate(repo) {
  try {
    const stdout = execFileSync(process.execPath, [GATE, "--repo", repo], { encoding: "utf8" });
    return { status: 0, stdout };
  } catch (err) {
    return { status: err.status ?? 1, stdout: String(err.stdout ?? "") + String(err.stderr ?? "") };
  }
}

function scratch(files) {
  const dir = mkdtempSync(path.join(tmpdir(), "coming-soon-"));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}

test("gate passes on the current tree", () => {
  const { status, stdout } = runGate(REPO_ROOT);
  assert.equal(status, 0, stdout);
  assert.match(stdout, /PASS: total=0/);
});

for (const copy of ["Sign-in isn't available yet", "Sync isn’t available yet", "Outcomes aren&apos;t available yet", "The service is not live yet", "The service isn't live yet"]) {
  test(`planted source copy fails: ${copy}`, () => {
    const dir = scratch({ "apps/web/src/components/x/Panel.tsx": `export const Panel = () => <p title="${copy}">x</p>;\n` });
    try {
      const { status, stdout } = runGate(dir);
      assert.equal(status, 1, stdout);
      assert.match(stdout, /\[P1\] apps\/web\/src\/components\/x\/Panel\.tsx:1/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("a mobile catalog key resolving to vaporware copy fails at its call site", () => {
  const dir = scratch({
    "apps/mobile/src/messages/en.json": JSON.stringify({ parent: { notLive: "These choices aren't available yet." } }),
    "apps/mobile/src/components/Section.tsx": 'const t = useTranslations("parent");\nexport const S = () => t("notLive");\n',
  });
  try {
    const { status, stdout } = runGate(dir);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /\[P1\] apps\/mobile\/src\/components\/Section\.tsx:2 .*parent\.notLive/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("readiness copy that states a present condition passes", () => {
  const dir = scratch({ "apps/web/src/components/x/Panel.tsx": 'export const Panel = () => <p title="Your profile is not ready yet">x</p>;\n' });
  try {
    const { status, stdout } = runGate(dir);
    assert.equal(status, 0, stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
