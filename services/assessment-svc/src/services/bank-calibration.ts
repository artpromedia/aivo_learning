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
 * parameters would poison the estimates. The output is a REPORT; writing
 * updated difficulties back into the authored bank is a deliberate,
 * reviewed second step (item-bank import flow), never automatic.
 */
import { snapshotFingerprintsEqual } from "@aivo/aivo-intelligence-contracts";
import { replayThetaTrajectory, type ItemResponse } from "@aivo/adaptive-baseline";
import {
  calibrateDifficulties,
  type CalibrationOptions,
  type CalibrationResponse,
  type CalibrationUpdate,
} from "@aivo/item-bank";
import { bankBaselineItems, type BankSnapshot } from "./baseline-bank.js";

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
  sessionsSeen: number;
  sessionsUsed: number;
  sessionsSkippedDriftedBank: number;
  responsesUsed: number;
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
): CalibrationReport {
  const bank = bankBaselineItems(snapshot);
  const responses: CalibrationResponse[] = [];
  let used = 0;
  let drifted = 0;

  for (const raw of sessionStates) {
    const state = (raw ?? {}) as PersistedSessionState;
    const administered = state.run?.administered;
    if (!Array.isArray(administered) || administered.length === 0) continue;
    if (
      state.bankRef?.itemPoolSnapshotHash &&
      !snapshotFingerprintsEqual(state.bankRef.itemPoolSnapshotHash, snapshot.itemPoolSnapshotHash)
    ) {
      drifted += 1;
      continue;
    }
    responses.push(...replayThetaTrajectory(administered, bank));
    used += 1;
  }

  const updates = calibrateDifficulties(
    responses,
    bank.map((it) => ({ id: it.id, difficulty: it.difficulty })),
    options,
  );

  return {
    snapshotHash: snapshot.itemPoolSnapshotHash,
    sessionsSeen: sessionStates.length,
    sessionsUsed: used,
    sessionsSkippedDriftedBank: drifted,
    responsesUsed: responses.length,
    updates,
  };
}
