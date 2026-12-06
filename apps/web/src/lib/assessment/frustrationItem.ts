import type { ConstructQuestion } from "@aivo/prelearner/constructs";

/**
 * Shared 4-role closed frustration intake item (DV/AG4).
 *
 * The canonical persisted answer key is `attention.REG-04` across all four
 * assessor roles (`parent`, `caregiver`, `teacher`, `therapist`). Four of the
 * five closed choices map to existing support-profile frustration trigger
 * slots; "Too many choices" is intentionally left unmapped (no new slot).
 */
export const FRUSTRATION_INTAKE_SECTION = "attention" as const;
export const FRUSTRATION_CONSTRUCT_ID = "REG-04" as const;
export const FRUSTRATION_INTAKE_KEY = `${FRUSTRATION_INTAKE_SECTION}.${FRUSTRATION_CONSTRUCT_ID}` as const;

export const FRUSTRATION_INTAKE_OPTIONS = [
  "Loud sounds",
  "Waiting",
  "Changes in routine",
  "Too many choices",
  "Being rushed",
] as const;

export type FrustrationIntakeOption = (typeof FRUSTRATION_INTAKE_OPTIONS)[number];
export type FrustrationTriggerSlot = "loud_sound" | "waiting" | "unexpected_change" | "time_pressure";

export const FRUSTRATION_TRIGGER_SLOTS: Readonly<Record<FrustrationIntakeOption, FrustrationTriggerSlot | null>> = {
  "Loud sounds": "loud_sound",
  "Waiting": "waiting",
  "Changes in routine": "unexpected_change",
  "Too many choices": null,
  "Being rushed": "time_pressure",
};

export function frustrationIntakeQuestion(learnerName: string): ConstructQuestion {
  return {
    id: FRUSTRATION_CONSTRUCT_ID,
    label: "Frustration triggers",
    type: "multi",
    domain: "regulation",
    stem: `What tends to frustrate ${learnerName}?`,
    opts: [...FRUSTRATION_INTAKE_OPTIONS],
  };
}

export function mapFrustrationTriggers(selected: readonly string[]): FrustrationTriggerSlot[] {
  const mapped: FrustrationTriggerSlot[] = [];
  for (const choice of selected) {
    const slot = FRUSTRATION_TRIGGER_SLOTS[choice as FrustrationIntakeOption];
    if (slot && !mapped.includes(slot)) mapped.push(slot);
  }
  return mapped;
}
