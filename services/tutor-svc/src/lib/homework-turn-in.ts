/**
 * Homework ink turn-in (LJ WS5 item 9, the WS7 turn-in contract, LJ-D6).
 *
 * The learner turns in the working they drew on one confirmed question
 * (homework-ink/1, saved through PUT .../ink) together with the answer they
 * CONFIRM through the step's normal input: typed, number pad, a choice, or
 * spoken. That confirmed answer, and only it, is judged. The strokes are
 * kept as evidence of working and are never read for an answer; an optional
 * recognition (a future owned recognizer's reading, with its confidence) is
 * recorded as evidence and never scored. Nothing here calls a model.
 *
 * Judging: the confirmed answer is compared with an answer the server can
 * trust (`solutionGroundTruth`: the deterministic solver, or a key of
 * authoritative origin). With none, the verdict is `not_checked`, never a
 * guess and never the model-proposed key. The key itself is never returned.
 *
 * The record is kept on the session (`runtimeState.turnIns[item]`, the last
 * ten), under the same retention and erasure as the session. A turn-in on
 * the question as it reads now counts as an attempt with work shown (the
 * reveal's verified attempt, LJ-D3) and completes the SOLVE step (HW-05).
 *
 * The payload shape is `work-turn-in/1` (lib/homework-contracts.ts), defined
 * here until the lesson-shell contract lands; the WS7 owner is asked to
 * match it or tell us the difference.
 */
import { learnerOfferedKey } from "@aivo/answer-withholding";
import {
  CONFIRMED_ANSWER_INPUT_MODES,
  HOMEWORK_TURN_IN_CONTRACT,
  TURN_IN_WORK_MODES,
  WORK_TURN_IN_CONTRACT,
  type HomeworkTurnInJudgement,
  type HomeworkTurnInResult,
  type WorkTurnIn,
} from "./homework-contracts.js";
import { solutionGroundTruth, type SolutionItem } from "./homework-solution-reveal.js";
import type { HomeworkActor } from "./homework-work.js";

export const TURN_IN_HISTORY = 10;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export interface TurnInRefusal {
  status: 400 | 409 | 422;
  body: Record<string, unknown>;
}

const invalid = (where: string): TurnInRefusal => ({
  status: 400,
  body: { error: "That turn-in could not be read.", code: "invalid_turn_in", where, retryable: false },
});

/** Read a work-turn-in/1 body, or say why not. Unknown keys are refused. */
export function parseWorkTurnIn(value: unknown): { ok: true; turnIn: WorkTurnIn } | { ok: false; refusal: TurnInRefusal } {
  if (!isRecord(value) || value.contract !== WORK_TURN_IN_CONTRACT) {
    return { ok: false, refusal: { status: 422, body: { error: "Only work-turn-in/1 can be turned in here.", code: "turn_in_contract_unsupported", accepted: [WORK_TURN_IN_CONTRACT], retryable: false } } };
  }
  const extra = Object.keys(value).find((k) => !["contract", "workMode", "strokesRef", "confirmedAnswer", "recognition", "supported"].includes(k));
  if (extra) return { ok: false, refusal: invalid(extra) };
  if (!(TURN_IN_WORK_MODES as readonly unknown[]).includes(value.workMode)) return { ok: false, refusal: invalid("workMode") };
  const ref = value.strokesRef;
  if (
    !isRecord(ref) ||
    Object.keys(ref).some((k) => !["kind", "artifactId", "artifactRevision"].includes(k)) ||
    ref.kind !== "ink" ||
    typeof ref.artifactId !== "string" ||
    !ref.artifactId ||
    ref.artifactId.length > 200 ||
    !Number.isInteger(ref.artifactRevision) ||
    (ref.artifactRevision as number) < 1
  ) {
    return { ok: false, refusal: invalid("strokesRef") };
  }
  const answer = value.confirmedAnswer;
  if (
    !isRecord(answer) ||
    Object.keys(answer).some((k) => !["text", "inputMode"].includes(k)) ||
    typeof answer.text !== "string" ||
    !answer.text.trim() ||
    answer.text.length > 400 ||
    !(CONFIRMED_ANSWER_INPUT_MODES as readonly unknown[]).includes(answer.inputMode)
  ) {
    // LJ-D6: without the learner's own confirmed answer nothing is judged.
    return { ok: false, refusal: { status: 422, body: { error: "Tell us your answer to turn this in.", code: "turn_in_answer_required", retryable: false } } };
  }
  let recognition: WorkTurnIn["recognition"] = null;
  if (value.recognition !== undefined && value.recognition !== null) {
    const r = value.recognition;
    if (
      !isRecord(r) ||
      typeof r.text !== "string" ||
      r.text.length > 400 ||
      typeof r.confidence !== "number" ||
      !(r.confidence >= 0 && r.confidence <= 1)
    ) {
      return { ok: false, refusal: invalid("recognition") };
    }
    recognition = { text: r.text, confidence: r.confidence };
  }
  if (typeof value.supported !== "boolean") return { ok: false, refusal: invalid("supported") };
  return {
    ok: true,
    turnIn: {
      contract: WORK_TURN_IN_CONTRACT,
      workMode: value.workMode as WorkTurnIn["workMode"],
      strokesRef: { kind: "ink", artifactId: ref.artifactId, artifactRevision: ref.artifactRevision as number },
      confirmedAnswer: { text: answer.text.trim(), inputMode: answer.inputMode as WorkTurnIn["confirmedAnswer"]["inputMode"] },
      recognition,
      supported: value.supported,
    },
  };
}

/** Judge the learner-confirmed answer against an answer the server trusts, or say it was not checked. */
export function judgeTurnIn(item: SolutionItem | null, confirmedAnswer: string): { judged: HomeworkTurnInJudgement; basis: HomeworkTurnInResult["basis"] } {
  const truth = item ? solutionGroundTruth(item) : null;
  if (!truth) return { judged: "not_checked", basis: null };
  let matches = false;
  try {
    matches = learnerOfferedKey(confirmedAnswer, { expectedAnswer: truth.answer, problemText: item?.text ?? null, choices: item?.choices ?? null });
  } catch {
    return { judged: "not_checked", basis: null };
  }
  return { judged: matches ? "matches" : "does_not_match", basis: truth.source };
}

/** One stored turn-in. The confirmed answer is the learner's own work; the key is never stored here. */
export interface HomeworkTurnInRecord {
  contract: typeof HOMEWORK_TURN_IN_CONTRACT;
  itemNumber: string;
  questionId: string | null;
  questionRevision: number;
  workMode: WorkTurnIn["workMode"];
  strokesRef: WorkTurnIn["strokesRef"];
  confirmedAnswer: WorkTurnIn["confirmedAnswer"];
  /** Evidence only: what a recognizer read and how sure it was. Never scored. */
  recognition: WorkTurnIn["recognition"];
  supported: boolean;
  judged: HomeworkTurnInJudgement;
  basis: HomeworkTurnInResult["basis"];
  at: string;
  by: HomeworkActor;
}

export function turnInsOf(runtimeState: unknown, itemNumber?: string): HomeworkTurnInRecord[] {
  const all = isRecord(runtimeState) && isRecord(runtimeState.turnIns) ? runtimeState.turnIns : {};
  const lists = itemNumber === undefined ? Object.values(all) : [all[itemNumber]];
  return lists.flatMap((list) =>
    Array.isArray(list) ? list.filter((r): r is HomeworkTurnInRecord => isRecord(r) && r.contract === HOMEWORK_TURN_IN_CONTRACT) : [],
  );
}

export function withTurnIn(runtimeState: unknown, entry: HomeworkTurnInRecord): Record<string, unknown> {
  const base = isRecord(runtimeState) ? runtimeState : {};
  const all = isRecord(base.turnIns) ? base.turnIns : {};
  const list = turnInsOf(base, entry.itemNumber);
  return { ...base, turnIns: { ...all, [entry.itemNumber]: [...list, entry].slice(-TURN_IN_HISTORY) } };
}

/** Turn-ins on the item's question as it reads now: each is an attempt with work shown. */
export function currentTurnIns(runtimeState: unknown, itemNumber: string, questionRevision: number | null | undefined): number {
  return turnInsOf(runtimeState, itemNumber).filter((r) => questionRevision == null || r.questionRevision === questionRevision).length;
}

export function turnInResult(entry: HomeworkTurnInRecord): HomeworkTurnInResult {
  return {
    contract: HOMEWORK_TURN_IN_CONTRACT,
    itemNumber: entry.itemNumber,
    questionRevision: entry.questionRevision,
    judged: entry.judged,
    basis: entry.basis,
    scoredOn: "confirmed_answer",
    supported: entry.supported,
    strokesRef: entry.strokesRef,
  };
}
