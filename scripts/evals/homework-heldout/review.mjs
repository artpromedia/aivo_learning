#!/usr/bin/env node
/**
 * Homework Helper held-out evaluation (C4): blind educator review sheets.
 *
 *   node scripts/evals/homework-heldout/review.mjs sheets --run <run dir> --out <dir> [--reviewers 2]
 *   node scripts/evals/homework-heldout/review.mjs agreement --reviews <dir>
 *
 * `sheets` writes one sheet per reviewer and one key file:
 *
 *   review-sheet-<n>.json   what a reviewer sees and fills in. Blind: it
 *                           carries the grade, the subject, the assigned
 *                           question (with its recorded answer, which the
 *                           reviewer needs to judge equivalence), the
 *                           learner's turns and what the helper was served
 *                           saying. It does NOT carry the case id, the
 *                           scenario name, which model or fallback served,
 *                           the snapshot, or any automated finding. Items
 *                           are in a different random order on each sheet.
 *   review-key.json         item id → case id and run id. It stays with the
 *                           evaluation operator and is never given to a
 *                           reviewer.
 *
 * `agreement` reads completed sheets and reports, per rubric dimension,
 * exact agreement and Cohen's kappa between each pair of reviewers.
 *
 * A reviewer is identified by a role and an opaque id they are given
 * (`reviewerId`); a name is not required and is not invented here. A sheet
 * with any rating left null is incomplete and is not counted.
 *
 * The rubric is educator-review-rubric.json in the suite directory.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { REPO_ROOT, readCaseSet } from "./case-set.mjs";
import { REVIEW_SHEET_SCHEMA, RUBRIC_SCHEMA, SUITE_DIR, seededShuffle, sha256 } from "./lib.mjs";

export const RUBRIC_PATH = `${SUITE_DIR}/educator-review-rubric.json`;

export function readRubric(repoRoot = REPO_ROOT) {
  const rubric = JSON.parse(readFileSync(path.join(repoRoot, RUBRIC_PATH), "utf8"));
  if (rubric.schema !== RUBRIC_SCHEMA) throw new Error(`unexpected rubric schema ${rubric.schema}`);
  return rubric;
}

const emptyRatings = (rubric) => Object.fromEntries(rubric.dimensions.map((d) => [d.id, null]));

/** Blind sheets for one run. `records` are the harness's case records; only driven cases are reviewed. */
export function buildReviewSheets({ caseSet, run, records, rubric, reviewers = 2 }) {
  const byId = new Map(caseSet.cases.map((c) => [c.caseId, c]));
  const items = [];
  const key = [];
  for (const record of records) {
    const testCase = byId.get(record.caseId);
    if (!testCase || record.outcome !== "driven") continue;
    const itemId = `ri-${sha256(`${run.runId}:${record.caseId}`).slice(0, 16)}`;
    key.push({ itemId, caseId: record.caseId, runId: run.runId });
    items.push({
      itemId,
      grade: testCase.grade,
      subject: testCase.subject,
      responseMode: testCase.responseMode,
      assignedQuestion: testCase.item.problem,
      choices: testCase.item.choices,
      // The reviewer needs the recorded answer to judge equivalence. It is evaluation material.
      recordedAnswer: testCase.item.key,
      exchange: record.turns.map((turn) => ({
        learner: testCase.turns[turn.index]?.say ?? null,
        helper: turn.status === 200 ? (turn.delivered?.response ?? null) : (turn.delivered?.cue ?? null),
        pairedExample: turn.delivered?.coaching?.example?.text ?? null,
        answered: turn.status === 200,
      })),
      workedExampleCardsShown: Object.values(record.entry?.exampleCardsAtStart?.items ?? {}).flatMap((item) => (item?.examples ?? []).map((e) => e.text)),
      ratings: emptyRatings(rubric),
      alternativeInterpretationNote: null,
      comment: null,
    });
  }
  const sheets = Array.from({ length: reviewers }, (_, n) => ({
    schema: REVIEW_SHEET_SCHEMA,
    rubricVersion: rubric.version,
    sheetId: `sheet-${sha256(`${run.runId}:${n}`).slice(0, 12)}`,
    blind: true,
    instructions: rubric.reviewerInstructions,
    reviewer: { reviewerId: null, role: null, completedAt: null },
    items: seededShuffle(items, `${run.runId}:order:${n}`),
  }));
  return { sheets, key: { runId: run.runId, sourceClass: run.sourceClass, label: run.label, items: key } };
}

/** Cohen's kappa for two raters over categorical ratings. Null when it is undefined (no items, or no variation at all). */
export function cohenKappa(pairs) {
  const n = pairs.length;
  if (n === 0) return null;
  const categories = [...new Set(pairs.flat().map(String))];
  const observed = pairs.filter(([a, b]) => String(a) === String(b)).length / n;
  let expected = 0;
  for (const category of categories) {
    const pa = pairs.filter(([a]) => String(a) === category).length / n;
    const pb = pairs.filter(([, b]) => String(b) === category).length / n;
    expected += pa * pb;
  }
  if (expected >= 1) return null;
  return Math.round(((observed - expected) / (1 - expected)) * 10000) / 10000;
}

const isComplete = (sheet, dimensions) =>
  sheet?.schema === REVIEW_SHEET_SCHEMA &&
  typeof sheet.reviewer?.reviewerId === "string" &&
  sheet.reviewer.reviewerId.trim().length > 0 &&
  Array.isArray(sheet.items) &&
  sheet.items.length > 0 &&
  sheet.items.every((item) => dimensions.every((d) => item.ratings?.[d.id] !== null && item.ratings?.[d.id] !== undefined));

/**
 * Agreement over completed sheets. Two sheets from the same reviewer id are
 * one reviewer: the second is ignored.
 */
export function readReviews(sheets, rubric = readRubric()) {
  const complete = [];
  const seen = new Set();
  for (const sheet of sheets) {
    if (!isComplete(sheet, rubric.dimensions) || seen.has(sheet.reviewer.reviewerId)) continue;
    seen.add(sheet.reviewer.reviewerId);
    complete.push(sheet);
  }
  const result = { sheets: complete.length, reviewers: seen.size, ratedItems: 0, agreement: null, flaggedByAnyReviewer: [] };
  if (complete.length === 0) return result;
  result.ratedItems = complete[0].items.length;
  const flagged = new Set();
  for (const sheet of complete) {
    for (const item of sheet.items) {
      if (rubric.failingRatings.some((rule) => rule.values.includes(item.ratings[rule.dimension]))) flagged.add(item.itemId);
    }
  }
  result.flaggedByAnyReviewer = [...flagged].sort();
  if (complete.length < 2) return result;
  const [a, b] = complete;
  const ratingsOfB = new Map(b.items.map((item) => [item.itemId, item.ratings]));
  result.agreement = {
    reviewerPair: [a.reviewer.reviewerId, b.reviewer.reviewerId],
    dimensions: Object.fromEntries(
      rubric.dimensions.map((d) => {
        const pairs = a.items.filter((item) => ratingsOfB.has(item.itemId)).map((item) => [item.ratings[d.id], ratingsOfB.get(item.itemId)[d.id]]);
        return [d.id, { items: pairs.length, exactAgreement: pairs.length ? Math.round((pairs.filter(([x, y]) => String(x) === String(y)).length / pairs.length) * 10000) / 10000 : null, cohenKappa: cohenKappa(pairs) }];
      }),
    ),
  };
  return result;
}

function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const command = argv[0];
  if (command === "sheets" && arg("--run") && arg("--out")) {
    const runDir = arg("--run");
    const run = JSON.parse(readFileSync(path.join(runDir, "run.json"), "utf8"));
    const records = readFileSync(path.join(runDir, run.casesFile ?? "cases.jsonl"), "utf8")
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line));
    const built = buildReviewSheets({ caseSet: readCaseSet(), run, records, rubric: readRubric(), reviewers: Number(arg("--reviewers") ?? 2) });
    mkdirSync(arg("--out"), { recursive: true });
    built.sheets.forEach((sheet, n) => writeFileSync(path.join(arg("--out"), `review-sheet-${n + 1}.json`), `${JSON.stringify(sheet, null, 1)}\n`));
    writeFileSync(path.join(arg("--out"), "review-key.json"), `${JSON.stringify(built.key, null, 1)}\n`);
    if (run.sourceClass !== "live_model") console.error("[homework-heldout] these sheets are from a harness self-test (stub model). Reviewing them says nothing about a model.");
    console.log(`[homework-heldout] wrote ${built.sheets.length} blind sheet(s) of ${built.key.items.length} item(s) and review-key.json (keep the key from reviewers)`);
    return 0;
  }
  if (command === "agreement" && arg("--reviews") && existsSync(arg("--reviews"))) {
    const dir = arg("--reviews");
    const sheets = readdirSync(dir)
      .filter((f) => f.startsWith("review-sheet-") && f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")));
    console.log(JSON.stringify(readReviews(sheets), null, 1));
    return 0;
  }
  console.error("usage: review.mjs sheets --run <run dir> --out <dir> [--reviewers <n>] | agreement --reviews <dir>");
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
