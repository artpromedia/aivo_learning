/**
 * The K12-3 v3 item bank, stored as one manifest plus one shard per subject.
 *
 * The bank used to be a single 18 MB file
 * (packages/item-bank/data/assessment-bank-v3.json). That broke the release
 * gate's tracked-file ceiling (scripts/ci/check-no-large-weights.mjs, 5 MiB),
 * so it now lives in packages/item-bank/data/assessment-bank-v3/:
 *
 *   bank.json        { bankId, version, status, provenance, reviewer, [attestation,] subjects }
 *   <subject>.json   { bankId, subject, items }   (one per entry in `subjects`)
 *
 * Every reader goes through readBankV3(), which rebuilds the bank object the
 * validator and reports always took ({ bankId, version, status, provenance,
 * reviewer, items }), with items in manifest subject order. The layout is
 * closed: an unlisted file, a missing shard, a shard whose items belong to
 * another subject, or a re-added monolith throws instead of being read
 * partially.
 *
 * `attestation` is the one optional manifest field: a review attestation
 * bound to the digest of the item content it covers. It is carried through
 * unchanged; k12-3-validate-bank.mjs decides whether it is valid.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const BANK_V3_DIR = "packages/item-bank/data/assessment-bank-v3";
export const BANK_V3_LEGACY_FILE = "packages/item-bank/data/assessment-bank-v3.json";
export const BANK_V3_MANIFEST = "bank.json";

const MANIFEST_FIELDS = ["bankId", "version", "status", "provenance", "reviewer", "subjects"];
const MANIFEST_OPTIONAL_FIELDS = ["attestation"];
const SHARD_FIELDS = ["bankId", "subject", "items"];
const SUBJECT_NAME = /^[a-z][a-z0-9-]*$/;

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function exactFields(record, fields, where, optional = []) {
  if (!isRecord(record)) throw new Error(`${where}: must be a JSON object`);
  const keys = Object.keys(record);
  const extra = keys.filter((key) => !fields.includes(key) && !optional.includes(key));
  const missing = fields.filter((key) => !keys.includes(key));
  if (extra.length || missing.length) {
    throw new Error(`${where}: fields must be exactly ${fields.join(", ")}` +
      `${extra.length ? ` (unexpected ${extra.join(", ")})` : ""}${missing.length ? ` (missing ${missing.join(", ")})` : ""}`);
  }
}

/** True when the repository at `root` carries the v3 bank (shard directory). */
export function bankV3Exists(root) {
  return existsSync(join(root, BANK_V3_DIR));
}

/**
 * Read the shard directory under `root` and return the reassembled bank, or
 * null when there is no v3 bank. Throws on any layout defect.
 */
export function readBankV3(root) {
  if (existsSync(join(root, BANK_V3_LEGACY_FILE))) {
    throw new Error(`${BANK_V3_LEGACY_FILE} must not exist: the v3 bank lives in ${BANK_V3_DIR}/ (one file per subject)`);
  }
  if (!bankV3Exists(root)) return null;
  return readBankV3Dir(join(root, BANK_V3_DIR));
}

/** Reassemble a bank from a shard directory. Throws on any layout defect. */
export function readBankV3Dir(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, BANK_V3_MANIFEST), "utf8"));
  exactFields(manifest, MANIFEST_FIELDS, `${BANK_V3_DIR}/${BANK_V3_MANIFEST}`, MANIFEST_OPTIONAL_FIELDS);
  const { subjects } = manifest;
  if (!Array.isArray(subjects) || subjects.length === 0 || !subjects.every((s) => typeof s === "string" && SUBJECT_NAME.test(s))) {
    throw new Error(`${BANK_V3_DIR}/${BANK_V3_MANIFEST}: subjects must be a nonempty list of lowercase subject names`);
  }
  const sorted = [...new Set(subjects)].sort();
  if (sorted.length !== subjects.length || sorted.some((s, i) => s !== subjects[i])) {
    throw new Error(`${BANK_V3_DIR}/${BANK_V3_MANIFEST}: subjects must be unique and sorted`);
  }

  const expected = new Set([BANK_V3_MANIFEST, ...subjects.map((s) => `${s}.json`)]);
  const present = readdirSync(dir).sort();
  const unlisted = present.filter((name) => !expected.has(name));
  if (unlisted.length) throw new Error(`${BANK_V3_DIR}: unlisted file(s) ${unlisted.join(", ")}`);
  const absent = [...expected].filter((name) => !present.includes(name));
  if (absent.length) throw new Error(`${BANK_V3_DIR}: missing shard(s) ${absent.join(", ")}`);

  const items = [];
  for (const subject of subjects) {
    const where = `${BANK_V3_DIR}/${subject}.json`;
    const shard = JSON.parse(readFileSync(join(dir, `${subject}.json`), "utf8"));
    exactFields(shard, SHARD_FIELDS, where);
    if (shard.bankId !== manifest.bankId) throw new Error(`${where}: bankId must be ${manifest.bankId}`);
    if (shard.subject !== subject) throw new Error(`${where}: subject must be ${subject}`);
    if (!Array.isArray(shard.items) || shard.items.length === 0) throw new Error(`${where}: items must be a nonempty array`);
    for (const [index, item] of shard.items.entries()) {
      if (!isRecord(item) || item.subject !== subject) {
        throw new Error(`${where}: items[${index}] belongs to subject ${isRecord(item) ? item.subject : "?"}, not ${subject}`);
      }
      items.push(item);
    }
  }

  const { subjects: _subjects, ...bankFields } = manifest;
  return { ...bankFields, items };
}

/** Serialize a bank into its shard files: { relativePath: body }. Deterministic. */
export function bankV3Files(bank) {
  const { items, ...bankFields } = bank;
  const bySubject = new Map();
  for (const item of items) {
    if (!isRecord(item) || typeof item.subject !== "string" || !SUBJECT_NAME.test(item.subject)) {
      throw new Error(`bank item ${isRecord(item) ? item.itemKey : "?"}: subject must be a lowercase subject name`);
    }
    if (!bySubject.has(item.subject)) bySubject.set(item.subject, []);
    bySubject.get(item.subject).push(item);
  }
  const subjects = [...bySubject.keys()].sort();
  const body = (value) => `${JSON.stringify(value, null, 2)}\n`;
  const files = { [BANK_V3_MANIFEST]: body({ ...bankFields, subjects }) };
  for (const subject of subjects) {
    files[`${subject}.json`] = body({ bankId: bank.bankId, subject, items: bySubject.get(subject) });
  }
  return files;
}

/** Write a bank as its shard directory under `root`, replacing what was there. */
export function writeBankV3(root, bank) {
  const dir = join(root, BANK_V3_DIR);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries(bankV3Files(bank))) writeFileSync(join(dir, name), body);
}
