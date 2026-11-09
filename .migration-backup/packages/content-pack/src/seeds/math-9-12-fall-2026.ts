/** Nova Grades 9–12. Four high-school lessons for curriculum-owner review. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, Rubric } from "../types.js";

const GROWTH = "ccss-math.HSF.LE.A.1";
const SIMILAR = "ccss-math.HSG.SRT.B.5";
const DISTRIBUTION = "ccss-math.HSS.ID.A.2";
const INTERSECTION = "ccss-math.HSA.REI.D.11";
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
  const isTeaching = !assessment && (phase === "instruction" || phase === "guided_practice" || phase === "reteach");
  const adaptedPrompt = (cue: string) => isTeaching ? `${prompt(standard)} ${cue}` : prompt(cue);
  return {
    id: `math-912-${id}`, title, skillId, phase, tags: [`context:${family}`],
    difficulty: phase === "instruction" || phase === "guided_practice" || phase === "reteach"
      ? "intro" : phase === "transfer" || phase === "summative" ? "stretch" : "core",
    type: assessment?.type ?? "narration", prompt: prompt(standard), assetRefs,
    ...(assessment && {
      choices: assessment.choices.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === assessment.key })),
      evidenceClaim: { demand: "recognition" as const, note: "The response identifies a supported mathematical claim or result from supplied alternatives. Use the drawing for separately scored mathematical construction." },
      ...(assessment.rubric && { rubric: assessment.rubric }),
    }),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: adaptedPrompt(supported), responseMode: "selection", supports: ["show one step at a time", "keep source values available during comparison"] },
        LOW_VERBAL: { prompt: adaptedPrompt(lowVerbal), responseMode: "selection", supports: ["short cue with full mathematical givens", "select without explaining aloud"] },
        NON_VERBAL: { prompt: adaptedPrompt(nonVerbal), responseMode: "selection", supports: ["fixed positions for visual or partner scanning", "accept the learner's established signal"] },
        PRE_SYMBOLIC: { prompt: adaptedPrompt(`Facilitator: ${preSymbolic}`), responseMode: "selection", supports: ["wide tactile strips, raised marks, or securely fixed tiles", "give equal time to each option and confirm the learner's signal"] },
      },
    },
  };
}

function draw(
  id: string, title: string, skillId: string, family: string, context: string,
  task: string, supported: string, score: Rubric, assetRefs: string[] = [],
): Activity {
  return {
    id: `math-912-${id}`, title, skillId, tags: [`context:${family}`],
    phase: "independent_practice", difficulty: "core", type: "draw", prompt: `${context} ${task}`,
    assetRefs, rubric: score,
    evidenceClaim: { demand: "independent_generation", note: "Use the learner's labeled mathematical work to score the result and its justification." },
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

function triangles(title: string, left: readonly string[], right: readonly string[]): string {
  const pair = (x: number, [a, b, c]: readonly string[], large: boolean) => {
    const base = large ? 153 : 118;
    const top = large ? 57 : 74;
    return `<path d="M${x} 162h${base}L${x + 27} ${top}Z" fill="#e4eef6" stroke="#244e72" stroke-width="2"/><path d="M${x + 4} 149q8 2 12 13m${base - 37} 0q4-11 10-15m2 2q-5 4-7 13" fill="none" stroke="#245d59" stroke-width="2"/>${label(x - 8, 175, a!)}${label(x + base + 9, 175, b!)}${label(x + 27, top - 8, c!)}`;
  };
  return `${svgOpen(428, 212)}${label(214, 22, title)}${pair(40, left, false)}${pair(223, right, true)}${label(214, 198, "Matching angle marks identify corresponding vertices.", 13)}${svgClose}`;
}

function dotPlot(title: string, a: number[], b: number[]): string {
  const x = (v: number) => 51 + v * 9.75;
  const row = (name: string, values: number[], y: number) => {
    const seen = new Map<number, number>();
    const dots = values.map((value) => {
      const level = seen.get(value) ?? 0;
      seen.set(value, level + 1);
      return `<circle cx="${x(value)}" cy="${y - 10 - level * 12}" r="4.5" fill="#246861"/>`;
    }).join("");
    return `${label(26, y - 3, name)}<path d="M51 ${y}h341" stroke="#536d84"/>${dots}`;
  };
  const scale = [0, 5, 10, 15, 20, 25, 30, 35].map((v) =>
    `<path d="M${x(v)} 145v7" stroke="#536d84"/>${label(x(v), 170, v, 13)}`,
  ).join("");
  return `${svgOpen(420, 200)}${label(210, 22, title)}${row("A", a, 83)}${row("B", b, 145)}${scale}${label(221, 190, "Seconds", 13)}${svgClose}`;
}

function crossingPlot(): string {
  const x = (t: number) => 55 + t * 49;
  const y = (v: number) => 206 - v * 17;
  const gridX = Array.from({ length: 7 }, (_, t) =>
    `<path d="M${x(t)} 50v156" stroke="#bccbd9"/>${label(x(t), 225, t, 13)}`,
  ).join("");
  const gridY = [0, 2, 4, 6, 8].map((v) =>
    `<path d="M55 ${y(v)}h294" stroke="#bccbd9"/>${label(39, y(v) + 4, v, 13)}`,
  ).join("");
  const curve = Array.from({ length: 25 }, (_, i) => {
    const t = i / 4;
    return `${x(t)},${y((t - 3) ** 2)}`;
  }).join(" ");
  return `${svgOpen(405, 254)}${label(201, 24, "Two outputs on the same axes")}${gridX}${gridY}<path d="M55 46v160h294" fill="none" stroke="#273f58" stroke-width="2"/><polyline points="${curve}" fill="none" stroke="#27537c" stroke-width="3"/><path d="M55 ${y(2)}h294" stroke="#20695d" stroke-width="3" stroke-dasharray="8 5"/>${label(364, 65, "f(t)", 13)}${label(364, y(2) + 4, "g(t)", 13)}${label(202, 246, "Input t", 13)}${svgClose}`;
}

const GROUPS = "For seven sorted values, the fourth is the median. Leave it out of the halves. Q1 is the middle of the lower three, Q3 is the middle of the upper three, and IQR is Q3 − Q1.";
const GROWTH_MODEL = "Two zine archives log storage in MB at weeks 0, 1, 2, and 3. Archive A: 12, 18, 24, 30. Archive B: 8, 12, 18, 27. Equal time steps are one week.";
const TRIANGLE_MODEL = "Two support profiles use triangles ABC and DEF. Angles A and D match, as do B and E. AB is 8 cm, AC is 6 cm, and DE is 12 cm.";
const DISTRIBUTION_MODEL = "Two media lab stations measured export times in seconds. A: 4, 5, 5, 6, 7, 7, 8. B: 4, 5, 6, 6, 7, 8, 32. The long export belongs to the data.";
const CROSSING_MODEL = "For 0 ≤ t ≤ 6, a solid curve shows f(t) = (t − 3)² and a dashed line shows g(t) = 2. At t = 1, 2, 4, and 5, f has values 4, 1, 1, and 4, respectively. The curves are continuous.";

const activities: Activity[] = [
  lesson("growth-model", "Compare a repeated amount with a repeated factor", GROWTH, "instruction", "zine-archives",
    GROWTH_MODEL, [
      "Subtract neighboring values in A. The differences are 6, 6, 6, so A is linear. Divide each later B value by the one before it. The ratios are 1.5, 1.5, 1.5, so B is exponential. A factor of 1.5 means the new value is 150% of the old one, an increase of 50%.",
      "Work across A using subtraction, then B using division. A repeats +6 MB. B repeats ×1.5, so it grows by 50% each week.",
      "A: add 6 every week. B: multiply by 1.5 every week. Trace the same operation across each row.",
      "Track A as equal extra amounts. Then track B as the old amount plus half of itself. Point to or replay either pattern.",
      "Use a raised week grid with large numeral cards and a calculator if useful. Use an addition strip for A and a repeat-one-and-a-half strip for B. Follow two transitions in each before the learner signals which to replay.",
    ], ["archive-table"]),
  lesson("growth-worked", "Work through the amount and factor tests", GROWTH, "guided_practice", "practice-archive-model",
    "A separate practice log records equal time steps. A: 50, 60, 70, 80 units. B: 50, 60, 72, 86.4 units.", [
      "For A, calculate 60 − 50 = 10, 70 − 60 = 10, and 80 − 70 = 10. The same added amount makes A linear. For B, calculate 60 ÷ 50 = 1.2, 72 ÷ 60 = 1.2, and 86.4 ÷ 72 = 1.2. The same factor makes B exponential. Subtract 1 from 1.2 to get 0.2, or 20% growth. A shared first step does not establish a shared rule, so check later transitions before classifying.",
      "Follow each subtraction in A and each division in B. Then follow the conversion from factor 1.2 to an added 20%.",
      "A repeats +10. B repeats ×1.2. Trace why 1.2 − 1 gives the 20% increase.",
      "Track the worked differences and ratios in fixed rows. Follow the factor-to-percent step after the repeated-rule checks.",
      "Read the full worked example. Use two wide rows and large number cards to model the three differences and three ratios. Keep the old value visible during the factor-minus-one step. Let the learner request any calculation again.",
    ]),
  lesson("growth-guide", "Recover the percent from repeated ratios", GROWTH, "guided_practice", "archive-downloads",
    "A digital archive uses 80, 100, 125, and 156.25 MB at equally spaced checkpoints. Its rule uses the same positive multiplier each time.", [
      "Find 100 ÷ 80 and check it with 125 ÷ 100. Choose the multiplier and percent increase it represents.",
      "Divide a later value by the one before it. Confirm with the next pair. Subtract 1 from the multiplier to find the increase as a fraction of the old amount.",
      "Check 100 ÷ 80, then 125 ÷ 100. Pick the factor and the percent increase.",
      "Compare the neighboring values on the row. Select the pair that gives the factor and the extra share of each old amount.",
      "Lay one value in each raised slot and let the learner direct the two divisions on a calculator. Offer three large paired cards in display order, using the same symbols or spoken names for each factor and increase.",
    ], ["archive-downloads"], { type: "multiple_choice", choices: ["×1.25, +125%", "×1.25, +25%", "×1.20, +20%"], key: 1 }),
  draw("growth-draw", "Build two model rows from different rules", GROWTH, "lab-logs",
    "Two simulation logs both start at 40 units. Log A adds 12 units at every step. Log B increases by 25% of its previous value at every step.",
    "Draw a table for steps 0 through 3. Fill both rows and label each transition with its operation. Use two consecutive differences or ratios in each row to justify which model is linear and which is exponential.",
    "Make columns for steps 0, 1, 2, and 3 and a row for each log. Write each new value and annotate what you did to the old one. Label each pattern using two repeated differences or ratios.",
    rubric(
      ["model-values", "Compute the two rows for four consecutive steps.", "No complete transition follows its stated rule.", "One row is complete or there are isolated value errors.", "A is 40, 52, 64, 76 and B is 40, 50, 62.5, 78.125."],
      ["pattern-evidence", "Support the classifications with differences and ratios.", "No valid classification or transition check is shown.", "Correctly classifies both but checks only one rule, or checks one correctly.", "Uses two +12 differences for linear A and two ×1.25 ratios for exponential B."],
    )),
  lesson("growth-practice", "Choose the evidence behind each model", GROWTH, "independent_practice", "backup-log",
    "A backup test records two file sizes at equal time steps. A in MB: 30, 42, 54, 66. B in MB: 30, 42, 58.8, 82.32.", [
      "The first step is the same for both. Use later steps to select the repeated operation in each row. Choices describe A first, then B.",
      "Test the difference for A and the ratio for B in two different columns. Then compare each option with both rows.",
      "First step matches. Check later steps. Choose A then B.",
      "Compare later moves for each row using a calculator or difference marks. Select the matching operation pair in row order.",
      "Use two raised rows with four slots each. Let the learner direct subtraction and division between neighboring slots. Present the three two-operation cards in screen order, first operation for A and second for B.",
    ], [], { type: "multiple_choice", choices: ["+12 then +12", "×1.4 then +12", "+12 then ×1.4"], key: 2 }),
  lesson("growth-check", "Check whether one matching step is enough", GROWTH, "formative_check", "backup-log",
    "Two modeled sequences begin at 20, then 30. The next value is 40 in A and 45 in B. Steps are equally spaced.", [
      "Why do the first two values fail to distinguish the growth models?",
      "Test what adding 10 and multiplying by 1.5 do at 20. Then test both at 30. Select the claim that fits both tests.",
      "Both rules reach 30 from 20. What do the later values show?",
      "Compare the same first transition and two different second transitions. Select the claim that fits.",
      "Present two short rows in order. Cover the final column until the learner has explored the common first step. Reveal the different values, then scan the claim cards in order without emphasizing one.",
    ], [], { type: "tap", choices: ["Both fit step one", "Both always add 10", "Both always ×1.5"], key: 0 }),
  lesson("growth-reteach", "Keep the base of the percent visible", GROWTH, "reteach", "backup-log",
    "Two rules start at 60. One adds 15 each step. The other adds 25% of the current amount each step.", [
      "Both reach 75. On the next step, 15 added to 75 gives 90. A quarter of 75 is 18.75, so 25% growth gives 93.75. Keep the old amount next to the added amount. Only one rule adds the same amount again.",
      "Write the old value first in each row. Put the fixed +15 under one row and one-quarter of the old value under the other. Compare 90 and 93.75.",
      "Fixed: add 15 again. Percent: take a quarter of 75. Trace the different totals.",
      "Track a fixed add-on in one row and a share of the current value in the other. Select which operation to replay.",
      "Use raised cards for the current 75 in both rows. Put 15 beside one. Use a four-part strip or a calculator to find one quarter of 75 for the other. Let the learner direct a replay or compare the two additions.",
    ]),
  lesson("growth-transfer", "Spot the rule in a light simulation", GROWTH, "transfer", "light-simulation",
    "A lighting design simulator raises brightness by 20% of its current level at each step, beginning at 50 units. The next reading is 60 units.", [
      "Which rule predicts the next reading and remains valid at later steps?",
      "Keep the 60-unit reading as the new starting level. Compare adding 10 again with applying 20% to 60.",
      "Next step uses 60. Pick the rule and result.",
      "Compare fixed-amount and current-share cards against the 60-unit reading. Select a rule with its next value.",
      "Lay out 50, 60, and an empty next slot. Put a fixed-amount strip and a one-fifth-of-current strip beside the row. Present all option cards in order; let the learner direct any calculation before selecting.",
    ], [], { type: "multiple_choice", choices: ["Add 10: 70", "Multiply 1.2: 72", "Multiply 0.2: 12"], key: 1 }),
  lesson("growth-summative", "Distinguish two fabrication logs", GROWTH, "summative", "fabrication-logs",
    "Two fabrication simulations record lengths in cm at four equally spaced steps. A: 50, 65, 80, 95. B: 50, 65, 84.5, 109.85.", [
      "Select the operations that repeat at each step. Choices list A first and B second.",
      "Check each row beyond the first step. Match the repeated operation for A, then the operation for B.",
      "Test two steps in each row. Pick A then B.",
      "Track differences and ratios as needed. Select the operation pair in row order.",
      "Use two rows with four values each. Let the learner direct any subtraction or division and read the pair options in order. Pause equally on each and confirm their selection.",
    ], [], { type: "multiple_choice", choices: ["+15 then +15", "×1.30 then ×1.30", "+15 then ×1.30"], key: 2, rubric: rubric(
      ["fixed-difference", "Identify the constant difference in A.", "No rule for A is indicated.", "Selects A's first-step multiplier instead of a repeated difference.", "Selects +15 for A, which fits every step."],
      ["fixed-ratio", "Identify the repeated growth factor in B.", "No rule for B is indicated.", "Selects B's first-step difference instead of a repeated ratio.", "Selects ×1.30 for B, which fits every step."],
    ) }),

  lesson("similar-model", "Use matching angles before comparing lengths", SIMILAR, "instruction", "support-profiles",
    TRIANGLE_MODEL, [
      "Two angle matches give angle-angle (AA) similarity. Match A to D, B to E, and the remaining vertex C to F. DE ÷ AB is 12 ÷ 8 = 1.5. The side from D to F corresponds to AC, so DF is 6 × 1.5 = 9 cm. A change in orientation does not change the correspondence.",
      "Match the two marked angles first. Read A–D and B–E, so C pairs with F. Use DE ÷ AB for the scale factor, then apply it to AC.",
      "Pair angles first. AB goes with DE. AC goes with DF. Scale 6 by 1.5.",
      "Trace matching angle marks on the two shapes. Follow the paired endpoints of AB and AC. Replay the length comparison as needed.",
      "Use two securely mounted triangles. Give each corresponding angle the same tactile mark, with distinct marks for the two pairs. Let the learner explore paired endpoints and direct the calculation 12 ÷ 8, then 6 × 1.5.",
    ], ["triangle-profiles"]),
  lesson("similar-worked", "Work a correspondence before finding an unknown", SIMILAR, "guided_practice", "practice-triangle-pairs",
    "A separate practice pair uses triangles LMN and RST. Angle L matches T, and angle M matches R. LM is 6 cm, TR is 9 cm, and LN is 8 cm.", [
      "The two marked angle pairs establish AA similarity. Write L, M, N above T, R, S so the remaining vertices N and S line up. LM corresponds to TR. The scale from LMN to RST is 9 ÷ 6 = 1.5. LN corresponds to TS because its endpoints match T and S, so TS = 8 × 1.5 = 12 cm. Use the endpoint correspondence before the number calculation.",
      "Follow the partner row first. Then follow the factor from LM to TR and apply it to LN's matching side TS.",
      "L–T, M–R, N–S. Trace AA, then 9 ÷ 6 and 8 × 1.5.",
      "Track the two angle pairs, the third vertex pair and the linked side endpoints before the worked multiplication.",
      "Read the complete model using two large mounted triangles and a fixed two-row vertex board. Mark each correspondence, model the scale division and the unknown-side multiplication, and offer a replay of either step.",
    ]),
  lesson("similar-guide", "Match the endpoints before scaling", SIMILAR, "guided_practice", "cutout-templates",
    "Two template triangles are JKL and PQR. Angle J matches R, and K matches P. JK is 9 cm, RP is 15 cm, and KL is 12 cm.", [
      "Use the angle pairs to decide which side matches KL. Then choose that side and its length.",
      "List the angle pairs. Match the remaining vertices. Find the scale from JK to RP and use it for the side that pairs with KL.",
      "Match K and L to the other triangle. Pick the paired side and length.",
      "Follow the matching angle marks to find the two endpoints. Compare the given paired lengths to scale the unknown side.",
      "Rotate one of two mounted triangle models if useful. Use the same texture on matching angles. Let the learner direct endpoint matching and division and multiplication on a calculator. Read the three side-and-length cards in screen order.",
    ], ["triangle-templates"], { type: "multiple_choice", choices: ["PQ = 20 cm", "RQ = 20 cm", "PQ = 18 cm"], key: 0 }),
  draw("similar-draw", "Annotate a similarity proof and two lengths", SIMILAR, "display-frames",
    "Designers compare two triangular frames, ABC and JKL. Angle A matches K, and angle B matches L. AB = 12 cm, BC = 10 cm, AC = 8 cm, and KL = 18 cm.",
    "Sketch the two frames and mark their angle pairs. Add a reason that the shapes are similar. Label the lengths of LJ and KJ, and include a calculation that connects each to its corresponding side.",
    "Make two simple triangle outlines. Label the given angle matches, the third pair, and the scale factor from ABC to JKL. Use it on the two missing sides and show both calculations.",
    rubric(
      ["similarity-reason", "Establish AA similarity and complete the vertex correspondence.", "No valid angle match or criterion is indicated.", "Marks the given angles without connecting the remaining vertices or stating AA.", "Marks A↔K, B↔L, C↔J and uses two matching angles to justify similarity."],
      ["length-calculation", "Use the common factor in the correct direction on corresponding sides.", "Neither missing length follows from a correct proportion.", "Shows 1.5 or finds one of the two lengths correctly.", "Uses 18 ÷ 12 = 1.5 to get LJ = 15 cm and KJ = 12 cm."],
    )),
  lesson("similar-practice", "Keep the scale direction straight", SIMILAR, "independent_practice", "sign-supports",
    "Two sign supports form triangles AGH and QRS. Angle A matches S, and G matches Q. AG is 10 cm, SQ is 15 cm, and AH is 14 cm.", [
      "Which side on QRS corresponds to AH, and what is its length?",
      "Identify the two endpoint partners for AH. Check which shape is larger using AG and SQ. Select a matching side and length.",
      "Match A and H. Scale from AGH to QRS. Choose a side and length.",
      "Pair endpoints first, then use the given pair of lengths to compare scale. Select the side-and-length card that fits both.",
      "Use tactile models with two distinct matching textures. Let the learner identify the ends that pair with A and H, then use a calculator to compare 15 and 10. Scan the three cards in order.",
    ], [], { type: "multiple_choice", choices: ["QR = 21 cm", "SR = 21 cm", "SR = 9⅓ cm"], key: 1 }),
  lesson("similar-check", "Check what one angle pair proves", SIMILAR, "formative_check", "sign-supports",
    "Two triangle sketches show one matching angle pair. No other angles, side lengths, or parallel lines are marked.", [
      "Which claim about AA similarity follows from the marked information?",
      "Count the marked angle pairs. Compare that number with what angle-angle similarity requires.",
      "One match is marked. Is AA proved? Choose a reason.",
      "Inspect the one pair of marks. Select a claim about what can be inferred from those marks alone.",
      "Provide two large triangles with just one shared angle marker. Let the learner inspect the unmarked corners. Scan the three statements without adding another angle mark.",
    ], [], { type: "tap", choices: ["One match proves AA", "All sides are equal", "Need a second match"], key: 2 }),
  lesson("similar-reteach", "Follow vertices instead of positions on the page", SIMILAR, "reteach", "sign-supports",
    "Triangles MNP and UVW have matching angles M↔W and N↔U. MN is 6 cm, WU is 9 cm, and MP is 8 cm.", [
      "Write the partner row W, U, V below M, N, P. Read the side endpoints vertically. MP goes with WV even if WV appears in a different place. Going from MNP to UVW multiplies lengths by 9 ÷ 6 = 1.5, so WV is 12 cm.",
      "Fill a vertex partner row. Pair MP with WV. Use the larger matched side divided by the smaller one to calculate the factor in the requested direction.",
      "Match M to W and P to V. Multiply 8 by 1.5. Trace the paired sides.",
      "Track each vertex to its partner before choosing a side. Replay either the correspondence or the scale calculation.",
      "Set a two-row raised map with three vertex slots per row. Connect M to W and N to U. Guide a trace to pair the remaining vertices, then compare paired sides with the learner's chosen access method.",
    ]),
  lesson("similar-transfer", "Infer a height from a shadow model", SIMILAR, "transfer", "shadow-model",
    "A diagram shows a vertical 0.6 m reference post and a vertical target pole on level ground. The sun rays in the two right-triangle diagrams are parallel. The post's shadow is 0.9 m, and the pole's shadow is 4.5 m.", [
      "Use similar triangles to infer the target pole's height. Which estimate fits the matched lengths?",
      "Match the heights with each other and the shadows with each other. Compare the two shadows to find the scale before applying it to the known height.",
      "Shadow to shadow. Use that factor on the height. Choose the result.",
      "Trace vertical-to-vertical and ground-to-ground pairs. Select the pole height that follows the common factor.",
      "Use two raised right-triangle outlines. Give the vertical edges one texture and the ground edges another. Show that the sloped rays have the same direction. Let the learner direct a shadow comparison, then scan the height cards.",
    ], [], { type: "multiple_choice", choices: ["3 m", "7.5 m", "0.12 m"], key: 0 }),
  lesson("similar-summative", "Check a scaled kiosk brace", SIMILAR, "summative", "kiosk-braces",
    "Kiosk braces use triangles ABC and XYZ. Angle A matches Y, and angle B matches Z. AB is 8 cm, YZ is 12 cm, and AC is 10 cm.", [
      "Which report names the side in XYZ that corresponds to AC and gives its length?",
      "Match both ends of AC first. Then use the ratio of the known paired sides to test each report.",
      "Pair both endpoints. Check the scale. Choose the side and length.",
      "Trace A and C to their partners, then compare the known side pair. Select a report that fits both results.",
      "Give each triangle two different tactile angle marks for its two matched angles. Present the named side-and-length cards in order. Let the learner compare endpoints and numbers independently before confirming a response.",
    ], [], { type: "multiple_choice", choices: ["ZX = 15 cm", "YX = 16 cm", "YX = 15 cm"], key: 2, rubric: rubric(
      ["matched-side", "Identify the corresponding side using the angle pairs.", "No side is identified.", "Selects a side sharing the unmarked partner X but mismatches the other endpoint.", "Selects YX, which pairs with AC."],
      ["scaled-length", "Scale the given length by 12 ÷ 8.", "No length is identified.", "Uses a larger length but selects 16 cm, which does not use the shared factor.", "Selects 15 cm, equal to 10 times 1.5."],
    ) }),

  lesson("distribution-model", "Compare typical time and middle-half spread", DISTRIBUTION, "instruction", "media-exports",
    `${DISTRIBUTION_MODEL} ${GROUPS}`, [
      "The high B value pulls its mean above A's mean, even though both medians are 6 seconds. The IQRs are 7 − 5 = 2 seconds for A and 8 − 5 = 3 seconds for B. For a comparison less affected by the long export, use median and IQR. Mean and standard deviation can be useful for roughly symmetric distributions without strong outliers.",
      "Find the middle value of each row. Then find Q1 and Q3 and subtract to compare the middle halves. Keep the 32 in B while using a resistant summary.",
      "Both medians are 6. A's IQR is 2 and B's is 3. Trace the center, then the middle-half width.",
      "Use the same seconds scale for both rows. Mark the middle value and the lower and upper quartiles. Compare the marked widths separately from the farthest dot.",
      "Offer two seven-slot tactile rows and a shared number scale. Let the learner track the cluster and the far-right B dot. Model how to find the middle of each row, then the middle of each half. Invite the learner to choose a step to replay.",
    ], ["export-dots"]),
  lesson("distribution-worked", "Work center and middle-half spread separately", DISTRIBUTION, "guided_practice", "practice-processing-times",
    `A separate trial records seconds. A: 2, 4, 6, 8, 10, 12, 14. B: 4, 5, 6, 7, 8, 9, 20. ${GROUPS}`, [
      "A's fourth value is 8, so its median is 8 seconds. Its lower-half middle is 4 and upper-half middle is 12, giving IQR 12 − 4 = 8 seconds. B's median is 7, Q1 is 5, and Q3 is 9, giving IQR 4 seconds. Thus A has the higher median and the wider middle half. B's long 20-second observation remains in the record but does not make its IQR larger. Report center and IQR as two separate findings.",
      "Follow each fourth value, then each lower- and upper-half middle. Compare the median pair before comparing the IQR pair.",
      "A: median 8, IQR 8. B: median 7, IQR 4. Trace the two separate comparisons.",
      "Track corresponding positions on the two sorted rows. Follow the quartile subtractions without substituting the extreme value for Q3.",
      "Read the full worked comparison. Use two large seven-slot rows. Model finding the fourth value and the middle of each three-value half, then place broad span markers between Q1 and Q3. Keep B's 20 visible throughout.",
    ]),
  lesson("distribution-guide", "Read two claims from the same display", DISTRIBUTION, "guided_practice", "media-exports",
    `${DISTRIBUTION_MODEL} ${GROUPS}`, [
      "Choose the comparison of the two medians and the two middle-half spreads.",
      "Compare the fourth positions first. Then find Q1 and Q3 in each row. Choose a card that fits both comparisons.",
      "Check middle values, then IQRs. Pick both results.",
      "Track the middle and the two quartile locations on the data strips. Select the combined comparison in the answer row.",
      "Put each sorted set on a raised seven-slot strip. Cover the outside slots only after the learner has explored all seven values. Let the learner direct any subtraction and compare the three cards in order.",
    ], ["export-dots"], { type: "multiple_choice", choices: ["A higher, B wider", "6 each, B wider", "6 each, A wider"], key: 1 }),
  draw("distribution-draw", "Write an evidence note for an editor", DISTRIBUTION, "production-edits",
    `Two editing tools took these times in seconds over seven test clips. A: 17, 18, 19, 20, 21, 22, 40. B: 13, 15, 17, 21, 23, 27, 29. The editor wants typical time and middle-half variability with limited influence from one unusually long time. ${GROUPS}`,
    "Create a comparison display or labeled table. Mark the median and the quartiles and report each IQR in seconds. Write or draw a conclusion that distinguishes typical time from middle-half spread and explains why the long time remains visible.",
    "Lay out both sorted rows. Mark Q1, median, and Q3 in each, and compute each IQR. Add a one-line comparison for the middle values and another for IQRs. Mark the unusually long observation separately without removing it.",
    rubric(
      ["statistics", "Calculate both medians and both IQRs in seconds.", "Neither group has a usable center-and-spread pair.", "Computes the statistics accurately for one group or has one isolated error.", "Shows median 20 and IQR 4 for A and median 21 and IQR 12 for B, all in seconds."],
      ["interpretation", "Use the two summaries to answer the editor's question about center and the middle half.", "Concludes using the highest value alone or drops an observation without reason.", "Compares one quantity correctly or omits how the long time was handled.", "Concludes that A has a lower typical time and less middle-half spread, keeping the long observation while explaining the choice of resistant summaries."],
    )),
  lesson("distribution-practice", "Separate range from the middle half", DISTRIBUTION, "independent_practice", "preview-rendering",
    `Two preview tools took these times in seconds. A: 11, 12, 13, 14, 15, 16, 32. B: 8, 10, 12, 15, 16, 20, 21. ${GROUPS}`, [
      "A report compares median and IQR, in that order. Which claim fits? In the options, wider refers to the IQR.",
      "Find the median in each row. Then subtract Q1 from Q3 for each. Match both results using IQR for spread. Retain the full range as a separate measure.",
      "Compare medians. Compare IQRs. Pick both results.",
      "Use the same scale to compare middle locations and middle-half widths. Choose the claim that matches both. Wider means larger IQR.",
      "Offer two seven-slot rows. Let the learner direct a median comparison and then two quartile subtractions. Read each card with its first part as median and its second part as IQR, without pointing to any correct slot.",
    ], ["preview-dots"], { type: "multiple_choice", choices: ["A higher, B wider", "A lower, A wider", "A lower, B wider"], key: 2 }),
  lesson("distribution-check", "Choose a summary for a long right tail", DISTRIBUTION, "formative_check", "preview-rendering",
    "The export times are 12, 13, 14, 15, 16, 17, and 80 seconds. The 80 is a genuine observation. The report needs a typical time and middle-half spread with limited influence from an extreme value.", [
      "Which pair of statistics directly addresses the report's goal?",
      "Compare what each statistic measures. Choose a center and spread pair that uses ordered middle values.",
      "Keep 80. Pick a typical value and middle-half measure.",
      "Keep all seven values on the row. Select a pair that uses middle positions and middle-half width.",
      "Use a raised number line with a cluster of six observations and one far-right marker. Keep the far-right marker in place. Read the three summary pairs in screen order before the learner selects.",
    ], [], { type: "tap", choices: ["Median and IQR", "Mean and range", "Maximum and range"], key: 0 }),
  lesson("distribution-reteach", "Trace two different meanings of spread", DISTRIBUTION, "reteach", "preview-rendering",
    `A records 9, 10, 11, 12, 13, 14, 60 seconds. B records 3, 6, 9, 12, 15, 18, 21 seconds. ${GROUPS}`, [
      "Both medians are 12. A's range is 60 − 9 = 51, but its IQR is 14 − 10 = 4. B's range is 21 − 3 = 18, but its IQR is 18 − 6 = 12. Mark two spans on each row: all values, then the middle half. They can rank spread in opposite orders.",
      "Draw a line from min to max for the full range. Draw another from Q1 to Q3 for IQR. Compare which group is wider on each measure.",
      "Whole span: A is wider. Middle half: B is wider. Trace both.",
      "Use a long marker for min to max and a different texture for Q1 to Q3. Compare corresponding markers rather than mixing measures.",
      "Set both rows on the same raised scale. Use two lengths of cord with different textures for each row's whole span and middle-half span. Help the learner find each pair and choose which comparison to replay.",
    ]),
  lesson("distribution-transfer", "Choose a rehearsal schedule from trial times", DISTRIBUTION, "transfer", "stage-reset",
    `A stage crew tried two equipment reset layouts. Times in minutes were A: 2, 3, 3, 4, 4, 5, 16 and B: 2, 3, 5, 5, 6, 7, 8. The crew prefers a lower median and smaller IQR. ${GROUPS}`, [
      "Which recommendation follows the crew's criteria for these trials?",
      "Compare the median times first, then the middle-half widths. Check that your recommendation uses both criteria.",
      "Find lower median and smaller IQR. Pick the trial report.",
      "Use the same slots in each row to compare center and middle-half width. Select the report that states both comparisons.",
      "Give the learner two seven-slot boards and a short definition card for each measure. Let them direct the two comparisons. Read the report cards in order without recommending a layout.",
    ], [], { type: "multiple_choice", choices: ["B lower, B tighter", "A lower, A tighter", "A lower, B tighter"], key: 1 }),
  lesson("distribution-summative", "Report the center and spread separately", DISTRIBUTION, "summative", "transit-model",
    `A campus study logged seven wait times in minutes for each route. A: 8, 9, 10, 11, 12, 13, 30. B: 5, 7, 8, 10, 12, 14, 16. ${GROUPS}`, [
      "Select the report with the lower median and the smaller IQR in that order. In the options, tighter means smaller IQR.",
      "Mark the fourth values and compare them. Then compare the two differences Q3 − Q1. Choose the option with both correct results.",
      "Lower median first. Smaller IQR second. Choose both.",
      "Select a report after independently comparing the middle locations and middle-half widths. Tighter means smaller IQR.",
      "Read or lay out the two ordered sets with equally sized slots. Let the learner direct the middle and quartile checks. Scan the three combined reports in order and wait for confirmation.",
    ], [], { type: "multiple_choice", choices: ["A lower, A tighter", "B lower, B tighter", "B lower, A tighter"], key: 2, rubric: rubric(
      ["center", "Identify which route has the lower median wait.", "No median comparison is indicated.", "Selects A as having the lower median.", "Selects B as having the lower median, with 10 minutes versus 11."],
      ["spread", "Identify which route has the smaller IQR.", "No middle-half comparison is indicated.", "Selects B as having the smaller IQR.", "Selects A as having the smaller IQR, with 4 minutes versus 7."],
    ) }),

  lesson("intersection-model", "Look for every place the outputs agree", INTERSECTION, "instruction", "paired-curves",
    CROSSING_MODEL, [
      "An intersection has equal outputs at the same input. From t = 1 to 2, f goes from above g to below it. From 4 to 5, f goes from below g to above it. Because the curves are continuous, each interval contains an intersection. The shape shows one on each side of t = 3, so retain both intervals.",
      "At each input compare f(t) with 2. Mark above or below. Track both places where the order switches, then check both against the graph.",
      "Same input, same output. Find both crossings. Trace one on each side of 3.",
      "Track the solid and dashed paths on the same axes. Indicate the two intervals where the paths meet, keeping both in the record.",
      "Use raised axes with a smooth curved line and a distinct dashed-texture line. Preserve the 0-to-6 input scale. Let the learner trace from left to right, pause at each contact, and revisit either crossing.",
    ], ["crossing-plot"]),
  lesson("intersection-worked", "Work two brackets and check equal outputs", INTERSECTION, "guided_practice", "practice-crossing-checks",
    "For a separate model on 0 ≤ x ≤ 4, f(x) = (x − 2)² and g(x) = 1. Both are continuous. The graph has one crossing on each side of 2. Values of f at 0.9, 1.1, 2.9 and 3.1 are 1.21, 0.81, 0.81 and 1.21.", [
      "Compare f with g at each endpoint. From 0.9 to 1.1, f changes from above 1 to below 1, so the first crossing is inside that bracket. From 2.9 to 3.1 it changes from below to above, so retain a second bracket. Test x = 1 and x = 3 in the rule: both give f = 1, equal to g. Report both inputs, 1.0 and 3.0 to the nearest tenth. Equality concerns outputs at the same input, not two nearby points with different inputs.",
      "Follow the comparison with 1 at all four endpoints. Keep both brackets, then follow the two exact output checks.",
      "Two brackets, then two equal-output checks. Trace why both inputs stay in the answer.",
      "Track input and output cards together. Follow the above-below comparisons on both sides before the check at 1 and 3.",
      "Read the complete model using two large bracket strips. Place the paired endpoint values, model comparisons with 1, and show the two substitutions. Keep each input beside its own output and allow replay without requiring a spoken response.",
    ]),
  lesson("intersection-guide", "Refine both intervals to a stated precision", INTERSECTION, "guided_practice", "paired-curves",
    "For f(t) = (t − 3)² and g(t) = 2 on 0 ≤ t ≤ 6, f(1.55) = 2.1025, f(1.65) = 1.8225, f(4.35) = 1.8225, and f(4.45) = 2.1025. Each interval has one crossing and both functions are continuous.", [
      "Select both intersection inputs rounded to the nearest tenth. The left root lies strictly between 1.55 and 1.65, and the right root lies strictly between 4.35 and 4.45.",
      "Compare each f value with 2. Identify one bracket on each side, then choose the tenths value inside each rounding interval.",
      "Compare with 2. Keep both brackets. Pick two tenths values.",
      "Track the four input cards with their paired outputs. Select a report that keeps one intersection in each bracket and rounds each to a tenth.",
      "Build two raised short scales, one from 1.55 to 1.65 and one from 4.35 to 4.45. Mark the supplied endpoints and their output comparisons with 2. Let the learner inspect each scale before scanning the three answer cards.",
    ], ["refine-model"], { type: "multiple_choice", choices: ["1.6 and 4.4", "1.6 only", "1.7 and 4.5"], key: 0 }),
  draw("intersection-draw", "Record both solutions and the checks", INTERSECTION, "solver-checks",
    "For 0 ≤ x ≤ 4, f(x) = (x − 2)² and g(x) = 3 are continuous, with one crossing on each side of x = 2. A refinement table gives f(0.25) = 3.0625, f(0.35) = 2.7225, f(3.65) = 2.7225, and f(3.75) = 3.0625.",
    "Sketch the two curves or a comparison number line. Mark a bracket for each solution and show the comparison of f with g at both ends. Report both inputs to the nearest tenth and check the approximate outputs at those inputs.",
    "Make one small input line for each crossing. Mark its two table endpoints and compare each output with 3. Give a tenths estimate inside each bracket. Use the rule to compare the two outputs at each estimate.",
    rubric(
      ["both-solutions", "Retain both brackets and round both input estimates correctly.", "Neither solution is bracketed correctly.", "One solution is bracketed and estimated correctly or one estimate has a rounding error.", "Marks 0.25 < x < 0.35 and 3.65 < x < 3.75 and reports 0.3 and 3.7."],
      ["output-check", "Check the meaning and quality of each estimated intersection.", "Compares unrelated inputs or makes no output comparison.", "Compares outputs at only one estimate or treats approximation as exact equality.", "At both estimates shows f = 2.89 compared with g = 3 and explains that the 0.11 output difference reflects approximation."],
    )),
  lesson("intersection-practice", "Keep the second crossing in the result", INTERSECTION, "independent_practice", "sensor-models",
    "Two theoretical sensor rules are f(t) = (t − 2)² and g(t) = 2 on 0 ≤ t ≤ 4. The functions are continuous, with one crossing on each side of 2. Table values of f at 0.55, 0.65, 3.35, and 3.45 are 2.1025, 1.8225, 1.8225, and 2.1025, respectively.", [
      "Choose all intersection inputs to the nearest tenth.",
      "Check the output order at both ends of each bracket. Keep one estimate from each bracket and round each to a tenth.",
      "Find both brackets. Pick both inputs to tenths.",
      "Compare every supplied output with 2. Select a card containing an estimate for each crossing.",
      "Present four input-and-output cards in the same order as the table. Use two raised bracket strips and let the learner direct comparisons with 2. Read the three answer cards at the same pace.",
    ], ["sensor-refinement"], { type: "multiple_choice", choices: ["0.6 only", "0.6 and 3.4", "0.7 and 3.5"], key: 1 }),
  lesson("intersection-check", "Notice a contact without an order switch", INTERSECTION, "formative_check", "touching-curves",
    "For 0 ≤ x ≤ 4, f(x) = (x − 2)² and g(x) = 0. The table gives f(1) = 1, f(2) = 0, and f(3) = 1. The graph is a U-shaped curve touching the horizontal line at x = 2.", [
      "Which conclusion follows even though the curve stays above the line on both sides?",
      "Compare both outputs at x = 2. Use equality itself, rather than requiring the above-below order to switch.",
      "At 2, compare both outputs. Does touching count?",
      "Trace the contact point and compare its two outputs. Select the conclusion that follows.",
      "Use a raised U-shaped curve that meets a horizontal strip at its lowest point. Keep the labeled inputs 1, 2, and 3 available. Let the learner trace the contact and compare the two values before scanning choices.",
    ], [], { type: "tap", choices: ["No switch, no root", "Every x is a root", "x = 2 is a root"], key: 2 }),
  lesson("intersection-reteach", "Compare output columns through the whole domain", INTERSECTION, "reteach", "paired-curves",
    "For 2 ≤ t ≤ 6, f(t) = (t − 4)² and g(t) = 1. At t = 2, 3, 4, 5, and 6, f has values 4, 1, 0, 1, and 4, respectively.", [
      "Keep the g column beside f. At t = 3 the outputs both equal 1. Continue scanning. At t = 5 they are equal again. List t = 3 and t = 5. Check each by substituting the same input into both rules.",
      "Scan the input column from 2 through 6. Put a marker on every row where f equals 1. Then copy all marked inputs into the answer record.",
      "Scan all rows. Equal at 3. Equal at 5. Keep both.",
      "Track the entire column. Indicate each equality row and check that both input markers reach the final record.",
      "Use a wide five-row table with a fixed g-value card of 1 beside each f value. Model the first match and continue scanning with the learner. Use distinct fixed markers to retain both equal-input rows.",
    ]),
  lesson("intersection-transfer", "Compare two software response curves", INTERSECTION, "transfer", "software-response",
    "A software test compares f(x) = x² with g(x) = x + 3 for −2 ≤ x ≤ 3. Both are continuous and have exactly two intersections in this domain. At x = −1.35, −1.25, 2.25, and 2.35, f − g is 0.1725, −0.1875, −0.1875, and 0.1725, respectively.", [
      "The difference changes sign in each pair of neighboring inputs. Select both intersection estimates to the nearest tenth.",
      "Locate the negative-input bracket and then the positive-input bracket. Round one root from each to a tenth.",
      "Keep the negative root and the positive root. Pick both tenths values.",
      "Trace the two brackets on a number line with zero visible. Select an answer card that retains both signs and both crossings.",
      "Use a raised number line that includes −2 through 3. Mark the four supplied inputs and label the signs of f − g with different textures. Let the learner explore each pair before the three result cards are read in order.",
    ], [], { type: "multiple_choice", choices: ["−1.3 and 2.3", "1.3 and 2.3", "−1.4 and 2.4"], key: 0 }),
  lesson("intersection-summative", "Approve a complete numerical intersection report", INTERSECTION, "summative", "curve-calibration",
    "A mathematical calibration model compares f(t) = (t − 4)² and g(t) = 5 on 0 ≤ t ≤ 8. Both are continuous, with one crossing on each side of 4. At t = 1.75, 1.85, 6.15, and 6.25, f is 5.0625, 4.6225, 4.6225, and 5.0625, respectively.", [
      "Choose a report that retains every intersection and rounds each input to the nearest tenth.",
      "Compare f with 5 at the endpoints of both intervals. Check completeness and precision separately before selecting.",
      "Two crossings. Round both inputs to tenths. Pick the report.",
      "Use the two bracket pairs to check the left estimate and the right estimate. Select the report that keeps both with the requested precision.",
      "Provide two raised bracket strips, 1.75–1.85 and 6.15–6.25, with the supplied output cards. Allow the learner to direct each comparison with 5. Scan all report cards equally without selecting an estimate for them.",
    ], [], { type: "multiple_choice", choices: ["1.9 and 6.2", "1.8 only", "1.8 and 6.2"], key: 2, rubric: rubric(
      ["left-estimate", "Use the left bracket to report the first solution to a tenth.", "No estimate for the left bracket is selected.", "Selects 1.9, outside the required rounding result.", "Selects 1.8, supported by the bracket between 1.75 and 1.85."],
      ["all-solutions", "Retain the second solution with the requested precision.", "Omits the right-hand crossing.", "Retains a second crossing without identifying its tenths value.", "Retains the right estimate of 6.2 along with the left-hand solution."],
    ) }),
];

const draft: Omit<ContentPack, "review"> = {
  id: "math-9-12-fall-2026",
  title: "Mathematics · Grades 9–12 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "9",
  skillGraphRefs: ["ccss-math-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 7000 },
  levelAdaptations: {
    STANDARD: {
      description: "Compare algebraic rules, annotate geometric correspondences, analyze distributions, and refine intersection estimates across four lessons in the high-school band.",
      supports: ["tables or original diagrams alongside symbols", "calculators for arithmetic checks"], responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Keep complete givens while organizing one comparison at a time. Use blank tables, partner rows, or number lines to record mathematical reasoning.",
      supports: ["one-step comparisons with source values visible", "unfilled organizers for original work"], responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use short action cues with full source data. Respond through selection to demonstrate the same mathematical comparison without an oral explanation.",
      supports: ["short cue beside the full data", "calculator and labeled operation cards"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Track marked values, shapes, and curves using gaze, reach, pointing, or partner scanning. Select an interpretation in a stable option order.",
      supports: ["fixed scan order with a confirmed access signal", "static tables or raised representations"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Use facilitator-led tactile models and paired-value strips at the same mathematical target. Record intentional selections as recognition evidence.",
      supports: ["large fixed textures and whole-piece boards", "unhurried comparison with the learner's established signal"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [
    { id: "archive-table", kind: "inline_svg", src: table("Archive storage in MB", [["Week", 0, 1, 2, 3], ["A", 12, 18, 24, 30], ["B", 8, 12, 18, 27]]), alt: "At weeks 0, 1, 2, 3, A uses 12, 18, 24, 30 MB and B uses 8, 12, 18, 27 MB. The week columns are equally spaced." },
    { id: "archive-downloads", kind: "inline_svg", src: table("Storage at equal checkpoints", [["Step", 0, 1, 2, 3], ["MB", 80, 100, 125, 156.25]]), alt: "A table lists steps 0 through 3 with storage 80, 100, 125, and 156.25 MB." },
    { id: "triangle-profiles", kind: "inline_svg", src: triangles("Support profiles, schematic", ["A", "B", "C"], ["D", "E", "F"]), alt: "Two triangle sketches labeled ABC and DEF. A and D each have one angle arc. B and E each have two arcs. C and F are unmarked. Use the lengths in the prompt." },
    { id: "triangle-templates", kind: "inline_svg", src: triangles("Template correspondence, schematic", ["J", "K", "L"], ["R", "P", "Q"]), alt: "The first triangle's vertices are J at the left, K at the right, and L at the top. The second has R at the left, P at the right, and Q at the top. J and R share one angle arc; K and P share two." },
    { id: "export-dots", kind: "inline_svg", src: dotPlot("Media export times", [4, 5, 5, 6, 7, 7, 8], [4, 5, 6, 6, 7, 8, 32]), alt: "Two dot rows on a common seconds scale from 0 to 35. A has values 4, 5, 5, 6, 7, 7, 8. B has 4, 5, 6, 6, 7, 8, 32, with 32 separated from its cluster." },
    { id: "preview-dots", kind: "inline_svg", src: dotPlot("Preview tool times", [11, 12, 13, 14, 15, 16, 32], [8, 10, 12, 15, 16, 20, 21]), alt: "A shared seconds scale shows A at 11, 12, 13, 14, 15, 16, 32 and B at 8, 10, 12, 15, 16, 20, 21. The long A time remains visible." },
    { id: "crossing-plot", kind: "inline_svg", src: crossingPlot(), alt: "On input t from 0 to 6, a solid U-shaped curve f(t) = (t − 3) squared has its lowest point at (3,0). A dashed horizontal line g(t) = 2 meets it on both sides of 3. The vertical axis shows output values." },
    { id: "refine-model", kind: "inline_svg", src: table("Refining f(t) = (t − 3)² against 2", [["t", "f(t)", "g(t)"], [1.55, 2.1025, 2], [1.65, 1.8225, 2], [4.35, 1.8225, 2], [4.45, 2.1025, 2]]), alt: "A comparison table with t, f(t), g(t). Rows are 1.55, 2.1025, 2; 1.65, 1.8225, 2; 4.35, 1.8225, 2; and 4.45, 2.1025, 2." },
    { id: "sensor-refinement", kind: "inline_svg", src: table("Refining f(t) = (t − 2)² against 2", [["t", "f(t)", "g(t)"], [0.55, 2.1025, 2], [0.65, 1.8225, 2], [3.35, 1.8225, 2], [3.45, 2.1025, 2]]), alt: "A comparison table with t, f(t), g(t). Rows are 0.55, 2.1025, 2; 0.65, 1.8225, 2; 3.35, 1.8225, 2; and 3.45, 2.1025, 2." },
  ],
  activities,
};

export const math912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [GROWTH, SIMILAR, DISTRIBUTION, INTERSECTION],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four lessons cover repeated growth, triangle similarity, distribution comparisons, and numerical intersections. The queue seal is a content-integrity attestation awaiting curriculum-owner review.",
});
