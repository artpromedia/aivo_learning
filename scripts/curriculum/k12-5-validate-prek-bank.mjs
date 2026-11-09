#!/usr/bin/env node
/**
 * Validate the K12-5 PreK OBSERVATION bank (packages/item-bank/data/assessment-bank-prek/).
 *
 * PreK evidence is not a quiz. The v3 K-12 bank (k12-3-validate-bank.mjs)
 * is K-12 by contract — its items are keyed answers or constructed
 * responses against complete K-12 skills. PreK skills instead carry
 * observation protocols: an adult-run setup with a cue, what the learner
 * does, and how the response is recorded on the PreK observation ladder
 * (independent / prompted / partner-assisted / not observed). This bank
 * holds exactly one protocol per PreK evidence statement per difficulty
 * slot (easier / on_level / harder), where difficulty means the size of the
 * set, the strength of the contrast or the familiarity of the materials —
 * never speed.
 *
 * Layout mirrors the v3 bank: bank.json manifest + one <subject>.json shard.
 * Gates (all hard failures):
 *   - manifest and shard fields exact; subjects unique and sorted; every
 *     listed shard present, no unlisted files;
 *   - each item names a PRE_K catalogue skill with universeRefs and
 *     evidence statements, matching subject, and indexes a real statement;
 *   - itemKey is exactly prek.obs.<skillId>.e<index>.<difficulty>; slots unique;
 *   - response.kind is "observation" with an exemplar and ≥ 2 criteria, one
 *     of which names the independent criterion and one the prompted cue;
 *     the shared ladder is referenced, never re-declared per item;
 *   - no placeholder text; provenance ai_drafted; reviewer names a record.
 *
 *   node scripts/curriculum/k12-5-validate-prek-bank.mjs
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PLACEHOLDER_RE } from "./k12-quality-check.mjs";

export const PREK_BANK_DIR = "packages/item-bank/data/assessment-bank-prek";
const MANIFEST_FIELDS = ["bankId", "version", "status", "provenance", "reviewer", "ladder", "subjects"];
const SHARD_FIELDS = ["bankId", "subject", "items"];
const ITEM_FIELDS = ["itemKey", "skillId", "evidenceStatement", "difficulty", "gradeBand", "subject", "provenance", "reviewer", "prompt", "response"];
const RESPONSE_FIELDS = ["kind", "exemplar", "criteria"];
const DIFFICULTIES = ["easier", "on_level", "harder"];
export const LADDER = ["independent", "prompted", "partner_assisted", "not_observed"];

const isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonblank = (v) => typeof v === "string" && v.trim().length > 0;

function exactFields(record, fields, where, errors) {
  if (!isRecord(record)) { errors.push(`${where}: must be an object`); return false; }
  const keys = Object.keys(record);
  for (const k of keys) if (!fields.includes(k)) errors.push(`${where}: unexpected field ${k}`);
  for (const k of fields) if (!keys.includes(k)) errors.push(`${where}: missing field ${k}`);
  return true;
}
function checkText(value, where, errors) {
  if (!nonblank(value)) errors.push(`${where}: must be nonempty text`);
  else if (PLACEHOLDER_RE.test(value)) errors.push(`${where}: placeholder text`);
}

export function readPreKBank(root) {
  const dir = join(root, PREK_BANK_DIR);
  if (!existsSync(dir)) return null;
  const manifest = JSON.parse(readFileSync(join(dir, "bank.json"), "utf8"));
  const items = [];
  for (const subject of manifest.subjects ?? []) {
    const shard = JSON.parse(readFileSync(join(dir, `${subject}.json`), "utf8"));
    for (const item of shard.items ?? []) items.push(item);
  }
  return { ...manifest, items };
}

export function validatePreKBank(root, catalogue) {
  const errors = [];
  const dir = join(root, PREK_BANK_DIR);
  if (!existsSync(dir)) return [`${PREK_BANK_DIR}: missing`];
  const manifestPath = join(dir, "bank.json");
  if (!existsSync(manifestPath)) return [`${PREK_BANK_DIR}/bank.json: missing`];
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (!exactFields(manifest, MANIFEST_FIELDS, "bank.json", errors)) return errors;
  if (manifest.bankId !== "assessment-bank-prek") errors.push("bank.json: bankId must be assessment-bank-prek");
  if (manifest.version !== 1) errors.push("bank.json: version must be 1");
  if (manifest.status !== "reviewed" && manifest.status !== "draft") errors.push("bank.json: status must be draft or reviewed");
  if (manifest.provenance !== "ai_drafted") errors.push("bank.json: provenance must be ai_drafted");
  if (manifest.status === "reviewed" ? !nonblank(manifest.reviewer) : manifest.reviewer !== null) errors.push("bank.json: reviewer must name the review record in a reviewed bank (null while draft)");
  if (!Array.isArray(manifest.ladder) || manifest.ladder.join("|") !== LADDER.join("|")) errors.push(`bank.json: ladder must be exactly ${LADDER.join(", ")}`);
  const subjects = manifest.subjects;
  if (!Array.isArray(subjects) || !subjects.length || [...subjects].sort().join("|") !== subjects.join("|") || new Set(subjects).size !== subjects.length) {
    errors.push("bank.json: subjects must be a nonempty, unique, sorted list");
    return errors;
  }
  const expected = new Set(["bank.json", ...subjects.map((s) => `${s}.json`)]);
  for (const name of readdirSync(dir)) if (!expected.has(name)) errors.push(`${PREK_BANK_DIR}: unlisted file ${name}`);

  const skills = catalogue.skills ?? catalogue;
  const byId = new Map(skills.map((s) => [s.id, s]));
  const slots = new Set();
  for (const subject of subjects) {
    const shardPath = join(dir, `${subject}.json`);
    if (!existsSync(shardPath)) { errors.push(`${PREK_BANK_DIR}: missing shard ${subject}.json`); continue; }
    const shard = JSON.parse(readFileSync(shardPath, "utf8"));
    if (!exactFields(shard, SHARD_FIELDS, `${subject}.json`, errors)) continue;
    if (shard.bankId !== manifest.bankId) errors.push(`${subject}.json: bankId mismatch`);
    if (shard.subject !== subject) errors.push(`${subject}.json: subject mismatch`);
    if (!Array.isArray(shard.items) || !shard.items.length) { errors.push(`${subject}.json: items must be a nonempty array`); continue; }
    for (const [index, item] of shard.items.entries()) {
      const at = `${subject}.json items[${index}]${nonblank(item?.itemKey) ? ` (${item.itemKey})` : ""}`;
      if (!exactFields(item, ITEM_FIELDS, at, errors)) continue;
      if (item.provenance !== "ai_drafted") errors.push(`${at}: provenance must be ai_drafted`);
      if (manifest.status === "reviewed" ? !nonblank(item.reviewer) : item.reviewer !== null) errors.push(`${at}: reviewer must match the bank's review state`);
      checkText(item.prompt, `${at}.prompt`, errors);
      const skill = byId.get(item.skillId);
      if (!skill || skill.gradeBand !== "PRE_K" || !(skill.universeRefs?.length) || !(skill.evidenceStatements?.length)) {
        errors.push(`${at}: skillId must name a PRE_K catalogue skill with universeRefs and evidence statements`);
      }
      if (skill && (item.subject !== skill.subject || item.gradeBand !== "PRE_K")) errors.push(`${at}: subject must match the catalogue skill and gradeBand must be PRE_K`);
      const idx = item.evidenceStatement;
      const validIdx = Number.isInteger(idx) && idx >= 0 && nonblank(skill?.evidenceStatements?.[idx]);
      if (!validIdx) errors.push(`${at}: evidenceStatement must index a catalogue evidence statement`);
      if (!DIFFICULTIES.includes(item.difficulty)) errors.push(`${at}: difficulty must be easier, on_level or harder`);
      if (skill && validIdx && DIFFICULTIES.includes(item.difficulty)) {
        const slot = `prek.obs.${skill.id}.e${idx}.${item.difficulty}`;
        if (item.itemKey !== slot) errors.push(`${at}: itemKey must be ${slot}`);
        if (slots.has(slot)) errors.push(`${at}: duplicate slot ${slot}`);
        slots.add(slot);
      }
      const r = item.response;
      if (exactFields(r, RESPONSE_FIELDS, `${at}.response`, errors)) {
        if (r.kind !== "observation") errors.push(`${at}.response: kind must be observation`);
        checkText(r.exemplar, `${at}.response.exemplar`, errors);
        if (!Array.isArray(r.criteria) || r.criteria.length < 2) errors.push(`${at}.response: at least two criteria`);
        else {
          for (const [ci, c] of r.criteria.entries()) checkText(c, `${at}.response.criteria[${ci}]`, errors);
          if (!r.criteria.some((c) => /independent/i.test(c))) errors.push(`${at}.response: a criterion must name the independent criterion`);
          if (!r.criteria.some((c) => /prompted|prompt/i.test(c))) errors.push(`${at}.response: a criterion must name the permitted prompt`);
          if (r.criteria.some((c) => /\b(within|in) \d+ seconds|as fast as|how fast|timer|beat the clock/i.test(c))) errors.push(`${at}.response: no speed criterion`);
        }
      }
    }
  }
  return errors;
}

const scriptPath = realpathSync(fileURLToPath(import.meta.url));
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === scriptPath) {
  const root = resolve(dirname(scriptPath), "..", "..");
  const catalogue = JSON.parse(readFileSync(join(root, "packages/skill-graphs/data/catalogue.generated.json"), "utf8"));
  const errors = validatePreKBank(root, catalogue);
  if (errors.length) {
    for (const e of errors.slice(0, 40)) console.error(e);
    if (errors.length > 40) console.error(`… and ${errors.length - 40} more`);
    process.exitCode = 1;
  } else {
    const bank = readPreKBank(root);
    console.log(`✓ K12-5 PreK observation bank (${bank.status}): ${bank.items.length} protocols across ${bank.subjects.length} subjects`);
  }
}
