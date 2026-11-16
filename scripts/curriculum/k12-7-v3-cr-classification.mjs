#!/usr/bin/env node
/**
 * K12-7 — v3 assessment-bank CONSTRUCTED-RESPONSE CLASSIFICATION (A3).
 *
 * Classifies all 18,609 constructed-response items in
 * `packages/item-bank/data/assessment-bank-v3/` into three scoring-readiness
 * buckets using conservative, inspectable predicates over `prompt`,
 * `response.exemplar`, and `response.criteria`:
 *   - `deterministic_exact_key`: asks for a single atomic numeric, symbolic,
 *     word, or edit output with no open prose, explanation, oral/AAC, drawing,
 *     or helper-mediated physical action.
 *   - `rule_scorable`: discrete structured task (ordering, sorting, matching,
 *     multi-slot tables/charts, code tracing/repair, numeric/algebraic checks)
 *     scorable by explicit structural rules once authored into a typed schema.
 *   - `rubric_needing_scorer`: open explanation/critique/interpretation, drawing,
 *     spoken/AAC performance, or physical manipulative task requiring human or
 *     rubric-validated scoring.
 *
 * Usage:
 *   node scripts/curriculum/k12-7-v3-cr-classification.mjs           # regenerate tracked JSON
 *   node scripts/curriculum/k12-7-v3-cr-classification.mjs --check   # fail on drift
 *   node scripts/curriculum/k12-7-v3-cr-classification.mjs --report [--json]
 * Options: --bank <dir>, --out <file>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { bankContentDigest } from "./k12-3-validate-bank.mjs";
import { BANK_V3_DIR, readBankV3, readBankV3Dir } from "./item-bank-v3.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const CR_CLASSIFICATION_SCHEMA = "aivo.assessment-bank-v3.cr-classification/1";
export const CR_CLASSIFICATION_FILE = "docs/assessment/k12-7-v3-cr-classification.json";
export const CR_CATEGORIES = Object.freeze([
  "deterministic_exact_key",
  "rule_scorable",
  "rubric_needing_scorer",
]);

const GRADE_GROUPS = Object.freeze([
  { id: "k-2", grades: ["K", "1", "2"] },
  { id: "3-5", grades: ["3", "4", "5"] },
  { id: "6-8", grades: ["6", "7", "8"] },
  { id: "9-12", grades: ["9", "10", "11", "12"] },
]);

const byCodepoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Conservatively classify one v3 constructed-response item.
 * Returns `{ category, reason }`.
 */
export function classifyConstructedItem(item) {
  const prompt = String(item?.prompt ?? "");
  const exemplar = String(item?.response?.exemplar ?? "").trim();
  const criteria = Array.isArray(item?.response?.criteria) ? item.response.criteria : [];
  const allText = `${prompt}\n${exemplar}\n${criteria.join("\n")}`;
  const lowPrompt = prompt.toLowerCase();
  const lowAll = allText.toLowerCase();

  // 1. Physical / hands-on / helper-mediated manipulation.
  if (
    /\b(presenter material|point to|points to|direct a helper|ask a helper|show a helper|act out|play the scene|fold|tape|glue|cut out|scissor|balance on|stand on|throw|catch|dribble|stride|jog|skip|hop|stretch|sculpt|clay|tube|crayon)\b/.test(
      lowAll,
    )
  ) {
    return { category: "rubric_needing_scorer", reason: "physical_or_helper_mediated" };
  }

  // 2. Spoken / oral / AAC / singing / rhythmic performance.
  if (
    /\b(aac|talker|say or sign|say aloud|read aloud|speak|pronounc|sing|hum|clap|pitch|loudness|sign it|voice note|listener|oral)\b/.test(
      lowAll,
    )
  ) {
    return { category: "rubric_needing_scorer", reason: "oral_aac_or_auditory_performance" };
  }

  // 3. Visual creation / drawing / painting.
  if (/\b(draw|sketch|paint|make a drawing|illustrate|collage|storyboard)\b/.test(lowPrompt)) {
    return { category: "rubric_needing_scorer", reason: "drawing_or_visual_creation" };
  }

  // 4. Open prose explanation, critique, justification, or free composition.
  if (
    /\b(explain|why|justif|argue|critique|analyze|interpret|evaluate|defend|reflect|describe|compare|contrast|propose|design|create|invent|suggest|write a paragraph|write a critique|write a short|write a story|tell a story|make up a story|draft a|name a limit|one limit|give one example|give an example|in your own words|ask .+ about)\b/.test(
      lowPrompt,
    )
  ) {
    return { category: "rubric_needing_scorer", reason: "open_explanation_or_composition" };
  }
  if (/\b(accept equivalent|own observations|preferred mode|accessible mode|with no speed score)\b/.test(lowAll)) {
    return { category: "rubric_needing_scorer", reason: "open_observation_or_rubric_equivalence" };
  }

  // 5. Atomic single-value / single-edit exact key candidates.
  const compoundJoin = /\b(and tell|and explain|and show|and say|and check|and test|then tell|then explain)\b/.test(
    lowPrompt,
  );
  if (
    !compoundJoin &&
    criteria.length === 1 &&
    exemplar.length > 0 &&
    exemplar.length <= 36 &&
    !/[;:]|\bor\b|presenter|response:|helper|card|sticker/i.test(exemplar)
  ) {
    if (/\b(fix just|replace only|change only|what number|how many|calculate|compute|solve for|find the value|what is the|in which chapter)\b/.test(lowPrompt)) {
      return { category: "deterministic_exact_key", reason: "single_atomic_exact_output" };
    }
  }

  // 6. Structured discrete ordering, sorting, matching, repair, or multi-slot computation.
  if (
    /\b(in order|order the|arrange|sequence|sort|classify|group|match|pair|tree|table|chart|complete:|rewrite|edit|revise|fix the|swap|trace|branch|loop|how many|calculate|compute|solve|find|counts?|tag|equation|expression|slope rule|derivative|determinant|volume|area|fraction)\b/.test(
      lowPrompt,
    ) &&
    !/\b(write an essay|write a letter|write a report|make an argument)\b/.test(lowPrompt)
  ) {
    return { category: "rule_scorable", reason: "structured_discrete_rule" };
  }

  // 7. Conservative fallback: requires rubric or human judgment.
  return { category: "rubric_needing_scorer", reason: "open_or_unstructured_prompt" };
}

function emptyCounts() {
  return {
    constructed: 0,
    multiple_choice: 0,
    deterministic_exact_key: 0,
    rule_scorable: 0,
    rubric_needing_scorer: 0,
  };
}

/**
 * Compute deterministic CR classification summary across the entire v3 bank.
 */
export function buildCrClassification(bank) {
  if (!bank || !Array.isArray(bank.items)) {
    throw new Error("buildCrClassification: bank must carry an items array");
  }
  const totals = emptyCounts();
  const byReason = {};
  const subjectMap = new Map();
  const gradeGroupMap = new Map(GRADE_GROUPS.map((g) => [g.id, emptyCounts()]));
  const gradeMap = new Map();

  for (const item of bank.items) {
    if (!subjectMap.has(item.subject)) subjectMap.set(item.subject, emptyCounts());
    if (!gradeMap.has(item.gradeBand)) gradeMap.set(item.gradeBand, emptyCounts());
    const subjRow = subjectMap.get(item.subject);
    const gradeRow = gradeMap.get(item.gradeBand);
    const groupDef = GRADE_GROUPS.find((g) => g.grades.includes(item.gradeBand));
    const groupRow = groupDef ? gradeGroupMap.get(groupDef.id) : null;

    if (!item.response) {
      totals.multiple_choice += 1;
      subjRow.multiple_choice += 1;
      gradeRow.multiple_choice += 1;
      if (groupRow) groupRow.multiple_choice += 1;
      continue;
    }

    const { category, reason } = classifyConstructedItem(item);
    totals.constructed += 1;
    totals[category] += 1;
    subjRow.constructed += 1;
    subjRow[category] += 1;
    gradeRow.constructed += 1;
    gradeRow[category] += 1;
    if (groupRow) {
      groupRow.constructed += 1;
      groupRow[category] += 1;
    }
    byReason[reason] = (byReason[reason] ?? 0) + 1;
  }

  const bySubject = [...subjectMap.keys()]
    .sort(byCodepoint)
    .map((subject) => ({ subject, ...subjectMap.get(subject) }));
  const byGradeGroup = GRADE_GROUPS.map((g) => ({ gradeGroup: g.id, ...gradeGroupMap.get(g.id) }));
  const gradeOrder = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
  const byGrade = [...gradeMap.keys()]
    .sort((a, b) => gradeOrder.indexOf(a) - gradeOrder.indexOf(b))
    .map((grade) => ({ grade, ...gradeMap.get(grade) }));

  return {
    schema: CR_CLASSIFICATION_SCHEMA,
    bankId: bank.bankId,
    bankItems: bank.items.length,
    bankContentSha256: bankContentDigest(bank.items),
    note:
      "Conservative static classification of v3 constructed-response items over prompt, response.exemplar, and response.criteria; " +
      "no database schema migration or live scorer behavior is implied or enabled.",
    totals,
    byReason: Object.fromEntries(Object.keys(byReason).sort(byCodepoint).map((k) => [k, byReason[k]])),
    bySubject,
    byGradeGroup,
    byGrade,
  };
}

export function formatCrClassificationReport(data) {
  const lines = [];
  const t = data.totals;
  lines.push(`v3 constructed-response classification — bank content sha256 ${data.bankContentSha256}`);
  lines.push(
    `items ${data.bankItems}: constructed ${t.constructed}, multiple_choice ${t.multiple_choice}`,
  );
  lines.push(
    `categories (${t.constructed}): deterministic_exact_key ${t.deterministic_exact_key}, ` +
      `rule_scorable ${t.rule_scorable}, rubric_needing_scorer ${t.rubric_needing_scorer}`,
  );
  lines.push("");
  lines.push("by subject:");
  lines.push("  subject               CR     exact    rule    rubric");
  for (const row of data.bySubject) {
    lines.push(
      `  ${row.subject.padEnd(20)}${String(row.constructed).padStart(5)}` +
        `${String(row.deterministic_exact_key).padStart(8)}` +
        `${String(row.rule_scorable).padStart(9)}` +
        `${String(row.rubric_needing_scorer).padStart(9)}`,
    );
  }
  lines.push("");
  lines.push("by grade group:");
  lines.push("  grade group           CR     exact    rule    rubric");
  for (const row of data.byGradeGroup) {
    lines.push(
      `  ${row.gradeGroup.padEnd(20)}${String(row.constructed).padStart(5)}` +
        `${String(row.deterministic_exact_key).padStart(8)}` +
        `${String(row.rule_scorable).padStart(9)}` +
        `${String(row.rubric_needing_scorer).padStart(9)}`,
    );
  }
  return lines;
}

function loadBank({ root, bankDir }) {
  const bank = bankDir ? readBankV3Dir(bankDir) : readBankV3(root);
  if (!bank) throw new Error(`the v3 item bank (${BANK_V3_DIR}/) is missing`);
  return bank;
}

export function generateCrClassification({ root = ROOT, bankDir, outFile, write = true } = {}) {
  const target = outFile ?? join(root, CR_CLASSIFICATION_FILE);
  const bank = loadBank({ root, bankDir });
  const report = buildCrClassification(bank);
  const text = `${JSON.stringify(report, null, 2)}\n`;
  const existing = existsSync(target) ? readFileSync(target, "utf8").replace(/\r\n/g, "\n") : null;
  const changed = existing !== text;
  if (write && changed) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return { report, changed, target };
}

export function checkCrClassification({ root = ROOT, bankDir, outFile } = {}) {
  const target = outFile ?? join(root, CR_CLASSIFICATION_FILE);
  if (!existsSync(target)) {
    throw new Error(`${relative(root, target)} is missing: run node scripts/curriculum/k12-7-v3-cr-classification.mjs`);
  }
  const bank = loadBank({ root, bankDir });
  const expected = buildCrClassification(bank);
  const actual = JSON.parse(readFileSync(target, "utf8"));
  const problems = [];
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    problems.push(
      `${relative(root, target)} differs from regenerated classification — run node scripts/curriculum/k12-7-v3-cr-classification.mjs`,
    );
  }
  return { problems, report: expected };
}

function parseArgs(argv) {
  const options = { check: false, report: false, json: false };
  const valued = { "--bank": "bankDir", "--out": "outFile" };
  const usage = "Usage: node scripts/curriculum/k12-7-v3-cr-classification.mjs [--check | --report [--json]] [--bank <dir>] [--out <file>]";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") options.check = true;
    else if (arg === "--report") options.report = true;
    else if (arg === "--json") options.json = true;
    else if (Object.hasOwn(valued, arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`${arg} needs a value\n${usage}`);
      options[valued[arg]] = value;
      i += 1;
    } else throw new Error(`unknown argument ${arg}\n${usage}`);
  }
  if (options.check && options.report) throw new Error(`use --check or --report, not both\n${usage}`);
  if (options.json && !options.report) throw new Error(`--json goes with --report\n${usage}`);
  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.check) {
      const { problems, report } = checkCrClassification({ bankDir: opts.bankDir, outFile: opts.outFile });
      if (problems.length > 0) {
        console.error(problems.join("\n"));
        process.exit(1);
      }
      console.log(
        `✓ v3 CR classification in sync (${report.totals.constructed} CR: ` +
          `exact=${report.totals.deterministic_exact_key}, rule=${report.totals.rule_scorable}, rubric=${report.totals.rubric_needing_scorer})`,
      );
    } else if (opts.report) {
      const bank = loadBank({ root: ROOT, bankDir: opts.bankDir });
      const report = buildCrClassification(bank);
      console.log(opts.json ? JSON.stringify(report, null, 2) : formatCrClassificationReport(report).join("\n"));
    } else {
      const { report, changed, target } = generateCrClassification({ bankDir: opts.bankDir, outFile: opts.outFile });
      console.log(
        `v3 CR classification ${changed ? "written" : "unchanged"} at ${relative(ROOT, target)}: ` +
          `${report.totals.constructed} CR (exact=${report.totals.deterministic_exact_key}, ` +
          `rule=${report.totals.rule_scorable}, rubric=${report.totals.rubric_needing_scorer})`,
      );
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
