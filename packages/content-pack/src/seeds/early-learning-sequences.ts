import { EARLY_LEARNING_SKILLS } from "@aivo/skill-graphs";
import type { PromptLevel } from "@aivo/aivo-intelligence-contracts";

export type EarlyLearningSequenceId = keyof typeof EARLY_LEARNING_SKILLS;

/** IDs on the existing English AAC board. This content does not mint a board,
 * invent symbols, or change a learner's established AAC arrangement. */
export const EARLY_LEARNING_REQUEST_KEYS = [
  "more", "stop", "help", "break", "all_done", "hurt", "bathroom", "sick",
] as const;

/** Examples for the adult beside the learner, with the existing board's keys. */
export const EARLY_LEARNING_REQUEST_PRACTICE = {
  more: "Offer another turn or material when the learner asks for more.",
  stop: "Stop the action when the learner signals stop.",
  help: "Model asking for help with an optional step, then provide help in the way the learner accepts.",
  break: "Offer an accessible way to signal break, then pause when asked.",
  all_done: "Accept all done and let the learner leave or change the activity.",
  hurt: "In role-play, a fictional person uses their message for hurt. A real signal gets an immediate adult response.",
  bathroom: "Show how a person could signal bathroom before a routine. Honor a real request immediately, without rehearsal.",
  sick: "In role-play, a fictional person tells a trusted adult they feel sick. A real signal ends practice so the adult can respond.",
} as const satisfies Record<(typeof EARLY_LEARNING_REQUEST_KEYS)[number], string>;

export interface EarlyLearningTeaching {
  errorlessMethod: string;
  promptFading: string;
  /** Start at the least support the learner can comfortably use. The sequence
   * is the plan for reducing a prompt, never a limit on access supports. */
  fadingLevels: readonly PromptLevel[];
  evidence: string;
  choice?: { representation: "objects" | "photos" | "symbols"; count: 2 | 3 | 4 };
}

export const EARLY_LEARNING_TEACHING = {
  causeAndEffect: {
    errorlessMethod: "Set out one accessible switch controlling one quiet, steady effect. Demonstrate a single activation, then return control to the learner.",
    promptFading: "Fade the demonstration to a brief gesture toward the switch, then leave time to act. Keep the same switch position and access settings.",
    fadingLevels: ["model", "gestural", "independent"],
    evidence: "Describe any observable change after the effect. Record incidental movement as observed without treating it as intentional activation.",
  },
  contingency: {
    errorlessMethod: "Model the activation once. Let the effect finish, leave the switch available and respond immediately to each agreed request to repeat it.",
    promptFading: "Fade the model to a gesture and then to a pause long enough for the learner's usual access method. Never remove the switch to test a response.",
    fadingLevels: ["model", "gestural", "independent"],
    evidence: "Record whether the learner signals for or activates the effect again when it stops.",
  },
  jointAttention: {
    errorlessMethod: "Start with an object the learner attends to or has selected. Join their attention and model a gesture, sound or AAC comment about the object.",
    promptFading: "Replace the model with a small cue toward the shared object, then wait for the learner's own way of inviting or acknowledging a partner.",
    fadingLevels: ["model", "gestural", "independent"],
    evidence: "Record a signal connecting a partner and the shared object or event. Accept orientation, gestures, AAC or sounds. Eye contact is never required.",
  },
  objectChoice: {
    errorlessMethod: "Offer two real objects and demonstrate with a separate pair. Make both options accessible and follow the learner's first clear preference or refusal.",
    promptFading: "Move from demonstration to indicating the whole choice space, then wait. Keep individually required tactile or partner-assisted access.",
    fadingLevels: ["model", "gestural", "independent"],
    choice: { representation: "objects", count: 2 },
    evidence: "Record the choice signal and whether the learner accepts or declines the item offered. Both preferences are valid.",
  },
  photoChoice: {
    errorlessMethod: "Pair each of three clear photos with its actual object. Model one photo-to-object link, then let the learner make a real choice and receive the item.",
    promptFading: "Fade the demonstration to a gesture across all three photos, then pause. Keep spacing and any access accommodations the learner uses.",
    fadingLevels: ["model", "gestural", "independent"],
    choice: { representation: "photos", count: 3 },
    evidence: "Record the selected photo, whether the offered object is accepted, and any correction from the learner as observational evidence.",
  },
  symbolChoice: {
    errorlessMethod: "Use four familiar options on the learner's board. Model an available message on your own board, then carry out the learner's choice.",
    promptFading: "Fade from an aided model to indicating the board, then wait. Keep permanent access to the customary board, especially stop, break, help and personal-need messages.",
    fadingLevels: ["model", "gestural", "independent"],
    choice: { representation: "symbols", count: 4 },
    evidence: "Record the selected symbol or equivalent chosen message together with the action it led to. Leave preferences ungraded.",
  },
  requests: {
    errorlessMethod: "At naturally occurring opportunities, model one useful message on your own board and honor any clear signal. Use role-play for hurt, sick and bathroom practice, using a fictional example without delaying actual care.",
    promptFading: "Fade model and invitation to an open pause during ordinary practice. Respond immediately to a real request to stop, take a break, use the bathroom or address discomfort.",
    fadingLevels: ["model", "verbal", "independent"],
    evidence: "Record the request or refusal mode and prompt used. Understand and respond to requests regardless of whether the planned practice was completed.",
  },
  routines: {
    errorlessMethod: "Lay out two or three real routine materials in order, or use photos of them. Model the first action and offer the next material before the learner needs to guess.",
    promptFading: "Move from modelling to a gesture toward the next material, then pause. Keep visual schedules, supports and different access methods available.",
    fadingLevels: ["model", "gestural", "independent"],
    evidence: "Record the routine step where the learner participates, skips, changes, pauses or asks for assistance. Observe the next step in a second familiar setting.",
  },
  combinedMessage: {
    errorlessMethod: "Respond first to the learner's message. On your own board model two meaningful parts that clarify it, without making imitation the price of getting the request met.",
    promptFading: "Fade from the two-part model to an open cue and then a wait. Accept a one-part message and record what it communicated.",
    fadingLevels: ["model", "verbal", "independent"],
    evidence: "Record each part of a message, its intent and the prompt used. Words, signs, symbols and typed elements can be combined in any order that conveys the meaning.",
  },
} as const satisfies Record<EarlyLearningSequenceId, EarlyLearningTeaching>;

export interface EarlyLearningScenario {
  materials: string;
  show: string;
  try: string;
  apply: string;
  shortPrompts: readonly [show: string, practice: string, apply: string];
  options?: readonly string[];
}

type RegisterScenarios = Record<EarlyLearningSequenceId, EarlyLearningScenario>;

export const EARLY_LEARNING_SCENARIOS = {
  ages_3_7: {
    causeAndEffect: {
      materials: "A familiar switch and a screen showing a still picture of a kite.",
      show: "My switch changes the kite picture from blue to green.",
      try: "Would you like a turn to change the kite picture?",
      apply: "The switch can also change the picture of the garden.",
      shortPrompts: ["Blue kite. Green kite.", "Your switch?", "Change the garden?"],
    },
    contingency: {
      materials: "A familiar switch and a short, quiet animation of a rolling ball. Show the still end frame before offering another turn.",
      show: "One press rolls the ball, then the ball stops.",
      try: "Would you like the ball to roll again?",
      apply: "There is another ball on this track. You can decide when it starts.",
      shortPrompts: ["Ball rolls. Ball stops.", "Ball again?", "Another ball?"],
    },
    jointAttention: {
      materials: "A fabric kite and paper windmill that can be explored by touch, sight or heard description.",
      show: "I can show my partner the kite by holding it up.",
      try: "Would you like to share the kite with your partner?",
      apply: "You can signal when you want to share the windmill.",
      shortPrompts: ["Here's the kite.", "Share the kite?", "Share the windmill?"],
    },
    objectChoice: {
      materials: "An actual scarf and soft ball, with a separate set for the adult to model.",
      show: "There is a scarf and a soft ball. I'll show how I choose one.",
      try: "Would you like to use the scarf or the ball?",
      apply: "You can choose the scarf or ball again at the activity table.",
      shortPrompts: ["Scarf and ball.", "Scarf or ball?", "Scarf or ball here?"],
      options: ["Scarf", "Ball"],
    },
    photoChoice: {
      materials: "Three separate photos of the actual chalk, stamp and brush available locally. Use materials without people or personal information in the pictures.",
      show: "These photos show the real chalk, stamp, and brush on the table.",
      try: "Which photo would you like to choose for your picture?",
      apply: "You can pick a photo to choose a material for your second picture.",
      shortPrompts: ["Photo. Real chalk.", "Choose a picture?", "Another picture?"],
      options: ["Chalk", "Stamp", "Brush"],
    },
    symbolChoice: {
      materials: "Familiar symbols for read, draw, build and music, and materials for each choice. Keep the usual AAC board available.",
      show: "I can choose something to do with one of these four symbols.",
      try: "What would you like to do at the table today?",
      apply: "The same symbols let you choose what to do in the activity area.",
      shortPrompts: ["This symbol means draw.", "Choose what to do?", "How about here?"],
      options: ["Read", "Draw", "Build", "Music"],
    },
    requests: {
      materials: "The learner's usual AAC or signals, drawing supplies and a simple role-play card.",
      show: "If I need another sheet, I can ask for more. I can also ask for help or stop.",
      try: "Would you like to tell your partner what you need for this drawing activity?",
      apply: "You can use the same messages before going outside, or tell an adult if you need the bathroom or feel unwell.",
      shortPrompts: ["More paper, please.", "What do you need?", "Need something outside?"],
    },
    routines: {
      materials: "An art mat, brush and container for used brushes, or photos of those exact objects.",
      show: "I'll put the brush in the container when I'm done making a picture.",
      try: "Would you like to choose the next action after painting?",
      apply: "When we finish painting at another table, you can choose when to put the brush away.",
      shortPrompts: ["Brush in the cup.", "What comes next?", "Brush away here?"],
    },
    combinedMessage: {
      materials: "An art activity and the learner's usual words, signs, board or keyboard.",
      show: "I can put two ideas together. I might say, sign or select 'more paper'.",
      try: "Would you like to tell your partner which art material you need?",
      apply: "If you want help with your coat, you can make that message clear in your own way.",
      shortPrompts: ["More paper.", "Which art material?", "Help with coat?"],
    },
  },
  ages_8_13: {
    causeAndEffect: {
      materials: "A familiar switch and a screen that can change between two still views of a map.",
      show: "This switch changes the map from the whole park to the trail.",
      try: "Would you like to change the map to its trail view?",
      apply: "You can find out what the switch changes on the route map.",
      shortPrompts: ["Park map. Trail map.", "Change the map?", "Show the route?"],
    },
    contingency: {
      materials: "A familiar switch and a quiet, short animation tracing a route once before returning to a still map.",
      show: "Pressing once traces the route. It only repeats when someone asks for it again.",
      try: "Would you like to trace the route again?",
      apply: "When we change maps, you can signal when the next route should trace.",
      shortPrompts: ["Route moves, then stops.", "Trace it again?", "Trace this route?"],
    },
    jointAttention: {
      materials: "A map and a model bridge or textured route marker.",
      show: "I'll point to the bridge on this map so my partner knows what I'm sharing.",
      try: "Would you like to show your partner something you noticed about the bridge?",
      apply: "You can share a different part of the map with your partner.",
      shortPrompts: ["Bridge here.", "Share the bridge?", "Share another place?"],
    },
    objectChoice: {
      materials: "A pencil and a marker, and a map-printout workspace.",
      show: "The pencil and marker will both work for marking a route. I'll choose one for my map.",
      try: "Which would you like for your route, a pencil or marker?",
      apply: "You can choose which tool to bring to the next map station.",
      shortPrompts: ["Pencil and marker.", "Pencil or marker?", "Which tool here?"],
      options: ["Pencil", "Marker"],
    },
    photoChoice: {
      materials: "Three separate photos of the actual ruler, clip and folder available for the map. No faces, names or personal information in the photos.",
      show: "Each photo matches a tool: a ruler, a clip, or a folder.",
      try: "Which tool would you like to see at your workspace?",
      apply: "You can use the photo choices to get the tool at another table.",
      shortPrompts: ["Photo. Real ruler.", "Which tool photo?", "Choose a tool here?"],
      options: ["Ruler", "Clip", "Folder"],
    },
    symbolChoice: {
      materials: "Familiar options on the learner's board for draw, read, listen and photo, with quiet versions of each activity available.",
      show: "Here are four available ways to work on our map project. I can choose one with a symbol.",
      try: "Which map project activity sounds right for now?",
      apply: "The same symbols can help choose an activity with another partner.",
      shortPrompts: ["This symbol means listen.", "Which project activity?", "Choose with your partner?"],
      options: ["Draw", "Read", "Listen", "Photo"],
    },
    requests: {
      materials: "The learner's usual AAC or signals, project materials and a role-play card.",
      show: "When I need another map sheet, I can ask for more. I can also tell my partner I need a break.",
      try: "Would you like to tell your partner what would help with this project?",
      apply: "You can use the same messages in a different room or tell a trusted adult about a personal need.",
      shortPrompts: ["I need a break.", "What would help?", "Need something here?"],
    },
    routines: {
      materials: "The learner's folder, map and supply tray, or photos taken locally of those things.",
      show: "I can put the map in the folder and return the supplies when I'm ready to finish.",
      try: "Which packing-up step would you like to do first?",
      apply: "At the next class you can use the same plan, change the order or ask for a break.",
      shortPrompts: ["Map in the folder.", "Which step first?", "Pack up here?"],
    },
    combinedMessage: {
      materials: "Project materials and the learner's usual words, signs, board or keyboard.",
      show: "Two ideas can make a request clearer. I can combine 'help' and 'map'.",
      try: "How would you tell your partner what help you want on this project?",
      apply: "In another class, you can tell someone which activity you want a break from.",
      shortPrompts: ["Help with map.", "Want help where?", "Break from what?"],
    },
  },
  ages_14_21: {
    causeAndEffect: {
      materials: "A familiar switch and a screen showing two still layouts of a practice community event board.",
      show: "One activation switches the display from the event schedule to the room layout.",
      try: "Would you like to control which display is open?",
      apply: "You can try the same switch on a different event display.",
      shortPrompts: ["Schedule. Room layout.", "Change the display?", "Try this display?"],
    },
    contingency: {
      materials: "A familiar switch and a brief, quiet preview of an event-board layout, which returns to a still screen.",
      show: "The preview runs once. Another activation starts the preview again.",
      try: "Would you like to run that preview again?",
      apply: "You can decide when to preview the next layout.",
      shortPrompts: ["Preview starts, then ends.", "Preview again?", "Preview this layout?"],
    },
    jointAttention: {
      materials: "A practice event board and a room marker that can be shared by touch, description or sight.",
      show: "I'll indicate the room marker so my partner knows which part of the layout I'm sharing.",
      try: "Would you like to share a place on the board with your partner?",
      apply: "You can show a different partner which part of the event board you want to discuss.",
      shortPrompts: ["Room marker here.", "Share a location?", "Share with this partner?"],
    },
    objectChoice: {
      materials: "Actual tape and labels for organizing supplies, with a separate pair for the adult to model.",
      show: "Tape and labels both work to mark a supply bin. I'll try one of these options.",
      try: "Which supply would you like to use to mark the bin?",
      apply: "You can choose tape or labels for the second bin.",
      shortPrompts: ["Tape and labels.", "Tape or labels?", "Which for this bin?"],
      options: ["Tape", "Labels"],
    },
    photoChoice: {
      materials: "Three locally supplied photos of the actual clipboard, binder and supply box. Keep the frame clear of people, documents and identifiers.",
      show: "Each photo represents something you can use at the event supply station.",
      try: "Which photo shows the supply you want to use?",
      apply: "Choose by photo again when the supplies are set up in the next room.",
      shortPrompts: ["Photo. Real clipboard.", "Which supply photo?", "Choose for this room?"],
      options: ["Clipboard", "Binder", "Supply box"],
    },
    symbolChoice: {
      materials: "The learner's familiar symbols for check, sort, pack and label, with options available to practice at a community-event station.",
      show: "These four symbols represent real options at this station. I'll use one to choose my next action.",
      try: "What would you like to do next at the supply station?",
      apply: "You can use these options when you set up supplies with a different partner.",
      shortPrompts: ["This symbol means sort.", "Choose your next action?", "Choose at this station?"],
      options: ["Check", "Sort", "Pack", "Label"],
    },
    requests: {
      materials: "The learner's usual AAC or signals, event setup materials and a fictional practice scenario.",
      show: "I can ask for help or say all done during setup. I can also tell a partner when I need a break.",
      try: "Would you like to tell your partner what you need at this station?",
      apply: "You can use your messages in another community space, including to report that you are hurt or sick.",
      shortPrompts: ["Help with setup.", "What do you need?", "Need something here?"],
    },
    routines: {
      materials: "A real supply shelf, labeled bins and a check card, or locally provided photos of them.",
      show: "I can check what's in the bin and put it on the shelf when I'm finished.",
      try: "Which supply-station step would you like to take on?",
      apply: "You can adapt the same routine at another station, including asking someone to take over.",
      shortPrompts: ["Bin on the shelf.", "Which step now?", "Your choice here?"],
    },
    combinedMessage: {
      materials: "Supply-station materials and the learner's usual words, signs, board or keyboard.",
      show: "I can clarify 'help' by adding 'labels' in whatever mode works for me.",
      try: "What could you add to tell a coworker what kind of help you want?",
      apply: "In a different room, you can tell a partner which station you're finished with.",
      shortPrompts: ["Help with labels.", "Help with what?", "Done at which station?"],
    },
  },
} as const satisfies Record<string, RegisterScenarios>;
