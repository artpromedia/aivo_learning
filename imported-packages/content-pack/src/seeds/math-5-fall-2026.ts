/**
 * Nova Grade 5: four complete lesson loops with access variants for each.
 * The pull request records the curriculum review for this AI-authored pack.
 */
import type { Activity, ContentPack, RubricCriterion } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const decimal = "ccss-math.5.NBT.B.7";
const fraction = "ccss-math.5.NF.A.1";
const volume = "ccss-math.5.MD.C.5a";
const coordinate = "ccss-math.5.G.A.1";

const DECIMAL_GRID = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 150'>
  <defs><pattern id='decimal-cells' width='10' height='10' patternUnits='userSpaceOnUse'>
    <path d='M0 10V0H10' fill='none' stroke='#27364a' stroke-width='1'/></pattern></defs>
  <rect x='20' y='20' width='100' height='100' fill='#fff'/>
  <path d='M20 20h100v30H80v10H20Z' fill='#9bc5ef'/>
  <path d='M80 50h40v30H50v10H20V60h60Z' fill='#f4c58e'/>
  <rect x='20' y='20' width='100' height='100' fill='url(#decimal-cells)' stroke='#27364a'/>
  <g font-family='sans-serif' font-size='11' fill='#192c3d'>
    <text x='128' y='51'>36 blue cells</text><text x='128' y='75'>27 orange cells</text>
    <text x='20' y='137'>One cell is one hundredth.</text>
  </g></svg>`;

const DECIMAL_PRODUCT = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 150'>
  <defs><pattern id='product-cells' width='10' height='10' patternUnits='userSpaceOnUse'>
    <path d='M0 10V0H10' fill='none' stroke='#27364a' stroke-width='1'/></pattern></defs>
  <rect x='20' y='20' width='100' height='100' fill='#fff'/>
  <path d='M20 20h40v100H20Z' fill='#a9c9ee'/><path d='M20 20h100v30H20Z' fill='#f3ca99'/>
  <rect x='20' y='20' width='40' height='30' fill='#749a82'/>
  <rect x='20' y='20' width='100' height='100' fill='url(#product-cells)' stroke='#27364a'/>
  <g font-family='sans-serif' font-size='11' fill='#192c3d'>
    <text x='128' y='38'>4 columns across</text><text x='128' y='60'>3 rows down</text>
    <text x='128' y='82'>Green: both</text><text x='20' y='137'>One cell is one hundredth.</text>
  </g></svg>`;

const FRACTION_BARS = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 128'>
  <g stroke='#27364a' fill='#fff'>
    <rect x='60' y='15' width='240' height='22'/><rect x='60' y='52' width='240' height='22'/>
    <rect x='60' y='89' width='240' height='22'/>
  </g>
  <path d='M60 15h160v22H60Z' fill='#9bc5ef'/><path d='M60 89h60v22H60Z' fill='#f4c58e'/>
  <g fill='none' stroke='#27364a'>
    <path d='M60 15h240v22H60Zm80 0v22m80-22v22'/>
    <path d='M80 52v22m20-22v22m20-22v22m20-22v22m20-22v22m20-22v22m20-22v22m20-22v22m20-22v22m20-22v22m20-22v22'/>
    <path d='M60 89h240v22H60Zm60 0v22m60-22v22m60-22v22'/>
  </g>
  <g font-family='sans-serif' font-size='12' fill='#192c3d'>
    <text x='12' y='31'>Thirds</text><text x='6' y='68'>Twelfths</text><text x='6' y='105'>Fourths</text>
  </g></svg>`;

const VOLUME_LAYERS = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 286 116'>
  <g stroke='#27364a'>
    <rect x='14' y='26' width='96' height='72' fill='#a9c9ee'/>
    <rect x='166' y='26' width='96' height='72' fill='#f3ca99'/>
    <path d='M38 26v72m24-72v72m24-72v72m-72-48h96m-96 24h96m80-48v72m24-72v72m24-72v72m-72-48h96m-96 24h96' fill='none'/>
  </g>
  <g font-family='sans-serif' font-size='12' fill='#192c3d'>
    <text x='14' y='17'>Bottom layer</text><text x='166' y='17'>Top layer</text>
  </g></svg>`;

const COORDINATE_GRID = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 202 204'>
  <defs><pattern id='coordinate-cells' x='24' y='24' width='25' height='25' patternUnits='userSpaceOnUse'>
    <path d='M0 25V0H25' fill='none' stroke='#9aa7b4' stroke-width='1'/></pattern></defs>
  <rect x='24' y='24' width='150' height='150' fill='url(#coordinate-cells)' stroke='#9aa7b4'/>
  <path d='M24 15v159h160M20 21l4-6 4 6m150 149 6 4-6 4' fill='none' stroke='#27364a' stroke-width='2'/>
  <g font-family='sans-serif' font-size='11' fill='#192c3d' text-anchor='middle'>
    <text x='17' y='191'>0</text><text x='49' y='191'>1</text><text x='74' y='191'>2</text>
    <text x='99' y='191'>3</text><text x='124' y='191'>4</text><text x='149' y='191'>5</text><text x='174' y='191'>6</text>
    <text x='12' y='153'>1</text><text x='12' y='128'>2</text><text x='12' y='103'>3</text>
    <text x='12' y='78'>4</text><text x='12' y='53'>5</text><text x='12' y='28'>6</text>
    <text x='190' y='179'>x</text><text x='24' y='12'>y</text>
  </g></svg>`;

type AccessPrompts = {
  supported: string;
  lowVerbal: string;
  nonVerbal: string;
  preSymbolic: string;
};

/** All four adapted paths accept the pack's same choices through selection. */
function accessible(activity: Activity, prompts: AccessPrompts): Activity {
  return {
    ...activity,
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: {
          prompt: prompts.supported,
          responseMode: "selection",
          supports: ["one step at a time", "leave the mathematical model visible"],
        },
        LOW_VERBAL: {
          prompt: prompts.lowVerbal,
          responseMode: "selection",
          supports: ["short action cues", "selection without a spoken explanation"],
        },
        NON_VERBAL: {
          prompt: prompts.nonVerbal,
          responseMode: "selection",
          supports: ["pointing or partner-assisted scan", "allow a pause after each option"],
        },
        PRE_SYMBOLIC: {
          prompt: prompts.preSymbolic,
          responseMode: "selection",
          supports: [
            "large intact materials or a tactile board",
            "accept a deliberate reach, gaze, or partner-assisted confirmation",
          ],
        },
      },
    },
  };
}

function choices(...options: Array<[label: string, correct: boolean]>): Activity["choices"] {
  return options.map(([label, correct], index) => ({ id: `choice-${index + 1}`, label, correct }));
}

function criterion(
  id: string,
  description: string,
  secure: string,
  developing: string,
  emerging: string,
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
  id: "math-5-fall-2026",
  title: "Math — Grade 5 — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "5",
  skillGraphRefs: ["ccss-math-1-8", "k12w1-math-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-06T00:00:00Z",
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 6000 },
  levelAdaptations: {
    STANDARD: {
      description: "Use a diagram or recorded equation to track the mathematical steps, then choose a result or draw a model.",
      supports: ["labeled static models", "equations shown with their quantities"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Break the work into ordered actions and keep the reference model in view. Ask for the answer after the model is complete.",
      supports: ["chunked steps", "persistent reference models"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Present short action cues for building or reading a model. A selected result or model is enough to respond.",
      supports: ["brief action cues", "number and model choices"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Offer visual or tactile options in a stable order. Record pointing, gaze, or a confirmed choice without requiring speech.",
      supports: ["stable choice layout", "partner-assisted option scan"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Use large strips, overlays, cubes, and path boards to present the same quantities. Facilitate one action at a time and record intentional selections.",
      supports: ["facilitator script", "large intact objects and tactile layouts"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "decimal-sum-grid",
      kind: "inline_svg",
      src: DECIMAL_GRID,
      alt: "A hundred grid with 36 blue cells followed by 27 orange cells: six full rows and three cells in the seventh row are shaded altogether.",
    },
    {
      id: "decimal-product-grid",
      kind: "inline_svg",
      src: DECIMAL_PRODUCT,
      alt: "A hundred grid with four marked columns and three marked rows. The four-by-three green overlap contains 12 hundredth cells.",
    },
    {
      id: "fraction-alignment",
      kind: "inline_svg",
      src: FRACTION_BARS,
      alt: "Three equal-length bars divided into thirds, twelfths, and fourths. Two shaded thirds line up with eight twelfths. One shaded fourth lines up with three twelfths.",
    },
    {
      id: "prism-layers",
      kind: "inline_svg",
      src: VOLUME_LAYERS,
      alt: "Two separate prism layer diagrams. Each shows four columns and three rows of one-centimeter cube faces.",
    },
    {
      id: "coordinate-board",
      kind: "inline_svg",
      src: COORDINATE_GRID,
      alt: "A first-quadrant coordinate grid with an origin at the bottom left, x increasing right and y increasing up. Each axis is labeled zero through six. No points are plotted.",
    },
  ],
  activities: [
    // Decimal operations with hundredth models.
    accessible({
      id: "math-5-decimal-instruction",
      title: "Combine or overlap hundredths",
      skillId: decimal,
      type: "narration",
      phase: "instruction",
      difficulty: "intro",
      assetRefs: ["decimal-sum-grid", "decimal-product-grid"],
      prompt: "The square is one whole. In the first grid, combining 36 hundredths with 27 hundredths makes six full rows and three cells, or 0.63. In the second grid, 0.4 of the width and 0.3 of the height overlap in 12 hundredth cells. That overlap shows 0.4 × 0.3 = 0.12.",
    }, {
      supported: "Use the first grid. Count full rows, then loose cells. Read the sum as 0.63. Move to the second grid. Count only the cells that lie in both the marked rows and the marked columns. Read the product as 0.12.",
      lowVerbal: "First grid: find the two groups together. Six rows and three cells. Next grid: find the shared patch. Three rows of four cells.",
      nonVerbal: "Follow the edge around both colors in the first grid. Then point to the green overlap in the second grid. Compare the two marked areas without naming them aloud.",
      preSymbolic: "Facilitator: use a large raised hundred board. Show 36 cells and 27 cells touching end to end, then sweep the combined area. On a fresh board, lay a four-column overlay and a three-row overlay. Invite the learner to find the part covered twice. Wait for a deliberate reach or gaze before tracing the boundary.",
    }),
    accessible({
      id: "math-5-decimal-guided",
      title: "Trade ten hundredths for one tenth",
      skillId: decimal,
      type: "multiple_choice",
      phase: "guided_practice",
      difficulty: "intro",
      prompt: "Find 0.46 + 0.28. Combine the tenths, then the hundredths. There are 6 tenths and 14 hundredths before regrouping. Which decimal shows the total after the trade?",
      choices: choices(["0.64", false], ["0.74", true], ["0.614", false]),
    }, {
      supported: "Start with six tenth strips and 14 loose hundredth cells. Exchange ten cells for one strip. Count the strips and loose cells after that exchange, then choose the decimal.",
      lowVerbal: "Six strips, fourteen cells. Trade ten cells for one strip. Choose the total.",
      nonVerbal: "Make the exchange on a place-value mat, then select the decimal with the strip count first and the cell count second.",
      preSymbolic: "Facilitator: use a large board with six full rows and 14 loose cell spaces filled on a second board. Offer one full-row overlay next to a row of ten cells. Let the learner exchange the row of ten for the overlay, then scan the choices using equivalent strip-and-cell models. Do not point to the match.",
    }),
    accessible({
      id: "math-5-decimal-independent",
      title: "Subtract with a tenth trade",
      skillId: decimal,
      type: "multiple_choice",
      phase: "independent_practice",
      difficulty: "core",
      prompt: "Find 0.75 − 0.28. Use a place-value sketch or a hundred grid. Select the remainder.",
      choices: choices(["0.53", false], ["0.57", false], ["0.47", true]),
    }, {
      supported: "Start with seven tenths and five hundredths. Take away two tenths and eight hundredths. Decide whether to trade a tenth for hundredths before you choose.",
      lowVerbal: "Start at 0.75. Take away 0.28. Trade if needed. Select what remains.",
      nonVerbal: "Cover 75 cells on a hundred board. Mark 28 of those cells for removal. Match the cells still covered to a choice.",
      preSymbolic: "Facilitator: offer a large mat with seven tenth strips and five hundredth cells plus a reference showing two strips and eight cells. Let the learner exchange a strip for cells and remove the reference quantity. Show each answer as a tactile arrangement and wait for a selection.",
    }),
    accessible({
      id: "math-5-decimal-formative",
      title: "Read a decimal product",
      skillId: decimal,
      type: "tap",
      phase: "formative_check",
      difficulty: "core",
      assetRefs: ["decimal-product-grid"],
      prompt: "The reference picture shows four columns and three rows. Sketch a different overlap, six columns across and three rows down. Each cell is one hundredth. Tap the decimal for 0.6 × 0.3.",
      choices: choices(["1.8", false], ["0.18", true], ["0.09", false]),
    }, {
      supported: "Use the reference only as a pattern. Mark six columns on a fresh grid. Mark three rows. Count their overlap and convert the number of cells to hundredths.",
      lowVerbal: "New grid. Six across. Three down. Count shared cells. Tap the decimal.",
      nonVerbal: "Mark six columns and three rows on a copy of the grid. Select the number card matching the overlap, not the area covered by either mark alone.",
      preSymbolic: "Facilitator: on a clear raised grid, offer a six-column overlay and a three-row overlay. Let the learner place both from the corner and indicate the overlapping patch. Scan answer models with the same whole grid size and wait for the match.",
    }),
    accessible({
      id: "math-5-decimal-reteach",
      title: "Share eight tenths among four groups",
      skillId: decimal,
      type: "narration",
      phase: "reteach",
      difficulty: "intro",
      prompt: "Think of 0.8 as eight tenth strips, all the same size. Deal one strip at a time to four groups. After two rounds every group has two strips. Each share is two tenths, so 0.8 ÷ 4 = 0.2.",
    }, {
      supported: "Set out four trays and eight tenth strips. Put a strip in each tray, then repeat. Look at one tray. Its two strips represent 0.2 of the whole.",
      lowVerbal: "Eight strips. Four trays. Deal one round, then another. Two strips in each tray.",
      nonVerbal: "Move each strip to the next tray until none are left. Point to a pair in one tray to show one share.",
      preSymbolic: "Facilitator: place four large trays and eight wide strips in reach. Model one strip in the first tray and invite the learner to direct the remaining moves. Compare a finished tray with a whole-size board so the two strips remain tenths of the same whole.",
    }),
    accessible({
      id: "math-5-decimal-transfer",
      title: "Cut equal lengths of ribbon",
      skillId: decimal,
      type: "multiple_choice",
      phase: "transfer",
      difficulty: "stretch",
      tags: ["context:exhibit-ribbon"],
      prompt: "An exhibit team has 0.72 meter of ribbon and needs three equal pieces. A one-meter tape is divided into hundredths. What length should each piece be?",
      choices: choices(["0.21 meter", false], ["0.24 meter", true], ["0.36 meter", false]),
    }, {
      supported: "Represent 0.72 as 72 hundredths. Share them equally among three rows. What fraction of one meter does one row contain?",
      lowVerbal: "Share 72 hundredths into three equal rows. Choose one row's length.",
      nonVerbal: "Make three equal rows from 72 hundredth cells. Select the length matching one row and check that all cells have been used.",
      preSymbolic: "Facilitator: use a one-meter reference and a shorter strip marked in 72 equal centimeter spaces. Let the learner indicate where two dividers make three equal pieces. Offer answer strips at the same scale and record the selected match for one piece.",
    }),
    accessible({
      id: "math-5-decimal-summative",
      title: "Check a decimal subtraction record",
      skillId: decimal,
      type: "tap",
      phase: "summative",
      difficulty: "core",
      prompt: "A lab team starts with 0.52 liter and pours out 0.19 liter. Choose a record with a valid trade for 0.52 and the correct remainder. In the records, t means tenths and h means hundredths.",
      choices: choices(
        ["4t 12h → 0.43 L", false],
        ["4t 12h → 0.33 L", true],
        ["5t 12h → 0.33 L", false],
        ["5t 12h → 0.43 L", false],
      ),
      rubric: { criteria: [
        criterion("trade", "Preserve the starting quantity during regrouping.",
          "Chooses a record with four tenths and twelve hundredths.",
          "Builds a conserving trade on the mat but does not identify that trade in the record.",
          "Chooses an invalid trade with no conserving model or gives no trade evidence."),
        criterion("remainder", "Identify the difference to the hundredth.",
          "Chooses a record with a remainder of 0.33 liter.",
          "Shows a valid subtraction setup but the selected record has a different remainder.",
          "Chooses an incorrect remainder with no valid setup or gives no remainder evidence."),
      ] },
    }, {
      supported: "Compare the two ways to regroup 0.52. Work out the remainder. Select one record that matches both results.",
      lowVerbal: "0.52 minus 0.19. t means tenths. h means hundredths. Match the trade and remainder on one card.",
      nonVerbal: "Use a place-value mat for both steps. Point to the one card that matches your trade and your remainder.",
      preSymbolic: "Facilitator: use a hundred board for the starting and removed quantities. Show each record with the proposed trade on the left and the proposed remainder on the right, both at the same scale. Scan records one at a time and record the intentional selection.",
    }),

    // Add and subtract unlike fractions using equal wholes.
    accessible({
      id: "math-5-fraction-instruction",
      title: "Make the pieces the same size",
      skillId: fraction,
      type: "narration",
      phase: "instruction",
      difficulty: "intro",
      assetRefs: ["fraction-alignment"],
      prompt: "Each strip represents the same whole. Line up the two shaded thirds with the twelfths ruler: they cover eight twelfths. One shaded fourth covers three twelfths. Combining these equal-size pieces gives 8/12 + 3/12 = 11/12, so 2/3 + 1/4 = 11/12.",
    }, {
      supported: "Line up the thirds bar with the middle bar first. Count eight small pieces. Line up the fourths bar next. Count three more. Join the counts because the small pieces all have the same size.",
      lowVerbal: "Same whole. Two thirds: eight little pieces. One fourth: three little pieces. Together: eleven twelfths.",
      nonVerbal: "Point to the ends of the two shaded sections, then trace their matching distances on the twelfths strip. Show the combined distance with a marker.",
      preSymbolic: "Facilitator: align three large tactile strips of equal length, marked in thirds, twelfths, and fourths. Invite the learner to match a two-thirds piece to eight twelfths and a one-fourth piece to three twelfths. Join the matched lengths while keeping the whole strip in view.",
    }),
    accessible({
      id: "math-5-fraction-guided",
      title: "Join a half and a third",
      skillId: fraction,
      type: "multiple_choice",
      phase: "guided_practice",
      difficulty: "intro",
      prompt: "Find 1/2 + 1/3. On equal whole strips, one half covers three sixths and one third covers two sixths. Which fraction is the sum?",
      choices: choices(["2/5", false], ["4/6", false], ["5/6", true]),
    }, {
      supported: "Match the half to three sixths. Match the third to two sixths. Put the small pieces together and name their size as sixths.",
      lowVerbal: "Half: three sixths. Third: two sixths. Join. Pick the sum.",
      nonVerbal: "Align the two strips to a sixths ruler. Join the matched sections and select the fraction that measures their total length.",
      preSymbolic: "Facilitator: provide intact half and third strips and a large board with six raised spaces across the same whole. Let the learner lay the two pieces end to end, then compare that length with the three options shown as strips. Keep the starting edges aligned.",
    }),
    accessible({
      id: "math-5-fraction-independent",
      title: "Subtract using twelfths",
      skillId: fraction,
      type: "multiple_choice",
      phase: "independent_practice",
      difficulty: "core",
      assetRefs: ["fraction-alignment"],
      prompt: "Find 3/4 − 1/6. The middle strip gives you twelfths. Use it to sketch both amounts with the same denominator before selecting the difference.",
      choices: choices(["2/2", false], ["7/12", true], ["8/12", false]),
    }, {
      supported: "Start with three fourths on a full-length strip. Count that length in twelfths. Mark one sixth in twelfths and remove it. Select what remains.",
      lowVerbal: "Three fourths. Take away one sixth. Use the twelfths ruler. Pick the length left.",
      nonVerbal: "Mark three fourths with one slider and remove a section equal to one sixth. Point to the choice matching the remaining length.",
      preSymbolic: "Facilitator: offer equal whole strips marked in fourths, sixths and twelfths. Let the learner match the length of three fourths and cover a one-sixth length on that section. Scan the three remaining lengths as physical options.",
    }),
    accessible({
      id: "math-5-fraction-formative",
      title: "Name an equivalent sum",
      skillId: fraction,
      type: "tap",
      phase: "formative_check",
      difficulty: "core",
      prompt: "What is 1/3 + 1/6? Tap the equivalent answer in simplest form.",
      choices: choices(["1/2", true], ["2/9", false], ["1/3", false]),
    }, {
      supported: "Divide a whole into six equal parts. Mark a third, then extend the mark by a sixth. Which fraction in the choices matches the combined length?",
      lowVerbal: "One third plus one sixth. Combine on the same whole. Pick the simplest name.",
      nonVerbal: "Build the sum with equal strips. Line up each answer strip with the result and choose the exact match.",
      preSymbolic: "Facilitator: offer a third strip and a sixth strip, made to the same whole. Invite the learner to join them and select the comparison strip that ends at the same point. Scan the choices with aligned left edges.",
    }),
    accessible({
      id: "math-5-fraction-reteach",
      title: "Keep the whole fixed when subtracting",
      skillId: fraction,
      type: "narration",
      phase: "reteach",
      difficulty: "intro",
      assetRefs: ["fraction-alignment"],
      prompt: "Subtract 1/4 from 5/6. Extend the same-size whole into twelve equal steps. Each sixth covers two steps, so five sixths cover ten. A fourth covers three. Mark ten steps, remove three, and read the remaining seven steps as 7/12.",
    }, {
      supported: "Use the middle bar as a ruler. First mark five groups of two steps. Then cover three of those steps to take away a fourth. Count the visible steps.",
      lowVerbal: "Mark ten twelfths. Cover three. Seven stay visible.",
      nonVerbal: "Show ten steps with a marker and cover three with an overlay. Trace the remaining length on the twelfths strip.",
      preSymbolic: "Facilitator: on one long board, mark five sixths with a movable stop. Provide a fourth-length cover. Invite the learner to place it over the end of the marked section and feel the length still exposed. Compare it to seven twelfth spaces.",
    }),
    accessible({
      id: "math-5-fraction-transfer",
      title: "Combine poster strips",
      skillId: fraction,
      type: "multiple_choice",
      phase: "transfer",
      difficulty: "stretch",
      tags: ["context:poster-border"],
      prompt: "A display board needs a border. One piece of trim is 1 1/2 meters and the other is 3/4 meter. If the pieces meet end to end, what length of border can they cover?",
      choices: choices(["2 1/4 meters", true], ["1 4/6 meters", false], ["1 3/4 meters", false]),
    }, {
      supported: "Keep the full meter separate. Rewrite the half meter as fourths, join it with three fourths, then regroup enough fourths to make another whole meter. Choose the standard mixed-number form.",
      lowVerbal: "One whole and a half, plus three fourths. Trade four fourths for a whole. Pick the length in mixed-number form.",
      nonVerbal: "Use a fourths ruler to join the pieces. Show whole meters first and leftover fourths second, then choose the standard mixed-number card.",
      preSymbolic: "Facilitator: offer one whole strip, a half strip and a three-fourth strip. Let the learner put them end to end, then mark all complete whole strips and the piece that remains. Offer all three lengths as strips measured against the same whole, and let the learner choose the one matching the assembled length.",
    }),
    accessible({
      id: "math-5-fraction-summative",
      title: "Verify the material left on a roll",
      skillId: fraction,
      type: "tap",
      phase: "summative",
      difficulty: "core",
      prompt: "A 1 1/4-meter roll loses 2/3 meter. Choose the record that shows both a valid rewrite in twelfths and the remaining length.",
      choices: choices(
        ["15/12−8/12=7/24", false],
        ["13/12−6/12=7/12", false],
        ["15/12−8/12=7/12", true],
        ["13/12−6/12=7/24", false],
      ),
      rubric: { criteria: [
        criterion("rename", "Rewrite both lengths as equivalent twelfths.",
          "Chooses a record that represents the lengths as 15 and 8 twelfths.",
          "Builds one correct equivalent length, but the record does not show both.",
          "Shows neither equivalent length."),
        criterion("difference", "Preserve the common unit while finding the difference.",
          "Chooses a record with 7/12 meter remaining.",
          "Finds a difference of seven pieces but chooses an incorrect unit fraction.",
          "Shows neither the correct difference nor the right-sized pieces."),
      ] },
    }, {
      supported: "Rewrite both lengths in twelfths, then subtract. Select the one record that matches both your rewrite and the remaining length.",
      lowVerbal: "One and a fourth minus two thirds. Match the rewrite and the length left on one card.",
      nonVerbal: "Compare the rewritten amounts to the original strip lengths, and measure the remainder. Point to the one record matching both.",
      preSymbolic: "Facilitator: lay out the original lengths against large strips that share one whole. Show each answer record as a tactile rewrite beside its proposed remainder. Scan records one at a time and accept a reach, gaze or partner-confirmed selection.",
    }),

    // Pack rectangular prisms in complete layers of unit cubes.
    accessible({
      id: "math-5-volume-instruction",
      title: "Count every cube in a prism",
      skillId: volume,
      type: "narration",
      phase: "instruction",
      difficulty: "intro",
      assetRefs: ["prism-layers"],
      prompt: "Build a box that is 4 centimeters long, 3 centimeters wide and 2 centimeters high with 1-centimeter cubes. The layer diagrams show 4 × 3 cubes on each floor and two identical floors. Multiply the number in one layer by two: 12 × 2 = 24 cubic cm.",
    }, {
      supported: "Trace four cubes in one row, then trace all three rows. Count that first layer. Find the matching layer above it and count both layers together.",
      lowVerbal: "Four across. Three rows. Twelve cubes per layer. Two layers: 24 cubes.",
      nonVerbal: "Point to the rows that fill the bottom layer, then to the matching top layer. Use two markers to keep track of which layers have been counted.",
      preSymbolic: "Facilitator: use large foam cubes and a four-by-three tray. Let the learner direct where cubes fill the first layer, then compare the second matching layer. Sweep each layer once and match the combined count to a tray showing 24 equal cube spaces.",
    }),
    accessible({
      id: "math-5-volume-guided",
      title: "Work from one layer to three",
      skillId: volume,
      type: "multiple_choice",
      phase: "guided_practice",
      difficulty: "intro",
      prompt: "Pack a 3-by-2-by-3 box with unit cubes. A layer has 3 cubes in each of 2 rows. The box is 3 layers high. Which equation counts every cube exactly once?",
      choices: choices(["(3 × 2) + 3 = 9", false], ["(3 × 2) × 3 = 18", true], ["3 × 3 = 9", false]),
    }, {
      supported: "Build a layer with three in a row and two rows. Copy it twice. Choose the equation that repeats the first layer three times.",
      lowVerbal: "Three by two in each layer. Three layers. Choose the cube count equation.",
      nonVerbal: "Match the first layer to a 3-by-2 tray. Stack three copies. Choose the equation card matching the entire stack.",
      preSymbolic: "Facilitator: set out three large trays with six fitted cube spaces each. Let the learner fill one tray and match the other two layers. Represent each equation choice with a countable grouping and record the learner's match to the full three-layer stack.",
    }),
    accessible({
      id: "math-5-volume-independent",
      title: "Count a filled rectangular box",
      skillId: volume,
      type: "multiple_choice",
      phase: "independent_practice",
      difficulty: "core",
      prompt: "A box is filled with 1-centimeter cubes. There are 4 cubes along the length, 2 along the width, and 3 layers stacked. Sketch or build the layers, then choose the count with the right unit.",
      choices: choices(["14 cubic cm", false], ["24 cubic cm", true], ["24 square cm", false]),
    }, {
      supported: "Work out the cube count for the bottom layer. Repeat that layer for each level of the box. Choose the result measured in cubes.",
      lowVerbal: "Four long. Two wide. Three layers. Pick the number of unit cubes.",
      nonVerbal: "Mark each filled layer once. Choose the card that counts all the cubes and shows a cube as the unit.",
      preSymbolic: "Facilitator: give the learner three four-by-two trays and fitted large cubes. After the learner directs the packing, present count models with either cube spaces or flat square spaces to distinguish the unit. Let the learner choose one model.",
    }),
    accessible({
      id: "math-5-volume-formative",
      title: "Account for a hidden layer",
      skillId: volume,
      type: "tap",
      phase: "formative_check",
      difficulty: "core",
      prompt: "A closed model box has 3 rows of 3 unit cubes in its top layer. An identical layer fills the space below. Tap the number of cubes needed to fill the entire box.",
      choices: choices(["9 cubes", false], ["12 cubes", false], ["18 cubes", true]),
    }, {
      supported: "Count the top layer. Then draw a second layer that looks the same. Count both layers without recounting a layer twice.",
      lowVerbal: "Three rows of three. Two layers. Choose the total.",
      nonVerbal: "Lift the cover on the lower layer, pair its positions with the upper layer, and select the count for both layers.",
      preSymbolic: "Facilitator: put a large cover over one of two identical three-by-three cube trays. Let the learner direct removal of the cover and match the two full trays to a model of the total.",
    }),
    accessible({
      id: "math-5-volume-reteach",
      title: "Count the base, then count its copies",
      skillId: volume,
      type: "narration",
      phase: "reteach",
      difficulty: "intro",
      assetRefs: ["prism-layers"],
      prompt: "It is easy to stop at 12 because that is what one face shows. In the layer diagram, cover the top layer and count the bottom layer. Then uncover the top and count its 12 cubes separately. The base count measures one layer. Multiplying by two counts all 24 cubes inside.",
    }, {
      supported: "Cover the right diagram. Count the left diagram only. Uncover the right diagram and point to the new group of 12. Now combine the two counts.",
      lowVerbal: "One layer: 12. Other layer: 12 more. Whole box: 24.",
      nonVerbal: "Cover each layer after counting it, then move two layer counters together to mark the completed count.",
      preSymbolic: "Facilitator: put two physical trays beside the diagram. Give each tray a textured counter as the learner signals it has been counted. Join the two counters in a separate well to show two counted layers without double counting.",
    }),
    accessible({
      id: "math-5-volume-transfer",
      title: "Choose enough cubes for a display",
      skillId: volume,
      type: "multiple_choice",
      phase: "transfer",
      difficulty: "stretch",
      tags: ["context:exhibit-display"],
      prompt: "A library display is making a solid block from 1-inch cubes. Its base holds 5 cubes along the front and 3 cubes from front to back. It is 2 cubes high. How many cubes should the team set out so the block has no gaps?",
      choices: choices(["10 cubes", false], ["17 cubes", false], ["30 cubes", true]),
    }, {
      supported: "Draw the filled base first. Then draw the layer that sits above it. Choose the number of cubes needed for both.",
      lowVerbal: "Five across, three back, two layers. Choose how many cubes fill it.",
      nonVerbal: "Place a marker for each layer on a packing diagram. Match the required number of cubes to a supply card.",
      preSymbolic: "Facilitator: supply a five-by-three packing frame and a second frame that can stack above it. Let the learner direct one cube per space and compare the filled block to groups of cubes presented as the options. Do not fill a layer for the learner during this check.",
    }),
    accessible({
      id: "math-5-volume-summative",
      title: "Audit a box packing plan",
      skillId: volume,
      type: "tap",
      phase: "summative",
      difficulty: "core",
      prompt: "A model box is 4 inches long, 3 inches wide and 3 inches high. It is packed with 1-inch cubes. Choose a record with the correct layer plan and volume. The plan shows layers × cubes in each layer. Read in³ as cubic inches and in² as square inches.",
      choices: choices(
        ["3×7; 21 in³", false],
        ["3×12; 36 in²", false],
        ["3×7; 36 in³", false],
        ["3×12; 36 in³", true],
      ),
      rubric: { criteria: [
        criterion("layers", "Connect the base layer's cube count to its copies.",
          "Chooses a record with three layers of twelve cubes.",
          "Builds the filled base correctly but chooses a record with the wrong layer count.",
          "Chooses three layers of seven with no valid layer model or gives no evidence."),
        criterion("cubic-unit", "Choose a volume with the cubic unit.",
          "Chooses a record with a volume of 36 cubic inches.",
          "Chooses a record with the correct count but square rather than cubic units.",
          "Shows neither the correct count nor the correct cubic unit together."),
      ] },
    }, {
      supported: "Find the base count, then repeat it through the height. Select the record matching both the layer plan and the volume.",
      lowVerbal: "Four by three, three layers. Match the layer plan and volume. in³ is cubic inches, in² is square inches.",
      nonVerbal: "Compare the layer arrangements and the units. Point to one card that matches both the arrangement and the volume.",
      preSymbolic: "Facilitator: present a four-by-three base tray and room for three levels. Offer each record with a layer arrangement on the left and a volume model on the right. Use cube and square-face markers to distinguish units. Record one intentional choice.",
    }),

    // Read and plot ordered pairs in the first quadrant.
    accessible({
      id: "math-5-coordinate-instruction",
      title: "From the origin, across then up",
      skillId: coordinate,
      type: "narration",
      phase: "instruction",
      difficulty: "intro",
      assetRefs: ["coordinate-board"],
      prompt: "The two number lines meet at the origin, (0, 0). The first number in an ordered pair tells how far to move along x, the horizontal axis. The second tells how far to move up along y. For (4, 2), move four units right from the origin, then two units up. Mark the intersection.",
    }, {
      supported: "Touch zero first. Trace the horizontal line to 4 and stop. Move up two grid intervals, keeping the same x position, and mark the intersection.",
      lowVerbal: "Start at zero. Four right. Two up. Mark the crossing.",
      nonVerbal: "Trace the route in two passes. Point to the horizontal stop first, then place a marker at the final crossing.",
      preSymbolic: "Facilitator: use a raised grid with a textured origin and a wide marker. Offer a four-unit strip and a two-unit strip. Model setting the long strip along the bottom. Invite the learner to direct the short strip upward from its end, and confirm the endpoint by reach or gaze.",
    }),
    accessible({
      id: "math-5-coordinate-guided",
      title: "Read an ordered pair from two moves",
      skillId: coordinate,
      type: "multiple_choice",
      phase: "guided_practice",
      difficulty: "intro",
      assetRefs: ["coordinate-board"],
      prompt: "Trace a route starting at the origin: two units right and five units up. The horizontal distance is written first. Which ordered pair names the ending point?",
      choices: choices(["(5, 2)", false], ["(2, 5)", true], ["(2, 3)", false]),
    }, {
      supported: "Point to the horizontal stop before moving up. Name that distance first. Then name the upward distance. Choose the matching ordered pair.",
      lowVerbal: "Two right. Five up. Pick the pair in that order.",
      nonVerbal: "Trace two grid steps right and five up. Compare the three route cards to the two moves and select the card matching the route.",
      preSymbolic: "Facilitator: put two large raised route strips at the origin, one two spaces long and one five spaces long. Ask the learner to direct across first, up second. Offer tactile routes matching the three answer cards and wait for the route match.",
    }),
    accessible({
      id: "math-5-coordinate-independent",
      title: "Plot a point from the pair",
      skillId: coordinate,
      type: "multiple_choice",
      phase: "independent_practice",
      difficulty: "core",
      assetRefs: ["coordinate-board"],
      prompt: "Plot (5, 3) on the grid. Choose the description that matches the intersection you marked.",
      choices: choices(["3 right, then 5 up", false], ["5 right, then 3 up", true], ["5 right, then 2 up", false]),
    }, {
      supported: "Use the first entry for the x move and the second for the y move. Mark the point before choosing a route description.",
      lowVerbal: "Plot (5, 3). Choose the route that reaches your mark.",
      nonVerbal: "Place a marker for (5, 3). Compare its position to each path card and select the card reaching that crossing.",
      preSymbolic: "Facilitator: show the ordered pair as a left card with five raised spaces and a right card with three. Let the learner direct the route from the raised origin. Offer the three alternative path patterns as tactile options for matching the crossing.",
    }),
    accessible({
      id: "math-5-coordinate-formative",
      title: "Find a point on the y-axis",
      skillId: coordinate,
      type: "tap",
      phase: "formative_check",
      difficulty: "core",
      assetRefs: ["coordinate-board"],
      prompt: "Plot (0, 4). Tap the description of the point's location.",
      choices: choices(["x-axis, 4 right", false], ["Inside, 4 right/up", false], ["y-axis, 4 up", true]),
    }, {
      supported: "The x move is zero units. Use the y move to mark the location and select the matching description.",
      lowVerbal: "No right move. Four up. Pick the location.",
      nonVerbal: "Place a marker for (0, 4). Select the location card that lands on the same part of the grid.",
      preSymbolic: "Facilitator: offer an empty move card in the first position and a four-step strip in the second. Invite the learner to place a marker on the raised board. Offer three raised maps of the proposed locations and let the learner choose the match.",
    }),
    accessible({
      id: "math-5-coordinate-reteach",
      title: "Why changing the order changes the point",
      skillId: coordinate,
      type: "narration",
      phase: "reteach",
      difficulty: "intro",
      assetRefs: ["coordinate-board"],
      prompt: "Mark (1, 4) after moving one right and four up. Start at zero again and mark (4, 1) after moving four right and one up. The first point is closer to the y-axis. The second point is closer to the x-axis. The same two numbers name different intersections because they are in a different order.",
    }, {
      supported: "Use a marker for the first route and a different marker for the second. Restart at zero before the second route. Compare how far each marker is from the vertical axis.",
      lowVerbal: "One right, four up. Reset. Four right, one up. Two different crossings.",
      nonVerbal: "Place one marker at the end of each route. Trace from each marker back to the vertical axis to compare their horizontal distances.",
      preSymbolic: "Facilitator: use a long and short strip to lay a route. Invite the learner to mark its end. Reset at the origin and reverse which strip goes across first. Let the learner compare the resulting endpoints by touch, gaze or a directed point.",
    }),
    accessible({
      id: "math-5-coordinate-transfer",
      title: "Position a label on a museum floor plan",
      skillId: coordinate,
      type: "multiple_choice",
      phase: "transfer",
      difficulty: "stretch",
      assetRefs: ["coordinate-board"],
      tags: ["context:museum-floor-plan"],
      prompt: "The lower-left corner of a museum floor plan is the origin. The entry sign is three grid units to the right and five up. Which ordered pair should the designer use to place its label on the plan?",
      choices: choices(["(5, 3)", false], ["(3, 4)", false], ["(3, 5)", true]),
    }, {
      supported: "Locate the sign on the plan. Check its distance to the right from the origin first and its upward distance second. Choose the pair that records those distances in order.",
      lowVerbal: "Find the sign. Three right, five up. Choose the map label.",
      nonVerbal: "Set the label at the sign's crossing. Compare the routes represented by each pair card and select the card that lands there.",
      preSymbolic: "Facilitator: provide a raised floor plan and show a route toward a sign using an intact strip spanning three spaces across and a strip spanning five spaces up. Offer tactile coordinate-pair cards in two labeled slots and wait for the card matching the route.",
    }),
    accessible({
      id: "math-5-coordinate-summative",
      title: "Check a map point and its route",
      skillId: coordinate,
      type: "tap",
      phase: "summative",
      difficulty: "core",
      assetRefs: ["coordinate-board"],
      prompt: "A marker is at the intersection of the vertical line over 5 on x and the horizontal line beside 2 on y. Choose a card with the correct pair and route from the origin. R means right and U means up.",
      choices: choices(
        ["(5,2) R5 U2", true],
        ["(2,5) R2 U5", false],
        ["(5,2) R2 U5", false],
        ["(2,5) R5 U2", false],
      ),
      rubric: { criteria: [
        criterion("pair-order", "Record the horizontal coordinate before the vertical coordinate.",
          "Chooses a record that names the point (5, 2).",
          "Shows both coordinate distances on the grid but chooses a record that reverses their order.",
          "Shows neither coordinate in its proper place."),
        criterion("route-order", "Read the two axis distances from the origin.",
          "Chooses a record with five right followed by two up.",
          "Traces one correct leg on the grid but chooses a record that reverses the route.",
          "Shows no correct movement from the origin."),
      ] },
    }, {
      supported: "Find the crossing and track it back to both axes. Choose the card that matches the ordered pair and the route from zero.",
      lowVerbal: "Find the crossing. R means right and U means up. Match the pair and route.",
      nonVerbal: "Trace from the crossing down to x and left to y. Point to the card that matches both the coordinate pair and the route.",
      preSymbolic: "Facilitator: mark the indicated intersection. Let the learner compare the axis distances with raised strips. Show each record as a tactile ordered pair alongside its physical route, and record one intentional choice.",
    }),
    {
      id: "math-5-coordinate-draw",
      title: "Draw both routes to show why the order matters",
      skillId: coordinate,
      type: "draw",
      phase: "independent_practice",
      difficulty: "stretch",
      assetRefs: ["coordinate-board"],
      prompt: "On a copy of the grid, plot P at (2, 4) and Q at (4, 2). Mark the origin and draw the two legs of each route from the origin to its point. Label each endpoint.",
      rubric: { criteria: [
        criterion("endpoints", "Plot and label both ordered pairs.",
          "Places P at (2, 4) and Q at (4, 2) with both labels unambiguous.",
          "Plots and labels one point correctly or plots both correctly with ambiguous labels.",
          "Places neither labeled point correctly."),
        criterion("routes", "Show the two axis-aligned legs from the origin.",
          "Marks the origin and draws both horizontal-then-vertical routes to their correct endpoints.",
          "Shows one complete route or includes both horizontal moves with an incomplete upward leg.",
          "Shows no correct route starting at the origin."),
      ] },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "Mark zero first. Draw the two moves to P and label its endpoint. Start again at zero. Draw the two moves to Q and label that endpoint.",
            responseMode: "drawing",
            supports: ["leave the reference grid visible", "one route at a time"],
          },
        },
      },
      evidenceClaim: {
        demand: "independent_generation",
        note: "The learner places and labels both points and draws their routes on a grid with no plotted answers.",
      },
    },
  ],
};

export const math5Fall2026: ContentPack = sealAuthoredPack(draft, {
  // This seed metadata binds the candidate's digest. Owner review is recorded
  // by the pull request before this pack may merge.
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: "2026-11-06T00:00:00Z",
  standards: [decimal, fraction, volume, coordinate],
  releaseNotes: "AI-authored Grade 5 seed candidate covering decimal operations, fraction arithmetic, prism volume and coordinate plotting. Curriculum-owner approval is recorded in the pull request before merge.",
});
