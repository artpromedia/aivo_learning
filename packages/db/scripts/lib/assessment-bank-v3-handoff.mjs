/**
 * The v3 assessment-bank REVIEW HANDOFF — the pure rules shared by
 *
 *   scripts/curriculum/k12-7-v3-review-handoff.mjs   (generator, --check, --report)
 *   packages/db/scripts/import-assessment-bank.ts    (--v3-handoff import path)
 *
 * so the curriculum side and the runtime side can never disagree about what a
 * review decision is, which content it covers or what blocks an import.
 *
 * WHY. The v3 authoring bank (packages/item-bank/data/assessment-bank-v3/,
 * 18,810 items) carries an OWNER attestation: its review status is
 * `reviewed`. docs/curriculum/k12-3/README.md states the governing rule —
 * "Import, calibration and runtime delivery require separate decisions;
 * neither attestation grants them." This module is that separate decision,
 * made per item and bound to exact content:
 *
 *   - every bank item has exactly one handoff entry, keyed by `itemKey` and
 *     bound to `contentSha256`;
 *   - an entry is imported only when its `importDecision` is `accepted`, and
 *     `accepted` is valid only for the exact `contentSha256` the entry names
 *     AND only with at least one `subject_specialist` and one
 *     `assessment_reviewer` review record whose decision is `accepted`, from
 *     two different reviewer ids;
 *   - changed content is a NEW revision: the generator resets the entry to
 *     `candidate`, moves the old decision into `history` and never carries an
 *     approval across a hash change;
 *   - a content hash that was `rejected` or sent back as `revised` can never
 *     be accepted again, and no bank-level or pool-level label can accept
 *     anything: every count, pool and `qualifiedForImport` flag is DERIVED
 *     from the entries and re-derived by the validator.
 *
 * Nothing here invents a reviewer, an IRT parameter or a calibration claim:
 * an item without them carries the blocker that says so (IMPORT_BLOCKERS).
 *
 * CONTENT HASH RULE (`itemContentSha256`). The sha256 of one item's content
 * is `bankContentDigest([item])` from
 * scripts/curriculum/k12-3-validate-bank.mjs — the bank's own digest function
 * applied to that single item: the item without its review record
 * (`reviewer`), keys sorted at every depth, serialised as a one-element JSON
 * array. Key order, shard layout and a re-stamp of the review record do not
 * change it; any change to the prompt, the response, the choices, the key,
 * the IRT parameters or any other field does.
 *
 * Pure: no IO. Callers read the files and pass their text in.
 */
import { createHash } from "node:crypto";

import { attestationProblem } from "../../../../scripts/curriculum/attestation-rule.mjs";
import { bankContentDigest } from "../../../../scripts/curriculum/k12-3-validate-bank.mjs";
import { IMPORTABLE_SUBJECTS, unimportableItemProblems } from "./assessment-bank-import-guard.mjs";
import {
  CALIBRATION_DIR,
  FIELD_CALIBRATED_METHODS,
  MIN_CALIBRATION_SAMPLE_SIZE,
  PROVISIONAL_METHOD,
  validateCalibrationArtifact,
} from "./assessment-bank-v3-calibration.mjs";

export const HANDOFF_SCHEMA = "aivo.assessment-bank-v3.review-handoff/1";
export const HANDOFF_REPORT_SCHEMA = "aivo.assessment-bank-v3.review-handoff.report/1";
export const HANDOFF_DECISIONS_SCHEMA = "aivo.assessment-bank-v3.review-decisions/1";
export const HANDOFF_BANK_ID = "assessment-bank-v3";
export const HANDOFF_DIR = "packages/item-bank/data/assessment-bank-v3-review";
export const HANDOFF_CALIBRATION_DIR = CALIBRATION_DIR;
export const HANDOFF_INDEX_FILE = "handoff.json";

/** The release the tracked handoff was first cut for (K12-7 integration base). */
export const DEFAULT_RELEASE = Object.freeze({
  id: "k12-7-2026-11-16",
  integrationBaseSha: "d4c36e9e94054ec3c614f195da79e800829a0281",
});

export const IMPORT_DECISIONS = Object.freeze(["candidate", "accepted", "revised", "rejected"]);
export const REVIEW_ROLES = Object.freeze(["subject_specialist", "assessment_reviewer"]);
/** A review record states an outcome; `candidate` is the absence of one. */
export const REVIEW_DECISIONS = Object.freeze(["accepted", "revised", "rejected"]);
export const RESPONSE_KINDS = Object.freeze(["constructed", "multiple_choice"]);
export const CALIBRATION_STATES = Object.freeze(["provisionally_calibrated", "field_calibrated", "uncalibrated"]);

/**
 * The closed blocker vocabulary, in the (alphabetical) order entries list
 * them, with what each means and who can clear it. `importBlockers` on an
 * entry is always computed from the item, its review records and the seed
 * graphs — never entered by hand.
 */
export const BLOCKER_DEFINITIONS = Object.freeze({
  constructed_response_not_storable: {
    owner: "assessment owner",
    meaning:
      "The item has no answer choices / answer key. The bank tables hold multiple-choice items only " +
      "(choices / answer_key are NOT NULL), so a constructed response needs a storage and scoring path first.",
  },
  content_rejected_or_revised: {
    owner: "curriculum authors",
    meaning:
      "A review record rejected this exact content hash or sent it back for revision (now, or in an earlier " +
      "revision of the item). That hash can never be accepted; only changed content — a new revision — can be reviewed again.",
  },
  graph_skill_draft: {
    owner: "curriculum owner",
    meaning: "The item's skill resolves to a seed graph whose status is draft; draft graphs are not servable.",
  },
  graph_skill_unresolved: {
    owner: "curriculum owner",
    meaning: "The item's skillId is not a skill of any seed graph in packages/skill-graphs. A match is never guessed.",
  },
  import_guard_refused: {
    owner: "assessment owner",
    meaning:
      "The import guard (packages/db/scripts/lib/assessment-bank-import-guard.mjs) refuses the derived item for a " +
      "reason not named by another blocker.",
  },
  no_assessment_reviewer_adjudication: {
    owner: "assessment owner",
    meaning: "No assessment_reviewer review record accepts this exact content hash.",
  },
  no_irt_parameters: {
    owner: "assessment owner",
    meaning:
      "The item states no finite IRT a / b parameters, or does not state how they were obtained " +
      "(calibrationMethod). irt_a / irt_b / calibration_method are NOT NULL and are never invented by the importer.",
  },
  no_subject_specialist_review: {
    owner: "curriculum subject specialists",
    meaning: "No subject_specialist review record accepts this exact content hash.",
  },
  reviews_not_independent: {
    owner: "curriculum subject specialists and assessment owner",
    meaning:
      "The accepting subject_specialist and assessment_reviewer records come from one reviewer id; " +
      "the two roles must be two different people.",
  },
  subject_not_importable: {
    owner: "assessment owner",
    meaning:
      "The bank tables refuse the item's subject as authored: it has no bank-table spelling, or the subject's own " +
      'rule is not met (a Speech item must declare measure "communication_measure" and a "speech." skill id).',
  },
});
export const IMPORT_BLOCKERS = Object.freeze(Object.keys(BLOCKER_DEFINITIONS).sort());

/**
 * Canonical v3 subject id → the bank tables' subject spelling
 * (IMPORTABLE_SUBJECTS, spelled exactly). Each pair is the contracts'
 * `canonicalizeSubject` read backwards (`physical_education`, which the
 * contracts do not list, is the canonical id in snake_case) — twin-tested,
 * never extended by guessing: a subject missing here is
 * `subject_not_importable`.
 */
export const BANK_TABLE_SUBJECTS = Object.freeze({
  art: "creative_arts",
  coding: "coding",
  engineering: "stem_engineering",
  "executive-function": "executive_function",
  geography: "geography",
  life: "life_skills",
  math: "math",
  music: "music",
  "physical-education": "physical_education",
  reading: "reading",
  science: "science",
  social: "sel",
  "social-studies": "social_studies",
  speech: "speech",
  "world-languages": "world_languages",
  writing: "writing",
});

/** Pool grade groups (the contracts' GRADE_BANDS), in order. */
export const GRADE_GROUPS = Object.freeze([
  Object.freeze({ id: "k-2", grades: Object.freeze(["K", "1", "2"]) }),
  Object.freeze({ id: "3-5", grades: Object.freeze(["3", "4", "5"]) }),
  Object.freeze({ id: "6-8", grades: Object.freeze(["6", "7", "8"]) }),
  Object.freeze({ id: "9-12", grades: Object.freeze(["9", "10", "11", "12"]) }),
]);

/** assessment_bank_versions / assessment_bank_items column widths an accepted item must fit. */
const COLUMN_LIMITS = Object.freeze({
  itemKey: 96,
  subject: 48,
  skillId: 128,
  graphSkillId: 160,
  gradeBand: 16,
  answerKey: 32,
  calibrationMethod: 48,
  version: 32,
});

const ENTRY_FIELDS = Object.freeze([
  "itemKey", "contentSha256", "skillId", "graphSkill", "graphSkillReason", "gradeBand", "difficulty",
  "evidenceStatement", "responseKind", "calibrationStatus", "contentReview", "importDecision", "reviews", "supersedes",
  "supersededBy", "history", "importBlockers",
]);
const REVIEW_FIELDS = Object.freeze(["role", "reviewerId", "reviewedAt", "decision", "notes"]);
const HISTORY_FIELDS = Object.freeze(["contentSha256", "importDecision", "reviews", "supersededBy"]);
const RETIRED_FIELDS = Object.freeze(["itemKey", "subject", "contentSha256", "importDecision", "reviews", "supersedes", "history"]);
const INDEX_FIELDS = Object.freeze(["schema", "bankId", "release", "bank", "shards", "totals", "pools", "retired"]);
const SHARD_FIELDS = Object.freeze(["schema", "bankId", "subject", "entries"]);

const SHA256_HEX = /^[0-9a-f]{64}$/;
const GIT_SHA = /^[0-9a-f]{40}$/;
/** A release id is embedded in a semver prerelease, so it uses that alphabet and no dots. */
const RELEASE_ID = /^[0-9A-Za-z][0-9A-Za-z-]*$/;
const REVIEWED_AT = /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2}))?$/;
const PROBLEM_CAP = 40;

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonblank = (value) => typeof value === "string" && value.trim().length > 0;
const byCodepoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sha256Hex = (text) => createHash("sha256").update(text).digest("hex");
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const body = (value) => `${JSON.stringify(value, null, 2)}\n`;
/**
 * A shard's exact text: one entry per line. A decision then changes one line
 * of the file, an entry can be found by grepping its item key, and a fully
 * reviewed subject stays well under the 5 MiB tracked-file ceiling.
 */
const shardBody = ({ schema, bankId, subject, entries }) =>
  `{\n  "schema": ${JSON.stringify(schema)},\n  "bankId": ${JSON.stringify(bankId)},\n  "subject": ${JSON.stringify(subject)},\n  "entries": [\n` +
  `${entries.map((entry) => `    ${JSON.stringify(entry)}`).join(",\n")}\n  ]\n}\n`;
const zeroCounts = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));

/* ------------------------------ content hash ----------------------------- */

const itemHashCache = new WeakMap();

/** See CONTENT HASH RULE in the file header. */
export function itemContentSha256(item) {
  if (!isRecord(item)) throw new Error("itemContentSha256: item must be an object");
  let hash = itemHashCache.get(item);
  if (!hash) {
    hash = bankContentDigest([item]);
    itemHashCache.set(item, hash);
  }
  return hash;
}

/** `constructed` when the item carries a `response`; otherwise `multiple_choice`. */
export function responseKindOf(item) {
  return Object.hasOwn(item, "response") ? "constructed" : "multiple_choice";
}

export function gradeGroupOf(gradeBand) {
  return GRADE_GROUPS.find((group) => group.grades.includes(gradeBand)) ?? null;
}

/** The semver bank version one handoff release imports as. */
export function handoffBankVersion(releaseId) {
  return `v3.0.0-${releaseId}`;
}

/* ------------------------------- seed graphs ----------------------------- */

/**
 * Index the seed graphs (packages/skill-graphs SEED_GRAPHS) by the
 * curriculum-authority skill id (`normalizeId`, the package's
 * `normalizeCurriculumSkillId`). A graph without a `status` is the legacy
 * informal state ("legacy"), as the K12-5 depth ledger reads it. An id that
 * two graphs define is recorded as ambiguous and never resolved.
 */
export function buildSeedGraphIndex(seedGraphs, normalizeId = (id) => id) {
  const index = new Map();
  for (const graph of seedGraphs ?? []) {
    for (const skill of graph?.skills ?? []) {
      const id = normalizeId(skill.id);
      const found = index.get(id);
      if (found) {
        if (found.graphId !== graph.id) found.alsoIn = [...(found.alsoIn ?? []), graph.id];
        continue;
      }
      index.set(id, { id, graphId: graph.id, graphStatus: graph.status ?? "legacy" });
    }
  }
  return index;
}

/** `{ graphSkill, reason }`: the resolved seed-graph skill, or null with why. */
export function resolveGraphSkill(skillId, graphIndex) {
  const found = typeof skillId === "string" ? graphIndex?.get(skillId) : undefined;
  if (!found) {
    return { graphSkill: null, reason: `skillId ${JSON.stringify(skillId ?? null)} is not a skill of any seed graph` };
  }
  if (found.alsoIn?.length) {
    return {
      graphSkill: null,
      reason: `skillId ${skillId} is defined by more than one seed graph (${[found.graphId, ...found.alsoIn].join(", ")})`,
    };
  }
  return { graphSkill: { id: found.id, graphId: found.graphId, graphStatus: found.graphStatus }, reason: null };
}

/* ------------------------------ review records --------------------------- */

const reviewerKey = (record) => String(record?.reviewerId ?? "").trim().toLowerCase();

/** Why one review record is not a valid record, or [] when it is. */
export function reviewRecordProblems(record) {
  if (!isRecord(record)) return ["review record must be an object"];
  const problems = [];
  for (const key of Object.keys(record)) {
    if (!REVIEW_FIELDS.includes(key)) problems.push(`review record has an unexpected field ${key}`);
  }
  if (!REVIEW_ROLES.includes(record.role)) {
    problems.push(`review role ${JSON.stringify(record.role ?? null)} is not one of ${REVIEW_ROLES.join(", ")}`);
  }
  if (!REVIEW_DECISIONS.includes(record.decision)) {
    problems.push(`review decision ${JSON.stringify(record.decision ?? null)} is not one of ${REVIEW_DECISIONS.join(", ")}`);
  }
  const dated = typeof record.reviewedAt === "string" ? REVIEWED_AT.exec(record.reviewedAt) : null;
  if (!dated) {
    problems.push("reviewedAt must be a date (YYYY-MM-DD) or an RFC 3339 timestamp");
  }
  if (!nonblank(record.reviewerId) || record.reviewerId !== record.reviewerId.trim() || /[;\r\n\t]/.test(record.reviewerId)) {
    problems.push("reviewerId must be a nonblank identifier with no surrounding whitespace, semicolon or line break");
  } else if (/^owner-attested\b/i.test(record.reviewerId)) {
    problems.push("reviewerId is an owner attestation, which is not an item-level review by a named reviewer");
  } else if (dated) {
    // The one attestation rule (O9): a real calendar date, no stand-in text,
    // no AI or system identity. For an e-mail-shaped id the rule reads the part
    // that names the person; the mail domain names an organisation.
    const at = record.reviewerId.indexOf("@");
    const name = at > 0 ? record.reviewerId.slice(0, at) : record.reviewerId;
    const role = record.role === "assessment_reviewer" ? "assessment reviewer" : "subject specialist";
    const problem = attestationProblem(`reviewer:${name}; role:${role}; date:${dated[1]}`);
    if (problem) problems.push(`reviewerId / reviewedAt: ${problem}`);
  }
  if (Object.hasOwn(record, "notes") && !nonblank(record.notes)) problems.push("notes, when present, must be nonblank text");
  return problems;
}

const acceptedBy = (reviews, role) =>
  (Array.isArray(reviews) ? reviews : []).filter(
    (r) => isRecord(r) && r.role === role && r.decision === "accepted" && reviewRecordProblems(r).length === 0,
  );

const withdrawingDecisions = (reviews) =>
  (Array.isArray(reviews) ? reviews : [])
    .filter((r) => isRecord(r) && (r.decision === "rejected" || r.decision === "revised"))
    .map((r) => r.decision);

/** True when `history` records this exact hash as rejected or sent back for revision. */
export function hashWithdrawnInHistory(contentSha256, history) {
  return (Array.isArray(history) ? history : []).some(
    (past) =>
      isRecord(past) &&
      past.contentSha256 === contentSha256 &&
      (past.importDecision === "rejected" || past.importDecision === "revised" || withdrawingDecisions(past.reviews).length > 0),
  );
}

/* ----------------------------- derived import item ----------------------- */

/** Bank-item fields the importer stores, copied verbatim when the item states them — never defaulted. */
const PASS_THROUGH_FIELDS = Object.freeze([
  "irt", "calibrationMethod", "calibrationSampleSize", "measure", "response_modes", "content_language", "rubric",
]);

function effectiveCalibration(item, contentSha256, calibrationByItem) {
  const hasInlineIrt =
    isRecord(item.irt) &&
    Number.isFinite(item.irt.a) &&
    Number.isFinite(item.irt.b) &&
    nonblank(item.calibrationMethod);
  if (hasInlineIrt) {
    return {
      irt: item.irt,
      calibrationMethod: item.calibrationMethod,
      calibrationSampleSize: Number.isInteger(item.calibrationSampleSize) ? item.calibrationSampleSize : 0,
    };
  }
  const cal = calibrationByItem?.get(item.itemKey) ?? null;
  if (
    cal &&
    cal.contentSha256 === contentSha256 &&
    isRecord(cal.irt) &&
    Number.isFinite(cal.irt.a) &&
    Number.isFinite(cal.irt.b) &&
    nonblank(cal.calibrationMethod)
  ) {
    return {
      irt: cal.irt,
      calibrationMethod: cal.calibrationMethod,
      calibrationSampleSize: Number.isInteger(cal.calibrationSampleSize) ? cal.calibrationSampleSize : 0,
    };
  }
  return null;
}

/**
 * Distinct calibration status computed from an item's effective calibration
 * (inline or content-hash-bound calibration artifact).
 */
export function calibrationStatusOf(calibration) {
  if (
    !calibration ||
    !isRecord(calibration.irt) ||
    !Number.isFinite(calibration.irt.a) ||
    !Number.isFinite(calibration.irt.b) ||
    !nonblank(calibration.calibrationMethod)
  ) {
    return "uncalibrated";
  }
  if (
    FIELD_CALIBRATED_METHODS.includes(calibration.calibrationMethod) &&
    Number.isInteger(calibration.calibrationSampleSize) &&
    calibration.calibrationSampleSize >= MIN_CALIBRATION_SAMPLE_SIZE
  ) {
    return "field_calibrated";
  }
  return "provisionally_calibrated";
}

/**
 * The importer-shaped item for one bank item: only what the item itself
 * states (plus verified calibration artifact fields when passed explicitly),
 * with the subject in the bank tables' spelling and the graph skill from the
 * handoff. `review` is set by the caller from validated records.
 */
export function deriveImportItem(item, graphSkill, calibration = null) {
  const derived = {
    itemKey: item.itemKey,
    subject: BANK_TABLE_SUBJECTS[item.subject] ?? item.subject,
    skillId: item.skillId,
    ...(graphSkill ? { graphSkillId: graphSkill.id } : {}),
    gradeBand: item.gradeBand,
    prompt: item.prompt,
    choices: item.choices,
    answerKey: item.answerKey,
  };
  for (const field of PASS_THROUGH_FIELDS) {
    if (item[field] !== undefined) derived[field] = item[field];
  }
  if (calibration) {
    if (derived.irt === undefined && calibration.irt !== undefined) derived.irt = clone(calibration.irt);
    if (derived.calibrationMethod === undefined && calibration.calibrationMethod !== undefined) {
      derived.calibrationMethod = calibration.calibrationMethod;
    }
    if (derived.calibrationSampleSize === undefined && calibration.calibrationSampleSize !== undefined) {
      derived.calibrationSampleSize = calibration.calibrationSampleSize;
    }
  }
  return derived;
}

/* --------------------------------- blockers ------------------------------ */

/**
 * Every reason this item cannot be imported today, sorted, from the closed
 * vocabulary. Empty means: importable as soon as its decision is `accepted`.
 */
export function importBlockersOf({ item, contentSha256, graphSkill, reviews, history, calibration = undefined, calibrationByItem = undefined }) {
  const blockers = new Set();
  const hash = contentSha256 ?? itemContentSha256(item);
  const resolvedCal = calibration !== undefined ? calibration : effectiveCalibration(item, hash, calibrationByItem);

  // Content the bank tables cannot hold.
  if (!Array.isArray(item.choices) || typeof item.answerKey !== "string" || item.answerKey.length === 0) {
    blockers.add("constructed_response_not_storable");
  }
  if (calibrationStatusOf(resolvedCal) === "uncalibrated") {
    blockers.add("no_irt_parameters");
  }
  const subject = BANK_TABLE_SUBJECTS[item.subject];
  const measure = item.measure ?? "academic_irt";
  if (
    !subject ||
    !IMPORTABLE_SUBJECTS.includes(subject) ||
    (subject === "speech" && (measure !== "communication_measure" || !String(item.skillId ?? "").startsWith("speech."))) ||
    (measure === "communication_measure" && subject !== "speech") ||
    (measure === "sel_task" && subject !== "sel")
  ) {
    blockers.add("subject_not_importable");
  }
  if (blockers.size === 0 && unimportableItemProblems({ items: [deriveImportItem(item, graphSkill, resolvedCal)] }).length > 0) {
    blockers.add("import_guard_refused");
  }

  // The skill the item measures.
  if (!graphSkill) blockers.add("graph_skill_unresolved");
  else if (graphSkill.graphStatus === "draft") blockers.add("graph_skill_draft");

  // Item-level review of this exact content.
  const specialists = acceptedBy(reviews, "subject_specialist");
  const adjudicators = acceptedBy(reviews, "assessment_reviewer");
  if (specialists.length === 0) blockers.add("no_subject_specialist_review");
  if (adjudicators.length === 0) blockers.add("no_assessment_reviewer_adjudication");
  if (
    specialists.length > 0 &&
    adjudicators.length > 0 &&
    !specialists.some((s) => adjudicators.some((a) => reviewerKey(a) !== reviewerKey(s)))
  ) {
    blockers.add("reviews_not_independent");
  }
  if (withdrawingDecisions(reviews).length > 0 || hashWithdrawnInHistory(hash, history)) {
    blockers.add("content_rejected_or_revised");
  }
  return [...blockers].sort(byCodepoint);
}

/* ------------------------------ building entries ------------------------- */

function orderedReview(record) {
  if (!isRecord(record)) return record;
  const out = {};
  for (const key of REVIEW_FIELDS) if (Object.hasOwn(record, key)) out[key] = record[key];
  // Unknown fields are kept (in their own order) so the validator can refuse them by name.
  for (const key of Object.keys(record)) if (!REVIEW_FIELDS.includes(key)) out[key] = record[key];
  return out;
}
const orderedReviews = (reviews) => (Array.isArray(reviews) ? reviews.map(orderedReview) : reviews);
const orderedHistory = (history) =>
  Array.isArray(history)
    ? history.map((past) =>
        isRecord(past)
          ? {
              contentSha256: past.contentSha256,
              importDecision: past.importDecision,
              reviews: orderedReviews(clone(past.reviews)),
              supersededBy: past.supersededBy,
            }
          : past,
      )
    : history;

/** The human-entered state an entry starts from: carried forward only for an unchanged hash. */
function carriedState(previous, contentSha256) {
  if (!previous) return { importDecision: "candidate", reviews: [], supersedes: null, history: [] };
  const history = orderedHistory(clone(previous.history ?? []));
  if (previous.contentSha256 === contentSha256) {
    return {
      importDecision: previous.importDecision,
      reviews: orderedReviews(clone(previous.reviews ?? [])),
      supersedes: previous.supersedes ?? null,
      history,
    };
  }
  // Changed content is a new revision: it starts as a candidate and inherits nothing.
  return {
    importDecision: "candidate",
    reviews: [],
    supersedes: previous.contentSha256,
    history: [
      ...history,
      {
        contentSha256: previous.contentSha256,
        importDecision: previous.importDecision,
        reviews: orderedReviews(clone(previous.reviews ?? [])),
        supersededBy: contentSha256,
      },
    ],
  };
}

function buildEntry(item, bank, graphIndex, previous, calibrationByItem = null) {
  const contentSha256 = itemContentSha256(item);
  const { graphSkill, reason } = resolveGraphSkill(item.skillId, graphIndex);
  const state = carriedState(previous, contentSha256);
  const resolvedCal = effectiveCalibration(item, contentSha256, calibrationByItem);
  return {
    itemKey: item.itemKey,
    contentSha256,
    skillId: item.skillId,
    graphSkill,
    graphSkillReason: reason,
    gradeBand: item.gradeBand,
    difficulty: item.difficulty,
    evidenceStatement: item.evidenceStatement,
    responseKind: responseKindOf(item),
    calibrationStatus: calibrationStatusOf(resolvedCal),
    contentReview: { status: bank.status, reviewer: item.reviewer ?? null },
    importDecision: state.importDecision,
    reviews: state.reviews,
    supersedes: state.supersedes,
    supersededBy: null,
    history: state.history,
    importBlockers: importBlockersOf({ item, contentSha256, graphSkill, reviews: state.reviews, history: state.history, calibration: resolvedCal }),
  };
}

function decisionCounts(entries) {
  const counts = zeroCounts(IMPORT_DECISIONS);
  for (const entry of entries) {
    if (Object.hasOwn(counts, entry.importDecision)) counts[entry.importDecision] += 1;
  }
  return counts;
}

function blockerCounts(entries) {
  const counts = zeroCounts(IMPORT_BLOCKERS);
  for (const entry of entries) {
    for (const blocker of entry.importBlockers ?? []) {
      if (Object.hasOwn(counts, blocker)) counts[blocker] += 1;
    }
  }
  return counts;
}

function responseKindCounts(entries) {
  const counts = zeroCounts(RESPONSE_KINDS);
  for (const entry of entries) {
    if (Object.hasOwn(counts, entry.responseKind)) counts[entry.responseKind] += 1;
  }
  return counts;
}

function calibrationStatusCounts(entries) {
  const counts = zeroCounts(CALIBRATION_STATES);
  for (const entry of entries) {
    if (Object.hasOwn(counts, entry.calibrationStatus)) counts[entry.calibrationStatus] += 1;
  }
  return counts;
}

/**
 * One pool per subject × grade group. Everything in it is derived from the
 * entries: `qualifiedForImport` is true only when the pool holds at least one
 * `accepted` entry and every accepted entry is free of blockers. It is a
 * summary, never an input — it cannot accept an item.
 */
function buildPools(entriesBySubject) {
  const pools = [];
  for (const [subject, entries] of entriesBySubject) {
    for (const group of GRADE_GROUPS) {
      const members = entries.filter((entry) => group.grades.includes(entry.gradeBand));
      if (members.length === 0) continue;
      const byDecision = decisionCounts(members);
      const accepted = members.filter((entry) => entry.importDecision === "accepted");
      pools.push({
        scope: { subject, gradeGroup: group.id, grades: [...group.grades] },
        items: members.length,
        byDecision,
        qualifiedForImport: accepted.length > 0 && accepted.every((entry) => entry.importBlockers.length === 0),
        remainingCandidates: byDecision.candidate,
      });
    }
  }
  return pools;
}

/**
 * Build the whole handoff from the bank. `previous` is the parsed tracked
 * handoff (`parseHandoffFiles(...).handoff`) or null; human-entered state is
 * carried forward from it ONLY for an entry whose content hash is unchanged.
 * Returns `{ files, index, entries }` — `files` maps each file name to its
 * exact text.
 */
export function buildHandoff({ bank, graphIndex, release = DEFAULT_RELEASE, previous = null, calibrationByItem = null }) {
  if (!isRecord(bank) || !Array.isArray(bank.items)) throw new Error("buildHandoff: bank must carry an items array");
  const previousEntries = previous?.entries ?? new Map();
  const previousRetired = new Map((previous?.retired ?? []).map((record) => [record.itemKey, record]));

  const entriesBySubject = new Map();
  const liveKeys = new Set();
  for (const item of bank.items) {
    liveKeys.add(item.itemKey);
    // An item that returns after being retired resumes from its retired record.
    const before = previousEntries.get(item.itemKey) ?? previousRetired.get(item.itemKey) ?? null;
    const entry = buildEntry(item, bank, graphIndex, before, calibrationByItem);
    if (!entriesBySubject.has(item.subject)) entriesBySubject.set(item.subject, []);
    entriesBySubject.get(item.subject).push(entry);
  }

  // An entry whose item left the bank keeps its record: a rejected hash stays rejected if the item returns.
  const retired = [];
  for (const record of previousRetired.values()) {
    if (!liveKeys.has(record.itemKey)) retired.push(orderedRetired(record));
  }
  for (const [itemKey, entry] of previousEntries) {
    if (liveKeys.has(itemKey)) continue;
    retired.push(orderedRetired({ ...entry, subject: previous?.subjectOf?.get(itemKey) ?? null }));
  }
  retired.sort((a, b) => byCodepoint(String(a.itemKey), String(b.itemKey)));

  const subjects = [...entriesBySubject.keys()].sort(byCodepoint);
  const files = {};
  const shards = [];
  const all = [];
  for (const subject of subjects) {
    const entries = entriesBySubject.get(subject).sort((a, b) => byCodepoint(a.itemKey, b.itemKey));
    const file = `${subject}.json`;
    files[file] = shardBody({ schema: HANDOFF_SCHEMA, bankId: bank.bankId, subject, entries });
    shards.push({
      subject,
      file,
      sha256: sha256Hex(files[file]),
      items: entries.length,
      byDecision: decisionCounts(entries),
      byCalibrationStatus: calibrationStatusCounts(entries),
      byBlocker: blockerCounts(entries),
    });
    all.push(...entries);
  }

  const byDecision = decisionCounts(all);
  const index = {
    schema: HANDOFF_SCHEMA,
    bankId: bank.bankId,
    release: { id: release.id, integrationBaseSha: release.integrationBaseSha },
    bank: {
      contentSha256: bankContentDigest(bank.items),
      items: bank.items.length,
      review: { status: bank.status, reviewer: bank.reviewer ?? null, attestation: clone(bank.attestation) ?? null },
    },
    shards,
    totals: {
      items: all.length,
      byDecision,
      byResponseKind: responseKindCounts(all),
      byCalibrationStatus: calibrationStatusCounts(all),
      byBlocker: blockerCounts(all),
      acceptedForImport: byDecision.accepted,
    },
    pools: buildPools(new Map(subjects.map((subject) => [subject, entriesBySubject.get(subject)]))),
    retired,
  };
  files[HANDOFF_INDEX_FILE] = body(index);
  return { files, index, entries: all };
}

function orderedRetired(record) {
  return {
    itemKey: record.itemKey,
    subject: record.subject ?? null,
    contentSha256: record.contentSha256,
    importDecision: record.importDecision,
    reviews: orderedReviews(clone(record.reviews ?? [])),
    supersedes: record.supersedes ?? null,
    history: orderedHistory(clone(record.history ?? [])),
  };
}

/* --------------------------------- parsing ------------------------------- */

/**
 * File texts with CRLF read as LF. Shard digests and the drift comparison
 * are over this text, so a checkout that converted line endings (Windows
 * core.autocrlf) validates exactly like the committed bytes. JSON never holds
 * a raw line break inside a string, so nothing else can change.
 */
function withUnixNewlines(files) {
  return Object.fromEntries(Object.entries(files ?? {}).map(([name, text]) => [name, String(text).replace(/\r\n/g, "\n")]));
}

/**
 * Parse handoff file texts (`{ "<name>": "<text>" }`). Returns
 * `{ handoff, problems, unreadable }`; `handoff` is null when the index
 * itself cannot be read. Structural defects of the index and shards are
 * reported here; the rules are `validateHandoff`'s. `unreadable` repeats the
 * problems that mean recorded decisions could not be read at all (a missing
 * or unparseable shard, a duplicated entry): the generator refuses to
 * regenerate over those instead of silently dropping review records.
 */
export function parseHandoffFiles(rawFiles) {
  const files = withUnixNewlines(rawFiles);
  const problems = [];
  const unreadable = [];
  const lost = (problem) => {
    problems.push(problem);
    unreadable.push(problem);
  };
  const names = Object.keys(files ?? {});
  const none = (problem) => ({ handoff: null, problems: [problem], unreadable: [problem] });
  if (!names.includes(HANDOFF_INDEX_FILE)) return none(`${HANDOFF_INDEX_FILE}: missing`);
  let index;
  try {
    index = JSON.parse(files[HANDOFF_INDEX_FILE]);
  } catch (error) {
    return none(`${HANDOFF_INDEX_FILE}: not JSON (${error.message})`);
  }
  if (!isRecord(index)) return none(`${HANDOFF_INDEX_FILE}: must be a JSON object`);
  for (const key of Object.keys(index)) {
    if (!INDEX_FIELDS.includes(key)) problems.push(`${HANDOFF_INDEX_FILE}: unexpected field ${key}`);
  }
  for (const key of INDEX_FIELDS) {
    if (!Object.hasOwn(index, key)) problems.push(`${HANDOFF_INDEX_FILE}: missing field ${key}`);
  }
  if (index.schema !== HANDOFF_SCHEMA) problems.push(`${HANDOFF_INDEX_FILE}: schema must be ${HANDOFF_SCHEMA}`);

  const listed = Array.isArray(index.shards) ? index.shards.filter(isRecord) : [];
  if (!Array.isArray(index.shards)) lost(`${HANDOFF_INDEX_FILE}: shards must be an array`);
  const expected = new Set([HANDOFF_INDEX_FILE, ...listed.map((shard) => shard.file)]);
  for (const name of names.sort(byCodepoint)) {
    if (!expected.has(name)) problems.push(`${name}: unlisted file in the handoff directory`);
  }

  const entries = new Map();
  const subjectOf = new Map();
  const shardEntries = new Map();
  for (const shard of listed) {
    const where = String(shard.file);
    if (!nonblank(shard.subject) || shard.file !== `${shard.subject}.json`) {
      lost(`${HANDOFF_INDEX_FILE}: shard ${JSON.stringify(shard.subject ?? null)} must name the file <subject>.json`);
      continue;
    }
    if (!Object.hasOwn(files, where)) {
      lost(`${where}: missing shard`);
      continue;
    }
    const digest = sha256Hex(files[where]);
    if (digest !== shard.sha256) {
      problems.push(`${where}: sha256 is ${digest}, but ${HANDOFF_INDEX_FILE} records ${shard.sha256} — the shard was edited or replaced after the index was written`);
    }
    let parsed;
    try {
      parsed = JSON.parse(files[where]);
    } catch (error) {
      lost(`${where}: not JSON (${error.message})`);
      continue;
    }
    if (!isRecord(parsed) || !Array.isArray(parsed.entries)) {
      lost(`${where}: must be an object with an entries array`);
      continue;
    }
    for (const key of Object.keys(parsed)) if (!SHARD_FIELDS.includes(key)) problems.push(`${where}: unexpected field ${key}`);
    if (parsed.schema !== HANDOFF_SCHEMA) problems.push(`${where}: schema must be ${HANDOFF_SCHEMA}`);
    if (parsed.bankId !== index.bankId) problems.push(`${where}: bankId must be ${index.bankId}`);
    if (parsed.subject !== shard.subject) problems.push(`${where}: subject must be ${shard.subject}`);
    shardEntries.set(shard.subject, parsed.entries);
    for (const [position, entry] of parsed.entries.entries()) {
      if (!isRecord(entry) || !nonblank(entry.itemKey)) {
        lost(`${where}: entries[${position}] must be an object with an itemKey`);
        continue;
      }
      if (entries.has(entry.itemKey)) {
        lost(`${entry.itemKey}: more than one handoff entry (${subjectOf.get(entry.itemKey)}.json and ${where})`);
        continue;
      }
      entries.set(entry.itemKey, entry);
      subjectOf.set(entry.itemKey, shard.subject);
    }
  }
  const retired = Array.isArray(index.retired) ? index.retired.filter(isRecord) : [];
  if (!Array.isArray(index.retired)) lost(`${HANDOFF_INDEX_FILE}: retired must be an array`);
  return { handoff: { index, entries, subjectOf, shardEntries, retired }, problems, unreadable };
}

/* ---------------------------- recording decisions ------------------------ */

/**
 * Apply a reviewers' decisions file to a parsed handoff. Each decision names
 * the item AND the exact content hash that was reviewed:
 *
 *   { "schema": "aivo.assessment-bank-v3.review-decisions/1",
 *     "decisions": [ { "itemKey", "contentSha256",
 *                      "importDecision"?: candidate | accepted | revised | rejected,
 *                      "reviews"?: [ { role, reviewerId, reviewedAt, decision, notes? } ] } ] }
 *
 * A decision whose hash is not the entry's current hash is refused — the
 * reviewer saw other content. Review records are appended (an identical
 * record is not added twice). All or nothing: returns `{ handoff, problems }`
 * and `handoff` is null when any decision is refused. The caller rebuilds and
 * validates, so a decision that breaks the rule is still refused afterwards.
 */
export function applyDecisions(handoff, decisionsFile) {
  const problems = [];
  if (!isRecord(decisionsFile) || decisionsFile.schema !== HANDOFF_DECISIONS_SCHEMA) {
    return { handoff: null, problems: [`decisions file: schema must be ${HANDOFF_DECISIONS_SCHEMA}`] };
  }
  if (!Array.isArray(decisionsFile.decisions) || decisionsFile.decisions.length === 0) {
    return { handoff: null, problems: ["decisions file: decisions must be a nonempty array"] };
  }
  const entries = new Map(handoff.entries);
  const seen = new Set();
  for (const [position, decision] of decisionsFile.decisions.entries()) {
    const at = isRecord(decision) && nonblank(decision.itemKey) ? decision.itemKey : `decisions[${position}]`;
    const say = (problem) => problems.push(`${at}: ${problem}`);
    if (!isRecord(decision) || !nonblank(decision.itemKey)) {
      say("must be an object with an itemKey");
      continue;
    }
    for (const key of Object.keys(decision)) {
      if (!["itemKey", "contentSha256", "importDecision", "reviews"].includes(key)) say(`unexpected field ${key}`);
    }
    if (seen.has(decision.itemKey)) say("named more than once in the decisions file");
    seen.add(decision.itemKey);
    const entry = entries.get(decision.itemKey);
    if (!entry) {
      say("the handoff has no entry for this item");
      continue;
    }
    if (decision.contentSha256 !== entry.contentSha256) {
      say(`the decision names content ${decision.contentSha256 ?? "(none)"}, but the item is ${entry.contentSha256} — a decision covers only the exact content that was reviewed`);
      continue;
    }
    if (Object.hasOwn(decision, "importDecision") && !IMPORT_DECISIONS.includes(decision.importDecision)) {
      say(`importDecision ${JSON.stringify(decision.importDecision)} is not one of ${IMPORT_DECISIONS.join(", ")}`);
      continue;
    }
    if (Object.hasOwn(decision, "reviews") && !Array.isArray(decision.reviews)) {
      say("reviews must be an array");
      continue;
    }
    const reviews = orderedReviews(clone(entry.reviews ?? []));
    for (const record of orderedReviews(clone(decision.reviews ?? []))) {
      if (!reviews.some((existing) => sameJson(existing, record))) reviews.push(record);
    }
    entries.set(decision.itemKey, { ...entry, importDecision: decision.importDecision ?? entry.importDecision, reviews });
  }
  if (problems.length > 0) return { handoff: null, problems };
  return { handoff: { ...handoff, entries }, problems };
}

/* -------------------------------- validation ----------------------------- */

function historyProblems(entry) {
  const problems = [];
  const history = entry.history;
  if (!Array.isArray(history)) return ["history must be an array"];
  for (const [position, past] of history.entries()) {
    const at = `history[${position}]`;
    if (!isRecord(past)) {
      problems.push(`${at} must be an object`);
      continue;
    }
    for (const key of Object.keys(past)) if (!HISTORY_FIELDS.includes(key)) problems.push(`${at} has an unexpected field ${key}`);
    if (!SHA256_HEX.test(String(past.contentSha256))) problems.push(`${at}.contentSha256 must be a sha256`);
    if (!IMPORT_DECISIONS.includes(past.importDecision)) problems.push(`${at}.importDecision is not one of ${IMPORT_DECISIONS.join(", ")}`);
    if (!Array.isArray(past.reviews)) problems.push(`${at}.reviews must be an array`);
    const next = position + 1 < history.length ? history[position + 1]?.contentSha256 : entry.contentSha256;
    if (past.supersededBy !== next) problems.push(`${at}.supersededBy must name the revision that replaced it (${next})`);
  }
  const last = history.length > 0 ? history[history.length - 1]?.contentSha256 ?? null : null;
  if ((entry.supersedes ?? null) !== last) {
    problems.push(
      last === null
        ? "supersedes must be null: no earlier revision is recorded in history"
        : `supersedes must name the revision this content replaced (${last})`,
    );
  }
  if ((entry.supersededBy ?? null) !== null) {
    problems.push("supersededBy must be null: the entry describes the live bank content, which nothing has replaced");
  }
  return problems;
}

/**
 * THE decision rule for one entry (its own fields only): what its
 * `importDecision` requires of its review records. `blockers` is the
 * computed blocker list for the entry.
 */
export function decisionProblems(entry, blockers) {
  const problems = [];
  if (!IMPORT_DECISIONS.includes(entry.importDecision)) {
    return [`importDecision ${JSON.stringify(entry.importDecision ?? null)} is not one of ${IMPORT_DECISIONS.join(", ")}`];
  }
  if (!Array.isArray(entry.reviews)) return ["reviews must be an array"];
  const seen = new Set();
  for (const [position, record] of entry.reviews.entries()) {
    for (const problem of reviewRecordProblems(record)) problems.push(`reviews[${position}]: ${problem}`);
    if (!isRecord(record)) continue;
    const key = `${record.role}|${reviewerKey(record)}`;
    if (seen.has(key)) problems.push(`reviews[${position}]: a second ${record.role} record from ${record.reviewerId}`);
    seen.add(key);
  }
  const withdrawing = withdrawingDecisions(entry.reviews);
  if (entry.importDecision === "accepted") {
    if (blockers.includes("no_subject_specialist_review")) {
      problems.push("accepted without a subject_specialist review record that accepts this content hash");
    }
    if (blockers.includes("no_assessment_reviewer_adjudication")) {
      problems.push("accepted without an assessment_reviewer review record that accepts this content hash");
    }
    if (blockers.includes("reviews_not_independent")) {
      problems.push("accepted with the subject_specialist and assessment_reviewer records from one reviewer id; two different reviewers are required");
    }
    if (blockers.includes("content_rejected_or_revised")) {
      problems.push(
        withdrawing.length > 0
          ? `accepted although a review record says ${[...new Set(withdrawing)].join(" and ")}`
          : "accepted although this exact content hash was rejected or sent back for revision in an earlier revision; a rejected or revised hash is never accepted again",
      );
    }
    const others = blockers.filter(
      (b) => !["no_subject_specialist_review", "no_assessment_reviewer_adjudication", "reviews_not_independent", "content_rejected_or_revised"].includes(b),
    );
    if (others.length > 0) problems.push(`accepted with open import blocker(s): ${others.join(", ")}`);
  } else if (entry.importDecision === "candidate") {
    if (withdrawing.length > 0) {
      problems.push(`a review record says ${[...new Set(withdrawing)].join(" and ")}, so importDecision cannot stay candidate`);
    }
  } else if (!withdrawing.includes(entry.importDecision)) {
    problems.push(`importDecision ${entry.importDecision} needs a review record whose decision is ${entry.importDecision}`);
  }
  return problems;
}

function acceptedItemFitProblems(derived) {
  const problems = [];
  const check = (label, value, limit) => {
    if (typeof value === "string" && value.length > limit) problems.push(`${label} is ${value.length} characters; the column holds ${limit}`);
  };
  check("itemKey", derived.itemKey, COLUMN_LIMITS.itemKey);
  check("subject", derived.subject, COLUMN_LIMITS.subject);
  check("skillId", derived.skillId, COLUMN_LIMITS.skillId);
  check("graphSkillId", derived.graphSkillId, COLUMN_LIMITS.graphSkillId);
  check("gradeBand", derived.gradeBand, COLUMN_LIMITS.gradeBand);
  check("answerKey", derived.answerKey, COLUMN_LIMITS.answerKey);
  check("calibrationMethod", derived.calibrationMethod, COLUMN_LIMITS.calibrationMethod);
  return problems;
}

const DERIVED_ENTRY_FIELDS = Object.freeze([
  "skillId", "graphSkill", "graphSkillReason", "gradeBand", "difficulty", "evidenceStatement", "responseKind", "calibrationStatus", "contentReview",
]);

/**
 * Validate a handoff against the live bank and the seed graphs. This is THE
 * validation every path runs — the generator's --check, a direct CLI import
 * and the import workflow — so an invalid revision is refused identically
 * everywhere.
 *
 *   files             { "<file name>": "<text>" } for every file in the handoff directory
 *   bank              the bank as scripts/curriculum/item-bank-v3.mjs reassembles it
 *   graphIndex        buildSeedGraphIndex(SEED_GRAPHS, normalizeCurriculumSkillId)
 *   calibrationFiles  optional { "<file name>": "<text>" } for the calibration artifact directory
 *
 * Returns `{ problems, handoff, accepted, report }`. `accepted` pairs each
 * accepted entry with its live item and is meaningful only when `problems`
 * is empty.
 */
export function validateHandoff({ files: rawFiles, bank, graphIndex, calibrationFiles = null }) {
  const files = withUnixNewlines(rawFiles);
  const { handoff, problems } = parseHandoffFiles(files);
  if (!isRecord(bank) || !Array.isArray(bank.items)) return finish(["bank: must carry an items array"], handoff, [], bank);
  if (!handoff) return finish(problems, null, [], bank);
  const { index } = handoff;

  const calResult = calibrationFiles ? validateCalibrationArtifact({ files: calibrationFiles, bank }) : null;
  if (calResult && calResult.problems.length > 0) {
    for (const p of calResult.problems) problems.push(`calibration: ${p}`);
  }
  const calibrationByItem = calResult ? calResult.byItemKey : null;

  if (bank.bankId !== HANDOFF_BANK_ID) problems.push(`bank: bankId must be ${HANDOFF_BANK_ID} (got ${JSON.stringify(bank.bankId ?? null)})`);
  if (index.bankId !== bank.bankId) problems.push(`${HANDOFF_INDEX_FILE}: bankId must be ${bank.bankId}`);

  // The release the handoff names.
  const release = index.release;
  if (!isRecord(release) || !nonblank(release.id) || !RELEASE_ID.test(release.id)) {
    problems.push(`${HANDOFF_INDEX_FILE}: release.id must be letters, digits and hyphens (it is embedded in the bank version)`);
  } else if (handoffBankVersion(release.id).length > COLUMN_LIMITS.version) {
    problems.push(`${HANDOFF_INDEX_FILE}: release.id is too long — bank version ${handoffBankVersion(release.id)} exceeds ${COLUMN_LIMITS.version} characters`);
  }
  if (!isRecord(release) || !GIT_SHA.test(String(release.integrationBaseSha))) {
    problems.push(`${HANDOFF_INDEX_FILE}: release.integrationBaseSha must be a 40-character commit SHA`);
  }

  // The bank content the handoff was generated against.
  const liveDigest = bankContentDigest(bank.items);
  if (index.bank?.contentSha256 !== liveDigest) {
    problems.push(
      `${HANDOFF_INDEX_FILE}: generated against bank content ${index.bank?.contentSha256 ?? "(none)"}, but the bank is ${liveDigest} — ` +
        `regenerate the handoff (node scripts/curriculum/k12-7-v3-review-handoff.mjs); changed items return to candidate`,
    );
  }
  const liveReview = { status: bank.status, reviewer: bank.reviewer ?? null, attestation: bank.attestation ?? null };
  if (!sameJson(index.bank?.review, liveReview)) {
    problems.push(`${HANDOFF_INDEX_FILE}: bank.review must copy the bank's review record verbatim (${JSON.stringify(liveReview)})`);
  }

  // One entry per bank item, in the item's own subject shard, and nothing else.
  const itemsByKey = new Map();
  for (const item of bank.items) itemsByKey.set(item.itemKey, item);
  for (const item of bank.items) {
    if (!handoff.entries.has(item.itemKey)) problems.push(`${item.itemKey}: bank item has no handoff entry`);
    else if (handoff.subjectOf.get(item.itemKey) !== item.subject) {
      problems.push(`${item.itemKey}: handoff entry is in ${handoff.subjectOf.get(item.itemKey)}.json, but the item's subject is ${item.subject}`);
    }
  }
  for (const itemKey of handoff.entries.keys()) {
    if (!itemsByKey.has(itemKey)) problems.push(`${itemKey}: handoff entry names an item the bank does not hold`);
  }
  for (const record of handoff.retired) {
    if (itemsByKey.has(record.itemKey)) problems.push(`${record.itemKey}: listed as retired, but the bank holds the item`);
    for (const key of Object.keys(record)) if (!RETIRED_FIELDS.includes(key)) problems.push(`${record.itemKey}: retired record has an unexpected field ${key}`);
  }

  const calOk = !calResult || calResult.problems.length === 0;
  const accepted = [];
  for (const [itemKey, entry] of handoff.entries) {
    const item = itemsByKey.get(itemKey);
    if (!item) continue;
    const say = (problem) => problems.push(`${itemKey}: ${problem}`);
    for (const key of Object.keys(entry)) if (!ENTRY_FIELDS.includes(key)) say(`unexpected field ${key}`);
    for (const key of ENTRY_FIELDS) if (!Object.hasOwn(entry, key)) say(`missing field ${key}`);

    const liveHash = itemContentSha256(item);
    const hashMatches = entry.contentSha256 === liveHash;
    if (!hashMatches) {
      say(
        `content hash mismatch — the entry names ${entry.contentSha256}, the bank item is ${liveHash}` +
          (entry.importDecision === "candidate" ? "" : `; its ${entry.importDecision} decision does not cover the changed content`),
      );
    }

    const resolvedCal = effectiveCalibration(item, liveHash, calibrationByItem);

    // Derived fields are recomputed, never trusted.
    const { graphSkill, reason } = resolveGraphSkill(item.skillId, graphIndex);
    const expected = {
      skillId: item.skillId,
      graphSkill,
      graphSkillReason: reason,
      gradeBand: item.gradeBand,
      difficulty: item.difficulty,
      evidenceStatement: item.evidenceStatement,
      responseKind: responseKindOf(item),
      calibrationStatus: calibrationStatusOf(resolvedCal),
      contentReview: { status: bank.status, reviewer: item.reviewer ?? null },
    };
    for (const field of DERIVED_ENTRY_FIELDS) {
      if (field === "calibrationStatus" && !calOk) continue;
      if (!sameJson(entry[field], expected[field])) {
        say(`${field} is ${JSON.stringify(entry[field] ?? null)}, but the bank and seed graphs give ${JSON.stringify(expected[field])}`);
      }
    }
    if (!gradeGroupOf(item.gradeBand)) say(`gradeBand ${JSON.stringify(item.gradeBand ?? null)} belongs to no pool grade group`);

    for (const problem of historyProblems(entry)) say(problem);
    const blockers = importBlockersOf({ item, contentSha256: liveHash, graphSkill, reviews: entry.reviews, history: entry.history, calibration: resolvedCal });
    if (calOk && !sameJson(entry.importBlockers, blockers)) {
      say(`importBlockers is ${JSON.stringify(entry.importBlockers ?? null)}, but the item computes ${JSON.stringify(blockers)}`);
    }
    for (const problem of decisionProblems(entry, blockers)) say(problem);

    if (entry.importDecision === "accepted" && hashMatches && calOk) {
      const derived = deriveImportItem(item, graphSkill, resolvedCal);
      // The same guard the v1 / v2 import runs, before anything is written.
      for (const problem of unimportableItemProblems({ items: [derived] })) problems.push(`${problem} (accepted)`);
      for (const problem of acceptedItemFitProblems(derived)) say(problem);
      accepted.push({ entry, item, graphSkill, calibration: resolvedCal });
    }
  }

  // The index and the files must be exactly what the generator writes for
  // this bank and these human-entered fields: a hand-edited count, pool label,
  // blocker list or digest is drift, and it cannot accept anything.
  if (isRecord(release) && nonblank(release.id) && calOk) {
    const rebuilt = buildHandoff({ bank, graphIndex, release, previous: handoff, calibrationByItem });
    for (const pool of Array.isArray(index.pools) ? index.pools : []) {
      const scope = pool?.scope;
      const twin = rebuilt.index.pools.find((p) => p.scope.subject === scope?.subject && p.scope.gradeGroup === scope?.gradeGroup);
      if (!twin) problems.push(`${HANDOFF_INDEX_FILE}: pool ${scope?.subject}/${scope?.gradeGroup} matches no subject × grade group of the bank`);
      else if (!sameJson(pool, twin)) {
        problems.push(
          `${HANDOFF_INDEX_FILE}: pool ${scope.subject}/${scope.gradeGroup} claims ${JSON.stringify({ byDecision: pool.byDecision, qualifiedForImport: pool.qualifiedForImport, remainingCandidates: pool.remainingCandidates })}, ` +
            `but its entries give ${JSON.stringify({ byDecision: twin.byDecision, qualifiedForImport: twin.qualifiedForImport, remainingCandidates: twin.remainingCandidates })} — a pool label never accepts an item`,
        );
      }
    }
    if (!sameJson(index.totals, rebuilt.index.totals)) {
      problems.push(`${HANDOFF_INDEX_FILE}: totals are ${JSON.stringify(index.totals ?? null)}, but the entries give ${JSON.stringify(rebuilt.index.totals)}`);
    }
    const names = new Set([...Object.keys(files), ...Object.keys(rebuilt.files)]);
    for (const name of [...names].sort(byCodepoint)) {
      if (files[name] !== rebuilt.files[name] && Object.hasOwn(rebuilt.files, name)) {
        problems.push(
          `${name}: differs from the generated form (derived field, ordering or formatting drift) — ` +
            `run node scripts/curriculum/k12-7-v3-review-handoff.mjs and review the diff`,
        );
      }
    }
  }
  return finish(problems, handoff, accepted, bank);
}

function finish(problems, handoff, accepted, bank) {
  const ok = problems.length === 0;
  return {
    problems,
    handoff,
    accepted: ok ? accepted : [],
    report: handoffReport({ handoff, bank, problems }),
  };
}

/* ---------------------------------- report ------------------------------- */

/**
 * The validation / status report: what the handoff says, recomputed from its
 * entries, plus the problems found. `derived` is filled by the importer once
 * a bank has been derived.
 */
export function handoffReport({ handoff, bank, problems = [] }) {
  const entries = handoff ? [...handoff.entries.values()] : [];
  const bySubject = [];
  const byGradeGroup = [];
  if (handoff) {
    const subjects = [...new Set(handoff.subjectOf.values())].sort(byCodepoint);
    for (const subject of subjects) {
      const members = entries.filter((entry) => handoff.subjectOf.get(entry.itemKey) === subject);
      bySubject.push({
        subject,
        items: members.length,
        byResponseKind: responseKindCounts(members),
        byCalibrationStatus: calibrationStatusCounts(members),
        byDecision: decisionCounts(members),
        byBlocker: blockerCounts(members),
      });
    }
    for (const group of GRADE_GROUPS) {
      const members = entries.filter((entry) => group.grades.includes(entry.gradeBand));
      byGradeGroup.push({
        gradeGroup: group.id,
        items: members.length,
        byResponseKind: responseKindCounts(members),
        byCalibrationStatus: calibrationStatusCounts(members),
        byDecision: decisionCounts(members),
        byBlocker: blockerCounts(members),
      });
    }
  }
  const byDecision = decisionCounts(entries);
  return {
    schema: HANDOFF_REPORT_SCHEMA,
    ok: problems.length === 0,
    problemCount: problems.length,
    problems: [...problems],
    handoff: handoff
      ? { schema: handoff.index.schema ?? null, release: handoff.index.release ?? null, bankContentSha256: handoff.index.bank?.contentSha256 ?? null }
      : null,
    bank: isRecord(bank) && Array.isArray(bank.items)
      ? {
          bankId: bank.bankId ?? null,
          items: bank.items.length,
          contentSha256: bankContentDigest(bank.items),
          review: { status: bank.status ?? null, reviewer: bank.reviewer ?? null, attestation: bank.attestation ?? null },
        }
      : null,
    totals: {
      items: entries.length,
      byDecision,
      byResponseKind: responseKindCounts(entries),
      byCalibrationStatus: calibrationStatusCounts(entries),
      byBlocker: blockerCounts(entries),
      acceptedForImport: byDecision.accepted,
      readyButNotAccepted: entries.filter((entry) => entry.importDecision !== "accepted" && (entry.importBlockers ?? []).length === 0).length,
    },
    bySubject,
    byGradeGroup,
    pools: handoff && Array.isArray(handoff.index.pools) ? handoff.index.pools : [],
    retired: handoff ? handoff.retired.length : 0,
    blockerOwners: Object.fromEntries(IMPORT_BLOCKERS.map((code) => [code, BLOCKER_DEFINITIONS[code].owner])),
    derived: null,
  };
}

/** The capped problem list, as the import guard prints one. */
export function formatProblems(problems, cap = PROBLEM_CAP) {
  const shown = problems.slice(0, cap).map((problem) => `  - ${problem}`);
  if (problems.length > cap) shown.push(`  ... and ${problems.length - cap} more`);
  return shown.join("\n");
}

/** Throws, naming every offending item (capped), when the handoff is not valid. */
export function assertValidHandoff(result) {
  if (result.problems.length === 0) return;
  throw new Error(
    `refusing the v3 review handoff: ${result.problems.length} problem(s) — nothing was written to the database:\n` +
      formatProblems(result.problems),
  );
}

/** Human-readable report lines (the generator's --report and the importer print the same text). */
export function formatReport(report) {
  const lines = [];
  const pad = (text, width) => String(text).padEnd(width);
  const num = (value, width = 7) => String(value).padStart(width);
  const release = report.handoff?.release;
  lines.push(`v3 review handoff — release ${release?.id ?? "?"} (integration base ${release?.integrationBaseSha ?? "?"})`);
  lines.push(`bank content sha256 ${report.handoff?.bankContentSha256 ?? "?"}; bank review ${report.bank?.review?.status ?? "?"} (${report.bank?.review?.reviewer ?? "no reviewer"})`);
  const t = report.totals;
  lines.push("");
  lines.push(`items ${t.items}: ` + IMPORT_DECISIONS.map((d) => `${d} ${t.byDecision[d]}`).join(", "));
  lines.push(`response kind: ` + RESPONSE_KINDS.map((k) => `${k} ${t.byResponseKind[k]}`).join(", "));
  if (t.byCalibrationStatus) {
    lines.push(`calibration status: ` + CALIBRATION_STATES.map((s) => `${s} ${t.byCalibrationStatus[s]}`).join(", "));
  }
  lines.push(`ready (no blocker) but not accepted: ${t.readyButNotAccepted}; retired records: ${report.retired}`);
  lines.push("");
  lines.push("by import blocker (items carrying it — an item usually carries several):");
  for (const code of IMPORT_BLOCKERS) {
    lines.push(`  ${pad(code, 38)}${num(t.byBlocker[code])}   owner: ${report.blockerOwners[code]}`);
  }
  const table = (title, rows, label) => {
    lines.push("");
    lines.push(title);
    lines.push(`  ${pad(label, 20)}${num("items")}${num("MC", 6)}${num("CR", 7)}${num("cand.")}${num("accept")}${num("revised", 8)}${num("reject")}`);
    for (const row of rows) {
      lines.push(
        `  ${pad(row[label === "subject" ? "subject" : "gradeGroup"], 20)}${num(row.items)}${num(row.byResponseKind.multiple_choice, 6)}` +
          `${num(row.byResponseKind.constructed, 7)}${num(row.byDecision.candidate)}${num(row.byDecision.accepted)}` +
          `${num(row.byDecision.revised, 8)}${num(row.byDecision.rejected)}`,
      );
    }
  };
  table("by subject (MC = multiple_choice, CR = constructed):", report.bySubject, "subject");
  table("by grade group:", report.byGradeGroup, "grade group");
  const qualified = report.pools.filter((pool) => pool.qualifiedForImport);
  lines.push("");
  lines.push(`pools (subject × grade group): ${report.pools.length}; qualified for import: ${qualified.length}`);
  for (const pool of qualified) {
    lines.push(`  ${pool.scope.subject}/${pool.scope.gradeGroup}: accepted ${pool.byDecision.accepted} of ${pool.items}, remaining candidates ${pool.remainingCandidates}`);
  }
  return lines;
}

/* ------------------------------ derived bank ----------------------------- */

const reviewInstant = (reviewedAt) => new Date(reviewedAt).getTime();

/**
 * The importer-shaped bank for a VALIDATED handoff: only the accepted items,
 * each with `review.status: "approved"` derived from its validated records
 * and `graphSkillId` from the handoff. Returns null when nothing is accepted
 * — an empty bank version is never produced.
 *
 * `withdrawReview: true` derives the IDENTICAL content with the review claim
 * removed (every item `pending_human_review`). The import content hash does
 * not cover review fields, so re-importing that over the frozen version takes
 * its review_state back to pending_review — the revocation path.
 */
export function deriveImportBank(result, { withdrawReview = false } = {}) {
  if (result.problems.length > 0) throw new Error("deriveImportBank: the handoff did not validate");
  if (result.accepted.length === 0) return null;
  const { index } = result.handoff;
  const release = index.release;
  const version = handoffBankVersion(release.id);
  const accepted = [...result.accepted].sort((a, b) => byCodepoint(a.item.itemKey, b.item.itemKey));

  const reviewers = new Set();
  let latest = null;
  const items = accepted.map(({ entry, item, graphSkill, calibration }) => {
    const records = entry.reviews.filter((r) => r.decision === "accepted");
    for (const record of records) {
      reviewers.add(record.reviewerId);
      if (latest === null || reviewInstant(record.reviewedAt) > reviewInstant(latest)) latest = record.reviewedAt;
    }
    return {
      ...deriveImportItem(item, graphSkill, calibration),
      review: withdrawReview
        ? { status: "pending_human_review", withdrawn: true, source: HANDOFF_SCHEMA, release: release.id, contentSha256: entry.contentSha256 }
        : { status: "approved", source: HANDOFF_SCHEMA, release: release.id, contentSha256: entry.contentSha256, reviews: clone(records) },
    };
  });
  const ids = [...reviewers].sort(byCodepoint);
  const provenance =
    `assessment-bank-v3 review handoff ${release.id} (bank content sha256 ${index.bank.contentSha256}, ` +
    `integration base ${release.integrationBaseSha})`;
  return {
    bankId: HANDOFF_BANK_ID,
    version,
    reviewedBy: withdrawReview
      ? `PENDING — review claim withdrawn for ${provenance}`
      : `${provenance}: item-level subject_specialist review and assessment_reviewer adjudication on each of ` +
        `${items.length} item(s), ${ids.length} reviewer id(s)`,
    reviewedAt: withdrawReview || latest === null ? null : new Date(latest).toISOString(),
    contentReview: { status: withdrawReview ? "pending_human_review" : "approved", source: HANDOFF_SCHEMA, release: release.id },
    notes:
      `Derived from the ${provenance}: ${items.length} accepted item(s) of ${index.totals.items} in the authoring bank. ` +
      `Only items whose exact content hash carries an accepted subject_specialist review and an accepted ` +
      `assessment_reviewer adjudication from two different reviewers are present.`,
    items,
  };
}
