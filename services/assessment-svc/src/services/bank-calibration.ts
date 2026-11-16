/**
 * Bank calibration feed (Phase 1, G3).
 *
 * Turns completed `adaptive_baseline_sessions` rows into the calibration
 * input `@aivo/item-bank` `calibrateDifficulties` consumes:
 *
 *   session.state.run.administered  --replayThetaTrajectory-->  (itemId, correct, thetaBefore)
 *
 * Sessions are only used when their pinned bank snapshot hash matches the
 * snapshot being calibrated — responses collected against drifted item
 * parameters would poison the estimates. A session that pinned NO pool hash
 * is not used either (K12-7): it cannot say which item version it answered —
 * the retired client-authoritative route kept no `bankRef`, and its items
 * came from the client — and it used to be counted as if it matched. The
 * output is a REPORT; writing
 * updated difficulties back into the authored bank is a deliberate,
 * reviewed second step (item-bank import flow), never automatic.
 *
 * K-T4: a report is for ONE language. Every response takes the language of
 * the item it answered (a translated placement item states its own), and
 * only items and responses in the report's language are calibrated:
 * difficulty statistics are never pooled across languages. Responses in
 * other languages are counted and never used. An English report (the
 * default) is exactly what it was before K-T4. A locale's own parameters,
 * once reviewed, belong in that locale's variant record
 * (`placement.calibration`), never in the English bank row.
 */
import { snapshotFingerprintsEqual } from "@aivo/aivo-intelligence-contracts";
import { replayThetaTrajectory, type ItemResponse } from "@aivo/adaptive-baseline";
import {
  CALIBRATION_SOURCE_LANGUAGE,
  calibrateDifficulties,
  type CalibrationOptions,
  type CalibrationResponse,
  type CalibrationUpdate,
} from "@aivo/item-bank";
import { bankBaselineItems, itemContentLanguage, type BankSnapshot } from "./baseline-bank.js";

/** The state jsonb persisted by baseline-session.ts. */
interface PersistedSessionState {
  run?: {
    administered?: ItemResponse[];
    readingDifficulty?: boolean;
  };
  bankRef?: { itemPoolSnapshotHash?: string };
}

export interface CalibrationReport {
  snapshotHash: string;
  /** The language this report's statistics belong to. */
  language: string;
  sessionsSeen: number;
  sessionsUsed: number;
  sessionsSkippedDriftedBank: number;
  /** Sessions with responses but no pinned pool hash: never evidence for any item version. */
  sessionsSkippedUnpinned: number;
  responsesUsed: number;
  /** Responses to items in another language: never part of this report's statistics. */
  responsesOtherLanguage: number;
  updates: CalibrationUpdate[];
}

/**
 * Build the calibration report for one bank snapshot from raw session
 * states (the caller queries `adaptive_baseline_sessions` for
 * status='completed' rows and hands over the `state` jsonb values).
 */
export function calibrationReportForSnapshot(
  snapshot: BankSnapshot,
  sessionStates: readonly unknown[],
  options: CalibrationOptions = {},
  scope: { language?: string } = {},
): CalibrationReport {
  const language = scope.language ?? CALIBRATION_SOURCE_LANGUAGE;
  const bank = bankBaselineItems(snapshot);
  const languageOf = new Map(snapshot.items.map((it) => [it.baseline.id, itemContentLanguage(snapshot, it)]));
  const responses: CalibrationResponse[] = [];
  let used = 0;
  let drifted = 0;
  let unpinned = 0;
  let otherLanguage = 0;

  for (const raw of sessionStates) {
    const state = (raw ?? {}) as PersistedSessionState;
    const administered = state.run?.administered;
    if (!Array.isArray(administered) || administered.length === 0) continue;
    const pinnedHash = state.bankRef?.itemPoolSnapshotHash;
    if (typeof pinnedHash !== "string" || pinnedHash.length === 0) {
      unpinned += 1;
      continue;
    }
    if (!snapshotFingerprintsEqual(pinnedHash, snapshot.itemPoolSnapshotHash)) {
      drifted += 1;
      continue;
    }
    // θ is the learner's, replayed over every answer of the run whatever its
    // language; each response then belongs to its item's language only.
    for (const r of replayThetaTrajectory(administered, bank)) {
      const itemLanguage = languageOf.get(r.itemId) ?? CALIBRATION_SOURCE_LANGUAGE;
      if (itemLanguage !== language) {
        otherLanguage += 1;
        continue;
      }
      responses.push({ ...r, language: itemLanguage });
    }
    used += 1;
  }

  const updates = calibrateDifficulties(
    responses,
    bank
      .filter((it) => (languageOf.get(it.id) ?? CALIBRATION_SOURCE_LANGUAGE) === language)
      .map((it) => ({ id: it.id, difficulty: it.difficulty, language })),
    options,
  );

  return {
    snapshotHash: snapshot.itemPoolSnapshotHash,
    language,
    sessionsSeen: sessionStates.length,
    sessionsUsed: used,
    sessionsSkippedDriftedBank: drifted,
    sessionsSkippedUnpinned: unpinned,
    responsesUsed: responses.length,
    responsesOtherLanguage: otherLanguage,
    updates,
  };
}
