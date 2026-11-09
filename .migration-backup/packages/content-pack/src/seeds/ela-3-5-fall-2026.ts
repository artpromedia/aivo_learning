/**
 * Sage Grades 3–5 reading. Each objective has a full sequence with its own
 * texts, feedback, transfer and evidence. The pull request records the review.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const visualSources = "ccss-ela.3.RI.7";
const character = "ccss-ela.4.RL.3";
const viewpoint = "ccss-ela.5.RL.6";
const argument = "ccss-ela.5.RI.8";

function grid(id: string, heading: string, cells: [string, string, string, string]): Asset {
  const [northWest, northEast, southWest, southEast] = cells;
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 178">
  <rect width="360" height="178" fill="#ffffff"/>
  <g fill="#17365a" font-family="sans-serif" text-anchor="middle">
    <text x="180" y="21" font-size="16" font-weight="bold">${heading}</text>
    <text x="180" y="44" font-size="13">North ↑</text>
    <text x="24" y="157" font-size="13">West</text><text x="337" y="157" font-size="13">East</text>
    <text x="180" y="169" font-size="13">South ↓</text>
  </g>
  <rect x="41" y="53" width="278" height="93" rx="4" fill="#e7f0fa" stroke="#17365a" stroke-width="2"/>
  <path d="M180 53v93M41 100h278" stroke="#17365a" stroke-width="2"/>
  <g fill="#102842" font-family="sans-serif" font-size="14" text-anchor="middle">
    <text x="110" y="81">${northWest}</text><text x="249" y="81">${northEast}</text>
    <text x="110" y="129">${southWest}</text><text x="249" y="129">${southEast}</text>
  </g></svg>`,
    alt: `${heading}. Northwest: ${northWest}. Northeast: ${northEast}. Southwest: ${southWest}. Southeast: ${southEast}.`,
  };
}

function organizer(id: string, heading: string, columns: [string, string, string], alt: string): Asset {
  const [left, middle, right] = columns;
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 132">
  <rect width="390" height="132" fill="#fff"/>
  <g fill="#e7f0fa" stroke="#17365a" stroke-width="2">
    <rect x="8" y="39" width="119" height="81" rx="6"/><rect x="135" y="39" width="120" height="81" rx="6"/><rect x="263" y="39" width="119" height="81" rx="6"/>
  </g>
  <g fill="#102842" font-family="sans-serif" text-anchor="middle">
    <text x="195" y="24" font-size="16" font-weight="bold">${heading}</text>
    <text x="67" y="63" font-size="14">${left}</text><text x="195" y="63" font-size="14">${middle}</text><text x="322" y="63" font-size="14">${right}</text>
  </g>
  <path d="M22 84h91m-91 19h91m36-19h92m-92 19h92m36-19h91m-91 19h91" fill="none" stroke="#64788e" stroke-width="1"/>
</svg>`,
    alt,
  };
}

const assets: Asset[] = [
  grid("courtyard-map", "School courtyard", ["Seed table", "Bench", "Water cart", "Notice board"]),
  grid("gallery-map", "Community gallery", ["City mural", "Clay models", "Ticket desk", "Photo wall"]),
  grid("park-map", "Reading park", ["Pine shelter", "Maple shelter", "Birch shelter", "Oak shelter"]),
  grid("museum-map", "Local museum", ["Music room", "Light room", "Making room", "Story room"]),
  grid("market-map", "Saturday market", ["Seed stall", "Fruit stall", "Soap stall", "Bread stall"]),
  grid("library-map", "Book fair", ["Comic table", "Poetry table", "Story table", "Puzzle table"]),
  {
    id: "workshop-times",
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 155">
      <rect width="380" height="155" fill="#fff"/>
      <rect x="13" y="12" width="354" height="131" rx="5" fill="#e7f0fa" stroke="#17365a" stroke-width="2"/>
      <path d="M126 12v131M13 48h354M13 80h354M13 111h354" stroke="#17365a"/>
      <g fill="#102842" font-family="sans-serif" font-size="15">
        <text x="36" y="35" font-weight="bold">Time</text><text x="148" y="35" font-weight="bold">Activity</text>
        <text x="36" y="70">1:15</text><text x="148" y="70">Stamp patterns</text>
        <text x="36" y="101">1:40</text><text x="148" y="101">Paper bridges</text>
        <text x="36" y="132">2:05</text><text x="148" y="132">Shadow puppets</text>
      </g></svg>`,
    alt: "Workshop schedule: stamp patterns at 1:15, paper bridges at 1:40, shadow puppets at 2:05.",
  },
  organizer("character-board", "Find clues about a character", ["Thinks", "Says", "Does"],
    "Three empty columns labeled Thinks, Says, and Does, with room for two clues in each."),
  organizer("viewpoint-board", "Compare the telling", ["Same event", "Teller one", "Teller two"],
    "Three empty columns for the event both tellers describe and what each teller notices or knows."),
  organizer("argument-board", "Trace the support", ["Author's point", "Reason", "Evidence"],
    "Three empty columns for the author's point, a reason for it, and a detail that supports the reason."),
];

type AccessCues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];

const taughtContextFamilies: Record<string, string> = {
  [visualSources]: "map-and-note",
  [character]: "fiction-prose",
  [viewpoint]: "paired-prose-narrators",
  [argument]: "recommendation-and-observation",
};

function accessible(activity: Activity, source: string, cues: AccessCues): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const withSource = (prompt: string) => source ? `${source}\n\n${prompt}` : prompt;
  return {
    ...activity,
    tags: activity.tags ?? [`context:${taughtContextFamilies[activity.skillId]}`],
    prompt: withSource(activity.prompt),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: {
          prompt: withSource(supported),
          responseMode: "selection",
          supports: ["keep the source visible", "reread one sentence or caption at a time"],
        },
        LOW_VERBAL: {
          prompt: withSource(lowVerbal),
          responseMode: "selection",
          supports: ["use short action cues", "allow an answer without spoken explanation"],
        },
        NON_VERBAL: {
          prompt: withSource(nonVerbal),
          responseMode: "selection",
          supports: ["present options in fixed positions", "accept a point, gaze or agreed selection signal"],
        },
        PRE_SYMBOLIC: {
          prompt: withSource(`Facilitator: ${preSymbolic}`),
          responseMode: "selection",
          supports: ["read the original source aloud in short portions", "use large stable cards and honor the learner's agreed signal"],
        },
      },
    },
  };
}

function choices(options: [string, string, string], correct: 0 | 1 | 2): Activity["choices"] {
  return options.map((label, i) => ({ id: `choice-${i + 1}`, label, correct: i === correct }));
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

const draft: Omit<ContentPack, "review"> = {
  id: "ela-3-5-fall-2026",
  title: "Reading · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "3",
  skillGraphRefs: ["ccss-ela-1-8", "k12w1-reading-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-06T00:00:00Z",
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 6000 },
  levelAdaptations: {
    STANDARD: {
      description: "Read original passages and examine diagrams. Compare interpretations or evidence, then select a supported response or annotate the source.",
      supports: ["persistent excerpts and labeled graphics", "visible question beside each source"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Reread a short part at a time and use the visual organizer to sort clues before choosing a response.",
      supports: ["sentence and caption chunking", "graphic organizers"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use short action cues while keeping the passage, map and answer labels available. Choose a source-grounded answer without having to explain aloud.",
      supports: ["short action cues", "optional facilitator read-aloud"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Access the whole source, and choose a card or position using the established selection signal.",
      supports: ["stable choice layout", "partner-assisted scan"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator reads the original text in sections and uses raised maps, tokens and evidence cards to keep the relationships available. Record the learner's intentional selection as receptive comprehension evidence.",
      supports: ["facilitator read-aloud", "large objects and tactile layouts"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets,
  activities: [
    // Grade 3 · Use an illustration and the text together.
    accessible({
      id: "ela-35-visual-instruction", title: "Two sources, two jobs",
      skillId: visualSources, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["courtyard-map"],
      prompt: "The note tells what helpers will carry and which station needs it. The map gives the station's location. Together they tell me to carry the scoop to the northwest corner.",
    }, "Garden note: Helpers should bring the scoop to the seed table.", [
      "Find the job in the note. Find the seed table on the map. Join the job and the location in one answer.",
      "Note: carry the scoop. Map: find the seed table. Put those clues together.",
      "Track the scoop clue in the note and the seed table in the map. Indicate each source when its clue is read.",
      "Use a four-quadrant board with station cards and a large scoop token. Read the note and invite the learner to find the seed table. Model moving the scoop to the matching corner.",
    ]),
    accessible({
      id: "ela-35-visual-guided", title: "Find where the delivery goes",
      skillId: visualSources, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["gallery-map"],
      prompt: "Which corner should the delivery helper go to, and what should they carry?",
      choices: choices(["Northeast / map", "Northeast / tags", "Southeast / tags"], 1),
    }, "Gallery note: Take the new name tags to the clay models before visitors arrive.", [
      "Read the object and destination in the note. Locate the destination on the gallery map, then choose the matching corner and object.",
      "Find clay models on the map. Pick the corner and the item the note names.",
      "Find the destination label. Trace from its map square to the corner, then scan the corner-and-object cards.",
      "Use a raised four-square map and a tag token. Read the note, help the learner locate each named display, then scan the three corner-and-object options.",
    ]),
    accessible({
      id: "ela-35-visual-independent", title: "Bring the basket to the right shelter",
      skillId: visualSources, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["park-map"],
      prompt: "Which corner and item belong together for the first meeting?",
      choices: choices(["Southeast / pens", "Northeast / books", "Southeast / books"], 2),
      evidenceClaim: { demand: "recognition", note: "The learner selects a location-and-item combination using a note and map." },
    }, "Reading club note: Leave the basket of books at the oak shelter for the first meeting. Save the pens for the afternoon.", [
      "Read both sentences. Use the map and the sentence about the first meeting to select a corner and item.",
      "First meeting. Find its item in the note and its shelter on the map. Pick both.",
      "Locate the matching shelter on the map. Scan the options for the corner and first-meeting item.",
      "Read each sentence once and provide a raised map with four shelter cards. Present each answer pair in the original order, pausing between pairs. Record the choice before checking it.",
    ]),
    accessible({
      id: "ela-35-visual-formative", title: "Tell which source supplies each clue",
      skillId: visualSources, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["museum-map"],
      prompt: "Which option gives the room's corner and names the source that shows the corner?",
      choices: choices(["Northwest / map", "Northeast / note", "Northeast / map"], 2),
    }, "Museum note: Before opening, meet the guide in the light room.", [
      "Find the room named in the note. Which source shows its corner? Choose the option with both pieces.",
      "Light room. Find its corner. Pick the corner plus where you found it.",
      "Trace the room's square on the map. Indicate the card that pairs its corner with the source you used.",
      "Read the note and present the map with room cards. Provide two large source cards labeled Note and Map. Scan the three corner-and-source pairs without marking a preferred choice.",
    ]),
    accessible({
      id: "ela-35-visual-reteach", title: "Check the source before answering",
      skillId: visualSources, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["market-map"],
      prompt: "The message tells me why to go, to collect paper bags at the fruit stall. The map tells me where the fruit stall is, the northeast square. I need both parts to finish the errand.",
    }, "Market message: Collect paper bags at the fruit stall.", [
      "Read the message for the errand. Follow the fruit stall label to its square. Say or select which source gives each part.",
      "Message: what and why. Map: where. Match each clue to its source.",
      "Follow the fruit stall label, then match the bag clue and corner clue to Message or Map.",
      "Use a four-square board, a folded paper bag and two source cards. Model finding the job in the message and its location in the map, leaving a pause for the learner to track each source.",
    ]),
    accessible({
      id: "ela-35-visual-transfer", title: "Use the schedule in a new setting",
      skillId: visualSources, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      assetRefs: ["workshop-times"],
      tags: ["context:workshop-schedule"],
      prompt: "Which start time and supply should the helper report?",
      choices: choices(["1:40 / card", "1:15 / card", "1:40 / tape"], 0),
    }, "Workshop note: Bring a strip of card for the paper bridges session. The stamp activity has its own supplies.", [
      "Find the session and supply in the note. Scan the schedule rows for that session's start time.",
      "Find paper bridges in the schedule. Match its time and the supply from the note.",
      "Scan the schedule rows, then the time-and-supply cards. Indicate the card supported by both sources.",
      "Use three large row cards with the schedule times and labels. Read the note, then scan the rows. Present the time-and-supply cards at a steady pace and record the learner's selection.",
    ]),
    accessible({
      id: "ela-35-visual-summative", title: "Plan a book fair handoff",
      skillId: visualSources, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["library-map"],
      prompt: "Which corner should the helper visit at 2:10, and what should they do there?",
      choices: choices(["Northwest / trade", "Southeast / read", "Southeast / trade"], 2),
      rubric: rubric(
        ["scheduled-action", "Use the note to identify the 2:10 action.",
          "Selects reading, the earlier activity.", "Locates the 2:10 line but does not select its action.",
          "Selects trading as the action in the 2:10 line."],
        ["mapped-location", "Use the map to locate the table named in that line.",
          "Selects northwest, which is the comic table's corner.", "Finds the puzzle table but does not select its corner.",
          "Selects southeast, the puzzle table's corner."]),
    }, "Book fair note: Read at the story table at 1:50. At 2:10, trade a puzzle card at the puzzle table.", [
      "Find the 2:10 sentence. Use the map to locate its table and choose a corner-action pair.",
      "2:10. Match the job in the note to its corner on the map.",
      "Track the 2:10 line and its table label on the map. Scan the paired options in their listed order.",
      "Read the two time sentences and provide the labeled map. Scan each corner-and-action pair once, with a second scan if requested. Record the response without pointing out the answer.",
    ]),

    // Grade 4 · Explain how specific details reveal a character.
    accessible({
      id: "ela-35-character-instruction", title: "Read what the character does",
      skillId: character, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["character-board"],
      prompt: "I put 'saved a place' under Does and 'Which part was confusing?' under Says. Together the clues show Mina is considerate: she makes space for someone and asks what they need.",
    }, "Mina saved a place beside her at the crowded build table. When Arlo sat down, she turned the diagram toward him and asked, “Which part was confusing?”", [
      "Sort Mina's words and actions into the matching columns. Connect those clues to an interpretation.",
      "Find what Mina says. Find what she does. What do the clues show about her?",
      "Point to the words and action in the passage. Follow them to the Says and Does columns as the interpretation is read.",
      "Read the excerpt and use two large clue cards, a seat marker and a question card. Place each under Says or Does and model how the clues jointly show consideration.",
    ]),
    accessible({
      id: "ela-35-character-guided", title: "Connect a trait to an action",
      skillId: character, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["character-board"],
      prompt: "Which note describes Tavi and names the action that best supports the description?",
      choices: choices(["Careful / retests", "Bored / leaves", "Hasty / guesses"], 0),
    }, "The first wheel rolled in a wide curve. Tavi thought the axle might be loose. “Let's check one part at a time,” she said. She tightened the axle and rolled the wheel twice before marking the result.", [
      "Find what Tavi thinks, then what she does before writing the result. Choose the note that connects a trait to her action.",
      "Find Tavi's last action. Match the action to a trait.",
      "Track Tavi's test in the text. Choose the card that connects what she does to a trait.",
      "Read each sentence and set down cards for test again, leave and guess. Pair each trait card with its listed action, then scan the options while the learner follows the excerpt.",
    ]),
    accessible({
      id: "ela-35-character-independent", title: "Look beyond the first clue",
      skillId: character, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["character-board"],
      prompt: "Choose the description with the strongest action clue about Rui.",
      choices: choices(["Shy / yields turn", "Fair / swaps turns", "Firm / edits list"], 1),
      evidenceClaim: { demand: "recognition", note: "The learner selects a defensible trait and its textual clue." },
    }, "Rui wanted the first turn with the sound recorder. Then he saw that Jo had never used it. “You go first today,” he said, moving his own name to the second line on the turn sheet.", [
      "Read the thought, words and action. Choose the description and action pair supported by the whole excerpt.",
      "Find what Rui does with the turns. Match it to the best description.",
      "Find Rui's action after his first thought. Indicate the matching trait-and-action card.",
      "Read the excerpt, then put down an unmarked two-line turn sheet. Offer the three trait-and-action records in order and let the learner select with their agreed signal.",
    ]),
    accessible({
      id: "ela-35-character-formative", title: "Choose evidence that reveals a trait",
      skillId: character, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which clue most directly shows that Sela is willing to take responsibility?",
      choices: choices(["Bell rang twice", "Tape was blue", "Offers to repair"], 2),
    }, "The bell rang twice as the class packed up. Sela noticed that she had pulled the blue tape off the display border. “I'll stay and fix what I damaged,” she told the group.", [
      "Find Sela's words and compare them with the setting details. Choose the clue that shows what she will do about the damage.",
      "Which clue shows what Sela will do about her mistake?",
      "Scan the three clues. Point to or select the one that is about Sela's response to the damage.",
      "Read the excerpt and present large clue cards for bell, tape color and repair offer. Scan in order and let the learner choose the clue connected to Sela's response.",
    ]),
    accessible({
      id: "ela-35-character-reteach", title: "Separate scenery from character clues",
      skillId: character, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["character-board"],
      prompt: "The green sign tells me something about the setting. Ben's question and his choice to fetch a second ruler show that he notices when a partner needs help.",
    }, "A green sign hung over the tool shelf. Ben saw that Kai's ruler had snapped. “Would a longer one help?” he asked, and he fetched one from the shelf.", [
      "Place the green sign outside the character columns. Place the question and action in Says and Does. Use those two details to explain Ben's behavior.",
      "Sign: setting. Ben's question and action: clues about Ben.",
      "Match the sign to setting. Match the question to Says and the second ruler to Does.",
      "Read the passage and present three large tokens for sign, question and ruler. Model sorting the sign away from the character clues, then invite the learner to place or select the two clues about Ben.",
    ]),
    accessible({
      id: "ela-35-character-transfer", title: "Read a character in a play",
      skillId: character, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      assetRefs: ["character-board"],
      tags: ["context:short-play"],
      prompt: "Which interpretation is best supported by both Niko's line and the stage direction?",
      choices: choices(["Bossy / moves mark", "Flexible / adjusts", "Careless / pauses"], 1),
    }, "NIKO: Our first entrance is too crowded. What if I step back so you have room to carry the prop?\n[He moves his own tape mark and waits for his partner to rehearse the entrance.]", [
      "Read the dialogue and the action in brackets. Choose the description supported by both.",
      "Listen to what Niko says and what he does. Pick the trait-and-action pair.",
      "Locate the spoken line and the bracketed direction. Indicate the pair that fits both clues.",
      "Read the line, pause, then read the bracketed action. Move two large markers to represent the stage space without labeling a trait. Scan all three trait-and-action cards.",
    ]),
    accessible({
      id: "ela-35-character-summative", title: "Build a claim about a character",
      skillId: character, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "Which interpretation uses a specific action and matches the reason Aya gives?",
      choices: choices(["Record A", "Record B", "Record C"], 0),
      rubric: rubric(
        ["character-action", "Recognize the specific action that shows Aya testing a result.",
          "Chooses the record that says Aya moved the tray.", "Finds the second launch in the passage but does not choose a record naming it.",
          "Chooses a record that names Aya launching a second boat."],
        ["character-reason", "Connect the action to the reason expressed in Aya's words.",
          "Chooses the record that says Aya wanted to see whether the boat floats.", "Finds Aya's question but does not use it to judge a record.",
          "Chooses a record that names Aya's reason: to see whether the boat turns at the same spot."]),
    }, "After a paper boat drifted off course, Aya leaned closer to the water tray. “I wonder if it always turns at the same spot,” she said. She marked the turn on a sketch and sent a second boat down the tray.\n\nRecord A: Aya is curious. She launches a second boat to see if the turn repeats.\nRecord B: Aya is curious. She launches a second boat to see if it floats.\nRecord C: Aya is curious. She moves the tray to see if the turn repeats.", [
      "Compare Aya's stated reason with the action she takes next. Choose the pair that fits both clues.",
      "What does Aya want to find out? Match her action to a description.",
      "Track what Aya says and what she does next. Indicate the interpretation card that fits both.",
      "Read the excerpt and offer a tray sketch with two large boat markers. Read each interpretation card as you scan A, B and C in order. Record the choice before feedback.",
    ]),

    // Grade 5 · Explain what changes with the narrator's point of view.
    accessible({
      id: "ela-35-viewpoint-instruction", title: "The same event, two views",
      skillId: viewpoint, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["viewpoint-board"],
      prompt: "Both narrators describe the screen going dark. Sol notices the crew watching and thinks about how it looks. Ira describes seeing the timer expire. Reading both versions changes our understanding from a worry about appearances to an explanation of the shutdown.",
    }, "Sol: The screen went black, and everyone turned toward me. I wished I had another minute to finish.\nIra: From the side table, I saw the display timer reach zero. The screen went black exactly when it was scheduled to.", [
      "Name the event in both versions. Then put Sol's worry and Ira's timer observation in separate columns. Compare what each version lets you know.",
      "Same event: dark screen. Sol notices faces. Ira sees the timer. Compare what each teller adds.",
      "Track each voice from its passage to its column. Indicate which teller adds a worry and which adds an explanation.",
      "Read Sol and Ira in distinct, neutral voices. Use the screen card in the shared event column. Put a face card by Sol and a timer card by Ira as you model how the views differ.",
    ]),
    accessible({
      id: "ela-35-viewpoint-guided", title: "Find what one teller can explain",
      skillId: viewpoint, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["viewpoint-board"],
      prompt: "Which statement best explains what changes in Remy's account?",
      choices: choices(["Adds cause", "Changes place", "Adds a new bell"], 0),
    }, "Jin: At the garden gate, I heard one bell and hurried. I thought the tour was leaving without me.\nRemy: I rang one bell at the garden gate to show the tour would start in five minutes.", [
      "First find what stays the same. Reread Remy's line and choose what kind of information it adds.",
      "Same bell and gate. What does Remy add to the telling?",
      "Track each account's bell detail. Scan the options for what Remy knows that Jin is guessing.",
      "Read both accounts and put a bell token in the shared column. Read Remy's line again. Scan Cause, Place and New bell in the listed order, accepting the learner's signal.",
    ]),
    accessible({
      id: "ela-35-viewpoint-independent", title: "Explain why the same pause feels different",
      skillId: viewpoint, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["viewpoint-board"],
      prompt: "What information does Nia's point of view add about the pause?",
      choices: choices(["A changed ending", "A missing speaker", "A sound problem"], 2),
      evidenceClaim: { demand: "recognition", note: "The learner selects how a narrator's access changes the account." },
    }, "Haru: The speaker paused after the first line, and I thought she was trying to remember the next line.\nNia: From the sound desk, I saw the signal meter drop. The speaker stopped to let me reconnect the microphone.", [
      "Compare Haru's interpretation with what Nia can observe. Select what Nia's position allows the reader to learn.",
      "Both hear the pause. What can Nia see from the sound desk?",
      "Find the clue that is only in Nia's account. Indicate the option that explains what it adds.",
      "Read each account without changing its wording. Offer a stage marker and a sound-desk marker to track the narrators. Scan all three answer cards without marking an answer.",
    ]),
    accessible({
      id: "ela-35-viewpoint-formative", title: "Tell an observation from a guess",
      skillId: viewpoint, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which statement explains why Dev's view tells us less about the window?",
      choices: choices(["Sees the latch", "Only hears a tap", "Closes the window"], 1),
    }, "Dev, in the hall: I heard a tap and thought someone was knocking.\nLena, by the window: I saw the loose latch hit the frame. That was the tap Dev heard.", [
      "Find where Dev stands, and compare what the two tellers can sense. Choose the limit on Dev's account.",
      "Dev is in the hall. What does Dev sense?",
      "Compare each narrator's position. Indicate the card that shows why Dev can only guess.",
      "Place a hall mat and a window mat, then read each narrator's line at the corresponding mat. Scan the three options in order and record the response.",
    ]),
    accessible({
      id: "ela-35-viewpoint-reteach", title: "Hold the event steady",
      skillId: viewpoint, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["viewpoint-board"],
      prompt: "The covered tray is the same object in both versions. Omar does not see what is underneath, so his account sounds uncertain. Bea put the samples there and can tell us why they are covered. I keep the event in the center and put only the different details in the two teller columns.",
    }, "Omar: I lifted the corner of the cloth and wondered what was on the tray.\nBea: I had covered the clay samples so they would stay damp until the next class.", [
      "Put the covered tray in Same event. Put Omar's question and Bea's reason in separate columns. Compare the two accounts.",
      "Tray stays the same. Omar wonders. Bea explains why.",
      "Indicate the shared tray. Then match each teller with the part only that teller adds.",
      "Use one large tray card and separate Question and Reason cards. Read the passages, then model setting the shared object between the two accounts before matching the other cards.",
    ]),
    accessible({
      id: "ela-35-viewpoint-transfer", title: "Compare two poem speakers",
      skillId: viewpoint, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      assetRefs: ["viewpoint-board"],
      tags: ["context:paired-poems"],
      prompt: "What changes when we hear from the person upstairs?",
      choices: choices(["Rain moves inside", "A rhythm emerges", "The rain stops"], 1),
    }, "At the doorway:\nRain taps the steps.\nI watch my plans dissolve.\n\nUpstairs, by the drum:\nRain taps the steps.\nI play along until it keeps time.", [
      "Find the repeated event in the two short poems. Choose what the upstairs speaker's attention changes about how the rain is described.",
      "Same rain. The upstairs speaker plays a drum. How does the rain sound in that version?",
      "Track the repeated line, then the drum speaker's action. Indicate what that action adds to the telling.",
      "Read both short poems and set down one rain card as the shared event. Use a doorway marker and a drum marker for the speakers. Scan the three outcomes without suggesting an answer.",
    ]),
    accessible({
      id: "ela-35-viewpoint-summative", title: "Explain the lens of each teller",
      skillId: viewpoint, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "How does hearing from Fran change the reader's understanding of the flag?",
      choices: choices(["Warns about board", "Marks trail end", "Shows flag color"], 0),
      rubric: rubric(
        ["teller-access", "Distinguish what Fran knows from what Ellis guesses.",
          "Selects Ellis's guess that the flag marks the trail end.", "Selects the flag color, a detail both tellers know.",
          "Selects the warning about the board, the detail only Fran knows."],
        ["interpretive-effect", "Recognize what Fran's account explains about the flag.",
          "Treats the flag as a trail marker instead of explaining its purpose.", "Recognizes the shared flag but chooses a description of its appearance.",
          "Selects the flag's purpose as a warning about the loose board."]),
    }, "Ellis: At the footbridge I saw an orange flag. I thought it might mark the end of the trail.\nFran: I tied the orange flag to the rail to warn walkers about a loose board on the bridge.", [
      "Mark the detail that remains the same. Compare Ellis's guess with Fran's knowledge and choose what Fran's telling adds.",
      "Same orange flag. What does Fran know that Ellis only guesses about?",
      "Find Fran's action and its purpose. Scan the three options for what those details add.",
      "Read both versions and present one flag card. Leave a pause between the two tellers. Scan the listed options neutrally and record the learner's intentional choice.",
    ]),

    // Grade 5 · Connect reasons and evidence to the particular point they support.
    accessible({
      id: "ela-35-argument-instruction", title: "Connect a point to its support",
      skillId: argument, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["argument-board"],
      prompt: "The first point is to add a tool hook. The reason is that tools on the bench get in the way, and the two blocked trays are evidence for that reason. The count supports the hook, but it does not tell us that the floor needs new mats.",
    }, "Workshop proposal: Add a hook for tools to keep the workbench clear. On two cleanup days, tools left on the bench blocked both supply trays. The proposal also asks for new floor mats.", [
      "Place the hook recommendation under Point. Sort the blocked bench under Reason and the two observed days under Evidence. Then check whether those details say anything about mats.",
      "Hook is the point. Clear bench is the reason. Two blocked trays are evidence. Check where each clue belongs.",
      "Follow the recommendation, reason and counted observation into three columns. Indicate which point the observation supports.",
      "Use large cards for hook, clear bench and blocked trays, plus a separate mats card. Read the proposal, then model linking the three matching cards and leaving the mats card separate.",
    ]),
    accessible({
      id: "ela-35-argument-guided", title: "Choose the point a detail actually supports",
      skillId: argument, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["argument-board"],
      prompt: "Which recommendation does the wet-seat observation support most directly?",
      choices: choices(["Label the bins", "Cover the bench", "Change the bell"], 1),
    }, "Courtyard proposal: Cover the bench so students have a dry place to sit. After two showers, every seat on the exposed bench was wet. The proposal also recommends clearer labels on the recycling bins.", [
      "Name the two recommendations. Link the observation to the one that addresses wet seating.",
      "Wet seats are the clue. Which recommendation does that clue support?",
      "Track the wet-seat sentence and scan the recommendation cards. Indicate the card whose change answers that problem.",
      "Read both recommendations and the observation. Show large bench and bin markers. Scan all three recommendation cards, pausing after each one.",
    ]),
    accessible({
      id: "ela-35-argument-independent", title: "Match a count to the right claim",
      skillId: argument, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["argument-board"],
      prompt: "Which recommendation does the tally about returns support?",
      choices: choices(["Move return box", "Replace bins", "Extend game time"], 0),
      evidenceClaim: { demand: "recognition", note: "The learner selects which recommendation a recorded observation supports." },
    }, "Recreation room report: Move the game return box beside the exit so players see it as they leave. The monitor found seven unreturned pieces at the door last week. The report separately suggests replacing two cracked bins.", [
      "Find what the monitor counted and where. Select the recommendation that addresses that evidence.",
      "Seven pieces at the door. Which recommendation does this tally help support?",
      "Find the tally detail in the report. Indicate the card whose claim concerns the same place and problem.",
      "Read the full report and set out an exit card and a bin card. Scan each recommendation once, then reread the report if requested. Let the learner choose without sorting the cards for them.",
    ]),
    accessible({
      id: "ela-35-argument-formative", title: "Find what evidence is missing",
      skillId: argument, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which new observation would best support the still unsupported point about adding an umbrella rack?",
      choices: choices(["Door paint color", "Number of stools", "Puddles by door"], 2),
    }, "Entryway proposal: Place a low shelf by the door because students need a spot for instrument cases. During three rehearsals, cases blocked the aisle. The proposal also calls for an umbrella rack but does not explain why.", [
      "Cross off the case evidence because it supports the shelf. Choose a new observation that addresses a problem an umbrella rack could solve.",
      "Cases support the shelf. What new clue would support an umbrella rack?",
      "Find the recommendation without a reason. Indicate the observation about an entryway problem the rack might help solve.",
      "Read the proposal and present Shelf and Umbrella rack cards. Scan the three possible observations without attaching them to either card. Record which observation the learner connects to the rack.",
    ]),
    accessible({
      id: "ela-35-argument-reteach", title: "A detail does not support every point",
      skillId: argument, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["argument-board"],
      prompt: "Underlining the number is only a first step. Four unreadable labels give a reason to replace labels. The number says nothing about whether the storage trays should be moved. I draw an arrow to the label point and leave the other arrow blank until I have support.",
    }, "Supply shelf memo: Replace the drawer labels so students can find supplies without opening each drawer. Four labels were smudged beyond reading. The memo also proposes moving the trays to a different shelf.", [
      "Underline the number and what it describes. Link it to the point about labels. Ask what detail you would need to justify moving the trays.",
      "Four unreadable labels. Link that detail to the label point. Leave the tray point open.",
      "Follow the counted label detail to the matching recommendation on the board. Indicate which recommendation still needs evidence.",
      "Use separate large label and tray cards. Read the smudged-label observation, then model placing it with the label recommendation. Pause with the tray recommendation unpaired.",
    ]),
    accessible({
      id: "ela-35-argument-transfer", title: "Trace evidence in a display caption",
      skillId: argument, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:exhibit-caption"],
      prompt: "Which observation best supports the caption's point that the tray catches falling beads?",
      choices: choices(["The base is blue", "Six beads in tray", "A label is new"], 1),
    }, "Maker display caption: A shallow tray below the bead board keeps loose beads from rolling onto the floor. During one test, six beads came loose and all six landed in the tray. The display also used a blue base and a new label.", [
      "Find the caption's claim about the tray, then distinguish what was observed in the test from details about the display.",
      "Tray catches beads. Which observation shows that it worked?",
      "Find what happened during the test. Select the option that links the observation to the claim about the tray.",
      "Read the caption and show a large model of the display, using a flat tray and large nonrolling markers. Scan the observation cards in order. Record the choice before demonstrating the test.",
    ]),
    accessible({
      id: "ela-35-argument-summative", title: "Match evidence to the point it supports",
      skillId: argument, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["argument-board"],
      prompt: "Which record correctly links an observation to a recommendation it supports?",
      choices: choices(["Searches / signs", "Searches / kit", "Waits / signs"], 0),
      rubric: rubric(
        ["reported-observation", "Distinguish an observation in the note from one it does not report.",
          "Chooses waits, even though the note gives no wait data.", "Finds the evidence sentence but does not identify the reported searches.",
          "Chooses a pair that names the reported searches through drawers."],
        ["point-supported", "Link the reported searches to the recommendation they support.",
          "Chooses the kit recommendation for the reported searches.", "Identifies signs as a recommendation but pairs it with unreported waits.",
          "Pairs the reported searches with signs showing which drawers hold the tools."]),
    }, "Repair room note: Add signs showing which drawer holds each tool. During class, three groups opened several drawers before finding the right tool. The note also asks for an extra repair kit, but it does not include data on how long anyone waited for tools or how many kits were used.", [
      "Separate the two recommendations. For each answer pair, ask whether the note reports the observation and whether it addresses that recommendation.",
      "Find the observation the note actually reports. Match it to the recommendation it supports.",
      "Track both recommendations and the evidence sentence. Scan the pairs and indicate the one the note supports.",
      "Read the note in two parts and provide separate signs and kit cards. Scan the evidence-and-recommendation pairs in order, leaving both claim cards unmarked. Record the response before teaching feedback.",
    ]),

    {
      id: "ela-35-viewpoint-annotation", title: "Mark what each teller adds",
      skillId: viewpoint, type: "draw", phase: "independent_practice", difficulty: "stretch",
      assetRefs: ["viewpoint-board"],
      tags: ["context:paired-prose-narrators"],
      evidenceClaim: { demand: "independent_generation", note: "The learner generates an annotation of each teller's contribution and the effect of the second telling." },
      prompt: "Alex: The elevator stopped one floor early. I thought someone had pressed the wrong button.\n\nSam: I asked for the stop because I saw a cart that needed room.\n\nMark the shared event and connect each narrator to a detail only that person gives. Label which telling adds the reason for stopping.",
      rubric: rubric(
        ["shared-event", "Identify the event described by both tellers.",
          "Marks an unrelated detail or describes a different event.", "Marks the elevator but omits the early stop.",
          "Marks the elevator stopping one floor early as the shared event."],
        ["teller-contrast", "Show how the two tellers' details change what the reader learns.",
          "Connects neither detail to the appropriate teller.", "Connects one narrator to the right detail without identifying who explains the stop.",
          "Connects Alex to the guess and Sam to the cart, and identifies Sam as the teller who explains the stop."]),
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "Alex: The elevator stopped one floor early. I thought someone had pressed the wrong button.\n\nSam: I asked for the stop because I saw a cart that needed room.\n\nUse the three boxes. Mark what happened in the first. Connect each teller to the detail only they give. Label the account that adds the reason for stopping.",
            responseMode: "drawing",
            supports: ["keep both versions visible", "three-box organizer"],
          },
        },
      },
    },
  ],
};

export const ela35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: "2026-11-06T00:00:00Z",
  standards: [visualSources, character, viewpoint, argument],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four reading sequences use original passages to teach integration of text and illustrations, character analysis, narrative viewpoint, and evidence-to-claim reasoning.",
});
