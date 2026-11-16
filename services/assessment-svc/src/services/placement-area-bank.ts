/**
 * The served bank's placement subjects (BK-F3, `placement-areas/1` — docs/
 * assessment/four-area-discovery/bk-f3-discovery-areas-design.md §3).
 *
 * The family view reports a subject outside the four Discovery areas only
 * when the bank the baseline would serve RIGHT NOW holds a placement item for
 * it (or the revision holds a placement for it — that half lives in the
 * contracts' `derivePlacementAreas`). This module answers the bank half from
 * the served items themselves, never from a hard-coded list:
 *
 *   - served bank = THE serving rule (`selectDefaultBankVersionFromDb`, the
 *     same coverage-monotonic rule `loadFrozenBank` and the bank inventory
 *     use — a newer approved version that would give up a pool the default
 *     serves is held, so it never removes a subject from this answer) over
 *     the frozen versions of the bank; with none, outside production/staging only, the
 *     dev seed the baseline falls back to (`buildBaselineSnapshot` stamps the
 *     same identity);
 *   - placement item = an item a snapshot may score as a placement
 *     (`servesAsScoredAcademicItem`: academic or unrecorded measure, content
 *     in the served language) whose subject spelling canonicalizes to a
 *     SubjectId — an SEL / Speech task with its own measure never makes an
 *     academic subject, and an unknown spelling is never guessed.
 *
 * Reads only `assessment_bank_versions` and `assessment_bank_items` (no
 * learner data). A frozen version is immutable, so its subjects are cached
 * in-process by bankId@version; the serving version itself is looked up on
 * every call, so a newly approved bank is picked up without a restart.
 */
import { and, eq } from "drizzle-orm";
import { assessmentBankItems, assessmentBankVersions } from "@aivo/db";
import { SUBJECT_IDS, canonicalizeSubject, type PlacementAreaBank, type SubjectId } from "@aivo/aivo-intelligence-contracts";
import { BASELINE_FALLBACK_BANK, BASELINE_FALLBACK_SUBJECTS } from "@aivo/item-bank";
import {
  BASELINE_BANK_ID,
  isProdLike,
  selectDefaultBankVersionFromDb,
  servesAsScoredAcademicItem,
} from "./assessment-bank-db.js";

/** The served bank and the canonical subjects it holds placement items for (SUBJECT_IDS order). */
export interface ServedPlacementBank extends PlacementAreaBank {
  subjects: SubjectId[];
}

/** The dev seed's identity (baseline-bank-provider `buildBaselineSnapshot`). */
export const SEED_PLACEMENT_BANK = { bankId: "baseline-fallback", bankVersion: "itembank-v1" } as const;

/** One item's serving columns (an assessment_bank_items row or a bank-JSON item fits). */
export interface PlacementItemColumns {
  subject: string;
  measure?: string | null;
  contentLanguage?: string | null;
}

/**
 * The canonical subjects a set of items holds PLACEMENT items for, in
 * SUBJECT_IDS order. Pure.
 */
export function placementSubjectsOf(items: Iterable<PlacementItemColumns>): SubjectId[] {
  const found = new Set<SubjectId>();
  for (const item of items) {
    if (!servesAsScoredAcademicItem({ measure: item.measure ?? null, contentLanguage: item.contentLanguage ?? null })) continue;
    const subject = canonicalizeSubject(item.subject);
    if (subject !== null) found.add(subject);
  }
  return SUBJECT_IDS.filter((s) => found.has(s));
}

/** The dev seed as a served bank: every seed subject that holds at least one item. */
export function seedPlacementBank(): ServedPlacementBank {
  const subjects = placementSubjectsOf(
    BASELINE_FALLBACK_SUBJECTS.filter((s) => BASELINE_FALLBACK_BANK[s].length > 0).map((subject) => ({ subject })),
  );
  return { ...SEED_PLACEMENT_BANK, subjects };
}

const subjectsByVersion = new Map<string, SubjectId[]>();

/** Test hook: forget cached per-version subjects. */
export function clearServedPlacementBankCache(): void {
  subjectsByVersion.clear();
}

export interface LoadServedPlacementBankOptions {
  /** Defaults to the baseline bank. */
  bankId?: string;
  /** Defaults to NODE_ENV production/staging (`isProdLike`). */
  prodLike?: boolean;
  /** Fall back to the dev seed outside production when no frozen version serves (default: the baseline bank only). */
  seedFallback?: boolean;
}

/**
 * The bank the baseline would serve now, with its placement subjects; null
 * when nothing is servable here (production/staging without an approved
 * frozen version, or a bank without a seed). Throws when the bank tables
 * cannot be read — the caller decides (the family-view route reports the
 * area set as unknown, never invents one).
 */
export async function loadServedPlacementBank(
  db: any,
  options: LoadServedPlacementBankOptions = {},
): Promise<ServedPlacementBank | null> {
  const bankId = options.bankId ?? BASELINE_BANK_ID;
  const prodLike = options.prodLike ?? isProdLike();
  const seedFallback = options.seedFallback ?? bankId === BASELINE_BANK_ID;
  const frozen = await db
    .select({
      id: assessmentBankVersions.id,
      version: assessmentBankVersions.version,
      reviewState: assessmentBankVersions.reviewState,
      contentHash: assessmentBankVersions.contentHash,
    })
    .from(assessmentBankVersions)
    .where(and(eq(assessmentBankVersions.bankId, bankId), eq(assessmentBankVersions.frozen, true)));
  const serving = await selectDefaultBankVersionFromDb<{ id: string; version: string; reviewState: string; contentHash: string }>(
    db,
    bankId,
    frozen,
    { prodLike },
  );
  if (!serving) return !prodLike && seedFallback ? seedPlacementBank() : null;
  const key = `${bankId}@${serving.row.version}`;
  let subjects = subjectsByVersion.get(key);
  if (!subjects) {
    const rows = await db
      .selectDistinct({
        subject: assessmentBankItems.subject,
        measure: assessmentBankItems.measure,
        contentLanguage: assessmentBankItems.contentLanguage,
      })
      .from(assessmentBankItems)
      .where(eq(assessmentBankItems.bankVersionId, serving.row.id));
    subjects = placementSubjectsOf(rows as PlacementItemColumns[]);
    subjectsByVersion.set(key, subjects);
  }
  return { bankId, bankVersion: serving.row.version, subjects: [...subjects] };
}
