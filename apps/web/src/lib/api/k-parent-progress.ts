/**
 * K4 parent-screen glue shared by web (`KParentProgressMount`) and mobile
 * (`KParentProgressMountNative`): the K switch read from the learner's
 * placement, and the pure projections of the K4 / PreK / K5 reads onto the
 * `KParentProgress` props.
 *
 * The K switch reads S1's additive placement fields DEFENSIVELY: a learner
 * is K when `measuredBand === "K"`; until S1 lands (no `measuredBand`), the
 * baseline `gradeBand === "K"` decides. `prek` is shown only when the
 * placement says the learner came up from PreK (`transitionedFromPreK`).
 */
import type { Result } from "../contracts/types";
import type { KPrekStatus, KResult, KSubjectProgress, KTryAtHomeTask } from "@/components/learner/kindergarten/kModel";
import type { BaselinePlacementsResult } from "./baseline-new";
import type { KProgressResult, KTryAtHomeTaskWire, PrekObservationsResult } from "./k-progress";
import { toKResult } from "./k-review";

/** S1's additive placement fields, read as optional until they exist. */
export interface KPlacementSwitch {
  isK: boolean;
  transitionedFromPreK: boolean;
}

export function kPlacementSwitch(placements: BaselinePlacementsResult | undefined | null): KPlacementSwitch {
  if (!placements) return { isK: false, transitionedFromPreK: false };
  const extended = placements as BaselinePlacementsResult & {
    measuredBand?: string | null;
    transitionedFromPreK?: { at?: string } | null;
  };
  const measured = typeof extended.measuredBand === "string" ? extended.measuredBand : null;
  const isK = measured !== null ? measured === "K" : placements.gradeBand === "K";
  return { isK, transitionedFromPreK: isK && extended.transitionedFromPreK != null && typeof extended.transitionedFromPreK === "object" };
}

/** K4 → the subjects prop. An `unavailable` tutor feed is the screen's failed state (retry), never an empty "no work yet". */
export function kSubjectsResult(r: Result<KProgressResult>): KResult<KSubjectProgress[]> {
  const k = toKResult(r);
  if (!k.ok) return k;
  if (k.data.source.tutorEvidence !== "ok") return { ok: false, status: 503, error: "tutor_evidence_unavailable" };
  return { ok: true, data: k.data.subjects };
}

/** PreK statuses → the prek prop; `title` is resolved by the caller (translated subject names). */
export function kPrekResult(
  r: Result<PrekObservationsResult>,
  titleOf: (subject: string) => string,
): KResult<{ subject: string; title: string; status: KPrekStatus }[]> {
  const k = toKResult(r);
  if (!k.ok) return k;
  return {
    ok: true,
    data: Object.entries(k.data.statuses)
      .map(([subject, status]) => ({ subject, title: titleOf(subject), status }))
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
}

/** K5 tasks → the tryAtHome prop. */
export function kTryAtHomeResult(r: Result<{ tasks: KTryAtHomeTaskWire[] }>): KResult<KTryAtHomeTask[]> {
  const k = toKResult(r);
  if (!k.ok) return k;
  return { ok: true, data: k.data.tasks.map((t) => ({ taskId: t.taskId, title: t.title, body: t.body })) };
}
