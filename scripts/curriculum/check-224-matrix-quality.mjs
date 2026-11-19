#!/usr/bin/env node
/**
 * Automated anti-duplication, stem-similarity, answer-leakage, learner-register,
 * and structural reconciliation gate across:
 *   1. All 224 authored grade × subject cells under
 *      `docs/curriculum/grade-level-teaching-2026-11/cells/<subject>.json`
 *   2. All 208 adjacent grade-neighbor comparisons
 *   3. Exact 4,428-objective work-order denominator reconciliation (24 adult separate)
 *   4. Live serving templates (`NOVA_BAND_TEMPLATES` and `SCORED_LESSON_DEFINITIONS`)
 *      in `@aivo/lesson-shell`
 *
 * Exports pure functions (`auditMatrixCells`, `auditServingTemplates`, `normalizeStem`,
 * `trigramJaccard`) so planted-defect unit tests verify every detector rule.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL_GRADES, CANONICAL_SUBJECTS } from "./validate-subject-authoring.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = path.join(REPO_ROOT, "docs/curriculum/grade-level-teaching-2026-11");

const PLACEHOLDER_RE = /\b(TODO|TBD|lorem|ipsum|placeholder|dummy|fake)\b|\[insert|sample (item|question|answer|stem|content|lesson|entry|descriptor)/i;
const NOT_NEUTRAL_RE = /\b(wrong|incorrect|bad|careless|silly|lazy|fail|failed|failure|mistake)\b/i;
const NOT_FOR_LEARNERS_RE = /\b(grade \d+|grade-level|kindergarten|below-grade|above-grade|iep|diagnos\w*|disab\w*|deficit|disorder|remedial|low-functioning|high-functioning)\b/i;

const COMMON_NAMES_RE = /\b(maya|liam|noah|ava|leo|sofia|mateo|chloe|lucas|amara|ethan|zoe|omar|priya|elena|sam|alex|jordan|taylor|kai|nina|devon|hana|diego|nadia|tariq|rosa|owen|keiko|ben|mia)\b/gi;

export function normalizeStem(text) {
  return String(text || "")
    .toLowerCase()
    .replace(COMMON_NAMES_RE, " NAME ")
    .replace(/\b(pre-?k|kindergarten|grade\s*\d+|g\d+)\b/g, " GRADE ")
    .replace(/\b\d+(?:\.\d+)?%?\b/g, " NUM ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function wordTrigrams(text) {
  const words = normalizeStem(text).split(" ").filter(Boolean);
  const set = new Set();
  for (let i = 0; i <= words.length - 3; i++) {
    set.add(words.slice(i, i + 3).join(" "));
  }
  return set;
}

export function trigramJaccard(aText, bText) {
  const a = aText instanceof Set ? aText : wordTrigrams(aText);
  const b = bText instanceof Set ? bText : wordTrigrams(bText);
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function sha256Hex(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

/**
 * Pure detector over an array of compiled 224-cell objects.
 * Returns structured defect findings `{ code, cellKey, detail }`.
 */
export function auditMatrixCells(cells, options = {}) {
  const { checkGlobalCount = true } = options;
  const defects = [];

  if (checkGlobalCount) {
    if (cells.length !== 224) {
      defects.push({ code: "cell_count_mismatch", cellKey: "GLOBAL", detail: `Expected 224 cells, found ${cells.length}` });
    }
    const subjectsPresent = new Set(cells.map((c) => c.subject));
    if (!subjectsPresent.has("reading") || !subjectsPresent.has("writing")) {
      defects.push({ code: "merged_sage_subjects", cellKey: "GLOBAL", detail: "Reading and Writing must remain distinct under Sage" });
    }
    if (!subjectsPresent.has("executive-function") || !subjectsPresent.has("life")) {
      defects.push({ code: "merged_compass_subjects", cellKey: "GLOBAL", detail: "Executive Function and Life Skills must remain distinct under Compass" });
    }
  }

  const globalStemIndex = new Map();
  const globalTrigrams = [];

  for (const cell of cells) {
    const key = cell.cellKey || `${cell.subject}:${cell.grade}`;

    // 1. Epistemic honesty: zero fabricated human educator approvals
    if (cell.authoringLineage?.reviewerState !== "draft_pending_review" || cell.authoringLineage?.reviewedBy !== null) {
      defects.push({ code: "fabricated_human_review", cellKey: key, detail: "reviewerState must stay draft_pending_review with reviewedBy: null" });
    }
    if (cell.teacherReviewPacket?.reviewerState !== "draft_pending_review" || cell.teacherReviewPacket?.reviewedBy !== null) {
      defects.push({ code: "fabricated_packet_review", cellKey: key, detail: "teacherReviewPacket must stay draft_pending_review with reviewedBy: null" });
    }

    // 2. SHA-256 content digest integrity
    if (cell.authoringLineage?.contentSha256) {
      const expectedDigest = sha256Hex({
        subject: cell.subject,
        grade: cell.grade,
        skillId: cell.servingSkillId,
        objectiveId: cell.objectiveId,
        lessonTitle: cell.lessonTitle,
        courseAndOffering: cell.courseAndOffering,
        entryElicitation: cell.entryElicitation,
        workedExample: cell.workedExample,
        guidedPrompt: cell.guidedPrompt,
        misconceptionAndRouting: cell.misconceptionAndRouting,
        independentOpportunity: cell.independentOpportunity,
        transferOpportunity: cell.transferOpportunity,
        delayedRetrieval: cell.delayedRetrieval,
        supportsAndAccommodations: cell.supportsAndAccommodations,
      });
      if (cell.authoringLineage.contentSha256 !== expectedDigest) {
        defects.push({ code: "content_digest_mismatch", cellKey: key, detail: "authoringLineage.contentSha256 does not match cell payload" });
      }
    }

    // 3. Forbidden placeholders
    const rawStr = JSON.stringify(cell);
    const ph = rawStr.match(PLACEHOLDER_RE);
    if (ph) {
      defects.push({ code: "forbidden_placeholder", cellKey: key, detail: `Matched forbidden placeholder "${ph[0]}"` });
    }

    // 4. Neutral misconception feedback & learner-register safety
    const fb = cell.misconceptionAndRouting?.responseSpecificFeedback || "";
    const nn = fb.match(NOT_NEUTRAL_RE);
    if (nn) {
      defects.push({ code: "feedback_not_neutral", cellKey: key, detail: `Non-neutral word "${nn[0]}" in misconception feedback` });
    }

    const isIepLifeObj = cell.servingSkillId === "aivo.life.9.explain-iep-504";
    const learnerFields = [
      ["entryElicitation.warmupPrompt", cell.entryElicitation?.warmupPrompt],
      ["workedExample.stimulus", cell.workedExample?.stimulus],
      ["workedExample.teacherThinkAloud", cell.workedExample?.teacherThinkAloud],
      ["guidedPrompt.stimulus", cell.guidedPrompt?.stimulus],
      ["misconceptionAndRouting.responseSpecificFeedback", fb],
      ["independentOpportunity.stimulus", cell.independentOpportunity?.stimulus],
      ["transferOpportunity.stimulus", cell.transferOpportunity?.stimulus],
      ["delayedRetrieval.stimulus", cell.delayedRetrieval?.applicable ? cell.delayedRetrieval?.stimulus : ""],
    ];
    for (const [fName, text] of learnerFields) {
      if (!text) continue;
      const m = text.match(NOT_FOR_LEARNERS_RE);
      if (m && !(isIepLifeObj && /^iep$/i.test(m[0]))) {
        defects.push({ code: "not_for_learner_surface", cellKey: key, detail: `${fName} contains disallowed learner term "${m[0]}"` });
      }
    }

    // 5. Accessibility alt descriptions
    for (const part of ["workedExample", "guidedPrompt", "independentOpportunity", "transferOpportunity"]) {
      const alt = cell[part]?.mediaRef?.altDescription;
      if (!alt || alt.trim().length < 15) {
        defects.push({ code: "missing_alt_description", cellKey: key, detail: `${part}.mediaRef.altDescription missing or too short` });
      }
    }

    // 6. Intra-cell & cross-cell stem duplication + similarity
    const stims = [
      ["workedExample", cell.workedExample?.stimulus],
      ["guidedPrompt", cell.guidedPrompt?.stimulus],
      ["independentOpportunity", cell.independentOpportunity?.stimulus],
      ["transferOpportunity", cell.transferOpportunity?.stimulus],
    ];
    if (cell.delayedRetrieval?.applicable) {
      stims.push(["delayedRetrieval", cell.delayedRetrieval?.stimulus]);
    }

    const cellTgs = [];
    for (const [role, stim] of stims) {
      const norm = normalizeStem(stim);
      const tg = wordTrigrams(stim);
      if (globalStemIndex.has(norm)) {
        defects.push({
          code: "copied_normalized_stem",
          cellKey: key,
          detail: `${role} normalized stem duplicates ${globalStemIndex.get(norm)}`,
        });
      } else {
        globalStemIndex.set(norm, `${key}.${role}`);
      }
      for (const [prevRole, prevTg] of cellTgs) {
        const sim = trigramJaccard(tg, prevTg);
        if (sim >= 0.55) {
          defects.push({
            code: "intra_cell_similar_stimuli",
            cellKey: key,
            detail: `${role} vs ${prevRole} trigram Jaccard ${sim.toFixed(2)} >= 0.55`,
          });
        }
      }
      cellTgs.push([role, tg]);
      globalTrigrams.push({ id: `${key}.${role}`, cellKey: key, tg });
    }

    // 7. Worked-example disclosure leakage into independent / transfer / delayed forms
    const disclosures = cell.workedExample?.disclosureTokens || [];
    for (const tok of disclosures) {
      const clean = String(tok).trim().toLowerCase();
      if (clean.length < 4) continue;
      for (const [role, stim] of [
        ["independentOpportunity", cell.independentOpportunity?.stimulus],
        ["transferOpportunity", cell.transferOpportunity?.stimulus],
        ["delayedRetrieval", cell.delayedRetrieval?.applicable ? cell.delayedRetrieval?.stimulus : ""],
      ]) {
        if (stim && stim.toLowerCase().includes(clean)) {
          defects.push({
            code: "worked_example_answer_leak",
            cellKey: key,
            detail: `${role} stimulus leaks workedExample disclosure token "${tok}"`,
          });
        }
      }
    }

    // 8. Indistinguishable distractors / missing misconception rationale
    const distractors = cell.independentOpportunity?.plausibleDistractors || [];
    const seenDist = new Set();
    const normChoice = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
    for (const d of distractors) {
      const nd = normChoice(d.option);
      if (!nd || seenDist.has(nd)) {
        defects.push({ code: "indistinguishable_distractor", cellKey: key, detail: `Duplicate or empty distractor "${d.option}"` });
      }
      seenDist.add(nd);
      if (!d.misconceptionId || !d.rationale || d.rationale.trim().length < 10) {
        defects.push({ code: "unmapped_distractor", cellKey: key, detail: `Distractor "${d.option}" missing misconceptionId or rationale` });
      }
    }
    const keyNorm = normChoice(cell.independentOpportunity?.answerKeyOrRubric);
    if (keyNorm && seenDist.has(keyNorm)) {
      defects.push({ code: "distractor_matches_key", cellKey: key, detail: "A distractor matches the answer key" });
    }
  }

  // 9. Cross-cell high similarity check (catches boilerplate stamped across grades/subjects)
  for (let i = 0; i < globalTrigrams.length; i++) {
    for (let j = i + 1; j < globalTrigrams.length; j++) {
      if (globalTrigrams[i].cellKey === globalTrigrams[j].cellKey) continue;
      const sim = trigramJaccard(globalTrigrams[i].tg, globalTrigrams[j].tg);
      if (sim >= 0.72) {
        defects.push({
          code: "cross_cell_near_duplicate",
          cellKey: globalTrigrams[i].cellKey,
          detail: `${globalTrigrams[i].id} and ${globalTrigrams[j].id} trigram Jaccard ${sim.toFixed(2)} >= 0.72`,
        });
      }
    }
  }

  return defects;
}

/**
 * Audits live `@aivo/lesson-shell` serving templates for known answer-leakage
 * and repeated-solution defects (ra5 angle cue, ba2/ba8 balance equation
 * repetition, lf4/lf6/lf8 linear-functions repetition, and scored-lesson gate).
 */
export async function auditServingTemplates() {
  const shellMod = await import("../../packages/lesson-shell/dist/index.js");
  const defects = [];

  // Check all 6 scored lessons pass completeness gate
  if (!Array.isArray(shellMod.SCORED_LESSON_DEFINITIONS) || shellMod.SCORED_LESSON_DEFINITIONS.length < 6) {
    defects.push({
      code: "scored_lessons_missing",
      cellKey: "lesson-shell",
      detail: `Expected >= 6 SCORED_LESSON_DEFINITIONS, got ${shellMod.SCORED_LESSON_DEFINITIONS?.length ?? 0}`,
    });
  } else {
    for (const def of shellMod.SCORED_LESSON_DEFINITIONS) {
      const res = shellMod.validateScoredLesson(def);
      if (res.issues.length > 0) {
        defects.push({
          code: "scored_lesson_gate_failure",
          cellKey: def.key,
          detail: `${res.issues.length} issue(s): ${res.issues[0].code} at ${res.issues[0].path}`,
        });
      }
    }
  }

  // Check Grade 4 right-angles simplified prompt does not leak 90°
  const g4Angles = shellMod.getTemplateById("nova.right-angles.v1");
  const ra5 = g4Angles?.lesson.steps.find((s) => s.id === "ra5");
  if (!ra5 || /90\s*°|90\s*deg/i.test(ra5.simplePrompt || "")) {
    defects.push({
      code: "practice_simplified_prompt_answer_leak",
      cellKey: "nova.right-angles.v1#ra5",
      detail: `ra5.simplePrompt leaks target angle: "${ra5?.simplePrompt}"`,
    });
  }

  // Check Grade 6 balance-equations exit check does not repeat worked equation x + 3 = 7
  const g6Eq = shellMod.getTemplateById("nova.balance-equations.v1");
  const ba2 = g6Eq?.lesson.steps.find((s) => s.id === "ba2");
  const ba8 = g6Eq?.lesson.steps.find((s) => s.id === "ba8");
  if (!ba2 || /4\s*\+\s*3\s*=\s*7/.test(ba2.prompt || "")) {
    defects.push({
      code: "worked_example_prereveals_check",
      cellKey: "nova.balance-equations.v1#ba2",
      detail: `ba2 still pre-reveals 4 + 3 = 7: "${ba2?.prompt}"`,
    });
  }
  if (!ba8 || /x\s*\+\s*3\s*=\s*7/i.test(ba8.prompt || "")) {
    defects.push({
      code: "exit_check_repeats_guided_equation",
      cellKey: "nova.balance-equations.v1#ba8",
      detail: `ba8 repeats x + 3 = 7 from guided scale step: "${ba8?.prompt}"`,
    });
  }

  // Check Grade 9-12 linear-functions has courseScope and fresh non-repeated check equations
  const hsLin = shellMod.getTemplateById("nova.linear-functions.v1");
  if (!hsLin?.courseScope || !hsLin.courseScope.courseNames?.length) {
    defects.push({
      code: "missing_hs_course_scope",
      cellKey: "nova.linear-functions.v1",
      detail: "9-12 linear-functions template must declare explicit courseScope metadata",
    });
  }
  const lf6 = hsLin?.lesson.steps.find((s) => s.id === "lf6");
  const lf8 = hsLin?.lesson.steps.find((s) => s.id === "lf8");
  if (!lf6 || /\(\s*1\s*,\s*1\s*\)/.test(lf6.prompt || "")) {
    defects.push({
      code: "check_repeats_worked_points",
      cellKey: "nova.linear-functions.v1#lf6",
      detail: `lf6 still repeats (1,1) from worked example: "${lf6?.prompt}"`,
    });
  }
  if (!lf8 || /2x\s*-\s*1/i.test(lf8.prompt || "")) {
    defects.push({
      code: "exit_repeats_worked_equation",
      cellKey: "nova.linear-functions.v1#lf8",
      detail: `lf8 still repeats y = 2x - 1 from worked example: "${lf8?.prompt}"`,
    });
  }

  return defects;
}

async function main() {
  const indexPath = path.join(OUT_DIR, "matrix-index.json");
  if (!fs.existsSync(indexPath)) {
    console.error(`Missing compiled matrix index: ${indexPath}. Run build-224-matrix.mjs first.`);
    process.exit(1);
  }
  const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  const comparisonsDoc = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "grade-neighbor-comparisons.json"), "utf8"));

  const allCells = [];
  for (const subject of CANONICAL_SUBJECTS) {
    const shard = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "cells", `${subject}.json`), "utf8"));
    allCells.push(...shard.cells);
  }

  const defects = [];
  if (comparisonsDoc.totalComparisons !== 208) {
    defects.push({
      code: "neighbor_comparison_count_mismatch",
      cellKey: "GLOBAL",
      detail: `Expected 208 adjacent grade-neighbor comparisons, got ${comparisonsDoc.totalComparisons}`,
    });
  }
  if (!index.reconciliationCheck?.matchesWorkOrderExactly) {
    defects.push({
      code: "work_order_reconciliation_mismatch",
      cellKey: "GLOBAL",
      detail: "Matrix cell counts do not reconcile exactly to work-order totals (4,428 Pre-K–12 + 24 adult separate)",
    });
  }

  defects.push(...auditMatrixCells(allCells));
  defects.push(...(await auditServingTemplates()));

  if (defects.length > 0) {
    console.error(`224-matrix quality gate FAILED (${defects.length} defect(s)):`);
    for (const d of defects.slice(0, 40)) {
      console.error(`  [${d.code}] ${d.cellKey}: ${d.detail}`);
    }
    if (defects.length > 40) console.error(`  ... and ${defects.length - 40} more`);
    process.exit(1);
  }

  console.log(
    `224-matrix quality gate PASS: 224 cells, 208 grade-neighbor comparisons, 4,428 objectives reconciled, 6 scored lessons + 3 Nova band template fixes verified, 0 defects.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
