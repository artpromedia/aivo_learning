/**
 * EC-SCI-CELLS@v1 — "Let's see where to start" for plant and animal cells
 * (Child-Profile Adaptive Teaching pack — finding A03, prompt B4, J1(a)).
 *
 * Checks ONLY the prior ideas the cells lesson builds on — living things
 * are made of cells; a part can have a job; a boundary separates inside
 * from outside — so a learner who already has them skips that teaching and
 * one who doesn't gets it first. Items never teach the answer before the
 * response is recorded, and every item offers "I'm not sure yet", which is
 * recorded as not-yet-known (never as wrong and never as a guess).
 *
 * Responses are tap / keyboard selection; the prompt may be read aloud
 * (taskSet "auditory") without changing the construct — this checks science
 * ideas, not decoding. No timing and no dragging are involved.
 *
 * GOVERNANCE: draft_pending_review. Item count (2 per construct), the
 * all-correct rule for `met` and the any-incorrect rule for `gap` are
 * engineering defaults, NOT psychometrically validated and NOT approved by
 * the measurement owner; the evidence this produces is `provisional`, a
 * starting point the lesson's own checks can overturn.
 */

export const UNSURE_CHOICE_ID = "unsure" as const;

export interface ConceptChoiceTask {
  taskId: string;
  constructId: string;
  kind: "concept_choice";
  /** "read_aloud" when the access check confirmed audio; "visual" otherwise. */
  modality: "visual" | "read_aloud";
  prompt: string;
  options: { id: string; label: string }[];
  /** The option id that records "I'm not sure yet" (always offered). */
  unsureOptionId: typeof UNSURE_CHOICE_ID;
}

interface ItemDef {
  taskId: string;
  constructId: string;
  prompt: string;
  options: { id: string; label: string }[];
  key: string;
}

const ITEMS: ItemDef[] = [
  {
    taskId: "sc1",
    constructId: "living_things_made_of_cells",
    prompt: "Which of these is made of cells?",
    options: [
      { id: "a", label: "An oak tree" },
      { id: "b", label: "A glass marble" },
      { id: "c", label: "A metal spoon" },
    ],
    key: "a",
  },
  {
    taskId: "sc2",
    constructId: "part_has_function",
    prompt: "A bird's beak is one of its parts. What is a beak's job?",
    options: [
      { id: "a", label: "Picking up and eating food" },
      { id: "b", label: "Parts of a bird don't have jobs" },
      { id: "c", label: "Keeping the bird's feet warm" },
    ],
    key: "a",
  },
  {
    taskId: "sc3",
    constructId: "boundary_idea",
    prompt: "A fence around a garden is a boundary. What does a boundary do?",
    options: [
      { id: "a", label: "It separates the inside from the outside" },
      { id: "b", label: "It makes the garden grow faster" },
      { id: "c", label: "It tells the plants what to do" },
    ],
    key: "a",
  },
  {
    taskId: "sc4",
    constructId: "living_things_made_of_cells",
    prompt: "A mushroom is growing on a log. Is the mushroom made of cells?",
    options: [
      { id: "a", label: "Yes — it is a living thing" },
      { id: "b", label: "No — only animals are made of cells" },
      { id: "c", label: "No — only things that move are made of cells" },
    ],
    key: "a",
  },
  {
    taskId: "sc5",
    constructId: "part_has_function",
    prompt: "Roots are one part of a plant. What job do roots do?",
    options: [
      { id: "a", label: "Take in water from the soil" },
      { id: "b", label: "Give the flower its color" },
      { id: "c", label: "Roots don't have a job" },
    ],
    key: "a",
  },
  {
    taskId: "sc6",
    constructId: "boundary_idea",
    prompt: "A balloon is inside a cardboard box. Which layer is on the outside?",
    options: [
      { id: "a", label: "The box" },
      { id: "b", label: "The balloon" },
      { id: "c", label: "They are the same layer" },
    ],
    key: "a",
  },
];

/** Construct → the prerequisite node it is evidence for (cells bundle overlay). */
export const SCIENCE_CELLS_CONSTRUCT_SKILLS: Record<string, string> = {
  living_things_made_of_cells: "ngss.MS-LS1-1.g6",
  part_has_function: "aivo.sci.structure-function",
  boundary_idea: "aivo.sci.boundary-idea",
};

export function scienceCellsSequence(taskSet: "auditory" | "visual"): ConceptChoiceTask[] {
  const modality = taskSet === "auditory" ? "read_aloud" : "visual";
  return ITEMS.map((d) => ({
    taskId: d.taskId,
    constructId: d.constructId,
    kind: "concept_choice" as const,
    modality,
    prompt: d.prompt,
    options: [...d.options, { id: UNSURE_CHOICE_ID, label: "I'm not sure yet" }],
    unsureOptionId: UNSURE_CHOICE_ID,
  }));
}

export function scienceCellsConstructFor(taskId: string): string | null {
  return ITEMS.find((d) => d.taskId === taskId)?.constructId ?? null;
}

/**
 * Server-side scoring. `true`/`false` for a real answer; `null` for
 * "I'm not sure yet" (a valid, recorded response that is not a miss);
 * `undefined` for an option id the item does not offer (client defect).
 */
export function scoreScienceCellsChoice(taskId: string, choiceId: string): boolean | null | undefined {
  const item = ITEMS.find((d) => d.taskId === taskId);
  if (!item) return undefined;
  if (choiceId === UNSURE_CHOICE_ID) return null;
  if (!item.options.some((o) => o.id === choiceId)) return undefined;
  return choiceId === item.key;
}

export type ConstructEvidenceState = "met" | "gap" | "unknown";

/**
 * Versioned mapping from one construct's recorded responses to the
 * prerequisite-walk evidence state: every item answered and correct → met;
 * any incorrect or "not sure" → gap (teach it); otherwise (nothing valid,
 * or too few valid responses) → unknown — insufficient, never "met".
 */
export const SCIENCE_CELLS_EVIDENCE_RULE = "ec-sci-cells-evidence/1" as const;
export function scienceCellsConstructState(args: {
  validCount: number;
  correctCount: number;
  itemsPerConstruct: number;
}): ConstructEvidenceState {
  if (args.validCount === 0) return "unknown";
  if (args.correctCount < args.validCount) return "gap";
  if (args.validCount >= args.itemsPerConstruct) return "met";
  return "unknown";
}

export const SCIENCE_CELLS_ITEMS_PER_CONSTRUCT = 2;
