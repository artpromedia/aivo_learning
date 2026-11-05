#!/usr/bin/env node
/**
 * Validate the committed K-12 universe files (phase K12-0).
 *
 * Gates, all hard failures:
 *   1. Every subject file exists, parses, and carries the universe kind.
 *   2. Entry ids are globally unique; every entry sits in a vocabulary cell
 *      (subject, subDomain, grade in span) — re-checked here against the
 *      committed files so a hand-edit cannot sneak past the build script.
 *   3. EVERY in-span cell with zero entries carries a reason: the file's
 *      cellsMissingReason must be empty. "No entries and no reason" is the
 *      failure mode this phase exists to make impossible.
 *   4. No placeholder text (TODO, TBD, lorem, "[insert", "example item",
 *      "sample") in any descriptor or gap reason.
 *   5. A non-empty descriptor never carries descriptor_pending, and an
 *      empty descriptor always does.
 *   6. k12-exclusions.proposed.json parses, and every id/prefix it names
 *      matches at least one universe entry. k12-exclusions.approved.json,
 *      if present, is OWNER-ONLY: this validator only checks it parses and
 *      that its entries exist; nothing in the repo tooling writes it.
 *
 * Usage: node scripts/curriculum/k12-universe-validate.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const DEFAULT_PATHS = {
  universeDir: join(REPO_ROOT, "packages/skill-graphs/data/k12-universe"),
  vocabPath: join(REPO_ROOT, "packages/skill-graphs/data/k12-universe/sources/subdomains.json"),
  proposedPath: join(REPO_ROOT, "packages/skill-graphs/data/k12-exclusions.proposed.json"),
  approvedPath: join(REPO_ROOT, "packages/skill-graphs/data/k12-exclusions.approved.json"),
};

export const SUBJECTS = [
  "math", "reading", "writing", "science", "social-studies", "social",
  "coding", "speech", "geography", "music", "physical-education",
  "world-languages", "engineering", "executive-function", "life", "art",
];

// Matches k12-quality-check.mjs: the placeholder tokens are FILLER
// phrases, not the bare word "sample" — statistics descriptors must be
// able to say "random sample".
const PLACEHOLDER_RE =
  /\bTODO\b|\bTBD\b|lorem|\[insert|example item|sample (item|question|answer|stem|content|lesson|entry|descriptor|placeholder)/i;

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

export function validateUniverse(paths = {}, subjects = SUBJECTS) {
  const { universeDir, vocabPath, proposedPath, approvedPath } = { ...DEFAULT_PATHS, ...paths };
  const problems = [];
  const vocab = readJson(vocabPath);
  const allIds = new Set();
  let totalEntries = 0;
  let totalPending = 0;

  for (const subjectKey of subjects) {
    const path = join(universeDir, `${subjectKey}.json`);
    if (!existsSync(path)) {
      problems.push(`${subjectKey}: universe file missing`);
      continue;
    }
    let doc;
    try {
      doc = readJson(path);
    } catch (err) {
      problems.push(`${subjectKey}: unreadable (${err.message})`);
      continue;
    }
    if (doc.kind !== "aivo.k12-universe/1" || doc.subject !== subjectKey) {
      problems.push(`${subjectKey}: wrong kind or subject field`);
      continue;
    }
    const vocabSubject = vocab.subjects[subjectKey];
    for (const entry of doc.entries ?? []) {
      totalEntries += 1;
      if (allIds.has(entry.id)) problems.push(`${entry.id}: duplicate id`);
      allIds.add(entry.id);
      const sub = vocabSubject?.subDomains.find((s) => s.id === entry.subDomain);
      if (!sub) problems.push(`${entry.id}: unknown subDomain ${entry.subDomain}`);
      else if (!sub.grades.includes(entry.grade)) {
        problems.push(`${entry.id}: grade ${entry.grade} outside span of ${entry.subDomain}`);
      }
      const flags = entry.flags ?? [];
      const descriptor = (entry.descriptor ?? "").trim();
      if (descriptor && flags.includes("descriptor_pending")) {
        problems.push(`${entry.id}: has a descriptor but still flagged descriptor_pending`);
      }
      if (!descriptor && !flags.includes("descriptor_pending")) {
        problems.push(`${entry.id}: empty descriptor without descriptor_pending flag`);
      }
      if (!descriptor) totalPending += 1;
      if (PLACEHOLDER_RE.test(descriptor)) problems.push(`${entry.id}: placeholder text in descriptor`);
      if (descriptor.length > 200) problems.push(`${entry.id}: descriptor over 200 chars`);
      const src = entry.source ?? {};
      const isFramework = typeof src.framework === "string" && typeof src.code === "string";
      const isAivo = src.aivoScope === true;
      if (isFramework === isAivo) {
        problems.push(`${entry.id}: source must be exactly one of framework+code or aivoScope`);
      }
    }
    for (const gap of doc.gaps ?? []) {
      if (!(gap.reason ?? "").trim()) problems.push(`${subjectKey}: gap ${gap.subDomain}/${gap.grade} has no reason`);
      if (PLACEHOLDER_RE.test(gap.reason ?? "")) problems.push(`${subjectKey}: placeholder text in gap reason ${gap.subDomain}/${gap.grade}`);
    }
    for (const cell of doc.cellsMissingReason ?? []) {
      problems.push(`${subjectKey}: cell ${cell.subDomain}/${cell.grade} has zero entries and NO reason`);
    }
  }

  const checkExclusions = (path, label, { required }) => {
    if (!existsSync(path)) {
      if (required) problems.push(`${label}: file missing`);
      return;
    }
    let doc;
    try {
      doc = readJson(path);
    } catch (err) {
      problems.push(`${label}: unreadable (${err.message})`);
      return;
    }
    for (const item of doc.exclusions ?? []) {
      if (!(item.reason ?? "").trim()) problems.push(`${label}: exclusion without a reason`);
      const ids = item.entries ?? [];
      const prefixes = item.prefixes ?? [];
      if (ids.length === 0 && prefixes.length === 0) {
        problems.push(`${label}: exclusion names no entries and no prefixes`);
      }
      for (const id of ids) {
        if (!allIds.has(id)) problems.push(`${label}: unknown entry id ${id}`);
      }
      for (const prefix of prefixes) {
        if (![...allIds].some((id) => id.startsWith(prefix))) {
          problems.push(`${label}: prefix ${prefix} matches no universe entry`);
        }
      }
    }
  };

  checkExclusions(proposedPath, "k12-exclusions.proposed.json", { required: true });
  checkExclusions(approvedPath, "k12-exclusions.approved.json", { required: false });

  return { problems, totalEntries, totalPending };
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const { problems, totalEntries, totalPending } = validateUniverse();
  if (problems.length > 0) {
    console.error(`✗ k12 universe validation failed (${problems.length} problems):`);
    for (const p of problems.slice(0, 200)) console.error(`  - ${p}`);
    if (problems.length > 200) console.error(`  … and ${problems.length - 200} more`);
    process.exit(1);
  }
  console.log(
    `✓ k12 universe valid: ${totalEntries} entries, ${totalPending} descriptor_pending, ` +
    `every empty cell carries a reason`,
  );
}
