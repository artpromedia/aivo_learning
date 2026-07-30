#!/usr/bin/env node
// scripts/check-curriculum-state-claims.mjs
//
// GEN-ED Curriculum Alignment state-claim lint (design handoff CI gate;
// docs/adr/0013-curriculum-alignment-canonical-domain.md).
//
// The regression this pins: a surface hard-coding a connection claim
// ("Connected to … curriculum", "Following …'s plan") outside the 10-state
// truth-model rendering path. Claims must come from the curriculum state
// enum + its i18n keys (parent.curriculum.states.*), whose backing is the
// server-derived state — never from ad-hoc copy that can drift from the
// persisted truth condition (invariant 1: no connected claim without an
// active published assignment row).
//
// Rules:
//   P1  a .tsx/.ts source literal containing "Connected to" + "curriculum"
//       or "Following" + "plan" outside the message catalogs and the
//       curriculum state components/tests.
//
// Flags: --json --quiet
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const args = new Set(process.argv.slice(2));

const SCAN_ROOTS = ["apps/web/src", "apps/mobile/src", "apps/platform-admin/src"];
// The sanctioned rendering path: curriculum state components + their tests.
const ALLOW = [
  /components\/parent\/curriculum\//,
  /components\/teacher\/curriculum\//,
  /components\/mobile\/curriculum\//,
  /CurriculumTab/,
  /curriculum-state/i,
  /__tests__|\.test\.|\.spec\./,
];

const CLAIM_PATTERNS = [
  { re: /["'`][^"'`\n]*Connected to[^"'`\n]*curriculum[^"'`\n]*["'`]/, label: "hardcoded district-connected claim" },
  { re: /["'`][^"'`\n]*Following [^"'`\n]*plan[^"'`\n]*["'`]/, label: "hardcoded classroom-connected claim" },
];

function* walk(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const e of entries) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else if (/\.(ts|tsx)$/.test(e)) yield p;
  }
}

const findings = [];
for (const rootDir of SCAN_ROOTS) {
  for (const file of walk(join(ROOT, rootDir))) {
    const rel = relative(ROOT, file).split("\\").join("/");
    if (ALLOW.some((re) => re.test(rel))) continue;
    const text = readFileSync(file, "utf8");
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      for (const { re, label } of CLAIM_PATTERNS) {
        if (re.test(lines[i])) {
          findings.push({
            severity: "P1",
            file: rel,
            line: i + 1,
            message: `${label} outside the curriculum state components — render connection claims only through the 10-state enum + parent.curriculum.states.* keys`,
            evidence: lines[i].trim().slice(0, 200),
          });
        }
      }
    }
  }
}

const summary = {
  total: findings.length,
  p0: 0,
  p1: findings.length,
  p2: 0,
  p3: 0,
};
const doc = { script: "check-curriculum-state-claims", ran_at: null, findings, summary };
mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(
  join(ROOT, ".sweep", "findings-check-curriculum-state-claims.json"),
  JSON.stringify(doc, null, 2) + "\n",
);
if (args.has("--json")) {
  console.log(JSON.stringify(doc, null, 2));
} else if (!args.has("--quiet")) {
  if (findings.length === 0) {
    console.log("check-curriculum-state-claims: no hardcoded connection claims found.");
  } else {
    for (const f of findings) console.log(`[${f.severity}] ${f.file}:${f.line} ${f.message}`);
  }
}
process.exit(findings.length > 0 ? 1 : 0);
