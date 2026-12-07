import { buildIntervention, keyed, observe, type InterventionManipulatives, type PracticeStep, type Routine } from "./build.js";

const number = (value: number): string => String(value);
const symbolic = (step: PracticeStep): PracticeStep => ({ ...step, representation: "symbolic" });
const pictorial = (step: PracticeStep): PracticeStep => ({ ...step, representation: "pictorial" });
function concrete(
  step: PracticeStep, noun: string, count: number, targetLabels: readonly string[],
): PracticeStep {
  const items = Array.from({ length: count }, (_, index) => ({
    id: `piece-${index + 1}`, label: `${noun} ${index + 1}`,
  }));
  return {
    ...step,
    representation: "concrete",
    manipulatives: {
      items,
      targets: targetLabels.map((label, index) => ({ id: `mark-${index + 1}`, label })),
      placements: Object.fromEntries(items.map(({ id }) => [id, null])),
    },
  };
}

interface NumberContext {
  work: string;
  token: string;
  lineStep: number;
  a: number;
  b: number;
}

function numberSenseRoutines({ work, token, lineStep, a, b }: NumberContext): Routine[] {
  const medium = a + lineStep;
  const end = a + 2 * lineStep;
  return [
    {
      id: "subitizing",
      title: "Recognize small groups",
      objective: "Recognize small groups of objects and explain a grouped quantity without a speed requirement.",
      model: `At ${work}, arrange three ${token} in a row and two below. Explain that two familiar groups, three and two, make five. Keep the layout available.`,
      visual: "● ● ● | ● ● | Three and two groups make five",
      guided: concrete(observe(`Move five ${token} into one group of three and one group of two. Show the combined quantity by pointing, selecting or telling.`), "Counter", 5, ["Group one", "Group two"]),
      independent: pictorial(keyed("This diagram shows ● ● above ● ●. How many dots are in both rows?", "4", "2", "5")),
      check: symbolic(keyed("What is 3 plus 1?", "4", "3", "5")),
      reteach: "Make a row of two counters with one more below it. Point to each group before naming the total. Let the learner rearrange them.",
      transfer: observe(`With a new layout at ${work}, show a group of four as two smaller groups of your choice. Explain or select the total.`),
      assess: observe("Build or draw a group of five that can be seen as two smaller groups. Show the group sizes and their total."),
    },
    {
      id: "magnitude",
      title: "Compare quantities",
      objective: "Compare quantities by matching them one-to-one and verify the comparison with numerals.",
      model: `At ${work}, make rows of ${a} and ${b} ${token}. Match one from each row until the shorter row runs out. The row with unmatched objects has more.`,
      visual: `${a} counters and ${b} counters | Match one to one | Check which row has extras`,
      guided: concrete(observe(`Pair ${a} ${token} from one tray with ${b} from another tray. Show which tray has extras.`), "Counter", a + b, ["First row", "Second row"]),
      independent: pictorial(keyed("A diagram shows ● ● ● ● ● and ○ ○ ○. Which row has more items?", "The first row", "The second row", "Both are equal")),
      check: symbolic(keyed(`Which numeral is larger: ${a} or ${b}?`, number(Math.max(a, b)), number(Math.min(a, b)), "They are equal")),
      reteach: "Put three counters in one row and two in another. Align the rows at one end so each pair is clear. Point to the unpaired counter.",
      transfer: observe(`At ${work}, two trays contain seven and four parts. Compare the trays using objects, a drawing or numerals. Show how you checked.`),
      assess: observe("Compare six and eight. Show which quantity is larger and demonstrate why with matching objects, a diagram or numbers."),
    },
    {
      id: "number-line",
      title: "Use equally spaced number markers",
      objective: "Locate and label the missing equally spaced value between two marked values.",
      model: `At ${work}, mark three equally spaced points on a strip. Label them ${a}, ${medium}, and ${end}. The spacing stands for equal jumps of ${lineStep}.`,
      visual: `${a}  ─────  ${medium}  ─────  ${end} | Each jump is ${lineStep}`,
      guided: concrete(observe(`Move a clip along three equally spaced marks from ${a} to ${end}. Stop at the center and count forward by ${lineStep}.`), "Clip", 1, [`Start: ${a}`, "Center", `End: ${end}`]),
      independent: pictorial(keyed(`An evenly spaced number line shows ${a} —— ? —— ${end}. Which number is at the middle mark?`, number(medium), number(a), number(end))),
      check: symbolic(keyed(`Start at ${end} and add one equal step of ${lineStep}. Which number comes next?`, number(end + lineStep), number(medium), number(end))),
      reteach: "Build a three-mark line labelled 0, 2 and 4. Move a clip one mark at a time and say, select or point to the value. Then cover the midpoint label.",
      transfer: observe(`A new measurement strip at ${work} runs from ${lineStep} to ${lineStep * 3} with two equal jumps. Mark the middle value and show how you found it.`),
      assess: observe(`Place the missing mark between ${b} and ${b + 2 * lineStep} on a fresh three-mark strip. Show how the two jumps match.`),
    },
    {
      id: "compose-and-split",
      title: "Compose and split a quantity",
      objective: "Find a missing part that combines with a known part to make a target total.",
      model: `At ${work}, count four ${token} into a tray with room for seven. Use the empty spots to work out how many more are needed. Show four and three together make seven.`,
      visual: "Four items in seven spots | Three spots remain | 4 + 3 = 7",
      guided: concrete(observe(`Build five ${token} in a tray with eight spots. Show the number of open spots without removing the five filled positions.`), "Counter", 5, Array.from({ length: 8 }, (_, index) => `Spot ${index + 1}`)),
      independent: pictorial(keyed("A bar has six equal spots. Two are filled. How many spots are empty?", "4", "2", "6")),
      check: symbolic(keyed("What is the missing part in 3 + ? = 8?", "5", "3", "8")),
      reteach: "Start with six counters. Move two into one group, and move the rest into a second group. Name or select each part and the unchanged total.",
      transfer: observe(`For ${work}, a new tray has nine spaces. Four are already filled. Work out the open spaces and check the two parts against the total.`),
      assess: observe("A container holds ten items when full. Six spaces are filled. Show how many more items fit and how you checked."),
    },
  ];
}

export const NUMBER_SENSE_INTERVENTIONS = [
  buildIntervention({
    flag: "numberSense", title: "Number sense intervention · Grades 3–5",
    band: "3-5", grades: ["3", "4", "5"], subject: "math", keyed: true, orderedSkills: true,
    unclaimedPreSymbolic: "These goals require comparing and mapping quantities to numerals. Offer object matching as a separate goal.",
    routines: numberSenseRoutines({ work: "a class supply station", token: "clips", a: 4, b: 7, lineStep: 2 }),
  }),
  buildIntervention({
    flag: "numberSense", title: "Number sense intervention · Grades 6–8",
    band: "6-8", grades: ["6", "7", "8"], subject: "math", keyed: true, orderedSkills: true,
    unclaimedPreSymbolic: "These goals require comparing and mapping quantities to numerals. Offer object matching as a separate goal.",
    routines: numberSenseRoutines({ work: "a robotics build bench", token: "parts", a: 6, b: 9, lineStep: 5 }),
  }),
  buildIntervention({
    flag: "numberSense", title: "Number sense intervention · Grades 9–12",
    band: "9-12", grades: ["9", "10", "11", "12"], subject: "math", keyed: true, orderedSkills: true,
    unclaimedPreSymbolic: "These goals require comparing and mapping quantities to numerals. Offer object matching as a separate goal.",
    routines: numberSenseRoutines({ work: "an equipment inventory station", token: "fasteners", a: 8, b: 12, lineStep: 10 }),
  }),
];

/** Authored directions for physical objects, mapped to existing concrete activities. */
export function numberSenseManipulativeSteps(activityId: string): readonly string[] | undefined {
  const activity = NUMBER_SENSE_INTERVENTIONS.flatMap(({ pack }) => pack.activities)
    .find(candidate => candidate.id === activityId && candidate.tags?.includes("representation:concrete"));
  if (!activity) return undefined;
  return ["Offer movable objects, tactile pieces or an accessible virtual equivalent.", activity.prompt,
    "Record the learner's chosen response mode. Keep physical assistance separate from teaching cues."];
}

/** Render a concrete practice step with an authored accessible drop zone.
 * The component owns learner placement state and remains ungraded. */
export function getNumberSenseManipulatives(activityId: string): InterventionManipulatives | undefined {
  const match = NUMBER_SENSE_INTERVENTIONS.find(entry => Object.hasOwn(entry.manipulatives, activityId));
  return match?.manipulatives[activityId];
}
