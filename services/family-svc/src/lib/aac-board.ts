/**
 * AAC symbol-board construction.
 *
 * Builds a learner's {@link SymbolBoard} from the durable `aac_vocabulary`
 * table (Sprint 3 — production readiness), replacing the previous empty
 * placeholder board. Every board is anchored by curated core vocabulary: if a
 * learner has no rows yet, the core set for their locale is seeded so the very
 * first sync is meaningful rather than empty.
 */
import { and, asc, eq, sql } from "drizzle-orm";
import { aacVocabulary } from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import {
  CORE_VOCABULARY_REVIEW,
  resolveCoreVocabulary,
  resolveSymbolUrl,
  CORE_GRID_COLS,
  type ResolvedCoreVocabulary,
  type SymbolBoard,
  type SymbolItem,
} from "@aivo/aac-bridge";

/** The configured symbol set's asset root (D2); unset means no image URLs, never a path that does not exist. */
function symbolBaseUrl(): string | null {
  return process.env.AAC_SYMBOL_BASE_URL?.trim() || null;
}

/**
 * Locales whose unreviewed core set may be served. Empty unless the
 * `aacUnreviewedCoreVocabulary` flag (default off) is on. Without the flag a
 * non-English set is served once a separate agent run has reviewed it and it
 * passes the automated checks (amended D13); see `coreVocabularyServable`.
 */
function unreviewedLocalesEnabled(): string[] {
  if (!resolveEnterpriseFlags().aacUnreviewedCoreVocabulary) return [];
  return Object.entries(CORE_VOCABULARY_REVIEW)
    .filter(([, status]) => status !== "reviewed")
    .map(([locale]) => locale);
}

/** The core set a learner asking for `requestedLocale` is served, and in which language. */
export function boardLanguage(requestedLocale: string): ResolvedCoreVocabulary {
  return resolveCoreVocabulary(requestedLocale, { unreviewedLocalesEnabled: unreviewedLocalesEnabled() });
}

export type LearnerSymbolBoard = SymbolBoard & {
  /** Requested vs served language, so the parent can be told when the board is English. */
  language: Pick<ResolvedCoreVocabulary, "locale" | "requestedLocale" | "fallbackToEnglish" | "reviewStatus">;
};

/**
 * Ensure the learner has at least the curated core vocabulary for `locale`.
 * Refreshes untouched Spanish core labels without altering board positions.
 * Returns the number of rows inserted.
 */
export async function ensureCoreVocabulary(
  db: any,
  learnerId: string,
  locale: string,
): Promise<number> {
  // Rows are stored under the language their labels are in, never English
  // under another locale (AT1).
  const { locale: servedLocale, words: core } = boardLanguage(locale);
  locale = servedLocale;
  const rows = core.map((w) => ({
    learnerId,
    locale,
    label: w.label,
    symbolKey: w.symbolKey,
    kind: "core" as const,
    gridRow: w.row,
    gridCol: w.col,
    backgroundColor: w.backgroundColor,
  }));
  const seed = db
    .insert(aacVocabulary)
    .values(rows);
  const target = [aacVocabulary.learnerId, aacVocabulary.locale, aacVocabulary.symbolKey];
  const inserted = await (locale === "es"
    ? seed.onConflictDoUpdate({
      target,
      set: { label: sql`excluded.label` },
      setWhere: and(
        eq(aacVocabulary.kind, "core"),
        eq(aacVocabulary.updatedAt, aacVocabulary.createdAt),
        sql`${aacVocabulary.label} is distinct from excluded.label`,
      ),
    })
    : seed.onConflictDoNothing({ target }))
    .returning({ inserted: sql<boolean>`xmax = 0` });
  return inserted.filter((row: { inserted: boolean }) => row.inserted).length;
}

/**
 * Build the learner's symbol board for `locale` from `aac_vocabulary`. Seeds
 * core vocabulary first so the board is never empty. Throws when, even after
 * seeding, no vocabulary exists — callers must NOT sync an empty board.
 */
export async function buildSymbolBoard(
  db: any,
  learnerId: string,
  requestedLocale: string,
): Promise<LearnerSymbolBoard> {
  const language = boardLanguage(requestedLocale);
  const locale = language.locale;
  await ensureCoreVocabulary(db, learnerId, locale);

  const words = await db
    .select()
    .from(aacVocabulary)
    .where(and(eq(aacVocabulary.learnerId, learnerId), eq(aacVocabulary.locale, locale)))
    .orderBy(asc(aacVocabulary.gridRow), asc(aacVocabulary.gridCol), asc(aacVocabulary.symbolKey));

  if (!words.length) {
    throw new Error(`No AAC vocabulary for learner ${learnerId} (locale ${locale})`);
  }

  const base = symbolBaseUrl();
  const boardId = `aivo-${learnerId}`;
  const core = new Map(language.words.map((word) => [word.symbolKey, word]));
  const items: SymbolItem[] = words.map((w: any) => {
    const word = w.kind === "core" ? core.get(w.symbolKey) : undefined;
    return {
      id: w.symbolKey,
      label: w.label,
      ...(word?.safetyGloss ? { safetyGloss: word.safetyGloss } : {}),
      ...(word?.compositionLabels ? { compositionLabels: word.compositionLabels } : {}),
      ...(resolveSymbolUrl(w.symbolKey, base) ? { imageUrl: resolveSymbolUrl(w.symbolKey, base) } : {}),
      boardId,
      position: { row: w.gridRow, col: w.gridCol },
      backgroundColor: w.backgroundColor ?? undefined,
    };
  });

  const maxRow = Math.max(...items.map((i) => i.position.row));
  const maxCol = Math.max(...items.map((i) => i.position.col), CORE_GRID_COLS - 1);

  return {
    id: boardId,
    name: `AIVO - ${learnerId}`,
    locale,
    items,
    grid: { rows: maxRow + 1, cols: maxCol + 1 },
    language: {
      locale: language.locale,
      requestedLocale: language.requestedLocale,
      fallbackToEnglish: language.fallbackToEnglish,
      reviewStatus: language.reviewStatus,
    },
  };
}
