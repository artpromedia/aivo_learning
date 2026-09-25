#!/usr/bin/env node
/**
 * Item-bank validator — the machine-checkable half of the bank contract.
 *
 * Validates structure, answer keys, coverage, difficulty ordering and — the
 * part that keeps the platform honest — REVIEW PROVENANCE: an item is either
 * human-approved (with attribution) or explicitly pending_human_review; a bank
 * containing any pending item must declare contentReview.status
 * "pending_human_review" at the top level. It is impossible for this file to
 * claim more review than its items carry.
 *
 * Coverage floors mirror services/assessment-svc baseline-bank-readiness.ts
 * (>= MIN_ITEMS items within +/-GRADE_WINDOW grades spanning >= MIN_SUBJECTS
 * subjects, for EVERY grade K-12) so a bank that passes here cannot be refused
 * at serving time for a supported grade.
 *
 * Four-area Discovery (implementation contract §6, coverage blueprint
 * `discovery-coverage/1`):
 *   - the pipeline accepts future reviewed Speech / SEL content: subject
 *     "speech", and the optional item fields `measure`, `response_modes`,
 *     `content_language`, `rubric`, `surface`. A non-multiple-choice item is
 *     allowed only when its measure is NOT academic_irt, and it must carry a
 *     rubric. Reading items are NEVER relabelled as speech: a speech item
 *     must declare the communication measure and a `speech.` skill.
 *   - a blueprint coverage report per grade: math / reading floors (with the
 *     prerequisite ladder) FAIL the bank; writing / SEL / speech gaps WARN —
 *     they become explicit coverage states at serving time, never blockers.
 *   The blueprint constants below mirror discovery-coverage-blueprint.ts and
 *   are twin-tested against it (assessment-svc test/validate-bank-twin.test.ts).
 *
 * Usage:
 *   node packages/item-bank/scripts/validate-bank.mjs <bank.json>
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const MIN_ITEMS_IN_WINDOW = 8;
export const MIN_SUBJECTS_IN_WINDOW = 2;
export const GRADE_WINDOW = 3;
export const SUBJECTS = new Set(["math", "reading", "science", "writing", "social_studies", "sel", "speech"]);
export const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

/** Item measures (mirrors COVERAGE_MEASURES, discovery-coverage-blueprint.ts). Absent = academic_irt. */
export const MEASURES = ["academic_irt", "sel_task", "communication_measure"];
/** The only subjects each non-academic measure may label. */
const MEASURE_SUBJECTS = { sel_task: ["sel"], communication_measure: ["speech"] };
/** Approved learner response modes (mirrors RESPONSE_MODES, @aivo/aivo-intelligence-contracts vocabulary.ts). */
export const RESPONSE_MODES = ["voice", "keyboard", "touch", "switch", "aac", "handwriting", "camera", "gesture", "eye-gaze"];
/** Authoring surfaces (mirrors ItemSurfaceType, packages/item-bank/src/schema.ts). */
export const SURFACES = [
  "multiple_choice",
  "short_response",
  "fill_in_blank",
  "drag_drop",
  "geometry",
  "math_expression",
  "coding_sandbox",
  "art_canvas",
  "voice_response",
  "ink_canvas",
  "scratchpad",
];
const LANGUAGE_TAG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/**
 * Coverage blueprint `discovery-coverage/1` (mirrors
 * DISCOVERY_COVERAGE_BLUEPRINT_V1): bank subject → section, the learner-task
 * minimum (SUBJECT_THETA_MIN_ITEMS = 4 academic, 4 SEL tasks), the
 * prerequisite-ladder depth and whether the floor gates start.
 */
export const BLUEPRINT_VERSION = "discovery-coverage/1";
export const BLUEPRINT_SECTIONS = [
  { key: "math", subjects: ["math"], measure: "academic_irt", learnerTasks: true, minItems: 4, prerequisiteDepth: 4, gatesStart: true },
  { key: "ela.reading", subjects: ["reading"], measure: "academic_irt", learnerTasks: true, minItems: 4, prerequisiteDepth: 4, gatesStart: true },
  { key: "ela.writing", subjects: ["writing"], measure: "academic_irt", learnerTasks: true, minItems: 4, prerequisiteDepth: 4, gatesStart: false },
  { key: "sel", subjects: ["sel"], measure: "sel_task", learnerTasks: true, minItems: 4, prerequisiteDepth: 0, gatesStart: false },
  { key: "speech", subjects: ["speech"], measure: "communication_measure", learnerTasks: false, minItems: 0, prerequisiteDepth: 0, gatesStart: false },
];

const gradeNum = (g) => (String(g).toUpperCase() === "K" ? 0 : Number(g));
const gradeLabel = (n) => (n === 0 ? "K" : String(n));
const measureOf = (it) => it.measure ?? "academic_irt";
const surfaceOf = (it) => it.surface ?? "multiple_choice";

/** "K,1,2,5" → "K-2, 5". */
function compress(grades) {
  const nums = [...new Set(grades.map(gradeNum))].sort((a, b) => a - b);
  const runs = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    runs.push(i === j ? gradeLabel(nums[i]) : `${gradeLabel(nums[i])}-${gradeLabel(nums[j])}`);
    i = j;
  }
  return runs.join(", ");
}

/**
 * Per-grade, per-section availability against the coverage blueprint.
 * Returns { grades: [{ grade, sections: { [key]: { availability, inWindow, ladderMissing } } }], errors, warnings }.
 */
export function blueprintCoverageReport(items) {
  const errors = [];
  const bySection = new Map(BLUEPRINT_SECTIONS.map((s) => [s.key, []]));
  for (const it of items) {
    const section = BLUEPRINT_SECTIONS.find((s) => s.subjects.includes(it.subject));
    if (section) bySection.get(section.key).push(it);
  }
  const grades = GRADES.map((grade) => {
    const g = gradeNum(grade);
    const sections = {};
    for (const s of BLUEPRINT_SECTIONS) {
      const list = bySection.get(s.key);
      const inWindow = list.filter((it) => Math.abs(gradeNum(it.gradeBand) - g) <= GRADE_WINDOW).length;
      const ladder = [];
      if (s.measure === "academic_irt") for (let h = g - 1; h >= Math.max(0, g - s.prerequisiteDepth); h--) ladder.push(h);
      const present = new Set(list.map((it) => gradeNum(it.gradeBand)));
      const ladderMissing = ladder.filter((h) => !present.has(h)).map(gradeLabel);
      let availability = "available";
      if (!s.learnerTasks || inWindow === 0) availability = "unsupported";
      else if (inWindow < s.minItems || ladderMissing.length > 0) availability = "thin";
      if (s.gatesStart && inWindow < s.minItems) {
        errors.push(`grade ${grade}: ${s.key} has only ${inWindow} item(s) in +/-${GRADE_WINDOW} window (< ${s.minItems})`);
      }
      if (s.gatesStart && ladderMissing.length > 0) {
        errors.push(`grade ${grade}: ${s.key} has no prerequisite item at grade(s) ${ladderMissing.join(", ")}`);
      }
      sections[s.key] = { availability, inWindow, ladderMissing };
    }
    return { grade, sections };
  });

  const warnings = [];
  for (const s of BLUEPRINT_SECTIONS) {
    if (s.gatesStart) continue;
    for (const availability of ["unsupported", "thin"]) {
      const at = grades.filter((g) => g.sections[s.key].availability === availability).map((g) => g.grade);
      if (at.length === 0) continue;
      const present = bySection.get(s.key).length;
      const why = !s.learnerTasks
        ? `${BLUEPRINT_VERSION} has no ${s.key} learner tasks (${present} item(s) in bank); governed external evidence only`
        : availability === "unsupported"
          ? "no in-window item"
          : `fewer than ${s.minItems} in-window item(s)${s.prerequisiteDepth > 0 ? " or a prerequisite-ladder grade missing" : ""}`;
      warnings.push(`${s.key}: ${availability} at grade(s) ${compress(at)} (${why})`);
    }
  }
  return { grades, errors, warnings };
}

/** Speech / SEL / non-MCQ field rules for one item. Returns problem strings. */
function discoveryFieldProblems(it, k) {
  const problems = [];
  const measure = measureOf(it);
  const surface = surfaceOf(it);
  if (!MEASURES.includes(measure)) problems.push(`${k}: unknown measure "${it.measure}"`);
  else if (MEASURE_SUBJECTS[measure] && !MEASURE_SUBJECTS[measure].includes(it.subject)) {
    problems.push(`${k}: measure "${measure}" is only for subject(s) ${MEASURE_SUBJECTS[measure].join(", ")}`);
  }
  if (it.subject === "speech") {
    // Reading MCQs are never relabelled as speech: speech content declares
    // the communication measure and a speech skill.
    if (measure !== "communication_measure") {
      problems.push(`${k}: speech items must declare measure "communication_measure" (reading items are never relabelled as speech)`);
    }
    if (!String(it.skillId ?? "").startsWith("speech.")) {
      problems.push(`${k}: speech items need a "speech." skillId (got "${it.skillId}")`);
    }
  }
  if (!SURFACES.includes(surface)) problems.push(`${k}: unknown surface "${surface}"`);
  if (surface !== "multiple_choice" && measure === "academic_irt") {
    problems.push(`${k}: a non-multiple-choice surface ("${surface}") is allowed only for a non-academic measure`);
  }
  if (it.response_modes !== undefined) {
    const modes = it.response_modes;
    if (!Array.isArray(modes) || modes.length === 0) problems.push(`${k}: response_modes must be a non-empty array`);
    else {
      for (const m of modes) if (!RESPONSE_MODES.includes(m)) problems.push(`${k}: unknown response mode "${m}"`);
      if (new Set(modes).size !== modes.length) problems.push(`${k}: duplicate response modes`);
    }
  }
  if (it.content_language !== undefined && !(typeof it.content_language === "string" && LANGUAGE_TAG.test(it.content_language))) {
    problems.push(`${k}: content_language must be a language tag like "en" or "es-MX"`);
  }
  if (it.rubric !== undefined) {
    const criteria = it.rubric?.criteria;
    if (!Array.isArray(criteria) || criteria.length === 0) problems.push(`${k}: rubric.criteria must be a non-empty array`);
    else {
      for (const c of criteria) {
        if (!c?.id || !c?.description) problems.push(`${k}: every rubric criterion needs an id and a description`);
        if (!(typeof c?.weight === "number" && c.weight >= 0 && c.weight <= 1)) problems.push(`${k}: rubric weights must be in [0, 1]`);
      }
      const ids = criteria.map((c) => c?.id);
      if (new Set(ids).size !== ids.length) problems.push(`${k}: duplicate rubric criterion ids`);
    }
  }
  if (surface !== "multiple_choice" && it.rubric === undefined) {
    problems.push(`${k}: a non-multiple-choice item needs a rubric (its evidence format)`);
  }
  return problems;
}

/** Validate a parsed bank. Returns { errors, warnings, pending, blueprint }. */
export function validateBank(bank) {
  const errors = [];
  const err = (m) => errors.push(m);
  const items = Array.isArray(bank.items) ? bank.items : [];

  // ── per-item structure ────────────────────────────────────────────────────
  const keys = new Set();
  for (const it of items) {
    const k = it.itemKey ?? "<missing itemKey>";
    if (keys.has(k)) err(`${k}: duplicate itemKey`);
    keys.add(k);
    if (!SUBJECTS.has(it.subject)) err(`${k}: unknown subject "${it.subject}"`);
    if (!GRADES.includes(String(it.gradeBand))) err(`${k}: bad gradeBand "${it.gradeBand}"`);
    if (!it.skillId || !String(it.skillId).includes(".")) err(`${k}: skillId must be a dotted path`);
    if (!it.prompt || String(it.prompt).length < 8) err(`${k}: prompt too short`);
    for (const p of discoveryFieldProblems(it, k)) err(p);
    if (surfaceOf(it) === "multiple_choice") {
      const choices = Array.isArray(it.choices) ? it.choices : [];
      if (choices.length !== 4) err(`${k}: needs exactly 4 choices, has ${choices.length}`);
      const ids = choices.map((c) => c.id);
      if (new Set(ids).size !== ids.length) err(`${k}: duplicate choice ids`);
      if (!ids.every((id) => ["a", "b", "c", "d"].includes(id))) err(`${k}: choice ids must be a-d`);
      const labels = choices.map((c) => String(c.label ?? "").trim());
      if (labels.some((l) => !l)) err(`${k}: empty choice label`);
      if (new Set(labels).size !== labels.length) err(`${k}: duplicate choice labels`);
      if (!ids.includes(it.answerKey)) err(`${k}: answerKey "${it.answerKey}" not among choice ids`);
      // A legacy per-choice `correct` flag must at least agree with the key.
      for (const c of choices) {
        if ("correct" in c && Boolean(c.correct) !== (c.id === it.answerKey)) {
          err(`${k}: choice "${c.id}" correct-flag contradicts answerKey`);
        }
      }
    }
    // Academic items are IRT-scored; a non-academic item's IRT is optional
    // (it is never scored onto the academic scale) but range-checked if given.
    if (measureOf(it) === "academic_irt" || it.irt !== undefined) {
      const irt = it.irt ?? {};
      if (!(irt.a >= 0.5 && irt.a <= 2.5)) err(`${k}: irt.a out of range`);
      if (!(irt.b >= -3.5 && irt.b <= 5.5)) err(`${k}: irt.b out of range`);
    }
    // Review provenance: approved-with-attribution or explicitly pending.
    const review = it.review ?? {};
    if (review.status === "approved") {
      if (!review.reviewedBy) err(`${k}: approved without reviewedBy attribution`);
    } else if (review.status !== "pending_human_review") {
      err(`${k}: review.status must be "approved" or "pending_human_review"`);
    }
  }

  // ── bank-level honesty ────────────────────────────────────────────────────
  const pending = items.filter((i) => i.review?.status !== "approved").length;
  if (pending > 0 && bank.contentReview?.status !== "pending_human_review") {
    err(
      `bank contains ${pending} pending item(s) but contentReview.status is ` +
        `"${bank.contentReview?.status}" — a bank may never claim more review than its items carry`,
    );
  }

  // ── coverage floors (mirrors baseline-bank-readiness) ────────────────────
  for (const grade of GRADES) {
    const g = gradeNum(grade);
    const inWindow = items.filter((i) => Math.abs(gradeNum(i.gradeBand) - g) <= GRADE_WINDOW);
    const subjects = new Set(inWindow.map((i) => i.subject));
    if (inWindow.length < MIN_ITEMS_IN_WINDOW) {
      err(`grade ${grade}: only ${inWindow.length} items in +/-${GRADE_WINDOW} window (< ${MIN_ITEMS_IN_WINDOW})`);
    }
    if (subjects.size < MIN_SUBJECTS_IN_WINDOW) {
      err(`grade ${grade}: only ${subjects.size} subject(s) in window (< ${MIN_SUBJECTS_IN_WINDOW})`);
    }
  }

  // ── coverage blueprint (discovery-coverage/1) ────────────────────────────
  const blueprint = blueprintCoverageReport(items);
  errors.push(...blueprint.errors);

  // Positional-tell and ladder checks apply to scored academic MCQs only.
  const scored = items.filter((i) => measureOf(i) === "academic_irt" && surfaceOf(i) === "multiple_choice");

  // ── answer-letter balance per subject (no positional tell) ───────────────
  const bySubject = new Map();
  for (const it of scored) {
    const m = bySubject.get(it.subject) ?? { a: 0, b: 0, c: 0, d: 0, n: 0 };
    m[it.answerKey] += 1;
    m.n += 1;
    bySubject.set(it.subject, m);
  }
  for (const [s, m] of bySubject) {
    for (const letter of ["a", "b", "c", "d"]) {
      if (m.n >= 20 && m[letter] / m.n > 0.4) {
        err(`subject ${s}: answerKey "${letter}" is ${Math.round((100 * m[letter]) / m.n)}% of keys (> 40%) — positional tell`);
      }
    }
  }

  // ── difficulty ladder: mean b per (subject, grade) rises with grade ──────
  for (const s of SUBJECTS) {
    let prev = null;
    for (const grade of GRADES) {
      const cell = scored.filter((i) => i.subject === s && String(i.gradeBand) === grade);
      if (cell.length === 0) continue;
      const mean = cell.reduce((t, i) => t + i.irt.b, 0) / cell.length;
      if (prev !== null && mean <= prev.mean) {
        err(`subject ${s}: mean b at grade ${grade} (${mean.toFixed(2)}) does not rise above grade ${prev.grade} (${prev.mean.toFixed(2)})`);
      }
      prev = { grade, mean };
    }
  }

  return { errors, warnings: blueprint.warnings, pending, blueprint };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("usage: validate-bank.mjs <bank.json>");
    process.exit(1);
  }
  const bank = JSON.parse(fs.readFileSync(file, "utf8"));
  const { errors, warnings, pending } = validateBank(bank);
  if (errors.length > 0) {
    console.error(`FAIL: ${errors.length} problem(s) in ${file}\n`);
    for (const e of errors.slice(0, 40)) console.error(`  - ${e}`);
    if (errors.length > 40) console.error(`  ... and ${errors.length - 40} more`);
    process.exit(1);
  }
  const approved = bank.items.length - pending;
  console.log(
    `OK: ${bank.items.length} items (${approved} approved, ${pending} pending human review), ` +
      `all K-12 coverage floors met, keys/balance/ladder valid.`,
  );
  if (warnings.length > 0) {
    console.log(`Coverage blueprint ${BLUEPRINT_VERSION} gaps (explicit states at serving time, not failures):`);
    for (const w of warnings) console.log(`  WARN ${w}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
