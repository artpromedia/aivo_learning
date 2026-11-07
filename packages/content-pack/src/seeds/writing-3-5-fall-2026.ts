/**
 * Sage Grades 3–5 writing candidate. The pull request records curriculum
 * review for this AI-authored pack.
 */
import type {
  Activity,
  Asset,
  ContentPack,
  DifficultyLevel,
  InstructionalPhase,
  Rubric,
  RubricCriterion,
} from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const research = "ccss-writing.3.W.8";
const informative = "ccss-writing.4.W.2";
const opinion = "ccss-writing.5.W.1";

function organizer(
  id: string,
  alt: string,
  lanes: readonly [string, string, string],
): Asset {
  const panels = lanes.map((label, index) => {
    const x = 12 + index * 143;
    return `<rect x='${x}' y='16' width='128' height='83' rx='8' fill='#eef4fb' stroke='#324e68'/>
    <text x='${x + 64}' y='41' text-anchor='middle'>${label}</text>
    <path d='M${x + 14} 57h100m-100 17h100' fill='none' stroke='#7a8ea0'/>`;
  });
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 438 116'>
    <g font-family='sans-serif' font-size='13' fill='#193047'>${panels.join("")}</g></svg>`,
    alt,
  };
}

type AccessPrompts = readonly [
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
];

function accessible(activity: Activity, prompts: AccessPrompts): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = prompts;
  return {
    ...activity,
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: {
          prompt: supported,
          responseMode: "selection",
          supports: ["reveal one decision at a time", "leave source information visible"],
        },
        LOW_VERBAL: {
          prompt: lowVerbal,
          responseMode: "selection",
          supports: ["short action cues", "response by selection without spoken explanation"],
        },
        NON_VERBAL: {
          prompt: nonVerbal,
          responseMode: "selection",
          supports: ["stable option positions", "wait for pointing, gaze, or a confirmed partner-assisted choice"],
        },
        PRE_SYMBOLIC: {
          prompt: preSymbolic,
          responseMode: "selection",
          supports: ["large intact cards or tactile slots", "wait for an intentional signal before recording a choice"],
        },
      },
    },
  };
}

function criterion(
  id: string,
  description: string,
  emerging: string,
  developing: string,
  secure: string,
): RubricCriterion {
  return {
    id,
    description,
    levels: [
      { score: 0, label: "Emerging", descriptor: emerging },
      { score: 1, label: "Developing", descriptor: developing },
      { score: 2, label: "Secure", descriptor: secure },
    ],
  };
}

function model(
  id: string,
  skillId: string,
  title: string,
  phase: "instruction" | "reteach",
  prompt: string,
  assetRef: string,
  prompts: AccessPrompts,
): Activity {
  return accessible({
    id, skillId, title, type: "narration", phase, difficulty: "intro", prompt,
    assetRefs: [assetRef],
    evidenceClaim: {
      demand: "unscored_expression",
      note: "Follow or point to steps in a worked model. Treat any response as participation.",
    },
  }, prompts);
}

function select(
  activity: {
    id: string;
    skillId: string;
    title: string;
    phase: InstructionalPhase;
    difficulty: DifficultyLevel;
    source: string;
    prompt: string;
    options: readonly [string, string, string];
    key: 0 | 1 | 2;
    note: string;
    assetRef?: string;
    contextFamily?: string;
    rubric?: Rubric;
  },
  prompts: AccessPrompts,
): Activity {
  const withSource = (prompt: string) => `${activity.source}\n\n${prompt}`;
  const [supported, lowVerbal, nonVerbal, preSymbolic] = prompts;
  return accessible({
    id: activity.id,
    skillId: activity.skillId,
    title: activity.title,
    phase: activity.phase,
    difficulty: activity.difficulty,
    type: activity.phase === "summative" ? "tap" : "multiple_choice",
    prompt: withSource(activity.prompt),
    choices: activity.options.map((label, index) => ({
      id: `choice-${index + 1}`, label, correct: index === activity.key,
    })),
    ...(activity.assetRef ? { assetRefs: [activity.assetRef] } : {}),
    ...(activity.contextFamily ? { tags: [`context:${activity.contextFamily}`] } : {}),
    ...(activity.rubric ? { rubric: activity.rubric } : {}),
    evidenceClaim: { demand: "recognition", note: activity.note },
  }, [withSource(supported), withSource(lowVerbal), withSource(nonVerbal), withSource(preSymbolic)]);
}

function write(
  id: string,
  skillId: string,
  title: string,
  source: string,
  prompt: string,
  supportedPrompt: string,
  assetRef: string,
  rubric: Rubric,
  note: string,
): Activity {
  return {
    id, skillId, title, type: "draw", phase: "independent_practice", difficulty: "core",
    prompt: `${source}\n\n${prompt}`,
    assetRefs: [assetRef],
    rubric,
    evidenceClaim: { demand: "independent_generation", note },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: {
          prompt: `${source}\n\n${supportedPrompt}`,
          responseMode: "drawing",
          supports: ["keep source information visible", "offer blank writing spaces and reread the prompt"],
        },
      },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "writing-3-5-fall-2026",
  title: "Sage Writing: Grades 3–5",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "3",
  skillGraphRefs: ["ccss-writing-k-8", "k12w1-writing-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-06T00:00:00Z",
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 7000 },
  levelAdaptations: {
    STANDARD: {
      description: "Develop writing through worked examples, decisions about drafts, and handwritten responses on a canvas.",
      supports: ["source notes in view", "labeled writing organizers", "blank writing spaces"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Separate the steps in each writing decision. Preserve the choice of words and organization in constructed responses.",
      supports: ["one step at a time", "source and organizer kept visible"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use concise action cues and select a proposed wording or organization. A chosen record provides recognition evidence.",
      supports: ["read options and source information aloud if useful", "short option labels"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Choose among displayed records with pointing, gaze, or an agreed access signal. Spoken explanations are optional.",
      supports: ["fixed option positions", "partner-assisted option scan"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator pairs spoken source information with large tactile slots or concrete objects. The learner makes a deliberate selection.",
      supports: ["large intact objects or cards", "partner waits for a deliberate signal"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [
    organizer("note-route", "Three boxes in order: Find a fact, Say it briefly, File the note. Each box has room for a note.", [
      "Find a fact", "Say it briefly", "File the note",
    ]),
    organizer("before-after", "A note mat with labeled spaces for Before the event, After the event, and Check the source.", [
      "Before the event", "After the event", "Check the source",
    ]),
    organizer("article-map", "An article organizer with space for two groups of related details and a closing that draws on those groups.", [
      "Paragraph 1", "Paragraph 2", "Closing",
    ]),
    organizer("reason-map", "An opinion-writing organizer with spaces for the first reason group, the second reason group, and a check that each group is supported by facts.", [
      "Reason group 1", "Reason group 2", "Check the facts",
    ]),
  ],
  activities: [
    // Grade 3: gather a fact, paraphrase it as a note, and sort it.
    model(
      "w35-note-instruct", research, "Turn a fact into a note", "instruction",
      "Use the three boxes. Find a fact: the class field log says, ‘The group carried pencils and clipboards before walking out.’ Say it briefly in your own words: ‘packed tools first.’ File it under Before. A note keeps the meaning without copying the sentence.",
      "note-route",
      [
        "Listen to the field log. Point to Find a fact. Compare the long source sentence with ‘packed tools first,’ then move that shorter note to Before.",
        "Listen: the class brought writing tools before the walk. Point to the box for saying it briefly. Hear the shorter note: ‘packed tools first.’",
        "Follow the partner as they move from the source box to the short-note box and then the file box. Point to or signal the last box.",
        "Facilitator: put a large clipboard beside three textured mats. Read the source sentence. Move the clipboard to the middle mat while saying ‘packed tools first,’ then place a note in the file space. Pause so the learner can signal where the note goes.",
      ],
    ),
    select({
      id: "w35-note-guide", skillId: research, title: "Keep the meaning and choose a file",
      phase: "guided_practice", difficulty: "intro",
      source: "The field log says, ‘When the walk ended, the group wiped mud off the boots.’",
      prompt: "Choose a short note with the same meaning in the right file.",
      options: ["After | Cleaned", "After | Bought", "Before | Cleaned"], key: 0, assetRef: "before-after",
      note: "The selected record shows recognition of an accurate paraphrase and category.",
    }, [
      "First find what happened to the boots. Next check when. Use the two labels on the mat to pick a note and its file together.",
      "Boots were wiped when the walk ended. Pick what happened and when.",
      "Leave the source sentence and the two files visible. Scan the three note-and-file cards. Indicate the card that fits both the action and time.",
      "Facilitator: show a large boot and a cloth. Place a textured strip for Before and a smooth strip for After. Read the source and scan the three labeled cards in order. Wait for the learner to select an action-and-time card.",
    ]),
    select({
      id: "w35-note-independent", skillId: research, title: "File a note from memory",
      phase: "independent_practice", difficulty: "core",
      source: "You remember that your group filled a jug before planting seedlings.",
      prompt: "Which short note and folder fit that memory?",
      options: ["Planted | Before", "Filled jug | After", "Filled jug | Before"], key: 2, assetRef: "before-after",
      note: "The selected record shows recognition of a relevant note and a correct folder, with no evidence of composing the note.",
    }, [
      "Say or reread the memory once. Look at the folder names, then choose the note that preserves the action and time.",
      "Remember the jug and when it was filled. Pick one note and folder.",
      "Match the illustrated jug action to a folder on the mat. Point to one of the three complete cards.",
      "Facilitator: show a jug and a large model seedling. Read the recalled event once, then scan each action-and-folder card with equal pause. Record the learner's deliberate selection.",
    ]),
    write(
      "w35-note-compose", research, "Write and sort two short notes",
      "A planting log says, ‘Before planting, we filled a tray with soil.’ You remember your group rinsed the trowels when planting was over.",
      "Handwrite a brief note about each fact on the canvas. Use your own words, and label the files Before and After.",
      "Make two labeled spaces on the canvas. Listen to the log and memory again. Write a brief note in each space using your own words, then check whether the meaning and time still match the source.",
      "before-after",
      { criteria: [
        criterion("paraphrase", "Condense the source and remembered fact in the learner's own words.",
          "The notes omit or change the two main actions.", "One note keeps its main action in the learner's own words.",
          "Both brief notes keep their original meanings and use the learner's own wording."),
        criterion("filing", "Use the provided time categories.",
          "Neither fact is placed under the correct category.", "One fact is filed correctly.",
          "The soil-tray note appears under Before and the tool-rinsing note under After."),
      ] },
      "The handwritten artifact can demonstrate brief paraphrased note generation and sorting with provided categories.",
    ),
    select({
      id: "w35-note-check", skillId: research, title: "Check that a note keeps the fact",
      phase: "formative_check", difficulty: "core",
      source: "A market log says, ‘After the tables were put away, we counted the leftover bags.’",
      prompt: "Which note preserves the fact and uses the correct time folder?",
      options: ["Tables | Before", "Counted bags | After", "Sold bags | After"], key: 1, assetRef: "before-after",
      note: "Recognizes a short, accurate note in the right folder.",
    }, [
      "Compare the action in each note with the log. Then check whether the folder preserves the time.",
      "What happened after the tables were away? Pick the card that keeps that fact.",
      "Follow the spoken or printed log, then scan the cards once. Select the card whose action and time both agree.",
      "Facilitator: use a large bag and a folded-table picture to represent the event. Read all three action-and-time records without emphasizing one. Accept an intentional choice.",
    ]),
    model(
      "w35-note-reteach", research, "Repair a changed note", "reteach",
      "The source reads, ‘We stacked the boxes before the truck arrived.’ A draft note says ‘unpacked after.’ In Find a fact, reread the action and time. In Say it briefly, keep ‘stacked boxes.’ In File the note, choose Before. Check both details against the source.",
      "note-route",
      [
        "Compare the source to the draft one part at a time. Underline the action, then the time. Move the repaired note through the last two boxes.",
        "The boxes were stacked, and it happened before arrival. Follow the repaired note from the middle box to the file box.",
        "Point to the printed source as the partner traces the short note. Indicate the last box when the note is ready to file.",
        "Facilitator: use a large carton and a large truck model. Demonstrate stacking first. Move a textured note from the short-note mat to the file mat and pause for the learner's signal.",
      ],
    ),
    select({
      id: "w35-note-transfer", skillId: research, title: "Sort museum notes by topic",
      phase: "transfer", difficulty: "stretch", contextFamily: "museum-notes",
      source: "Use two folders: Materials and Uses. A museum label says, ‘This game counter was carved from wood.’ You remember using a counter to keep score. A: ‘wood counter’ in Materials, ‘keeps score’ in Uses. B: ‘keeps score’ in Materials, ‘wood counter’ in Uses. C: ‘metal counter’ in Materials, ‘keeps score’ in Uses.",
      prompt: "Pick the record that keeps both facts and files them correctly.",
      options: ["Museum record A", "Museum record B", "Museum record C"], key: 0,
      note: "Recognizes two accurate notes in their categories when the files change from time to topic.",
    }, [
      "Name each folder's job. Check the material detail from the label and the use detail from memory. Select a record that gets both right.",
      "Materials means what it is made of. Uses means what it does. Pick one record for both notes.",
      "Put one folder beside a material sample and the other beside a score sheet. Scan the three complete records and indicate the one that fits both files.",
      "Facilitator: offer a large wood sample and a large paper score sheet beside two distinct mats. Read the museum label and recalled use. Read each paired record at equal pace and record the selected card.",
    ]),
    select({
      id: "w35-note-summative", skillId: research, title: "Check a library cart record",
      phase: "summative", difficulty: "core",
      source: "A cart guide says, ‘Push the handle to move the cart.’ You remember that the handle feels ridged. Files: How to use; What it feels like. Card A: ‘grip has ridges’ for use, ‘push grip’ for feel. Card B: ‘push grip’ for use, ‘grip has ridges’ for feel. Card C: ‘pull shelf’ for use, ‘grip is smooth’ for feel.",
      prompt: "Which record puts both brief notes in the right files?",
      options: ["Cart record A", "Cart record B", "Cart record C"], key: 1,
      note: "Selecting the correct record shows recognition of two accurate notes and their filing, not independent note creation.",
      rubric: { criteria: [
        criterion("facts", "Select notes preserving the cart guide and recalled feel.",
          "Neither selected note preserves its source.", "One selected note preserves its source.",
          "The selected notes preserve both pushing the handle and the ridged grip."),
        criterion("categories", "Recognize where the two kinds of information belong.",
          "The selected record places neither fact in the right file.", "It places one fact in the right file.",
          "The selected record places the action under use and the texture under feel."),
      ] },
    }, [
      "Read the guide and memory again. Check the two file names. Decide which record keeps both facts and their files.",
      "One file is for using the cart. The other is for how the grip feels. Pick one record for both.",
      "Keep the two labels visible. Look at or listen to records A, B, and C, then indicate one.",
      "Facilitator: use a large ridged object and model pushing a handle. Set out two distinct file mats. Read the guide, memory, and each paired record aloud in order. Record an intentional choice before giving feedback.",
    ]),

    // Grade 4: group related facts into informative paragraphs and close.
    model(
      "w35-info-instruct", informative, "Organize a two-part article", "instruction",
      "An article about a school garden needs two groups. In Paragraph 1, keep the growing facts together: the class loosens soil and waters seedlings. In Paragraph 2, keep the visitor facts together: path markers and plant labels help people find their way. A closing can bring these threads together: ‘The garden makes space for growing plants and for showing visitors what grows there.’",
      "article-map",
      [
        "Read the two growing facts together and move them into Paragraph 1. Put the visitor facts into Paragraph 2. Listen for how the closing names both groups.",
        "Find the plant facts. Then find the visitor facts. Follow the closing back to each group.",
        "Track the first two boxes while the partner reads each set of facts. When you hear each part of the closing, point to its box.",
        "Facilitator: place large watering-can and garden-sign pictures beside two textured paragraph mats. Read each group and move its picture to the corresponding mat. Read the closing while touching both mats, then let the learner indicate either group.",
      ],
    ),
    select({
      id: "w35-info-guide", skillId: informative, title: "Group details about a school fair",
      phase: "guided_practice", difficulty: "intro",
      source: "An article needs one paragraph about entering a school fair and another about finding a station. Facts: a greeter hands out maps; an entrance sign shows where to line up; colored flags mark stations; each table has a large number.",
      prompt: "Which two details belong together under Finding a station?",
      options: ["Map + line sign", "Flags + numbers", "Greeter + flags"], key: 1, assetRef: "article-map",
      note: "Recognizes two details that fit the same paragraph purpose.",
    }, [
      "Name the job of the second paragraph. Check each pair for details that help people locate a station once they are inside.",
      "Finding a station. Which two details show where a station is?",
      "Keep the two paragraph names in view. Compare the two details on each card, then point to the pair that fits the second paragraph.",
      "Facilitator: set out large pictures for all four details beside the two-space paragraph mat without filing them. Read each paired choice aloud in order and wait for a choice.",
    ]),
    select({
      id: "w35-info-independent", skillId: informative, title: "Spot an organized article plan",
      phase: "independent_practice", difficulty: "core",
      source: "An article about a tool cart has four facts: hooks hold tools upright; labeled bins hold loose parts; wheels help the cart move; a handle lets a person guide it. A: group hooks with wheels and bins with handle; close about storage and moving. B: group hooks with bins and wheels with handle; close about the cart storing and moving supplies. C: group hooks with bins and wheels with handle; close by introducing a new tool shelf.",
      prompt: "Select the plan that groups the information and closes on those groups.",
      options: ["Cart plan A", "Cart plan B", "Cart plan C"], key: 1, assetRef: "article-map",
      note: "Recognizes an informative outline that groups facts and closes on the information presented.",
    }, [
      "Mark each fact as about storage or movement. Check the proposed groups, then check whether the closing returns to the two groups.",
      "The cart stores things and moves things. Pick the plan that keeps those groups and ends with their ideas.",
      "Read or scan one full plan at a time. Follow each group into a paragraph box and each proposed last idea into Closing. Indicate the fitting plan.",
      "Facilitator: use large bin and wheel cards as paragraph cues. Read each proposed plan at equal pace and show its two groups with pictures. Let the learner choose one plan without moving the facts for them.",
    ]),
    write(
      "w35-info-compose", informative, "Draft a short article about the lost-and-found",
      "Notes about the school lost-and-found: labels list where things were found; a log lists when things were found; a shelf holds coats; a tray holds small items.",
      "Write two short paragraphs grouping related facts, then add a closing connected to the information in both groups.",
      "Use the first two boxes to plan two groups. Leave the wording to yourself. Handwrite the two short paragraphs on the canvas, then add one closing that returns to what the article explains.",
      "article-map",
      { criteria: [
        criterion("grouping", "Develop each paragraph with related facts.",
          "Related details are scattered or missing.", "One paragraph groups related details, or both groups lack development.",
          "Two short paragraphs each develop a related set, such as records and storage."),
        criterion("closure", "Tie the closing to the information presented.",
          "No closing appears, or it starts an unrelated topic.", "The closing repeats one detail with no broader connection.",
          "The closing connects the two information groups to how the lost-and-found helps people recover items."),
      ] },
      "The handwritten artifact can demonstrate grouping in paragraphs and an original closing using supplied source facts.",
    ),
    select({
      id: "w35-info-check", skillId: informative, title: "Choose an ending supported by two groups",
      phase: "formative_check", difficulty: "core",
      source: "One paragraph explains that a bike library checks tires and brakes before lending bikes. The other describes how volunteers label shelves for different helmet sizes. A: ‘Next year the library will start a soccer team.’ B: ‘The shelves have many labels.’ C: ‘Bike checks and organized helmets help riders get ready to leave.’",
      prompt: "Which closing fits both groups of information?",
      options: ["Ending A", "Ending B", "Ending C"], key: 2, assetRef: "article-map",
      note: "Recognizes a closing tied to the information in both paragraphs.",
    }, [
      "Read the two groups. Look for a closing that connects both to what the bike library does.",
      "One group checks bikes. One group sorts helmets. Pick an ending that uses both.",
      "Point to each paragraph box as it is read. Then scan endings A, B, and C and indicate the ending that fits the two groups.",
      "Facilitator: show large bike-check and helmet-shelf pictures in separate slots. Read the three endings without gestures that indicate the answer. Wait for a deliberate choice.",
    ]),
    model(
      "w35-info-reteach", informative, "Fix a misplaced detail and an unrelated ending", "reteach",
      "A draft puts ‘a bright label names the return slot’ inside a paragraph about book repairs. Move the label fact to the paragraph on returning books. ‘I like the color blue’ does not grow from either group. Close with what the groups teach: ‘Clear return directions and careful repairs keep books ready for the next reader.’",
      "article-map",
      [
        "Read the paragraph on repairs. Move the return label to the return paragraph. Check that the new ending uses something from both.",
        "The return label helps someone return a book. Follow it to the correct paragraph. Hear how the new ending brings both ideas together.",
        "Use the two boxes as stable places. Follow the partner's move of the return-label card, then indicate both boxes when the new ending is read.",
        "Facilitator: use a large book and a card representing the return slot. Show one detail moved to the return slot group, then touch both paragraph mats during the repaired ending. Let the learner signal when ready for another example.",
      ],
    ),
    select({
      id: "w35-info-transfer", skillId: informative, title: "Plan an article about a theater crew",
      phase: "transfer", difficulty: "stretch", contextFamily: "theater-crew",
      source: "Facts for a new article: a checklist tracks props; a shelf groups props by scene; a board tracks entrances; tape marks actors' waiting places. A: group checklist with shelf and board with tape; end with how organizing objects and people keeps scenes moving. B: group checklist with board and shelf with tape; use the same ending. C: group checklist with shelf and board with tape; end with a fact about ticket prices.",
      prompt: "Which outline groups related facts and uses a fitting closing?",
      options: ["Crew outline A", "Crew outline B", "Crew outline C"], key: 0,
      note: "Recognizes a suitable informative structure and closing in a new context.",
    }, [
      "Sort details by what they help the crew manage. Compare each pair and then check the ending.",
      "Two groups: props and people. Pick an outline that keeps those groups and ends on them.",
      "Scan one proposed outline at a time. Check the two groups and the ending using the same positions for all outlines.",
      "Facilitator: show a large prop picture and an actor waiting-place picture on separate mats. Read the complete outlines and allow time to select one. Avoid assigning individual details to mats before the response.",
    ]),
    select({
      id: "w35-info-summative", skillId: informative, title: "Judge a community workshop plan",
      phase: "summative", difficulty: "core",
      source: "A workshop article should explain learning and safe cleanup. Facts: a board lists the steps; a finished sample shows the result; a labeled drawer stores sharp tools; a tray catches scraps. A: board and sample; drawer and tray; close about learning the task and leaving the space safe. B: board and drawer; sample and tray; use the same closing. C: board and sample; drawer and tray; close by introducing the history of the town.",
      prompt: "Which plan fits the two purposes of the article?",
      options: ["Shop article A", "Shop article B", "Shop article C"], key: 0,
      note: "Selecting a plan shows recognition of coherent grouping and closure; independent article writing is assessed separately.",
      rubric: { criteria: [
        criterion("groups", "Recognize paragraphs that group learning and cleanup facts separately.",
          "The selected outline mixes the two groups.", "It groups one set coherently but misfiles other facts.",
          "The selected outline pairs the steps with the sample and tool storage with the scrap tray."),
        criterion("closing", "Recognize a closing tied to both sets of information.",
          "The selected closing introduces an unrelated subject.", "It returns to only one of the two sets.",
          "The selected closing refers to both learning the task and leaving the space safe."),
      ] },
    }, [
      "Reread the four facts. Check the two groups for a common job, then check each ending for a link to the article.",
      "First group: learn the task. Second group: clean up safely. Pick the plan that groups and closes on these ideas.",
      "Read each pair of paragraphs and ending in the same order. Use the two group names to compare the plan cards.",
      "Facilitator: offer a large sample picture and a cleanup tray picture for the two topic mats. Read each proposed plan at equal pace. Wait for a deliberate choice before discussing the groups.",
    ]),

    // Grade 5: support an opinion with related groups of reasons and facts.
    model(
      "w35-opinion-instruct", opinion, "Group reasons and attach their evidence", "instruction",
      "Opinion: the school should keep its lunchtime drawing table. One reason group is participation: the class sign-in sheet shows 18 different students used it this week. Another reason group is practical setup: a tray holds all the materials, and cleanup takes two minutes in the class trial. Use the reason map. Lead with participation to make the benefit clear, then show why running the table is manageable.",
      "reason-map",
      [
        "Find the reason that explains the benefit. Attach the sign-in fact to it. In the next box, link the tray and timing facts to practical setup.",
        "Put the sign-in count with participation. Put materials and cleanup time with setup. Follow that order.",
        "Use the two large reason labels. Follow where each fact card lands, then indicate the first box when the partner reads the two reasons in order.",
        "Facilitator: show a large tally-sheet card, tray picture, and clock picture. Pair them with two textured reason mats while reading the reason and matching fact aloud. Pause for the learner to signal which group comes first.",
      ],
    ),
    select({
      id: "w35-opinion-guide", skillId: opinion, title: "Match evidence to an access reason",
      phase: "guided_practice", difficulty: "intro",
      source: "A student argues for putting a book swap near the school entrance. The reason is that people can reach it during family pickup. A: pickup route maps show all three exits pass the entrance. B: six book covers are red. C: the book cart has four shelves.",
      prompt: "Which note best supports that reason?",
      options: ["Route note A", "Cover note B", "Shelf note C"], key: 0, assetRef: "reason-map",
      note: "Recognizes which factual detail supports the stated reason.",
    }, [
      "Point to the access reason. Ask which note explains who will pass the swap area at pickup.",
      "Find a fact about reaching the swap at pickup. Pick one note.",
      "Keep the access label in view. Scan the route, cover, and shelf note cards. Signal the note that explains who passes the swap.",
      "Facilitator: show a large floor-route map, cover card, and shelf picture. Read each fact exactly once. Ask which fact links the pickup path to the entrance and wait for a choice.",
    ]),
    select({
      id: "w35-opinion-independent", skillId: opinion, title: "Choose a reason map for a repair cart",
      phase: "independent_practice", difficulty: "core",
      source: "Opinion: keep a classroom repair cart. Lead with keeping supplies usable, then show it is easy to manage. Facts from a trial: ten torn folders were fixed; broken clasps on two boxes were replaced; the cart fits beside the doorway; a weekly check took four minutes. A: group doorway and check first, then repaired folders and boxes. B: group folders with doorway and boxes with check. C: group repaired folders and boxes first, then doorway and check.",
      prompt: "Which map groups the facts and uses the intended order?",
      options: ["Cart map A", "Cart map B", "Cart map C"], key: 2, assetRef: "reason-map",
      note: "Recognizes related reason groups backed by facts and ordered for a stated purpose.",
    }, [
      "Look at what the writer wants the first reason to do. Check which facts show usable supplies and which show an easy setup.",
      "Put keeping supplies usable first. Then show easy management. Pick one map.",
      "Scan the plans one at a time with the two reason labels visible. Indicate the plan with matching facts in the stated order.",
      "Facilitator: use large folder, box, doorway, and clock pictures. Read each plan and place its pictures temporarily in two empty slots, then clear them before the next plan. Accept a deliberate selection.",
    ]),
    write(
      "w35-opinion-compose", opinion, "Build two evidence-backed reason paragraphs",
      "Opinion: the school should keep a free table-games shelf. Trial notes: 24 students signed out games; four groups borrowed games twice; the games fit in one labeled bin; a volunteer sorted the shelf in five minutes.",
      "Write two short paragraphs supporting that opinion. Start with participation, then explain why the shelf is manageable. Group the facts by reason and explain how they support that reason.",
      "Write one reason per paragraph. Use the order Participation then Management. Keep the trial notes visible, choose the facts for each reason yourself, and explain why those facts support it.",
      "reason-map",
      { criteria: [
        criterion("reason-groups", "Group related reasons in the specified order.",
          "The reasons are unclear or mixed together.", "Two reasons are recognizable, but some information is grouped or ordered incorrectly.",
          "Participation comes first and management follows, with related details grouped under each."),
        criterion("factual-support", "Support and explain each reason using trial facts.",
          "Facts are missing, changed, or attached to unrelated reasons.", "Accurate facts support one reason or the links are only implied.",
          "Accurate trial facts support both reasons, with a clear link from each set of facts to its reason."),
      ] },
      "The handwritten paragraphs can demonstrate original grouping, ordering, and reasoning using provided trial facts.",
    ),
    select({
      id: "w35-opinion-check", skillId: opinion, title: "Check the fact behind a cost reason",
      phase: "formative_check", difficulty: "core",
      source: "A proposal for a seed exchange says it can start without buying new supplies. A: the classroom already has spare envelopes and a storage bin. B: two students prefer tall flowers. C: more students visited on Thursday.",
      prompt: "Which support fits that reason?",
      options: ["Supplies note A", "Flowers note B", "Visits note C"], key: 0,
      note: "Recognizes a fact that directly supports a reason, distinct from facts about preferences or participation.",
    }, [
      "Read the reason. Check which fact shows what the class already has rather than how people feel or when they came.",
      "No new supplies. Choose the note that helps show why.",
      "Scan the three notes without restating the preferred fact. Signal the one that supports the supplies reason.",
      "Facilitator: show large envelope, flower, and calendar cards. Read each record with the same wait time. Accept a reach, gaze, or agreed signal.",
    ]),
    model(
      "w35-opinion-reteach", opinion, "Repair mismatched support",
      "reteach",
      "A writer gives a safety reason for adding a marked route, then supports it with ‘the paint can is half full.’ That fact belongs with setup. In a route trial, students stayed out of the door swing when they followed the marks. Put that observation with safety. Put paint availability with setup. Lead with safety if the proposal's purpose is keeping entrances clear.",
      "reason-map",
      [
        "Name the job of each reason. Move the paint fact to setup. Link the door observation to safety and read it first.",
        "Paint belongs with setup. Clear doorway belongs with safety. Follow the moved cards.",
        "Keep both reason labels visible. Watch the partner trace the route observation to the safety mat and the paint note to the setup mat.",
        "Facilitator: use a large door picture and a large paint-container picture. Model one fact under each reason. Read safety first while touching its mat, then pause for a continuation signal.",
      ],
    ),
    select({
      id: "w35-opinion-transfer", skillId: opinion, title: "Use evidence in a proposal for audio directions",
      phase: "transfer", difficulty: "stretch", contextFamily: "audio-directions",
      source: "Opinion: add recorded directions at a museum activity station. Lead with visitors following the directions, then explain staffing. Trial notes: more groups completed the first step with recorded directions; visitors could replay the directions; one staff member updated the recording during a normal shift; the script file was reusable. A: put completion and replay first, then update and reuse. B: put update and reuse first, then completion and replay. C: mix replay with reuse and completion with update.",
      prompt: "Which plan supports both reasons in the intended order?",
      options: ["Audio plan A", "Audio plan B", "Audio plan C"], key: 0,
      note: "Recognizes factual clusters and intentional ordering in a new recommendation.",
    }, [
      "Separate evidence about what visitors could do from evidence about what staff had to do. Use the writer's requested order.",
      "Visitors first, staff next. Pick the two groups with facts that fit.",
      "Use the visitor and staff labels throughout the scan. Point to the plan that orders both groups and keeps each fact with its reason.",
      "Facilitator: offer a large visitor symbol and a staff desk picture. Read each proposed map aloud without leading gestures. Let the learner indicate one complete map.",
    ]),
    select({
      id: "w35-opinion-summative", skillId: opinion, title: "Judge a proposal for shade at pickup",
      phase: "summative", difficulty: "core",
      source: "An opinion proposes adding a shade canopy at pickup. The writer wants to explain comfort first and maintenance second. Trial facts: waiting families used the shaded area; the ground under the canopy was cooler; the canopy folded into an existing storage rack; a caretaker folded it in three minutes. A: put storage and folding first, then families and cooler ground. B: put families and cooler ground first, then storage and folding. C: pair families with storage, then cooler ground with folding.",
      prompt: "Which plan best uses the facts and the intended order?",
      options: ["Shade case A", "Shade case B", "Shade case C"], key: 1,
      note: "Selecting a plan shows recognition of supported, logically ordered reasons; the learner's own writing is assessed separately.",
      rubric: { criteria: [
        criterion("fact-groups", "Recognize facts that support comfort and maintenance.",
          "The selected plan mixes the evidence between both reasons.", "It groups the evidence correctly for only one reason.",
          "The selected plan puts families and temperature with comfort and storage and folding with maintenance."),
        criterion("order", "Recognize the writer's intended order of the two reasons.",
          "The selected plan does not distinguish the two reason groups.", "It uses two groups but starts with maintenance.",
          "The selected plan leads with comfort and follows with maintenance."),
      ] },
    }, [
      "Sort the four trial facts by the reason each supports. Then check which plan leads with comfort.",
      "Comfort first. Maintenance next. Pick the plan that uses each fact in its group.",
      "Show the two reason names in fixed positions. Read each complete plan and accept a point, gaze, or partner-confirmed selection.",
      "Facilitator: use a large canopy picture and a storage-rack picture to represent the reasons. Read each pair of groups as printed. Wait for the learner to choose before showing why one plan fits.",
    ]),
  ],
};

export const writing35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: "2026-11-06T00:00:00Z",
  standards: [research, informative, opinion],
  releaseNotes:
    "AI-authored candidate for curriculum-owner review. Three writing sequences cover note-taking and filing, informative paragraphs and closure, and opinion reasons backed by facts.",
});
