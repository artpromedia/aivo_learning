import {
  parseDiscoveryAnswer,
  parseDiscoveryDraft,
  type DiscoveryActivity,
  type DiscoveryAnswer,
} from "@aivo/aivo-intelligence-contracts";
import type { DiscoveryWork } from "../lib/prelearner/secureDraftChunks";

export function freshWork(attemptId: string): DiscoveryWork {
  return { answer: null, numberText: "", submitted: false, attemptId };
}
export function validAnswer(
  activity: DiscoveryActivity,
  work: DiscoveryWork,
): DiscoveryAnswer | null {
  const { kind } = activity.interaction;
  let answer = work.answer;
  if (
    answer?.kind !== "unavailable" &&
    (kind === "number" || kind === "numberLine")
  ) {
    const text = work.numberText.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    answer = { kind, value: Number(text) };
  }
  try {
    return parseDiscoveryAnswer(answer, activity);
  } catch {
    return null;
  }
}
export function chooseId(ids: string[], id: string, limit: number): string[] {
  if (ids.includes(id)) return ids.filter((value) => value !== id);
  if (limit === 1) return [id];
  return ids.length < limit ? [...ids, id] : ids;
}

/** Preserve partially built order/group/ink answers for a different authenticated device.
 * Numeric fragments such as "-" are not portable numbers and remain in the secure device copy. */
export function portableDraft(
  activity: DiscoveryActivity,
  work: DiscoveryWork,
): DiscoveryAnswer | undefined {
  if (work.submitted) return undefined;
  const kind = activity.interaction.kind;
  const raw =
    kind === "number" || kind === "numberLine"
      ? validAnswer(activity, work)
      : work.answer;
  if (!raw) return undefined;
  try {
    return parseDiscoveryDraft(raw, activity);
  } catch {
    return undefined;
  }
}
