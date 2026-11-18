/**
 * EC-SCI-ECOSYSTEMS@v1 — entry check for `science.ecosystems.matter-energy`
 * diagnosing the Grade 5 `ngss.5-PS1-1` particle-matter prerequisite before
 * serving the Grade 7 ecosystems lesson.
 */
import { ECOSYSTEMS_PREREQ_SKILL_ID } from "../concepts/science-ecosystems-bundle.js";
import { UNSURE_CHOICE_ID, type ConceptChoiceTask } from "./science-cells.js";

export const SCIENCE_ECOSYSTEMS_EVIDENCE_RULE = "EC-SCI-ECOSYSTEMS@v1" as const;

export const SCIENCE_ECOSYSTEMS_CONSTRUCT_SKILLS: Readonly<Record<string, string>> = {
  particle_matter_conservation: ECOSYSTEMS_PREREQ_SKILL_ID,
};

interface ItemDef {
  taskId: string;
  constructId: string;
  prompt: string;
  options: { id: string; label: string }[];
  key: string;
}

const ITEMS: ItemDef[] = [
  {
    taskId: "se1",
    constructId: "particle_matter_conservation",
    prompt: "A sealed glass flask holds damp leaves as they slowly release invisible gas. What happens to the flask's total mass on a digital balance?",
    options: [
      { id: "a", label: "It stays the same because gas is still made of matter particles trapped inside" },
      { id: "b", label: "It drops because gases have zero mass" },
      { id: "c", label: "It increases because gas expands" },
    ],
    key: "a",
  },
  {
    taskId: "se2",
    constructId: "particle_matter_conservation",
    prompt: "Salt dissolves in warm water until the liquid looks completely clear. According to a particle model, where is the salt?",
    options: [
      { id: "a", label: "Separated into salt particles too small to see, still carrying mass in the water" },
      { id: "b", label: "Gone completely once the crystals stop reflecting light" },
      { id: "c", label: "Turned into heat energy" },
    ],
    key: "a",
  },
];

export function scienceEcosystemsSequence(taskSet: "auditory" | "visual"): ConceptChoiceTask[] {
  const modality = taskSet === "auditory" ? "read_aloud" : "visual";
  return ITEMS.map((item) => ({
    taskId: item.taskId,
    constructId: item.constructId,
    kind: "concept_choice",
    modality,
    prompt: item.prompt,
    options: [...item.options, { id: UNSURE_CHOICE_ID, label: "I'm not sure yet" }],
    unsureOptionId: UNSURE_CHOICE_ID,
  }));
}

export function scienceEcosystemsConstructFor(taskId: string): string | undefined {
  return ITEMS.find((i) => i.taskId === taskId)?.constructId;
}

export function scoreScienceEcosystemsChoice(taskId: string, choiceId: string): boolean | null | undefined {
  const item = ITEMS.find((i) => i.taskId === taskId);
  if (!item) return undefined;
  if (choiceId === UNSURE_CHOICE_ID) return null;
  if (!item.options.some((o) => o.id === choiceId)) return undefined;
  return choiceId === item.key;
}
