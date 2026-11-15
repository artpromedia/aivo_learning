#!/usr/bin/env node
/**
 * Validate the v3 authoring bank and its exact catalogue evidence slots.
 *
 * The bank is in exactly one of two review states:
 *   draft     reviewer null on the bank and on every item;
 *   reviewed  a review record on the bank AND on every item, in the one
 *             attestation form shared with the studio checklist tests
 *             (attestation-rule.mjs, O9): owner-attested:<YYYY-MM-DD>, or
 *             reviewer:<name>; role:<role>; date:<YYYY-MM-DD> for a named
 *             human reviewer; placeholders and AI or system identities are
 *             refused. So no unreviewed item can sit in a
 *             reviewed bank. On 2026-11-06 the project owner attested that
 *             every item was human reviewed (reviewer "owner-attested:2026-11-06").
 * Provenance stays ai_drafted in both states: it records where the items
 * came from, not their review. Import, calibration and runtime delivery are
 * separate decisions this validator does not grant.
 *
 * A reviewed bank may also carry one `attestation`: who attested, how many
 * items, and the sha256 of the item content attested (bankContentDigest).
 * It is valid only while the bank holds exactly that content, so an edit or
 * a regeneration after the attestation fails here until the stale record is
 * removed or a new attestation is recorded. Recording one is a dated human
 * act; a tool never refreshes the digest on its own. On 2026-11-14 the
 * repository owner confirmed that their approval covers this bank
 * (attestation reviewer "owner-attested:2026-11-14").
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readBankV3, readBankV3Dir } from "./item-bank-v3.mjs";
import { attestationProblem } from "./attestation-rule.mjs";
import { PLACEHOLDER_RE } from "./k12-quality-check.mjs";

const BANK_FIELDS = ["bankId", "version", "status", "provenance", "reviewer", "attestation", "items"];
const ATTESTATION_FIELDS = ["reviewer", "items", "contentSha256"];
const ITEM_FIELDS = [
  "itemKey", "skillId", "evidenceStatement", "difficulty", "gradeBand", "subject",
  "provenance", "reviewer", "prompt", "choices", "answerKey", "response",
];
const DIFFICULTIES = new Set(["easier", "on_level", "harder"]);
const CHOICE_IDS = new Set(["a", "b", "c", "d"]);
const K12_GRADE = /^(?:K|[1-9]|1[0-2])$/;

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonblank = (value) => typeof value === "string" && value.trim().length > 0;
const comparableText = (value) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

function checkFields(record, allowed, location, errors) {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) errors.push(`${location}: unexpected field ${key}`);
  }
}

function checkText(value, location, errors) {
  if (!nonblank(value)) errors.push(`${location}: must be nonempty text`);
  else if (PLACEHOLDER_RE.test(value)) errors.push(`${location}: placeholder text`);
}

export const BANK_REVIEW_STATES = ["draft", "reviewed"];

function checkReview(record, location, reviewed, errors) {
  if (record.provenance !== "ai_drafted") errors.push(`${location}: provenance must be ai_drafted`);
  if (!reviewed) {
    if (record.reviewer !== null) errors.push(`${location}: reviewer must be null`);
  } else if (!nonblank(record.reviewer)) {
    errors.push(`${location}: reviewer must name the review record in a reviewed bank`);
  } else {
    const problem = attestationProblem(record.reviewer);
    if (problem) errors.push(`${location}: reviewer: ${problem}`);
  }
}

const canonical = (value) => Array.isArray(value)
  ? value.map(canonical)
  : isRecord(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))
    : value;

/**
 * sha256 of the bank's item content: every item without its review record
 * (`reviewer`), keys sorted, items ordered by itemKey. Shard layout, key
 * order and a later re-stamp of the review record do not change it; any
 * change to a prompt, a response, a key or the set of items does.
 */
export function bankContentDigest(items) {
  const content = items
    .map(({ reviewer: _reviewer, ...fields }) => canonical(fields))
    .sort((a, b) => (String(a.itemKey) < String(b.itemKey) ? -1 : String(a.itemKey) > String(b.itemKey) ? 1 : 0));
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

function checkAttestation(bank, reviewed, errors) {
  if (!Object.hasOwn(bank, "attestation")) return;
  const at = "bank.attestation";
  const attestation = bank.attestation;
  if (!reviewed) errors.push(`${at}: only a reviewed bank carries an attestation`);
  if (!isRecord(attestation)) {
    errors.push(`${at}: must be an object`);
    return;
  }
  checkFields(attestation, ATTESTATION_FIELDS, at, errors);
  for (const field of ATTESTATION_FIELDS) {
    if (!Object.hasOwn(attestation, field)) errors.push(`${at}: missing field ${field}`);
  }
  if (!nonblank(attestation.reviewer)) errors.push(`${at}: reviewer must name who attested`);
  else {
    const problem = attestationProblem(attestation.reviewer);
    if (problem) errors.push(`${at}.reviewer: ${problem}`);
  }
  if (!Array.isArray(bank.items) || !bank.items.every(isRecord)) return;
  if (attestation.items !== bank.items.length) {
    errors.push(`${at}: covers ${attestation.items} items but the bank holds ${bank.items.length}`);
  }
  const digest = bankContentDigest(bank.items);
  if (attestation.contentSha256 !== digest) {
    errors.push(`${at}: item content changed after the attestation (attested sha256 ${attestation.contentSha256}, ` +
      `bank is ${digest}); remove the stale attestation or record a new one from the reviewer`);
  }
}

function checkMultipleChoice(item, location, errors) {
  if (!Array.isArray(item.choices) || item.choices.length !== CHOICE_IDS.size) {
    errors.push(`${location}: multiple choice requires four choices`);
    return;
  }

  const ids = new Set();
  const labels = new Set();
  for (const [index, choice] of item.choices.entries()) {
    const at = `${location}.choices[${index}]`;
    if (!isRecord(choice)) {
      errors.push(`${at}: must be an object`);
      continue;
    }
    checkFields(choice, ["id", "label"], at, errors);
    if (!CHOICE_IDS.has(choice.id) || ids.has(choice.id)) {
      errors.push(`${at}: choice ID must be one of a, b, c, d and occur once`);
    }
    ids.add(choice.id);
    checkText(choice.label, `${at}.label`, errors);
    if (nonblank(choice.label)) {
      // Case and internal whitespace can be meaningful in spelling and code.
      const label = choice.label.trim();
      if (labels.has(label)) errors.push(`${at}: duplicate choice label`);
      labels.add(label);
    }
  }
  if (!CHOICE_IDS.has(item.answerKey) || !ids.has(item.answerKey)) {
    errors.push(`${location}: answerKey must identify one of the choices`);
  }
}

function checkConstructed(response, location, errors) {
  if (!isRecord(response)) {
    errors.push(`${location}: response must be an object`);
    return;
  }
  checkFields(response, ["kind", "exemplar", "criteria"], location, errors);
  if (response.kind !== "constructed") errors.push(`${location}: kind must be constructed`);
  checkText(response.exemplar, `${location}.exemplar`, errors);
  if (!Array.isArray(response.criteria) || response.criteria.length === 0) {
    errors.push(`${location}: scoring criteria must be a nonempty array`);
    return;
  }

  const criteria = new Set();
  for (const [index, criterion] of response.criteria.entries()) {
    const at = `${location}.criteria[${index}]`;
    checkText(criterion, at, errors);
    if (nonblank(criterion)) {
      const key = comparableText(criterion);
      if (criteria.has(key)) errors.push(`${at}: duplicate scoring criterion`);
      criteria.add(key);
    }
  }
}

function completeK12Skill(skill) {
  return typeof skill.gradeBand === "string" && K12_GRADE.test(skill.gradeBand) &&
    nonblank(skill.subject) && nonblank(skill.subDomain) && nonblank(skill.label) && nonblank(skill.summary) &&
    Array.isArray(skill.universeRefs) && skill.universeRefs.length > 0 && skill.universeRefs.every(nonblank) &&
    Array.isArray(skill.evidenceStatements) && skill.evidenceStatements.length > 0 && skill.evidenceStatements.every(nonblank) &&
    (skill.entryPoint === true || (Array.isArray(skill.prerequisites) && skill.prerequisites.length > 0));
}

/** Validate one tranche without applying the separate production baseline floors. */
export function validateDraftBank(bank, catalogue) {
  const errors = [];
  if (!isRecord(bank)) return ["bank: must be an object"];
  checkFields(bank, BANK_FIELDS, "bank", errors);
  if (bank.bankId !== "assessment-bank-v3") errors.push("bank: bankId must be assessment-bank-v3");
  if (bank.version !== 3) errors.push("bank: version must be 3");
  if (!BANK_REVIEW_STATES.includes(bank.status)) errors.push("bank: status must be draft or reviewed");
  // Any status other than an exact "reviewed" gets the strict draft rules.
  const reviewed = bank.status === "reviewed";
  checkReview(bank, "bank", reviewed, errors);
  checkAttestation(bank, reviewed, errors);
  if (!Array.isArray(bank.items) || bank.items.length === 0) {
    return [...errors, "bank: items must be a nonempty array"];
  }

  const skills = Array.isArray(catalogue) ? catalogue : catalogue?.skills;
  if (!Array.isArray(skills)) return [...errors, "catalogue: skills must be an array"];
  const byId = new Map();
  for (const skill of skills) {
    if (!isRecord(skill) || !nonblank(skill.id)) {
      errors.push("catalogue: skill must have an ID");
      continue;
    }
    if (byId.has(skill.id)) errors.push(`catalogue: duplicate skill ID ${skill.id}`);
    byId.set(skill.id, skill);
  }

  const keys = new Set();
  const slots = new Set();
  for (const [index, item] of bank.items.entries()) {
    const at = `items[${index}]`;
    if (!isRecord(item)) {
      errors.push(`${at}: must be an object`);
      continue;
    }
    const location = nonblank(item.itemKey) ? `${at} (${item.itemKey})` : at;
    checkFields(item, ITEM_FIELDS, location, errors);
    checkReview(item, location, reviewed, errors);
    checkText(item.prompt, `${location}.prompt`, errors);

    const skill = byId.get(item.skillId);
    if (!skill || !completeK12Skill(skill)) {
      errors.push(`${location}: skillId must name a complete K–12 skill linked to the universe`);
    }
    if (skill && (item.subject !== skill.subject || item.gradeBand !== skill.gradeBand)) {
      errors.push(`${location}: subject and gradeBand must match the catalogue skill exactly`);
    }
    const evidenceIndex = item.evidenceStatement;
    const validIndex = Number.isInteger(evidenceIndex) && evidenceIndex >= 0 &&
      nonblank(skill?.evidenceStatements?.[evidenceIndex]);
    if (!validIndex) errors.push(`${location}: evidenceStatement must index a catalogue evidence statement`);
    if (!DIFFICULTIES.has(item.difficulty)) {
      errors.push(`${location}: difficulty must be easier, on_level or harder`);
    }
    if (skill && validIndex && DIFFICULTIES.has(item.difficulty)) {
      const slot = `k12.v3.${skill.id}.e${evidenceIndex}.${item.difficulty}`;
      if (item.itemKey !== slot) errors.push(`${location}: itemKey must be ${slot}`);
      if (slots.has(slot)) errors.push(`${location}: duplicate evidence slot ${slot}`);
      slots.add(slot);
    }
    if (nonblank(item.itemKey)) {
      if (keys.has(item.itemKey)) errors.push(`${location}: duplicate itemKey`);
      keys.add(item.itemKey);
    } else errors.push(`${location}: itemKey must be nonempty text`);

    const constructed = Object.hasOwn(item, "response");
    const multipleChoice = Object.hasOwn(item, "choices") || Object.hasOwn(item, "answerKey");
    if (constructed === multipleChoice) {
      errors.push(`${location}: use exactly one response format`);
    } else if (constructed) {
      checkConstructed(item.response, `${location}.response`, errors);
    } else {
      checkMultipleChoice(item, location, errors);
    }
  }
  return errors;
}

const scriptPath = realpathSync(fileURLToPath(import.meta.url));
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === scriptPath) {
  const root = resolve(dirname(scriptPath), "..", "..");
  const [
    bankPath,
    cataloguePath = join(root, "packages/skill-graphs/data/catalogue.generated.json"),
  ] = process.argv.slice(2);
  try {
    if (process.argv.length > 4) throw new Error("Usage: k12-3-validate-bank.mjs [bank-dir|bank.json] [catalogue.json]");
    // Default: the repository's shard directory. An explicit path may name a
    // shard directory or a single reassembled bank JSON (e.g. a fixture).
    const bank = bankPath === undefined
      ? readBankV3(root)
      : bankPath.endsWith(".json") ? JSON.parse(readFileSync(bankPath, "utf8")) : readBankV3Dir(bankPath);
    if (!bank) throw new Error("the v3 item bank (packages/item-bank/data/assessment-bank-v3/) is missing");
    const catalogue = JSON.parse(readFileSync(cataloguePath, "utf8"));
    const errors = validateDraftBank(bank, catalogue);
    if (errors.length > 0) {
      for (const error of errors.slice(0, 40)) console.error(error);
      if (errors.length > 40) console.error(`… and ${errors.length - 40} more`);
      process.exitCode = 1;
    } else {
      const attested = bank.attestation
        ? `; content attested by ${bank.attestation.reviewer} (sha256 ${bank.attestation.contentSha256})`
        : "";
      console.log(`✓ K12-3 ${bank.status} bank: ${bank.items.length} exact evidence slots${attested}`);
    }
  } catch (error) {
    console.error(`K12-3 bank: ${error.message}`);
    process.exitCode = 1;
  }
}
