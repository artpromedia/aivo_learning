/**
 * Field-calibration feed for `assessment-bank-v3` (K12-7; owner item 3 / A3).
 *
 * Reads real learner responses from BOTH persistence paths that record
 * baseline answers:
 *   1. `adaptive_baseline_sessions` (`status = 'completed'`) whose `bankRef`
 *      explicitly names `assessment-bank-v3`, replaying `theta` along each
 *      session's `administered` trajectory (legacy `state.run.administered` and
 *      any `state.discovery.sections.*.run.administered`);
 *   2. `baseline_item_response_logs` rows whose `item_key` matches a v3 item
 *      and is not skipped (`skipped = false`).
 *
 * Delegates MLE 2-PL/3-PL parameter fitting to `@aivo/item-bank`
 * `fitBankItemsMle`, strictly enforcing `minSampleSize >= 30`. Any item below
 * the minimum sample threshold is refused and stays in `insufficient`.
 */
import {
  replayThetaTrajectory,
  type BaselineItem,
  type ItemResponse,
} from "@aivo/adaptive-baseline";
import {
  DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE,
  fitBankItemsMle,
  type FittedIrtItem,
  type InsufficientCalibrationItem,
  type IrtCalibrationTarget,
  type IrtObservation,
} from "@aivo/item-bank";

export interface V3CalibrationCatalogItem {
  itemKey: string;
  subject: string;
  skillId: string;
  responseKind: "multiple_choice" | "constructed";
  irt: { a: number; b: number; c: number };
}

export interface V3SessionRowInput {
  id: string;
  status: string;
  state: unknown;
}

export interface V3ResponseLogRowInput {
  itemKey: string;
  correct: boolean;
  skipped: boolean;
  thetaBefore: number;
}

export interface V3FieldCalibrationReport {
  bankId: "assessment-bank-v3";
  minSampleSize: number;
  sessionsInspected: number;
  v3SessionsUsed: number;
  responseLogsInspected: number;
  v3ResponseLogsMatched: number;
  observationsCollected: number;
  itemsTotal: number;
  fieldCalibratedCount: number;
  insufficientCount: number;
  fitted: FittedIrtItem[];
  insufficient: InsufficientCalibrationItem[];
}

interface PersistedV3SessionState {
  bankRef?: {
    bankId?: string;
    bankVersion?: string;
    itemPoolSnapshotHash?: string;
  };
  run?: {
    administered?: ItemResponse[];
  };
  discovery?: {
    sections?: Record<
      string,
      {
        run?: {
          administered?: ItemResponse[];
        };
      }
    >;
  };
}

function collectAdministeredRuns(state: PersistedV3SessionState): ItemResponse[][] {
  const runs: ItemResponse[][] = [];
  if (Array.isArray(state.run?.administered) && state.run.administered.length > 0) {
    runs.push(state.run.administered);
  }
  const sections = state.discovery?.sections;
  if (sections && typeof sections === "object") {
    for (const sec of Object.values(sections)) {
      if (Array.isArray(sec?.run?.administered) && sec.run.administered.length > 0) {
        runs.push(sec.run.administered);
      }
    }
  }
  return runs;
}

export function calibrateV3ItemsFromDbRows(params: {
  catalog: readonly V3CalibrationCatalogItem[];
  sessions: readonly V3SessionRowInput[];
  responseLogs: readonly V3ResponseLogRowInput[];
  minSampleSize?: number;
}): V3FieldCalibrationReport {
  const minSampleSize = Math.max(
    DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE,
    params.minSampleSize ?? DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE,
  );
  const catalogByKey = new Map(params.catalog.map((it) => [it.itemKey, it]));
  const baselinePool: BaselineItem[] = params.catalog.map((it) => ({
    id: it.itemKey,
    skillId: it.skillId,
    difficulty: it.irt.b,
    discrimination: it.irt.a,
    guessing: it.irt.c,
    modalities: ["visual"],
    lightReading: false,
    subjectId: it.subject,
  }));

  const observations: IrtObservation[] = [];
  let v3SessionsUsed = 0;

  for (const session of params.sessions) {
    if (session.status !== "completed") continue;
    const state = (session.state ?? {}) as PersistedV3SessionState;
    if (state.bankRef?.bankId !== "assessment-bank-v3") continue;
    const runs = collectAdministeredRuns(state);
    if (runs.length === 0) continue;

    let sessionUsed = false;
    for (const administered of runs) {
      for (const replayed of replayThetaTrajectory(administered, baselinePool)) {
        if (!catalogByKey.has(replayed.itemId)) continue;
        observations.push({
          itemKey: replayed.itemId,
          theta: replayed.thetaBefore,
          correct: replayed.correct,
        });
        sessionUsed = true;
      }
    }
    if (sessionUsed) v3SessionsUsed += 1;
  }

  let v3ResponseLogsMatched = 0;
  for (const log of params.responseLogs) {
    if (!catalogByKey.has(log.itemKey)) continue;
    v3ResponseLogsMatched += 1;
    observations.push({
      itemKey: log.itemKey,
      theta: log.thetaBefore,
      correct: log.correct,
      skipped: log.skipped,
    });
  }

  const targets: IrtCalibrationTarget[] = params.catalog.map((it) => ({
    itemKey: it.itemKey,
    c: it.irt.c,
    initialA: it.irt.a,
    initialB: it.irt.b,
  }));

  const fit = fitBankItemsMle(targets, observations, { minSampleSize });
  return {
    bankId: "assessment-bank-v3",
    minSampleSize,
    sessionsInspected: params.sessions.length,
    v3SessionsUsed,
    responseLogsInspected: params.responseLogs.length,
    v3ResponseLogsMatched,
    observationsCollected: observations.length,
    itemsTotal: params.catalog.length,
    fieldCalibratedCount: fit.fitted.length,
    insufficientCount: fit.insufficient.length,
    fitted: fit.fitted,
    insufficient: fit.insufficient,
  };
}
