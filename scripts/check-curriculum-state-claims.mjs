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
//   P1  (CC-12) a .tsx/.ts source literal that asserts curriculum is
//       "seeded" / "certified" / "fully covered" for a country, region or
//       registry entry. Registry presence in curriculum-svc's authority graph
//       means `registered` and nothing more; coverage claims must be rendered
//       from the server-derived `coverage.state` ladder, never from copy.
//
// Flags: --json --quiet --self-test
//   --self-test runs the claim patterns against inline positive/negative
//   samples and exits non-zero if any sample is misclassified. It scans no
//   files and writes no findings — it proves the lint itself still bites.
import { writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { readListedFile, statListed } from "./ci/listed-files.mjs";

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
  // CC-12: a literal that equates a registry entry / country / region with
  // seeded or certified curriculum. Word-boundaried so "unseeded" and
  // "not seeded" (honest negations) never trip it.
  {
    re: /["'`][^"'`\n]*\b(?:curriculum|standards|framework)\b[^"'`\n]*\b(?:is|are|now|fully)\s+(?:seeded|certified|covered)\b(?!\s+(?:only|when|if|once))[^"'`\n]*["'`]/i,
    label: "hardcoded seeded/certified-curriculum claim",
  },
  {
    re: /["'`][^"'`\n]*\b(?:seeded|certified)\s+curriculum\s+for\s+(?:every|all|any)\s+(?:country|countries|region|regions|state|states|learner|learners)\b[^"'`\n]*["'`]/i,
    label: "hardcoded registry-implies-coverage claim",
  },
];

// --self-test: the lint must still catch the claims it exists for, and must
// not flag honest copy. Each sample is a single source line.
const SELF_TEST_SAMPLES = [
  { line: 'const t = "Connected to Springfield USD curriculum";', flagged: true },
  { line: 'const t = "Following the classroom plan";', flagged: true },
  { line: 'label: "Curriculum is seeded for this district"', flagged: true },
  { line: 'note: "Standards are certified for Texas"', flagged: true },
  { line: 'hint: "The framework is fully covered here"', flagged: true },
  { line: 'copy: "Certified curriculum for every country in the registry"', flagged: true },
  { line: 'copy: "seeded curriculum for all regions"', flagged: true },
  { line: 'label: "Registered authority — not seeded"', flagged: false },
  { line: 'label: "Curriculum is not seeded for this jurisdiction"', flagged: false },
  { line: 'label: "Coverage state: registered (unseeded)"', flagged: false },
  { line: 'label: "Standards are certified only when a human decision records it"', flagged: false },
  { line: "const state = coverage.state; // rendered from the server ladder", flagged: false },
  { line: 'foot: "N connectors across jurisdictions"', flagged: false },
];

if (args.has("--self-test")) {
  let failures = 0;
  for (const sample of SELF_TEST_SAMPLES) {
    const hit = CLAIM_PATTERNS.some(({ re }) => re.test(sample.line));
    if (hit !== sample.flagged) {
      failures += 1;
      console.error(
        `self-test FAIL: expected ${sample.flagged ? "flagged" : "clean"} but got ${hit ? "flagged" : "clean"}: ${sample.line}`,
      );
    }
  }
  if (failures > 0) {
    console.error(`check-curriculum-state-claims self-test: ${failures} sample(s) misclassified.`);
    process.exit(1);
  }
  console.log(`check-curriculum-state-claims self-test: ${SELF_TEST_SAMPLES.length} samples classified correctly.`);
  process.exit(0);
}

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
    const st = statListed(p);
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) yield* walk(p);
    else if (/\.(ts|tsx)$/.test(e)) yield p;
  }
}

const findings = [];
for (const rootDir of SCAN_ROOTS) {
  for (const file of walk(join(ROOT, rootDir))) {
    const rel = relative(ROOT, file).split("\\").join("/");
    if (ALLOW.some((re) => re.test(rel))) continue;
    const text = readListedFile(file);
    if (text === null) continue; // listed, then removed: nothing to scan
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
