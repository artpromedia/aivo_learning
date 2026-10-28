import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const testDir = dirname(fileURLToPath(import.meta.url));
const sourceScript = resolve(testDir, "../check-prod-gaps.mjs");
const personaPagePath = "apps/web/src/app/teacher/access/page.tsx";

function runProdGaps(t, reference = null) {
  const repoRoot = mkdtempSync(join(tmpdir(), "check-prod-gaps-"));
  t.after(() => rmSync(repoRoot, { recursive: true, force: true }));

  const scriptPath = join(repoRoot, "scripts/check-prod-gaps.mjs");
  const personaPage = join(repoRoot, personaPagePath);
  mkdirSync(dirname(scriptPath), { recursive: true });
  mkdirSync(dirname(personaPage), { recursive: true });
  writeFileSync(personaPage, "export default function Page() { return null; }\n");
  copyFileSync(sourceScript, scriptPath);

  if (reference) {
    const referenceFile = join(repoRoot, reference.path);
    mkdirSync(dirname(referenceFile), { recursive: true });
    writeFileSync(referenceFile, reference.source);
  }

  const stdout = execFileSync(process.execPath, [scriptPath, "--json"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  return JSON.parse(stdout);
}

function personaPageFinding(result) {
  return result.findings.find((finding) => finding.file === personaPagePath);
}

test("shared role-task destinations count as persona page references", (t) => {
  const result = runProdGaps(t, {
    path: "packages/role-tasks/src/actions.ts",
    source: 'export const destination = { route: "/teacher/access" };\n',
  });

  assert.equal(personaPageFinding(result), undefined);
});

test("template literal routes with query strings count as references", (t) => {
  const result = runProdGaps(t, {
    path: "apps/mobile/src/TeacherHome.tsx",
    source: "export const href = `/teacher/access?learner=${learnerId}`;\n",
  });

  assert.equal(personaPageFinding(result), undefined);
});

test("an unreferenced persona page remains a P2 finding", (t) => {
  const result = runProdGaps(t);

  assert.equal(personaPageFinding(result)?.severity, "P2");
});

test("a longer route prefix does not reference the persona page", (t) => {
  const result = runProdGaps(t, {
    path: "packages/role-tasks/src/actions.ts",
    source: 'export const destination = { route: "/teacher/accessibility" };\n',
  });

  assert.equal(personaPageFinding(result)?.severity, "P2");
});
