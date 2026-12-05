import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("RT-31: TutorStage gate buttons have a 48pt minimum height", () => {
  const src = read("../screens/TutorStage.tsx");
  for (const key of ["gateBtn:", "gateBtnSecondary:"]) {
    const line = src.slice(src.indexOf(`  ${key}`)).split("\n")[0];
    assert.match(line, /minHeight: Math\.max\(TARGET\.min, 48\)/);
  }
});

test("RT-31/RT-33: the learner menu button is 48pt and the menu is its own scan scope", () => {
  const src = read("../components/LearnerHeader.tsx");
  assert.match(src, /menuBtn: \{ width: 48, height: 48/);
  assert.match(src, /<ScanModalScope visible=\{menu\}>/);
  assert.match(src, /<ScanTarget key=\{it\.id\} asChild onActivate=\{\(\) => go\(it\.id\)\}/);
  assert.match(src, /<ScanTarget asChild onActivate=\{logout\}/);
});
