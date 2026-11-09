/** Muse Grades 3–5. Original studio examples, pending curriculum-owner review. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, Rubric } from "../types.js";

const IDEAS = "ncas.ca.cr1.3";
const PRESENT = "ncas.ca.pr4.4";
const MATERIALS = "ncas.ca.cr2.5";
const DATE = "2026-11-06T00:00:00Z";
const LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...criteria: [Criterion, Criterion]): Rubric {
  return {
    criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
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

function choices(key: number, ...labels: string[]): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === key }));
}

function access(
  given: string,
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
): Activity["adaptations"] {
  return {
    functioningLevels: [...LEVELS],
    variants: {
      SUPPORTED: { prompt: `${given} ${supported}`, responseMode: "selection", supports: ["keep the example visible", "revisit one criterion at a time"] },
      LOW_VERBAL: { prompt: `${given} ${lowVerbal}`, responseMode: "selection", supports: ["pair labels with the work or sample", "accept a selection without speech"] },
      NON_VERBAL: { prompt: `${given} ${nonVerbal}`, responseMode: "selection", supports: ["hold response positions steady", "allow the learner's usual pointing, gaze, or switch access"] },
      PRE_SYMBOLIC: { prompt: `${given} Facilitator: ${preSymbolic}`, responseMode: "selection", supports: ["large fixed relief or paper panels", "pause for the learner's intentional signal"] },
    },
  };
}

function make(
  given: string,
  steps: string,
  shortSteps: string,
  arrangement: string,
  tactile: string,
): Activity["adaptations"] {
  return {
    functioningLevels: [...LEVELS],
    variants: {
      SUPPORTED: { prompt: `${given} ${steps}`, responseMode: "drawing", supports: ["offer a blank working board", "present one direction at a time"] },
      LOW_VERBAL: { prompt: `${given} ${shortSteps}`, responseMode: "drawing", supports: ["pair directions with the same canvas labels", "accept marks and symbols in place of sentences"] },
      NON_VERBAL: { prompt: `${given} ${arrangement}`, responseMode: "manipulation", supports: ["use large paper shapes or digital stamps", "facilitator records indicated changes without suggesting one"] },
      PRE_SYMBOLIC: { prompt: `${given} Facilitator: ${tactile}`, responseMode: "manipulation", supports: ["use a broad board with fixed tactile zones and large pieces", "follow the learner's signal for each choice or placement"] },
    },
  };
}

const THUMBNAILS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 372 132"><g fill="#f0f4f7" stroke="#263f52" stroke-width="2"><rect x="12" y="12" width="164" height="85" rx="5"/><rect x="196" y="12" width="164" height="85" rx="5"/></g><g stroke="#3e5964" fill="none" stroke-width="4"><path d="M125 75V50a17 17 0 0 1 34 0v25"/><path d="M241 76V50a37 37 0 0 1 74 0v26"/></g><g fill="#9a5032" stroke="#573426" stroke-width="2"><ellipse cx="41" cy="72" rx="9" ry="5"/><ellipse cx="72" cy="65" rx="9" ry="5"/><ellipse cx="102" cy="57" rx="9" ry="5"/><ellipse cx="278" cy="61" rx="26" ry="13"/></g><g fill="#172c3c" text-anchor="middle" font-size="15" font-family="sans-serif"><text x="94" y="121">A: Three seeds</text><text x="278" y="121">B: One large seed</text></g></svg>`;
const IDEA_BOARD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 130"><g fill="#f1f5f8" stroke="#284257" stroke-width="2"><rect x="10" y="25" width="116" height="75" rx="5"/><rect x="137" y="25" width="116" height="75" rx="5"/><rect x="264" y="25" width="116" height="75" rx="5"/></g><g fill="#172c3c" text-anchor="middle" font-size="15" font-family="sans-serif"><text x="68" y="119">Idea 1</text><text x="195" y="119">Idea 2</text><text x="322" y="119">Idea 3</text><text x="195" y="17">Try a different arrangement in each frame</text></g></svg>`;
const SHOWCASE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 135"><g fill="#f5f5ec" stroke="#294157" stroke-width="2"><rect x="10" y="11" width="116" height="85" rx="4"/><rect x="137" y="11" width="116" height="85" rx="4"/><rect x="264" y="11" width="116" height="85" rx="4"/></g><path d="M22 77c25 0 27-50 49-50s13 39 43 39" fill="none" stroke="#202d3a" stroke-width="9"/><g fill="none" stroke="#34343b" stroke-width="2"><ellipse cx="165" cy="61" rx="12" ry="8"/><ellipse cx="193" cy="43" rx="14" ry="9"/><ellipse cx="225" cy="65" rx="14" ry="9"/><path d="M161 56l6 8m-9-6l4 6m26-25l7 8m-3-9l6 7m21 19l7 6m-3-10l6 7"/></g><g stroke="#a9b6bf"><path d="M273 66l39-36 35 46z" fill="#b8c2ca"/><path d="M303 73l35-30 32 30z" fill="#d0d7dd"/></g><g fill="#172c3c" text-anchor="middle" font-size="15" font-family="sans-serif"><text x="68" y="120">River Path</text><text x="195" y="120">Pebble Study</text><text x="322" y="120">Fog Shapes</text></g></svg>`;
const DISPLAY_BOARD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 370 144"><g fill="#f0f5f7" stroke="#284456" stroke-width="2"><rect x="12" y="24" width="156" height="100" rx="5"/><rect x="183" y="24" width="175" height="42" rx="5"/><rect x="183" y="82" width="175" height="42" rx="5"/></g><g fill="#172c3c" text-anchor="middle" font-size="15" font-family="sans-serif"><text x="90" y="18">Selected work</text><text x="270" y="18">Purpose and viewers</text><text x="270" y="49">Visible feature</text><text x="270" y="107">How it fits the goal</text></g></svg>`;
const MARK_TESTS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 372 124"><g fill="#f5f5ee" stroke="#263f52" stroke-width="2"><rect x="12" y="11" width="164" height="76" rx="5"/><rect x="196" y="11" width="164" height="76" rx="5"/></g><path d="M41 72l47-49 57 49z" fill="#31596a"/><g><rect x="222" y="32" width="28" height="34" fill="#35454c"/><rect x="250" y="32" width="28" height="34" fill="#606e72"/><rect x="278" y="32" width="28" height="34" fill="#8f9998"/><rect x="306" y="32" width="28" height="34" fill="#bec5c2"/></g><g fill="#172c3c" text-anchor="middle" font-size="15" font-family="sans-serif"><text x="94" y="110">A: Crisp cut edge</text><text x="278" y="110">B: Value steps</text></g></svg>`;
const TEST_BOARD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 372 143"><g fill="#f1f5f8" stroke="#284257" stroke-width="2"><rect x="12" y="23" width="164" height="77" rx="5"/><rect x="196" y="23" width="164" height="77" rx="5"/></g><g fill="#172c3c" text-anchor="middle" font-size="15" font-family="sans-serif"><text x="94" y="17">Test 1</text><text x="278" y="17">Test 2</text><text x="186" y="124">Compare both marks before choosing a method</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-3-5-fall-2026",
  title: "Creative Arts · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "3",
  skillGraphRefs: ["ncas-creative-arts-3-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 5000, reducedMotion: true, forceSubtitles: true },
  levelAdaptations: {
    STANDARD: { description: "Sketch or plan distinct ideas, select work for a display, and compare technique samples against a stated purpose.", supports: ["labeled studio examples", "blank work boards with room to compare"], responseModes: ["drawing", "selection"] },
    SUPPORTED: { description: "Work through one part of a brief at a time and keep all sample options available for comparison.", supports: ["one prompt step at a time", "stable frames for side-by-side comparison"], responseModes: ["drawing", "selection"] },
    LOW_VERBAL: { description: "Make marks and select labels or symbols to show an art decision without a spoken explanation.", supports: ["short instructions with named panels", "mark or circle choices and evidence"], responseModes: ["drawing", "selection"] },
    NON_VERBAL: { description: "Make an arrangement with pieces or direct a partner. Use the established signal to choose or indicate a feature.", supports: ["fixed response locations", "large paper shapes or digital stamps"], responseModes: ["manipulation", "selection", "eye_gaze"] },
    PRE_SYMBOLIC: { description: "Explore large relief panels or flat paper materials. A facilitator follows and records the learner's placement or choice signals.", supports: ["large tactile pieces or fixed raised marks", "wait time after each neutral offer"], responseModes: ["manipulation", "selection"] },
  },
  assets: [
    { id: "seed-ideas", kind: "inline_svg", src: THUMBNAILS, alt: "Two original sketches of seeds and an arch. A has three small seeds in a diagonal row leading toward an arch at right. B has one large seed centered under a wider arch." },
    { id: "idea-board", kind: "inline_svg", src: IDEA_BOARD, alt: "Three empty frames labeled Idea 1, Idea 2 and Idea 3 for trying different arrangements." },
    { id: "showcase-works", kind: "inline_svg", src: SHOWCASE, alt: "Three original display samples. River Path is one broad dark curve against a light background. Pebble Study has three outlined stones with small hatch marks. In Fog Shapes, a silver-gray shape overlaps a blue-gray shape." },
    { id: "display-board", kind: "inline_svg", src: DISPLAY_BOARD, alt: "An empty planning board with a frame for selected work and two spaces to mark a visible feature and how it fits the purpose or viewers." },
    { id: "mark-tests", kind: "inline_svg", src: MARK_TESTS, alt: "Two original method samples. A is a dark paper triangle with a clean outline. B shows four touching bands that change from dark gray on the left to light gray on the right." },
    { id: "test-board", kind: "inline_svg", src: TEST_BOARD, alt: "Two empty boxes labeled Test 1 and Test 2. The note says to compare both marks before choosing a method." },
  ],
  activities: [
    // Grade 3: generate alternatives before settling on an idea.
    {
      id: "muse-35-ideas-instruction", skillId: IDEAS, title: "Make two ideas from one subject",
      type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["seed-ideas"], tags: ["context:seed-story"],
      prompt: "Both frames use seeds and an arch. Frame A puts three small seeds in a row leading toward the arch. Frame B puts one large seed under it. Both are valid starting ideas. A thumbnail is a small rough plan. Try changing a placement, size, or number before deciding which idea to develop.",
      adaptations: access(
        "The two rough plans show seeds and an arch.",
        "Compare number, size, and position one at a time. Each frame is a possible idea.",
        "A has three small seeds in a row. B has one big seed under the arch. Same subject, different ideas.",
        "Trace the arch and seed shapes in both examples. Follow how the number and positions change.",
        "Provide two fixed relief panels. In A, trace three small seeds toward the arch. In B, trace one wide seed beneath it. Let the learner indicate a panel to revisit.",
      ),
    },
    {
      id: "muse-35-ideas-guided", skillId: IDEAS, title: "Match a brief to a thumbnail",
      type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["seed-ideas"], tags: ["context:seed-story"],
      prompt: "The seed story needs one large seed directly under the arch. Match this brief to a thumbnail.",
      choices: choices(1, "Frame A", "Frame B", "Both frames"),
      evidenceClaim: { demand: "recognition", note: "Matching a supplied example checks whether the learner can notice a purposeful change in an arrangement." },
      adaptations: access(
        "The brief asks for one large seed directly under an arch.",
        "Find the arch in each frame. Then check how many seeds are under it and how large they are.",
        "One big seed under the arch. Pick a frame.",
        "Compare the two frames in order. Indicate the frame or pair of frames that meets the brief.",
        "Offer the two relief panels from the diagram. Label them A and B. Scan Frame A, Frame B, and Both frames in that order without emphasis.",
      ),
    },
    {
      id: "muse-35-ideas-practice", skillId: IDEAS, title: "Sketch three crossing ideas",
      type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["idea-board"], tags: ["context:creek-crossing"],
      prompt: "A traveler needs to cross a creek. Make three different rough picture ideas for this same moment. Keep the traveler and creek in every frame. Change something viewers could notice, such as where the traveler is, how the creek crosses the frame, or what takes up the most space.",
      rubric: rubric(
        ["alternatives", "Generate three distinct ideas for the same moment.", "Shows at most one usable arrangement.", "Shows two different arrangements or repeats an arrangement in the third.", "Shows three recognizable arrangements that differ in placement, size, viewpoint, or another visible feature."],
        ["common-subject", "Keep the traveler and creek identifiable in each rough plan.", "Does not identify both parts in any plan.", "Identifies both parts in one or two plans.", "Identifies the traveler and creek in all three using marks, shapes, symbols, or indicated labels."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Assess the learner's three arrangements. Count an arrangement directed by a signal as learner-produced and ignore neatness or fine motor demands." },
      adaptations: make(
        "A traveler needs to cross a creek. Keep the traveler and creek in all three frames.",
        "Make three rough plans. Change one visible feature at a time, such as size, placement, or direction.",
        "Make three ideas. Keep traveler and creek. Change the picture each time.",
        "Use a fresh panel for each idea. Choose shapes for traveler and creek and place them as you want. Make three arrangements.",
        "Offer three blank tactile frames and large shapes that can represent a traveler and creek. Scan possible pieces and locations neutrally. Follow the learner's placement choices for all three plans without modeling a solution.",
      ),
    },
    {
      id: "muse-35-ideas-check", skillId: IDEAS, title: "Spot a new arrangement",
      type: "tap", phase: "formative_check", difficulty: "core",
      tags: ["context:kite-layout"],
      prompt: "A kite picture first shows a kite centered above a person. Which next draft moves the kite to a different part of the picture while keeping both subjects?",
      choices: choices(2, "New title only", "Same positions", "Kite near a corner"),
      evidenceClaim: { demand: "recognition", note: "Selection checks whether the learner notices a changed placement within a fixed subject." },
      adaptations: access(
        "The first picture has a kite centered above a person. Keep the kite and person in the new draft.",
        "Check the kite's position rather than the title or any other change. Which draft puts it somewhere new?",
        "Kite starts in the middle. Pick a new position.",
        "Inspect the proposed drafts and indicate the one with a different kite position.",
        "Show a kite and a person in broad relief. Then offer the three possible drafts in the listed order. Keep the figures present and let the learner compare the kite positions before selecting.",
      ),
    },
    {
      id: "muse-35-ideas-reteach", skillId: IDEAS, title: "Change one thing you can point to",
      type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["idea-board"], tags: ["context:boat-layout"],
      prompt: "Imagine a boat in the middle of a picture. Keep the boat and water, but move the boat toward one edge in a fresh frame. Then try the boat much smaller in a third frame. Compare all three and point out the single change you made each time. Rough plans are enough.",
      adaptations: access(
        "Make three model frames with the same boat and water.",
        "Model a boat in the center, then a boat at one edge, then a smaller boat. Point to the change in each new frame.",
        "Boat in the middle. Boat near an edge. Smaller boat. Compare the plans.",
        "Follow the three placements. Indicate one frame to compare with the middle-boat frame.",
        "Show a large center boat, a same-size boat near the edge, and a smaller boat in a third frame. Let the learner explore each and signal which change to revisit.",
      ),
    },
    {
      id: "muse-35-ideas-transfer", skillId: IDEAS, title: "Try the same idea process with paper shapes",
      type: "draw", phase: "transfer", difficulty: "stretch",
      assetRefs: ["idea-board"], tags: ["context:swap-shelf-card"],
      prompt: "Design a picture card for a neighborhood book swap. A book and a shelf must appear. Make two different paper-shape arrangements or draw how paper shapes would sit. Mark what you changed between the two drafts before picking one to develop.",
      rubric: rubric(
        ["new-medium", "Use shape placement to make two distinct plans for the same card.", "Shows no usable arrangement or leaves out the book and shelf.", "Makes one complete arrangement or repeats the same placement.", "Makes two different arrangements with a book and shelf visible in each."],
        ["show-the-change", "Identify an observable change before selecting a draft.", "Does not indicate a change or a selected draft.", "Identifies a change or selects a draft, without both.", "Indicates a visible change and selects a draft to develop."],
      ),
      evidenceClaim: { demand: "transfer", note: "Observe independent idea variation in a different medium and purpose. The selection concerns which draft the learner wishes to develop." },
      adaptations: make(
        "Make a book swap card. Keep a book and a shelf in both plans.",
        "Arrange large paper shapes, or sketch their placements, in two ways. Mark a change, then mark the plan you want to develop.",
        "Make two shape plans. Mark a change. Pick your draft.",
        "Arrange two blank boards with large shapes. Indicate one changed feature and the board you want to keep working on.",
        "Offer two broad blank boards and prepared book and shelf shapes. Follow the learner's choices for each board, then scan features and board names so the learner can indicate a change and a draft to develop.",
      ),
    },
    {
      id: "muse-35-ideas-summative", skillId: IDEAS, title: "Show a set of original picture plans",
      type: "draw", phase: "summative", difficulty: "core",
      assetRefs: ["idea-board"], tags: ["context:night-sky-cover"],
      prompt: "Design a cover for a fictional night-sky club. Each plan must show a moon and a roof. Make three different rough plans, then mark one visible change between two of them. Draw, use stamps, or direct an arrangement of large shapes.",
      rubric: rubric(
        ["idea-range", "Generate distinct possible covers from the same brief.", "Produces at most one usable plan.", "Produces two visibly different plans or repeats the second in the third.", "Produces three visibly different plans that each show a moon and a roof."],
        ["compare-plans", "Point out a visible difference between two of the plans.", "Does not identify two plans or a difference.", "Identifies two plans, but the stated difference is unclear in the work.", "Marks or signals an observable difference between two identified plans."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's range of ideas and a visible comparison. Line quality, polish, taste, and inferred emotion are outside the evidence." },
      adaptations: make(
        "Create three night-sky club cover plans. Each must show a moon and a roof.",
        "Keep all three rough plans visible. Change their arrangements, then mark a difference between two.",
        "Make three cover ideas. Moon and roof in each. Mark one change.",
        "Choose and place shapes in three frames. Then mark two frames and indicate where they differ.",
        "Offer blank relief frames and broad moon and roof pieces. Follow the learner's arrangement signals for all three. Scan frame pairs and features so the learner can indicate one difference without receiving a suggestion.",
      ),
    },
    // Grade 4: choose work for a stated audience and display purpose.
    {
      id: "muse-35-present-instruction", skillId: PRESENT, title: "Match the display to its purpose",
      type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["showcase-works"], tags: ["context:studio-showcase"],
      prompt: "A hallway show needs a strong line visitors can notice from across the hall. River Path uses one bold curve on a light background. At a close-up drawing station, Pebble Study's small hatch marks are useful because visitors can examine the lines. A choice can fit one display purpose better than another. Say or show the visible feature that supports your choice.",
      adaptations: access(
        "River Path has a broad dark line. Pebble Study has small lines on the stones.",
        "Compare a faraway display with a close-up one. Point to a feature that fits each location.",
        "See a bold curve from far away. Inspect small marks up close. Match the work to the place.",
        "Inspect the broad line and the small hatch marks. Compare the feature each audience would need to see.",
        "Offer separate large relief examples of the bold curve and the fine hatching. Keep the examples in fixed positions. Model how each feature fits a different viewing goal.",
      ),
    },
    {
      id: "muse-35-present-guided", skillId: PRESENT, title: "Select work for visitors at a table",
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["showcase-works"], tags: ["context:studio-showcase"],
      prompt: "Visitors at a drawing table will look closely for small repeated marks. Which sample makes those marks available for them to inspect?",
      choices: choices(1, "River Path", "Pebble Study", "Fog Shapes"),
      evidenceClaim: { demand: "recognition", note: "The choice checks matching a feature of supplied work to one stated viewing goal." },
      adaptations: access(
        "Visitors at a table are looking closely for small repeated marks.",
        "Inspect each sample. Find the one whose small marks give the visitors something to study.",
        "Look for small marks. Pick the work.",
        "Inspect the three works in order. Indicate the work with small repeated marks.",
        "Provide large relief copies, with the hatching raised enough to distinguish. Identify River Path, Pebble Study, and Fog Shapes neutrally, then scan them in that order.",
      ),
    },
    {
      id: "muse-35-present-practice", skillId: PRESENT, title: "Prepare a proposal for a hallway display",
      type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["showcase-works", "display-board"], tags: ["context:hallway-proposal"],
      prompt: "Visitors passing through a hallway will see a display from several steps away. The display needs one large, clear shape or line they can notice quickly. Choose a sample from the studio cards. Mark one visible feature on it and show how that feature helps these viewers. Use marks, labels, or an arrangement on the display board.",
      rubric: rubric(
        ["choose-for-purpose", "Select work using the stated hallway viewing purpose.", "Leaves the work unspecified or does not refer to a visible feature.", "Selects a work and marks a visible feature, but its fit to the hallway goal is unclear.", "Selects a work and marks a feature that makes a large shape or line easy to notice."],
        ["connect-viewer-and-feature", "Connect the observed feature to the viewers' distance or limited viewing time.", "Does not identify a viewer need.", "Identifies viewing distance or limited time but does not connect it to the selected feature.", "Uses an arrow, label, or indicated link to connect the feature to what visitors can see quickly from a distance."],
      ),
      evidenceClaim: { demand: "cued_formulation", note: "The works and display brief are supplied. The learner constructs the link from a visible feature to an audience need." },
      adaptations: make(
        "Hallway visitors see the work from several steps away and need to notice one large, clear shape or line quickly. Use River Path, Pebble Study, or Fog Shapes.",
        "Select one work. Mark one actual feature and link it to the visitors' need.",
        "Pick a work. Mark a feature. Show how it helps viewers far away.",
        "Place the chosen work card on the display board. Point to a visible feature on the work. Connect it to the audience card.",
        "Provide the three labeled relief work cards and a broad board. Scan work names, then features on the selected work and the viewer need. Record the learner's own connection without suggesting a work or feature.",
      ),
    },
    {
      id: "muse-35-present-practice-choice", skillId: PRESENT, title: "Connect a choice to the right reason",
      type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["showcase-works"], tags: ["context:subtle-value-exhibit"],
      prompt: "A close-up exhibit compares small differences between two light shades. The curator is considering Fog Shapes. Which visible feature makes it fit the brief?",
      choices: choices(2, "A dark curve", "Fine hatch marks", "Two close grays"),
      evidenceClaim: { demand: "recognition", note: "Selection shows whether the learner can identify a visible feature that meets a supplied purpose." },
      adaptations: access(
        "A close-up exhibit needs two light shades that differ only a little. Consider Fog Shapes.",
        "Inspect the artwork rather than choosing by its title. Match a visible feature to the need for two similar shades.",
        "Look at Fog Shapes. Pick the feature that fits the exhibit.",
        "Inspect Fog Shapes and compare it with the feature cards. Indicate the relevant feature.",
        "Offer a wide Fog Shapes relief panel with distinct textures. Identify the back shape as blue-gray and the front shape as silver-gray. Let the learner explore the entire panel, then scan the three feature cards in screen order without emphasis.",
      ),
    },
    {
      id: "muse-35-present-check", skillId: PRESENT, title: "Find a reason tied to the visitors",
      type: "tap", phase: "formative_check", difficulty: "core",
      tags: ["context:close-up-gallery"],
      prompt: "A small gallery asks for a piece with repeating lines that visitors can inspect from arm's length. Which artist statement gives evidence that the work fits?",
      choices: choices(0, "Rows of short lines", "I like this title", "I made it first"),
      evidenceClaim: { demand: "recognition", note: "Recognizing a relevant statement shows matching evidence to a stated purpose, without evaluating artwork quality." },
      adaptations: access(
        "A close-up gallery asks for repeating lines people can see from arm's length.",
        "Find the statement about a feature the visitors can actually see in the work.",
        "Close-up show needs lines that repeat. Pick the reason that fits.",
        "Compare the three statements and indicate the one connected to the viewing goal.",
        "Represent the gallery goal with a fixed repeating-line sample. Read each artist statement in order and accept the learner's usual choice signal.",
      ),
    },
    {
      id: "muse-35-present-reteach", skillId: PRESENT, title: "Separate a preference from a display reason",
      type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["showcase-works", "display-board"], tags: ["context:display-reason"],
      prompt: "You may like Fog Shapes best. If the display needs small repeated lines, choose Pebble Study and point to the hatch marks. If the goal changes to showing slight differences in light shades, Fog Shapes fits that purpose. Keep the work you like and the work that meets the current brief as two separate choices.",
      adaptations: access(
        "One display looks for small repeated lines. Another compares nearby light shades.",
        "Place the goal card beside the sample with a matching feature. Keep your favorite separate from this match.",
        "Need small lines? Check Pebble Study. Need close shades? Check Fog Shapes. You can like either.",
        "Inspect the two works beside the two goals. Follow the link from each feature to its matching goal.",
        "Present the goal for repeated lines, then the goal for close shades. Model one feature match for each goal. Leave the learner's personal preference open.",
      ),
    },
    {
      id: "muse-35-present-transfer", skillId: PRESENT, title: "Select art for a small printed program",
      type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:printed-program"],
      prompt: "A school play program has room for one tiny black-and-white picture. Readers must recognize one simple outline at a glance. Lantern has one bold outline. Rain Lines has many thin lines close together. Sky Wash has only a very pale change of shade. Which picture best fits the program's needs?",
      choices: choices(0, "Lantern", "Rain Lines", "Sky Wash"),
      evidenceClaim: { demand: "recognition", note: "The new printed context tests transfer of feature-based selection. The learner chooses among supplied works." },
      adaptations: access(
        "A tiny black-and-white program needs one clear outline. Lantern has one bold outline. Rain Lines has many thin, close lines. Sky Wash has a pale change of shade.",
        "Compare what readers need with the feature of each picture. Pick one that will remain easy to recognize when small.",
        "Small picture. One clear outline. Pick the work that fits.",
        "Inspect the three sample descriptions and indicate a work that fits the printing goal.",
        "Present large representations of Lantern, Rain Lines, and Sky Wash. Give the stated feature of each without evaluating it. Scan the sample names in order.",
      ),
    },
    {
      id: "muse-35-present-summative", skillId: PRESENT, title: "Plan a small showcase for a named audience",
      type: "draw", phase: "summative", difficulty: "core",
      assetRefs: ["display-board"], tags: ["context:showcase-selection"],
      prompt: "Choose one of two displays. The far-wall display needs a single bold shape that visitors can spot across the room. The close-look display needs small repeated marks. Pick one work: Leaf Cutout has one bold dark leaf outline, Roof Tiles shows rows of tiny squares, and Cloud Study shows a pale wash with no distinct shape. Put one work on the display plan. Mark its visible feature and how that feature fits your chosen audience.",
      rubric: rubric(
        ["work-and-display", "Select a work that fits the stated purpose of the chosen display.", "Leaves the work or display unspecified.", "Identifies both, but the selected work does not show the required feature.", "Pairs the far-wall display with a bold visible outline, or the close-look display with small repeated marks."],
        ["visual-reason", "Use a visible feature as evidence for the viewer's need.", "Gives no observable feature for the chosen work.", "Marks a visible feature but does not connect it to the audience's viewing distance or goal.", "Clearly links the selected work's relevant visible feature to the audience's viewing distance or goal."],
      ),
      evidenceClaim: { demand: "cued_formulation", note: "Assess the learner's own display decision and feature-based reason from the available works. Either display can meet the rubric." },
      adaptations: make(
        "The far-wall display needs one bold shape visible across the room. The close-look display needs small repeated marks. Leaf Cutout has one bold dark leaf outline. Roof Tiles has rows of tiny squares. Cloud Study has a pale wash and no distinct shape.",
        "Mark a display and a work. Mark a visible feature and connect it to the viewers' need.",
        "Pick a display. Pick a work. Show the feature that fits.",
        "Select a display card and a work card. Mark a feature of that work and connect it to what the viewers need to see.",
        "Prepare the three large work cards and two labeled display mats. Describe each in turn. Follow the learner's choices for display and work, then scan visible features and viewer goals so the learner can indicate the connection.",
      ),
    },
    // Grade 5: test materials or techniques against a stated effect.
    {
      id: "muse-35-materials-instruction", skillId: MATERIALS, title: "Choose a method for the mark you need",
      type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["mark-tests"], tags: ["context:studio-edge-test"],
      prompt: "The same design may need two different kinds of marks. An already cut paper shape gives a clean, definite edge. A series of marks from dark to light shows a change in shade. Both methods are useful. Make a small test before choosing a method for the whole design.",
      adaptations: access(
        "The two tests show a cut-paper triangle and four bands that change from dark to light.",
        "Compare the boundary of the triangle with the changing bands. Point out the mark each method can produce.",
        "Clean edge: paper shape. Changing shades: value steps. Try a small test first.",
        "Trace the triangle edge and explore each shade band. Compare where the mark stops and where the shade changes.",
        "Offer one broad triangle board with a fixed edge and a wide banded board. Describe the shade progression. Let the learner signal which example to inspect again.",
      ),
    },
    {
      id: "muse-35-materials-guided", skillId: MATERIALS, title: "Match a clean edge to a sample",
      type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["mark-tests"], tags: ["context:studio-edge-test"],
      prompt: "A design needs one flat shape with a clean edge and no change of shade inside. Which technique in the studio tests directly fits that purpose?",
      choices: choices(1, "Shade bands", "Cut-paper shape", "Mix both samples"),
      evidenceClaim: { demand: "recognition", note: "The learner matches a supplied technique sample to a stated effect." },
      adaptations: access(
        "The design needs one flat shape with a clean edge and an even shade inside.",
        "Compare the edge and inside of both sample panels. Select the method that meets both requirements.",
        "One shape. Clean edge. Same shade inside. Pick a method.",
        "Follow the boundary and inspect the interior of both samples. Indicate a method.",
        "Offer the two broad sample panels and describe their edges and interiors. Scan Shade bands, Cut-paper shape, and Mix both samples in that order.",
      ),
    },
    {
      id: "muse-35-materials-practice", skillId: MATERIALS, title: "Compare two small tests for a crisp silhouette",
      type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["test-board"], tags: ["context:sign-silhouette-tests"],
      prompt: "A garden sign needs a leaf silhouette with a clearly defined outline. Keep the same simple leaf in two small tests. Try two tools or techniques, such as placing a large prepared paper shape and making a mark with a broad digital pen. Compare the resulting edges. Mark which method best serves your sign and point to one edge feature as evidence.",
      rubric: rubric(
        ["same-design-tests", "Compare two different methods on the same simple leaf.", "Shows at most one usable test.", "Shows two samples but changes the subject or does not indicate how the methods differ.", "Shows two samples of the same subject made with distinguishable methods."],
        ["fit-to-effect", "Choose a method using the resulting edge evidence.", "Does not choose a method or indicate a resulting edge.", "Chooses a method and identifies an edge, but the connection to a clearly defined outline is unclear.", "Selects a method and marks a visible edge feature that fits the sign's purpose."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Assess the learner's own comparison and decision. Prepared shapes, digital marks, and a learner-directed partner are equivalent ways to make tests." },
      adaptations: make(
        "A garden sign needs a leaf silhouette with a clearly defined outline. Use the same simple leaf in two tests.",
        "Make two samples with different tools or techniques. Compare their edges. Mark one method and an edge feature that supports your choice.",
        "Same leaf, two methods. Compare edges. Pick a method and show its edge.",
        "Choose two methods to try on the same leaf outline. Place or direct each sample. Indicate a preferred test and the edge feature it shows.",
        "Offer two broad work boards, a broad paper leaf, and a safely secured outline guide with a washable marker. Let the learner choose or direct two methods on the same leaf. Record their chosen test and indicated edge feature.",
      ),
    },
    {
      id: "muse-35-materials-check", skillId: MATERIALS, title: "Find the useful evidence in a shade test",
      type: "tap", phase: "formative_check", difficulty: "core",
      tags: ["context:quiet-shade-test"],
      prompt: "An illustration calls for a shape that gets steadily darker from left to right. Which test result supports choosing that method?",
      choices: choices(2, "One even shade", "Only a dark line", "Darker to right"),
      evidenceClaim: { demand: "recognition", note: "Selection checks recognition of a mark property related to the brief." },
      adaptations: access(
        "The shape in the brief should get steadily darker from left to right.",
        "Compare the value shown across each result. Which result has a clear change in the requested direction?",
        "Light on the left, darker toward the right. Pick a matching result.",
        "Inspect each test description. Indicate the sample that changes shade across the shape.",
        "Offer large fixed samples representing an even shade, a dark line, and a light-to-dark progression. Describe their values in order and accept the learner's selected result.",
      ),
    },
    {
      id: "muse-35-materials-reteach", skillId: MATERIALS, title: "Keep the design fixed while you test",
      type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["test-board"], tags: ["context:paired-mark-test"],
      prompt: "Try the same simple rectangle twice on small scraps or on screen. One method fills the rectangle with an even shade. Another uses bands that get darker across the rectangle. By keeping the rectangle the same, you can compare the effects of the two methods. Choose after you see the result.",
      adaptations: access(
        "Both model tests use the same rectangle. One has an even shade and one gets darker across.",
        "Keep the size and shape fixed. Compare only how the shade changes in the two tests.",
        "Same box twice. One shade, then changing shades. Compare before choosing.",
        "Trace each rectangle boundary, then inspect how the shades are arranged inside.",
        "Use large fixed boards with identical rectangle outlines. Present an even area on one and distinct shade bands on the other. Describe the difference and let the learner choose a test to revisit.",
      ),
    },
    {
      id: "muse-35-materials-transfer", skillId: MATERIALS, title: "Choose a technique for a tactile wayfinding symbol",
      type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:raised-wayfinding-symbol"],
      prompt: "A model museum map needs an arrow that a visitor can find by touch without relying on color. Which test result best fits that purpose?",
      choices: choices(0, "Firm raised arrow", "Flat bright arrow", "Flat dark border"),
      evidenceClaim: { demand: "recognition", note: "This checks transfer from choosing visible mark effects to choosing an observable tactile effect in a new setting." },
      adaptations: access(
        "A museum map needs an arrow visitors can locate by touch without relying on color.",
        "Compare what a hand can detect on each test. Choose the feature that matches the stated access need.",
        "Find the arrow by touch. Pick the test.",
        "Explore the three described arrow samples. Indicate one that could be felt even without seeing it.",
        "Offer broad fixed samples in choice order. One arrow is securely raised. One bright arrow and one dark border are both flat. Let the learner explore the differences and select without emphasis.",
      ),
    },
    {
      id: "muse-35-materials-summative", skillId: MATERIALS, title: "Test and choose a method for a studio brief",
      type: "draw", phase: "summative", difficulty: "core",
      assetRefs: ["test-board"], tags: ["context:studio-shape-brief"],
      prompt: "Choose a goal for a simple badge: one shape with a clean edge, or one shape that grows darker across it. Make two small tests using the same shape and two different methods. You can use digital drawing, an arrangement of prepared paper shapes, or both. Mark the method you would use and point out a feature of your test that fits your chosen goal.",
      rubric: rubric(
        ["compare-methods", "Make two observable tests of different methods on the same shape.", "Records fewer than two distinguishable samples.", "Records two samples, but changes the shape or does not show what differs between methods.", "Shows two distinguishable methods tested on the same shape and identifies each test."],
        ["effect-and-choice", "Use evidence from the tests to choose a method for the stated goal.", "Does not mark a goal and method or gives no sample evidence.", "Marks a goal and method but the indicated feature is missing or does not fit the goal.", "Marks a goal and method and indicates a visible or tactile result that fits the chosen goal."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's own tests and stated or indicated purpose. Aesthetics, speed, drawing precision, and inferred feelings are outside the rubric." },
      adaptations: make(
        "Make a badge with one clean-edged shape or one shape that grows darker across. Keep the same shape for two different methods.",
        "Choose your goal. Make two tests. Mark a method and a visible feature showing how it fits.",
        "Pick clean edge or darkening. Test two ways on the same shape. Pick a method and show the mark that fits.",
        "Select a goal card. Arrange or direct two tests of the same shape with two methods. Mark which test and feature fit your goal.",
        "Offer two labeled goal boards, large prepared paper pieces, and wide removable light-to-dark bands. Let the learner choose a goal and direct both tests on the same outline. Scan the test boards and their features so the learner can indicate the method and its evidence.",
      ),
    },
  ],
};

export const creativeArts35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [IDEAS, PRESENT, MATERIALS],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Grades 3–5 studio sequences cover generating alternatives, selecting work for a viewing purpose, and testing techniques against a stated effect.",
});
