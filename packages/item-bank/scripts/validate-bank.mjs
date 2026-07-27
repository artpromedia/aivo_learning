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
 * Usage:
 *   node packages/item-bank/scripts/validate-bank.mjs <bank.json>
 */
import fs from "node:fs";

const MIN_ITEMS_IN_WINDOW = 8;
const MIN_SUBJECTS_IN_WINDOW = 2;
const GRADE_WINDOW = 3;
const SUBJECTS = new Set(["math", "reading", "science", "writing", "social_studies", "sel"]);
const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

const file = process.argv[2];
if (!file) {
  console.error("usage: validate-bank.mjs <bank.json>");
  process.exit(1);
}
const bank = JSON.parse(fs.readFileSync(file, "utf8"));
const errors = [];
const err = (m) => errors.push(m);

const gradeNum = (g) => (String(g).toUpperCase() === "K" ? 0 : Number(g));

// ── per-item structure ──────────────────────────────────────────────────────
const keys = new Set();
for (const it of bank.items) {
  const k = it.itemKey ?? "<missing itemKey>";
  if (keys.has(k)) err(`${k}: duplicate itemKey`);
  keys.add(k);
  if (!SUBJECTS.has(it.subject)) err(`${k}: unknown subject "${it.subject}"`);
  if (!GRADES.includes(String(it.gradeBand))) err(`${k}: bad gradeBand "${it.gradeBand}"`);
  if (!it.skillId || !String(it.skillId).includes(".")) err(`${k}: skillId must be a dotted path`);
  if (!it.prompt || String(it.prompt).length < 8) err(`${k}: prompt too short`);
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
  const irt = it.irt ?? {};
  if (!(irt.a >= 0.5 && irt.a <= 2.5)) err(`${k}: irt.a out of range`);
  if (!(irt.b >= -3.5 && irt.b <= 5.5)) err(`${k}: irt.b out of range`);
  // Review provenance: approved-with-attribution or explicitly pending.
  const review = it.review ?? {};
  if (review.status === "approved") {
    if (!review.reviewedBy) err(`${k}: approved without reviewedBy attribution`);
  } else if (review.status !== "pending_human_review") {
    err(`${k}: review.status must be "approved" or "pending_human_review"`);
  }
}

// ── bank-level honesty ──────────────────────────────────────────────────────
const pending = bank.items.filter((i) => i.review?.status !== "approved").length;
if (pending > 0 && bank.contentReview?.status !== "pending_human_review") {
  err(
    `bank contains ${pending} pending item(s) but contentReview.status is ` +
      `"${bank.contentReview?.status}" — a bank may never claim more review than its items carry`,
  );
}

// ── coverage floors (mirrors baseline-bank-readiness) ──────────────────────
for (const grade of GRADES) {
  const g = gradeNum(grade);
  const inWindow = bank.items.filter((i) => Math.abs(gradeNum(i.gradeBand) - g) <= GRADE_WINDOW);
  const subjects = new Set(inWindow.map((i) => i.subject));
  if (inWindow.length < MIN_ITEMS_IN_WINDOW) {
    err(`grade ${grade}: only ${inWindow.length} items in +/-${GRADE_WINDOW} window (< ${MIN_ITEMS_IN_WINDOW})`);
  }
  if (subjects.size < MIN_SUBJECTS_IN_WINDOW) {
    err(`grade ${grade}: only ${subjects.size} subject(s) in window (< ${MIN_SUBJECTS_IN_WINDOW})`);
  }
}

// ── answer-letter balance per subject (no positional tell) ─────────────────
const bySubject = new Map();
for (const it of bank.items) {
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

// ── difficulty ladder: mean b per (subject, grade) rises with grade ────────
for (const s of SUBJECTS) {
  let prev = null;
  for (const grade of GRADES) {
    const cell = bank.items.filter((i) => i.subject === s && String(i.gradeBand) === grade);
    if (cell.length === 0) continue;
    const mean = cell.reduce((t, i) => t + i.irt.b, 0) / cell.length;
    if (prev !== null && mean <= prev.mean) {
      err(`subject ${s}: mean b at grade ${grade} (${mean.toFixed(2)}) does not rise above grade ${prev.grade} (${prev.mean.toFixed(2)})`);
    }
    prev = { grade, mean };
  }
}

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
