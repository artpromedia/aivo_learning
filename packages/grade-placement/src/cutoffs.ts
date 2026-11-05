/**
 * School-entry cutoffs: a versioned table, one row per jurisdiction, each
 * with its source. Nothing here is invented: a jurisdiction without a cited
 * row, or whose source leaves the cutoff to local districts, uses the
 * documented default rule and is reported as `default_rule`.
 *
 * Rows live in `data/us-state-cutoffs.ts` (generated from cited sources;
 * see docs/onboarding/grade-cutoff-sources.md). Bump CUTOFF_TABLE_VERSION
 * whenever a row changes, so every stored grade names the data that chose it.
 */
import { US_STATE_CUTOFFS, US_STATE_CUTOFFS_VERSION } from "./data/us-state-cutoffs.js";

export type CutoffStatus =
  /** The source states one statewide cutoff. */
  | "cited"
  /** The source says districts decide (or it has no statewide rule); the default applies. */
  | "local_option"
  /** No row: the default applies. */
  | "default";

export interface CutoffRow {
  /** `US-CA`, `US-NY`, … (ISO 3166-2), or an ISO 3166-1 country code. */
  jurisdiction: string;
  /** Kindergarten entry age reached on or before the cutoff (years). */
  kindergartenEntryAge: number;
  /** Month-day the child must reach that age by, `MM-DD`. */
  cutoff: string;
  status: CutoffStatus;
  /** Citation: publisher, title, table, URL. Null only for the default rule. */
  source: string | null;
  /** When the source was retrieved, `YYYY-MM-DD`. */
  retrieved: string | null;
  /** Re-check by this date, `YYYY-MM-DD`. */
  reviewBy: string | null;
  note?: string;
  /**
   * A retrieved source says districts may set a different date (for example
   * a metropolitan-district range, or an older table reading "LEA option").
   * The state date is used, and a grade chosen from it asks the parent once.
   */
  districtMayVary?: boolean;
}

/**
 * The default rule: kindergarten entry at age 5 on or before 1 September.
 * It is the most common US cutoff, but it is NOT a claim about any one
 * jurisdiction; results that use it say `confidence: "default_rule"`.
 */
export const DEFAULT_CUTOFF: CutoffRow = {
  jurisdiction: "default",
  kindergartenEntryAge: 5,
  cutoff: "09-01",
  status: "default",
  source: null,
  retrieved: null,
  reviewBy: null,
  note: "Documented default rule; flagged for review wherever it is used.",
};

export const CUTOFF_TABLE_VERSION = US_STATE_CUTOFFS_VERSION;

const BY_JURISDICTION = new Map<string, CutoffRow>(US_STATE_CUTOFFS.map((r) => [r.jurisdiction, r]));

/** The row that decides a jurisdiction's cutoff, and whether it is cited. */
export function cutoffFor(jurisdiction: string | null): { row: CutoffRow; cited: boolean } {
  const row = jurisdiction ? BY_JURISDICTION.get(jurisdiction) : undefined;
  if (row && row.status === "cited") return { row, cited: true };
  if (row) return { row: { ...DEFAULT_CUTOFF, jurisdiction: row.jurisdiction, note: row.note ?? DEFAULT_CUTOFF.note, source: row.source, retrieved: row.retrieved, reviewBy: row.reviewBy }, cited: false };
  return { row: DEFAULT_CUTOFF, cited: false };
}

export function allCutoffRows(): readonly CutoffRow[] {
  return US_STATE_CUTOFFS;
}
