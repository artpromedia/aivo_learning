/**
 * The v3 assessment-bank PROVISIONAL & FIELD CALIBRATION ARTIFACT — the pure
 * rules shared by:
 *
 *   scripts/curriculum/k12-7-v3-calibration.mjs   (generator, --check, --report)
 *   packages/db/scripts/lib/assessment-bank-v3-handoff.mjs
 *   packages/db/scripts/import-assessment-bank.ts (--v3-handoff import path)
 *
 * WHY THIS EXISTS (K12-7; open item A3):
 *   The v3 authoring bank (`packages/item-bank/data/assessment-bank-v3/`,
 *   18,810 items) carries no IRT parameters (`k12-3-validate-bank.mjs` forbids
 *   modifying the authored item files with unreviewed `irt` fields), and zero
 *   v3 items have been served so no learner response data exists yet.
 *
 *   To make provisional parameters traceable without fabricating field data or
 *   editing the bank shards, provisional IRT parameters are stored in a
 *   versioned artifact directory (`packages/item-bank/data/assessment-bank-v3-calibration/`),
 *   bound to every item's exact `contentSha256` (`itemContentSha256`).
 *
 * PROVISIONAL METHOD (`authored_provisional`):
 *   Exact transcription of `assessment-bank-v2.json`'s documented ladder for
 *   3-slot difficulty cells (`easier`, `on_level`, `harder`):
 *     - gradeOrdinal: "K" -> 0, "1".."12" -> 1..12
 *     - baseB = (gradeOrdinal - 4) * 0.55
 *     - offsetB: easier = -0.30, on_level = 0, harder = +0.30
 *     - b = round2(baseB + offsetB)
 *     - a: easier = 1.0, on_level = 1.1, harder = 1.2
 *     - c: 0.2 for multiple_choice (4-choice authored MC, matching all 309
 *          provisional v2 items), 0 for constructed response
 *     - calibrationSampleSize: 0
 *
 * Any bank content change invalidates the entry's hash until regenerated, and
 * any tampered parameter, sample size, or shard digest fails validation.
 *
 * Pure: no IO. Callers read the files and pass their text in.
 */
import { createHash } from "node:crypto";

import { bankContentDigest } from "../../../../scripts/curriculum/k12-3-validate-bank.mjs";

export const CALIBRATION_SCHEMA = "aivo.assessment-bank-v3.calibration/1";
export const CALIBRATION_REPORT_SCHEMA = "aivo.assessment-bank-v3.calibration.report/1";
export const CALIBRATION_BANK_ID = "assessment-bank-v3";
export const CALIBRATION_DIR = "packages/item-bank/data/assessment-bank-v3-calibration";
export const CALIBRATION_INDEX_FILE = "calibration.json";
export const MIN_CALIBRATION_SAMPLE_SIZE = 30;

export const PROVISIONAL_METHOD = "authored_provisional";
export const FIELD_CALIBRATED_METHODS = Object.freeze(["field_calibrated_2pl", "field_calibrated_3pl"]);

export const V2_PROVISIONAL_SPEC = Object.freeze({
  sourceBank: "packages/item-bank/data/assessment-bank-v2.json",
  method: PROVISIONAL_METHOD,
  baseGradeOrdinal: 4,
  gradeSlope: 0.55,
  difficultyOffsets: Object.freeze({ easier: -0.3, on_level: 0, harder: 0.3 }),
  discriminationByDifficulty: Object.freeze({ easier: 1.0, on_level: 1.1, harder: 1.2 }),
  mcGuessing: 0.2,
  constructedGuessing: 0,
  formula:
    "b = round2((gradeOrdinal - 4) * 0.55 + offset); " +
    "a = {easier: 1.0, on_level: 1.1, harder: 1.2}[difficulty]; " +
    "c = responseKind === 'multiple_choice' ? 0.2 : 0",
});

const INDEX_FIELDS = Object.freeze([
  "schema", "bankId", "bankContentSha256", "methodSpec", "shards", "totals",
]);
const SHARD_FIELDS = Object.freeze(["schema", "bankId", "subject", "entries"]);
const ENTRY_FIELDS = Object.freeze([
  "itemKey", "contentSha256", "subject", "gradeBand", "difficulty", "responseKind",
  "calibrationMethod", "calibrationSampleSize", "irt", "inputs", "fieldCalibration",
]);
const INPUT_FIELDS = Object.freeze(["gradeOrdinal", "difficultySlot", "choiceCount", "formula"]);

const SHA256_HEX = /^[0-9a-f]{64}$/;
const PROBLEM_CAP = 40;

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonblank = (value) => typeof value === "string" && value.trim().length > 0;
const byCodepoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sha256Hex = (text) => createHash("sha256").update(text).digest("hex");
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const body = (value) => `${JSON.stringify(value, null, 2)}\n`;
const shardBody = ({ schema, bankId, subject, entries }) =>
  `{\n  "schema": ${JSON.stringify(schema)},\n  "bankId": ${JSON.stringify(bankId)},\n  "subject": ${JSON.stringify(subject)},\n  "entries": [\n` +
  `${entries.map((entry) => `    ${JSON.stringify(entry)}`).join(",\n")}\n  ]\n}\n`;

function withUnixNewlines(files) {
  return Object.fromEntries(Object.entries(files ?? {}).map(([name, text]) => [name, String(text).replace(/\r\n/g, "\n")]));
}

export function itemContentSha256ForCalibration(item) {
  if (!isRecord(item)) throw new Error("itemContentSha256ForCalibration: item must be an object");
  return bankContentDigest([item]);
}

export function responseKindOfItem(item) {
  return Object.hasOwn(item, "response") ? "constructed" : "multiple_choice";
}

export function gradeOrdinalOf(gradeBand) {
  if (gradeBand === "K") return 0;
  if (typeof gradeBand === "string" && /^(?:[1-9]|1[0-2])$/.test(gradeBand)) return Number(gradeBand);
  return null;
}

/**
 * Deterministic provisional IRT parameters for a single v3 bank item, derived
 * strictly from `gradeBand`, `difficulty`, and `responseKind` using v2's
 * documented `authored_provisional` ladder.
 */
export function provisionalIrtForItem(item) {
  if (!isRecord(item)) throw new Error("provisionalIrtForItem: item must be an object");
  const gradeOrdinal = gradeOrdinalOf(item.gradeBand);
  if (gradeOrdinal === null) {
    throw new Error(`${item.itemKey ?? "?"}: unsupported gradeBand ${JSON.stringify(item.gradeBand ?? null)}`);
  }
  const slot = item.difficulty;
  if (!Object.hasOwn(V2_PROVISIONAL_SPEC.difficultyOffsets, slot)) {
    throw new Error(`${item.itemKey ?? "?"}: unsupported difficulty ${JSON.stringify(slot ?? null)}`);
  }
  const responseKind = responseKindOfItem(item);
  const offset = V2_PROVISIONAL_SPEC.difficultyOffsets[slot];
  const a = V2_PROVISIONAL_SPEC.discriminationByDifficulty[slot];
  const b = Math.round(((gradeOrdinal - V2_PROVISIONAL_SPEC.baseGradeOrdinal) * V2_PROVISIONAL_SPEC.gradeSlope + offset) * 100) / 100;
  const choiceCount = responseKind === "multiple_choice" && Array.isArray(item.choices) ? item.choices.length : 0;
  const c = responseKind === "multiple_choice" ? V2_PROVISIONAL_SPEC.mcGuessing : V2_PROVISIONAL_SPEC.constructedGuessing;
  return {
    calibrationMethod: PROVISIONAL_METHOD,
    calibrationSampleSize: 0,
    irt: { a, b, c },
    inputs: {
      gradeOrdinal,
      difficultySlot: slot,
      choiceCount,
      formula: V2_PROVISIONAL_SPEC.formula,
    },
    fieldCalibration: null,
  };
}

function buildEntry(item, previousEntry = null) {
  const contentSha256 = itemContentSha256ForCalibration(item);
  const responseKind = responseKindOfItem(item);
  // Field calibration carries forward ONLY when the exact item content hash matches
  // and sample size satisfies MIN_CALIBRATION_SAMPLE_SIZE.
  if (
    previousEntry &&
    previousEntry.contentSha256 === contentSha256 &&
    FIELD_CALIBRATED_METHODS.includes(previousEntry.calibrationMethod) &&
    Number.isInteger(previousEntry.calibrationSampleSize) &&
    previousEntry.calibrationSampleSize >= MIN_CALIBRATION_SAMPLE_SIZE &&
    isRecord(previousEntry.fieldCalibration)
  ) {
    const provisional = provisionalIrtForItem(item);
    return {
      itemKey: item.itemKey,
      contentSha256,
      subject: item.subject,
      gradeBand: item.gradeBand,
      difficulty: item.difficulty,
      responseKind,
      calibrationMethod: previousEntry.calibrationMethod,
      calibrationSampleSize: previousEntry.calibrationSampleSize,
      irt: clone(previousEntry.irt),
      inputs: provisional.inputs,
      fieldCalibration: clone(previousEntry.fieldCalibration),
    };
  }
  const provisional = provisionalIrtForItem(item);
  return {
    itemKey: item.itemKey,
    contentSha256,
    subject: item.subject,
    gradeBand: item.gradeBand,
    difficulty: item.difficulty,
    responseKind,
    calibrationMethod: provisional.calibrationMethod,
    calibrationSampleSize: provisional.calibrationSampleSize,
    irt: provisional.irt,
    inputs: provisional.inputs,
    fieldCalibration: null,
  };
}

function summarizeCalibrationEntries(entries) {
  const byCalibrationMethod = {};
  const byResponseKind = { constructed: 0, multiple_choice: 0 };
  let provisionallyCalibrated = 0;
  let fieldCalibrated = 0;
  let zeroSample = 0;
  for (const entry of entries) {
    byCalibrationMethod[entry.calibrationMethod] = (byCalibrationMethod[entry.calibrationMethod] ?? 0) + 1;
    if (Object.hasOwn(byResponseKind, entry.responseKind)) byResponseKind[entry.responseKind] += 1;
    if (entry.calibrationMethod === PROVISIONAL_METHOD) provisionallyCalibrated += 1;
    else if (FIELD_CALIBRATED_METHODS.includes(entry.calibrationMethod)) fieldCalibrated += 1;
    if (entry.calibrationSampleSize === 0) zeroSample += 1;
  }
  const orderedMethods = Object.fromEntries(
    Object.keys(byCalibrationMethod).sort(byCodepoint).map((k) => [k, byCalibrationMethod[k]]),
  );
  return {
    items: entries.length,
    provisionallyCalibrated,
    fieldCalibrated,
    zeroSample,
    byCalibrationMethod: orderedMethods,
    byResponseKind,
  };
}

/**
 * Build the complete sharded calibration artifact from `bank`.
 */
export function buildCalibrationArtifact({ bank, previous = null }) {
  if (!isRecord(bank) || !Array.isArray(bank.items)) {
    throw new Error("buildCalibrationArtifact: bank must carry an items array");
  }
  const previousEntries = previous?.entries ?? new Map();
  const bySubject = new Map();
  for (const item of bank.items) {
    const entry = buildEntry(item, previousEntries.get(item.itemKey) ?? null);
    if (!bySubject.has(item.subject)) bySubject.set(item.subject, []);
    bySubject.get(item.subject).push(entry);
  }
  const subjects = [...bySubject.keys()].sort(byCodepoint);
  const files = {};
  const shards = [];
  const all = [];
  for (const subject of subjects) {
    const entries = bySubject.get(subject).sort((a, b) => byCodepoint(a.itemKey, b.itemKey));
    const file = `${subject}.json`;
    files[file] = shardBody({ schema: CALIBRATION_SCHEMA, bankId: bank.bankId, subject, entries });
    shards.push({
      subject,
      file,
      sha256: sha256Hex(files[file]),
      ...summarizeCalibrationEntries(entries),
    });
    all.push(...entries);
  }
  const index = {
    schema: CALIBRATION_SCHEMA,
    bankId: bank.bankId,
    bankContentSha256: bankContentDigest(bank.items),
    methodSpec: clone(V2_PROVISIONAL_SPEC),
    shards,
    totals: summarizeCalibrationEntries(all),
  };
  files[CALIBRATION_INDEX_FILE] = body(index);
  return { files, index, entries: all };
}

/**
 * Parse calibration artifact file texts (`{ "<name>": "<text>" }`).
 */
export function parseCalibrationFiles(rawFiles) {
  const files = withUnixNewlines(rawFiles);
  const problems = [];
  const unreadable = [];
  const lost = (problem) => {
    problems.push(problem);
    unreadable.push(problem);
  };
  const names = Object.keys(files ?? {});
  const none = (problem) => ({ artifact: null, problems: [problem], unreadable: [problem] });
  if (!names.includes(CALIBRATION_INDEX_FILE)) return none(`${CALIBRATION_INDEX_FILE}: missing`);
  let index;
  try {
    index = JSON.parse(files[CALIBRATION_INDEX_FILE]);
  } catch (error) {
    return none(`${CALIBRATION_INDEX_FILE}: not JSON (${error.message})`);
  }
  if (!isRecord(index)) return none(`${CALIBRATION_INDEX_FILE}: must be a JSON object`);
  for (const key of Object.keys(index)) {
    if (!INDEX_FIELDS.includes(key)) problems.push(`${CALIBRATION_INDEX_FILE}: unexpected field ${key}`);
  }
  for (const key of INDEX_FIELDS) {
    if (!Object.hasOwn(index, key)) problems.push(`${CALIBRATION_INDEX_FILE}: missing field ${key}`);
  }
  if (index.schema !== CALIBRATION_SCHEMA) problems.push(`${CALIBRATION_INDEX_FILE}: schema must be ${CALIBRATION_SCHEMA}`);

  const listed = Array.isArray(index.shards) ? index.shards.filter(isRecord) : [];
  if (!Array.isArray(index.shards)) lost(`${CALIBRATION_INDEX_FILE}: shards must be an array`);
  const expected = new Set([CALIBRATION_INDEX_FILE, ...listed.map((shard) => shard.file)]);
  for (const name of names.sort(byCodepoint)) {
    if (!expected.has(name)) problems.push(`${name}: unlisted file in the calibration directory`);
  }

  const entries = new Map();
  const subjectOf = new Map();
  for (const shard of listed) {
    const where = String(shard.file);
    if (!nonblank(shard.subject) || shard.file !== `${shard.subject}.json`) {
      lost(`${CALIBRATION_INDEX_FILE}: shard ${JSON.stringify(shard.subject ?? null)} must name the file <subject>.json`);
      continue;
    }
    if (!Object.hasOwn(files, where)) {
      lost(`${where}: missing shard`);
      continue;
    }
    const digest = sha256Hex(files[where]);
    if (digest !== shard.sha256) {
      problems.push(`${where}: sha256 is ${digest}, but ${CALIBRATION_INDEX_FILE} records ${shard.sha256} — the shard was edited after calibration.json was written`);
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
    if (parsed.schema !== CALIBRATION_SCHEMA) problems.push(`${where}: schema must be ${CALIBRATION_SCHEMA}`);
    if (parsed.bankId !== index.bankId) problems.push(`${where}: bankId must be ${index.bankId}`);
    if (parsed.subject !== shard.subject) problems.push(`${where}: subject must be ${shard.subject}`);
    for (const [position, entry] of parsed.entries.entries()) {
      if (!isRecord(entry) || !nonblank(entry.itemKey)) {
        lost(`${where}: entries[${position}] must be an object with an itemKey`);
        continue;
      }
      if (entries.has(entry.itemKey)) {
        lost(`${entry.itemKey}: duplicate calibration entry (${subjectOf.get(entry.itemKey)}.json and ${where})`);
        continue;
      }
      entries.set(entry.itemKey, entry);
      subjectOf.set(entry.itemKey, shard.subject);
    }
  }
  return { artifact: { index, entries, subjectOf }, problems, unreadable };
}

function fieldCalibrationRecordProblems(record) {
  if (!isRecord(record)) return ["fieldCalibration must be an object for field_calibrated items"];
  const probs = [];
  if (!nonblank(record.runId)) probs.push("fieldCalibration.runId must be nonblank");
  if (!nonblank(record.calibratedAt)) probs.push("fieldCalibration.calibratedAt must be nonblank");
  if (!Number.isFinite(record.seB) || record.seB < 0) probs.push("fieldCalibration.seB must be finite >= 0");
  if (record.seA !== null && (!Number.isFinite(record.seA) || record.seA < 0)) probs.push("fieldCalibration.seA must be finite >= 0 or null");
  if (!Number.isFinite(record.infit) || record.infit <= 0) probs.push("fieldCalibration.infit must be finite > 0");
  if (!Number.isFinite(record.outfit) || record.outfit <= 0) probs.push("fieldCalibration.outfit must be finite > 0");
  return probs;
}

/**
 * Validate a calibration artifact directory against a v3 bank.
 * Verifies hashes, IRT formulas/inputs, sample sizes, and exact byte-level
 * sync against recomputation.
 */
export function validateCalibrationArtifact({ files: rawFiles, bank }) {
  const files = withUnixNewlines(rawFiles);
  const { artifact, problems } = parseCalibrationFiles(files);
  if (!isRecord(bank) || !Array.isArray(bank.items)) {
    return { problems: ["bank: must carry an items array"], artifact: null, byItemKey: new Map(), report: null };
  }
  if (!artifact) {
    return { problems, artifact: null, byItemKey: new Map(), report: null };
  }
  const { index } = artifact;
  if (bank.bankId !== CALIBRATION_BANK_ID) {
    problems.push(`bank: bankId must be ${CALIBRATION_BANK_ID} (got ${JSON.stringify(bank.bankId ?? null)})`);
  }
  if (index.bankId !== bank.bankId) problems.push(`${CALIBRATION_INDEX_FILE}: bankId must be ${bank.bankId}`);

  const liveDigest = bankContentDigest(bank.items);
  if (index.bankContentSha256 !== liveDigest) {
    problems.push(
      `${CALIBRATION_INDEX_FILE}: generated against bank content ${index.bankContentSha256 ?? "(none)"}, but the bank is ${liveDigest}`,
    );
  }
  if (!sameJson(index.methodSpec, V2_PROVISIONAL_SPEC)) {
    problems.push(`${CALIBRATION_INDEX_FILE}: methodSpec does not match V2_PROVISIONAL_SPEC`);
  }

  const itemsByKey = new Map();
  for (const item of bank.items) itemsByKey.set(item.itemKey, item);
  for (const item of bank.items) {
    if (!artifact.entries.has(item.itemKey)) problems.push(`${item.itemKey}: bank item has no calibration entry`);
    else if (artifact.subjectOf.get(item.itemKey) !== item.subject) {
      problems.push(`${item.itemKey}: calibration entry is in ${artifact.subjectOf.get(item.itemKey)}.json, but item subject is ${item.subject}`);
    }
  }
  for (const itemKey of artifact.entries.keys()) {
    if (!itemsByKey.has(itemKey)) problems.push(`${itemKey}: calibration entry names an item the bank does not hold`);
  }

  const verifiedByKey = new Map();
  for (const [itemKey, entry] of artifact.entries) {
    const item = itemsByKey.get(itemKey);
    if (!item) continue;
    const say = (p) => problems.push(`${itemKey}: ${p}`);
    for (const key of Object.keys(entry)) if (!ENTRY_FIELDS.includes(key)) say(`unexpected field ${key}`);
    for (const key of ENTRY_FIELDS) if (!Object.hasOwn(entry, key)) say(`missing field ${key}`);

    const liveHash = itemContentSha256ForCalibration(item);
    if (!SHA256_HEX.test(String(entry.contentSha256)) || entry.contentSha256 !== liveHash) {
      say(`content hash mismatch — calibration names ${entry.contentSha256 ?? "(none)"}, bank item is ${liveHash}`);
    }
    if (entry.subject !== item.subject) say(`subject is ${JSON.stringify(entry.subject)}, expected ${JSON.stringify(item.subject)}`);
    if (entry.gradeBand !== item.gradeBand) say(`gradeBand is ${JSON.stringify(entry.gradeBand)}, expected ${JSON.stringify(item.gradeBand)}`);
    if (entry.difficulty !== item.difficulty) say(`difficulty is ${JSON.stringify(entry.difficulty)}, expected ${JSON.stringify(item.difficulty)}`);
    const expectedResponseKind = responseKindOfItem(item);
    if (entry.responseKind !== expectedResponseKind) say(`responseKind is ${JSON.stringify(entry.responseKind)}, expected ${expectedResponseKind}`);

    const expectedProvisional = provisionalIrtForItem(item);
    if (!isRecord(entry.inputs)) {
      say("inputs must be an object");
    } else {
      for (const key of Object.keys(entry.inputs)) if (!INPUT_FIELDS.includes(key)) say(`inputs: unexpected field ${key}`);
      if (!sameJson(entry.inputs, expectedProvisional.inputs)) {
        say(`inputs do not match item properties (${JSON.stringify(entry.inputs)} vs ${JSON.stringify(expectedProvisional.inputs)})`);
      }
    }

    if (!isRecord(entry.irt) || !Number.isFinite(entry.irt.a) || !Number.isFinite(entry.irt.b) || !Number.isFinite(entry.irt.c)) {
      say("irt must have finite numeric a, b, c");
    } else if (entry.irt.a <= 0) {
      say(`irt.a must be positive (got ${entry.irt.a})`);
    } else if (entry.irt.c < 0 || entry.irt.c >= 1) {
      say(`irt.c must be in [0, 1) (got ${entry.irt.c})`);
    }

    if (entry.calibrationMethod === PROVISIONAL_METHOD) {
      if (entry.calibrationSampleSize !== 0) {
        say(`${PROVISIONAL_METHOD} must record calibrationSampleSize 0 (got ${JSON.stringify(entry.calibrationSampleSize)})`);
      }
      if (!sameJson(entry.irt, expectedProvisional.irt)) {
        say(`provisional irt ${JSON.stringify(entry.irt)} differs from v2 ladder ${JSON.stringify(expectedProvisional.irt)}`);
      }
      if (entry.fieldCalibration !== null) {
        say("fieldCalibration must be null for authored_provisional");
      }
    } else if (FIELD_CALIBRATED_METHODS.includes(entry.calibrationMethod)) {
      if (!Number.isInteger(entry.calibrationSampleSize) || entry.calibrationSampleSize < MIN_CALIBRATION_SAMPLE_SIZE) {
        say(`${entry.calibrationMethod} requires integer calibrationSampleSize >= ${MIN_CALIBRATION_SAMPLE_SIZE}`);
      }
      for (const prob of fieldCalibrationRecordProblems(entry.fieldCalibration)) say(prob);
    } else {
      say(`unsupported calibrationMethod ${JSON.stringify(entry.calibrationMethod ?? null)}`);
    }

    verifiedByKey.set(itemKey, entry);
  }

  const rebuilt = buildCalibrationArtifact({ bank, previous: artifact });
  if (!sameJson(index.totals, rebuilt.index.totals)) {
    problems.push(`${CALIBRATION_INDEX_FILE}: totals mismatch`);
  }
  const names = new Set([...Object.keys(files), ...Object.keys(rebuilt.files)]);
  for (const name of [...names].sort(byCodepoint)) {
    if (files[name] !== rebuilt.files[name] && Object.hasOwn(rebuilt.files, name)) {
      problems.push(`${name}: differs from generated form — run node scripts/curriculum/k12-7-v3-calibration.mjs`);
    }
  }

  const bySubject = rebuilt.index.shards.map((s) => ({
    subject: s.subject,
    items: s.items,
    provisionallyCalibrated: s.provisionallyCalibrated,
    fieldCalibrated: s.fieldCalibrated,
    zeroSample: s.zeroSample,
    byResponseKind: s.byResponseKind,
  }));

  const report = {
    schema: CALIBRATION_REPORT_SCHEMA,
    ok: problems.length === 0,
    problemCount: problems.length,
    problems: [...problems],
    bankId: bank.bankId,
    bankContentSha256: liveDigest,
    totals: rebuilt.index.totals,
    bySubject,
  };
  return {
    problems,
    artifact,
    byItemKey: problems.length === 0 ? verifiedByKey : new Map(),
    report,
  };
}

export function formatCalibrationProblems(problems, cap = PROBLEM_CAP) {
  const shown = problems.slice(0, cap).map((p) => `  - ${p}`);
  if (problems.length > cap) shown.push(`  ... and ${problems.length - cap} more`);
  return shown.join("\n");
}

export function formatCalibrationReport(report) {
  const lines = [];
  const t = report.totals;
  lines.push(`v3 calibration artifact — bank ${report.bankId} (sha256 ${report.bankContentSha256})`);
  lines.push(
    `items ${t.items}: authored_provisional ${t.provisionallyCalibrated}, field_calibrated ${t.fieldCalibrated}, ` +
      `zero_sample ${t.zeroSample} (MC ${t.byResponseKind.multiple_choice}, CR ${t.byResponseKind.constructed})`,
  );
  lines.push("by subject:");
  for (const s of report.bySubject) {
    lines.push(
      `  ${s.subject.padEnd(20)} items ${String(s.items).padStart(5)}  prov ${String(s.provisionallyCalibrated).padStart(5)}  ` +
        `field ${String(s.fieldCalibrated).padStart(5)}  MC ${String(s.byResponseKind.multiple_choice).padStart(4)}  CR ${String(s.byResponseKind.constructed).padStart(5)}`,
    );
  }
  return lines;
}
