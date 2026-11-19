#!/usr/bin/env node
/**
 * Validates one or more bespoke subject authoring files under
 * `scripts/curriculum/matrix-224-data/<subject>.json`.
 *
 * Usage:
 *   node scripts/curriculum/validate-subject-authoring.mjs math reading
 *   node scripts/curriculum/validate-subject-authoring.mjs --all
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(__dirname, "matrix-224-data");

export const CANONICAL_GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
export const CANONICAL_SUBJECTS = [
  "art",
  "coding",
  "engineering",
  "executive-function",
  "geography",
  "life",
  "math",
  "music",
  "physical-education",
  "reading",
  "science",
  "social",
  "social-studies",
  "speech",
  "world-languages",
  "writing",
];

const PLACEHOLDER_RE = /\b(TODO|TBD|lorem|ipsum|placeholder|dummy|fake)\b|\[insert|sample (item|question|answer|stem|content|lesson|entry|descriptor)/i;
const NOT_NEUTRAL_RE = /\b(wrong|incorrect|bad|careless|silly|lazy|fail|failed|failure|mistake)\b/i;
const NOT_FOR_LEARNERS_RE = /\b(grade \d+|grade-level|kindergarten|below-grade|above-grade|iep|diagnos\w*|disab\w*|deficit|disorder|remedial|low-functioning|high-functioning)\b/i;

function normStem(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\b(pre-?k|kindergarten|grade\s*\d+|g\d+)\b/g, " ")
    .replace(/\b\d+(?:\.\d+)?\b/g, "#")
    .replace(/[^a-z#\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(s) {
  const clean = normStem(s);
  const words = clean.split(" ").filter(Boolean);
  const set = new Set();
  for (let i = 0; i <= words.length - 3; i++) {
    set.add(words.slice(i, i + 3).join(" "));
  }
  return set;
}

function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export function validateSubjectFile(subject) {
  const filePath = path.join(DATA_DIR, `${subject}.json`);
  const errors = [];
  if (!fs.existsSync(filePath)) {
    return [`Missing file: ${filePath}`];
  }
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    return [`Invalid JSON in ${subject}.json: ${err.message}`];
  }

  if (doc.subject !== subject) errors.push(`${subject}: doc.subject=${doc.subject} does not match filename`);
  if (!doc.subjectLabel || !doc.tutorSlug || !doc.tutorLabel) errors.push(`${subject}: missing subjectLabel/tutorSlug/tutorLabel`);
  if (!doc.disciplineCalibration?.sourceCitation) errors.push(`${subject}: missing disciplineCalibration.sourceCitation`);
  if (!Array.isArray(doc.cells) || doc.cells.length !== 14) {
    errors.push(`${subject}: expected 14 cells, got ${doc.cells?.length ?? 0}`);
    return errors;
  }

  const seenGrades = new Set();
  const seenFormIds = new Set();
  const seenNormalizedStims = new Map();

  for (const cell of doc.cells) {
    const prefix = `${subject}[${cell.grade}]`;
    if (!CANONICAL_GRADES.includes(cell.grade)) errors.push(`${prefix}: invalid grade`);
    if (seenGrades.has(cell.grade)) errors.push(`${prefix}: duplicate grade`);
    seenGrades.add(cell.grade);

    for (const req of ["skillId", "lessonTitle", "courseAndOffering", "entryElicitation", "workedExample", "guidedPrompt", "misconceptionAndRouting", "independentOpportunity", "transferOpportunity", "delayedRetrieval", "supportsAndAccommodations", "teacherReviewPacket"]) {
      if (!cell[req]) errors.push(`${prefix}: missing ${req}`);
    }
    if (!Array.isArray(cell.authoritativeCitations) || cell.authoritativeCitations.length === 0) {
      errors.push(`${prefix}: missing authoritativeCitations`);
    }

    // Check placeholder words across entire cell
    const cellJson = JSON.stringify(cell);
    const ph = cellJson.match(PLACEHOLDER_RE);
    if (ph) errors.push(`${prefix}: forbidden placeholder phrase matched "${ph[0]}"`);

    // Check learner-visible texts for NOT_FOR_LEARNERS
    const learnerTexts = [
      ["entryElicitation.warmupPrompt", cell.entryElicitation?.warmupPrompt],
      ["workedExample.stimulus", cell.workedExample?.stimulus],
      ["workedExample.teacherThinkAloud", cell.workedExample?.teacherThinkAloud],
      ["workedExample.learnerPredictionOrTry", cell.workedExample?.learnerPredictionOrTry],
      ["guidedPrompt.stimulus", cell.guidedPrompt?.stimulus],
      ["guidedPrompt.successFeedback", cell.guidedPrompt?.successFeedback],
      ["misconceptionAndRouting.responseSpecificFeedback", cell.misconceptionAndRouting?.responseSpecificFeedback],
      ["independentOpportunity.stimulus", cell.independentOpportunity?.stimulus],
      ["transferOpportunity.stimulus", cell.transferOpportunity?.stimulus],
      ["delayedRetrieval.stimulus", cell.delayedRetrieval?.applicable ? cell.delayedRetrieval?.stimulus : ""],
    ];
    for (const [label, txt] of learnerTexts) {
      if (!txt) continue;
      // Allow "IEP" only for the explicit Grade 9 Life Skills objective teaching IEP vs 504!
      const isIepLifeObj = cell.skillId === "aivo.life.9.explain-iep-504";
      const match = txt.match(NOT_FOR_LEARNERS_RE);
      if (match && !(isIepLifeObj && /^iep$/i.test(match[0]))) {
        errors.push(`${prefix}.${label}: learner-surface disallowed term "${match[0]}"`);
      }
    }

    // Check misconception feedback neutrality
    const fb = cell.misconceptionAndRouting?.responseSpecificFeedback || "";
    const nn = fb.match(NOT_NEUTRAL_RE);
    if (nn) errors.push(`${prefix}.misconceptionAndRouting.responseSpecificFeedback: non-neutral term "${nn[0]}"`);

    // Check alt descriptions on all mediaRefs
    for (const part of ["workedExample", "guidedPrompt", "independentOpportunity", "transferOpportunity"]) {
      const mr = cell[part]?.mediaRef;
      if (!mr || !mr.kind || !mr.altDescription || mr.altDescription.trim().length < 15) {
        errors.push(`${prefix}.${part}.mediaRef: missing kind or meaningful altDescription`);
      }
    }
    if (cell.delayedRetrieval?.applicable) {
      const mr = cell.delayedRetrieval.mediaRef;
      if (!mr || !mr.kind || !mr.altDescription || mr.altDescription.trim().length < 15) {
        errors.push(`${prefix}.delayedRetrieval.mediaRef: missing kind or meaningful altDescription`);
      }
    }

    // Check distinct formIds and distinct stimuli within cell
    const forms = [
      ["workedExample", cell.workedExample?.formId, cell.workedExample?.stimulus],
      ["guidedPrompt", cell.guidedPrompt?.formId, cell.guidedPrompt?.stimulus],
      ["independentOpportunity", cell.independentOpportunity?.formId, cell.independentOpportunity?.stimulus],
      ["transferOpportunity", cell.transferOpportunity?.formId, cell.transferOpportunity?.stimulus],
    ];
    if (cell.delayedRetrieval?.applicable) {
      forms.push(["delayedRetrieval", cell.delayedRetrieval?.formId, cell.delayedRetrieval?.stimulus]);
    }
    const localStims = [];
    for (const [role, fid, stim] of forms) {
      if (!fid) errors.push(`${prefix}.${role}: missing formId`);
      else if (seenFormIds.has(fid)) errors.push(`${prefix}.${role}: duplicate formId ${fid}`);
      else seenFormIds.add(fid);

      if (!stim || stim.trim().length < 20) errors.push(`${prefix}.${role}: stimulus too short or missing`);
      const n = normStem(stim);
      if (seenNormalizedStims.has(n)) {
        errors.push(`${prefix}.${role}: normalized stimulus duplicates ${seenNormalizedStims.get(n)}`);
      } else {
        seenNormalizedStims.set(n, `${prefix}.${role}`);
      }
      const tg = trigrams(stim);
      for (const [prevRole, prevTg] of localStims) {
        const sim = jaccard(tg, prevTg);
        if (sim >= 0.55) {
          errors.push(`${prefix}: ${role} and ${prevRole} stimulus trigram Jaccard ${sim.toFixed(2)} >= 0.55`);
        }
      }
      localStims.push([role, tg]);
    }

    // Check disclosure tokens from workedExample do not leak verbatim into independent/transfer/delayed stimulus
    const tokens = cell.workedExample?.disclosureTokens || [];
    if (!Array.isArray(tokens) || tokens.length === 0) {
      errors.push(`${prefix}.workedExample: must declare non-empty disclosureTokens`);
    } else {
      for (const tok of tokens) {
        const cleanTok = String(tok).trim().toLowerCase();
        if (cleanTok.length < 4) continue;
        for (const [role, stim] of [
          ["independentOpportunity", cell.independentOpportunity?.stimulus],
          ["transferOpportunity", cell.transferOpportunity?.stimulus],
          ["delayedRetrieval", cell.delayedRetrieval?.applicable ? cell.delayedRetrieval?.stimulus : ""],
        ]) {
          if (stim && stim.toLowerCase().includes(cleanTok)) {
            errors.push(`${prefix}.${role}: stimulus leaks workedExample disclosure token "${tok}"`);
          }
        }
      }
    }

    // Check teacherReviewPacket 5 response cases
    const cases = cell.teacherReviewPacket?.responseCases || {};
    for (const c of ["independentSuccess", "realisticMisconception", "assisted", "ambiguous", "accessBarrier"]) {
      if (!cases[c]?.learnerResponse || !cases[c]?.assistantNextUtterance || !cases[c]?.evidenceEntered) {
        errors.push(`${prefix}.teacherReviewPacket.responseCases.${c}: incomplete`);
      }
    }
  }

  // Check 13 adjacent grade-neighbor comparisons
  if (!Array.isArray(doc.gradeNeighborComparisons) || doc.gradeNeighborComparisons.length !== 13) {
    errors.push(`${subject}: expected 13 gradeNeighborComparisons, got ${doc.gradeNeighborComparisons?.length ?? 0}`);
  } else {
    for (let i = 0; i < 13; i++) {
      const cmp = doc.gradeNeighborComparisons[i];
      if (cmp.fromGrade !== CANONICAL_GRADES[i] || cmp.toGrade !== CANONICAL_GRADES[i + 1]) {
        errors.push(`${subject}.gradeNeighborComparisons[${i}]: expected ${CANONICAL_GRADES[i]}->${CANONICAL_GRADES[i + 1]}, got ${cmp.fromGrade}->${cmp.toGrade}`);
      }
      for (const field of ["vocabularyDemand", "reasoningDemand", "representationDemand", "independenceDemand", "abstractnessDemand", "evidenceRangeAndTransfer", "bandCarryoverAndSharedCreditRule"]) {
        if (!cmp[field] || String(cmp[field]).trim().length < 15) {
          errors.push(`${subject}.gradeNeighborComparisons[${i}].${field}: missing or too short`);
        }
      }
    }
  }

  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const targets = args.includes("--all") ? CANONICAL_SUBJECTS : args;
  if (targets.length === 0) {
    console.error("Usage: node scripts/curriculum/validate-subject-authoring.mjs <subject...> | --all");
    process.exit(2);
  }
  let totalErrors = 0;
  for (const s of targets) {
    const errs = validateSubjectFile(s);
    if (errs.length > 0) {
      totalErrors += errs.length;
      console.error(`FAIL ${s} (${errs.length} error(s)):`);
      for (const e of errs.slice(0, 25)) console.error(`  - ${e}`);
      if (errs.length > 25) console.error(`  ... and ${errs.length - 25} more`);
    } else {
      console.log(`PASS ${s} (14 cells + 13 neighbor comparisons valid)`);
    }
  }
  process.exit(totalErrors > 0 ? 1 : 0);
}
