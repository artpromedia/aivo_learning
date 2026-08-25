/**
 * DB-backed baseline bank: the versioned, curriculum-reviewed assessment bank
 * with AUTHORED distractors and CALIBRATED IRT parameters (assessment_bank_*).
 *
 * This replaces the code-seed fallback (synthetic distractors + grade-band
 * proxy difficulty) as the production source. The seed remains available only
 * as a dev/test double; `buildBaselineSnapshotFromDb` fails closed in
 * production/staging when no frozen bank version is present, so a synthetic
 * bank can never ship.
 *
 * A frozen bank version is immutable, so its items are cached in-process by
 * bankId. Item selection per (subject, grade band) is deterministic by
 * learnerId, so the snapshot content hash is stable across start/respond/
 * finalize (verifySnapshot rejects drift).
 */
import { and, desc, eq } from "drizzle-orm";
import { assessmentBankVersions, assessmentBankItems } from "@aivo/db";
import { makeSnapshot, type BankSnapshot, type ScoredBankItem } from "./baseline-bank.js";
import { difficultyForItem } from "./baseline-difficulty.js";
import { assessBankCoverage, BankInsufficientError, GRADE_WINDOW, parseGrade } from "./baseline-bank-readiness.js";

export const BASELINE_BANK_ID = "baseline-core";

interface LoadedItem {
  itemKey: string;
  subject: string;
  skillId: string;
  gradeBand: string | null;
  surface: string;
  prompt: string;
  choices: Array<{ id: string; label: string }>;
  answerKey: string;
  hints: string[];
  modalities: string[];
  lightReading: boolean;
  irtA: number;
  irtB: number;
  /** IRT 3-PL guessing (GL-A5-3). Stored since the bank schema existed
   *  (assessment_bank_items.irt_c) and previously dropped on load. */
  irtC: number;
  /**
   * WS4 — calibration provenance, previously dropped at the DB boundary
   * (assessment_bank_items.calibration_method / calibration_run_id existed
   * but were never selected). "authored" is the reviewed-authored default.
   */
  calibrationMethod: string;
  calibrationRunId: string | null;
}

interface LoadedBank {
  version: string;
  contentHash: string;
  items: LoadedItem[];
}

const cache = new Map<string, LoadedBank>();

function isProdLike(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
}

/**
 * Load the latest FROZEN, REVIEW-APPROVED bank version + items (cached).
 *
 * Two fixes live here (AIVO-P0-06 follow-through):
 *   1. Latest-version selection. The old query ordered by version ASCENDING
 *      and took the first row — correct only while exactly one version
 *      existed; the moment v2 was imported it would have served the OLDEST
 *      bank forever.
 *   2. The review gate. Production/staging serve ONLY review_state='approved'
 *      versions: a frozen-but-pending bank (e.g. v2's 309 AI-authored items
 *      awaiting human curriculum review) is pinned and reviewable but must
 *      not reach children. Dev/test fall back to the latest frozen version
 *      with a loud warning so the pending bank is exercisable locally.
 */
export async function loadFrozenBank(db: any, bankId = BASELINE_BANK_ID): Promise<LoadedBank | null> {
  if (cache.has(bankId)) return cache.get(bankId)!;
  const frozenVersions = await db
    .select()
    .from(assessmentBankVersions)
    .where(and(eq(assessmentBankVersions.bankId, bankId), eq(assessmentBankVersions.frozen, true)))
    .orderBy(desc(assessmentBankVersions.version));
  let version = frozenVersions.find((v: any) => v.reviewState === "approved");
  if (!version && frozenVersions.length > 0 && !isProdLike()) {
    version = frozenVersions[0];
    console.warn(
      `[assessment-svc] serving UNREVIEWED bank ${bankId}@${version.version} ` +
        `(review_state=${version.reviewState}) because NODE_ENV is not production/staging.`,
    );
  }
  if (!version) return null;
  const rows = await db
    .select()
    .from(assessmentBankItems)
    .where(eq(assessmentBankItems.bankVersionId, version.id));
  const items: LoadedItem[] = rows.map((r: any) => ({
    itemKey: r.itemKey,
    subject: r.subject,
    skillId: r.skillId,
    gradeBand: r.gradeBand ?? null,
    surface: r.surface,
    prompt: r.prompt,
    choices: r.choices,
    answerKey: r.answerKey,
    hints: r.hints ?? [],
    modalities: r.modalities ?? [],
    lightReading: Boolean(r.lightReading),
    irtA: Number(r.irtA),
    irtB: Number(r.irtB),
    irtC: Number(r.irtC ?? 0),
    calibrationMethod: typeof r.calibrationMethod === "string" && r.calibrationMethod ? r.calibrationMethod : "authored",
    calibrationRunId: r.calibrationRunId ?? null,
  }));
  const bank: LoadedBank = { version: version.version, contentHash: version.contentHash, items };
  cache.set(bankId, bank);
  return bank;
}

/** Deterministic 32-bit hash for stable per-learner item selection. */
function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function toScored(item: LoadedItem, learnerGradeBand: string | null): ScoredBankItem {
  // AUTHORED calibrated IRT drives difficulty (activates the authored_irt
  // path); no runtime synthesis.
  const { difficulty, discrimination, guessing } = difficultyForItem({
    skillId: item.skillId,
    learnerGradeBand,
    authoredIrt: { a: item.irtA, b: item.irtB, c: item.irtC },
  });
  const modalities = (item.modalities.length > 0 ? item.modalities : ["visual"]) as ScoredBankItem["baseline"]["modalities"];
  return {
    baseline: {
      id: item.itemKey,
      skillId: item.skillId,
      difficulty,
      modalities,
      lightReading: item.lightReading,
      discrimination,
      ...(guessing !== undefined ? { guessing } : {}),
      subjectId: item.subject,
    },
    prompt: item.prompt,
    choices: item.choices,
    surface: item.surface,
    answerKey: item.answerKey,
    // Calibration provenance travels with the item into the snapshot, the
    // frozen serving instance, and the finalize disclosure (WS4).
    calibrationVersion: item.calibrationRunId
      ? `${item.calibrationMethod}@${item.calibrationRunId}`
      : item.calibrationMethod,
    ...(item.hints.length > 0 ? { hints: item.hints } : {}),
  };
}

export interface BuildFromDbParams {
  learnerId: string;
  gradeBand?: string | null;
  countPerSubject?: number;
}

/**
 * Build the baseline snapshot from the frozen DB bank. Returns null when no
 * frozen bank exists AND we're not production (caller falls back to the seed).
 * In production/staging a missing bank throws — the baseline fails closed
 * rather than serving synthetic distractors.
 */
export async function buildBaselineSnapshotFromDb(
  db: any,
  params: BuildFromDbParams,
): Promise<BankSnapshot | null> {
  const bank = db ? await loadFrozenBank(db) : null;
  if (!bank) {
    if (isProdLike()) {
      throw new Error(
        "assessment-svc: no frozen assessment bank found — refusing to serve a baseline from synthetic content in production. Import a curriculum-reviewed bank (pnpm assessment:bank:import).",
      );
    }
    return null;
  }
  const gradeBand = params.gradeBand ?? null;
  const countPerSubject = params.countPerSubject ?? 6;

  // BANK ADEQUACY GATE (P0). The check above proves a bank EXISTS; it does not
  // prove the bank can measure THIS learner. The production bank covers 12 of
  // 78 K-12 subject x grade cells with grades 7-12 empty, and selection below
  // buckets by subject only — so without this gate a 9th grader was served
  // kindergarten counting and scored as if it placed them.
  //
  // Fails closed in production/staging (mirroring the missing-bank branch); in
  // dev/test it warns and proceeds so the 12-item demo bank stays usable.
  const coverage = assessBankCoverage(bank.items, gradeBand);
  if (!coverage.adequate) {
    if (isProdLike()) throw new BankInsufficientError(coverage);
    console.warn(
      `[assessment-svc] bank coverage is inadequate for grade band "${gradeBand ?? "unknown"}": ` +
        `${coverage.blockers.join("; ")}. Serving anyway because NODE_ENV is not production/staging.`,
    );
  }

  // GRADE-WINDOW SELECTION. The pool a learner draws from is bounded to
  // +/-GRADE_WINDOW grades of their band (the same window the adequacy gate
  // proved covered): with a full K-12 bank, subject-only rotation would put a
  // kindergarten counting item in a 9th grader's draw. Ungraded items and
  // unknown learner grades keep the whole bank in scope — the gate's rules,
  // mirrored exactly. Within the window, nearest-grade items are preferred so
  // the pool centres on the learner before the CAT walks outward via theta.
  const learnerGrade = parseGrade(gradeBand);
  const inWindow = bank.items.filter((it) => {
    if (learnerGrade === null) return true;
    const g = parseGrade(it.gradeBand);
    if (g === null) return true;
    return Math.abs(g - learnerGrade) <= GRADE_WINDOW;
  });

  const bySubject = new Map<string, LoadedItem[]>();
  for (const it of inWindow) {
    const list = bySubject.get(it.subject) ?? [];
    list.push(it);
    bySubject.set(it.subject, list);
  }
  const chosen: LoadedItem[] = [];
  for (const [subject, list] of [...bySubject.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    // Nearest-grade first, then a deterministic rotation seeded by
    // (learnerId, subject) INSIDE each distance band — the same learner
    // always sees the same items (stable content hash) while different
    // learners spread across the band's pool.
    const distance = (it: LoadedItem) => {
      const g = parseGrade(it.gradeBand);
      return learnerGrade === null || g === null ? 0 : Math.abs(g - learnerGrade);
    };
    const sorted = [...list].sort(
      (a, b) => distance(a) - distance(b) || a.itemKey.localeCompare(b.itemKey),
    );
    const offset = hash32(`${params.learnerId}:${subject}`) % sorted.length;
    const take = Math.min(countPerSubject, sorted.length);
    // Rotate within the nearest `take * 2` candidates so selection stays
    // centred on the learner's band instead of wrapping to the window edge.
    const poolSize = Math.min(sorted.length, Math.max(take, take * 2));
    for (let i = 0; i < take; i++) {
      chosen.push(sorted[(offset + i) % poolSize]);
    }
  }
  const items = chosen.map((it) => toScored(it, gradeBand));
  return makeSnapshot({
    bankId: BASELINE_BANK_ID,
    bankVersion: bank.version,
    contentLanguage: "en",
    items,
  });
}

/** Test seam: clear the in-process frozen-bank cache. */
export function clearBankCacheForTest(): void {
  cache.clear();
}
