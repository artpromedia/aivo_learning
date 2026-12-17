/**
 * Pure, zero-dependency client helpers for Learner Experience V2 (D7 / DV2-7).
 *
 * Kept React-free and DOM-free so both web (`apps/web`) and native mobile
 * (`apps/mobile` via `@/` alias) share the exact same 6-beat mapping,
 * capability-gating, and Muse `keyed_no_mastery` rules against Devin's
 * approved server contract (`switch-on/proposal-v2-eligibility.md`).
 */

export const V2_BEATS = ["start", "watch", "together", "my_turn", "extra", "show"] as const;
export type V2Beat = (typeof V2_BEATS)[number];

const SLOT_TO_V2_BEAT: Readonly<Record<string, V2Beat>> = {
  s1: "start",
  s2: "start",
  s3: "watch",
  s4: "together",
  s5: "my_turn",
  s6: "extra",
  s7: "show",
  s8: "show",
};

/**
 * D7 §2.1: Map server slot IDs (`s1`–`s8`) to the 6 V2 learner beats while
 * keeping server slot IDs and `LESSON_STAGES` unchanged.
 */
export function slotToV2Beat(slotId: string | null | undefined): V2Beat | null {
  if (typeof slotId !== "string") return null;
  return SLOT_TO_V2_BEAT[slotId] ?? null;
}

/**
 * D7-B2 / D7-B4: Advertise `learner_experience_v2: true` and
 * `supported_activity_contract: "v2"` ONLY when server-resolved
 * `learnerExperienceV2` is enabled and the session is not homework mode.
 * Fails closed to V1 (`{}`) otherwise.
 */
export function learnerExperienceV2Capabilities(
  enabled: boolean,
  mode?: "lesson" | "homework",
): { learner_experience_v2?: boolean; supported_activity_contract?: "v1" | "v2" } {
  if (enabled !== true || mode === "homework") return {};
  return {
    learner_experience_v2: true,
    supported_activity_contract: "v2",
  };
}

/**
 * D7-B6: Both `"unscored"` and Muse's `"keyed_no_mastery"` (`masteryDelta === 0`,
 * gentle `"tried"` feedback, zero `mastery_observations`) carry no graded score.
 */
export function isNoScoreActivity(scoring: string | null | undefined): boolean {
  return scoring === "unscored" || scoring === "keyed_no_mastery";
}

/** True when a served step carries the `generated-activity/v2` contract. */
export function isV2ActivityStep(step: { activity?: { contractVersion?: string } | null } | null | undefined): boolean {
  return step?.activity?.contractVersion === "generated-activity/v2";
}
