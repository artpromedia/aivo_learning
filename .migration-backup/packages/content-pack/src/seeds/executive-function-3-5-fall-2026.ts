/**
 * Compass Grades 3–5. Planning evidence concerns useful actions, resources,
 * and dependencies in mock projects. Curriculum-owner review is recorded in the PR.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const steps = "aivo.executive-function.3.split-into-steps";
const twoDay = "aivo.executive-function.4.plan-two-day-task";
const week = "aivo.executive-function.5.backward-plan-week";
const date = "2026-11-07T00:00:00Z";
const participation =
  "Use the practice project and take the time you need. You can pause, pass, or ask for a different way to respond.";

function planningBoard(id: string, title: string, columns: readonly string[]): Asset {
  const width = 430;
  const columnWidth = (width - 16) / columns.length;
  const cells = columns.map((column, index) => {
    const x = 8 + index * columnWidth;
    return `<rect x="${x}" y="41" width="${columnWidth - 4}" height="88" rx="5" fill="#ecf3ed" stroke="#365846"/>
      <text x="${x + (columnWidth - 4) / 2}" y="62" font-size="12">${column}</text>`;
  }).join("\n");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 138">
      <rect width="${width}" height="138" fill="#fff"/>
      <g font-family="sans-serif" text-anchor="middle" fill="#17322a">
        <text x="215" y="25" font-size="17" font-weight="bold">${title}</text>
        ${cells}
      </g>
    </svg>`,
    alt: `${title}. Empty spaces labeled ${columns.join(", ")}.`,
  };
}

const assets: Asset[] = [
  planningBoard("action-plan", "Plan from the finished goal", ["First action", "Next action", "Finish and check"]),
  planningBoard("two-day-plan", "Plan actions and supplies", ["Day 1 action", "Day 1 supplies", "Day 2 action", "Day 2 supplies"]),
  planningBoard("resource-check", "Find a workable change", ["Needed for", "Missing resource", "Available alternative"]),
  planningBoard("week-plan", "Place the endpoint first", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]),
];

const contextBySkill: Record<string, string> = {
  [steps]: "one-day-paper-project",
  [twoDay]: "two-day-making-project",
  [week]: "week-long-exhibit-project",
};

type AccessCues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];

function promptFor(situation: string, task: string): string {
  return `${participation}\n\n${situation}\n\n${task}`;
}

function withAccess(activity: Activity, situation: string, cues: AccessCues): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  return {
    ...activity,
    tags: activity.tags ?? [`context:${contextBySkill[activity.skillId]}`],
    prompt: promptFor(situation, activity.prompt),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: {
          prompt: promptFor(situation, supported), responseMode: "selection",
          supports: ["keep the full project card available", "read one part at a time if requested"],
        },
        LOW_VERBAL: {
          prompt: promptFor(situation, lowVerbal), responseMode: "selection",
          supports: ["one brief action cue at a time", "a selection is sufficient"],
        },
        NON_VERBAL: {
          prompt: promptFor(situation, nonVerbal), responseMode: "selection",
          supports: ["fixed positions for the complete plan choices", "honor the learner's agreed point, gaze, or switch signal"],
        },
        PRE_SYMBOLIC: {
          prompt: promptFor(situation, `Facilitator: ${preSymbolic}`), responseMode: "selection",
          supports: ["read the complete project in short parts", "use safely sized stable objects and the learner's established selection signal"],
        },
      },
    },
  };
}

function choices(labels: [string, string, string], correctIndex: 0 | 1 | 2): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correctIndex }));
}

type RubricRow = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...rows: RubricRow[]): Rubric {
  return {
    criteria: rows.map(([id, description, emerging, developing, secure]) => ({
      id,
      description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

interface PlanningDraft {
  id: string;
  title: string;
  skillId: string;
  assetRefs: string[];
  situation: string;
  task: string;
  supported: string;
  evidence: string;
  rubric: Rubric;
}

function planningDraft(item: PlanningDraft): Activity {
  return {
    id: item.id, title: item.title, skillId: item.skillId,
    type: "draw", phase: "independent_practice", difficulty: "core",
    tags: [`context:${contextBySkill[item.skillId]}`],
    assetRefs: item.assetRefs,
    prompt: promptFor(item.situation, item.task),
    evidenceClaim: { demand: "independent_generation", note: item.evidence },
    rubric: item.rubric,
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: {
          prompt: promptFor(item.situation, item.supported), responseMode: "drawing",
          supports: ["keep the project card in view", "use the organizer one section at a time"],
        },
      },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "executive-function-3-5-fall-2026",
  title: "Executive Function · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "executive_function",
  gradeBand: "3",
  skillGraphRefs: ["k12w2-executive-function-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 6000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Use the project's goal and real constraints to choose, draft, or revise a plan in a fictional setting. Work can be represented with marks, arrows, or short labels.",
      supports: ["keep the whole project and planning board visible", "allow untimed selection or drawing"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Read the same project in short parts and track its goal, resources, or days in a labeled organizer. Keep every planning constraint available.",
      supports: ["short read-aloud portions", "organizer spaces for actions, supplies, or calendar days"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Check one planning question at a time without losing the full set of givens. Indicate a plan without explaining it aloud.",
      supports: ["brief action cues", "unchanged project details and choice set"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Keep plan cards and time or resource markers in fixed locations. Accept the learner's existing signal and give time to review the whole set.",
      supports: ["fixed choice positions", "partner-assisted scanning and accessible pause"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator anchors the mock project with safe objects and time strips, reads every plan neutrally, and records a deliberate selection through the learner's established response method.",
      supports: ["large stable props and raised or high-contrast day spaces", "untimed scan with an established selection signal"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets,
  activities: [
    // Grade 3 · Break a one-day assignment into usable actions.
    withAccess({
      id: "ef-35-steps-instruction", title: "Turn a finished goal into actions",
      skillId: steps, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["action-plan"],
      prompt: "I start by picturing the finished folder. My first action is to pull three blank cards. Next I write one different landmark on each. Last I check all three names and put the cards together in the folder. The last check tells me whether my plan reached the goal.",
    }, "The map club needs three cards together in a folder by the end of today's practice. Each card should name a different landmark from the club map. Blank cards and the map are available.", [
      "Read the goal once. Follow the model as it takes three cards, labels them with different landmarks, and checks the set before filing it.",
      "Goal: three named cards together. Follow the three actions on the plan board.",
      "Follow the cards to the first space, the map labels to the next, and the finished set to the final check.",
      "Set out three large blank cards, a map, and a wide folder. Read the goal and model selecting cards, adding one landmark to each, and checking the set before placing it in the folder. The learner can watch or pause.",
    ]),
    withAccess({
      id: "ef-35-steps-guided", title: "Check what the first action makes possible",
      skillId: steps, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["action-plan"],
      prompt: "Which plan puts the needed information first and finishes a usable shelf guide?",
      choices: choices(["Map, then guide", "Guide, then map", "Map, then title"], 0),
    }, "The library team needs a shelf guide with a title and accurate arrows, attached to its binder cover. The desk map is the only source for arrow directions.\n\nMap, then guide: Read the map, add the title and arrows, attach the guide.\nGuide, then map: Draw arrows from memory, attach the guide, then read the map.\nMap, then title: Read the map, add the title only, attach the guide.", [
      "Find where the directions come from and what the finished guide must contain. Compare both checks with every plan.",
      "Check where the arrows come from. Pick a plan that leaves a complete guide on the binder.",
      "Keep the goal and the map information available. Scan each whole plan from first action to finish.",
      "Set out a large map, a guide card, and a binder. Read the project and the plans in order. Keep the props centered without acting out a plan. Record the learner's selected plan before modeling.",
    ]),
    withAccess({
      id: "ef-35-steps-independent", title: "Choose a plan for a labeled display",
      skillId: steps, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["action-plan"],
      prompt: "Which plan gives the collection a reliable first action and produces the requested display?",
      choices: choices(["Tray and guess", "List, then tray", "Label empty tray"], 1),
      evidenceClaim: { demand: "recognition", note: "Selects an ordered plan that uses the only reference and places every sample in its named slot." },
    }, "Prepare four samples in a display tray. Each must go in a slot labeled with its name. The checkout list is the only place to find the four names.\n\nTray and guess: Load the tray, guess four names, put the list away.\nList, then tray: Read the list, label the four slots, match the samples to the slots.\nLabel empty tray: Read the list, label the slots, leave the samples in their storage box.", [
      "Check what the plan needs before the labels can be accurate. Then compare the last action with the finished display goal.",
      "Find a useful first step. Check what the tray will hold at the end.",
      "Read the goal and the three plan cards. Scan each plan without moving the samples.",
      "Provide four safely sized sample tokens, a mock list, and an empty tray. Read all three plans in order. Record the learner's choice before arranging the materials.",
    ]),
    planningDraft({
      id: "ef-35-steps-draw", title: "Draft your own two-card project plan",
      skillId: steps, assetRefs: ["action-plan"],
      situation: "The map club needs two labeled cards in one envelope today. One should name a path and the other a garden. A labeled reference map, blank cards, a pencil, and an envelope are available.",
      task: "Use marks, arrows, or short labels to make two or three workable actions. Show your first action and what you would check before handing over the envelope.",
      supported: "Keep the goal in view. Put your own first action in the first space. Add one or two later actions and show how your final check tells you the envelope is ready. Pictures and short labels count.",
      evidence: "Generates a short ordered plan and a check tied to the finished envelope.",
      rubric: rubric(
        ["usable-order", "Represent two or three concrete actions in a workable order.", "Leaves the plan blank or names only the finished envelope.",
          "Shows a useful action but leaves the next action or order unclear.", "Shows a clear first action and puts the remaining concrete actions in a workable order."],
        ["goal-check", "Show what the last action checks against the goal.", "Uses a check unrelated to the two cards.",
          "Checks for two cards without identifying the different labels or the envelope.", "Checks that a path card and a garden card are both labeled and together in the envelope."]),
    }),
    withAccess({
      id: "ef-35-steps-formative", title: "Make the last check match the goal",
      skillId: steps, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["action-plan"],
      prompt: "What must the editor find at the final check?",
      choices: choices(["3 maps + 2 notes", "2 maps + 3 notes", "3 maps + 3 notes"], 2),
    }, "A club packet needs three route maps. Each of the three maps needs its own short note. The editor plans to gather maps, add notes, and check the packet.", [
      "Check both counts against the goal. Each map needs one note.",
      "Check the maps and their notes. Choose the complete set.",
      "Track both requirements in the goal. Scan the three count pairs in order.",
      "Use large route-map and note cards to represent the two material types. Read the goal and the three count pairs without building a set. Let the learner select or pass.",
    ]),
    withAccess({
      id: "ef-35-steps-reteach", title: "Replace a vague step with something doable",
      skillId: steps, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["action-plan"],
      prompt: "The note 'Make it ready' only repeats the goal. I replace it with actions I can see: collect the two page proofs, add a page number to each, then place them in order in the folder. I check for both pages and their order before I stop.",
    }, "The class booklet folder needs two numbered page proofs in order. The draft plan says only 'Make it ready.' The two proofs are at the work table.", [
      "Compare the vague note with the actions the model gives. Track the first action and how the last action makes the goal checkable.",
      "Follow three actions: collect, number, and file in order. Check both proofs.",
      "Track each action marker to the matching board space. The last check points back to the finished-folder goal.",
      "Set out two large proofs and a folder. Read the goal, then model each action slowly. Point back to the goal while checking both page numbers and order. Let the learner watch or pause.",
    ]),
    withAccess({
      id: "ef-35-steps-transfer", title: "Plan a short audio welcome",
      skillId: steps, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:audio-welcome-script"],
      assetRefs: ["action-plan"],
      prompt: "Which plan starts with the source it needs and ends with the correct audio file?",
      choices: choices(["Record first", "Room and name", "Name only"], 1),
    }, "A club needs an audio welcome with its name and meeting room. The meeting room is printed on the club's updated schedule. The result should be one checked recording saved in the practice folder.\n\nRecord first: Record from memory, save it, then read the schedule.\nRoom and name: Read the schedule, record both details, check and save the recording.\nName only: Read the schedule, record the name only, check and save the recording.", [
      "Compare where each plan gets the room detail and what it leaves in the folder.",
      "Find the source for the room. Check what the recording includes at the end.",
      "Track the schedule and finished-file requirements. Scan the plans in their listed order.",
      "Use a large schedule, recording card, and folder mat. Read each full plan without moving a prop. Record the chosen plan before any demonstration.",
    ]),
    withAccess({
      id: "ef-35-steps-summative", title: "Choose an ordered plan for a foldout",
      skillId: steps, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["action-plan"],
      prompt: "Which plan uses the size guide before cutting and produces the requested foldout?",
      choices: choices(["Measure, names", "Cut, then guide", "Measure, both"], 2),
      rubric: rubric(
        ["dependency", "Recognize that measuring with the guide comes before cutting.", "Chooses cutting before checking the guide.",
          "In a separate plan trace, identifies the guide but does not show when to use it.", "Chooses a plan that measures before cutting."],
        ["finish-check", "Recognize a final plan that includes both requested parts.", "Chooses a plan that leaves out the notes box.",
          "In a separate plan trace, marks one required feature and leaves the other unclear.", "Chooses a plan that adds both the animal names and the notes box."]),
    }, "Make a foldout for a mock wildlife display. It needs animal names and a box for notes. To fit its stand, the card must be measured against a size guide before it is cut.\n\nMeasure, names: Measure and cut the card, then add only animal names.\nCut, then guide: Cut the card, check the guide afterward, then add names and a notes box.\nMeasure, both: Measure against the guide, cut the card, then add names and a notes box.", [
      "Check the order of measuring and cutting. Check what the completed foldout includes.",
      "Check the first action and both things the foldout must show.",
      "Keep the size guide and both content requirements in view. Scan the three choices in order.",
      "Use a large mock guide and pre-cut cards instead of tools. Read the whole scene and each plan neutrally. Do not place cards before the learner selects or passes.",
    ]),

    // Grade 4 · Order actions, match supplies, and adjust a two-day plan.
    withAccess({
      id: "ef-35-two-day-instruction", title: "Give each day the supplies it needs",
      skillId: twoDay, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["two-day-plan", "resource-check"],
      prompt: "Day 1 is layout: paper and a layout grid. Day 2 is print the finished layout: a working printer. The classroom printer is unavailable on Day 2, so I ask for the library's open printing slot before I finalize the plan. The steps stay in order and the supply changes.",
    }, "Make a two-page zine over two days. Day 1 must end with a finished layout on paper using the available grid. On Day 2 print from that layout. The classroom printer is unavailable on Day 2, but a library print slot can be requested.", [
      "Track each day's action and its materials. Follow the model as it keeps the layout first and changes the resource for printing.",
      "Day 1 layout with grid. Day 2 print. Follow the switch to the library printer request.",
      "Track the layout materials on the first day. Follow the two printer cards as the model replaces the unavailable printer with a request.",
      "Set out two day mats, a paper grid and two large printer cards. Read the constraints. Model laying out the grid on Day 1 and replacing the unavailable printer on Day 2 with a card for the library request.",
    ]),
    withAccess({
      id: "ef-35-two-day-guided", title: "Reserve the material before its step",
      skillId: twoDay, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["two-day-plan"],
      prompt: "Which plan presses the samples in time and uses the right materials on both days?",
      choices: choices(["Labels first", "Book the boards", "Press unbooked"], 1),
    }, "For a two-day display, samples must be pressed between boards overnight on Day 1 and labeled after pressing on Day 2. Boards can be borrowed if requested at the start of Day 1. A label pen is available on Day 2.\n\nLabels first: Add labels first, then request boards and press on Day 2.\nBook the boards: Request boards at the start of Day 1 and press overnight. Label with the pen on Day 2.\nPress unbooked: Press on Day 1 without requesting boards. Label with the pen on Day 2.", [
      "Compare the order of pressing and labeling. Then check when the plans arrange the boards and the pen.",
      "Check when to press and when to label. Pick the plan that gets both supplies.",
      "Keep the overnight step and each supply's availability visible. Scan each plan as a whole.",
      "Show two day mats, large boards, and a label-pen picture. Read the project and each plan in order without putting any supply on a day. Record the learner's selected plan before demonstrating it.",
    ]),
    withAccess({
      id: "ef-35-two-day-independent", title: "Revise a plan when a lamp is unavailable",
      skillId: twoDay, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-day-plan", "resource-check"],
      prompt: "Which plan keeps tracing first and uses an available resource for each step?",
      choices: choices(["Shared lamp", "Key before trace", "Portable light"], 2),
      evidenceClaim: { demand: "recognition", note: "Selects a two-day plan with ordered actions and an available alternative for the missing resource." },
    }, "Trace shadows on Day 1 before adding a color key on Day 2. Tracing needs a light. The shared lamp is unavailable on Day 1, but a portable light can be borrowed then. The key markers are available on Day 2.\n\nShared lamp: Trace on Day 1 with the shared lamp, then make the key with markers on Day 2.\nKey before trace: Make the key on Day 1, then trace with a light on Day 2.\nPortable light: Borrow the portable light for tracing on Day 1, then make the key with the markers on Day 2.", [
      "Check which day needs a light, which needs the markers, and what can replace the missing lamp.",
      "Trace, then add the key. Find the plan with supplies that are available on the right days.",
      "Track both day steps and the two light options. Scan all three plans before selecting.",
      "Present two day mats and large light and marker cards. Read both light conditions and the plan cards in order. Leave the cards unplaced until the learner responds.",
    ]),
    planningDraft({
      id: "ef-35-two-day-draw", title: "Make a two-day map display plan",
      skillId: twoDay, assetRefs: ["two-day-plan", "resource-check"],
      situation: "The display needs a sketched site map with three legend labels on the finished sketch. A pencil and the site key are available on Day 1 only. Label supplies are available on Day 2. The planned printer is unavailable, but a mentor can supply blank labels and markers for hand lettering.",
      task: "Use the board or your own marks to plan both days. Match an action and materials to each day. Show what you will change or request because the printer is unavailable.",
      supported: "Use one day space at a time. Add your action and supplies for Day 1 and Day 2. Mark a workable change or request for the missing printer. Pictures, arrows, and short labels work.",
      evidence: "Generates an ordered two-day plan and shows a workable response to an unavailable supply.",
      rubric: rubric(
        ["actions-with-supplies", "Connect each ordered action to the material it needs.", "Gives one vague action or reverses the days.",
          "Orders the sketch and labels but leaves out supplies for a day.", "Connects the sketch to pencil and site key on Day 1 and adding labels to Day 2 materials."],
        ["workable-revision", "Show an adjustment for the unavailable label printer.", "Keeps the unavailable printer in the plan.",
          "Marks the missing printer without naming a workable next step.", "Uses or requests the blank labels and uses the available markers for Day 2."]),
    }),
    withAccess({
      id: "ef-35-two-day-formative", title: "Spot the missing resource before the step",
      skillId: twoDay, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["resource-check"],
      prompt: "Which resource needs a replacement before Day 1 can work?",
      choices: choices(["Listening tool", "Transcript paper", "Pencils"], 0),
    }, "A sound project uses Day 1 to check a recording and Day 2 to write a transcript. A listening tool is needed for the Day 1 check, but the planned headphones are unavailable. Paper and pencils for Day 2 are already in the kit.", [
      "Compare what is needed and what is available on each day. Choose the missing resource for the first action.",
      "Find what Day 1 needs but does not have.",
      "Keep both day actions and the availability details in view. Scan the three resource cards.",
      "Read the full project and use large resource cards for a listening tool, paper and pencils. Scan them in that order without pointing to a choice. Pause for the learner's signal.",
    ]),
    withAccess({
      id: "ef-35-two-day-reteach", title: "Change the blocked resource and keep the order",
      skillId: twoDay, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["two-day-plan", "resource-check"],
      prompt: "The image list must come before printing. I keep the list on Day 1. For Day 2 I change the unavailable classroom printer to the reserved library slot. Then I check that my new supply still produces the same prints.",
    }, "An archive project needs an approved image list on Day 1 and small prints on Day 2. The classroom printer is unavailable on Day 2, but a library printer slot is reserved for the group.", [
      "Track the action that depends on the image list. Follow the change to the printer without moving either action to a different day.",
      "Keep the approved list first. Follow the resource change for Day 2 prints.",
      "Track the same actions across both days as the model swaps only the printer card.",
      "Set up two day spaces with a large image-list card and two printer props. Model leaving the list on Day 1 and changing the Day 2 printer. Point back to the prints the plan still needs.",
    ]),
    withAccess({
      id: "ef-35-two-day-transfer", title: "Plan an accessible community exhibit",
      skillId: twoDay, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:bilingual-exhibit-installation"],
      assetRefs: ["two-day-plan"],
      prompt: "Which plan checks the signs before mounting and uses an approved mounting supply?",
      choices: choices(["Check + clips", "Check + magnets", "Mount first"], 0),
    }, "A neighborhood exhibit needs two-language signs checked with a volunteer and glossary on Day 1. On Day 2 the checked signs are mounted on a board. The board takes clips and has no metal for magnets.\n\nCheck + clips: Check the text with the volunteer and glossary on Day 1. Mount the checked signs with clips on Day 2.\nCheck + magnets: Check the text with the volunteer and glossary on Day 1. Mount with magnets on Day 2.\nMount first: Mount with clips on Day 1. Ask the volunteer to check the text on Day 2.", [
      "Compare the order of the language check and the mounting. Then check which mounting supply works on the board.",
      "Check signs first. Pick the plan with the right mounting supply on Day 2.",
      "Track the volunteer, glossary, and board details. Scan the three plans in order.",
      "Show large cards for volunteer, glossary, clips and magnets. Read both days' requirements and scan each plan, leaving all props in place until the learner selects or passes.",
    ]),
    withAccess({
      id: "ef-35-two-day-summative", title: "Match the actions and the replacement supply",
      skillId: twoDay, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["two-day-plan", "resource-check"],
      prompt: "Which plan keeps the two days workable with the available supplies?",
      choices: choices(["Template / sleeve", "Template / mailer", "Envelope first"], 1),
      rubric: rubric(
        ["ordered-actions", "Recognize the order of making and packing card sets.", "Chooses packing before making the cards.",
          "In a separate plan trace, identifies one required action but leaves the other day unclear.", "Chooses a plan that cuts from the template on Day 1 and packs on Day 2."],
        ["resource-adjustment", "Recognize an available replacement for the packing sleeves.", "Chooses the unavailable sleeves.",
          "In a separate plan trace, marks the missing sleeves without identifying a replacement.", "Chooses the approved envelopes for Day 2 packing."]),
    }, "Make game cards on Day 1 using a template to cut matching shapes. On Day 2 pack the finished sets. The planned sleeves are gone. Spare mailer envelopes are approved for packing and fit the cards.\n\nTemplate / sleeve: Cut cards from the template on Day 1. Use the planned sleeves on Day 2.\nTemplate / mailer: Cut cards from the template on Day 1. Use the spare envelopes on Day 2.\nEnvelope first: Pack the sets in envelopes on Day 1. Cut the cards from the template on Day 2.", [
      "Check the order and the material each day needs. Look for a plan that handles the missing sleeves.",
      "Check both days. Pick a plan with the right order and supplies.",
      "Track the template, packing options, and both day actions. Scan all three plans neutrally.",
      "Use a large template card, empty mock sleeve and envelope. Read the scene and scan the three choices in order. Leave props unassigned until the learner responds.",
    ]),

    // Grade 5 · Work backward from a project endpoint and protect milestones.
    withAccess({
      id: "ef-35-week-instruction", title: "Work backward from the finished project",
      skillId: week, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["week-plan"],
      prompt: "I put Ready to display on Friday. I work backward: print Thursday, review Wednesday, and gather notes and draft on Monday because the room is closed Tuesday. On Friday I leave time to check the printed set. Each earlier milestone makes the next one possible.",
    }, "A tool guide must be ready for display on Friday. The printer is booked for Thursday and needs a reviewed draft. A reviewer is available Wednesday. The source notes can be gathered Monday; the room is closed Tuesday. Drafting may start as soon as the notes are gathered.", [
      "Start at Friday. Follow the plan back from printing to review and the draft that review needs.",
      "Friday ready. Work back to print, review, then gather and draft. Check the days each step can happen.",
      "Track the endpoint first. Follow each milestone card to the day that makes the next one possible.",
      "Use five wide weekday spaces and large cards for display, print, review, and draft. Read every date constraint, then model placing Friday first and working back. Offer observation or pause.",
    ]),
    withAccess({
      id: "ef-35-week-guided", title: "Fit printing between review and display",
      skillId: week, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["week-plan"],
      prompt: "Which weekly plan meets the display date and respects the review and printer constraints?",
      choices: choices(["Print Thursday", "Print Wed PM", "Print Wed AM"], 1),
    }, "Habitat signs go on display Friday. Gather the facts and draft on Monday. Review the draft on Wednesday morning before printing. The printer is open Wednesday afternoon and closed all Thursday.\n\nPrint Thursday: Draft Monday, review Wednesday morning, print Thursday, display Friday.\nPrint Wed PM: Draft Monday, review Wednesday morning, print Wednesday afternoon, display Friday.\nPrint Wed AM: Draft Monday, print Wednesday morning before review, display Friday.", [
      "Start from Friday and check where printing fits. Compare each plan with the review order and the available printer slot.",
      "Display Friday. Find printing after review and before Friday.",
      "Track the display, review, and printer slots. Scan each plan from its first day to its endpoint.",
      "Read the project and represent Wednesday morning and afternoon on separate wide spaces. Scan all three weekly plans without placing a print card. Record the learner's selection.",
    ]),
    withAccess({
      id: "ef-35-week-independent", title: "Revise the listening milestone",
      skillId: week, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["week-plan"],
      prompt: "Which plan keeps the checkpoints in order and uses the available equipment?",
      choices: choices(["Headphones Thu", "Speaker Wed AM", "Speaker Thu"], 0),
      evidenceClaim: { demand: "recognition", note: "Selects a revised week plan that keeps the prerequisite and fits an available checking slot." },
    }, "A short recorded interview is due Friday. Collect clips Monday and edit on Wednesday afternoon when the editing station is open. The final listening check must happen after editing. The speaker is booked for Wednesday morning only, but headphones can be borrowed Thursday afternoon.\n\nHeadphones Thu: Collect Monday, edit Wednesday, check with headphones Thursday, deliver Friday.\nSpeaker Wed AM: Collect Monday, check on the speaker Wednesday morning, edit that afternoon, deliver Friday.\nSpeaker Thu: Collect Monday, edit Wednesday, check on the speaker Thursday, deliver Friday.", [
      "Start at Friday. Work back to when a finished edit can be checked. Compare both equipment options with the calendar.",
      "Edit before the final check. Find the plan with equipment available afterward.",
      "Track each milestone and the equipment slots. Scan each plan in the listed order.",
      "Use five wide day spaces and large recording, speaker and headphones cards. Read the whole project and each weekly plan. Leave all equipment unassigned until after the learner responds.",
    ]),
    planningDraft({
      id: "ef-35-week-draw", title: "Build a backward plan for a field notebook",
      skillId: week, assetRefs: ["week-plan"],
      situation: "Share a field notebook on Friday. Collect observations in one visit on Monday or Tuesday. Add captions after the visit, and leave the notebook ready for a peer review on Thursday morning. Wednesday is open. If the planned visit cannot happen, an organizer can lend an existing set of observations on Tuesday.",
      task: "Start with Friday and map the earlier milestones. Label the visit day, captions, and review. Add a note or symbol for a point where you would adjust the plan or ask for help.",
      supported: "Mark the share day first. Work back to the review, the captions, and your chosen visit day. Add one point where you would revise the plan or request support. Marks, pictures, or short labels work.",
      evidence: "Generates an ordered week of milestones and identifies a useful adjustment before the endpoint.",
      rubric: rubric(
        ["calendar-sequence", "Place the endpoint and prerequisite actions on available days.", "Leaves the endpoint out or places captions before observations.",
          "Places Friday and some earlier milestones but misses an available day or a dependency.", "Places Friday share, Thursday morning review, and earlier captions after an available visit day."],
        ["adjustment-point", "Identify a specific point at which the plan could be adjusted.", "Gives no adjustment or an action unrelated to the project.",
          "Flags a possible barrier without connecting it to a milestone.", "Flags a specific blocked milestone and an available next step, such as requesting Tuesday's observations if the visit falls through."]),
    }),
    withAccess({
      id: "ef-35-week-formative", title: "Find the milestone that must move earlier",
      skillId: week, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["week-plan"],
      prompt: "Which milestone in the written plan must be moved to an earlier day?",
      choices: choices(["Draft ready", "Print", "Deliver"], 0),
    }, "A booklet is due Friday. It needs review before the only print slot, Thursday. Review can happen on Wednesday only. The current plan has the draft ready Thursday morning, prints Thursday afternoon, and delivers Friday.", [
      "Start with the fixed print and delivery dates. Compare the draft date with the only review day.",
      "Find the step that must happen before Wednesday's review can work.",
      "Keep the current plan and the fixed dates available. Scan the three milestones without moving them.",
      "Read the calendar and give each of the three listed milestones a large card. Scan them in order while keeping all cards in place. Ask for the step that needs to move earlier.",
    ]),
    withAccess({
      id: "ef-35-week-reteach", title: "Start with what cannot move",
      skillId: week, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["week-plan"],
      prompt: "Friday delivery stays fixed. The group needs one check before delivery, so I put it on Thursday. Wednesday is closed, so I put the trial on Tuesday and the draft on Monday. Working backward shows where I could ask for help if Tuesday's trial cannot happen.",
    }, "A demo guide is due Friday. It needs a draft, a trial with one other group, and a final check, in that order. The trial group is available Tuesday and the room is closed Wednesday. Thursday is open.", [
      "Follow the endpoint and work backward from the check. Notice where the closed day and the trial group's availability affect the plan.",
      "Keep Friday fixed. Follow check, trial, and draft backward across the open days.",
      "Track Friday first. Follow the cards as the model fits the three actions around the closed day.",
      "Lay out large weekday mats and read each constraint. Model Friday first, then Thursday check, Tuesday trial, and Monday draft. Leave Wednesday clear and model an optional request for another trial slot.",
    ]),
    withAccess({
      id: "ef-35-week-transfer", title: "Fit rehearsal and captions into a media week",
      skillId: week, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:media-booth-rehearsal"],
      assetRefs: ["week-plan"],
      prompt: "Which timeline uses the room booking and finishes the sound, caption, and review milestones in order?",
      choices: choices(["Captions Monday", "Review then time", "Captions Wed"], 2),
    }, "A media booth opens Friday. The sound check needs the booth and its only booking is Tuesday. Captions can be timed to the audio on any open day after sound check. The volunteer checks the timed captions Thursday morning only. Wednesday is open.\n\nCaptions Monday: Time captions Monday, check sound Tuesday, get caption review Thursday, open Friday.\nReview then time: Check sound Tuesday, get caption review Thursday morning, time captions Thursday afternoon, open Friday.\nCaptions Wed: Check sound Tuesday, time captions Wednesday, get caption review Thursday, open Friday.", [
      "Start at Friday. Place the Thursday review and Tuesday booking. Find which timeline fits the caption task between them.",
      "Sound check, time captions, then review. Check when each can happen.",
      "Track the booking and review date. Scan all three timelines without moving any milestone card.",
      "Set up a wide five-day strip and large cards for the three milestones. Read every date and condition, then scan the timelines in order. Record the chosen timeline before feedback.",
    ]),
    withAccess({
      id: "ef-35-week-summative", title: "Fit an announcement to the week's fixed dates",
      skillId: week, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["week-plan"],
      prompt: "Which plan places the two fixed checkpoints correctly and keeps the announcement ready for Friday?",
      choices: choices(["Check Wednesday", "Draft Wednesday", "Review then draft"], 1),
      rubric: rubric(
        ["checkpoint-availability", "Recognize the only dates for fact-checking and proof review.", "Chooses a plan that fact-checks on Wednesday, when the volunteer is unavailable.",
          "In a separate plan trace, places one checkpoint on its fixed day and leaves the other unclear.", "Chooses a plan with Tuesday fact-checking and Thursday proof review."],
        ["milestone-dependency", "Recognize that checked facts lead to a draft before proof review and release.", "Chooses proof review before a draft exists.",
          "In a separate plan trace, includes a draft but leaves its place between the two checks unclear.", "Chooses Wednesday drafting between fact-check and review, followed by Friday release."]),
    }, "Release a book-exchange announcement Friday. A volunteer can check the facts Tuesday only, before any draft is written. The draft must be ready for proof review Thursday only. Wednesday is open for writing.\n\nCheck Wednesday: Check facts Wednesday, write the draft afterward, review Thursday, release Friday.\nDraft Wednesday: Check facts Tuesday, write the draft Wednesday, review Thursday, release Friday.\n\nReview then draft: Check facts Tuesday, review Thursday, draft afterward, release Friday.", [
      "Start with Friday. Work back through both fixed days and check where the draft belongs.",
      "Match both checkpoint days. Find the plan that puts the draft where it can be reviewed.",
      "Keep the date and order constraints in view. Scan the three choices in order.",
      "Read the scenario with five wide day spaces and large fact-check, draft, proof and release cards. Scan the three plans before placing any card. Record the learner's deliberate selection before feedback.",
    ]),
  ],
};

export const executiveFunction35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: date,
  standards: [steps, twoDay, week],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Mock projects teach planning concrete actions, revising a two-day materials plan, and working backward from weekly milestones.",
});
