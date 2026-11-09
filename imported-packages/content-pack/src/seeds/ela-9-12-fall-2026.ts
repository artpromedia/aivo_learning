/**
 * Sage high-school reading sequences. The literary excerpts and the paired
 * practice documents were created for this pack. Review is recorded in the PR.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const evidence = "ccss-ela.RL.9-10.1";
const tone = "ccss-ela.RL.9-10.4";
const structure = "ccss-ela.RL.11-12.5";
const synthesis = "ccss-ela.RI.11-12.7";
const date = "2026-11-07T00:00:00Z";

function organizer(id: string, title: string, headings: [string, string, string]): Asset {
  const cells = headings.map((heading, i) => {
    const x = 8 + i * 140;
    return `<rect x="${x}" y="42" width="132" height="95" rx="6" fill="#edf2f8" stroke="#264363" stroke-width="2"/>
      <text x="${x + 66}" y="68" font-size="12">${heading}</text>
      <path d="M${x + 12} 96h108m-108 20h108" stroke="#7890a4"/>`;
  }).join("\n");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 428 148">
      <rect width="428" height="148" fill="#fff"/>
      <g fill="#152e45" font-family="sans-serif" text-anchor="middle">
        <text x="214" y="26" font-size="17" font-weight="bold">${title}</text>
        ${cells}
      </g>
    </svg>`,
    alt: `${title}. Three empty spaces labeled ${headings.join(", ")}.`,
  };
}

function table(id: string, title: string, heading: string, rows: ReadonlyArray<[string, string]>): Asset {
  const height = 72 + 28 * rows.length;
  const entries = rows.map(([name, value], i) => {
    const y = 67 + 28 * i;
    return `<path d="M9 ${y}h410" stroke="#9aafbe"/>
      <text x="23" y="${y + 18}">${name}</text><text x="291" y="${y + 18}">${value}</text>`;
  }).join("\n");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 428 ${height}">
      <rect width="428" height="${height}" fill="#fff"/>
      <rect x="9" y="39" width="410" height="${height - 44}" rx="4" fill="#edf2f8" stroke="#264363" stroke-width="2"/>
      <path d="M273 39v${height - 44}" stroke="#9aafbe"/>
      <g fill="#152e45" font-family="sans-serif" font-size="13">
        <text x="214" y="25" text-anchor="middle" font-size="17" font-weight="bold">${title}</text>
        <text x="23" y="58" font-weight="bold">Option</text><text x="291" y="58" font-weight="bold">${heading}</text>
        ${entries}
      </g>
    </svg>`,
    alt: `${title}. ${heading} by option. ${rows.map(([name, value]) => `${name}: ${value}.`).join(" ")}`,
  };
}

const shuttleTable = table("shuttle-table", "Evening shuttle trial", "Arrival", [
  ["Route Elm", "6:35 p.m."], ["Route Pine", "6:20 p.m."], ["Route Birch", "6:25 p.m."],
]);
const captionTable = table("caption-table", "Caption service estimates", "Cost", [
  ["Studio A", "180 credits"], ["Studio B", "210 credits"], ["Studio C", "195 credits"],
]);
const venueTable = table("venue-table", "Workshop venue capacities", "Seats", [
  ["Kiln Room", "28"], ["Press Room", "40"], ["Map Room", "36"],
]);
const archiveTable = table("archive-table", "Archive intake spaces", "Items", [
  ["Oak", "520"], ["Alder", "480"], ["Cedar", "620"],
]);

const assets: Asset[] = [
  organizer("inference-board", "Build an evidence trail", ["Inference", "Text details", "Connection"]),
  organizer("word-board", "Trace the effect of diction", ["Original words", "Neutral replacements", "Change in effect"]),
  organizer("disclosure-board", "Track the order of disclosure", ["Earlier knowledge", "Later disclosure", "Effect of the order"]),
  organizer("sources-board", "Account for each source", ["Source A", "Source B", "Combined answer"]),
  shuttleTable, captionTable, venueTable, archiveTable,
  {
    id: "broadcast-diagram", kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 428 214">
      <rect width="428" height="214" fill="#fff"/>
      <path d="M180 38h68v165h-68z" fill="#e6e6e6"/>
      <g fill="#edf2f8" stroke="#264363" stroke-width="2">
        <rect x="16" y="48" width="144" height="58" rx="5"/>
        <rect x="16" y="130" width="144" height="58" rx="5"/>
        <rect x="268" y="90" width="144" height="58" rx="5"/>
      </g>
      <g fill="#152e45" font-family="sans-serif" text-anchor="middle">
        <text x="214" y="24" font-size="17" font-weight="bold">Interview booth locations</text>
        <text x="88" y="82" font-size="15">Booth A</text>
        <text x="88" y="164" font-size="15">Booth B</text>
        <text x="340" y="124" font-size="15">Booth C</text>
        <text x="214" y="120" font-size="13">Hall</text>
        <text x="340" y="178" font-size="13">Loading door</text>
      </g>
      <path d="M278 189h124" stroke="#264363" stroke-width="6"/>
    </svg>`,
    alt: "Interview booth locations. Booth C is beside the loading door. Booth A and Booth B are across the hall from the loading door.",
  },
];

const contexts: Record<string, string> = {
  [evidence]: "short-fiction",
  [tone]: "literary-prose",
  [structure]: "reordered-prose",
  [synthesis]: "memo-and-operating-data",
};

type Cues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type RubricRow = [id: string, description: string, emerging: string, developing: string, secure: string];

function promptWith(source: string, task: string): string {
  return `${source}\n\n${task}`;
}

function access(activity: Activity, source: string, cues: Cues): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const teachingSource = activity.type === "narration" ? promptWith(source, activity.prompt) : source;
  return {
    ...activity,
    tags: activity.tags ?? [`context:${contexts[activity.skillId]}`],
    prompt: promptWith(source, activity.prompt),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: {
          prompt: promptWith(teachingSource, supported), responseMode: "selection",
          supports: ["keep the entire source available", "reread one section at a time"],
        },
        LOW_VERBAL: {
          prompt: promptWith(teachingSource, lowVerbal), responseMode: "selection",
          supports: ["short action cues", "accept a selection without spoken explanation"],
        },
        NON_VERBAL: {
          prompt: promptWith(teachingSource, nonVerbal), responseMode: "selection",
          supports: ["stable source and option positions", "honor the learner's agreed point, gaze or switch signal"],
        },
        PRE_SYMBOLIC: {
          prompt: promptWith(teachingSource, `Facilitator: ${preSymbolic}`), responseMode: "selection",
          supports: ["neutral read-aloud in short parts with age-respectful props", "scan all options in order and honor the established selection signal"],
        },
      },
    },
  };
}

function choices(labels: [string, string, string], correct: 0 | 1 | 2): Activity["choices"] {
  return labels.map((label, i) => ({ id: `choice-${i + 1}`, label, correct: i === correct }));
}

function rubric(...rows: RubricRow[]): Rubric {
  return {
    criteria: rows.map(([id, description, emerging, developing, secure]) => ({
      id, description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function annotation(
  activity: Omit<Activity, "type" | "phase" | "adaptations" | "evidenceClaim">,
  source: string, supported: string, evidenceNote: string,
): Activity {
  return {
    ...activity, type: "draw", phase: "independent_practice",
    tags: [`context:${contexts[activity.skillId]}`],
    prompt: promptWith(source, activity.prompt),
    evidenceClaim: { demand: "independent_generation", note: evidenceNote },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: {
          prompt: promptWith(source, supported), responseMode: "drawing",
          supports: ["keep the full source and blank organizer visible", "use one organizer space at a time"],
        },
      },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "ela-9-12-fall-2026",
  title: "Reading · Grades 9–12 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "9",
  skillGraphRefs: ["ccss-ela-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { maxOnScreenChoices: 3, forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 6000 },
  levelAdaptations: {
    STANDARD: {
      description: "Read original literature and fictional documents, connect evidence to interpretations, and compare or synthesize sources. Select a supported reading or annotate a passage.",
      supports: ["keep full sources near the task", "use organizers for textual and source references"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Reread a passage in segments or track two sources one at a time. Use a blank organizer to keep the evidence available before selecting or annotating.",
      supports: ["chunk passages without omitting evidence", "organize evidence using labeled spaces"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use concise action cues with the complete passages and choices. Demonstrate interpretation through selection without explaining aloud.",
      supports: ["short action cues", "complete source and option set"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Track passages and source cards in stable positions. Use an agreed point, gaze or switch to select the interpretation supported by the same evidence.",
      supports: ["fixed option positions", "partner-assisted scanning"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Hear the complete original source in short portions. Use large, stable scene markers, line markers or source mats, and select through an established signal. The choice records recognition of textual evidence.",
      supports: ["read the entire text and each option neutrally", "use age-respectful large props and allow untimed responses"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets,
  activities: [
    // Grade 9 · Link precise evidence to an explicit reading or inference.
    access({
      id: "ela-912-evidence-instruction", title: "Link the strongest details to the claim",
      skillId: evidence, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["inference-board"],
      prompt: "My inference is that Ora wants the apprentice's contribution publicly recognized. Turning the nameplate outward makes it visible. Correcting the visitor establishes who did the work. The lamp and the hour set the scene, but neither supports that inference.",
    }, "At closing, the repair shop was lit by a single desk lamp. Ora turned the plate so that the name could be read from the street. When a visitor thanked Ora for repairing the clock, Ora pointed to the plate. “That was Niko's work. I only found a spring.”", [
      "Put the inference in the first space. Compare each selected detail with the lamp detail. Follow the model connection from action and speech to public credit.",
      "Claim: Ora wants Niko credited. Track the turned plate and the correction. Leave the lamp as setting.",
      "Follow the nameplate action and Ora's words into the evidence spaces. Track how each supports the claim.",
      "Read the scene with a broad nameplate and lamp card. Model turning the plate outward and reread Ora's correction. Place those clues by the claim and leave the lamp card separate.",
    ]),
    access({
      id: "ela-912-evidence-worked", title: "Work from an inference to two strong details",
      skillId: evidence, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["inference-board"],
      prompt: "I infer that Neri is protecting the books from a problem that happened before. Moving the cart away from the seam is evidence of a deliberate precaution. The remembered damage explains why that precaution fits this place. The clock identifies the hour but does not explain the choice. I connect each strong detail to the inference instead of treating every true sentence as equally useful evidence.",
    }, "A separate original scene: The clock above the desk struck six. Neri rolled the book cart away from the seam in the west wall and laid a folded cloth beneath the gap. When Jana asked whether the tables were ready, Neri pointed to the stain. “Last time the rain came through there, we lost the bottom shelf.”", [
      "Follow the inference, then the action and remembered event that support it. Compare their explanatory value with the clock detail.",
      "Inference: a precaution for the books. Track the moved cart and the earlier damage, then their links to the inference.",
      "Follow each selected detail into the evidence space and its connection to the claim. Keep the clock in the setting space.",
      "Read the scene and full worked explanation. Use a large cart card, wall-seam marker and clock card. Model pairing the precaution with the remembered damage, then leave the clock separate as setting. Offer a replay of any connection.",
    ]),
    access({
      id: "ela-912-evidence-guided", title: "Choose evidence for an inferred motive",
      skillId: evidence, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["inference-board"],
      prompt: "Which pair best supports the inference that Lena keeps the key to give someone else a chance to enter?",
      choices: choices(["Clouds and lock", "Note and request", "Ledger and key"], 1),
    }, "Lena entered the borrowed key in the hall ledger. Clouds pressed low over the courtyard. At the last bell she slipped a note beneath the door: “Mira, I can wait here until you get back from work.” The latch clicked. When the caretaker reached for the key, Lena asked to keep it for another hour.", [
      "Compare a setting detail, a record detail, and a detail about Mira. Which pair connects the intended visitor to Lena's action?",
      "Find a clue about who might come. Pair it with an action that makes entry possible.",
      "Track the actions and words in the passage. Scan the three evidence pairs before selecting.",
      "Read the whole scene and use a large key prop and note card. Read each paired label in order. Keep props centered and do not identify a preferred pair.",
    ]),
    access({
      id: "ela-912-evidence-independent", title: "Distinguish a supported inference from speculation",
      skillId: evidence, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["inference-board"],
      prompt: "Which interpretation best connects the receipt and Ivo's revision?",
      choices: choices(["Deliberate theft", "Family grievance", "Limits of records"], 2),
      evidenceClaim: { demand: "recognition", note: "Selects the interpretation supported by the contradiction between the receipt and the catalog label." },
    }, "The archive listed the box as lost. In a sleeve behind the index, Ivo found a signed receipt showing the archive had accepted it. The receipt did not say where anyone had put it afterward. Ivo changed the label to “location unconfirmed” and left the location field empty. At the door, he returned the borrowed sleeve without comment.", [
      "Compare what the receipt establishes with what remains unknown. Select the reading that accounts for Ivo's revision.",
      "The receipt proves one fact. The label changes. Which interpretation connects both?",
      "Keep the original label, receipt and revised label visible. Scan the three interpretations neutrally.",
      "Set out large receipt and catalog cards. Read both labels and the whole scene without filling in the location field. Scan each interpretation as listed.",
    ]),
    annotation({
      id: "ela-912-evidence-draw", title: "Annotate two details that support an inference",
      skillId: evidence, difficulty: "core", assetRefs: ["inference-board"],
      prompt: "Make an inference about why Jae waits. Mark two strong details with line numbers or short labels, then connect each to your inference.",
      rubric: rubric(
        ["specific-evidence", "Select two details that support the inference.", "Marks scenery or no identifiable source details.",
          "Marks one strong detail or a second detail that adds little support.", "Marks two strong details such as the loose latch, spare score, request to the attendant, or decision to wait."],
        ["reasoning", "Explain how the details support a defensible inference.", "Makes a claim about Jae that the text does not support.",
          "Gives a defensible inference but leaves one connection implicit.", "Connects the chosen details to helping the late musician reach the rehearsal or participate."]),
    }, "[1] The rehearsal room door had no window; a handwritten arrow pointed down the hall. [2] Jae left the latch loose, put a spare score on the empty stand, and pulled up a chair to wait. [3] “Send the new cellist this way when the late bus gets in,” Jae told the attendant. [4] Outside, a cart rattled past and turned at the stairwell.",
    "Use the three spaces. Mark your inference about why Jae waits, identify two details by number, and show what each contributes with short labels or arrows.",
    "Generates an inference and explains how two details support it."),
    access({
      id: "ela-912-evidence-formative", title: "Separate the best clue from background",
      skillId: evidence, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which sentence most directly supports the inference that Noor wants visitors to see evidence of the earlier mistakes?",
      choices: choices(["Sentence 1", "Sentence 2", "Sentence 3"], 2),
    }, "[1] Noon light moved across the exhibit table. [2] Noor asked for an extra sheet of glass to cover the display. [3] Instead of throwing away the misprinted first edition, Noor set it beside the corrected copy and labeled each change.",
    [
      "Compare what each sentence lets a visitor know about the work. Choose the strongest support for the stated inference.",
      "Which line makes earlier mistakes visible to visitors?",
      "Track the three numbered sentences. Scan the numbers without marking one in advance.",
      "Read the numbered sentences neutrally with three wide number cards. Keep all cards fixed. Ask which line most directly supports the inference and scan them in order.",
    ]),
    access({
      id: "ela-912-evidence-reteach", title: "Stop where the evidence stops",
      skillId: evidence, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["inference-board"],
      prompt: "The pale rectangle and the screw holes support the inference that a rectangular fitting or sign may have been attached. They do not establish what it said, what it was made of, or why it was removed. I record the limited inference and leave the cause unresolved.",
    }, "In the center of the hall door, Tessa found four screw holes around a pale rectangle. “Something covered this,” she said. Inside, last year's renovation minutes described repainting but did not mention a plaque or a vote.",
    [
      "Separate the physical clues from the missing record. Follow the model as it limits the inference to what the two details support.",
      "Holes plus a pale rectangle suggest an attached fitting or sign. The record gives no reason for removal.",
      "Follow the marks on the door to the supported inference. Leave the reason open on the board.",
      "Show a large rectangle with four corner marks and an empty note space. Read both parts. Model connecting the marks to a possible former fitting or sign and leaving its text, material and reason for removal unresolved.",
    ]),
    access({
      id: "ela-912-evidence-transfer", title: "Read dialogue and stage directions together",
      skillId: evidence, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:stage-dialogue"],
      prompt: "Which pair best supports the inference that Tess wants the credit corrected before the program circulates?",
      choices: choices(["Paused print + Kai", "Door + envelope", "Print + envelope"], 0),
    }, "[A printer starts. Tess reaches over and pauses the job.]\nTESS: The draft says I set the type. Put Kai's name in that line.\nJULES: The envelopes are stacked here. Should I bring them to the door?\nTESS: Give me one minute with the draft first.",
    [
      "Pair a stage direction with a line that names the correction. Compare how much each option explains.",
      "Find an action that delays circulation and a line that identifies the credit.",
      "Track dialogue and stage directions separately. Scan each evidence pair.",
      "Use a printer card, a draft sheet and a large envelope. Read each line without acting out a choice. Scan the pairs in order and record the selection before discussing.",
    ]),
    access({
      id: "ela-912-evidence-summative", title: "Support an inference about the curator's choice",
      skillId: evidence, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["inference-board"],
      prompt: "Which reading is best supported by two details from the passage?",
      choices: choices(["Donor anxiety", "Accurate record", "Fast installation"], 1),
      rubric: rubric(
        ["evidence-strength", "Recognize a reading supported by the loan slip and label revision.",
          "Selects installation speed based on the cart and the approaching opening.",
          "In a separate evidence trace, marks the slip or the revision without the other detail.",
          "Selects the reading supported by both the loan slip and the revised label."],
        ["inference-fit", "Connect the change in the label to a defensible inference about Mara.",
          "Attributes a motive to Mara that the passage does not establish.",
          "In a separate trace, notices the wording changed without connecting that change to the record.",
          "Selects the reading that Mara privileges an accurate ownership record over the existing donor account."]),
    }, "The side gallery was due to open before noon. A cart waited beside the painting. Mara checked the old label, which called the painting a gift, against a slip signed by the owner's family. The slip said it was on loan until October. Mara slid the old label into a file marked “Previous text,” then asked the installer to leave the frame in place while a corrected label was printed. She did not remove the family's name.",
    [
      "Find what the signed record changes and what Mara leaves unchanged. Choose the interpretation that accounts for both.",
      "Compare the old label, signed slip and replacement. Select the supported motive.",
      "Track the two records and Mara's action. Scan the interpretations without suggesting one.",
      "Read the old label detail, the signed slip detail and Mara's action with large record cards. Scan the three interpretations in order and record the selection before feedback.",
    ]),

    // Grade 10 · Compare contextual associations with neutral replacements.
    access({
      id: "ela-912-tone-instruction", title: "Compare diction and its neutral replacement",
      skillId: tone, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["word-board"],
      prompt: "Both versions describe sound traveling through town. 'Stitched' links the houses as cloth and 'hemmed' gives the silence a finished edge. The neutral verbs give locations but lose the suggestion that the railway holds the town together.",
    }, "Original: All evening, the freight wheels stitched the houses to the river; the last train hemmed the silence.\nNeutral version: Freight sounds reached the houses and the river all evening; the last train was followed by silence.",
    [
      "Compare the shared literal event. Follow how the two original verbs extend a single association and change the reader's experience.",
      "Same sounds. Track the two sewing words. Compare what the neutral version loses.",
      "Follow both verbs from the original to the replacements. Track the cloth association across the two parts.",
      "Read both versions. Use a large cloth strip to illustrate the shared association in the original and place separate neutral word cards beside it. Explain how the setting feels connected.",
    ]),
    access({
      id: "ela-912-tone-worked", title: "Work through the associations of two verbs",
      skillId: tone, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["word-board"],
      prompt: "First I keep the literal events constant: a memo was introduced, with a price at the bottom. 'Tiptoed' and 'hid' both suggest avoiding notice. Together they make the presentation sound evasive. Replacing them with 'was introduced' and 'listed' preserves the events but removes that implication. This explains a tonal effect without claiming that the price itself is false.",
    }, "A separate original passage: The memo tiptoed into the meeting and hid its price at the bottom of the page.\nNeutral comparison: The memo was introduced at the meeting and listed its price at the bottom of the page.", [
      "Track the unchanged events first. Then follow the two associations and compare what their neutral replacements remove.",
      "Same memo and price. Follow tiptoed and hid to the shared implication, then compare the neutral verbs.",
      "Keep both versions aligned. Follow each verb pair into the effect space without changing the literal facts.",
      "Read both versions and the full worked analysis neutrally. Use broad strips for the original and replacement verbs. Model their shared association and leave the truth of the price separate from the tone judgment.",
    ]),
    access({
      id: "ela-912-tone-guided", title: "Read a pattern of restrictive verbs",
      skillId: tone, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["word-board"],
      prompt: "How do the original verbs change the tone compared with the neutral account?",
      choices: choices(["Orderly welcome", "Restrained voices", "Comic abundance"], 1),
    }, "Original: The chair corralled the questions into a three-minute slot. By evening the ledger had swallowed the names of the people who raised them.\nNeutral version: The chair placed the questions in a three-minute slot. The evening ledger listed the questions without the speakers' names.",
    [
      "Compare what the two versions report. Choose the effect the associations of both original verbs create.",
      "Compare the two verb pairs. Which description fits their combined tone?",
      "Track each original verb and its replacement. Scan the three possible effects.",
      "Read the original and then the neutral version at the same pace. Use two wide text strips for the versions and read all three effects in order without emphasis.",
    ]),
    access({
      id: "ela-912-tone-independent", title: "Account for the mood two verbs create",
      skillId: tone, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["word-board"],
      prompt: "What effect do 'shouldered' and 'combed' have together that the neutral wording does not?",
      choices: choices(["Deliberate labor", "Empty stillness", "Gentle retreat"], 0),
      evidenceClaim: { demand: "recognition", note: "Selects the combined association created by two contextual verbs rather than the literal action alone." },
    }, "Original: The freighters shouldered the fog before sunrise. Onshore, the cranes combed the dark, one hook at a time.\nNeutral version: The freighters moved through the fog before sunrise. Onshore, the cranes operated in the dark.",
    [
      "Consider the actions suggested by each original verb. Select the effect they create when read together.",
      "Compare the originals with 'moved' and 'operated'. Select the change in effect.",
      "Keep both versions side by side. Track the verbs and scan the three interpretations.",
      "Read both versions beside large ship and crane cards. Give all three options equal emphasis and record the learner's selection before discussing the words.",
    ]),
    access({
      id: "ela-912-tone-formative", title: "Match diction to the passage's stance",
      skillId: tone, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which effect comes from pairing 'sputtered' with 'idled'?",
      choices: choices(["Mounting urgency", "Quiet approval", "Stalled progress"], 2),
    }, "Original: The proposal sputtered through debate, then idled on the agenda through the final meeting.\nNeutral version: The proposal was debated, then stayed on the agenda through the final meeting.",
    [
      "Compare the two accounts of the same event. Pick the effect added by the paired verbs.",
      "Track both original verbs. What changes from the neutral account?",
      "Scan the original and neutral lines, then scan the three descriptions of tone.",
      "Read both versions in an even voice. Place three broad effect cards in fixed positions and scan each neutrally after the passage.",
    ]),
    access({
      id: "ela-912-tone-reteach", title: "Separate an event from the attitude toward it",
      skillId: tone, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["word-board"],
      prompt: "'Announced' and 'displayed' name the events. 'Boasted' makes the claim sound self-congratulatory; 'paraded' makes the display feel staged. Together they imply that the board wants the audience to admire the announcement. The verbs do not establish that the figures are false.",
    }, "Original: The board boasted of the increase and paraded its figures across the lobby screen.\nNeutral version: The board announced the increase and displayed its figures on the lobby screen.",
    [
      "Track the unchanged events. Follow how both original verbs add attitude without changing what the figures actually say.",
      "Same announcement and display. Follow what 'boasted' and 'paraded' suggest together.",
      "Link each verb to its neutral partner. Follow the effect column as the model distinguishes attitude from evidence.",
      "Read both versions. Use a large screen card for the shared event and two text strips for the alternatives. Model sorting the event and the implied attitude into different spaces.",
    ]),
    access({
      id: "ela-912-tone-transfer", title: "Compare a poem with a neutral paraphrase",
      skillId: tone, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:verse-and-neutral-paraphrase"],
      prompt: "What does the word pattern in the poem add to the neutral version?",
      choices: choices(["Erases the past", "Makes repair felt", "Mocks the records"], 1),
    }, "Poem:\nThe ledger split along its seam.\nAt night I threaded names\nthrough the torn years\nuntil the binding held.\n\nNeutral paraphrase: The records were damaged. I reassembled the available names and dates until the records could be read again.",
    [
      "Look for words that share an association. Choose the effect that pattern adds to the work of restoring records.",
      "Compare the poem's repeated image with the neutral account. Select what it adds.",
      "Track the poem's image across its lines. Scan the three possible effects of the word pattern.",
      "Read the poem and paraphrase in order with a large closed ledger as a scene marker. Scan the effect cards neutrally before discussing the repeated imagery.",
    ]),
    access({
      id: "ela-912-tone-summative", title: "Explain how diction changes a room's atmosphere",
      skillId: tone, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["word-board"],
      prompt: "Which account best explains what the two original verbs add to the neutral description?",
      choices: choices(["Generous shelter", "Accurate measures", "Guarded scarcity"], 2),
      rubric: rubric(
        ["contextual-association", "Recognize the linked associations of 'rationed' and 'hoarded'.",
          "Treats the verbs as statements of exact measurements.",
          "In a separate annotation, identifies the association of one verb without connecting it to the other.",
          "Selects a reading that connects restricted light with warmth being kept in reserve."],
        ["tone-effect", "Recognize the tonal change from the neutral description.",
          "Reads the originals as creating a welcoming sense of plenty.",
          "In a separate annotation, notes a tonal difference without explaining the paired words.",
          "Selects the guarded feeling of scarcity produced by both personified actions."]),
    }, "Original: The landing window rationed its light. Below it the heavy door hoarded what little warmth the stairwell had.\nNeutral version: The landing window let in a little light. The heavy door kept some warmth in the stairwell.",
    [
      "Compare the same literal features in both descriptions. Choose an account of the effect produced by both original verbs.",
      "Track the two verb changes. Select the effect both originals create.",
      "Keep the two versions visible. Scan the effect cards after comparing both verb pairs.",
      "Read both versions beside a large landing illustration. Scan the three descriptions without adding a facial expression or emphasis that suggests one.",
    ]),

    // Grade 11 · Trace how the order of information shapes the reader's experience.
    access({
      id: "ela-912-structure-instruction", title: "Read the effect of an outcome-first opening",
      skillId: structure, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["disclosure-board"],
      prompt: "The opening puts the missing minute before its cause. As readers we first have reason to suspect a mistake. The earlier scene, revealed second, turns the missing minute into a deliberate act of respect. If the events appeared in time order, we would know the reason when the gap first appeared.",
    }, "Opening, midnight: The interview file had a clean minute of silence where the answer should have been. Jo wrote the start and end times twice.\nEarlier, after the interview: The speaker tapped the recorder. “Keep the rest. Could you take out the part where I name my sister?” Jo opened the editing file.",
    [
      "Follow what the opening allows the reader to assume. Compare it with what the second scene establishes. Then consider the effect of reversing the two scenes.",
      "First the gap. Then the request. Follow how the second scene changes what the gap means.",
      "Track the two scene cards in reading order, then follow what each makes available to the reader.",
      "Read both scenes and use wide File and Request cards. Put them in reading order and model how the second card changes the meaning of the first. Reverse the cards to demonstrate the difference.",
    ]),
    access({
      id: "ela-912-structure-worked", title: "Work through a delayed explanation",
      skillId: structure, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["disclosure-board"],
      prompt: "The opening shows the mirror without giving its purpose, so it first creates a question about Arin's choice. The later scene supplies the blocked view and the angle test, turning the mirror from an unexplained furnishing into a practical way to see the boats. If the night scene came first, readers would recognize the purpose immediately at sunrise. I explain the effect of the order, rather than merely retelling the two events.",
    }, "A separate original narrative, opening at sunrise: Arin hung the mirror on the north wall. Visitors turned from the window to the glass and back again.\nLater in the text, the night before: A stack of crates blocked the counter's view of the harbor. Arin tilted a spare mirror until the waiting boats appeared in it, then marked the angle on the wall.", [
      "List what the opening gives and withholds. Follow the later clue, then compare the present arrangement with reading the night scene first.",
      "Mirror first, reason later. Track how the explanation changes the first image.",
      "Follow the two scene cards in reading order. Track the missing purpose, its later explanation and the alternate-order comparison.",
      "Read both scenes and the worked reasoning. Use large mirror, crates and harbor cards. Model the information available in each scene, then reverse the scene cards to demonstrate how knowing the purpose first changes the effect.",
    ]),
    access({
      id: "ela-912-structure-guided", title: "Trace a question an opening makes readers ask",
      skillId: structure, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["disclosure-board"],
      prompt: "Why begin with the key on the desk before showing the note?",
      choices: choices(["Explains the shift", "Invites a revision", "Hides the object"], 1),
    }, "Opening, at closing: Ida set her brass key beside the unfinished repair log and left without it. The supervisor waited for her to turn around.\nEarlier that day: In the apprentice's locker was Ida's note. “Your first opening shift is tomorrow. Use my key. I'll ask for another after breakfast.”",
    [
      "Compare what the key looks like before the note with what the note makes it mean. Select the effect of placing the note second.",
      "Key first, note second. Choose how that order affects the reader.",
      "Track what the first scene leaves unresolved. Scan the three accounts of what the note changes.",
      "Show two large cards for the key and the note. Read the scenes in their given order. Then read the three effects neutrally and record the learner's choice.",
    ]),
    access({
      id: "ela-912-structure-independent", title: "Compare a late disclosure with chronological order",
      skillId: structure, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["disclosure-board"],
      prompt: "What would be lost if the third passage were placed before the first two?",
      choices: choices(["A false lead", "The storm scene", "A time marker"], 0),
      evidenceClaim: { demand: "recognition", note: "Selects the false lead produced by postponing a factual explanation." },
    }, "[1] At noon the survey boat came back without its usual bright pennant. From the jetty, Eli looked at the wind and said the storm must have taken it.\n[2] He followed the boat along the rail, scanning its rigging for more damage.\n[3] At dawn that same day, the captain had taken down the pennant herself; its red cloth made the bank markers harder to see.",
    [
      "Imagine learning the dawn scene before hearing Eli's explanation. Compare what a reader would expect in each order.",
      "Put dawn first in your mind. What effect of the original order would disappear?",
      "Keep the three parts in fixed order. Compare the opening knowledge in each arrangement, then scan the options.",
      "Read the passage with three wide scene mats. Ask the learner to consider the third scene first, without reordering the option cards. Read all three effects and accept a deliberate selection.",
    ]),
    annotation({
      id: "ela-912-structure-draw", title: "Map the order and the reader's changing knowledge",
      skillId: structure, difficulty: "core", assetRefs: ["disclosure-board"],
      prompt: "Mark what the opening lets a reader infer and which detail changes that inference. Use labels or arrows to explain how moving the final scene first would change the effect.",
      rubric: rubric(
        ["sequence-evidence", "Identify the opening clue and the later detail that changes its meaning.",
          "Marks unrelated scenery or confuses the scene order.",
          "Marks the closed gate or the offer without linking their places in the sequence.",
          "Marks the closed gate in the opening and the later offer to open the space after the count."],
        ["structural-effect", "Explain what the reader gains or loses when the order changes.",
          "Describes the gate without explaining the effect of the ordering.",
          "Recognizes an altered expectation but does not compare the two arrangements.",
          "Explains how the present order lets readers first expect exclusion and then revise that expectation, while the alternate order supplies the reason before the closing image."]),
    }, "Opening, just before dusk: From the pavement the new gate looked final. When it clicked shut, Vale stayed where she was; the others had already begun walking back.\nEarlier, at the table: The caretaker drew a line across the plan. “For the count we keep the gate closed. When it's over, I'll open it for anyone who wants to look.” Vale folded her map and stayed.",
    "Use the first two spaces to mark what readers know before and after the caretaker's explanation. Use the third to show how the effect changes if the earlier scene is read first.",
    "Generates an account of delayed disclosure with textual evidence and a reordered comparison."),
    access({
      id: "ela-912-structure-formative", title: "Choose when to reveal a cause",
      skillId: structure, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which version keeps the reader in the same uncertainty as Rem until the last scene?",
      choices: choices(["Schedule first", "Call before delay", "Cause at the end"], 2),
    }, "Three possible scenes: Rem waits by a shuttered booth, unable to tell why the usual call has not come. The dispatcher reads a schedule showing that the call was moved back an hour. Later the delayed call reaches Rem.\n\nSchedule first: Show the dispatcher, then the wait, then the call.\nCall before delay: Open with the delayed call, then show the dispatcher and the wait.\nCause at the end: Show the wait, then the delayed call, then reveal the dispatcher's schedule.",
    [
      "Compare when Rem and the reader get the cause. Choose the arrangement that postpones the explanation.",
      "Which order leaves the reader waiting without the reason until the final scene?",
      "Follow what each ordering gives the reader first and last. Scan all three arrangements.",
      "Read Rem's wait, the schedule, and the call without dramatizing any option. Scan each complete ordering neutrally and let the learner signal a choice.",
    ]),
    access({
      id: "ela-912-structure-reteach", title: "Distinguish shared uncertainty from dramatic irony",
      skillId: structure, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["disclosure-board"],
      prompt: "The audience knows the cause before Ana does. We watch her make preparations for the wrong arrival and wait for her to find out. If the notice came after Ana finished, the audience would share her uncertainty rather than anticipate the correction.",
    }, "Scene 1, backstage: A posted notice says the ferry will arrive at the west landing.\nScene 2, at the east landing: Ana lays out welcome flags. She has not seen the notice.",
    [
      "Track who knows the landing change in each scene. Compare the effect of showing the notice first and showing it later.",
      "Audience sees the notice first. Ana does not. Follow how the waiting feels different.",
      "Use separate audience and Ana spaces. Follow the notice card to the space where the information is available.",
      "Use large landing and notice cards. Read both scenes. Show that the audience has the notice during the second scene, then model moving the notice later and compare the two effects.",
    ]),
    access({
      id: "ela-912-structure-transfer", title: "Analyze a stage effect before its explanation",
      skillId: structure, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:staged-sound-and-dialogue"],
      prompt: "What does placing the sound before the stage explanation accomplish?",
      choices: choices(["Confirms a rumor", "Creates suspense", "Resolves conflict"], 1),
    }, "[A low knocking repeats behind the curtain. Bea turns away from the exit.]\nBEA: It began as soon as we put the register away.\n[The knocking stops. In the next scene the curtain opens. Ruan pulls a loose signboard away from the window.]\nRUAN: Look at the edge. The wind kept tipping it against the frame.",
    [
      "Compare what the audience can hear in the first scene with what it can see later. Choose the effect of that delay.",
      "Audience hears first and learns the cause later. Pick the effect of that order.",
      "Track the sound cue and the later stage action in separate spaces. Scan the three accounts of the order.",
      "Read the stage directions as text. Use a large blank curtain marker and a signboard card, without supplying sound cues beyond the text. Scan all three effects before feedback.",
    ]),
    access({
      id: "ela-912-structure-summative", title: "Explain a reversal created by scene order",
      skillId: structure, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["disclosure-board"],
      prompt: "Which interpretation best explains how this order changes the meaning of the opening?",
      choices: choices(["Accident resolved", "Success reframed", "Cause known first"], 1),
      rubric: rubric(
        ["disclosure-sequence", "Recognize what the opening withholds and what the last scene supplies.",
          "Selects a reading that treats the cause as known at the start.",
          "In a separate trace, marks the note without identifying what the opening withholds.",
          "Selects the account that uses the late note to identify whose work the opening has left unnamed."],
        ["effect-on-meaning", "Explain how the late detail changes the opening's apparent success.",
          "Treats the sequence as the resolution of an accidental equipment problem.",
          "In a separate trace, identifies a new contributor without linking the note to the empty chair.",
          "Selects the account that reframes the successful display as incomplete recognition of the person who made it possible."]),
    }, "[1] Opening night: An empty chair stood beside the working projector. The committee thanked the designer and moved on to the next speech.\n[2] An hour before opening: The cable still would not reach. The designer crossed out the slot on the program.\n[3] After the speeches: A note under the chair read, “Nima ran the cable through the side passage. Nima was on duty downstairs and could not come up.”\n\nAccident resolved: The working projector resolves a fault that has no bearing on the credit.\nSuccess reframed: The late note shows why the display succeeded and makes the empty chair mark a contribution the speeches omit.\nCause known first: Readers know who fixed the cable during the speeches, so they wait for the committee to learn it.",
    [
      "Track what the first scene reveals and what it leaves out. Compare the final note with the earlier image of the chair.",
      "Opening: success and an empty chair. Ending: a note. Choose how the ending changes the opening.",
      "Keep all three scenes and the three complete readings in view. Scan the readings in order.",
      "Use large projector, chair and note cards. Read all scenes and all readings neutrally. Leave the cards in scene order without making a connection before the learner responds.",
    ]),

    // Grade 12 · Synthesize sources in distinct formats and preserve their contributions.
    access({
      id: "ela-912-synthesis-instruction", title: "Combine the memo and the arrival table",
      skillId: synthesis, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["sources-board", shuttleTable.id],
      prompt: "The memo identifies the routes that serve the west gate and sets the deadline. The table shows that Pine arrives at 6:20, before 6:30. Elm also serves the west gate but arrives at 6:35. Birch arrives in time but does not serve that gate. I report Pine and name the contribution of each source.",
    }, `Fictional staff memo, Source A: Volunteers need to arrive at the west gate by 6:30 p.m. Elm and Pine serve the west gate. Birch serves only the east gate.\n\nTable, Source B: ${shuttleTable.alt}`,
    [
      "List the condition and route information from the memo. Then compare the listed arrival times. Follow the model as it assigns each part of its answer to the correct source.",
      "Memo gives gate and deadline. Table gives arrivals. Follow how the model combines them.",
      "Track the memo conditions on one source mat and the times on the other. Follow the model's combined answer.",
      "Read the memo and each table row in order. Use fixed mats for the two sources and large route cards. Model matching the routes to the gate information and then the time condition.",
    ]),
    access({
      id: "ela-912-synthesis-worked", title: "Work a recommendation with one contribution from each source",
      skillId: synthesis, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["sources-board"],
      prompt: "The brief supplies the storage requirement and closing-time cutoff. The facilities note says Dock and Field have chilled storage. The closing table rules out Dock at 17:00 and keeps Field at 18:00, which reaches the cutoff. Yard stays open later but lacks the required storage. I recommend Field and attribute storage to the facilities note and hours to the table, showing why neither source alone settles the choice.",
    }, "A separate fictional delivery brief: Samples need chilled storage and a collection desk open through 18:00.\nSource A, facilities note: Dock and Field have chilled storage. Yard has ordinary storage only.\nSource B, closing-time table:\nSite | Closing time\nDock | 17:00\nYard | 19:00\nField | 18:00", [
      "Separate the two requirements. Follow the storage evidence in A and the closing times in B, then follow their intersection and attribution.",
      "Check chilled storage, then hours. Follow which source supplies each fact in the recommendation.",
      "Track the facilities note and closing table on separate mats. Follow the paired evidence into the combined answer.",
      "Read the complete brief, both sources and the worked explanation. Use fixed A and B source mats and broad site cards. Model testing storage first and hours second, then attach each supporting fact to its source.",
    ]),
    access({
      id: "ela-912-synthesis-guided", title: "Choose a vendor and cite the two sources",
      skillId: synthesis, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["sources-board", captionTable.id],
      prompt: "Which recommendation meets both requirements and credits each fact to the right source?",
      choices: choices(["A recommendation", "B recommendation", "C recommendation"], 2),
    }, `Fictional editor memo, Source A: The caption budget is 200 credits. The editor needs an editable WebVTT caption file. Studio A provides only captions embedded in the video. Studio B and Studio C provide editable WebVTT files.\n\nCost table, Source B: ${captionTable.alt}\n\nA recommendation: Studio A costs 180 credits in the table and offers embedded captions in the memo, so it meets the brief.\nB recommendation: Studio B offers editable WebVTT in the memo. Its estimate of 210 credits in the table is within budget.\nC recommendation: Studio C offers editable WebVTT in the memo, and its 195-credit estimate in the table fits the cap.`,
    [
      "Compare the file requirement with the memo's service descriptions. Compare each estimate with the cap. Check that the selected answer credits both sources.",
      "Check the file type. Check the cost. Select the recommendation that gets both sources right.",
      "Keep file types and costs on separate mats. Scan the three complete recommendations.",
      "Read the whole memo, then the cost rows, then each full recommendation. Use large source cards for memo and table. Give all recommendations equal emphasis.",
    ]),
    access({
      id: "ela-912-synthesis-independent", title: "Use two records to qualify a venue choice",
      skillId: synthesis, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["sources-board", venueTable.id],
      prompt: "Which answer names a suitable room and accurately attributes both facts that make it suitable?",
      choices: choices(["Kiln Room", "Press Room", "Map Room"], 2),
      evidenceClaim: { demand: "recognition", note: "Selects an integrated answer using the capacity table and the step-free access information." },
    }, `Fictional workshop brief, Source A: The group needs at least 34 seats and a step-free entrance. The Kiln Room and Map Room have step-free entrances. The Press Room has steps and no alternative entrance.\n\nCapacity table, Source B: ${venueTable.alt}\n\nKiln Room: It has a step-free entrance in the brief and 28 seats in the table, so it meets both conditions.\nPress Room: It has 40 seats in the table. Its entrance is step-free according to the brief.\nMap Room: It has a step-free entrance in the brief and 36 seats in the table, so it meets both conditions.`,
    [
      "Check the entrance information and the capacity separately. Then judge which answer joins both facts without changing either source.",
      "Find step-free access in the brief. Find seat counts in the table. Select the answer using both.",
      "Track the two requirements and each room. Scan the complete answers in order.",
      "Present large room-name cards and two fixed source mats. Read the full brief, each table row and each complete answer in order. Record the learner's selection before any explanation.",
    ]),
    annotation({
      id: "ela-912-synthesis-draw", title: "Link a booking decision to both records",
      skillId: synthesis, difficulty: "core", assetRefs: ["sources-board", venueTable.id],
      prompt: "Recommend the smallest room that meets the new brief. Mark the two source details that justify your answer and link each detail to its source. Show why the room with the fewest seats is unavailable.",
      rubric: rubric(
        ["combined-answer", "Give a recommendation that meets the two stated requirements.",
          "Recommends an unavailable room or does not connect the answer to the brief.",
          "Identifies an available room but does not check the smallest-capacity condition.",
          "Recommends Map Room and explains that the smaller Kiln Room lacks evening booking while Press Room is larger."],
        ["source-trace", "Attach availability and capacity claims to their originating sources.",
          "Leaves both claims untraceable or reverses the sources.",
          "Connects availability or capacity to the right source but leaves the other unclear.",
          "Links evening availability to the booking memo and the seat counts used in the comparison to the capacity table."]),
    }, `Fictional booking memo, Source A: The new workshop needs 30 or more seats and must meet in the evening. Kiln Room is already booked then. Press Room and Map Room are free. The organizer wants the smallest room that meets the brief.\n\nCapacity table, Source B: ${venueTable.alt}`,
    "Use one space for the booking memo and one for the capacity table. Mark the facts that matter, then connect them to your room recommendation. Include the limit on using the smallest room.",
    "Generates a combined recommendation with a traceable contribution from each source."),
    access({
      id: "ela-912-synthesis-formative", title: "Check which source supplies each fact",
      skillId: synthesis, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["sources-board", captionTable.id],
      prompt: "Which note correctly attributes both facts about Studio C?",
      choices: choices(["Memo / cost", "Table / cost", "Table / delivery"], 1),
    }, `Fictional work order, Source A: Studio C can deliver the editable captions on Monday. Studio A and Studio B would deliver on Tuesday.\n\nCost table, Source B: ${captionTable.alt}\n\nMemo / cost: The memo gives the cost; the table gives the delivery day.\nTable / cost: The table gives the cost; the memo gives the delivery day.\nTable / delivery: The table gives both the cost and the delivery day.`,
    [
      "Locate the cost and the delivery day independently. Compare which source each note names.",
      "Find each fact in its source. Pick the note that assigns both correctly.",
      "Track where each detail appears. Scan the three source notes in their listed order.",
      "Read the work order and table rows from separate mats, then read each source note. Leave the mats unmarked and record the learner's selection.",
    ]),
    access({
      id: "ela-912-synthesis-reteach", title: "Keep a missing detail unresolved",
      skillId: synthesis, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["sources-board", shuttleTable.id],
      prompt: "The arrival table shows that Pine and Birch can arrive by 6:30. The operations memo confirms a lift on Elm only; it says the other checks are pending. I can identify two timely routes, but I cannot verify that either has a working lift. I leave that part unanswered pending the checks.",
    }, `Fictional operations update, Source A: The shuttle needs a confirmed working lift and must arrive by 6:30 p.m. Elm's lift has passed its check. Lift checks for Pine and Birch are pending.\n\nArrival table, Source B: ${shuttleTable.alt}`,
    [
      "Sort confirmed, pending and unavailable information from each source. Follow the model as it leaves the combined requirement unresolved.",
      "Table gives times. Lift checks for two routes are pending. Follow what the records can and cannot show.",
      "Follow the timed routes in the table. Use the separate memo to track whether their lift status is known.",
      "Use fixed source mats and large time and lift-status cards. Read the complete update and rows. Model pairing only facts the sources establish, leaving an empty space for pending checks.",
    ]),
    access({
      id: "ela-912-synthesis-transfer", title: "Pair a floor diagram with an event note",
      skillId: synthesis, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:diagram-and-event-note"],
      assetRefs: ["sources-board", "broadcast-diagram"],
      prompt: "Which response identifies a usable booth and correctly credits the evidence from both sources?",
      choices: choices(["A booth", "B booth", "C booth"], 0),
    }, "Fictional event note, Source A: A remote interview needs a wired network jack and a booth away from the loading door. Booth A and Booth C have wired jacks. Booth B has wireless only.\n\nFloor diagram, Source B: Booth C is beside the loading door. Booth A and Booth B are across the hall from the door.\n\nA booth: The event note confirms its wired jack; the diagram puts it across the hall from the door.\nB booth: The diagram puts it across the hall; the event note confirms its wired jack.\nC booth: The note confirms its wired jack, and the diagram puts it across the hall.",
    [
      "Read the service constraint in the note and the locations in the diagram. Choose the answer that combines both without mixing up the sources.",
      "Find wired service in the note. Find booth locations in the diagram. Select the answer that uses both.",
      "Keep the two sources fixed. Compare each answer's service and location claims before selecting.",
      "Read the note and describe each booth's diagram position. Represent the hall with a wide strip and keep all booth cards at their source locations. Scan each complete response without moving a card.",
    ]),
    access({
      id: "ela-912-synthesis-summative", title: "Recommend an archive using two records",
      skillId: synthesis, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["sources-board", "archive-table"],
      prompt: "Which recommendation handles the full collection and accurately names the source for each fact?",
      choices: choices(["Oak account", "Cedar account 1", "Cedar account 2"], 2),
      rubric: rubric(
        ["integrated-decision", "Recognize an archive with enough capacity and the required format support.",
          "Selects Oak, which lacks approval for loose sheets.",
          "In a separate trace, checks only format support or only capacity.",
          "Selects Cedar, which accepts loose sheets and has room for all 500."],
        ["traceable-attribution", "Recognize the source of the format and capacity facts.",
          "Credits the format rule to the capacity table or the capacity to the memo.",
          "In a separate trace, links only one fact to its source.",
          "Selects the account that credits format to the collections memo and capacity to the intake table."]),
    }, "Fictional collections memo, Source A: Move a set of 500 loose sheets to one archive. Oak accepts only bound volumes. Alder and Cedar accept loose sheets. The set cannot be split.\n\nIntake table, Source B: Oak has space for 520 items, Alder for 480, and Cedar for 620.\n\nOak account: Its intake table allows 520 items, and the memo says it accepts loose sheets.\nCedar account 1: Cedar has 620 spaces according to the memo, and the intake table says it accepts loose sheets.\nCedar account 2: The memo says Cedar accepts loose sheets, and the intake table gives it room for 620 items.",
    [
      "Check the format and the minimum capacity against the two sources. Confirm that the selected answer names each source correctly.",
      "Check loose-sheet permission and space for 500. Select the answer with both facts and both sources.",
      "Keep the memo and table available. Scan the three complete recommendations before choosing.",
      "Read both sources in order. Use large memo and table mats with the three archive cards. Read each full recommendation without marking any option and record the selection before feedback.",
    ]),
  ],
};

export const ela912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: date,
  standards: [evidence, tone, structure, synthesis],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Original texts and fictional documents teach precise literary evidence, contextual diction and tone, narrative disclosure, and synthesis across formats.",
});
