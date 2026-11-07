import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const force = "ngss.HS-PS2-1";
const energy = "ngss.HS-PS3-1";
const waves = "ngss.HS-PS4-1";
const carbon = "ngss.HS-ESS3-6";
const date = "2026-11-07T00:00:00Z";

function table(id: string, title: string, headings: string[], rows: string[][]): Asset {
  const cellWidth = 145;
  const width = Math.max(420, 24 + headings.length * cellWidth);
  const height = 73 + rows.length * 30;
  const lines = [headings, ...rows].map((row, i) => {
    const y = 39 + i * 30;
    const cells = row.map((value, col) =>
      `<text x="${23 + col * cellWidth}" y="${y + 20}">${value}</text>`,
    ).join("");
    const background = i === 0 ? "#cfdfec" : i % 2 ? "#edf3f6" : "#f8fafb";
    return `<rect x="12" y="${y}" width="${width - 24}" height="30" fill="${background}" stroke="#61758a"/>${cells}`;
  }).join("");
  const record = rows.map(row => row.map((value, i) => `${headings[i]}: ${value}`).join(", ")).join(". ");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#fff"/><g font-family="sans-serif" font-size="14" fill="#152b3c"><text x="15" y="25" font-size="17" font-weight="bold">${title}</text>${lines}</g></svg>`,
    alt: `${title}. ${record}.`,
  };
}

const carts = table("spark-hs-cart-record", "Virtual cart trials", ["Trial", "Mass (kg)", "Net force (N)", "Measured a (m/s²)"], [
  ["A", "0.50", "1.20", "2.30 ± 0.20"],
  ["B", "1.00", "1.20", "1.20 ± 0.20"],
  ["C", "1.00", "2.40", "2.10 ± 0.20"],
]);
const ledger = table("spark-hs-energy-ledger", "Cart and spring energy ledger", ["Energy store", "Change (J)"], [
  ["Cart motion", "−32"],
  ["Spring elastic", "+19"],
  ["Thermal", "unknown"],
]);
const stringRecord = table("spark-hs-wave-record", "Wave across a stationary join in a string", ["Segment", "Frequency (Hz)", "Wavelength (m)"], [
  ["Light string", "8.0", "0.60"],
  ["Heavy string", "8.0", "0.35"],
]);
const carbonRecord = table("spark-hs-carbon-ledger", "Carbon box model with two emissions inputs", ["Run and step", "Air stock", "Ocean stock", "Transfer this step"], [
  ["Both at start", "80", "60", "—"],
  ["E = 12, step 1", "87", "65", "5"],
  ["E = 24, step 1", "99", "65", "5"],
  ["E = 12, step 2", "93.5", "70.5", "5.5"],
  ["E = 24, step 2", "114.5", "73.5", "8.5"],
]);
const workedCart = table("spark-hs-worked-cart", "Analogous cart prediction and measurement", ["Mass (kg)", "Net force (N)", "Measured a (m/s²)"], [
  ["1.50", "3.00", "2.00 ± 0.20"],
]);
const workedEnergy = table("spark-hs-worked-energy", "Analogous isolated energy ledger", ["Store", "Change (J)"], [
  ["Motion", "−45"], ["Elastic", "+28"], ["Thermal", "unknown"],
]);
const workedWave = table("spark-hs-worked-wave", "Analogous joined-string measurement", ["Segment", "Frequency (Hz)", "Wavelength (m)"], [
  ["X", "6.0", "0.50"], ["Y", "6.0", "0.75"],
]);
const workedCarbon = table("spark-hs-worked-carbon", "Analogous two-step carbon calculation", ["Step", "Starting air", "Starting ocean", "Emissions"], [
  ["1", "90", "50", "16"], ["2", "96", "60", "16"],
]);

const cartData = "Cart A: mass 0.50 kg, net force 1.20 N, measured acceleration 2.30 ± 0.20 m/s². B: 1.00 kg, 1.20 N, 1.20 ± 0.20 m/s². C: 1.00 kg, 2.40 N, 2.10 ± 0.20 m/s².";
const energyData = "No energy crosses the system boundary during this interval. The cart loses 32 J of kinetic energy and the spring gains 19 J of elastic energy. The thermal change is unknown. These are the only modeled stores.";
const waveData = "A driver sends waves through light and heavy sections of a string joined at a stationary boundary. Light: 8.0 Hz and 0.60 m. Heavy: 8.0 Hz and 0.35 m.";
const carbonData = "In this simplified model, each step uses its starting air and ocean stocks. The transfer to ocean is k × (air − ocean). Next air equals starting air plus emissions minus transfer. Next ocean equals starting ocean plus transfer. Stocks and emissions are in index units. Both runs start at air 80 and ocean 60, with k = 0.25. One adds 12 emissions units each step and the other adds 24.";

type Cues = readonly [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type Criterion = readonly [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...criteria: [Criterion, Criterion]): Rubric {
  return {
    criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
      id, description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function access(context: string, [supported, low, nonverbal, pre]: Cues): NonNullable<Activity["adaptations"]> {
  const prompt = (cue: string) => `${context}\n\n${cue}`;
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: { prompt: prompt(supported), responseMode: "selection", supports: ["Keep units visible.", "Read one step at a time."] },
      LOW_VERBAL: { prompt: prompt(low), responseMode: "selection", supports: ["Keep all data available.", "Accept a nonspoken selection."] },
      NON_VERBAL: { prompt: prompt(nonverbal), responseMode: "selection", supports: ["Keep the choices in stable positions.", "Use the learner’s usual response signal."] },
      PRE_SYMBOLIC: { prompt: prompt(`Facilitator: ${pre}`), responseMode: "selection", supports: ["Use full-size relief boards with no loose small parts.", "Scan the full options in displayed order and confirm the learner’s signal."] },
    },
  };
}

function present(
  id: string, skillId: string, title: string, phase: "instruction" | "guided_practice" | "reteach",
  asset: Asset, context: string, prompt: string, cues: Cues,
): Activity {
  return {
    id, skillId, title, type: "narration", phase, difficulty: "intro",
    prompt: `${context}\n\n${prompt}`, assetRefs: [asset.id],
    tags: ["representation:symbolic"],
    adaptations: access(`${context}\n\n${prompt}`, cues),
    evidenceClaim: { demand: "unscored_expression", note: "This worked example models the reasoning. Record participation without scoring." },
  };
}

interface Selection {
  id: string;
  skillId: string;
  title: string;
  phase: "guided_practice" | "independent_practice" | "formative_check" | "transfer" | "summative";
  context: string;
  prompt: string;
  labels: readonly [string, string, string];
  key: 0 | 1 | 2;
  asset?: Asset;
  contextTag?: string;
  rubric?: Rubric;
}

function select(item: Selection, cues: Cues): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title, phase: item.phase,
    type: item.phase === "guided_practice" ? "match" : item.phase === "formative_check" ? "tap" : "multiple_choice",
    difficulty: item.phase === "transfer" ? "stretch" : "core",
    prompt: `${item.context}\n\n${item.prompt}`,
    choices: item.labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === item.key })),
    ...(item.asset ? { assetRefs: [item.asset.id] } : {}),
    ...(item.contextTag ? { tags: [`context:${item.contextTag}`] } : {}),
    ...(item.rubric ? { rubric: item.rubric } : {}),
    adaptations: access(item.context, cues),
    evidenceClaim: { demand: "recognition", note: "The choice shows recognition of an evidence-based result, without showing independently generated reasoning." },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "science-9-12-fall-2026",
  title: "Science · Grades 9–12 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "9",
  skillGraphRefs: ["ngss-science-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { extraThinkingTimeMs: 7000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Use data, equations, and virtual models to test a claim. Show relationships using a model ledger.",
      supports: ["labeled data tables with units", "blank ledger for drawing and calculation"], responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Keep the data and reference model available, with one calculation or comparison at a time.",
      supports: ["separate a calculation from the decision it supports", "blank ledger without a completed formula"], responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use compact cues, stable data, and a selected response to show the result of a calculation or comparison.",
      supports: ["short action cues", "no speech required"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Use a stable visual layout or partner-assisted scan to select a result and show how two records compare.",
      supports: ["fixed order", "time to inspect the complete record"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Explore large raised tables and model pathways. A facilitator reads all data and gives equal time for each deliberate choice.",
      supports: ["fixed markers on one-piece boards", "neutral read-aloud and established response signal"], responseModes: ["selection", "gesture"],
    },
  },
  assets: [carts, ledger, stringRecord, carbonRecord, workedCart, workedEnergy, workedWave, workedCarbon],
  activities: [
    present(
      "spark-hs-force-model", force, "Compare a prediction with an uncertainty interval", "instruction", carts,
      `${cartData} For A, net force divided by mass gives 2.40 m/s². The measured interval runs from 2.10 to 2.50 m/s², so it includes the prediction.`,
      "Keep the measured central value separate from the interval. Agreement within this interval supports the model for this trial. One trial does not establish the model for every condition.",
      [
        "Find A’s mass and force, then trace the division. Locate the prediction on the measured interval.",
        "Divide force by mass. The prediction is inside A’s interval.",
        "Track A’s predicted value and its position between the lower and upper bounds. Signal to replay either step.",
        "Present a large raised row for A and a raised interval strip. Read its limits and indicate where the prediction lies in the worked example.",
      ],
    ),
    present(
      "spark-hs-force-worked", force, "Work through a new force prediction and interval", "guided_practice", workedCart,
      "An analogous virtual cart has mass 1.50 kg and net force 3.00 N. Its measured acceleration is 2.00 ± 0.20 m/s². The force–mass model predicts a = F/m.",
      "Divide 3.00 N by 1.50 kg to predict 2.00 m/s². Calculate the lower bound as 2.00−0.20=1.80 and the upper bound as 2.00+0.20=2.20 m/s². The prediction lies between these bounds, so this record agrees with the model within the stated interval. This comparison supports this trial without settling every possible condition.",
      [
        "Follow the force-over-mass calculation, then construct both interval ends before making the agreement judgment.",
        "Prediction 2.00. Bounds 1.80 and 2.20. Trace why the prediction is inside.",
        "Track the calculated prediction and both measured bounds on separate rows. Follow the modeled conclusion.",
        "Model the division and both signed interval calculations on a broad board. Place the predicted mark between the bounds and read the limited conclusion. Offer a replay.",
      ],
    ),
    select({
      id: "spark-hs-force-guide", skillId: force, title: "Predict Cart B’s acceleration", phase: "guided_practice",
      context: cartData, asset: carts,
      prompt: "Use a = F/m. Which predicted acceleration goes with Cart B?",
      labels: ["0.83 m/s²", "1.20 m/s²", "2.40 m/s²"], key: 1,
    }, [
      "Locate B. Read its net force and mass, then divide force by mass.",
      "Use B. Divide net force by mass.",
      "Inspect B’s net force and mass and compare the prediction choices.",
      "On a wide raised table, isolate B’s row without covering its data. Read the force and mass. Scan the three predicted values with their units.",
    ]),
    select({
      id: "spark-hs-force-practice", skillId: force, title: "Test a new cart prediction", phase: "independent_practice",
      context: "In a new simulation a 0.75 kg cart has a net force of 1.80 N. Its measured acceleration is 2.10 ± 0.10 m/s².",
      prompt: "Choose the model prediction and decide whether it is inside the measured interval.",
      labels: ["2.4, outside", "2.4, inside", "1.35, inside"], key: 0,
    }, [
      "Calculate the prediction. Compute the interval separately and choose the pair that matches.",
      "Find prediction. Check the interval. Pick both.",
      "Use both the force–mass record and the uncertainty record. Select a prediction and interval judgment together.",
      "Offer a large row for force and mass and a separate line for the measurement and margin. Read the complete data. Scan each prediction-and-judgment pair without identifying the bounds.",
    ]),
    select({
      id: "spark-hs-force-check", skillId: force, title: "Isolate the effect of mass", phase: "formative_check",
      context: cartData, asset: carts,
      prompt: "Which pair changes mass while keeping net force constant?",
      labels: ["B and C", "A and C", "A and B"], key: 2,
    }, [
      "Check which pair shares a force value. Verify that the masses in that pair differ.",
      "Same force. Different mass. Pick a pair.",
      "Compare both columns for each pair and select the controlled comparison.",
      "Use a large fixed raised table with separate marks for the mass and force columns. Read the values neutrally and scan the trial pairs.",
    ]),
    present(
      "spark-hs-force-reteach", force, "Check the bounds instead of rounding away disagreement", "reteach", carts,
      `${cartData} For C the predicted acceleration is 2.40 m/s². The upper measurement bound is 2.30 m/s² and the lower bound is 1.90 m/s². The prediction lies above the interval.`,
      "Use the stated margin to decide whether the prediction agrees. A mismatch calls for checking the setup and uncertainty rather than changing the result by rounding.",
      [
        "Mark the central value first, then its two bounds. Locate 2.40 after the upper bound.",
        "Upper bound 2.30. Prediction 2.40. The prediction is outside.",
        "Inspect the predicted mark and both end marks. Signal to replay the comparison.",
        "Present a wide raised strip for C with fixed interval ends. Trace the position of the prediction beyond the upper end, and offer to repeat the comparison.",
      ],
    ),
    select({
      id: "spark-hs-force-transfer", skillId: force, title: "Predict a cart’s response to a larger force", phase: "transfer",
      context: "A model warehouse cart has constant mass. Its first trial uses a net force of 3 N and the model predicts 1.5 m/s². A second trial uses 6 N under otherwise identical conditions.",
      contextTag: "warehouse-cart-simulation", prompt: "What acceleration does the same force–mass model predict in the second trial?",
      labels: ["0.75 m/s²", "1.50 m/s²", "3.00 m/s²"], key: 2,
    }, [
      "Compare the two forces at the same mass. Use that factor to predict the acceleration.",
      "Same mass. Force changes. Pick the prediction.",
      "Inspect the two trial forces and the first acceleration. Select the predicted second acceleration.",
      "Use a wide fixed two-trial board. Read both forces and the first acceleration, then scan the predicted values without modeling the calculation.",
    ]),
    select({
      id: "spark-hs-force-summative", skillId: force, title: "Assess a model for a test cart", phase: "summative",
      context: "An automated cart test uses mass 2.0 kg and net force 3.0 N. The measured acceleration is 1.40 ± 0.15 m/s².",
      prompt: "Which pair gives the predicted acceleration in m/s² and its position relative to the measurement interval?",
      labels: ["1.50, inside", "1.50, outside", "0.67, outside"], key: 0,
      rubric: rubric(
        ["predict-a", "Recognize the acceleration calculated from net force and mass.", "Selects the inverse ratio.", "Identifies a useful quantity without selecting a prediction.", "Selects 1.50 m/s²."],
        ["compare-bounds", "Use the measurement margin to judge agreement.", "Pairs a wrong prediction with an interval judgment.", "Finds the right prediction but places it outside the measured interval.", "Selects that 1.50 m/s² is inside the interval."]),
    }, [
      "Check prediction and agreement separately before choosing a pair.",
      "Pick prediction plus inside or outside.",
      "Inspect both records and select a complete prediction and interval judgment.",
      "Use separate fixed data areas for net force, mass, and measured acceleration with its margin. Scan each paired answer neutrally after reviewing all data.",
    ]),
    present(
      "spark-hs-energy-model", energy, "Balance signed changes in an isolated model", "instruction", ledger,
      `${energyData} The changes must sum to zero. Enter −32 in cell B2 and +19 in B3. The unknown thermal change is −(−32 + 19) = +13 J, so the thermal store gains energy.`,
      "The negative sign outside the sum means the missing change has the opposite sign from the sum of the known changes.",
      [
        "Follow the loss and gain into the two cells, then check that −32 + 19 + 13 equals zero.",
        "Known sum: −13 J. Missing change: +13 J. Total zero.",
        "Track the three signed changes and the zero-sum check. Signal to replay the loss, gain, or balance.",
        "Offer one large fixed card for each store with a raised sign and number. Trace how the known changes add to −13 and how adding +13 returns the total to zero.",
      ],
    ),
    present(
      "spark-hs-energy-worked", energy, "Work through a different signed energy ledger", "guided_practice", workedEnergy,
      "An analogous isolated model includes all changing stores. Motion energy changes by −45 J, elastic energy by +28 J, and thermal energy by an unknown amount. No energy crosses the boundary.",
      "Add the known changes: −45+28=−17 J. The missing change must be the opposite, +17 J, so that −45+28+17=0 J. In a spreadsheet with the known changes in B2 and B3, =-(B2+B3) gives that reusable balance rule. It uses signed changes rather than adding their magnitudes.",
      [
        "Follow the known signed sum, its opposite, and the final zero-sum check. Then connect the same steps to the cell formula.",
        "Known sum −17. Missing +17. Total zero. Trace the cell rule.",
        "Track both signed inputs, their sum, the reversed sign, and the final ledger check.",
        "Model the two input cells on a broad board, a grouping frame for their sum, and the outside minus. Read the numerical result and its zero-sum check, then offer a replay.",
      ],
    ),
    select({
      id: "spark-hs-energy-guide", skillId: energy, title: "Match the ledger row to the missing change", phase: "guided_practice",
      context: energyData, asset: ledger,
      prompt: "The total change in the modeled stores is zero. Which signed change belongs in the thermal row?",
      labels: ["−13 J", "+51 J", "+13 J"], key: 2,
    }, [
      "Add the two known changes. Pick the change that would bring that sum to zero.",
      "Find the known sum. Pick its opposite.",
      "Compare both signed entries. Select a missing value that balances the ledger.",
      "Present the two signed numbers on a fixed board with a blank thermal row. Scan each signed candidate and record the learner’s selection before checking the total.",
    ]),
    select({
      id: "spark-hs-energy-practice", skillId: energy, title: "Close a second energy ledger", phase: "independent_practice",
      context: "An energy-isolated model tracks just three stores. A flywheel loses 36 J of motion energy. A spring gains 21 J. The third change is thermal.",
      prompt: "Which signed thermal change balances the model?",
      labels: ["+15 J", "−15 J", "+57 J"], key: 0,
    }, [
      "Use one signed number for each supplied change. Select the thermal change that closes the ledger.",
      "Keep both signs. Pick the missing change.",
      "Inspect the two known stores and select the signed entry for the missing store.",
      "Use three large labeled store spaces with fixed signs for the known entries and a blank thermal row. Scan the three possible entries without evaluating the sum.",
    ]),
    {
      id: "spark-hs-energy-draw", skillId: energy, title: "Build a reusable spreadsheet rule",
      type: "draw", phase: "independent_practice", difficulty: "stretch",
      prompt: "Sketch a spreadsheet with signed joule changes. A sealed model accounts for all energy in three stores and no energy crosses its boundary. Label column B as change in joules and enter numbers only: B2 is −48 for motion and B3 is +31 for elastic energy. Write a formula in B4 that uses the two cell addresses to calculate the thermal change, then show its value and verify the three changes sum to zero. Use a sketch or write the expression in a blank ledger.",
      rubric: rubric(
        ["cell-formula", "Write a reusable expression for the missing change.", "Uses no formula connecting both given cells.", "Uses both cells but gives the known sum rather than its opposite.", "Writes =−(B2+B3) or an equivalent cell expression."],
        ["zero-sum-check", "Calculate and verify the signed result in joules.", "Omits the result or gives a value inconsistent with the signed inputs.", "Calculates +17 J but omits the zero-sum check.", "Shows +17 J and verifies −48 + 31 + 17 = 0 J."]),
      evidenceClaim: { demand: "independent_generation", note: "The learner constructs and checks a reusable calculation; the drawing alone does not run a spreadsheet." },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "This isolated model tracks all three energy stores, with no energy crossing the boundary. Draw a three-row ledger with column B labeled change in joules. Enter numeric values −48 in B2 for motion and +31 in B3 for elastic energy. B4 is the unknown thermal change. Write a formula in B4 that refers to B2 and B3. Calculate its value and check the signed sum of all three entries.",
            responseMode: "drawing",
            supports: ["Use a blank ledger without formulas.", "Keep both signs and units visible."],
          },
        },
      },
    },
    select({
      id: "spark-hs-energy-check", skillId: energy, title: "Check whether a complete ledger balances", phase: "formative_check",
      context: "A model says no energy crosses the boundary. It claims to include every store. Its recorded changes are −24 J, +12 J, and +5 J.",
      prompt: "What do the recorded entries show?",
      labels: ["Sum 0; balances", "Sum −7; not zero", "Sum +7; not zero"], key: 1,
    }, [
      "Add all three signed changes. Compare the result with zero before choosing.",
      "Add the signed changes. Pick the result.",
      "Select the conclusion that matches the signed total of all three entries.",
      "Offer three large store labels with their signed values and a blank total space. Read each full option after the learner reviews the entries.",
    ]),
    present(
      "spark-hs-energy-reteach", energy, "Make the missing change the opposite of the known sum", "reteach", ledger,
      `${energyData} In the example ledger the cart is B2 and the spring is B3. For the thermal row, a reusable spreadsheet formula is =-(B2+B3). The inner sum is −13 J and the outside minus gives +13 J.`,
      "Changing an input cell changes the known sum. The rule still balances the three entries.",
      [
        "Check the inner sum first. Apply the outside minus, then add the result to the known changes.",
        "Inside: −13 J. Outside minus: +13 J.",
        "Track the B2 and B3 cells in the formula and follow the sign change to the thermal row.",
        "Use large fixed labels for the cells and a grouping frame for B2 plus B3. Model the inner sum and then reverse its sign to get the unknown change.",
      ],
    ),
    select({
      id: "spark-hs-energy-transfer", skillId: energy, title: "Account for energy in a model of a sled and Earth", phase: "transfer",
      context: "An energy-isolated sled-and-Earth model has three changing stores. The sled’s kinetic energy falls by 24 J. Gravitational energy rises by 9 J. Internal energy accounts for the remaining change.",
      contextTag: "sled-earth-energy", prompt: "Which internal change makes the energy budget consistent?",
      labels: ["−33 J", "−15 J", "+15 J"], key: 2,
    }, [
      "Use signs to represent the kinetic and gravitational changes. Choose an internal change that makes the total zero.",
      "Use the loss and gain. Pick the internal change.",
      "Check the two known stores and select the signed change that balances the three-store model.",
      "Show a fixed sled-and-Earth model beside its two signed ledger entries. Keep the internal entry blank while scanning the three candidates.",
    ]),
    select({
      id: "spark-hs-energy-summative", skillId: energy, title: "Choose a complete energy record",
      phase: "summative", context: "A virtual motor and elastic mechanism form an energy-isolated model with three stores. Motion energy falls by 24 J and elastic energy rises by 17 J. The remaining change is thermal.",
      prompt: "Which record gives both the signed thermal change and the total signed change?",
      labels: ["+7 J; total 0", "−7 J; total −14", "+41 J; total +34"], key: 0,
      rubric: rubric(
        ["thermal-change", "Recognize the change needed in the third store.", "Uses the sum of the magnitudes.", "Uses magnitude 7 with the wrong sign.", "Selects a thermal gain of +7 J."],
        ["total-change", "Apply the zero-sum condition to the full record.", "Selects a positive residual for an isolated model.", "Uses a negative total that is consistent with the selected wrong sign but fails the zero-sum condition.", "Selects a record that totals zero."]),
    }, [
      "Select a result that gives both the missing change and the total for all three stores.",
      "Pick the thermal change and total.",
      "Scan each entry as a complete pair of signed quantities.",
      "Read both recorded changes with their signs. Keep the third store blank. Scan each complete pair at the same pace.",
    ]),
    present(
      "spark-hs-wave-model", waves, "Calculate speeds on opposite sides of a boundary", "instruction", stringRecord,
      `${waveData} Wave speed v = fλ. Multiplying gives 4.80 m/s in the light string and 2.80 m/s in the heavy string. The same driving frequency is observed on both sides of this fixed boundary.`,
      "In this record, the slower wave has the shorter wavelength. The data distinguish a change in speed from a change in how often the driver produces a wave.",
      [
        "Follow the Hz and metre values for the light side. Then repeat with the heavy side and compare the two products.",
        "Same 8.0 Hz. Speeds: 4.80 m/s and 2.80 m/s. Compare the wavelengths.",
        "Inspect both rows and their speed calculations. Signal to replay a row or the comparison.",
        "Use a wide two-row board and two fixed wave strips with visibly different peak spacing. Model the calculation for each row and connect the shorter spacing to the smaller product at the same frequency.",
      ],
    ),
    present(
      "spark-hs-wave-worked", waves, "Work through two speed products at one frequency", "guided_practice", workedWave,
      "An analogous joined-string model has a stationary boundary and a 6.0-Hz driver. Wavelength is 0.50 m in X and 0.75 m in Y. Use v = fλ.",
      "For X, multiply 6.0 by 0.50 to obtain 3.0 m/s. For Y, multiply 6.0 by 0.75 to obtain 4.5 m/s. Frequency stays the same across this stationary join, but the different wavelengths give different speeds. The larger spacing in Y corresponds to its larger speed at the shared frequency.",
      [
        "Follow one product per segment. Compare the products only after keeping the shared frequency and each wavelength distinct.",
        "X gives 3.0 m/s. Y gives 4.5 m/s. Same frequency, different speed. Trace both products.",
        "Track each wavelength to its calculated speed and compare the two outcomes on a shared speed scale.",
        "Model each product on a broad two-row board. Preserve the common driver card and the two different spacing strips. Read the speed comparison and offer a replay.",
      ],
    ),
    select({
      id: "spark-hs-wave-guide", skillId: waves, title: "Match the heavy string to its speed", phase: "guided_practice",
      context: waveData, asset: stringRecord,
      prompt: "Apply v = fλ. Which speed belongs to the heavy string?",
      labels: ["2.80 m/s", "4.80 m/s", "22.9 m/s"], key: 0,
    }, [
      "Read the heavy row. Multiply its frequency and wavelength before choosing a speed.",
      "Heavy side. Multiply f by λ.",
      "Inspect both entries for the heavy string. Select a product with speed units.",
      "Use a raised heavy-string row with fixed cells for hertz and metres. Read both cells and scan the speed options without multiplying aloud.",
    ]),
    select({
      id: "spark-hs-wave-practice", skillId: waves, title: "Compare two segments at one driver setting", phase: "independent_practice",
      context: "A wave driver runs at 10 Hz on a different joined string. The measured wavelengths are 0.40 m on side X and 0.65 m on side Y.",
      prompt: "Which pair gives the speeds in order, X then Y, in m/s?",
      labels: ["6.5, then 4.0", "4.0, then 6.5", "4.0, then 4.0"], key: 1,
    }, [
      "Compute one speed per side from the same driving frequency. Choose the pair in X-to-Y order.",
      "Find two speeds. X first, Y second.",
      "Compare the two wavelength records at 10 Hz. Select the ordered pair X then Y.",
      "Use a large board with two wavelength columns, X and Y, and a shared frequency cue. Read the columns and scan all pairs in X-to-Y order.",
    ]),
    select({
      id: "spark-hs-wave-check", skillId: waves, title: "Check a claim about what changes at the join", phase: "formative_check",
      context: waveData, asset: stringRecord,
      prompt: "A student says the waves cross this boundary at the same speed. Which comparison tests that claim?",
      labels: ["Compare f alone", "Compare 1/f alone", "Compare both fλ"], key: 2,
    }, [
      "Identify the quantity the claim is about. Select a comparison that accounts for both measured variables.",
      "Claim: same speed. Pick the check.",
      "Inspect the claims about frequency and wavelength. Select the comparison that measures speed.",
      "Offer a wide table with both measured quantities labeled. Read what each comparison uses and scan neutrally without performing it.",
    ]),
    present(
      "spark-hs-wave-reteach", waves, "Keep frequency and wavelength separate", "reteach", stringRecord,
      `${waveData} Counting wave cycles each second gives frequency. Measuring the distance between neighboring peaks gives wavelength. With 8.0 cycles each second on both sides, the 0.35 m spacing yields a lower speed than 0.60 m spacing.`,
      "Compare speeds by multiplying frequency by spacing. An unchanged frequency alone cannot establish an unchanged speed.",
      [
        "Read the equal frequencies first, then trace the unequal distances. Connect both to the multiplication.",
        "Cycles per second: same. Peak spacing: different. Compare the speeds.",
        "Inspect both spacing strips at the shared frequency. Signal to replay the speed comparison.",
        "Give two fixed textured strips with equally sized peaks but different spacing. Use one shared frequency card and model why the products differ.",
      ],
    ),
    select({
      id: "spark-hs-wave-transfer", skillId: waves, title: "Compare modeled microwave speeds in two media", phase: "transfer",
      context: "A virtual microwave model shows one frequency of 2.4 × 10⁹ Hz on both sides of a stationary boundary. Wavelength in air is 0.125 m; in the solid, it is 0.080 m.",
      contextTag: "microwave-media-model", prompt: "Which conclusion follows from the two calculated speeds?",
      labels: ["Faster in solid", "Slower in solid", "Same speed"], key: 1,
    }, [
      "Use the common frequency with each wavelength. Compare the resulting speeds before choosing.",
      "Same frequency. Compare speeds in air and solid.",
      "Inspect both media records. Choose the speed comparison that fits the two products.",
      "Use a wide split board with the same frequency across both sides and fixed wavelength markers. Scan the three speed conclusions without pointing to one.",
    ]),
    select({
      id: "spark-hs-wave-summative", skillId: waves, title: "Evaluate sound speeds at a boundary", phase: "summative",
      context: "A model sound source produces 400 Hz in air and fresh water at a stationary boundary. The wavelength is 0.85 m in air and 3.75 m in water. Options list air speed first, then water speed, in m/s.",
      prompt: "Which speed record tests the claim that sound travels faster in water in this model?",
      labels: ["340 then 1500", "1500 then 340", "340 then 340"], key: 0,
      rubric: rubric(
        ["air-speed", "Recognize the speed computed from air’s wavelength and the common frequency.", "Selects 1500 m/s for air.", "Notes a difference without selecting the calculated air speed.", "Selects 340 m/s for air."],
        ["water-speed", "Recognize the speed computed for water and compare it with air.", "Selects a water speed below the air speed.", "Assigns air’s value to both media.", "Selects 1500 m/s for water, greater than the air speed."]),
    }, [
      "Calculate both products. Choose the ordered record that fits the data.",
      "Pick air speed, then water speed.",
      "Select a complete pair using the air result first and the water result second.",
      "Offer a large two-medium record with fixed frequency and spacing entries. Review both rows, then scan each full ordered speed pair.",
    ]),
    present(
      "spark-hs-carbon-model", carbon, "Trace two steps in a coupled carbon model", "instruction", carbonRecord,
      `${carbonData} At step 1, both runs transfer 0.25 × (80 − 60) = 5 units. With 12 emissions units the next air stock is 87. With 24 it is 99. The ocean reaches 65 in both runs. The different air stocks change the transfer at step 2.`,
      "Compute transfer from both starting stocks before updating either box. Then apply emissions and that transfer in the two updates. This model uses invented index values and one exchange rule for illustration. It does not forecast actual atmospheric or ocean carbon.",
      [
        "Follow the first transfer into the ocean column. Compare the two air stocks that become the next inputs.",
        "Both transfer 5 first. Compare the next air stocks, 87 and 99.",
        "Track the same first transfer, then inspect the two different next air stocks. Signal to replay either comparison.",
        "Use two large relief boxes for air and ocean and a fixed arrow between them. Model the first transfer in both runs and then read the two different next air stocks.",
      ],
    ),
    present(
      "spark-hs-carbon-worked", carbon, "Work through simultaneous updates across two steps", "guided_practice", workedCarbon,
      "An analogous carbon model starts with air 90 and ocean 50 index units, emissions 16 per step and k=0.25. Transfer uses the starting gap. Next air is starting air plus emissions minus transfer. Next ocean is starting ocean plus transfer.",
      "Step 1 transfer is 0.25×(90−50)=10. Apply it to both starting stocks: next air is 90+16−10=96 and next ocean is 50+10=60. Step 2 starts from 96 and 60, so transfer is 0.25×36=9. Next air is 96+16−9=103 and next ocean is 60+9=69. Totals grow from 140 to 156 to 172, adding only the emissions; transfer moves stock between boxes.",
      [
        "Follow one starting gap into one transfer, then use that same transfer in both updates. Carry both results into step 2 before recalculating.",
        "First transfer 10, next stocks 96 and 60. Then transfer 9, next stocks 103 and 69. Trace both rows.",
        "Track each step's starting stocks, common transfer, and paired outputs. Follow both outputs into the next step.",
        "Model both steps on broad air–ocean boards. Keep the starting marks fixed until transfer is calculated, then apply both updates together. Read the total-stock checks and offer a replay.",
      ],
    ),
    select({
      id: "spark-hs-carbon-guide", skillId: carbon, title: "Track the input that changes between runs",
      phase: "guided_practice", context: carbonData, asset: carbonRecord,
      prompt: "Match the difference between the two runs to the one input that was changed.",
      labels: ["Starting ocean", "Exchange factor k", "Emissions per step"], key: 2,
    }, [
      "Compare initial stocks, the exchange factor, and the emissions setting. Choose the input that differs.",
      "Find the input that changed.",
      "Inspect both runs’ settings. Select the one varied input.",
      "Provide large fixed cards for each setting in both runs. Read all settings and scan the three inputs without indicating the changed one.",
    ]),
    select({
      id: "spark-hs-carbon-practice", skillId: carbon, title: "Update two linked stocks",
      phase: "independent_practice",
      context: "An illustrative run starts at air 70 and ocean 50, with emissions 18 and k = 0.25. Transfer equals k × (air − ocean). Next air equals starting air plus emissions minus transfer. Next ocean equals starting ocean plus transfer.",
      prompt: "Which air and ocean stocks does the model produce after one step? List air first.",
      labels: ["Air 88, ocean 50", "Air 83, ocean 55", "Air 93, ocean 55"], key: 1,
    }, [
      "Calculate transfer from the two starting stocks. Then update each box and select a pair.",
      "Find transfer. Pick next air and next ocean.",
      "Inspect the starting stocks and emissions. Select a paired air and ocean result for the first step.",
      "Use fixed air and ocean boxes on a full-size board with one transfer arrow. Read the starting data and equations. Scan all three pairs without moving the model marks first.",
    ]),
    {
      id: "spark-hs-carbon-draw", skillId: carbon, title: "Write a two-step carbon algorithm",
      type: "draw", phase: "independent_practice", difficulty: "stretch",
      prompt: "Sketch an air–ocean ledger with two time steps. Start with air 60, ocean 40, emissions 10 per step, and k = 0.25. In each row compute transfer = k × (air − ocean) from that row’s starting stocks. Record next air = air + emissions − transfer and next ocean = ocean + transfer. Use the updated stocks as the next row’s starting stocks. Write one reason this rule is a simplification.",
      rubric: rubric(
        ["model-updates", "Use simultaneous updates and feed the new stocks into the next row.", "Does not trace the transfer between both stocks.", "Updates the first row correctly but fails to use both new stocks for step 2.", "Shows transfer 5 and then 5, with air/ocean 65/45 and then 70/50."],
        ["model-limitation", "Name an assumption that limits what the model can show.", "Treats the model result as an observed forecast.", "Notes that the model is simplified without identifying an assumption.", "Names a specific limitation, such as fixed k or omission of other carbon reservoirs."]),
      evidenceClaim: { demand: "independent_generation", note: "The ledger shows how the recurrence and assumptions were applied, without claiming a software run." },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "Use a blank table with two rows and spaces for starting air, starting ocean, transfer, next air, and next ocean. Start at air 60, ocean 40, with emissions 10 and k = 0.25. For each row: transfer = k × (starting air − starting ocean); next air = starting air + emissions − transfer; next ocean = starting ocean + transfer. Carry both results to row 2. Add one assumption that limits the model.",
            responseMode: "drawing",
            supports: ["Provide empty rows and keep all three rules visible.", "Allow a calculator for the signed arithmetic."],
          },
        },
      },
    },
    select({
      id: "spark-hs-carbon-check", skillId: carbon, title: "Explain why the first transfers match",
      phase: "formative_check",
      context: `${carbonData} The ledger records a transfer of 5 units for both runs at step 1.`, asset: carbonRecord,
      prompt: "Which explanation follows from the model’s transfer rule?",
      labels: ["Same starting gap", "Same emissions", "No ocean transfer"], key: 0,
    }, [
      "Find what the transfer rule uses before any update. Compare those inputs across the runs.",
      "Same first transfer. Pick why.",
      "Inspect the two first-step rows and the transfer rule. Select a reason supported by both.",
      "Present the two identical starting boxes beside the distinct emissions inputs. Read the rule and three reasons without tracing a preferred answer.",
    ]),
    present(
      "spark-hs-carbon-reteach", carbon, "Use updated stocks at the start of the next step",
      "reteach", carbonRecord,
      `${carbonData} For the emissions-24 run, step 1 ends with air 99 and ocean 65. Step 2 starts at those values. Its transfer is 0.25 × (99 − 65) = 8.5, instead of the first step’s 5.`,
      "Transfer depends on the difference at the start of each step. The larger emissions input changes the next transfer by changing the air stock.",
      [
        "Read the end of step 1, then use those two stocks in the start of step 2. Follow the subtraction before multiplying.",
        "Step 2 uses 99 and 65. New transfer: 8.5.",
        "Track the two stocks across the row boundary. Signal to replay the stock update or the next transfer.",
        "Use a wide board with adjacent step frames. Trace the two ending stocks into the next frame and model the changed calculation with fixed labels.",
      ],
    ),
    select({
      id: "spark-hs-carbon-transfer", skillId: carbon, title: "Test a different exchange assumption",
      phase: "transfer", contextTag: "alternate-ocean-exchange",
      context: "Two illustrative runs start at air 70 and ocean 40 with emissions 10. Transfer = k × (air − ocean). Next air = air + emissions − transfer. Next ocean = ocean + transfer. The exchange factor is 0.10 in Run L and 0.30 in Run H.",
      prompt: "Which pair gives the next air stock in the order Run L, Run H?",
      labels: ["L 71, H 77", "L 77, H 71", "L 80, H 80"], key: 1,
    }, [
      "Change only the exchange factor. Compute a transfer and next air stock for each run before choosing.",
      "Same start and emissions. Compare next air at both exchange factors.",
      "Use the shared starting stock and each run’s factor. Select the ordered pair of next air stocks.",
      "Use a wide fixed two-run board with shared stocks and separate factor labels. Read the equations, then scan each complete pair without evaluating it.",
    ]),
    select({
      id: "spark-hs-carbon-summative", skillId: carbon, title: "Interpret a delayed response to emissions",
      phase: "summative",
      context: "A simplified carbon model starts at air 100 and ocean 60. Transfer = 0.25 × (air − ocean) from the starting stocks. Next air = air + emissions − transfer. Next ocean = ocean + transfer. Run L emits 10 units each step and Run H emits 20. After the first step, L has air 100 and ocean 70. H has air 110 and ocean 70.",
      prompt: "Which pair gives the second-step transfers to the ocean? List Run L first.",
      labels: ["L 10 / H 10", "L 7.5 / H 10", "L 10 / H 7.5"], key: 1,
      rubric: rubric(
        ["second-step-values", "Use each run’s updated stocks in the transfer rule.", "Reverses which air stock produces the greater transfer.", "Reuses the initial transfer for both runs.", "Selects 7.5 for Run L and 10 for Run H."],
        ["emissions-path", "Recognize the direction of the link from emissions to later transfer under the stated rule.", "Selects a smaller transfer for higher emissions.", "Selects no difference between runs after the air stocks diverge.", "Selects a larger transfer for the higher-emissions run with the same exchange factor."]),
    }, [
      "Compare the updated air stocks while ocean stock and k match. Select both second-step transfers.",
      "Use the new stocks. Pick transfers L then H.",
      "Inspect the updated stocks in both runs. Select a paired next-transfer result in L-to-H order.",
      "Provide a wide model with one large row per run, showing the two updated stocks and common factor. Scan all three paired results without calculating aloud.",
    ]),
  ],
};

// The candidate seal binds the pack contents. Curriculum owners record
// their approval on the pull request before the pack may merge.
export const science912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: date,
  standards: [force, energy, waves, carbon],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Grades 9–12 sequences cover net force and uncertainty, isolated energy ledgers, waves crossing boundaries, and a coupled carbon model.",
});
