#!/usr/bin/env node
/**
 * K12-2 work manifest: for every Wave-1 universe entry, the mechanical
 * join to the catalogue skills that already exist — so authoring agents
 * complete existing skills instead of duplicating them, and the set of
 * entries needing a NEW skill is explicit and countable.
 *
 * Join rules (deterministic, no judgment calls):
 *   code-match   entry.source.code equals a catalogue skill's
 *                frameworkRef code (case-insensitive) in the mapped
 *                framework (CCSS-M -> CCSS-Math, others 1:1). CCSS-ELA
 *                universe codes are strand-first (RF.3.4); catalogue
 *                refs are grade-first (3.RF.4) — both spellings are
 *                tried.
 *   parent-match a lettered sub-standard (3.NF.A.3a, RF.3.4b) whose
 *                PARENT standard has a skill: the brief allows one
 *                skill to cover the lettered parts of one standard,
 *                but whether it honestly does is the authoring pass's
 *                call, so these are reported separately.
 *   candidates   for entries with no code (aivoScope), same-subject
 *                skills at the same grade ranked by token overlap —
 *                SUGGESTIONS for the authoring pass, never a mapping.
 *
 * Usage:
 *   node scripts/curriculum/k12-2-skill-manifest.mjs          # write
 *   node scripts/curriculum/k12-2-skill-manifest.mjs --check  # drift gate
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT_DIR = join(REPO_ROOT, "docs/curriculum/k12-2");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

export const WAVE1_SUBJECTS = ["math", "reading", "writing", "science", "social-studies", "social"];
export const WAVE1_GRADES = new Set(["K", "1", "2", "3", "4", "5", "6", "7", "8"]);
const FRAMEWORK_MAP = { "CCSS-M": "CCSS-Math" }; // all others map to themselves

// The universe files use contract subject ids; catalogue skills use the
// same ids post-canonicalization, so subject equality is the filter.
const catalogue = readJson(join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json"));

const byFrameworkCode = new Map(); // `${framework}|${code}` (lowercased) -> [skill ids]
for (const s of catalogue.skills) {
  for (const ref of s.frameworkRefs ?? []) {
    const key = `${ref.framework}|${ref.code}`.toLowerCase();
    if (!byFrameworkCode.has(key)) byFrameworkCode.set(key, []);
    byFrameworkCode.get(key).push(s.id);
  }
}

/** All spellings a source code might appear under in catalogue refs. */
function codeSpellings(framework, code) {
  const out = new Set([code]);
  // CCSS-ELA: universe "RF.3.4" / "RF.K.3d" vs catalogue "3.RF.4" / "K.RF.3d".
  const ela = /^([A-Z]+)\.(K|\d+)\.(\d+)([a-z])?$/.exec(code);
  if (framework === "CCSS-ELA" && ela) {
    const [, strand, grade, num, letter] = ela;
    out.add(`${grade}.${strand}.${num}${letter ?? ""}`);
  }
  return [...out];
}

/** The parent-standard spellings of a lettered sub-standard, or []. */
function parentSpellings(framework, code) {
  const m = /^(.*\d)([a-z])$/.exec(code);
  if (!m) return [];
  return codeSpellings(framework, m[1]);
}

const tokens = (text) =>
  new Set(String(text).toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2));

function candidates(entry) {
  const entryTokens = tokens(`${entry.subDomain} ${entry.descriptor}`);
  const scored = [];
  for (const s of catalogue.skills) {
    if (s.subject !== entry.subject) continue;
    if (String(s.gradeBand) !== String(entry.grade)) continue;
    const skillTokens = tokens(`${s.label} ${s.summary}`);
    let overlap = 0;
    for (const t of entryTokens) if (skillTokens.has(t)) overlap += 1;
    if (overlap > 0) scored.push({ id: s.id, overlap });
  }
  return scored.sort((a, b) => b.overlap - a.overlap).slice(0, 3).map((c) => c.id);
}

const manifests = new Map();
for (const subject of WAVE1_SUBJECTS) {
  const doc = readJson(join(REPO_ROOT, "packages/skill-graphs/data/k12-universe", `${subject}.json`));
  const rows = [];
  for (const entry of doc.entries) {
    if (!WAVE1_GRADES.has(String(entry.grade))) continue;
    const row = {
      entryId: entry.id,
      grade: entry.grade,
      subDomain: entry.subDomain,
      descriptor: entry.descriptor,
      ...(entry.source?.code
        ? { framework: entry.source.framework, code: entry.source.code }
        : { aivoScope: true }),
      ...(entry.flags?.length ? { flags: entry.flags } : {}),
    };
    if (entry.source?.code) {
      const fw = FRAMEWORK_MAP[entry.source.framework] ?? entry.source.framework;
      const exact = new Set();
      for (const spelling of codeSpellings(entry.source.framework, entry.source.code)) {
        for (const id of byFrameworkCode.get(`${fw}|${spelling}`.toLowerCase()) ?? []) exact.add(id);
      }
      row.existingSkillIds = [...exact].sort();
      if (exact.size === 0) {
        const parent = new Set();
        for (const spelling of parentSpellings(entry.source.framework, entry.source.code)) {
          for (const id of byFrameworkCode.get(`${fw}|${spelling}`.toLowerCase()) ?? []) parent.add(id);
        }
        if (parent.size) row.parentStandardSkillIds = [...parent].sort();
      }
    } else {
      row.existingSkillIds = [];
      const cand = candidates(entry);
      if (cand.length) row.candidates = cand;
    }
    rows.push(row);
  }
  rows.sort((a, b) => a.entryId.localeCompare(b.entryId));
  const summary = {
    entries: rows.length,
    withExistingSkill: rows.filter((r) => r.existingSkillIds.length > 0).length,
    withParentStandardSkill: rows.filter((r) => (r.parentStandardSkillIds ?? []).length > 0).length,
    needingNewSkill: rows.filter(
      (r) => r.existingSkillIds.length === 0 && !(r.parentStandardSkillIds ?? []).length,
    ).length,
  };
  manifests.set(subject, {
    kind: "aivo.k12-2-skill-manifest/1",
    note:
      "Generated by scripts/curriculum/k12-2-skill-manifest.mjs — do not hand-edit. " +
      "existingSkillIds are mechanical frameworkRef code matches (complete these skills, do not duplicate them); " +
      "candidates are token-overlap SUGGESTIONS for aivoScope entries, not mappings.",
    subject,
    gradeScope: "K-8",
    summary,
    entries: rows,
  });
}

let check = process.argv.includes("--check");
let stale = [];
mkdirSync(OUT_DIR, { recursive: true });
for (const [subject, doc] of manifests) {
  const path = join(OUT_DIR, `manifest-${subject}.json`);
  const body = JSON.stringify(doc, null, 2) + "\n";
  if (check) {
    if (!existsSync(path) || readFileSync(path, "utf8") !== body) stale.push(subject);
  } else {
    writeFileSync(path, body);
  }
}

const totals = [...manifests.values()].reduce(
  (acc, m) => ({
    entries: acc.entries + m.summary.entries,
    withExistingSkill: acc.withExistingSkill + m.summary.withExistingSkill,
    withParentStandardSkill: acc.withParentStandardSkill + m.summary.withParentStandardSkill,
    needingNewSkill: acc.needingNewSkill + m.summary.needingNewSkill,
  }),
  { entries: 0, withExistingSkill: 0, withParentStandardSkill: 0, needingNewSkill: 0 },
);

if (check) {
  if (stale.length) {
    console.error(`✗ k12-2 manifest stale for: ${stale.join(", ")} — regenerate with scripts/curriculum/k12-2-skill-manifest.mjs`);
    process.exit(1);
  }
  console.log(`✓ k12-2 manifests in sync (${totals.entries} entries: ${totals.withExistingSkill} exact, ${totals.withParentStandardSkill} parent-standard, ${totals.needingNewSkill} new)`);
} else {
  for (const [subject, doc] of manifests) {
    console.log(`${subject}: ${doc.summary.entries} entries — ${doc.summary.withExistingSkill} exact, ${doc.summary.withParentStandardSkill} parent-standard, ${doc.summary.needingNewSkill} need a new skill`);
  }
  console.log(`total: ${totals.entries} entries — ${totals.withExistingSkill} exact, ${totals.withParentStandardSkill} parent-standard, ${totals.needingNewSkill} new`);
}
