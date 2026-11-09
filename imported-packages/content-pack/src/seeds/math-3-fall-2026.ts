/**
 * Nova Grade 3 lesson pack. Each objective has its own instructional arc
 * and response variants. The pull request records curriculum review.
 */
import type { Activity, ContentPack, LevelVariant, Rubric } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const FACTS = "ccss-math.3.OA.C.7";
const FRACTIONS = "ccss-math.3.NF.A.2b";
const AREA = "ccss-math.3.MD.C.7";
const ROUNDING = "ccss-math.3.NBT.A.1";
const DATE = "2026-11-06T00:00:00Z";

function access(
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
  mode: "selection" | "manipulation" = "selection",
): Activity["adaptations"] {
  const variant = (
    prompt: string,
    responseMode: LevelVariant["responseMode"],
    supports: string[],
  ): LevelVariant => ({ prompt, responseMode, supports });
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: variant(supported, mode === "manipulation" ? "drawing" : mode, [
        "show one instruction at a time",
        "replay the prompt on request",
      ]),
      LOW_VERBAL: variant(lowVerbal, mode, [
        "present short written steps with the model",
        "accept a response without speech",
      ]),
      NON_VERBAL: variant(nonVerbal, mode, [
        "use fixed response positions and allow time to scan",
        "confirm the learner's selection or placement",
      ]),
      PRE_SYMBOLIC: variant(preSymbolic, mode, [
        "facilitator offers large one-piece tactile materials without small detachable parts",
        "use the learner's agreed access signal and record the response after wait time",
      ]),
    },
  };
}

function answers(...choices: Array<[label: string, correct: boolean]>): Activity["choices"] {
  return choices.map(([label, correct], index) => ({ id: `choice-${index + 1}`, label, correct }));
}

function rubric(
  ...criteria: Array<[id: string, description: string, emerging: string, developing: string, secure: string]>
): Rubric {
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

/** Unmarked two-unit line for finding a point without a worked answer. */
function fractionTrack(partsPerUnit: number): string {
  const marks = Array.from({ length: 2 * partsPerUnit + 1 }, (_, index) => {
    const x = 24 + (120 * index) / partsPerUnit;
    return `M${x} 29v22`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 288 84"><path d="M24 40h240${marks}" fill="none" stroke="#25344f" stroke-width="3"/><g fill="#25344f" font-size="17" text-anchor="middle"><text x="24" y="74">0</text><text x="144" y="74">1</text><text x="264" y="74">2</text></g></svg>`;
}

const draft: Omit<ContentPack, "review"> = {
  id: "math-3-fall-2026",
  title: "Math · Grade 3 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "3",
  skillGraphRefs: ["ccss-math-1-8", "k12w1-math-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 5000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Learners read worked examples, use diagrams, and show reasoning by selecting a model or drawing their own.",
      supports: ["static worked models", "written instructions with the symbols shown alongside"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "The same problem is broken into steps. During assessments the steps organize the work without revealing a number or answer.",
      supports: ["one-step prompts", "prompt replay without an answer cue"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Short prompts pair quantities with a model. Learners can select or build a response without giving a spoken explanation.",
      supports: ["short written or spoken cues", "model or number choices"],
      responseModes: ["selection", "manipulation"],
    },
    NON_VERBAL: {
      description: "Learners respond by selecting or building a model. Selection tasks can use the learner's usual access method.",
      supports: ["fixed choices for scanning", "movable pieces or a drawn response canvas"],
      responseModes: ["selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator offers tactile models and waits for the learner's own reach, placement, or agreed selection signal.",
      supports: ["large one-piece tactile models", "facilitator prompts and response observation"],
      responseModes: ["selection", "manipulation"],
    },
  },
  assets: [
    {
      id: "array-six-rows-four",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 176"><g fill="#f3f6fb" stroke="#354967"><rect x="15" y="10" width="200" height="156" rx="8"/><path d="M15 36h200M15 62h200M15 88h200M15 114h200M15 140h200"/></g><g fill="#205375">${[23, 49, 75, 101, 127, 153].map((y) => [45, 90, 135, 180].map((x) => `<circle cx="${x}" cy="${y}" r="7"/>`).join("")).join("")}</g></svg>`,
      alt: "Six horizontal rows with four dots in every row.",
    },
    {
      id: "line-three-fourths",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 288 96"><path d="M24 45h240M24 35v20M84 35v20M144 35v20M204 35v20M264 35v20" fill="none" stroke="#25344f" stroke-width="3"/><path d="M24 30q30-33 60 0m0 0q30-33 60 0m0 0q30-33 60 0" fill="none" stroke="#196357" stroke-width="3"/><circle cx="204" cy="45" r="6" fill="#196357"/><g fill="#25344f" font-size="17" text-anchor="middle"><text x="24" y="78">0</text><text x="204" y="78">3/4</text><text x="264" y="78">1</text></g></svg>`,
      alt: "A line from zero to one is divided into four equal lengths. Three jumps of one fourth end at the tick marked three fourths.",
    },
    {
      id: "line-unmarked-thirds",
      kind: "inline_svg",
      src: fractionTrack(3),
      alt: "A number line from zero to two. Each whole is divided into three equal lengths. No landing point is marked.",
    },
    {
      id: "line-unmarked-sixths",
      kind: "inline_svg",
      src: fractionTrack(6),
      alt: "A number line from zero to two. Each whole is divided into six equal lengths. No landing point is marked.",
    },
    {
      id: "area-grid-five-by-three",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 165"><rect x="46" y="36" width="180" height="108" fill="#d9efe6" stroke="#254c42" stroke-width="2"/><path d="M82 36v108m36-108v108m36-108v108m36-108v108M46 72h180M46 108h180" fill="none" stroke="#254c42" stroke-width="2"/><g fill="#25344f" font-size="16"><text x="113" y="26">5 units</text><text x="22" y="90" text-anchor="middle" transform="rotate(-90 22 90)">3 units</text></g></svg>`,
      alt: "A rectangle with five unit squares in each row and three rows. The top side is five units and the left side is three units.",
    },
    {
      id: "area-outline-seven-by-four",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 169"><rect x="44" y="40" width="196" height="112" fill="#f4f8f7" stroke="#254c42" stroke-width="3"/><g fill="#25344f" font-size="16"><text x="123" y="29">7 cm</text><text x="3" y="102">4 cm</text></g></svg>`,
      alt: "An empty rectangle outline. The horizontal side measures seven centimeters and the vertical side measures four centimeters.",
    },
    {
      id: "rounding-sixty-to-seventy",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 292 98"><path d="M26 40h240M26 29v22M146 29v22M266 29v22" fill="none" stroke="#25344f" stroke-width="3"/><circle cx="194" cy="40" r="7" fill="#a23820"/><g fill="#25344f" font-size="17" text-anchor="middle"><text x="26" y="75">60</text><text x="146" y="75">65</text><text x="194" y="25">67</text><text x="266" y="75">70</text></g></svg>`,
      alt: "A number line from 60 to 70. Its midpoint is 65, and 67 is marked to the right of the midpoint, three units from 70.",
    },
  ],
  activities: [
    // Multiplication and division facts.
    {
      id: "math-3-facts-instruct",
      title: "Use a product to find a quotient",
      skillId: FACTS, type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "There are 6 rows of 4 dots. The product 6 × 4 = 24 counts all of them. If we already know there are 24 dots and every row holds 4, we can ask how many rows there are. The same array shows 24 ÷ 4 = 6.",
      assetRefs: ["array-six-rows-four"],
      tags: ["context:equal-groups", "representation:pictorial"],
      adaptations: access(
        "Look at one row of 4. Count the rows. See how the same dots show both 6 × 4 and 24 ÷ 4.",
        "Four dots in a row. Six rows. Point to a row as you follow: 6 times 4 is 24.",
        "Track one row, then sweep across all six rows as the facilitator points from the product to the quotient.",
        "Facilitator: offer a large raised tray with six rows of four fixed dots. Sweep one row from end to end, then pause between rows. Let the learner signal when the last row is reached. Model taking apart 24 into rows of four.",
      ),
    },
    {
      id: "math-3-facts-guided",
      title: "Find the missing factor",
      skillId: FACTS, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      prompt: "The diagram shows six rows with four dots per row. How many rows of four make 24? Use the array to finish 24 ÷ 4.",
      choices: answers(["4 rows", false], ["6 rows", true], ["8 rows", false]),
      assetRefs: ["array-six-rows-four"],
      tags: ["context:equal-groups"],
      adaptations: access(
        "Cover all except the top row. Uncover and count the rows one by one. Choose the number of rows.",
        "Groups of four. Count the rows, then choose how many groups.",
        "Sweep across each row once. Select the card for the number of rows, using a scan if preferred.",
        "Facilitator: present the fixed-dot tray and three long strips with four, six, and eight raised bands. Let the learner compare the tray's rows with each strip and signal a match. Confirm the match by pairing the bands and rows.",
      ),
    },
    {
      id: "math-3-facts-independent",
      title: "Use the fact you know",
      skillId: FACTS, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "You know that 8 × 7 = 56. What is 56 ÷ 8?",
      choices: answers(["8", false], ["48", false], ["7", true]),
      tags: ["context:equal-groups"],
      evidenceClaim: { demand: "recognition", note: "Uses a supplied product to select its related quotient." },
      adaptations: access(
        "Read 8 × 7 = 56. Now find the missing factor when 56 is divided by 8. Choose the answer.",
        "Fifty-six divided into eight equal groups. Pick how many in each group.",
        "Look at the 8 × 7 fact card. Choose the card for the number in each of eight equal groups.",
        "Facilitator: offer a large textured board with 56 fixed marks and eight equal channels. Let the learner feel one channel and choose the matching count strip for 8, 48 or 7. Record the selected strip without pointing to the answer.",
      ),
    },
    {
      id: "math-3-facts-check",
      title: "Check the connection",
      skillId: FACTS, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which multiplication fact checks that 45 ÷ 9 = 5?",
      choices: answers(["9 × 5 = 45", true], ["9 × 4 = 36", false], ["5 × 5 = 25", false]),
      tags: ["context:equal-groups"],
      adaptations: access(
        "Find the group count and the group size in the division. Choose the product that recombines them.",
        "Forty-five. Nine groups, with five in each. Which product puts forty-five back together?",
        "Scan the three equation cards. Choose the one that rebuilds 45 from nine groups of five.",
        "Facilitator: show a board of 45 fixed dots in nine groups of five and three textured layouts representing 9 by 5, 9 by 4 and 5 by 5. Scan the layouts in order. Accept the learner's signal for the layout that rebuilds the board.",
      ),
    },
    {
      id: "math-3-facts-reteach",
      title: "Distinguish rows from dots in a row",
      skillId: FACTS, type: "narration", phase: "reteach", difficulty: "intro",
      prompt: "If you chose 4 for 24 ÷ 4, you found the dots in each row. That number is already given. Run your finger down the left edge and count the rows instead. There are 6, so 24 ÷ 4 = 6.",
      assetRefs: ["array-six-rows-four"],
      tags: ["context:equal-groups"],
      adaptations: access(
        "First trace across one row. Now trace down the edge. Across tells us four in a row; down tells us six rows.",
        "Across: four in a row. Down: six rows. Show which count answers the division.",
        "Choose the downward sweep when the question is about how many rows, then count the bands with the facilitator.",
        "Facilitator: use the fixed-dot tray. Offer a horizontal textured strip for one row and a vertical strip that crosses the rows. Ask which strip helps find the number of rows. After a selection, trace that direction and name the count.",
      ),
    },
    {
      id: "math-3-facts-transfer",
      title: "Pack the museum postcards",
      skillId: FACTS, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "A museum shop packs 63 postcards in stacks of 9. How many stacks can it make? Use a multiplication fact to check.",
      choices: answers(["54 stacks", false], ["9 stacks", false], ["7 stacks", true]),
      tags: ["context:museum-shop"],
      adaptations: access(
        "Read the total first, then the size of a stack. Find the number of stacks and choose the result.",
        "Sixty-three postcards. Nine per stack. Choose how many stacks.",
        "Select the stack-count card whose groups of nine can account for all 63 postcards.",
        "Facilitator: set out a one-piece board with 63 fixed marks and a wide nine-mark counting strip. The learner can move the strip across the board or indicate where to move it. Scan stack-count options and record the response.",
      ),
    },
    {
      id: "math-3-facts-summative",
      title: "Use a matching product and quotient",
      skillId: FACTS, type: "tap", phase: "summative", difficulty: "core",
      prompt: "A printer made 54 passes with 6 passes on every sheet. Choose the card that shows how many sheets it used and gives a multiplication check.",
      choices: answers(["8 sheets; 8 × 6 = 48", false], ["9 sheets; 9 × 6 = 54", true], ["48 sheets; 48 + 6 = 54", false]),
      tags: ["context:print-shop"],
      rubric: rubric(
        ["quotient", "Determine the sheet count for 54 ÷ 6.", "Selects 48 or shows a subtraction model.", "Selects 8 or models 48 passes in equal groups.", "Selects 9 sheets or shows nine groups of six."],
        ["check", "Link the quotient to a matching multiplication fact.", "Uses addition without equal groups.", "Connects six to a product other than 54.", "Matches nine groups of six with a total of 54."],
      ),
      adaptations: access(
        "Find the sheet count. Then check that multiplying it by six gives 54. Pick one card.",
        "Fifty-four passes. Six on a sheet. Pick the sheet count and matching product.",
        "Scan each card as one pair: sheet count first, product second. Select the pair that matches the problem.",
        "Facilitator: present a board of 54 fixed marks and three large cards with tactile models: eight equal six-mark groups, nine equal six-mark groups, and an uneven 48-and-6 grouping. Ask which card makes sheets of six and uses all the marks. Record the card chosen.",
      ),
    },
    // Fractions as lengths stepped off from zero.
    {
      id: "math-3-fraction-instruct",
      title: "Take equal steps from zero",
      skillId: FRACTIONS, type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "The distance from 0 to 1 is split into four equal lengths. Each length is one fourth. Start at 0 and make three of these equal jumps. The third jump ends at the point for 3/4.",
      assetRefs: ["line-three-fourths"],
      tags: ["context:number-line", "representation:pictorial"],
      adaptations: access(
        "Start at 0. Trace one equal length at a time. Stop at the end of the third length.",
        "Four equal lengths make one. Start at zero. Three jumps land at three fourths.",
        "Trace or track each of the three jumps. Choose the endpoint the third jump reaches.",
        "Facilitator: offer a large raised track with four equal bays and a soft slider. Show how one bay matches one move. Let the learner follow the slider from the start and signal at the end of the third move.",
      ),
    },
    {
      id: "math-3-fraction-guided",
      title: "Name the landing point",
      skillId: FRACTIONS, type: "tap", phase: "guided_practice", difficulty: "intro",
      prompt: "Use the line to find the end of two jumps of one fourth. Which fraction names that point?",
      choices: answers(["2/4", true], ["1/4", false], ["3/4", false]),
      assetRefs: ["line-three-fourths"],
      tags: ["context:number-line"],
      adaptations: access(
        "Place your finger at zero. Move one fourth and pause. Move another fourth. Choose the fraction at that point.",
        "Start at zero. Jump twice. Pick the fraction for your stop.",
        "Track two equal spaces starting at the left endpoint. Scan the fraction cards and choose the one naming those spaces.",
        "Facilitator: give the learner a wide strip with four identical bays and cover the printed labels. Offer a slider and models showing two, one and three bays, in that order. Let the learner move twice or signal two moves and match the distance traveled to a model.",
      ),
    },
    {
      id: "math-3-fraction-independent",
      title: "Count across one whole",
      skillId: FRACTIONS, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "A number line divides each whole into thirds. Start at 0 and travel four equal jumps of one third. Which fraction names where you stop?",
      choices: answers(["3/4", false], ["1/3", false], ["4/3", true]),
      assetRefs: ["line-unmarked-thirds"],
      tags: ["context:number-line"],
      evidenceClaim: { demand: "recognition", note: "Selects the fraction at the landing point after counting equal jumps." },
      adaptations: access(
        "Find the size of each jump. Count how many jumps are taken from zero. Choose the fraction that records both.",
        "One third each time. Four jumps from zero. Pick the stop.",
        "Use a number line divided into thirds, with no jump path marked. Track four spaces and select the matching fraction.",
        "Facilitator: set out two identical connected raised tracks, each in three equal sections. From the left edge, let the learner indicate four moves, then choose a model with the same traveled length. Offer models for three fourths, a single third, and four thirds with the same unit length.",
      ),
    },
    {
      id: "math-3-fraction-check",
      title: "Check where one whole is",
      skillId: FRACTIONS, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "A number line splits each whole into six equal lengths. From 0, you make six jumps of one sixth. Which tick do you reach?",
      choices: answers(["the 5/6 tick", false], ["the 1 tick", true], ["the 7/6 tick", false]),
      assetRefs: ["line-unmarked-sixths"],
      tags: ["context:number-line"],
      adaptations: access(
        "Find how many one-sixth lengths fit from zero to one. Then decide whether six jumps stop before, at, or beyond one.",
        "Six one-sixth jumps. Before one, at one, or after one?",
        "Use a blank line with six divisions per unit. Track six spaces, then choose the endpoint description.",
        "Facilitator: use a long tactile track with a raised boundary after six equal bays and at least one bay beyond. Scan stop markers before, at, and beyond that boundary. Let the learner signal the marker reached after six moves.",
      ),
    },
    {
      id: "math-3-fraction-reteach",
      title: "Count spaces instead of marks",
      skillId: FRACTIONS, type: "narration", phase: "reteach", difficulty: "intro",
      prompt: "The zero mark is where you begin. It does not count as a jump. Slide from zero to the next mark to make your first jump. In the diagram, three spaces pass under your finger before you reach 3/4.",
      assetRefs: ["line-three-fourths"],
      tags: ["context:number-line"],
      adaptations: access(
        "Touch the start and say or show 'ready'. Say or show 'one' after you cross the first space. Repeat for the next two spaces.",
        "Zero is ready. Move first, then count. Stop after three moves.",
        "Rest at the start. Use the agreed signal after each space is crossed. Choose the end of the third space.",
        "Facilitator: present the raised four-bay strip. Hold the slider still at the start so the learner can compare 'ready' with 'moved'. Slide to the next notch only after the learner signals. Repeat until three moves have occurred.",
      ),
    },
    {
      id: "math-3-fraction-transfer",
      title: "Mark a trail route",
      skillId: FRACTIONS, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "Signs on a trail stand every one fourth mile. A walker starts at mile 0 and stops at the fifth sign after the start. Which fraction gives the distance walked, in miles?",
      choices: answers(["4/5 mile", false], ["5/4 miles", true], ["4/4 mile", false]),
      tags: ["context:trail-markers"],
      adaptations: access(
        "Mark the start separately. Count five sign-to-sign distances, each one fourth mile. Select the distance traveled.",
        "Start at zero. Stop at sign five. Each gap is one fourth mile. Choose the total.",
        "On a trail strip with four equal gaps to each mile, track from the start to the fifth sign after it. Choose the distance card.",
        "Facilitator: offer a tactile trail strip with one mile shown as four equal bays and a second mile beyond it. Start a broad slider at zero. Let the learner indicate five moves, then offer same-unit length models for four fifths, five fourths, and four fourths, in that order. Record the chosen model.",
      ),
    },
    {
      id: "math-3-fraction-summative",
      title: "Choose the point and the reason",
      skillId: FRACTIONS, type: "tap", phase: "summative", difficulty: "core",
      prompt: "A number line is split into eighths. Which card correctly places 5/8 on it?",
      choices: answers(
        ["8 steps of 1/5 from 0.", false],
        ["4 steps of 1/8 after counting 0 as a step.", false],
        ["5 steps of 1/8 from 0.", true],
      ),
      tags: ["context:number-line"],
      rubric: rubric(
        ["unit-length", "Use the correct unit fraction for each jump.", "Chooses lengths of one fifth.", "Uses eighths in the reasoning with an incorrect start or count.", "Chooses five equal lengths of one eighth starting from zero."],
        ["landing", "Locate five eighths by counting intervals.", "Selects a point outside the intended unit or uses the wrong intervals.", "Counts the zero mark as one and stops after four intervals.", "Ends at the fifth interval boundary after zero."],
      ),
      adaptations: access(
        "Find the size of each space, then the number of spaces after zero. Choose one card showing both.",
        "Eighth-size spaces. Start at zero. Pick the model that makes five moves.",
        "Scan the described routes. Select the route whose jumps match the line and reach the fifth space after zero.",
        "Facilitator: give a large reference strip with eight equal bays in one unit. Present route models of eight fifths, four eighths, and five eighths, all starting at the same left edge and to the same unit scale. Name the goal as five moves along the reference strip. Let the learner compare the routes and select.",
      ),
    },
    // Rectangle area as rows of unit squares.
    {
      id: "math-3-area-instruct",
      title: "Multiply to count unit squares",
      skillId: AREA, type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "A unit square is one unit along each side. The rectangle is five units across and three units high. It contains three rows with five unit squares in each row. Multiply 3 × 5 to find its area: 15 square units.",
      assetRefs: ["area-grid-five-by-three"],
      tags: ["context:tile-grid", "representation:pictorial"],
      adaptations: access(
        "Trace the five squares across one row. Count the three rows. Put those numbers into a multiplication fact for area.",
        "Five squares across. Three rows. Fifteen squares cover the inside.",
        "Trace a row and then the left edge. Follow as the facilitator matches these counts to the two factors.",
        "Facilitator: use a one-piece board with five raised cells across and three down. Invite the learner to sweep along a row, then down the side. Count the cells inside together to connect side lengths to the full cover.",
      ),
    },
    {
      id: "math-3-area-guided",
      title: "Match the factors to the sides",
      skillId: AREA, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      prompt: "Use the five-by-three grid. Which expression counts all of the squares inside the rectangle?",
      choices: answers(["5 + 3", false], ["2 × (5 + 3)", false], ["5 × 3", true]),
      assetRefs: ["area-grid-five-by-three"],
      tags: ["context:tile-grid"],
      adaptations: access(
        "Touch one square in every column. Touch one square in every row. Which expression uses both counts to count the whole grid?",
        "Five in each row. Three rows. Choose the expression for the whole cover.",
        "Sweep the inside, then select the card that counts rows of squares instead of tracing the edge.",
        "Facilitator: place a large rectangular grid beside models for combining its side strips, tracing its full edge, and covering its inside. Let the learner explore the center and signal which model matches a full cover.",
      ),
    },
    {
      id: "math-3-area-independent",
      title: "Find area from the side lengths",
      skillId: AREA, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "A rectangle is 7 centimeters long and 4 centimeters wide. Which expression and unit describe its area?",
      choices: answers(["7 × 4 square centimeters", true], ["7 + 4 centimeters", false], ["2 × (7 + 4) centimeters", false]),
      assetRefs: ["area-outline-seven-by-four"],
      tags: ["context:tile-grid"],
      evidenceClaim: { demand: "recognition", note: "Selects a correct area expression and square unit from choices." },
      adaptations: access(
        "Read both side lengths. Choose the expression that counts square-centimeter tiles inside.",
        "Seven by four. Pick the expression for the inside cover.",
        "Use a blank rectangle labeled with the two side lengths. Select the card for the number of square-centimeter tiles it would hold.",
        "Facilitator: offer a raised seven-by-four rectangle with unit marks along its sides. Present tactile models for the full cover, two joined side strips, and all four edge strips, in that order. Ask which shows the area inside and record the learner's choice.",
      ),
    },
    {
      id: "math-3-area-check",
      title: "Show a rectangle's area",
      skillId: AREA, type: "draw", phase: "formative_check", difficulty: "core",
      prompt: "Draw a rectangle that is 6 units long and 2 units wide. Show enough of your work to explain its area, then label the area.",
      tags: ["context:tile-grid", "representation:pictorial"],
      rubric: rubric(
        ["dimensions", "Represent the six-by-two rectangle.", "Draws neither intended dimension or only outlines a line.", "Shows one intended dimension or a six-by-two outline without a countable grid or equation.", "Shows both dimensions with unit spacing or a matching equation."],
        ["area", "Determine the number of square units.", "Gives a side length, edge count, or unrelated count.", "Counts most of the inside or shows 12 without identifying square units.", "Identifies 12 square units or builds a complete cover of 12 unit squares."],
      ),
      adaptations: access(
        "Draw the outline first. Add rows or a matching multiplication equation, then label the area.",
        "Make a six-by-two rectangle. Cover the inside. Show the number of squares.",
        "Build the rectangle on a movable grid. Show the side lengths and the full cover without speaking.",
        "Facilitator: present a broad blank mat and large unit-square tiles. Show the two starting edge lengths using six and two marked spaces. Invite the learner to cover the inside. Record the placement pattern and whether the full inside is covered.",
        "manipulation",
      ),
    },
    {
      id: "math-3-area-reteach",
      title: "Area covers the inside",
      skillId: AREA, type: "narration", phase: "reteach", difficulty: "intro",
      prompt: "Adding two side lengths counts along those two sides. It leaves most of the inside uncounted. Cover each row of the grid. Five square units in each of three rows gives 15 square units of area.",
      assetRefs: ["area-grid-five-by-three"],
      tags: ["context:tile-grid"],
      adaptations: access(
        "Trace the edge first. Now sweep the inside, one row at a time. Notice which action covers every square.",
        "Edge is around. Area is inside. Sweep all three rows.",
        "Compare a strip on the outside edge with a cover for all the cells. Select the one that represents area.",
        "Facilitator: offer a large raised frame and a matching one-piece cover. Compare going around the frame with laying the cover inside. Invite the learner to signal or reach toward the model that covers the inside.",
      ),
    },
    {
      id: "math-3-area-transfer",
      title: "Plan the reading corner rug",
      skillId: AREA, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "A class is choosing a rectangular rug that is 8 feet long and 3 feet wide. A catalog lists the area that each rug covers. Which entry describes this rug?",
      choices: answers(["11 square feet", false], ["22 square feet", false], ["24 square feet", true]),
      tags: ["context:reading-corner"],
      adaptations: access(
        "Read the rug's two dimensions. Decide which catalog entry gives the floor space the rug covers.",
        "Eight feet by three feet. Choose how much floor the rug covers.",
        "Choose the area card that matches the interior of a rug with sides of eight and three feet.",
        "Facilitator: present a large textured rug outline with eight and three unit marks along adjoining sides. Let the learner sweep across the interior or direct a partner sweep. Present raised count models for 11, 22 and 24 in a fixed order, then record the selected total.",
      ),
    },
    {
      id: "math-3-area-summative",
      title: "Connect area and unit",
      skillId: AREA, type: "tap", phase: "summative", difficulty: "core",
      prompt: "A rectangular herb bed is 9 feet long and 4 feet wide. Choose the card that shows its area and the calculation that finds it.",
      choices: answers(["36 square feet; 9 × 4", true], ["36 feet; 9 × 4", false], ["26 square feet; 2 × (9 + 4)", false]),
      tags: ["context:garden-bed"],
      rubric: rubric(
        ["operation", "Use the product of the side lengths.", "Chooses the edge calculation or a different operation.", "Uses the side-length product with an error in interpretation.", "Identifies the product 9 × 4 = 36 for the interior cover."],
        ["unit", "Identify the counted unit as a square foot.", "Uses a length unit with no inside-cover evidence.", "Uses a square unit with an edge calculation.", "Selects square feet and connects the unit to the full inside cover."],
      ),
      adaptations: access(
        "Find the number of square tiles that could cover the rectangle. Then choose the card with both the calculation and the unit.",
        "Nine feet by four feet. Pick the card with the inside calculation and the square unit.",
        "Scan each card as a pair of a count and a unit. Choose the pair that measures the inside of the bed.",
        "Facilitator: offer the bed outline and three large choice models pairing a layout with either a unit-square piece or a one-unit length strip. Show a full cover with a square, the same cover with a strip, and an edge trace with a square. Let the learner compare and signal a pair.",
      ),
    },
    // Rounding using distances and the halfway point.
    {
      id: "math-3-round-instruct",
      title: "Choose the nearer ten",
      skillId: ROUNDING, type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "The tens on either side of 67 are 60 and 70. On the line, 65 is halfway between them. Sixty-seven is to the right of 65 and only 3 away from 70, so 67 rounds to 70. At exactly halfway, use the greater ten.",
      assetRefs: ["rounding-sixty-to-seventy"],
      tags: ["context:number-line", "representation:pictorial"],
      adaptations: access(
        "Find the two tens. Find halfway. Compare where 67 sits to that halfway mark.",
        "Sixty to seventy. Sixty-five is halfway. Sixty-seven is closer to seventy.",
        "Trace from the 67 marker to both endpoints. Show the shorter route.",
        "Facilitator: use a broad raised track with endpoint textures and a bump at the middle. Place the marker at 67. Let the learner compare both paths by moving a slider or indicating which path to trace. Name the nearer endpoint.",
      ),
    },
    {
      id: "math-3-round-guided",
      title: "Start with the neighboring hundreds",
      skillId: ROUNDING, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      prompt: "On a new number line, 372 is between 300 and 400. Halfway is 350. Use the same strategy as the tens example. What is 372 rounded to the nearest hundred?",
      choices: answers(["300", false], ["400", true], ["370", false]),
      assetRefs: ["rounding-sixty-to-seventy"],
      tags: ["context:number-line"],
      adaptations: access(
        "Use the picture to remember what halfway means. On a new line, find 372's side of 350. Choose the nearer hundred.",
        "Three hundred to four hundred. Halfway is 350. Choose the hundred nearer 372.",
        "On the new track labeled 300, 350 and 400, locate 372. Select the nearer endpoint card.",
        "Facilitator: show the raised 300-to-400 track with a movable marker at 372 and a textured halfway bump. Let the learner compare distances to both ends. Scan the two endpoint cards and a separate interior marker for 370.",
      ),
    },
    {
      id: "math-3-round-independent",
      title: "Round in two ways",
      skillId: ROUNDING, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "What is 245 rounded to the nearest ten and to the nearest hundred?",
      choices: answers(["240 and 200", false], ["250 and 200", true], ["250 and 300", false]),
      tags: ["context:number-line"],
      evidenceClaim: { demand: "recognition", note: "Selects the correct paired rounded values without supplying a drawn strategy." },
      adaptations: access(
        "Work with tens first. Then start again using hundreds. Pick the pair in that order.",
        "Round 245 to a ten. Then round 245 to a hundred. Pick the pair.",
        "Use two blank tracks labeled 'tens' and 'hundreds'. Mark the neighboring multiples and choose the card for both rounded values.",
        "Facilitator: offer two separate tactile tracks, one with end labels 240 and 250, one with 200 and 300. Place a marker for 245 at its true position on each. Let the learner compare endpoints on each track, then scan the three displayed endpoint pairs in order. Record one selected pair without modeling the answer.",
      ),
    },
    {
      id: "math-3-round-check",
      title: "Check the halfway case",
      skillId: ROUNDING, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "What is 650 rounded to the nearest hundred?",
      choices: answers(["600", false], ["650", false], ["700", true]),
      tags: ["context:number-line"],
      adaptations: access(
        "Identify the two closest hundreds. Check where 650 is between them before choosing.",
        "Six hundred fifty. Pick the nearest hundred using the halfway rule.",
        "Place 650 on a track from 600 to 700, then select its rounded hundred.",
        "Facilitator: place a textured marker exactly halfway along a raised track from 600 to 700. Let the learner explore both distances. Use the learner's agreed selection signal as you offer the lower endpoint, the middle marker and the higher endpoint.",
      ),
    },
    {
      id: "math-3-round-reteach",
      title: "Halfway depends on the place",
      skillId: ROUNDING, type: "narration", phase: "reteach", difficulty: "intro",
      prompt: "For tens, the neighbors of 67 are 60 and 70, with 65 halfway. For hundreds, the neighbors of 670 are 600 and 700, with 650 halfway. First choose tens or hundreds. Then compare with the halfway point on that line.",
      assetRefs: ["rounding-sixty-to-seventy"],
      tags: ["context:number-line"],
      adaptations: access(
        "Say or show which place you are using. Find the two numbers at the ends of that line. Find its middle.",
        "Tens line: 60 to 70. Hundreds line: 600 to 700. Check the middle of the line you use.",
        "Select the line for the place value you are using. Follow the interval from the middle mark to the closer end.",
        "Facilitator: offer two raised tracks with the same midpoint feature. One represents 60 to 70 and one represents 600 to 700. Name one scale at a time. Let the learner locate the halfway bump and indicate which end is closer to its marker.",
      ),
    },
    {
      id: "math-3-round-transfer",
      title: "Write an estimate for a school poster",
      skillId: ROUNDING, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "A school collected 438 books for a book swap. Its poster uses the nearest hundred. Which estimate belongs on the poster?",
      choices: answers(["About 440 books", false], ["About 400 books", true], ["About 500 books", false]),
      tags: ["context:school-book-swap"],
      adaptations: access(
        "The poster asks for hundreds. Find the closest hundred to 438 and select the estimate.",
        "Four hundred thirty-eight books. Choose the estimate in hundreds.",
        "Read the book total on the poster card. Select the closest estimate that is a multiple of one hundred.",
        "Facilitator: offer a wide raised track for the total and tactile choices for 440, 400 and 500. Locate 438 on the scale without pointing to an answer. Let the learner compare distances and indicate a choice; keep the hundreds instruction visible or spoken.",
      ),
    },
    {
      id: "math-3-round-summative",
      title: "Select the estimate and justify it",
      skillId: ROUNDING, type: "tap", phase: "summative", difficulty: "core",
      prompt: "Which card correctly rounds 286 to the nearest ten and explains the choice?",
      choices: answers(
        ["280, because 286 is before the halfway point.", false],
        ["300, because 286 is nearer 300 than 200.", false],
        ["290, because 286 is past the halfway point of 285.", true],
      ),
      tags: ["context:number-line"],
      rubric: rubric(
        ["rounded-value", "Round 286 to the nearest ten.", "Chooses a number that is not an adjacent ten.", "Chooses the lower adjacent ten.", "Chooses 290 as the nearest ten."],
        ["distance", "Use the correct halfway point or distances.", "Compares hundreds or no distances.", "Uses the adjacent tens but places 286 on the wrong side of the midpoint.", "Uses 285 as halfway or shows that 286 is 4 away from 290 and 6 away from 280."],
      ),
      adaptations: access(
        "Choose the card with a nearby ten and a reason that fits its position on the line.",
        "Nearest ten for 286. Pick a ten and a reason that go together.",
        "Scan each card's endpoint and distance reason together. Select the card that matches the position of 286 on the tens track.",
        "Facilitator: present large tactile diagrams for the three cards. One places the marker before the middle of the tens track, one uses a hundreds track, and one shows it past the middle on the tens track. Supply a reference tens track and let the learner compare it with the cards before signaling a choice.",
      ),
    },
  ],
};

// This seal binds content for structural validation. Approval is recorded in the PR.
export const math3Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [FACTS, FRACTIONS, AREA, ROUNDING],
  releaseNotes: "Grade 3 teaching sequences for multiplication and division facts, fractions on the number line, rectangle area, and rounding. AI-authored candidate for curriculum owner review.",
});
