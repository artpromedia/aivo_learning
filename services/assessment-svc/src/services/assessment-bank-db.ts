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
import { and, eq } from "drizzle-orm";
import { assessmentBankVersions, assessmentBankItems } from "@aivo/db";
import { makeSnapshot, type BankSnapshot, type ScoredBankItem } from "./baseline-bank.js";
import { difficultyForItem } from "./baseline-difficulty.js";
import { assessBankCoverage, BankInsufficientError } from "./baseline-bank-readiness.js";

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

/** Load the latest FROZEN bank version + items (cached; immutable). */
export async function loadFrozenBank(db: any, bankId = BASELINE_BANK_ID): Promise<LoadedBank | null> {
  if (cache.has(bankId)) return cache.get(bankId)!;
  const [version] = await db
    .select()
    .from(assessmentBankVersions)
    .where(and(eq(assessmentBankVersions.bankId, bankId), eq(assessmentBankVersions.frozen, true)))
    .orderBy(assessmentBankVersions.version)
    .limit(1);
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
  const { difficulty, discrimination } = difficultyForItem({
    skillId: item.skillId,
    learnerGradeBand,
    authoredIrt: { a: item.irtA, b: item.irtB },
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
      subjectId: item.subject,
    },
    prompt: item.prompt,
    choices: item.choices,
    surface: item.surface,
    answerKey: item.answerKey,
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

  const bySubject = new Map<string, LoadedItem[]>();
  for (const it of bank.items) {
    const list = bySubject.get(it.subject) ?? [];
    list.push(it);
    bySubject.set(it.subject, list);
  }
  const chosen: LoadedItem[] = [];
  for (const [subject, list] of [...bySubject.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    // Deterministic rotation seeded by (learnerId, subject) so the same learner
    // always sees the same items (stable content hash) but different learners
    // spread across the pool.
    const sorted = [...list].sort((a, b) => a.itemKey.localeCompare(b.itemKey));
    const offset = hash32(`${params.learnerId}:${subject}`) % sorted.length;
    for (let i = 0; i < Math.min(countPerSubject, sorted.length); i++) {
      chosen.push(sorted[(offset + i) % sorted.length]);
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
