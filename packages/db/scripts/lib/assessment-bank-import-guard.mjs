/**
 * Assessment-bank import guard — shared by both bank importers
 * (packages/db/scripts/import-assessment-bank.ts and
 * scripts/import-assessment-bank.mjs).
 *
 * WHY. The CI content gate (packages/item-bank validate-bank) accepts future
 * reviewed Speech / SEL content (implementation contract §6): subject
 * "speech", a non-academic `measure`, `response_modes`, `content_language`,
 * `rubric`, and non-academic tasks authored without IRT. The bank tables
 * cannot store any of that until migration 0297 adds the columns (and
 * irt_a / irt_b are NOT NULL), and the legacy selection buckets by raw
 * subject and serves every row as a scored academic multiple-choice item.
 * Importing such an item today would silently drop its measure and serve a
 * Speech task as a scored academic item — an academic Speech score, which
 * contract §1.2 forbids. Until the columns and the importer changes land,
 * both importers REFUSE such a bank, naming every offending item, before
 * touching the database. The subject check is an exact allowlist, not a
 * match on "speech": the service folds "Speech", "speech_language" and
 * "Speech & Language Therapy" into the Speech section too.
 *
 * Accepted as-is (they state exactly what is stored or served today):
 * `measure: "academic_irt"` and `content_language: "en"`.
 *
 * Pure; no IO.
 */

/** The only content language a snapshot is served in today (assessment-bank-db.ts). */
export const SERVED_CONTENT_LANGUAGE = "en";

/**
 * The raw subjects the bank tables hold faithfully today, spelled exactly:
 * validate-bank's SUBJECTS (packages/item-bank/scripts/validate-bank-lib.mjs)
 * minus "speech" — twin-tested. Legacy selection buckets by the RAW subject
 * string and serves every row as a scored academic item, while assessment-svc
 * resolves many spellings to one Discovery section ("Speech",
 * "speech_language", "Speech & Language Therapy" → speech). So any other
 * spelling is refused, never normalised here.
 */
export const IMPORTABLE_SUBJECTS = Object.freeze(["math", "reading", "writing", "science", "social_studies", "sel"]);

/** Per-item reasons the bank tables cannot hold an item faithfully yet. Empty = importable. */
export function unimportableItemProblems(bank) {
  const problems = [];
  const items = Array.isArray(bank?.items) ? bank.items : [];
  for (const it of items) {
    const k = it?.itemKey ?? "<missing itemKey>";
    const subject = it?.subject;
    if (typeof subject === "string" && /speech/i.test(subject)) {
      // Every spelling the service resolves to the Speech section contains "speech".
      problems.push(`${k}: subject "${subject}" — no Speech learner task can be stored or served until migration 0297`);
    } else if (!IMPORTABLE_SUBJECTS.includes(subject)) {
      problems.push(
        `${k}: subject ${JSON.stringify(subject ?? null)} is not one of ${IMPORTABLE_SUBJECTS.join(", ")} ` +
          `(spelled exactly; legacy selection would serve it as its own scored academic subject)`,
      );
    }
    if (it?.measure !== undefined && it.measure !== "academic_irt") {
      problems.push(`${k}: measure "${it.measure}" has no column until migration 0297 (it would be served as a scored academic item)`);
    }
    if (it?.response_modes !== undefined) problems.push(`${k}: response_modes has no column until migration 0297`);
    if (it?.rubric !== undefined) problems.push(`${k}: rubric has no column until migration 0297`);
    if (it?.content_language !== undefined && it.content_language !== SERVED_CONTENT_LANGUAGE) {
      problems.push(
        `${k}: content_language "${it.content_language}" has no column until migration 0297 (every snapshot is served as "${SERVED_CONTENT_LANGUAGE}")`,
      );
    }
    const irt = it?.irt;
    if (!irt || !Number.isFinite(irt.a) || !Number.isFinite(irt.b)) {
      problems.push(`${k}: no IRT parameters (irt_a / irt_b are NOT NULL)`);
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
      `store these items faithfully until migration 0297 (nothing was written):\n${shown.join("\n")}`,
  );
}
