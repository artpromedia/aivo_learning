/**
 * Nova Grade 4 candidate pack. Five objective-specific lesson sequences cover
 * the standard algorithm, multistep problems, fraction equivalence and order,
 * and protractor measurement and construction. Each has its own teaching,
 * practice, feedback, transfer, and evidence prompts.
 *
 * The seal binds bytes for CI. The curriculum owner's approval on the lesson
 * PR is the review of record for this AI-authored content.
 */
import type { Activity, ContentPack, RubricCriterion } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const NBT = "ccss-math.4.NBT.B.4";
const OA = "ccss-math.4.OA.A.3";
const EQUIVALENCE = "ccss-math.4.NF.A.1";
const COMPARISON = "ccss-math.4.NF.A.2";
const ANGLES = "ccss-math.4.MD.C.6";

const PLACE_CHART = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 380 125'><rect x='10' y='8' width='360' height='105' fill='#edf4fc' stroke='#17365a'/><path d='M82 8v105m72-105v105m72-105v105m72-105v105M10 39h360m-360 24h360m-360 24h360' fill='none' stroke='#17365a'/><g font-size='11' font-family='sans-serif' fill='#17365a' text-anchor='middle'><text x='46' y='21'>Ten<tspan x='46' dy='12'>thousands</tspan></text><text x='118' y='29'>Thousands</text><text x='190' y='29'>Hundreds</text><text x='262' y='29'>Tens</text><text x='334' y='29'>Ones</text></g></svg>`;
const TWO_STEPS = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 350 100'><g stroke='#17365a' stroke-width='2' fill='#edf4fc'><rect x='8' y='20' width='145' height='68' rx='8'/><rect x='197' y='20' width='145' height='68' rx='8'/></g><path d='M159 54h30l-8-7m8 7-8 7' fill='none' stroke='#17365a' stroke-width='2'/><g font-size='13' font-family='sans-serif' fill='#17365a' text-anchor='middle'><text x='80' y='43'>1. Find the subtotal</text><text x='270' y='43'>2. Use the subtotal</text></g><path d='M30 69h100m88 0h102' stroke='#17365a'/></svg>`;
const SAME_AREA = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 100'><g fill='#a6cae8'><rect x='40' y='12' width='180' height='25'/><rect x='40' y='60' width='180' height='25'/></g><g fill='none' stroke='#17365a' stroke-width='2'><rect x='40' y='12' width='240' height='25'/><rect x='40' y='60' width='240' height='25'/><path d='M100 12v25m60-25v25m60-25v25M60 60v25m20-25v25m20-25v25m20-25v25m20-25v25m20-25v25m20-25v25m20-25v25m20-25v25m20-25v25m20-25v25'/></g></svg>`;
const BENCHMARK_STRIPS = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 126'><g fill='#a6cae8'><rect x='40' y='15' width='180' height='25'/><rect x='40' y='76' width='150' height='25'/></g><g fill='none' stroke='#17365a' stroke-width='2'><rect x='40' y='15' width='240' height='25'/><rect x='40' y='76' width='240' height='25'/><path d='M100 15v25m60-25v25m60-25v25M70 76v25m30-25v25m30-25v25m30-25v25m30-25v25m30-25v25m30-25v25'/><path d='M160 41v33' stroke-dasharray='3 3'/></g><text x='160' y='63' text-anchor='middle' font-size='12' font-family='sans-serif' fill='#17365a'>1/2</text></svg>`;

/** A two-scale protractor drawn to the degree. The numbered arc starts at
 * zero on the right, while the inner scale starts at zero on the left. */
function protractor(rayDegrees: number, baseline: "left" | "right"): string {
  function point(radius: number, degrees: number): string {
    const radians = (degrees * Math.PI) / 180;
    const x = (175 + radius * Math.cos(radians)).toFixed(2);
    const y = (157 - radius * Math.sin(radians)).toFixed(2);
    return `${x},${y}`;
  }
  const marks: string[] = [];
  for (let degrees = 0; degrees <= 180; degrees += 5) {
    const labeled = degrees % 10 === 0;
    marks.push(`<path d='M${point(145, degrees)} L${point(labeled ? 126 : 138, degrees)}' stroke='#17365a'/>`);
    if (labeled) {
      for (const [radius, label] of [[117, degrees], [101, 180 - degrees]] as const) {
        const [x, y] = point(radius, degrees).split(",");
        const dy = degrees === 0 || degrees === 180 ? -5 : 3;
        marks.push(`<text x='${x}' y='${y}' dy='${dy}' paint-order='stroke' stroke='#edf4fc' stroke-width='1.5'>${label}</text>`);
      }
    }
  }
  const baselineAngle = baseline === "right" ? 0 : 180;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 350 178'><path d='M30 157 A145 145 0 0 1 320 157 Z' fill='#edf4fc' stroke='#17365a'/><path d='M${point(146, baselineAngle)} L175 157 L${point(145, rayDegrees)}' stroke='#842329' stroke-width='3' fill='none'/><g font-size='8' font-family='sans-serif' fill='#17365a' text-anchor='middle'>${marks.join("")}</g><circle cx='175' cy='157' r='3' fill='#842329'/></svg>`;
}

function accessible(
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
): NonNullable<Activity["adaptations"]> {
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: supported,
        responseMode: "selection",
        supports: ["Reveal one instruction at a time", "Offer the visual before reading the options"],
      },
      LOW_VERBAL: {
        prompt: lowVerbal,
        responseMode: "selection",
        supports: ["Short action cues with optional number words", "Leave the quantities visible"],
      },
      NON_VERBAL: {
        prompt: nonVerbal,
        responseMode: "selection",
        supports: ["Present choices visually or scan the same choices with a partner", "Pause for gaze or pointing"],
      },
      PRE_SYMBOLIC: {
        prompt: `Facilitator: ${preSymbolic} Allow a gaze, reach, or switch signal. Record the learner's choice before giving feedback.`,
        responseMode: "selection",
        supports: ["Use full-size tactile models or paper mats", "Scan choices without guiding the learner's hand"],
      },
    },
  };
}

function choice(id: string, label: string, correct = false) {
  return { id, label, correct };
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

const draft: Omit<ContentPack, "review"> = {
  id: "math-4-fall-2026",
  title: "Math — Grade 4 — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "4",
  skillGraphRefs: ["ccss-math-1-8", "k12w1-math-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-06T00:00:00Z",
  defaultAdaptations: { extraThinkingTimeMs: 7000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Work with grade-level numbers and models. Compare plausible solutions, trace the calculation, or construct an angle with a protractor.",
      supports: ["Place-value and two-step recording mats", "Equal-length fraction strips and double-scale protractors"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Present the same numbers and goals in short steps, leaving each calculation or comparison visible for the next step.",
      supports: ["One calculation row at a time", "Visible same-whole and zero-scale checks"],
      responseModes: ["selection", "pointing"],
    },
    LOW_VERBAL: {
      description: "Use brief action cues and offer choices representing the learner's work. Number words are optional.",
      supports: ["Read-aloud number and operation cues", "Choices visible during response"],
      responseModes: ["selection", "pointing"],
    },
    NON_VERBAL: {
      description: "Show the operation through place cards, fraction models, or ray diagrams and accept the learner's selection without speech.",
      supports: ["Large, separated choice targets", "Partner-assisted scanning and optional eye gaze"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator uses full-size models of the same Grade 4 relationship. Observe which modeled action the learner directs and record the access support used.",
      supports: ["Paper place mats and hinged full-size rays", "Tactile strip partitions and partner-assisted scanning"],
      responseModes: ["selection", "eye_gaze", "gesture"],
    },
  },
  assets: [
    { id: "place-chart", kind: "inline_svg", src: PLACE_CHART, alt: "Empty recording chart with columns for ten thousands, thousands, hundreds, tens, and ones." },
    { id: "two-steps", kind: "inline_svg", src: TWO_STEPS, alt: "Two writing boxes. An arrow carries the subtotal from the first step into the second step." },
    { id: "same-area", kind: "inline_svg", src: SAME_AREA, alt: "Two equal rectangles with shading ending at the same spot. The upper rectangle shows three shaded fourths. The lower shows nine shaded twelfths." },
    { id: "benchmark-strips", kind: "inline_svg", src: BENCHMARK_STRIPS, alt: "Two equal strips begin and end together. The top shows three fourths; the bottom shows five eighths. A dashed line joins their halfway marks." },
    { id: "right-protractor", kind: "inline_svg", src: protractor(65, "right"), alt: "A protractor centered at the vertex, with the first ray along the right-hand zero and the second midway between 60 and 70 on the outer scale." },
    { id: "left-protractor", kind: "inline_svg", src: protractor(60, "left"), alt: "A protractor centered at the vertex. The baseline ray points left. The second ray crosses a mark printed with 60 on the outer scale and 120 on the inner scale." },
  ],
  activities: [
    // Instruction: model a worked example for each objective.
    {
      id: "math-4-place-model",
      title: "Line up, trade, record",
      skillId: NBT, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["place-chart"],
      prompt: "Write 7,486 above 5,739 on the place chart. Start with the ones: 6 + 9 is 15 ones, so record 5 ones and carry 1 ten. Tens make 12 tens, so record 2 tens and carry 1 hundred. Hundreds make 12 hundreds, so record 2 hundreds and carry 1 thousand. Thousands make 13 thousands. The sum is 13,225.",
      adaptations: accessible(
        "Put one digit in each matching place. Add the ones first. Write 5 below and move the extra ten above the tens column. Repeat one column at a time until you read 13,225.",
        "Watch the columns. Ones: fifteen. Keep five. Carry one ten. Follow the next trade as it moves left.",
        "On the chart, trace the 1 that moves from the ones into the tens. Then locate the 5 that stays in the ones column.",
        "Place large digit cards on the chart. Model the first trade with a ten-frame and five leftover marks. Offer the tens and hundreds columns as destinations for the new ten; let the learner direct its placement before you continue.",
      ),
    },
    {
      id: "math-4-two-step-model",
      title: "Pass a subtotal to the next step",
      skillId: OA, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["two-steps"],
      prompt: "An event has 7 rows of 24 chairs. The front 18 seats are reserved. First find all the chairs: 7 × 24 = 168. Follow the arrow and use 168 in the next box: 168 − 18 = 150 seats open. Each number has a job. The subtotal counts all chairs, and the last answer counts open seats.",
      adaptations: accessible(
        "Read the rows sentence and put 7 × 24 in the first box. Put 168 beside it. Read the reserved seats sentence and carry 168 to the second box before subtracting 18.",
        "Rows first. Total: 168. Move 168 to box two. Take away 18.",
        "Follow the 168 card across the arrow. Select the total-chair card before the open-chair card.",
        "Show a seating sketch with seven marked rows and a reserved-seat overlay. Put large cards for all chairs and reserved chairs by the arrow. Let the learner choose which quantity moves from the first box to the second before you place the overlay.",
      ),
    },
    {
      id: "math-4-equivalence-model",
      title: "More pieces, same amount",
      skillId: EQUIVALENCE, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["same-area"],
      prompt: "The upper strip has 3 of 4 equal parts shaded. Split every fourth into three smaller parts, including the unshaded fourth. The lower strip now has 12 equal parts, with 9 shaded. Its shading ends in exactly the same place: 3/4 = 9/12.",
      adaptations: accessible(
        "Look at the upper strip and count four parts. Look below one fourth to see three smaller parts. Count the shaded smaller parts and then all the smaller parts. Neither end of the shading moved.",
        "Four parts, three filled. Split each part into three. Point to the unchanged shaded edge.",
        "Trace the shaded edge straight down to the second strip. Then trace across one fourth and its three matching pieces.",
        "Overlay a full-size clear sheet marking three equal pieces inside every fourth. Leave the shaded paper underneath in place. Let the learner select whether the shaded endpoint stayed or moved by directing you to the matching edge.",
      ),
    },
    {
      id: "math-4-compare-model",
      title: "Compare on the same whole",
      skillId: COMPARISON, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["benchmark-strips"],
      prompt: "These two strips have equal length. The top covers 3/4 and the bottom covers 5/8. The halfway mark helps us see that both exceed 1/2, but it does not settle which is larger. Split each fourth in two: 3/4 is 6/8. Six eighths extends farther than five eighths, so 3/4 > 5/8.",
      adaptations: accessible(
        "Check that the endpoints match. Find the halfway mark. Both colors cross it. Rename three fourths as six eighths, then compare six and five equal pieces.",
        "Same length. Both past half. Six eighths. Five eighths. Show the longer shading.",
        "Trace both endpoints to check the same whole. Then select the strip whose shading ends farther right.",
        "Lay two equal paper strips side by side. Add folds to turn the top fourths into eighths. Give time to explore both shaded edges, then invite the learner to indicate the one farther from the shared start.",
      ),
    },
    {
      id: "math-4-angle-model",
      title: "Find the zero before reading",
      skillId: ANGLES, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["right-protractor"],
      prompt: "Put the protractor center on the vertex and its straight edge along the starting ray. This ray points right, so follow the scale whose zero is on the right. The other ray is halfway from 60° to 70°, at 65°. To draw 65°, begin with a ray and vertex, make a dot at that same tick, then use the edge to join the vertex and dot.",
      adaptations: accessible(
        "Locate the shared endpoint. Match the center to it. Find the right-hand zero. Follow that scale to the other ray. To draw, mark the same tick and join the mark to the vertex.",
        "Center at corner. Start at right zero. Read 65. Mark and join.",
        "Trace center, right-hand zero, and the diagonal crossing in that order. Show where you would place the dot for the same opening.",
        "Set a full-size paper protractor over two wide hinged rays. Model aligning the center, then invite the learner to indicate which end of the scale starts on the base ray before you trace up to the other ray.",
      ),
    },

    // Guided practice: a cue is provided, but the learner makes the decision.
    {
      id: "math-4-place-guided",
      title: "A subtraction across zeros",
      skillId: NBT, type: "multiple_choice", phase: "guided_practice", difficulty: "core",
      assetRefs: ["place-chart"],
      prompt: "For 6,002 − 1,785, the ones need a trade. The tens and hundreds are zero, so first rename one thousand as ten hundreds. Which is a correct renamed form of the top number immediately before subtracting?",
      choices: [
        choice("right", "5 thousands, 9 hundreds, 9 tens, 12 ones", true),
        choice("unchanged", "6 thousands, 0 hundreds, 0 tens, 2 ones"),
        choice("extra", "6 thousands, 9 hundreds, 9 tens, 12 ones"),
      ],
      adaptations: accessible(
        "Start with 6 thousands and 2 ones. Trade from the nearest nonzero place to the ones, through hundreds and tens. Select the form that still equals the top number.",
        "Trade from thousands to ones. Choose the row that keeps the same amount.",
        "Follow the trades across the chart. Select the row with enough ones and with one fewer thousand.",
        "Show each candidate on a wide place mat. Let the learner direct a trade from the first available nonzero column; then present the three final rows for a match.",
      ),
    },
    {
      id: "math-4-two-step-guided",
      title: "From cartons to the cart",
      skillId: OA, type: "multiple_choice", phase: "guided_practice", difficulty: "core",
      assetRefs: ["two-steps"],
      prompt: "A library puts 4 cartons of 28 books onto a cart. A volunteer takes 35 books off the cart to shelve them. We can find the starting number with 4 × 28 = 112. Which second step gives the number still on the cart?",
      choices: [
        choice("add", "112 + 35 = 147"),
        choice("subtract", "112 − 35 = 77", true),
        choice("partial", "35 − 28 = 7"),
      ],
      adaptations: accessible(
        "Put 112 in the first box. Read what happened to 35 books. Which choice uses 112 and makes the count go down?",
        "Start: 112. Books leave. Pick the next calculation.",
        "Trace the arrow from 112 to box two. Choose the line showing books coming off the cart.",
        "Slide a full-size group card onto the cart mat to represent all books. Lift a separate card marked 35 to represent the books leaving. Let the learner choose the action card that uses the starting count.",
      ),
    },
    {
      id: "math-4-equivalence-guided",
      title: "Split the unshaded part too",
      skillId: EQUIVALENCE, type: "multiple_choice", phase: "guided_practice", difficulty: "core",
      assetRefs: ["same-area"],
      prompt: "Use the strip picture to remember that every part is split. Now imagine 2 of 3 equal parts shaded. Split each third into four pieces. Which fraction will cover the same amount?",
      choices: [
        choice("shade-only", "8/3"),
        choice("no-shade-split", "2/12"),
        choice("both", "8/12", true),
      ],
      adaptations: accessible(
        "First find how many little pieces fit in the whole. Next find how many are under the shaded two thirds. Pick the fraction with both counts.",
        "Two thirds. Four pieces in each third. Choose shaded over all.",
        "Mark four smaller parts in each third on a strip. Then select the card that matches the shaded count and the total count.",
        "Use an equal-third mat with two textured thirds. Put a four-part overlay over each of the three sections, then invite the learner to match the resulting covered pieces and total pieces to a model.",
      ),
    },
    {
      id: "math-4-compare-guided",
      title: "Use a half as a landmark",
      skillId: COMPARISON, type: "multiple_choice", phase: "guided_practice", difficulty: "core",
      assetRefs: ["benchmark-strips"],
      prompt: "The dashed line in the example shows one half. Now compare 4/10 and 2/3 on equal wholes. Think about which falls below one half and which rises above it. Which comparison is true?",
      choices: [
        choice("less", "4/10 < 2/3", true),
        choice("greater", "4/10 > 2/3"),
        choice("same", "4/10 = 2/3"),
      ],
      adaptations: accessible(
        "Mark halfway on each equal whole. Compare 4/10 with 5/10. Compare 2/3 with the halfway mark. Select the relationship between the two fractions.",
        "Same whole. Half mark. Four tenths below or above? Two thirds below or above? Pick the comparison.",
        "Place the two fraction cards on opposite sides of the halfway landmark. Then choose the statement that matches their positions.",
        "Prepare equal-length strips showing four tenths and two thirds, with tactile halfway marks. Let the learner direct you to the strip whose shading passes its half mark before choosing the comparison.",
      ),
    },
    {
      id: "math-4-angle-guided",
      title: "Read from the left-hand zero",
      skillId: ANGLES, type: "multiple_choice", phase: "guided_practice", difficulty: "core",
      assetRefs: ["left-protractor"],
      prompt: "The base ray in the picture points left. The other ray passes through a tick labeled 60 and 120. Pick the reading from the scale whose zero meets the base ray.",
      choices: [
        choice("wrong-scale", "60°"),
        choice("right-scale", "120°", true),
        choice("baseline", "180°"),
      ],
      adaptations: accessible(
        "Touch the vertex, then the base ray on the left. Read the numbers starting with zero there. At the crossing, which number belongs to that scale?",
        "Base left. Find zero there. Follow that scale. Pick the reading.",
        "Start at the left ray and trace the scale from zero to the crossing. Choose the matching degree card.",
        "Use the left-pointing model on a full-size protractor. Offer one tracing strip for each scale. Let the learner indicate which scale starts on the ray, then choose the reading reached on that strip.",
      ),
    },

    // Independent practice: use fresh values without a worked solution.
    {
      id: "math-4-place-independent",
      title: "Add across five places",
      skillId: NBT, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["place-chart"],
      prompt: "Use the standard addition algorithm to find 28,467 + 4,958. Which result matches your work?",
      choices: [choice("no-carry", "32,315"), choice("misaligned", "78,047"), choice("sum", "33,425", true)],
      evidenceClaim: { demand: "recognition", note: "The selected total is visible. Inspect the calculation separately to verify the algorithm." },
      adaptations: accessible(
        "Use one column at a time. Keep the two rows visible until you choose the sum.",
        "Add 28,467 and 4,958 on the chart. Pick your total.",
        "Match the digits to their place columns. Show the total by selecting the matching number.",
        "Set out the two rows on the chart with large digit cards. Supply blank spaces for carried units and a result. Let the learner direct the placements or choose among candidate total rows without a worked model.",
      ),
    },
    {
      id: "math-4-two-step-independent",
      title: "Count the players left waiting",
      skillId: OA, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-steps"],
      prompt: "Six teams each bring 17 players to a sports center. The first round has room for 48 players. All other players wait. How many wait? Make your own two-step record before choosing.",
      choices: [choice("wait", "54 players", true), choice("all", "102 players"), choice("per-team", "31 players")],
      evidenceClaim: { demand: "recognition", note: "Choice gives the final count. A separate work sample can show the sequence of operations." },
      adaptations: accessible(
        "Keep the number of teams, players per team, and places in round one visible. Work out the count waiting, then choose.",
        "Six teams. Seventeen each. Forty-eight play first. Pick how many wait.",
        "Use the empty boxes for your first and second calculation. Then point to the count for the waiting group.",
        "Show six identical team cards, each labeled 17, and a separate first-round capacity card labeled 48. Offer a blank two-box mat and the three result cards. Let the learner direct placements or choose the waiting count without pointing out an operation.",
      ),
    },
    {
      id: "math-4-equivalence-independent",
      title: "Rename a fraction in twentieths",
      skillId: EQUIVALENCE, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "Partition a strip showing 3/5 into twentieths. Which new fraction keeps the shaded length unchanged?",
      choices: [choice("top-stays", "3/20"), choice("same-length", "12/20", true), choice("uneven", "15/20")],
      evidenceClaim: { demand: "recognition", note: "Choice identifies the equivalent fraction; a drawn partition can show why." },
      adaptations: accessible(
        "Start with a strip divided into fifths. Keep the strip the same length. Select the name that shows its unchanged shading in twentieths.",
        "Three fifths. Same shading. Name it in twentieths.",
        "Use an unmarked overlay to plan the new partitions. Choose the fraction for the area already shaded.",
        "Offer a full-size fifths strip with three shaded sections, an unmarked sheet of the same length, and three evenly partitioned twentieths options. Let the learner select the matching coverage. Do not line up the correct option for them.",
      ),
    },
    {
      id: "math-4-compare-independent",
      title: "Order two lengths",
      skillId: COMPARISON, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "Two identical-length hiking maps have sections marked. One section covers 7/12 of a map and the other covers 2/3. Choose the true comparison. Use the same whole for both fractions.",
      choices: [choice("more", "7/12 > 2/3"), choice("equal", "7/12 = 2/3"), choice("less", "7/12 < 2/3", true)],
      evidenceClaim: { demand: "recognition", note: "The learner selects the order. A model can separately show use of a common unit." },
      adaptations: accessible(
        "Keep both fractions in view and compare on two equal-length strips. Select the true statement.",
        "Seven twelfths, two thirds. Same whole. Pick which is greater.",
        "Match both starting points and both endpoints on equal blanks. Indicate the true relationship with a choice.",
        "Offer two blank full-size strips of equal length plus partition cards for twelfths and thirds. Allow independent use of the cards and then scan the three comparison models without aligning a solved pair.",
      ),
    },
    {
      id: "math-4-angle-independent",
      title: "Select the construction steps",
      skillId: ANGLES, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "You have drawn a starting ray that points right. Select the steps that construct an angle measuring 135° above that ray.",
      choices: [
        choice("correct", "Right zero, vertex center: mark 135° and join the mark to the vertex.", true),
        choice("origin", "Ray tip center: mark 135° from the tip."),
        choice("reversed", "Left zero, vertex center: mark 135° and join the mark to the vertex."),
      ],
      evidenceClaim: { demand: "recognition", note: "Selection shows recognition of a valid construction sequence; a drawing is needed for construction performance." },
      adaptations: accessible(
        "Look at the right-pointing ray. Choose the instructions that place the center, pick the scale, and join the second ray correctly.",
        "Base right. Build 135°. Choose the steps.",
        "Use the pictured order in each choice. Select the one that keeps the new ray joined to the same vertex.",
        "Start with a full-size ray on a mat. Show the three candidate sequences as center, scale, and mark actions without acting out their results. Let the learner direct which sequence to try.",
      ),
    },

    // Formative checks surface errors that the next activity addresses.
    {
      id: "math-4-place-check",
      title: "Spot a missed regroup",
      skillId: NBT, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["place-chart"],
      prompt: "A student recorded 8,104 for 3,647 + 4,567. Which line shows the correct total after recording every carry?",
      choices: [choice("student", "8,104"), choice("sum", "8,214", true), choice("extra", "8,314")],
      adaptations: accessible(
        "Review each column. Check whether a carry from the column on its right was included. Pick the corrected total.",
        "Check each carry. Pick the corrected sum.",
        "Mark the place where each carried digit belongs. Point to the total with every regroup included.",
        "Lay both rows on a full-size place chart. Offer large carried-unit cards and the three total rows. Let the learner direct where the carried units belong and then choose a total.",
      ),
    },
    {
      id: "math-4-two-step-check",
      title: "Repair the order",
      skillId: OA, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["two-steps"],
      prompt: "A print room has 5 reams of 90 sheets and uses 74 sheets for signs. An intern says to subtract 74 from one ream, then multiply by 5. Which sequence fits the story instead?",
      choices: [
        choice("repeated", "90 − 74 = 16, then 16 × 5 = 80"),
        choice("addition", "Add after grouping: 5 × 90 = 450; 450 + 74 = 524"),
        choice("sequence", "Subtract after grouping: 5 × 90 = 450; 450 − 74 = 376", true),
      ],
      adaptations: accessible(
        "Decide whether 74 is taken from every ream or from the total. Pick the line that matches when the paper is used.",
        "Five reams. Seventy-four sheets used once. Choose the sequence.",
        "Show whether the use card attaches to one ream or to the all-reams box. Select the matching line.",
        "Spread out five ream cards and one use card. Put an empty subtotal card beyond the reams. Let the learner direct where to place the single use card before selecting a sequence.",
      ),
    },
    {
      id: "math-4-equivalence-check",
      title: "Which claim keeps the same shading?",
      skillId: EQUIVALENCE, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "A strip has 5/6 shaded. Tap the pair in which both fractions preserve the shaded amount.",
      choices: [
        choice("both", "10/12 and 15/18", true),
        choice("bottom-only", "5/12 and 15/18"),
        choice("add-two", "7/8 and 10/12"),
      ],
      adaptations: accessible(
        "Test each fraction separately against five sixths. Select the pair with two matches.",
        "Five sixths. Tap the pair with two matches.",
        "Compare each candidate to one full-size sixths strip. Select the pair whose two lengths match it.",
        "Present the candidate strips in pairs. Invite the learner to indicate the pair whose shaded lengths both match the full-size reference.",
      ),
    },
    {
      id: "math-4-compare-check",
      title: "Check equal-sized wholes",
      skillId: COMPARISON, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "A student compares 3/8 with 2/5 using strips of different total lengths. Which statement describes a valid comparison?",
      choices: [
        choice("numerators", "3/8 is greater because three shaded pieces beat two."),
        choice("common-units", "On equal wholes, 3/8 = 15/40 and 2/5 = 16/40, so 3/8 < 2/5.", true),
        choice("assume-same", "The fractions are equal because both are less than half."),
      ],
      adaptations: accessible(
        "Check whether each argument uses the same whole and equal-size parts. Choose the argument that compares those parts correctly.",
        "Same whole first. Pick the valid comparison.",
        "Show which comparison uses one shared scale. Select its conclusion.",
        "Offer one pair of unequal strips and one pair of equal strips. Let the learner direct you to the pair that can represent a fair comparison, then choose the matching argument.",
      ),
    },
    {
      id: "math-4-angle-check",
      title: "Check what is aligned",
      skillId: ANGLES, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Before measuring an angle, where should the protractor center and zero line go? Tap the setup with both in the right place.",
      choices: [
        choice("correct", "Center at vertex; zero on the starting ray.", true),
        choice("tip", "Center at tip; zero on the starting ray."),
        choice("edge", "Center above ray; zero parallel to the starting ray."),
      ],
      adaptations: accessible(
        "Check the center first, then the zero line. Pick one setup that passes both checks.",
        "Check center and zero. Tap the right setup.",
        "Compare center and zero placement in each setup. Indicate the one that matches both parts of the angle.",
        "Use a large paper protractor and two wide rays. Demonstrate each candidate placement without labeling it as correct. Invite the learner to indicate the matching setup.",
      ),
    },

    // Reteach: show the reasoning behind a corrected approach.
    {
      id: "math-4-place-reteach",
      title: "Trade through empty places",
      skillId: NBT, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["place-chart"],
      prompt: "To solve 4,003 − 1,576, trade one thousand for ten hundreds. Trade one of those hundreds for ten tens, then one of those tens for ten ones. Write the top as 3 thousands, 9 hundreds, 9 tens, and 13 ones. Now subtract by place: 13 − 6, 9 − 7, 9 − 5, and 3 − 1. Read the columns left to right: 2,427.",
      adaptations: accessible(
        "Keep the thousand, hundred, and ten trades on separate rows. Only subtract after the ones column has enough.",
        "Trade a thousand. Trade a hundred. Trade a ten. Subtract in each column.",
        "Trace the trade arrows one at a time. At each move, indicate the column that gains ten units.",
        "Model each trade with large place cards and a tactile place mat. After the first trade, invite the learner to show the next receiving column before you perform the next exchange. Leave the previous amount visible.",
      ),
    },
    {
      id: "math-4-two-step-reteach",
      title: "Use the subtotal once",
      skillId: OA, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["two-steps"],
      prompt: "There are 3 trays with 45 tiles each. A crew uses 26 tiles total. Draw three trays in box one and record 3 × 45 = 135. Move the 135 to box two and remove 26 once, because 26 is the number used from all trays together. The result is 109 tiles.",
      adaptations: accessible(
        "Point to the phrase 'each' for the first box and 'total' for the second box. Follow 135 to the second box and subtract once.",
        "Each tray: 45. All trays: 135. Remove 26 once.",
        "Follow the total card to the second box. Place one used-tiles marker beside it.",
        "Show three large tray drawings and a single use card. Model moving a subtotal marker across the arrow. Let the learner direct the one use card to the box where it applies before you finish the example.",
      ),
    },
    {
      id: "math-4-equivalence-reteach",
      title: "Partition the entire whole",
      skillId: EQUIVALENCE, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["same-area"],
      prompt: "Someone renamed 3/4 as 9/4 after splitting only the shaded section. Compare the two equal-length bars. A denominator counts every equal part in the whole. Split the unshaded fourth into three parts too. The count of all parts is 12, so the new fraction is 9/12.",
      adaptations: accessible(
        "Find the unshaded fourth. Give it the same three-part partition as each shaded fourth. Count the pieces in the entire bar.",
        "Split every fourth, even the empty one. Count all twelve.",
        "Point to the unshaded fourth, then trace its three partitions on the lower strip.",
        "Give the learner a full-size strip and several equally spaced overlays. Model splitting a shaded fourth. Let the learner indicate where another identical overlay goes so the unshaded fourth is counted.",
      ),
    },
    {
      id: "math-4-compare-reteach",
      title: "A benchmark does not always settle it",
      skillId: COMPARISON, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["benchmark-strips"],
      prompt: "Both amounts in the picture exceed one half. If we stop at that benchmark, we still do not know which is greater. Split the top fourths in two so both strips use eighths. Now the top is 6/8 and the bottom is 5/8. The top goes one eighth farther.",
      adaptations: accessible(
        "Find the halfway mark on both strips. Both extend past it. Add one divider to each fourth and compare again using equal-size parts.",
        "Both past half. Use eighths. Six covers more than five.",
        "Follow the dashed halfway line. Show the extra eighth on the longer shaded strip after adding the common partitions.",
        "Start with two equal tactile strips showing different amounts past half. Model using the same partition on both. Let the learner indicate the section present on one shaded strip and absent on the other.",
      ),
    },
    {
      id: "math-4-angle-reteach",
      title: "Ignore the ray length",
      skillId: ANGLES, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["left-protractor"],
      prompt: "A longer drawn ray does not make the angle larger. The opening depends on the directions of the rays from the vertex. On this picture the opening is greater than a square corner, so 60° cannot be right. Start at the zero on the left and read 120°.",
      adaptations: accessible(
        "Compare the opening to a square corner. It is wider. Start reading at the left zero and check that the result is greater than 90°.",
        "Longer ray, same opening. Wider than a square corner. Use left zero.",
        "Lay a right-angle corner card inside the opening. Trace the scale from the base ray and compare its reading to the corner.",
        "Overlay a wide paper square corner on the left-pointing model. Replace one ray strip with a shorter one without changing its direction. Invite the learner to choose whether the opening stayed the same before you reread the protractor.",
      ),
    },

    // Transfer: apply the same relationship outside the worked example.
    {
      id: "math-4-place-transfer",
      title: "Reconcile a stadium count",
      skillId: NBT, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:stadium"],
      assetRefs: ["place-chart"],
      prompt: "A stadium has 15,004 seats. At a game, 8,569 seats are filled. Use the standard subtraction algorithm to calculate the number of empty seats and choose the matching total.",
      choices: [choice("wrong-trade", "6,545"), choice("empty", "6,435", true), choice("reverse-digits", "7,565")],
      evidenceClaim: { demand: "recognition", note: "Choice identifies the new-context result. The written record shows how it was obtained." },
      adaptations: accessible(
        "Label the two rows 'all seats' and 'filled seats.' Work one place at a time. Keep the choice for the empty-seat count.",
        "All seats: 15,004. Filled: 8,569. Find and choose empty seats.",
        "Use the two labeled rows for the counts. Select the result that belongs on the empty-seat row.",
        "Set out a stadium sketch and full-size cards for all seats and filled seats. Provide a blank subtraction chart and the candidate empty-seat counts. Let the learner direct digit placement and then choose.",
      ),
    },
    {
      id: "math-4-two-step-transfer",
      title: "Pack a donation in equal boxes",
      skillId: OA, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:donation"],
      prompt: "A supply drive collects 8 packs of 36 pencils. The organizers set 48 pencils aside for an art club. They share the rest equally among 6 classrooms. How many pencils does each classroom get? Make a calculation for each step before choosing.",
      choices: [choice("class", "40 pencils", true), choice("ignored-set-aside", "48 pencils"), choice("subtotal", "240 pencils")],
      evidenceClaim: { demand: "recognition", note: "The final choice does not by itself show the three-step calculation." },
      adaptations: accessible(
        "Make one line for the packs, a second for pencils set aside, and a third for the equal classroom shares. Choose the amount for one classroom.",
        "Eight packs of 36. Set aside 48. Six equal shares. Pick one share.",
        "Make a record with pack, club, and classroom symbols. Choose the number for one classroom.",
        "Lay out eight large pack cards, one club tray, and six classroom mats. Let the learner direct the order of actions with operation cards. Then scan the candidate counts for a single classroom.",
      ),
    },
    {
      id: "math-4-equivalence-transfer",
      title: "Adapt a park blueprint",
      skillId: EQUIVALENCE, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:park-blueprint"],
      prompt: "A park blueprint shades 4/7 of a rectangular plot for native plants. The revised grid divides each old section into three equal sections. Which fraction should the new blueprint report if the shaded footprint stays the same?",
      choices: [choice("changed-shade", "4/21"), choice("wrong-factor", "11/21"), choice("same-footprint", "12/21", true)],
      evidenceClaim: { demand: "recognition", note: "The choice identifies an equivalent footprint. An independent sketch would show how it was partitioned." },
      adaptations: accessible(
        "Keep the full plot and shade boundary fixed. Divide each old section by the same amount. Choose the fraction for the new grid.",
        "Four sevenths shaded. Three smaller parts per section. Pick the new label.",
        "Hold the plot outline fixed. Choose the new grid label that describes the original shaded footprint.",
        "Use an unchanged full-size plot mat with seven ridged sections and an overlay marked in twenty-firsts. Leave the overlay unaligned until the learner directs its position, then present the candidate labels or matching tactile grids.",
      ),
    },
    {
      id: "math-4-compare-transfer",
      title: "Choose the longer sound clip",
      skillId: COMPARISON, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:sound-editing"],
      prompt: "Two audio tracks have the same total duration. An editor keeps 5/6 of one track and 7/9 of the other. Which edit keeps more audio? Show the comparison using a shared time unit before choosing.",
      choices: [
        choice("eighteenths", "5/6 > 7/9 because 15/18 > 14/18.", true),
        choice("numerator", "5/6 < 7/9 because 5 is less than 7."),
        choice("both-most", "5/6 = 7/9 because both keep more than half."),
      ],
      evidenceClaim: { demand: "recognition", note: "The selected reasoning shows a choice between comparisons, rather than a generated common unit." },
      adaptations: accessible(
        "Use two equal time lines. Choose the argument that uses the same size time unit for both edits.",
        "Equal tracks. Five sixths and seven ninths. Choose the longer kept part with a reason.",
        "Show the two start and finish points on equal timelines. Select the argument using matching time units.",
        "Offer two equal-length tactile timelines and unaligned sixths, ninths, and eighteenths overlays. Let the learner direct placement of any overlay before scanning the three comparison choices.",
      ),
    },
    {
      id: "math-4-angle-transfer",
      title: "Set the museum display arm",
      skillId: ANGLES, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:museum-display"],
      prompt: "A museum display arm must open 110° from a starting ray pointing left. Choose the setup that gives the requested opening from the hinge.",
      choices: [
        choice("backwards", "Right zero, hinge center: follow the scale to 110°."),
        choice("aligned", "Left zero, hinge center: follow the scale to 110°.", true),
        choice("shifted", "Arm tip center: align the left-hand zero to the arm."),
      ],
      evidenceClaim: { demand: "recognition", note: "The response selects the setup for the new context. An actual arm placement is separate evidence." },
      adaptations: accessible(
        "Find the display hinge and the fixed ray. Check where zero starts before choosing the setup.",
        "Fixed arm left. Open 110°. Choose the setup.",
        "Match each pictured or read setup to the hinge and the starting ray. Select the one that constructs the requested opening.",
        "Set up two wide hinged display-arm strips on a full-size mat. Offer the three center-and-scale arrangements without setting the moving arm to the answer. Let the learner direct the arrangement and signal where the second ray should go.",
      ),
    },
    {
      id: "math-4-angle-construct",
      title: "Construct a 75-degree angle",
      skillId: ANGLES, type: "draw", phase: "independent_practice", difficulty: "core",
      prompt: "On paper or on a drawing surface, start with a horizontal ray pointing right. Use a protractor to construct a 75° angle above it. Mark the vertex and draw the second ray through your mark.",
      evidenceClaim: { demand: "independent_generation", note: "The drawing elicits angle construction with the protractor available as a tool." },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "Draw the first ray and keep the starting point visible. Use your protractor to make a mark for 75°. Then draw the second ray and label the vertex.",
            responseMode: "drawing",
            supports: ["A stable drawing surface and full-size protractor", "Present the three actions in sequence"],
          },
        },
      },
      rubric: { criteria: [
        criterion("vertex", "Construction shares a marked vertex.", "The rays do not share an endpoint.", "The rays meet, but the vertex is not identified.", "Both rays share the marked vertex."),
        criterion("measure", "Opening matches the target using the right-facing ray as zero.", "Opening is more than 5° from 75°.", "Opening is more than 2° but no more than 5° from 75°.", "Opening is within 2° of 75°."),
      ] },
    },

    // Summative prompts distinguish selected evidence from a generated work sample.
    {
      id: "math-4-place-summative",
      title: "Audit a subtraction record",
      skillId: NBT, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["place-chart"],
      prompt: "A service desk starts with 10,002 envelopes and sends out 6,478. Pick the work record that keeps the value of 10,002 through all trades and gives the correct number of envelopes left.",
      choices: [
        choice("invalid-trade", "Zero hundreds: 9 thousands, 0 hundreds, 9 tens, 12 ones; 3,524 left."),
        choice("complete", "Nine hundreds: 9 thousands, 9 hundreds, 9 tens, 12 ones; 3,524 left.", true),
        choice("invalid-result", "4,524 left: 9 thousands, 9 hundreds, 9 tens, 12 ones."),
      ],
      evidenceClaim: { demand: "recognition", note: "The response selects a work record. It does not by itself establish independent execution of the algorithm." },
      adaptations: accessible(
        "Check each record twice: compare the renamed top row to the starting amount, then verify the final subtraction. Choose one record.",
        "Check the trade row. Check the result. Pick the record.",
        "Use the empty place chart to review the trade row for each candidate. Then select the complete record.",
        "Present the three full-size work rows with the result card beneath each. Supply a blank chart and let the learner select the record that matches their check. Avoid marking any row as correct.",
      ),
      rubric: { criteria: [
        criterion("regroup", "Selected record preserves the starting amount.", "No record is selected.", "The selected record has usable tens and ones but loses nine hundreds.", "The selected record shows 9 thousands, 9 hundreds, 9 tens, and 12 ones."),
        criterion("result", "Selected record gives the remaining count.", "No remaining count is selected.", "The selected count is off by one thousand.", "The selected record gives 3,524."),
      ] },
    },
    {
      id: "math-4-two-step-summative",
      title: "Audit a festival inventory",
      skillId: OA, type: "multiple_choice", phase: "summative", difficulty: "core",
      tags: ["context:festival-stock"],
      prompt: "A festival stand has 9 bundles of 27 cups. A helper adds 36 loose cups. The stand sends 48 cups to another stall. Pick the work record that accounts for all three actions and gives the final number at this stand.",
      choices: [
        choice("omits-new", "243 → 195: 9 × 27 = 243; 243 − 48 = 195."),
        choice("wrong-use", "243 → 279 → 327: 9 × 27 = 243; 243 + 36 = 279; 279 + 48 = 327."),
        choice("complete", "243 → 279 → 231: 9 × 27 = 243; 243 + 36 = 279; 279 − 48 = 231.", true),
      ],
      evidenceClaim: { demand: "recognition", note: "The response identifies a valid sequence. Independently constructing that sequence requires a work sample." },
      adaptations: accessible(
        "Review the bundles, the delivery, and the cups sent out in order. Check that each record uses every change once.",
        "Bundles. Add loose cups. Send cups out. Pick the matching record.",
        "Arrange the bundle, delivery, and outflow symbols in story order. Select the work record that follows those symbols.",
        "Set out large cards for the three events in order and offer each candidate calculation strip. Let the learner direct how to line up the event cards and calculation strips before selecting.",
      ),
      rubric: { criteria: [
        criterion("sequence", "Selected record follows the inventory changes.", "The selection leaves out the loose cups, or no record is selected.", "The selection accounts for all changes but adds the outflow.", "The selection multiplies the bundles, adds the delivery, then subtracts the outflow."),
        criterion("total", "Selected record computes the count at this stand.", "No final count is selected.", "The selected count is consistent with a record that omits or reverses a change.", "The selected record gives 231 cups."),
      ] },
    },
    {
      id: "math-4-equivalence-summative",
      title: "Verify an equivalent model",
      skillId: EQUIVALENCE, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "A poster shows a rectangle with 5/8 shaded. Pick the revision that renames the fraction using twenty-four equal parts and preserves the amount of shading.",
      choices: [
        choice("correct", "Split all; keep shading. Make three pieces per eighth and label the shaded amount 15/24.", true),
        choice("numerator-stays", "Split all; shade 5. Label the five new shaded parts 5/24."),
        choice("partial-split", "Split shade only. Divide the shaded eighths into thirds and label the result 15/24."),
      ],
      evidenceClaim: { demand: "recognition", note: "This choice selects a partition explanation. It does not replace independently drawing the model." },
      adaptations: accessible(
        "Check the selected revision for two things: equal-size parts across the whole rectangle, and the same shading endpoint.",
        "Five eighths. Name it in twenty-fourths. Pick the model that keeps the shading.",
        "Use the top and bottom edges of the rectangle as fixed boundaries. Select the plan that keeps the filled area and makes equal parts.",
        "Use a full-size eighths mat and three separate model cards showing the three described plans. Keep their starting edges level. Let the learner compare the whole length, partition spacing, and shaded edge before selecting.",
      ),
      rubric: { criteria: [
        criterion("partition", "Selected plan partitions the full rectangle into twenty-four equal pieces.", "No plan or a shaded-only partition is selected.", "The plan partitions the whole but the learner does not identify the equal subdivisions when checked with the model.", "The selected plan makes three equal parts within each of the eight parts."),
        criterion("coverage", "Selected plan preserves the original shading.", "The plan shades only five of the new parts, or no plan is selected.", "The plan retains the original shaded span but does not establish a valid fraction of the whole.", "The plan gives 15 of 24 equal parts with the original shaded boundary."),
      ] },
    },
    {
      id: "math-4-compare-summative",
      title: "Judge two comparison records",
      skillId: COMPARISON, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "Two equal-length practice routes have marked portions of 3/5 and 5/8. Pick the record that compares the marked lengths using equal whole routes and an equal-sized unit.",
      choices: [
        choice("numerator", "5/8 is larger because 5 is greater than 3."),
        choice("common-units", "3/5 = 24/40 and 5/8 = 25/40, so 3/5 < 5/8.", true),
        choice("benchmark", "3/5 = 5/8 because both exceed one half."),
      ],
      evidenceClaim: { demand: "recognition", note: "The learner selects a comparison and rationale. This does not certify independent generation." },
      adaptations: accessible(
        "Check that each record uses equal wholes. Then check which one compares parts of the same size.",
        "Same-length routes. Compare three fifths and five eighths. Choose an argument.",
        "Use two equal route strips. Select the record where the marked parts are compared in the same unit.",
        "Lay out two full-size equal route strips. Provide loose overlays without placing them for the learner. Offer the three records in the same order as their model cards and let the learner direct the match.",
      ),
      rubric: { criteria: [
        criterion("unit", "Selected rationale compares in a shared unit.", "No rationale is selected.", "The rationale uses a numerator or benchmark without resolving the order in a common unit.", "The rationale compares 24 and 25 fortieths of equal wholes."),
        criterion("relation", "Selected record orders the two fractions correctly.", "No comparison is selected.", "The record is equal or reaches the correct order using a numerator-only argument.", "The record shows 3/5 < 5/8 using a valid common-unit argument."),
      ] },
    },
    {
      id: "math-4-angle-summative",
      title: "Check a student's protractor setup",
      skillId: ANGLES, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "A student's baseline points left. With the protractor centered on the vertex, the other ray meets the tick labeled 45° on the scale starting at the right zero and 135° on the scale starting at the left zero. Pick the correct measurement and the matching construction instructions.",
      choices: [
        choice("wrong-scale", "45°; copy by starting at the right-hand zero."),
        choice("wrong-center", "135° from ray tip: place the center at the tip of the baseline ray."),
        choice("correct", "135° from vertex: center there and mark 135° from the left-hand zero.", true),
      ],
      evidenceClaim: { demand: "recognition", note: "This selected record supports reading and procedure recognition. Use the draw activity to assess construction." },
      adaptations: accessible(
        "Identify which scale begins on the baseline. Then check where the protractor center belongs when the angle is copied.",
        "Baseline left. Pick the measurement and the way to copy it.",
        "Trace each proposed starting point and scale on a protractor model. Select the record that matches the given setup.",
        "Offer a large left-baseline model with the relevant scale markings visible and three candidate setup cards. Keep the hinge visible. Let the learner indicate the card for the measurement and setup before modeling a copy.",
      ),
      rubric: { criteria: [
        criterion("read", "Selected measure comes from the scale beginning at the baseline.", "No measurement is selected.", "The record uses 45° from the opposite scale.", "The selected record reads 135° from the left-hand zero."),
        criterion("copy", "Selected construction preserves the vertex and baseline.", "No construction is selected.", "The record uses either the opposite scale or the tip as the center.", "The record centers on the vertex and marks the target on the left-zero scale."),
      ] },
    },
  ],
};

export const math4Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: "2026-11-06T00:00:00Z",
  standards: [NBT, OA, EQUIVALENCE, COMPARISON, ANGLES],
  releaseNotes:
    "AI-authored candidate for curriculum-owner review. Five Grade 4 lessons cover multi-digit addition and subtraction, multistep word problems, fraction equivalence, comparison on equal wholes, and protractor measurement and construction.",
});
