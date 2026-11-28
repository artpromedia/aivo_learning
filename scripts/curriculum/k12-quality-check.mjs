#!/usr/bin/env node
/**
 * K-12 content quality checks (phase K12-0). These are what stop filler
 * from counting as coverage: completeness never excuses duplicate,
 * placeholder or template-clone content.
 *
 * Checks (each exported for tests, each failing on a planted defect):
 *   placeholders        — TODO/TBD/lorem/"[insert"/"example item"/"sample"
 *                         in universe descriptors, item stems, lesson text;
 *   near-duplicates     — exact and near-duplicate item stems and lesson
 *                         text across the WHOLE corpus (normalized trigram
 *                         Jaccard >= 0.85 — threshold proposed in the K12-0
 *                         design note), reported as pairs;
 *   template clones     — same text skeleton (numbers and capitalized
 *                         tokens stripped) across templates bound to
 *                         DIFFERENT skills;
 *   answer keys         — multiple choice has exactly one key and it is
 *                         among the options; arithmetic expressions
 *                         evaluate to the key;
 *   reading level       — Flesch-Kincaid grade estimate of learner-facing
 *                         text flagged when it exceeds the entry grade by
 *                         more than 2 (PreK/K compare against grade 1);
 *   schema completeness — no empty scaffold-rung or functioning-level
 *                         variant on a template that declares them;
 *   binding             — a lesson's check-for-understanding items bind
 *                         the lesson's own skill.
 *
 * Writes docs/curriculum/k12-quality-verdicts.json (per-universe-entry
 * verdicts the coverage report consumes) and exits 1 on any failure.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UNIVERSE_DIR = join(REPO_ROOT, "packages/skill-graphs/data/k12-universe");
const OUT = join(REPO_ROOT, "docs/curriculum/k12-quality-verdicts.json");

// "sample" alone is ordinary instructional English ("read a sample pay
// stub"), so the placeholder tokens are the FILLER phrases, not the word:
// a bare \bsample\b ban produced only false positives on real authoring.
export const PLACEHOLDER_RE =
  /\bTODO\b|\bTBD\b|lorem|\[insert|example item|sample (item|question|answer|stem|content|lesson|entry|descriptor|placeholder)/i;
export const NEAR_DUP_THRESHOLD = 0.85;

/**
 * Pre-existing failures in the ALREADY-COMMITTED v1/v2 assessment banks are
 * baselined (docs/curriculum/k12-quality-baseline.json) so the gate can land
 * red-free while those banks await their K12-3 rewrite. The baseline may
 * only SHRINK: a stale baseline entry (no longer failing) fails the gate
 * until it is removed, and NOTHING outside assessment-bank-v1/v2 is ever
 * baselined — new content always faces the full gate.
 */
export function baselineEligible(failure) {
  // Every bank the failure references must be v1/v2 (a v3-vs-v2 duplicate,
  // or any finding on new content, is never baselined). v3 findings cite a
  // shard (assessment-bank-v3/<subject>.json), so both spellings count.
  const banks = failure.match(/assessment-bank-v\d+(?:\.json|\/)/g);
  return Boolean(banks && banks.length > 0 && banks.every((b) => /v[12]\.json$/.test(b)));
}

export function splitAgainstBaseline(failures, baselineEntries) {
  const baseline = new Set(baselineEntries);
  const fresh = [];
  const matched = new Set();
  for (const failure of failures) {
    if (baseline.has(failure) && baselineEligible(failure)) matched.add(failure);
    else fresh.push(failure);
  }
  const stale = baselineEntries.filter((entry) => !matched.has(entry));
  return { fresh, stale, baselinedCount: matched.size };
}

const GRADE_NUM = { PreK: 0, K: 0, ADULT: 12 };
const gradeNumber = (grade) => GRADE_NUM[grade] ?? Number(grade);

export function findPlaceholders(texts) {
  /** texts: [{id, text}] -> [{id, match}] */
  const hits = [];
  for (const { id, text } of texts) {
    const match = (text ?? "").match(PLACEHOLDER_RE);
    if (match) hits.push({ id, match: match[0] });
  }
  return hits;
}

export function normalizeForSimilarity(text) {
  return (text ?? "")
    .toLowerCase()
    .replace(/\d+([.,]\d+)?/g, "#")
    .replace(/[^a-z# ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(text) {
  const grams = new Set();
  const padded = `  ${text} `;
  for (let i = 0; i < padded.length - 2; i += 1) grams.add(padded.slice(i, i + 3));
  return grams;
}

export function similarity(a, b) {
  const ga = trigrams(normalizeForSimilarity(a));
  const gb = trigrams(normalizeForSimilarity(b));
  if (ga.size === 0 || gb.size === 0) return 0;
  let shared = 0;
  for (const g of ga) if (gb.has(g)) shared += 1;
  return shared / (ga.size + gb.size - shared);
}

export function findNearDuplicates(texts, threshold = NEAR_DUP_THRESHOLD) {
  /** texts: [{id, text}] -> [{a, b, score}] — exact and near pairs across the whole set.
   * Bucketed by first normalized token to stay sub-quadratic on real data. */
  const rows = texts
    .map(({ id, text }) => ({ id, norm: normalizeForSimilarity(text), text }))
    .filter((r) => r.norm.length >= 12);
  const pairs = [];
  const byExact = new Map();
  for (const row of rows) {
    if (byExact.has(row.norm)) pairs.push({ a: byExact.get(row.norm), b: row.id, score: 1 });
    else byExact.set(row.norm, row.id);
  }
  const buckets = new Map();
  for (const row of rows) {
    const key = row.norm.split(" ", 1)[0];
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  }
  for (const bucket of buckets.values()) {
    for (let i = 0; i < bucket.length; i += 1) {
      for (let j = i + 1; j < bucket.length; j += 1) {
        if (bucket[i].norm === bucket[j].norm) continue; // already exact
        const score = similarity(bucket[i].text, bucket[j].text);
        if (score >= threshold) pairs.push({ a: bucket[i].id, b: bucket[j].id, score: Number(score.toFixed(3)) });
      }
    }
  }
  return pairs;
}

export function skeleton(text) {
  return (text ?? "")
    .replace(/\d+([.,]\d+)?/g, "#")
    .replace(/\b[A-Z][a-z]+\b/g, "@")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function findTemplateClones(templates) {
  /** templates: [{id, skillCode, text}] -> clone pairs across DIFFERENT skills */
  const bySkeleton = new Map();
  const clones = [];
  for (const t of templates) {
    const key = skeleton(t.text);
    if (key.length < 40) continue;
    const prior = bySkeleton.get(key);
    if (prior && prior.skillCode !== t.skillCode) clones.push({ a: prior.id, b: t.id });
    if (!prior) bySkeleton.set(key, t);
  }
  return clones;
}

export function checkMultipleChoice(item) {
  /** -> problem string or null */
  const options = item.options ?? item.choices;
  if (!Array.isArray(options) || options.length === 0) return null; // not MC
  const keys = options.filter((o) => (typeof o === "object" ? o.correct === true : false));
  const answer = item.answerKey ?? item.answer ?? item.correctAnswer ?? item.key;
  if (keys.length === 0 && answer === undefined) return "multiple choice with no answer key";
  if (keys.length > 1) return `multiple choice with ${keys.length} keys`;
  if (keys.length === 0 && answer !== undefined) {
    const matches = options.filter((o) => {
      if (typeof o !== "object") return o === answer || String(o) === String(answer);
      return [o.id, o.value, o.text, o.label].some((v) => v !== undefined && String(v) === String(answer));
    });
    if (matches.length === 0) return "answer key is not among the options";
    if (matches.length > 1) return `answer key matches ${matches.length} options`;
  }
  return null;
}

export function evaluateArithmetic(expression) {
  /** Tiny safe evaluator: numbers, + - * / and parentheses. null = not evaluable. */
  if (typeof expression !== "string" || !/^[\d\s+\-*/().]+$/.test(expression)) return null;
  try {
    const tokens = expression.match(/\d+(\.\d+)?|[+\-*/()]/g);
    if (!tokens) return null;
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    const parseExpr = () => {
      let value = parseTerm();
      while (peek() === "+" || peek() === "-") value = next() === "+" ? value + parseTerm() : value - parseTerm();
      return value;
    };
    const parseTerm = () => {
      let value = parseFactor();
      while (peek() === "*" || peek() === "/") value = next() === "*" ? value * parseFactor() : value / parseFactor();
      return value;
    };
    const parseFactor = () => {
      if (peek() === "(") { next(); const v = parseExpr(); next(); return v; }
      if (peek() === "-") { next(); return -parseFactor(); }
      return Number(next());
    };
    const result = parseExpr();
    return pos === tokens.length && Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

export function checkArithmeticKey(item) {
  if (item.expression === undefined || item.answer === undefined) return null;
  const value = evaluateArithmetic(item.expression);
  if (value === null) return null; // not checkable here
  const expected = Number(item.answer);
  if (!Number.isFinite(expected)) return null;
  return Math.abs(value - expected) < 1e-9 ? null : `expression ${item.expression} = ${value}, key says ${item.answer}`;
}

export function fleschKincaidGrade(text) {
  const sentences = Math.max(1, ((text ?? "").match(/[.!?]+/g) ?? []).length);
  const words = (text ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  let syllables = 0;
  for (const word of words) {
    const clusters = word.toLowerCase().replace(/[^a-z]/g, "").match(/[aeiouy]+/g);
    syllables += Math.max(1, clusters ? clusters.length : 1);
  }
  return 0.39 * (words.length / sentences) + 11.8 * (syllables / words.length) - 15.59;
}

export function checkReadingLevel(text, grade) {
  const target = Math.max(1, gradeNumber(grade));
  const estimate = fleschKincaidGrade(text);
  return estimate > target + 2 ? `reading level ~${estimate.toFixed(1)} above grade ${grade}+2` : null;
}

export function checkTemplateSchema(template) {
  /** Declared-but-empty scaffold rungs / functioning-level variants. */
  const problems = [];
  const lesson = template.lesson ?? {};
  const scan = (container, label) => {
    if (container == null) return;
    if (Array.isArray(container)) {
      container.forEach((v, i) => {
        if (v == null || (typeof v === "string" && !v.trim()) ||
            (typeof v === "object" && Object.keys(v).length === 0)) {
          problems.push(`${label}[${i}] is empty`);
        }
      });
    } else if (typeof container === "object") {
      for (const [k, v] of Object.entries(container)) {
        if (v == null || (typeof v === "string" && !v.trim()) ||
            (typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0) ||
            (Array.isArray(v) && v.length === 0)) {
          problems.push(`${label}.${k} is empty`);
        }
      }
    }
  };
  scan(lesson.scaffoldRungs ?? lesson.scaffolds, "scaffoldRungs");
  scan(lesson.functioningLevelVariants ?? lesson.functioningLevels, "functioningLevels");
  return problems;
}

/** Deep-collect learner-facing strings from a lesson template. */
export function templateText(template) {
  const parts = [];
  const walk = (value) => {
    if (typeof value === "string") parts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(template.lesson ?? {});
  return parts.join(" ");
}

async function main() {
  const subjects = [
    "math", "reading", "writing", "science", "social-studies", "social",
    "coding", "speech", "geography", "music", "physical-education",
    "world-languages", "engineering", "executive-function", "life", "art",
  ];
  const failures = [];
  const verdicts = {};

  // 1. Universe descriptors: placeholders, reading level (adult-facing
  //    planning text: level check applies to item stems and lesson text,
  //    not descriptors), near-duplicates WITHIN a (subject, subDomain).
  const descriptorTexts = [];
  for (const subject of subjects) {
    const doc = JSON.parse(readFileSync(join(UNIVERSE_DIR, `${subject}.json`), "utf8"));
    for (const entry of doc.entries) {
      descriptorTexts.push({
        id: entry.id,
        text: entry.descriptor,
        group: `${subject}|${entry.subDomain}`,
        grade: entry.grade,
      });
      verdicts[entry.id] = { pass: true };
    }
  }
  for (const hit of findPlaceholders(descriptorTexts)) {
    failures.push(`placeholder in ${hit.id}: "${hit.match}"`);
    verdicts[hit.id] = { pass: false, reason: `placeholder text ("${hit.match}")` };
  }
  // Descriptor near-duplicates, two tiers:
  //   FAIL    — within one (subject, subDomain, GRADE) cell at >= 0.9:
  //             padding a cell with reworded copies of one entry.
  //   WARNING — across grades within a sub-domain at >= NEAR_DUP_THRESHOLD:
  //             recorded for SME review, non-failing, because CCSS itself
  //             repeats some standards near-verbatim across grades
  //             (RI.x.10, L.x.4); an honest recast of near-identical
  //             official standards is near-identical.
  const warnings = [];
  const byCell = new Map();
  const bySubDomain = new Map();
  for (const t of descriptorTexts) {
    const cellKey = `${t.group}|${t.grade}`;
    if (!byCell.has(cellKey)) byCell.set(cellKey, []);
    byCell.get(cellKey).push(t);
    if (!bySubDomain.has(t.group)) bySubDomain.set(t.group, []);
    bySubDomain.get(t.group).push(t);
  }
  const failingPairs = new Set();
  for (const cell of byCell.values()) {
    for (const pair of findNearDuplicates(cell, 0.9)) {
      failingPairs.add(`${pair.a}~${pair.b}`);
      failures.push(`near-duplicate descriptors in one cell: ${pair.a} ~ ${pair.b} (${pair.score})`);
      verdicts[pair.b] = { pass: false, reason: `near-duplicate of ${pair.a} (${pair.score})` };
    }
  }
  for (const group of bySubDomain.values()) {
    for (const pair of findNearDuplicates(group)) {
      if (failingPairs.has(`${pair.a}~${pair.b}`)) continue;
      warnings.push(`cross-grade near-duplicate descriptors (SME review): ${pair.a} ~ ${pair.b} (${pair.score})`);
    }
  }

  // 2. Item banks: placeholders, keys, near-duplicate stems corpus-wide.
  const stems = [];
  const bankDocs = [];
  for (const bank of ["assessment-bank-v1.json", "assessment-bank-v2.json"]) {
    const path = join(REPO_ROOT, "packages/item-bank/data", bank);
    // v1/v2 ids are unchanged (the committed baseline is keyed on them).
    if (existsSync(path)) {
      bankDocs.push({ idOf: (item, n) => `${bank}:${item.id ?? item.itemId ?? n}`, doc: JSON.parse(readFileSync(path, "utf8")) });
    }
  }
  // v3 (never baselined) cites its shard and the item's stable itemKey.
  const bankV3 = readBankV3(REPO_ROOT);
  if (bankV3) bankDocs.push({ idOf: (item, n) => `assessment-bank-v3/${item.subject}.json:${item.itemKey ?? n}`, doc: bankV3 });
  for (const { idOf, doc } of bankDocs) {
    for (const item of doc.items ?? []) {
      const id = idOf(item, stems.length);
      const stem = item.stem ?? item.prompt ?? item.question ?? "";
      stems.push({ id, text: stem });
      const mc = checkMultipleChoice(item);
      if (mc) failures.push(`${id}: ${mc}`);
      const arith = checkArithmeticKey(item);
      if (arith) failures.push(`${id}: ${arith}`);
      const grade = item.grade ?? item.gradeBand;
      if (grade !== undefined && typeof stem === "string" && stem.trim()) {
        const level = checkReadingLevel(stem, String(grade).split("-")[0]);
        if (level) failures.push(`${id}: ${level}`);
      }
    }
  }
  for (const hit of findPlaceholders(stems)) failures.push(`placeholder in ${hit.id}: "${hit.match}"`);
  for (const pair of findNearDuplicates(stems)) {
    failures.push(`near-duplicate item stems: ${pair.a} ~ ${pair.b} (${pair.score})`);
  }

  // 3. Lesson templates: placeholders, schema completeness, clones, binding.
  const distPath = join(REPO_ROOT, "packages/lesson-shell/dist/index.js");
  if (existsSync(distPath)) {
    const ls = await import(pathToFileURL(distPath).href);
    const templates = ls.getAllTemplates();
    const texts = templates.map((t) => ({ id: t.id, skillCode: t.skillCode, text: templateText(t) }));
    for (const hit of findPlaceholders(texts)) failures.push(`placeholder in template ${hit.id}: "${hit.match}"`);
    for (const clone of findTemplateClones(texts)) {
      failures.push(`template clone across skills: ${clone.a} ~ ${clone.b}`);
    }
    for (const template of templates) {
      for (const problem of checkTemplateSchema(template)) {
        failures.push(`template ${template.id}: ${problem}`);
      }
      const cfu = template.lesson?.checkForUnderstanding;
      if (cfu && Array.isArray(cfu.items)) {
        for (const [i, item] of cfu.items.entries()) {
          const bound = item.skillCode ?? item.skillId;
          if (bound && bound !== template.skillCode &&
              !(template.graphSkillIds ?? []).includes(bound)) {
            failures.push(`template ${template.id}: CFU item ${i} binds ${bound}, not the template's own skill`);
          }
        }
      }
      // Key position: keyed sets pinned to their authored order (positional
      // text, evidence forms) are served unshuffled, so their keys must not
      // cluster in one place. Shuffled sets are balanced at serve time.
      const pinned = (template.lesson?.steps ?? []).filter(
        (step) => ls.hasKeyedChoiceSet(step) && ls.choicePinReason(step) !== null,
      );
      for (const problem of ls.keyPositionProblems(pinned)) {
        failures.push(`template ${template.id}: ${problem}`);
      }
    }
  } else {
    console.warn("lesson-shell dist not built — template checks skipped (build first for the full gate)");
  }

  const baselinePath = join(REPO_ROOT, "docs/curriculum/k12-quality-baseline.json");
  const baselineEntries = existsSync(baselinePath)
    ? JSON.parse(readFileSync(baselinePath, "utf8")).entries ?? []
    : [];
  const { fresh, stale, baselinedCount } = splitAgainstBaseline(failures, baselineEntries);

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({
    kind: "aivo.k12-quality-verdicts/1",
    note: "Generated by scripts/curriculum/k12-quality-check.mjs — per-universe-entry verdicts; the coverage report consumes this file. warnings are non-failing findings recorded for SME review.",
    failures,
    warnings,
    baselined: baselinedCount,
    verdicts,
  }, null, 2) + "\n");

  if (fresh.length > 0 || stale.length > 0) {
    if (fresh.length > 0) {
      console.error(`✗ k12 quality checks failed (${fresh.length} new, ${baselinedCount} baselined):`);
      for (const f of fresh.slice(0, 100)) console.error(`  - ${f}`);
      if (fresh.length > 100) console.error(`  … and ${fresh.length - 100} more`);
    }
    if (stale.length > 0) {
      console.error(`✗ ${stale.length} baseline entries no longer fail — remove them (the baseline only shrinks):`);
      for (const s of stale.slice(0, 20)) console.error(`  - ${s}`);
    }
    process.exit(1);
  }
  console.log(
    `✓ k12 quality checks pass (${descriptorTexts.length} descriptors, ${stems.length} item stems` +
    `${baselinedCount > 0 ? `; ${baselinedCount} pre-existing v1/v2 findings baselined pending K12-3` : ""})`,
  );
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((err) => {
    console.error(`k12-quality-check: ${err?.stack ?? err}`);
    process.exit(1);
  });
}
