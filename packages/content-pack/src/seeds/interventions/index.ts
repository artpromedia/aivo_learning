import { ARTICULATION_INTERVENTIONS } from "./articulation.js";
import type { DraftIntervention, InterventionFlag } from "./build.js";
import { COMMUNICATION_INTERVENTIONS } from "./communication.js";
import { LITERACY_INTERVENTIONS } from "./literacy.js";
import { NUMBER_SENSE_INTERVENTIONS } from "./number-sense.js";
import { TRANSITION_INTERVENTION } from "./transition.js";

export { ARTICULATION_PRACTICE_SETS, SPANISH_ARTICULATION_OBSERVATION_NOTES, type ArticulationLocale, type WordPosition } from "./articulation.js";
export { type DraftIntervention, type InterventionFlag, type InterventionManipulatives } from "./build.js";
export { getNumberSenseManipulatives, numberSenseManipulativeSteps } from "./number-sense.js";

/** Authoring-only catalog. These drafts never enter the learner seed registry. */
export const INTERVENTION_DRAFT_PACKS: readonly DraftIntervention[] = [
  ...LITERACY_INTERVENTIONS,
  ...NUMBER_SENSE_INTERVENTIONS,
  ...COMMUNICATION_INTERVENTIONS,
  TRANSITION_INTERVENTION,
  ...ARTICULATION_INTERVENTIONS,
];

/** Opt in to exactly one track in an isolated authoring preview. Review and
 * normal publication are separate from this preview access. */
export function getInterventionDraftPack(
  id: string,
  previewFlags: Partial<Record<InterventionFlag, boolean>> = {},
): DraftIntervention | undefined {
  const draft = INTERVENTION_DRAFT_PACKS.find(({ pack }) => pack.id === id);
  return draft && previewFlags[draft.flag] === true ? draft : undefined;
}
