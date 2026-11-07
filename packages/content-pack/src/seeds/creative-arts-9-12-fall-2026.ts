/** Muse Grades 9–12. Original fictional art and source packets for review. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, Rubric } from "../types.js";

const DISPLAY = "ncas.ca.pr6.9";
const INTERPRET = "ncas.ca.re8.10";
const EVALUATE = "ncas.ca.re9.11";
const CONTEXT = "ncas.ca.cn11.12";
const DATE = "2026-11-07T00:00:00Z";

type Phase = NonNullable<Activity["phase"]>;
type Directions = [standard: string, supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...criteria: [Criterion, Criterion]): Rubric {
  return {
    criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
      id, description, levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function lesson(
  id: string, title: string, skillId: string, phase: Phase, family: string,
  context: string, directions: Directions, assetRefs: string[] = [],
  assessment?: { type: "multiple_choice" | "tap"; choices: [string, string, string]; key: number; rubric?: Rubric },
): Activity {
  const [standard, supported, lowVerbal, nonVerbal, preSymbolic] = directions;
  const prompt = (instruction: string) => `${context} ${instruction}`;
  return {
    id: `arts-912-${id}`, title, skillId, phase, tags: [`context:${family}`],
    difficulty: phase === "instruction" || phase === "guided_practice" || phase === "reteach"
      ? "intro" : phase === "transfer" || phase === "summative" ? "stretch" : "core",
    type: assessment?.type ?? "narration", prompt: prompt(standard), assetRefs,
    ...(assessment && {
      choices: assessment.choices.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === assessment.key })),
      evidenceClaim: { demand: "recognition" as const, note: "The response identifies a supported artistic interpretation or curatorial decision from supplied alternatives. Use the drawing for separately scored display design or evidence-based interpretation." },
      ...(assessment.rubric && { rubric: assessment.rubric }),
    }),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: prompt(supported), responseMode: "selection", supports: ["show one step at a time", "keep source values available during comparison"] },
        LOW_VERBAL: { prompt: prompt(lowVerbal), responseMode: "selection", supports: ["short cue with complete artwork and context givens", "select without explaining aloud"] },
        NON_VERBAL: { prompt: prompt(nonVerbal), responseMode: "selection", supports: ["fixed positions for visual or partner scanning", "accept the learner's established signal"] },
        PRE_SYMBOLIC: { prompt: prompt(`Facilitator: ${preSymbolic}`), responseMode: "selection", supports: ["wide tactile strips, raised marks, or securely fixed tiles", "give equal time to each option and confirm the learner's signal"] },
      },
    },
  };
}

function draw(
  id: string, title: string, skillId: string, family: string, context: string,
  task: string, supported: string, score: Rubric, assetRefs: string[] = [],
): Activity {
  return {
    id: `arts-912-${id}`, title, skillId, tags: [`context:${family}`],
    phase: "independent_practice", difficulty: "core", type: "draw", prompt: `${context} ${task}`,
    assetRefs, rubric: score,
    evidenceClaim: { demand: "independent_generation", note: "Use the learner's annotated plan, interpretation, or evaluation to score the result and its justification." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: { SUPPORTED: {
        prompt: `${context} ${supported}`, responseMode: "drawing",
        supports: ["leave the problem visible", "use a blank organizer or learner-directed marks"],
      } },
    },
  };
}

const svgOpen = (width: number, height: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="9" fill="#f5f8fc"/><g font-family="sans-serif" fill="#192e44" text-anchor="middle">`;
const svgClose = "</g></svg>";
const label = (x: number, y: number, value: string | number, size = 15) =>
  `<text x="${x}" y="${y}" font-size="${size}">${value}</text>`;

function table(title: string, rows: ReadonlyArray<ReadonlyArray<string | number>>): string {
  const left = 15;
  const columns = rows[0]!.length;
  const width = 430;
  const cellWidth = (width - left * 2) / columns;
  const height = 47 + rows.length * 28;
  const grid = rows.map((row, i) => row.map((entry, j) => {
    const x = left + cellWidth * j;
    const y = 34 + i * 28;
    return `<rect x="${x}" y="${y}" width="${cellWidth}" height="28" fill="${i === 0 ? "#dceaf5" : "#ffffff"}" stroke="#758da4"/>${label(x + cellWidth / 2, y + 19, entry, 14)}`;
  }).join("")).join("");
  return `${svgOpen(width, height)}${label(width / 2, 22, title)}${grid}${svgClose}`;
}

function bridgePanels(): string {
  const panel = (x: number, stage: number) => {
    const spans = stage === 1 ? "" : `<path d="M${x + 45} 119h${stage === 2 ? 32 : 66}" stroke="#43796c" stroke-width="8"/><path d="M${x + 50} 124v13m22-13v13${stage === 3 ? "m22-13v13" : ""}" stroke="#43796c" stroke-width="4"/>`;
    return `<rect x="${x}" y="43" width="128" height="119" rx="5" fill="#e2edf5" stroke="#35526d"/><path d="M${x + 8} 120h38m63 0h11" stroke="#35526d" stroke-width="8"/><path d="M${x + 42} 134q33 18 68 0" stroke="#5e93b3" fill="none" stroke-width="3"/>${spans}${label(x + 64, 67, `Panel ${stage}`, 14)}`;
  };
  return `${svgOpen(430, 202)}${label(215, 23, "Repairing a Crossing — original triptych")}${panel(12, 1)}${panel(151, 2)}${panel(290, 3)}${label(215, 187, "Gap, partial repair, connected route", 13)}${svgClose}`;
}

function roomPoster(): string {
  return `${svgOpen(330, 300)}<rect x="18" y="18" width="294" height="263" fill="#253c59"/><path d="M58 53h74v94H58z" fill="#fbecad" stroke="#edf3f7" stroke-width="5"/><path d="M94 54v91m-36-45h74" stroke="#253c59" stroke-width="4"/><path d="M132 95l134 131H64L58 147z" fill="#d9c986"/><path d="M81 202h169m-154 2v39m139-39v39" stroke="#253c59" stroke-width="9"/><path d="M77 215v30m-9-31h18m154 0h18m-9 1v30" stroke="#253c59" stroke-width="5"/><g fill="#f9fafb">${label(165, 41, "AFTER HOURS", 20)}${label(165, 266, "Shared workshop, shared evening", 13)}</g>${svgClose}`;
}

function eventPosters(): string {
  const poster = (x: number, clear: boolean) => {
    const titleY = clear ? 72 : 156;
    const size = clear ? 21 : 12;
    const fill = clear ? "#203951" : "#7f919c";
    return `<rect x="${x}" y="43" width="190" height="200" fill="#e5edf3" stroke="#35526d"/>${label(x + 95, 31, clear ? "Poster P" : "Poster Q")}<g fill="${fill}">${label(x + 95, titleY, "NIGHT MARKET", size)}${label(x + 95, titleY + 25, "Friday · 6 pm", clear ? 17 : 10)}</g><path d="M${x + 28} 181q17-100 34 0q17-100 34 0q17-100 34 0q17-100 34 0" fill="none" stroke="#517b71" stroke-width="${clear ? 5 : 13}"/><path d="M${x + 31} 219h128" stroke="#39546b" stroke-width="2"/>${label(x + 95, 236, "Caption beside display", 11)}`;
  };
  return `${svgOpen(430, 262)}${poster(15, true)}${poster(225, false)}${svgClose}`;
}

function contextMural(): string {
  return `${svgOpen(430, 215)}${label(215, 23, "Open Doorways — original fictional mural")}<rect x="16" y="41" width="398" height="143" fill="#e5eef5" stroke="#35526d"/><path d="M54 155V74h68v81m45 0V74h68v81m45 0V74h68v81" fill="none" stroke="#3f6379" stroke-width="8"/><path d="M55 126q33-23 67 0t79 0t79 0t68 0" fill="none" stroke="#327b69" stroke-width="9"/>${label(215, 204, "Repeated doorways joined by one continuous line", 13)}${svgClose}`;
}

function contextPostcard(): string {
  return `${svgOpen(430, 186)}${label(215, 23, "Later fictional access-hours postcard")}<rect x="24" y="41" width="382" height="126" fill="#f3edcf" stroke="#35526d"/><path d="M49 134V66h47v68m19 0V66h47v68m-113-22q23-18 47 0t66 0" fill="none" stroke="#327b69" stroke-width="6"/>${label(283, 81, "OPEN HOURS", 19)}${label(283, 110, "Join the discussion", 15)}${label(283, 141, "Doorway motif reused", 13)}${svgClose}`;
}

const DISPLAY_MODEL = "This lesson's original triptych, Repairing a Crossing, has three panels showing a gap, a partial repair, and a connected route. Its fictional display brief asks visitors to follow a change from obstacle through collective work to connection. The venue offers a continuous viewing route, a reachable caption rail, and a tactile replica. The panel labels supply a sequence without relying on color.";
const ROOM_MODEL = "After Hours is an original poster made for this fictional lesson. It shows a lit window whose pale shape extends across a shared table and two chairs inside a dark room. The supplied fictional context note describes a community workshop opening evening access after a period of limited hours. The printed line connects the workshop to a shared evening.";
const EVAL_MODEL = "Two original fictional event posters, P and Q, announce Night Market on Friday at 6 pm. The display brief prioritizes a readable event name and time and a clear visual hierarchy. P has large dark title and time text on a pale field. Q has small pale-gray text over a busy motif. Both have a companion caption beside the display. A personal criterion may also value the repeated arch motif.";
const CONTEXT_MODEL = "All records in this exercise describe an invented place, Alder Yard. Source A, a fictional workshop note, describes debate about limited evening access. Source B is the original lesson mural Open Doorways, with repeated empty doorway outlines joined by one continuous line. Source C, a later fictional meeting note, records that residents reused its doorway motif on access-hours discussion postcards. These are lesson sources, not records of real events.";

const activities: Activity[] = [
  lesson("display-model", "Make the display route carry the meaning", DISPLAY, "instruction", "crossing-triptych",
    DISPLAY_MODEL, [
      "Use the gap panel first, partial repair second, and connected route third. Link that order to the intended change. Keep the caption rail reachable and the tactile replica beside the route so visitors can access the sequence and its meaning through more than one form.",
      "Gap first establishes the obstacle, repair next shows shared action, and connection last shows changed access. A matching reachable rail preserves that meaning. Trace this worked route and its cues.",
      "Gap shows obstacle. Repair shows shared action. Connection shows changed access. Matching cues let visitors follow that meaning. Trace the worked order.",
      "The worked order is gap, partial repair, then connection because it shows the brief's change. A matching cue rail follows those stages. Track this order and its parallel tactile or caption sequence.",
      "Use three fixed relief panels showing a missing span, a partial span, and a complete span. Model the viewing route in that order and a matching caption rail. Explain that this sequence shows the obstacle changing through shared work, and matched cues preserve that reading. Let the learner choose a stage or access feature to revisit.",
    ], ["crossing-triptych"]),
  lesson("display-worked", "Model the route before choosing one", DISPLAY, "guided_practice", "crossing-triptych",
    "A separate original fictional display has three prints showing Seed, Tending, and Garden. Its brief asks a community audience to follow collective growth. A reachable caption strip and tactile replicas can follow the same sequence.", [
      "Start with the brief's change. Seed establishes the starting condition, Tending supplies the shared action, and Garden shows the result. Arrange the prints in that order, then put the caption and tactile cues in the same order. These choices make the growth readable along the visitor route.",
      "Work from goal to order. Collective growth begins at Seed, passes through Tending, and arrives at Garden. Match the reachable cues to that order so each access route carries the same change.",
      "Worked route is Seed, Tending, Garden. It shows start, shared action, result. Matching captions and tactile cues keep that meaning on each route.",
      "Track Seed, Tending, then Garden on the worked strip. This order shows the brief's starting point, action, and result. Track the parallel caption or tactile strip to see how the same meaning stays available.",
      "Use three fixed relief stages with a seed symbol, tending actions, and a full garden. Model Seed, Tending, Garden and explain the start-action-result relationship. Add a matching reachable cue strip and show how a visitor follows the same change by either route.",
    ]),
  lesson("display-guide", "Select an order for the brief", DISPLAY, "guided_practice", "crossing-triptych",
    DISPLAY_MODEL, [
      "Compare what each route makes the viewer meet first and last with the intended change, then choose the sequence. The choice abbreviates partial repair as Repair.",
      "Compare the first and last stage of each proposed route with the brief. Choose the sequence that follows the full change.",
      "Start with obstacle. End with connection. Pick the order.",
      "Track all three panels on a still or raised strip. Select the route that matches the stated narrative.",
      "Provide three candidate relief strips in the same order as the options. Use a gap, partial bridge, and complete bridge for each stage. Let the learner explore every strip before confirming one.",
    ], ["crossing-triptych"], { type: "multiple_choice", choices: ["Gap, Repair, Link", "Link, Gap, Repair", "Repair, Link, Gap"], key: 0 }),
  draw("display-draw", "Design a route for a small exhibition", DISPLAY, "exhibition-design",
    "A fictional exhibit has three original prints. One shows a blocked doorway, one shows several people constructing a ramp, and one shows a shared entrance. The brief asks viewers to understand how a shared action changes access. Visitors may use a visual route, a caption route, or a tactile sequence. The room has space for a continuous route and a reachable rail.",
    "Draw a display plan with panel positions, a clear reading route, and matching caption or tactile cues. Annotate how two display choices support the intended meaning for this audience. Simulate a viewer following your route and mark any change you would make.",
    "Sketch the room and place all three prints. Add arrows or numbers that make your intended sequence clear. Position the access cues and annotate two choices that help the audience follow the change. Trace one visitor route and revise any confusing transition.",
    rubric(
      ["meaning", "Use panel position and sequence to convey the brief's intended change.", "The plan gives no usable sequence or conflicts with the brief.", "The intended order appears but one display decision lacks a link to meaning.", "Shows obstacle, shared action, and access in an intentional route and explains two display choices through the brief."],
      ["audience-access", "Provide and check a coherent route through visual, caption, or tactile cues.", "No viewer route or access cue is shown.", "Adds an access cue but leaves its relation to the panel order unclear.", "Matches accessible cues to the display sequence and records a simulated route check or a justified revision."],
    )),
  lesson("display-practice", "Use access cues to preserve a display's order", DISPLAY, "independent_practice", "visitor-route",
    "A fictional exhibit's brief requires Panel 1, then Panel 2, then Panel 3. Each has the same small motif, so color alone does not identify the sequence. A reachable rail can carry large numbered captions and corresponding tactile markers.", [
      "Which choice helps visitors follow the specified order using the supplied access feature?",
      "Check what information distinguishes the stages. Match it to a reachable cue that follows the same order.",
      "Same motif. Need an order cue. Choose the rail plan.",
      "Compare the panel order with the proposed caption or tactile sequence. Select a matching access plan.",
      "Use a three-panel strip and an empty rail. Present each proposal as a whole card without completing the rail. Let the learner choose which cue plan to put beside the model.",
    ], [], { type: "tap", choices: ["Color labels only", "Numbered cue rail", "Hide the captions"], key: 1 }),
  lesson("display-check", "Judge the choice against the intended audience", DISPLAY, "formative_check", "visitor-route",
    "A fictional display's caption rail is out of reach of the intended audience. A reachable lower rail is available and can carry the same panel information and tactile sequence.", [
      "Which revision improves access while preserving the display's information?",
      "Keep the panel information the same. Compare where the access cue is placed.",
      "Same information. Reachable rail available. Pick the revision.",
      "Compare the two rail positions and select a plan that preserves access to the same sequence.",
      "Use two fixed rail-position cues, one out of reach and one in the stated reachable area. Read every revision card without moving the captions before a response.",
    ], [], { type: "multiple_choice", choices: ["Remove all cues", "Use smaller words", "Move cues to reach"], key: 2 }),
  lesson("display-reteach", "Separate panel content from curatorial choices", DISPLAY, "reteach", "crossing-triptych",
    DISPLAY_MODEL, [
      "The panels already contain the gap, repair, and connection. A display adds order, spacing, captions, and a way to follow the route. Compare the same panels arranged forward and backward. Keep the sequence that serves the brief, with matching access cues.",
      "Keep the images fixed. Gap, repair, connection carries the brief's obstacle-action-result change. Reversing it changes what the visitor meets first. Recheck the matching cue sequence whenever the panel order changes.",
      "Same images can tell a different route. Gap, repair, connection serves this brief because the obstacle changes through shared action. Trace that worked order.",
      "Track gap, repair, connection as the brief's obstacle-action-result path. Compare its reverse to see how a display choice changes the encountered story. Keep access cues aligned with the chosen path.",
      "Make two relief-panel arrangements with the same pieces. Model one visitor trace in each. Explain that gap, repair, connection serves the supplied change while reversing it changes the story encountered. Keep the tactile caption strip paired to its arrangement and let the learner choose a replay.",
    ], ["crossing-triptych"]),
  lesson("display-transfer", "Present a performance sequence on screen", DISPLAY, "transfer", "performance-archive",
    "A fictional screen exhibit uses three stills from an original ensemble sequence. The brief asks viewers to follow Solo, then Meeting, then Ensemble. A caption track and an optional still-image transcript can use the same order. Playback begins only when the viewer chooses.", [
      "Which presentation plan carries both the meaning and the supplied access route?",
      "Match the image order to the brief, then compare the companion track order with it.",
      "Solo, Meeting, Ensemble. Choose matching stills and cues.",
      "Track the still and transcript sequences together. Select the plan that keeps their orders aligned.",
      "Use three large still-symbol cards and a parallel transcript strip. Present the three complete plans in order without running the correct plan first.",
    ], [], { type: "multiple_choice", choices: ["Ordered and matched", "Ordered, cues mixed", "Reversed and matched"], key: 0 }),
  lesson("display-summative", "Approve a display order and its access cues", DISPLAY, "summative", "gallery-brief",
    "A fictional gallery brief requires the sequence Obstacle, Action, Access. The intended audience needs the reachable caption rail to follow the same order. In the choices, Forward means that required sequence and Reverse means Access, Action, Obstacle. Matched means the rail follows the panels and Mixed means it does not.", [
      "Choose the plan that meets both the narrative order and the audience-cue requirement.",
      "Check order first, then rail alignment. Select a plan that passes both checks.",
      "Required order. Matching rail. Pick both.",
      "Compare both parts of each plan with the gallery brief. Select the matching pair.",
      "Use separate source cards for required order and reachable matched captions. Read the three paired plans equally. Leave the model unarranged until the learner confirms a choice.",
    ], [], { type: "multiple_choice", choices: ["Reverse, Matched", "Forward, Matched", "Forward, Mixed"], key: 1, rubric: rubric(
      ["narrative-order", "Select the brief's obstacle-to-access sequence.", "No display order is indicated.", "Selects the reversed narrative order.", "Selects the required forward sequence."],
      ["cue-alignment", "Keep the reachable rail aligned with the panel order.", "No caption alignment is indicated.", "Selects a mixed cue sequence.", "Selects the matched caption or tactile sequence."],
    ) }),

  lesson("interpret-model", "Build a reading from choices and context", INTERPRET, "instruction", "after-hours-poster",
    ROOM_MODEL, [
      "A reading of shared opportunity can connect the light spreading across the table, the two chairs, and the evening-access note. Treat that reading as an evidence-supported interpretation. A viewer's response can add another perspective, with the features and context still available to discuss.",
      "The light reaches a shared table, and the note describes new evening access. Together they support a reading of shared opportunity. Put that worked link in separate feature, context, and meaning boxes.",
      "Light reaches the shared table and chairs. The note opens evening access. A supported reading is shared opportunity because both sources concern access. Trace the link.",
      "The shared table and spreading light combine with the evening-access note to support shared opportunity. Track the worked feature-context-meaning link in that order.",
      "Use a relief window, broad light-shaped area, table, and two fixed chair symbols. Provide a separate context card for shared evening access. Model connecting the light and shared table with the evening-access note to a reading of shared opportunity. Explain that the two source kinds support the reading together. Let the learner choose what to revisit.",
    ], ["after-hours"]),
  lesson("interpret-worked", "Model a feature-and-context reading", INTERPRET, "guided_practice", "after-hours-poster",
    "A separate original fictional print shows two curved paths meeting at a long bench. Its supplied fictional context describes two art clubs preparing a joint gathering. The packet gives no single declared artist intention.", [
      "Observe the paths joining and the bench that can hold more than one person. Link those features with the joint-gathering context. Together they support a reading of coming together. A rest-focused viewer reading could also use the bench, while the gathering reading has added support from the context.",
      "Use three steps. Identify the joining paths and shared bench. Add the joint-gathering note. Conclude that coming together is a supported interpretation because the image and context point toward a shared meeting.",
      "Paths join at a shared bench. The note describes a joint gathering. Worked reading is coming together, supported by both sources. A rest reading can use the bench too.",
      "Trace the joining paths, then the bench, then the context cue. Follow the worked links to coming together. Keep a separate rest-reading card beside the bench as another supported viewer perspective.",
      "Use two fixed curved paths meeting at a broad bench symbol and a separate joint-gathering context card. Demonstrate how those sources support coming together. Then show how the bench alone can support a rest-focused viewer reading, keeping both interpretations labeled as readings.",
    ]),
  lesson("interpret-guide", "Choose a reading with visible and contextual support", INTERPRET, "guided_practice", "after-hours-poster",
    ROOM_MODEL, [
      "Compare each reading with the shared table first and the evening-access note second, then choose the strongest supported reading.",
      "Check the visible feature and the supplied context before comparing the three readings.",
      "Table is shared. Evening access opens. Pick a supported reading.",
      "Match the two source cues with a reading, keeping the visual and context cards separate until you compare them.",
      "Give the learner the fixed table-and-chairs relief and the context card. Scan the three interpretation cards without voicing a preferred interpretation first.",
    ], ["after-hours"], { type: "multiple_choice", choices: ["Room stays closed", "Shared evening use", "One private desk"], key: 1 }),
  draw("interpret-draw", "Write a supported reading and an alternative", INTERPRET, "two-routes-print",
    "Two Routes is an original fictional print for this exercise. It shows two separate lines joining around a central open square. Its fictional context note describes two neighborhood workshops preparing a joint exhibition. The packet includes no artist statement about a single intended meaning.",
    "Draw or write a possible interpretation supported by two visible choices and the context note. Add one alternative viewer reading and explain which evidence it uses. Keep observations, context, and interpretation identifiable in your response.",
    "Make boxes for visible choices, supplied context, and interpretation. Connect two features and the joint-exhibition note to your reading. Add a distinct plausible alternative reading and identify its supporting feature or context note. You may add an open question after both readings are supported.",
    rubric(
      ["linked-evidence", "Connect visual choices and the provided context to an interpretation.", "Gives an interpretation without source support.", "Links one feature or the context, but not both kinds of evidence.", "Links two visible choices and the joint-exhibition context to a plausible reading."],
      ["interpretive-scope", "Distinguish the supported reading from an alternative and from an asserted intention.", "Presents an unsupported single intention as certain.", "Allows another reading but gives no evidence or open question.", "Offers a distinct plausible alternative and identifies the supplied feature or context supporting it, keeping both readings separate from observed facts."],
    )),
  lesson("interpret-practice", "Check a proposed caption against the packet", INTERPRET, "independent_practice", "after-hours-caption",
    ROOM_MODEL, [
      "A caption proposes a meaning for this poster. Which proposal fits the visual choices and supplied context?",
      "Check the proposed meaning against the light, shared table, and evening-opening note. Select a caption with those sources behind it.",
      "Use image and note together. Pick the supported caption idea.",
      "Compare the three meaning cards with the visible features and context note. Select the strongest supported proposal.",
      "Provide the same relief image and separate context card used for this packet. Read the three caption proposals in order without demonstrating a completed feature-to-meaning match.",
    ], ["after-hours"], { type: "tap", choices: ["Exclusive ownership", "Permanent closure", "Shared opportunity"], key: 2 }),
  lesson("interpret-check", "Place a viewer's response beside the other evidence", INTERPRET, "formative_check", "after-hours-caption",
    "In a fictional discussion of After Hours, one viewer says the light shape feels welcoming. The packet still contains the shared-table image and evening-access note. It supplies no statement from the maker that all viewers should respond alike.", [
      "How should that viewer response enter an interpretation?",
      "Keep the response as a perspective beside the visible choices and context. Select a claim that preserves those distinctions.",
      "One viewer response. Pick how to use it with the sources.",
      "Track the response card separately from the artwork and context cards. Select the statement about its role in the discussion.",
      "Use three fixed cards for image, context, and one viewer response. Read every statement in order and leave the cards separate while the learner chooses.",
    ], [], { type: "multiple_choice", choices: ["One useful view", "Proof all agree", "Context is erased"], key: 0 }),
  lesson("interpret-reteach", "Keep seeing, context, and reading separate", INTERPRET, "reteach", "after-hours-poster",
    ROOM_MODEL, [
      "Seeing identifies the window, light, table, and chairs. Context supplies the fictional evening-access change. A reading connects those sources to an idea such as shared opportunity. Revisit a feature or ask a question when an interpretation reaches beyond what the packet supplies.",
      "Put shared table in the feature column and evening access in the context column. Link both to shared opportunity as a possible reading. The source links show why that interpretation is supported.",
      "Shared table is seen. Evening access is supplied context. Shared opportunity is a reading supported by both. Keep those source links visible.",
      "Track shared table, evening-access note, then shared-opportunity reading across the columns. The first two are its supplied support. Revisit any link while keeping observations and interpretation separate.",
      "Use fixed image textures and separate context and interpretation cards. Model the shared-table and evening-access sources supporting a shared-opportunity reading. Keep each source kind in its own column. Then let the learner choose a source link to trace or replay.",
    ], ["after-hours"]),
  lesson("interpret-transfer", "Interpret a staged arrangement", INTERPRET, "transfer", "circle-staging",
    "An original fictional performance sequence starts with three chairs apart and ends with the chairs in a circle around a common table. The fictional program note describes residents negotiating use of a shared room. A still-image transcript makes the rearrangement available without movement or sound.", [
      "Which reading uses both the staging change and the supplied context?",
      "Compare the first and final arrangement. Link the shared-room note to a reading rather than relying on one isolated chair.",
      "Apart, then circle. Shared-room discussion. Pick a linked reading.",
      "Track the two still or tactile arrangements, then compare interpretation cards with the program note.",
      "Use two fixed chair-layout boards, separated and circular, and a shared-room context card. Read the three readings equally before the learner selects one.",
    ], [], { type: "multiple_choice", choices: ["A private solo only", "Making shared space", "No arrangement change"], key: 1 }),
  lesson("interpret-summative", "Pair a reading with the source feature", INTERPRET, "summative", "poster-reading-final",
    ROOM_MODEL + " In the choices, Shared means a reading of shared opportunity and Private means exclusive use. Light/table means the light spreading across the common table. Blank wall means a claimed feature that this packet does not supply as the basis for the reading.", [
      "Choose a reading and feature pair that is supported by the image and evening-access context.",
      "Check the meaning first, then whether its named visual evidence is supplied. Select a pair that fits both.",
      "Supported reading first. Supplied feature second. Pick both.",
      "Compare the meaning and evidence parts of each card with the poster and note. Select the supported pair.",
      "Keep the relief poster and context card available. Read the three paired cards in order, naming the meaning then its feature. Wait for the learner's confirmed response.",
    ], [], { type: "multiple_choice", choices: ["Private, light/table", "Shared, blank wall", "Shared, light/table"], key: 2, rubric: rubric(
      ["contextual-reading", "Select a reading that fits the evening-access context.", "No interpretation is indicated.", "Selects an exclusive-use reading that conflicts with the shared-access note.", "Selects shared opportunity as a supported reading."],
      ["visual-evidence", "Select a visible feature the packet supplies to support the reading.", "No feature is indicated.", "Relies on the unsupported blank-wall claim.", "Selects the spreading light and common table as supplied visual support."],
    ) }),

  lesson("evaluate-model", "Apply a brief and name a personal criterion", EVALUATE, "instruction", "market-posters",
    EVAL_MODEL, [
      "For the brief's readability and hierarchy criteria, P makes the event name and time easier to locate. Q gives its repeated arch motif more visual dominance. A viewer may value that motif as a personal criterion while still recording how each poster meets the established information brief. Mark the evidence for each judgment separately.",
      "P's large dark text serves the readable-information brief. Q foregrounds its thick arches and can serve the personal motif criterion. Put each worked judgment beside its own criterion and source feature.",
      "P's large dark name and time meet the brief. Q's thick arches serve a motif preference. Different criteria support these two worked judgments. Trace their evidence.",
      "Use P's large dark text as evidence for the brief judgment and Q's dominant arches as evidence for the personal motif judgment. Track these two separate criterion-feature links.",
      "Use large relief layouts with a raised title area and motif area. Pair them with the exact text descriptions in the source. Model P as serving the brief because its text is prominent. Model Q as serving the stated motif preference because its arches dominate. Invite the learner to revisit either criterion-feature link.",
    ], ["market-posters"]),
  lesson("evaluate-worked", "Model two judgments under two named criteria", EVALUATE, "guided_practice", "market-posters",
    "A separate fictional poster pair advertises a student performance. The brief requires a clear title and time. R puts large dark information above a small pattern. S puts small pale information over a dominant pattern. A viewer's stated personal criterion favors dominant pattern.", [
      "Apply the brief first. R's large dark information is clearer, so R serves the information criterion. Apply the personal criterion separately. S's dominant pattern fits that preference. Record criterion, observed feature, and judgment together so the two evaluations remain traceable.",
      "Compare large dark text with small pale text for the brief and choose R on that criterion. Then compare pattern dominance for the stated personal preference and choose S. Different named criteria explain the two judgments.",
      "Brief judgment is R because its information is prominent. Personal-pattern judgment is S because the pattern dominates. Keep each reason beside its criterion.",
      "Track the worked brief row from readable information to R, then the personal-pattern row from dominance to S. These distinct feature checks support the two judgments.",
      "Use two relief poster layouts and separate criterion cards. Model choosing R for large prominent information and S for the stated dominant-pattern preference. Keep each feature, criterion, and judgment on the same tactile row.",
    ]),
  lesson("evaluate-guide", "Match a judgment to the relevant criterion", EVALUATE, "guided_practice", "market-posters",
    EVAL_MODEL, [
      "Find the audience task of locating the event name and time, compare it with each criterion, and select the matching criterion.",
      "Find the audience task in the brief. Select a criterion that checks the same task.",
      "Need name and time. Pick the relevant criterion.",
      "Match the source requirement with the three criterion cards. Select the one that measures it.",
      "Use a fixed audience-task card for finding event name and time. Read all three criterion cards in order while the learner inspects the poster layouts.",
    ], ["market-posters"], { type: "multiple_choice", choices: ["Info readability", "Creator popularity", "Paper price only"], key: 0 }),
  draw("evaluate-draw", "Write a two-criterion critique", EVALUATE, "poster-critique",
    EVAL_MODEL, 
    "Create a short critique or annotated scorecard. Apply one established criterion from the brief and one personal criterion you name. Use a specific feature from each poster to support your judgments. Recommend one revision and show which criterion it serves.",
    "Make rows for a brief criterion and a named personal criterion. Record evidence from P and Q in each. Add a revision with an arrow to the criterion it would improve.",
    rubric(
      ["criteria", "Name and separately apply one established and one personal criterion.", "Gives a preference without a criterion.", "Uses only one criterion or blends personal preference with the brief.", "Clearly names both kinds of criterion and applies each to P and Q."],
      ["evidence-revision", "Use features to justify judgments and a targeted revision.", "Judgments and revision lack feature evidence.", "Supports one judgment or offers a revision without linking it to a criterion.", "Uses specific features from both works and links a feasible revision to the criterion it improves."],
    ), ["market-posters"]),
  lesson("evaluate-practice", "Compare visual hierarchy under a shared brief", EVALUATE, "independent_practice", "market-comparison",
    EVAL_MODEL, [
      "Which evaluation best fits the brief's information hierarchy criterion?",
      "Check which visual element is encountered first and whether the event details remain clear. Use the source descriptions to compare.",
      "Need clear name and time. Compare hierarchy. Choose the judgment.",
      "Track title, time, and motif areas in both layouts. Select the brief-based comparison.",
      "Present two relief layouts and the complete source text. Let the learner inspect the relative text and motif emphasis before scanning the three judgments.",
    ], ["market-posters"], { type: "tap", choices: ["Q clearer hierarchy", "Same visual weight", "P clearer hierarchy"], key: 2 }),
  lesson("evaluate-check", "Identify the source of a criterion", EVALUATE, "formative_check", "market-comparison",
    "In a fictional critique, a viewer chooses arch-motif dominance as a personal criterion. The exhibition brief instead requires readable event information. Both criteria can be discussed, with their sources made clear.", [
      "How should the viewer's arch-motif criterion be labeled?",
      "Compare where the criterion came from with the source of the brief's requirement.",
      "Viewer chose motif dominance. Pick its criterion type.",
      "Track the chosen criterion to its source. Select the label that fits.",
      "Use separate source cards for the exhibition brief and the viewer's selected motif criterion. Read the three labels without moving one source card under another.",
    ], [], { type: "multiple_choice", choices: ["A universal rule", "Personal criterion", "The date of event"], key: 1 }),
  lesson("evaluate-reteach", "Name the criterion before judging the work", EVALUATE, "reteach", "market-posters",
    EVAL_MODEL, [
      "A judgment changes meaning when its criterion changes. P serves the readable-information brief, while Q can be valued for motif dominance. Keep the criterion, feature, and judgment in the same row. This makes it possible to discuss a preference and a design requirement precisely.",
      "For the brief, put readable information beside P's large dark text and a judgment favoring P. For the motif preference, put dominance beside Q's thick arches and a judgment favoring Q. Each judgment follows its own criterion.",
      "Readability plus large dark text supports P. Motif dominance plus thick arches supports Q under that preference. Keep each criterion-feature-judgment row together.",
      "Track the worked readability row to P's large dark text and the motif-dominance row to Q's thick arches. These features explain the different judgments under their stated criteria.",
      "Use a three-column relief organizer with fixed criterion, feature, and judgment cards. Demonstrate readability → P's prominent text → P and motif preference → Q's dominant arches → Q. Explain that changing the criterion changes the basis for judgment. Let the learner direct a replay.",
    ], ["market-posters"]),
  lesson("evaluate-transfer", "Evaluate a still-image performance record", EVALUATE, "transfer", "performance-critique",
    "Two fictional records show the same staged action. The commission requires viewers to follow who acts first, next, and last. Record A has three correctly ordered stills with matching action captions. Record B reverses two stills and has no action captions. A separate personal criterion values unusually cropped images.", [
      "Which evaluation applies the commission's sequence criterion using the supplied evidence?",
      "Check order and captions against the audience task. Keep the cropping preference as a separate criterion.",
      "Need action order. Use still and caption evidence. Pick the judgment.",
      "Track the commission's requirement to the record features. Select the judgment that addresses that criterion.",
      "Use two large three-still strips and separate caption cards. Read the judgment options in order after the learner explores the source arrangements.",
    ], [], { type: "multiple_choice", choices: ["A supports sequence", "B supports sequence", "Cropping proves order"], key: 0 }),
  lesson("evaluate-summative", "Keep required and personal criteria distinct", EVALUATE, "summative", "poster-panel-final",
    EVAL_MODEL + " For this review, the panel's personal criterion favors a visually dominant arch motif. The first part of each choice identifies the poster that best serves the readable-information brief. The second identifies the poster favored under that stated personal motif criterion.", [
      "Choose a report that applies both criteria separately.",
      "Check which poster serves the information brief, then which foregrounds the motif. Select the report with both correct judgments.",
      "Brief first. Personal motif criterion second. Pick both.",
      "Compare each judgment with its own criterion and source feature. Select the report in the stated order.",
      "Give the learner separate criterion cards for brief and personal motif preference. Keep both poster layouts available and read the three paired reports at the same pace.",
    ], ["market-posters"], { type: "multiple_choice", choices: ["Q brief, Q motif", "P brief, Q motif", "P brief, P motif"], key: 1, rubric: rubric(
      ["brief-criterion", "Apply the readable-information criterion to the two posters.", "No brief-based judgment is indicated.", "Selects Q despite its small pale text over the busy motif.", "Selects P for the brief using its clearer title and time hierarchy."],
      ["personal-criterion", "Apply the supplied motif-dominance preference separately.", "No personal-criterion judgment is indicated.", "Selects P despite Q's more dominant arch motif.", "Selects Q under the stated personal criterion while keeping the brief judgment separate."],
    ) }),

  lesson("context-model", "Trace context into a work and a later reuse", CONTEXT, "instruction", "alder-yard-packet",
    CONTEXT_MODEL, [
      "Source A supplies a social access debate. The repeated doorways and connecting line in B can be read in relation to that debate. C records a later reuse of the motif in the discussion. Together they support a contextual reading and a documented influence on public imagery. They leave any effect on access policy open.",
      "The access debate supports reading the empty doorways and connecting line as a response to shared access. C then documents reuse of that motif on postcards. Mark these two worked links and leave a policy effect open.",
      "Doorways relate to the access debate. The later note records postcard reuse. These sources support reflection and motif influence, while a policy result stays open. Trace both worked links.",
      "Track the worked links from access debate to doorway choices and from mural motif to its documented postcard reuse. Those sources support a contextual reading and later image influence. Keep a wider result open.",
      "Use a raised doorway mural and a smaller postcard board with the reused motif. Keep a separate context card for the access debate. Model the access-debate-to-doorways link and the mural-to-postcard link. Explain that the first supports contextual reflection and the second documents influence on imagery. Leave the policy-result marker unfilled.",
    ], ["doorway-mural", "reuse-postcard", "context-records"]),
  lesson("context-worked", "Model reflection and a documented later use", CONTEXT, "guided_practice", "alder-yard-packet",
    "A separate source packet is invented for this lesson. A fictional Linden Walk notice describes a debate about sharing a courtyard. An original print uses two separate arcs joined by one line. A later fictional note records reuse of that joined-arc symbol on courtyard discussion invitations. No decision about the courtyard is recorded.", [
      "First connect the social issue with the image. Separate arcs joined by a line can be read through the shared-courtyard debate as a move toward connection. Then connect the print with the later note, which documents symbol reuse in discussion invitations. These sources support contextual reflection and a later visual influence, leaving the courtyard decision open.",
      "Use one source link for reflection and one for influence. The debate helps explain a possible connection reading of the joined arcs. The later note directly records reuse of that symbol. The packet stops before any courtyard decision.",
      "Debate helps a connection reading. The later note records symbol reuse. Worked result is reflection and visual influence, with the courtyard decision still open.",
      "Track the worked arrows from debate to joined-arc reading and from print to invitation reuse. The first is an interpretation using context, and the second is a documented later use. Keep the unrecorded decision separate.",
      "Use fixed debate, joined-arc print, and invitation panels. Model the first arrow as context supporting a connection reading and the second as recorded symbol reuse. Leave a separate decision panel unfilled because the packet supplies no outcome there.",
    ]),
  lesson("context-guide", "Connect a visual choice to a supplied social issue", CONTEXT, "guided_practice", "alder-yard-packet",
    CONTEXT_MODEL, [
      "Check Source A's topic, compare it with the doorway and connecting-line choices, then select the documented issue supporting the reading.",
      "Compare the visual motif with the topic in Source A. Select the issue actually documented in that packet.",
      "Check Source A. Which issue connects to the doorways?",
      "Track the context card alongside the mural feature. Select the documented issue that supports a contextual reading.",
      "Provide fixed cards for the mural and Source A. Read the three possible issues without adding an invented event. Let the learner match the source and image.",
    ], ["doorway-mural"], { type: "multiple_choice", choices: ["A harvest festival", "A transport race", "Evening access"], key: 2 }),
  draw("context-draw", "Make a bounded account of reflection and influence", CONTEXT, "market-source-packet",
    "All sources here are invented for this exercise. Source A describes residents discussing how to share a neighborhood market space. Source B is an original print showing separate stall outlines linked by one continuous band. Source C records that a later resident group reused the linked-stall motif on meeting invitations. The packet gives no evidence of a policy change or of every resident's opinion.",
    "Create an annotated source map. Explain how two visual choices in B can relate to the context in A. Then describe the influence documented by C. Mark one claim the packet leaves open and identify the kind of additional evidence that would be needed.",
    "Make one row for reflection and one for influence. Link the stall outlines and connecting band to the shared-market discussion. Link the motif to the later invitations. Add an open question and a source you would seek to answer it.",
    rubric(
      ["contextual-reflection", "Link visual choices to the supplied social setting.", "Gives a context claim without a supplied source or feature.", "Links one visual choice or the setting without explaining their relationship.", "Connects the separate stalls and continuous band to the documented discussion of shared market space."],
      ["bounded-influence", "Describe the documented reuse while distinguishing it from an unproven wider result.", "Claims policy change or universal agreement without evidence.", "Identifies reuse but gives no open question or needed evidence.", "Describes motif reuse on invitations, marks a wider effect as open, and names relevant additional evidence such as a policy record or participant testimony."],
    )),
  lesson("context-practice", "State what a later record contributes", CONTEXT, "independent_practice", "alder-yard-reuse",
    CONTEXT_MODEL, [
      "Which claim is directly supported by Source C?",
      "Keep the later meeting record separate from an inference about the maker or a policy outcome. Choose the claim that matches the record.",
      "Source C records later use. Pick what it supports.",
      "Inspect the later-record card and the reused motif. Select a claim that stays within that evidence.",
      "Use the postcard relief and the later meeting-note card. Read the three claims in order and keep the mural visible as a comparison source.",
    ], ["reuse-postcard"], { type: "tap", choices: ["Motif reused later", "Maker intent proven", "All residents agreed"], key: 0 }),
  lesson("context-check", "Match a claim to the source it needs", CONTEXT, "formative_check", "alder-yard-reuse",
    "In the invented Alder Yard packet, the later meeting note records motif reuse on discussion postcards. A reviewer proposes adding that the mural caused a new access-hours policy. The packet contains no policy record or account linking a policy decision to the mural.", [
      "What status should that proposed policy claim have in the analysis?",
      "Compare the proposed cause-and-policy claim with what the packet actually records. Select the evidence status that fits.",
      "Reuse is recorded. Policy cause needs evidence. Pick the claim status.",
      "Keep the reuse card and proposed policy claim separate. Select how the unsupported extension should be marked.",
      "Use one fixed card for documented postcard reuse and another for the proposed policy cause. Read each evidence-status option in order without adding a policy event to the source timeline.",
    ], [], { type: "multiple_choice", choices: ["Already established", "Open, needs evidence", "All sources are false"], key: 1 }),
  lesson("context-reteach", "Keep the two directions of the relationship visible", CONTEXT, "reteach", "alder-yard-packet",
    CONTEXT_MODEL, [
      "One arrow runs from the social access issue to a reading of the mural's choices. Another runs from the mural motif to its documented reuse in later public discussion. Label each arrow with its source. Keep a separate question mark beside any wider result the packet does not document.",
      "Use Context, Work, and Later reuse as three boxes. The access issue supports a reading of the doorways; the later note documents postcard reuse. These two source links leave a policy result open.",
      "Access debate helps a doorway reading. The later note documents motif reuse. Label both source links and leave an unrecorded policy result open.",
      "Trace access debate to doorway reading, then mural motif to documented postcard reuse. The first link interprets context and the second records later influence. Keep the open policy-result cue separate.",
      "Use three broad relief panels for access discussion, mural, and postcard. Model access debate supporting a doorway reading and the later note recording motif reuse. Use different textured arrows because the links do different evidence work. Let the learner replay either while the unrecorded policy-result marker remains unfilled.",
    ], ["doorway-mural", "reuse-postcard"]),
  lesson("context-transfer", "Use the same source reasoning with a performance", CONTEXT, "transfer", "shared-stage-packet",
    "This new packet is also fictional. A program note describes residents with different work shifts negotiating shared use of a stage. An original performance uses alternating groups entering the same marked space. A later invitation repeats that entrance pattern as three still images to invite discussion of shared schedules. The packet reports no decision about the stage timetable.", [
      "Which analysis relates the performance to its context and later influence using the supplied evidence?",
      "Connect the alternating entries with the shared-use issue, then identify the recorded image reuse. Keep an unreported timetable result open.",
      "Shared-stage issue. Alternating entries. Later image reuse. Pick the linked analysis.",
      "Track the program, staging, and invitation cards. Select the analysis that preserves the two documented relationships.",
      "Use fixed entrance symbols for two groups and a later three-still invitation strip. Read all three analyses without adding a timetable decision to the model.",
    ], [], { type: "multiple_choice", choices: ["Timetable cause proved", "No social connection", "Shared use, reuse"], key: 2 }),
  lesson("context-summative", "Report what the packet supports in both directions", CONTEXT, "summative", "context-final",
    CONTEXT_MODEL + " In the choices, Access means a contextual reading of the doorways and line in relation to the debate. Reuse means the recorded postcard motif reuse. Law means a claim that the mural caused a policy change, which the packet does not document.", [
      "Choose the report that connects the work to its setting and states its documented later influence.",
      "Check the context reading first. Then check the later effect against Source C. Select the report that fits both source links.",
      "Context reading first. Recorded influence second. Pick both.",
      "Compare the two parts of each report with the context and later-record cards. Select the supported pair.",
      "Keep source A, mural B, and later record C on a large fixed board. Read the three paired reports in order and wait for a confirmed selection before tracing a completed pair of links.",
    ], [], { type: "multiple_choice", choices: ["Access, Law", "Access, Reuse", "Unrelated, Reuse"], key: 1, rubric: rubric(
      ["reflection", "Relate the mural's choices to the supplied evening-access debate.", "No context reading is indicated.", "Treats the mural as unrelated to the supplied social issue.", "Selects the supported access-related contextual reading."],
      ["influence", "Report the later influence documented by Source C.", "No later influence is indicated.", "Claims an unrecorded law or policy result.", "Selects the documented motif reuse in discussion postcards."],
    ) }),
];

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-9-12-fall-2026",
  title: "Creative Arts · Grades 9–12 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "9",
  skillGraphRefs: ["ncas-creative-arts-3-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 7000 },
  levelAdaptations: {
    STANDARD: {
      description: "Plan displays, interpret choices in context, apply established and personal criteria, and trace art's relationships with social settings using original fictional source packets.",
      supports: ["original art diagrams and complete context notes", "drawing or annotated source maps"], responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Keep the full source packet and work through one link or criterion at a time. Use blank display plans and evidence organizers for the learner's own judgments.",
      supports: ["separate feature, context, and interpretation cards", "unfilled organizers for original work"], responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use short cues alongside complete artwork descriptions and context notes. Choose a reading, criterion, or presentation plan without an oral explanation.",
      supports: ["short cue beside the full packet", "stable labeled response cards"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Trace visual or tactile features and direct a model viewing route through gaze, reach, pointing, or scanning. Keep source-supported interpretations and chosen preferences identifiable.",
      supports: ["fixed scan order with the learner's confirmed signal", "static or relief artwork and source boards"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Explore large relief artworks and fixed source cards with a facilitator. Record intentional choices as recognition evidence and use partner-directed model actions for access.",
      supports: ["large whole-piece tactile boards with fixed marks", "unhurried source exploration and an established signal"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [
    { id: "crossing-triptych", kind: "inline_svg", src: bridgePanels(), alt: "An original three-panel graphic. Panel 1 has a gap between two banks. Panel 2 adds part of a green bridge. Panel 3 completes the bridge. Equal panel frames support a sequence from gap to repair to connection." },
    { id: "after-hours", kind: "inline_svg", src: roomPoster(), alt: "An original poster titled After Hours. A pale window and a spreading light shape reach a shared table and two chairs in a dark blue room. The printed line reads Shared workshop, shared evening." },
    { id: "market-posters", kind: "inline_svg", src: eventPosters(), alt: "Two original Night Market poster layouts. P has large dark title and Friday, 6 pm text above a thin repeated arch motif on a pale field. Q has smaller pale-gray title and time text overlapping a thicker, dominant arch motif. Both show a companion-caption location." },
    { id: "doorway-mural", kind: "inline_svg", src: contextMural(), alt: "An original fictional mural called Open Doorways. Three empty rectangular doorway outlines are joined by a continuous green wave-like line. The work belongs to the invented Alder Yard packet." },
    { id: "reuse-postcard", kind: "inline_svg", src: contextPostcard(), alt: "An original fictional later postcard repeats two joined doorway outlines and says Open Hours and Join the discussion. It is an invented example of recorded motif reuse in the lesson packet." },
    { id: "context-records", kind: "inline_svg", src: table("Invented source packet", [["Source", "What it supplies"], ["A", "Access debate"], ["B", "Doorway mural"], ["C", "Later motif reuse"]]), alt: "A source index labels A as access debate, B as the doorway mural, and C as later motif reuse. Each record is invented for this lesson." },
  ],
  activities,
};

export const creativeArts912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [DISPLAY, INTERPRET, EVALUATE, CONTEXT],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four high-school lessons use original fictional artworks and source packets for display, interpretation, criteria-based critique, and contextual relationships. The queue seal binds the content pending curriculum-owner review.",
});
