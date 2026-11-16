/**
 * Server-side baseline bank provider.
 *
 * Builds an immutable `BankSnapshot` from the curated `@aivo/item-bank` so the
 * server — never the client — owns the item pool, the IRT parameters, and the
 * answer keys. `pickFallbackBaseline` is deterministic for a given
 * (learnerId, gradeBand, countPerSubject), so rebuilding the snapshot on every
 * request yields the SAME content hash; the session pins that hash and
 * `verifySnapshot` rejects any drift.
 *
 * NOTE (calibration, audit P1): the curated fallback bank currently exposes a
 * uniform difficulty per item. That makes the run server-authoritative and
 * correctly scored, but item-by-item difficulty adaptation is only as strong
 * as the bank's calibration. Wiring authored IRT `b`/`a` parameters
 * (`@aivo/item-bank` AuthoredItem.irt) into `ScoredBankItem.baseline` is the
 * remaining calibration step and is tracked in the matrix.
 */
import { pickFallbackBaseline } from "@aivo/item-bank";
import { makeSnapshot, type BankSnapshot, type ScoredBankItem } from "./baseline-bank.js";
import { difficultyForItem } from "./baseline-difficulty.js";
import { BASELINE_BANK_ID, buildBaselineSnapshotFromDb, type BuildFromDbParams } from "./assessment-bank-db.js";
import { snapshotContentLanguage } from "./placement-locale.js";
import { applyPlacementLanguage, type PlacementLanguagePin } from "./placement-language.js";

export interface BuildSnapshotParams {
  learnerId: string;
  gradeBand?: string | null;
  countPerSubject?: number;
  /**
   * K-T4: the session's pinned per-subject language (`placement-language.ts`).
   * Absent = every subject in English, byte-identical to before K-T4.
   */
  placementLanguage?: PlacementLanguagePin;
  /** Pinned bank version (DB bank only; see BuildFromDbParams). */
  bankVersion?: string;
  /** Recorded per-subject source versions (DB bank only; see BuildFromDbParams). */
  subjectBankVersions?: BuildFromDbParams["subjectBankVersions"];
  /** Pinned selection algorithm (DB bank only; see BuildFromDbParams). */
  selectionVersion?: BuildFromDbParams["selectionVersion"];
  /** K-T0: the learner's instruction language, when resolved (see BuildFromDbParams). */
  instructionalLocale?: BuildFromDbParams["instructionalLocale"];
}

/** Reading-heavy subjects render through the reading modality (and are not light-reading). */
const READING_SUBJECTS = new Set(["ela", "speech"]);

interface FallbackQuestion {
  id: string;
  subject: string;
  questionText: string;
  options: { value: string; label: string }[];
  correctAnswer: string;
  difficulty: number;
  skillId: string;
  /** Authored hint ladder, when the bank carries one (optional). */
  hints?: string[];
}

function toScored(q: FallbackQuestion, learnerGradeBand: string | null): ScoredBankItem {
  const reading = READING_SUBJECTS.has(q.subject);
  // Calibrated difficulty: authored IRT when present, else a grade-band proxy
  // relative to the learner — never the bank's uniform placeholder.
  const { difficulty, discrimination } = difficultyForItem({
    skillId: q.skillId,
    learnerGradeBand,
  });
  return {
    baseline: {
      id: q.id,
      skillId: q.skillId,
      difficulty,
      modalities: reading ? ["reading"] : ["visual"],
      lightReading: !reading,
      discrimination,
      subjectId: q.subject,
    },
    prompt: q.questionText,
    choices: q.options.map((o) => ({ id: o.value, label: o.label })),
    surface: "multiple_choice",
    answerKey: q.correctAnswer,
    ...(Array.isArray(q.hints) && q.hints.length > 0 ? { hints: q.hints } : {}),
  };
}

/**
 * Dev/test seed snapshot (synthetic distractors, grade-band-proxy difficulty).
 * Production must NOT reach this — `resolveBaselineSnapshot` fails closed there
 * when no frozen DB bank exists.
 */
export function buildBaselineSnapshot(params: BuildSnapshotParams): BankSnapshot {
  const gradeBand = params.gradeBand ?? null;
  const { questions } = pickFallbackBaseline({
    learnerId: params.learnerId,
    gradeBand,
    countPerSubject: params.countPerSubject ?? 6,
  });
  const items: ScoredBankItem[] = (questions as FallbackQuestion[]).map((q) => toScored(q, gradeBand));
  return makeSnapshot({
    bankId: "baseline-fallback",
    bankVersion: "itembank-v1",
    contentLanguage: snapshotContentLanguage(items, params.instructionalLocale),
    items,
  });
}

/** What a persisted session holds about its bank (a structural subset of the session state). */
export interface PersistedBankPin {
  bankParams?: Omit<BuildSnapshotParams, "learnerId"> | null;
  bankRef?: { bankId?: string; bankVersion?: string } | null;
}

/**
 * The params a PERSISTED session rebuilds its snapshot from — its own
 * `bankParams`, with the bank version it pinned.
 *
 * Every session persists the bank it started on in `bankRef`
 * (`bankId` + `bankVersion` + the pool hash), but only Discovery sessions
 * also wrote `bankParams.bankVersion`. A legacy session therefore rebuilt
 * from "the latest servable version": the moment another version became the
 * default mid-run its rebuild named a different bank and the run could not
 * be replayed (`bank_snapshot_mismatch`; in production/staging a narrower
 * default failed the rebuild's adequacy gate instead). The pinned version is
 * now read from `bankRef` when `bankParams` does not carry it, so a session
 * always rebuilds the frozen version it started on. Only for the DB bank:
 * the dev seed and a generated pool are not versions of it and keep their
 * own rebuild.
 */
export function sessionSnapshotParams(learnerId: string, persisted: PersistedBankPin): BuildSnapshotParams {
  const bankParams = persisted.bankParams ?? {};
  const pinned =
    bankParams.bankVersion ??
    (persisted.bankRef?.bankId === BASELINE_BANK_ID && typeof persisted.bankRef.bankVersion === "string"
      ? persisted.bankRef.bankVersion
      : undefined);
  return { learnerId, ...bankParams, ...(pinned !== undefined ? { bankVersion: pinned } : {}) };
}

/**
 * Resolve the baseline snapshot for a request. Prefers the frozen,
 * curriculum-reviewed DB bank (authored distractors + calibrated IRT); only in
 * dev/test — never production — does it fall back to the synthetic seed. The DB
 * bank is immutable, so start/respond/finalize rebuild the identical snapshot.
 */
export async function resolveBaselineSnapshot(
  db: any,
  params: BuildSnapshotParams,
): Promise<BankSnapshot> {
  // K-T4: item selection is language-blind (the same English items, the same
  // rotation); a pinned localized subject then has its items swapped for
  // their reviewed variants. No pin = the English snapshot, unchanged.
  return applyPlacementLanguage(await resolveEnglishBaselineSnapshot(db, params), params.placementLanguage);
}

async function resolveEnglishBaselineSnapshot(db: any, params: BuildSnapshotParams): Promise<BankSnapshot> {
  const fromDb = await buildBaselineSnapshotFromDb(db, params);
  if (fromDb) return fromDb;
  // The dev seed is a LEGACY-selection double: it buckets by raw subject and
  // carries speech/SEL MCQs, so a Discovery (coverage-blueprint) session
  // served from it would administer out-of-blueprint items and "speech"
  // MCQs as if they measured speech. A pinned selection needs the real bank.
  if (params.selectionVersion !== undefined) {
    throw new Error(
      `assessment-svc: selectionVersion "${params.selectionVersion}" requires a frozen DB assessment bank; ` +
        `the dev seed serves legacy selection only.`,
    );
  }
  // Dev/test only (buildBaselineSnapshotFromDb throws in production/staging
  // when no frozen bank exists).
  return buildBaselineSnapshot(params);
}
