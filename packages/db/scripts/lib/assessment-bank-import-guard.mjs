/**
 * Assessment-bank import guard — shared by both bank importers
 * (packages/db/scripts/import-assessment-bank.ts and
 * scripts/import-assessment-bank.mjs).
 *
 * WHY. The CI content gate (packages/item-bank validate-bank) accepts
 * reviewed Speech / SEL content (implementation contract §6): subject
 * "speech", a non-academic `measure`, `response_modes`, `content_language`,
 * `rubric`. Since migration 0297 the bank tables store those four fields
 * (`discoveryColumns` below), and serving reads `measure` / language so a
 * non-academic task is never served as a scored academic item. What the
 * tables still cannot hold faithfully — or what would turn a reading MCQ
 * into "Speech" — is refused by both importers, naming every offending item,
 * before touching the database:
 *
 *   - a subject not spelled exactly as validate-bank's SUBJECTS: legacy
 *     selection buckets by the RAW subject string and serves every row as a
 *     scored academic item, while assessment-svc resolves many spellings to
 *     one Discovery section ("Speech", "speech_language",
 *     "Speech & Language Therapy" → speech), so any other spelling is
 *     refused, never normalised here;
 *   - a Speech item that does not declare the communication measure and a
 *     `speech.` skill — reading MCQs are never relabelled as Speech;
 *   - a measure outside MEASURES, or one labelling another subject
 *     (sel_task → sel only, communication_measure → speech only);
 *   - response modes / content language / rubric the columns cannot hold
 *     (and their CHECKs would refuse mid-import);
 *   - no IRT parameters (irt_a / irt_b are NOT NULL), no answer choices or
 *     no answer key (choices / answer_key are NOT NULL): the tables hold
 *     multiple-choice items only, so a task authored without them (e.g. a
 *     voice-response Speech task) waits for a later migration.
 *
 * Every v1 / v2 item carries none of the four fields, so both import (and
 * re-import as a no-op: `discoveryHashMaterial` adds nothing to their content
 * hash) exactly as before. So does any bank frozen before 0297 whose items
 * stated `measure: "academic_irt"` / `content_language: "en"` (the pre-0297
 * guard accepted those two as-is, outside the hash): they are hash-neutral
 * (`HASH_NEUTRAL_VALUES`).
 *
 * Pure; no IO.
 */

/** The only content language every snapshot is served in today (assessment-bank-db.ts). */
export const SERVED_CONTENT_LANGUAGE = "en";

/**
 * The raw subjects the bank tables hold, spelled exactly: validate-bank's
 * SUBJECTS (packages/item-bank/scripts/validate-bank-lib.mjs) — twin-tested.
 */
// BX02 item 6: the full academic tutor-subject vocabulary (bank snake_case)
// — the candidate-authoring pipeline for the previously empty subjects
// imports through the same guard, review state and freeze rules.
export const IMPORTABLE_SUBJECTS = Object.freeze([
  "math", "reading", "writing", "science", "social_studies", "sel", "speech",
  "geography", "coding", "world_languages", "stem_engineering",
  "executive_function", "life_skills", "creative_arts", "music", "physical_education",
]);

/** Item measures (validate-bank MEASURES / the coverage blueprint's COVERAGE_MEASURES; the 0297 CHECK). Absent = academic_irt. */
export const MEASURES = Object.freeze(["academic_irt", "sel_task", "communication_measure"]);

/** The only subject each non-academic measure may label (validate-bank MEASURE_SUBJECTS; the 0297 CHECK). */
const MEASURE_SUBJECT = Object.freeze({ sel_task: "sel", communication_measure: "speech" });

/** Approved learner response modes (validate-bank RESPONSE_MODES / contracts RESPONSE_MODES). */
export const RESPONSE_MODES = Object.freeze(["voice", "keyboard", "touch", "switch", "aac", "handwriting", "camera", "gesture", "eye-gaze"]);

/** validate-bank's language-tag rule; the column is varchar(35). */
const LANGUAGE_TAG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const CONTENT_LANGUAGE_MAX = 35;

const isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** Per-item reasons the bank tables cannot hold an item faithfully. Empty = importable. */
export function unimportableItemProblems(bank) {
  const problems = [];
  const items = Array.isArray(bank?.items) ? bank.items : [];
  for (const it of items) {
    const k = it?.itemKey ?? "<missing itemKey>";
    const subject = it?.subject;
    const measure = it?.measure ?? "academic_irt";
    if (!IMPORTABLE_SUBJECTS.includes(subject)) {
      problems.push(
        `${k}: subject ${JSON.stringify(subject ?? null)} is not one of ${IMPORTABLE_SUBJECTS.join(", ")} ` +
          `(spelled exactly; legacy selection would serve it as its own scored academic subject` +
          (typeof subject === "string" && /speech/i.test(subject) ? `, and Speech content is subject "speech"` : "") +
          `)`,
      );
    } else if (subject === "speech") {
      // Reading MCQs are never relabelled as Speech: Speech content declares
      // the communication measure and a speech skill (validate-bank's rule).
      if (measure !== "communication_measure") {
        problems.push(
          `${k}: subject "speech" requires measure "communication_measure" (got ${JSON.stringify(it?.measure ?? null)}) — ` +
            `academic items are never relabelled as Speech`,
        );
      }
      if (!String(it?.skillId ?? "").startsWith("speech.")) {
        problems.push(`${k}: subject "speech" requires a "speech." skillId (got ${JSON.stringify(it?.skillId ?? null)})`);
      }
    }
    if (!MEASURES.includes(measure)) {
      problems.push(`${k}: measure ${JSON.stringify(it.measure)} is not one of ${MEASURES.join(", ")}`);
    } else if (MEASURE_SUBJECT[measure] && subject !== MEASURE_SUBJECT[measure] && IMPORTABLE_SUBJECTS.includes(subject)) {
      problems.push(`${k}: measure "${measure}" is only for subject "${MEASURE_SUBJECT[measure]}" (got "${subject}")`);
    }
    if (it?.response_modes !== undefined) {
      const modes = it.response_modes;
      if (!Array.isArray(modes) || modes.length === 0) {
        problems.push(`${k}: response_modes must be a non-empty array`);
      } else {
        const unknown = modes.filter((m) => !RESPONSE_MODES.includes(m));
        if (unknown.length > 0) problems.push(`${k}: unknown response mode(s) ${unknown.map((m) => JSON.stringify(m)).join(", ")}`);
        if (new Set(modes).size !== modes.length) problems.push(`${k}: duplicate response modes`);
      }
    }
    if (it?.content_language !== undefined) {
      const lang = it.content_language;
      if (!(typeof lang === "string" && LANGUAGE_TAG.test(lang) && lang.length <= CONTENT_LANGUAGE_MAX)) {
        problems.push(`${k}: content_language must be a language tag like "en" or "es-MX" (at most ${CONTENT_LANGUAGE_MAX} characters)`);
      }
    }
    if (it?.rubric !== undefined && !isPlainObject(it.rubric)) {
      problems.push(`${k}: rubric must be an object`);
    }
    const irt = it?.irt;
    if (!irt || !Number.isFinite(irt.a) || !Number.isFinite(irt.b)) {
      problems.push(`${k}: no IRT parameters (irt_a / irt_b are NOT NULL)`);
    }
    if (!Array.isArray(it?.choices) || typeof it?.answerKey !== "string" || it.answerKey.length === 0) {
      problems.push(`${k}: no answer choices / answer key (choices / answer_key are NOT NULL: the tables hold multiple-choice items only)`);
    }
  }
  return problems;
}

/** Throws (before any DB write) when any item cannot be stored faithfully. */
export function assertImportableBank(bank) {
  const problems = unimportableItemProblems(bank);
  if (problems.length === 0) return;
  const shown = problems.slice(0, 40).map((p) => `  - ${p}`);
  if (problems.length > 40) shown.push(`  ... and ${problems.length - 40} more`);
  throw new Error(
    `refusing to import ${bank?.bankId}@${bank?.version}: ${problems.length} problem(s) — the bank tables cannot ` +
      `store these items faithfully (nothing was written):\n${shown.join("\n")}`,
  );
}

/**
 * The four migration-0297 columns of one (guarded) item, as both importers
 * write them: a field the item does not carry is NULL ("not recorded", read
 * by serving as an academic_irt, English, multiple-choice item) — never a
 * default that would claim more than the author stated.
 */
export function discoveryColumns(item) {
  return {
    measure: item.measure ?? null,
    responseModes: item.response_modes ?? null,
    contentLanguage: item.content_language ?? null,
    rubric: item.rubric ?? null,
  };
}

/**
 * Values the content hash never covers: exactly what an unrecorded field
 * (NULL) already means — an academic_irt item in the served language — and
 * what the pre-0297 guard accepted as-is outside the hash. A frozen version
 * whose items state them (or leave them out, or set `measure: null`) hashes
 * as before 0297, so its re-import stays a no-op.
 */
export const HASH_NEUTRAL_VALUES = Object.freeze({ measure: "academic_irt", content_language: SERVED_CONTENT_LANGUAGE });

/**
 * Canonical JSON text: object keys sorted at every depth (array order kept),
 * undefined properties dropped — a transcription of the contracts'
 * `stableStringify` (@aivo/aivo-intelligence-contracts), which the bank
 * inventory uses for the same material (twin-tested in assessment-svc
 * test/bank-inventory.test.ts).
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return value === undefined ? "null" : JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

/**
 * The same four fields as content-hash material: only the ones the item
 * records — present, not null, and not a hash-neutral value — in a fixed
 * order after the base fields. An item recording none of them (every v1 / v2
 * item) hashes exactly as before migration 0297, so a frozen v1 / v2 version
 * re-imports as a no-op; a frozen version whose measure, modes, language or
 * rubric changed is a different hash — refused.
 *
 * An object value (the rubric) enters as its canonical JSON text
 * (`canonicalJson`), never in the file's key order: the column is jsonb,
 * which does not keep key order, so a hash over the authored order could not
 * be recomputed from the stored row. No bank frozen before 0297 carries a
 * rubric (the pre-0297 guard refused one), so no frozen hash moves. The bank
 * inventory's `recomputeImportContentHash` (assessment-svc) applies the same
 * rule to the stored columns.
 */
export function discoveryHashMaterial(item) {
  const out = {};
  for (const key of ["measure", "response_modes", "content_language", "rubric"]) {
    const value = item[key];
    if (value === undefined || value === null || value === HASH_NEUTRAL_VALUES[key]) continue;
    out[key] = isPlainObject(value) ? canonicalJson(value) : value;
  }
  return out;
}
