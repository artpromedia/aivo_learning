/**
 * Spark Grades 3–5. Each objective has a complete teaching sequence and
 * response variants. Curriculum review is recorded on the pull request.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, Rubric } from "../types.js";

const LIFE = "ngss.3-LS1-1";
const WEATHER = "ngss.3-ESS2-1";
const WEATHERING = "ngss.4-ESS2-1";
const MATTER = "ngss.5-PS1-1";
const BRIGHTNESS = "ngss.5-ESS1-1";
const DATE = "2026-11-06T00:00:00Z";

function access(
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
  context?: string,
): NonNullable<Activity["adaptations"]> {
  const withContext = (prompt: string) => context ? `${context} ${prompt}` : prompt;
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: withContext(supported),
        responseMode: "selection",
        supports: ["reveal one part of the model at a time", "offer a pause before showing choices"],
      },
      LOW_VERBAL: {
        prompt: withContext(lowVerbal),
        responseMode: "selection",
        supports: ["show short labels with the model", "accept a selection without speech"],
      },
      NON_VERBAL: {
        prompt: withContext(nonVerbal),
        responseMode: "selection",
        supports: ["keep the choices in fixed positions", "offer the learner's preferred scan or pointing access"],
      },
      PRE_SYMBOLIC: {
        prompt: withContext(preSymbolic),
        responseMode: "selection",
        supports: ["use large fixed tactile marks or one-piece cards", "wait for the agreed signal before recording a choice"],
      },
    },
  };
}

function choices(...options: Array<[label: string, correct: boolean]>): Activity["choices"] {
  return options.map(([label, correct], index) => ({ id: `choice-${index + 1}`, label, correct }));
}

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

function seasonChart(
  values: readonly [number, number, number, number],
  upper: number,
  tick: number,
  label: string,
  showValues = true,
): string {
  const seasons = ["Winter", "Spring", "Summer", "Autumn"];
  const scale = 126 / upper;
  const grids = Array.from({ length: upper / tick + 1 }, (_, i) => {
    const y = 156 - i * tick * scale;
    return `<path d="M46 ${y}H359" stroke="#a0afbe"/><text x="40" y="${y + 4}" text-anchor="end">${i * tick}</text>`;
  }).join("");
  const bars = values.map((value, i) => {
    const x = 66 + i * 77;
    const y = 156 - value * scale;
    return `<rect x="${x}" y="${y}" width="43" height="${156 - y}" fill="#246477"/>${showValues ? `<text x="${x + 21}" y="${y - 4}" text-anchor="middle">${value}</text>` : ""}<text x="${x + 21}" y="176" text-anchor="middle">${seasons[i]}</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 190"><g fill="#182e46" font-family="sans-serif" font-size="13"><text x="46" y="16">${label}</text>${grids}${bars}<path d="M46 30V156H359" stroke="#182e46" fill="none"/></g></svg>`;
}

const draft: Omit<ContentPack, "review"> = {
  id: "science-3-5-fall-2026",
  title: "Science · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "3",
  skillGraphRefs: ["ngss-science-3-8", "k12w1-science-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 5000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Use diagrams and measurements to make predictions, choose evidence, and build a particle model.",
      supports: ["static diagrams with text descriptions", "choice explanations and a drawing rubric"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Track one part of the evidence at a time and keep the original model or units visible.",
      supports: ["one question per screen", "reference model stays in view while answering"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Follow short prompts with labels, counters, or marked bars and choose an answer without speaking.",
      supports: ["paired picture and word labels", "uncluttered data displays"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Compare models and use the usual pointing, gaze, or scan signal to identify an option.",
      supports: ["stable response positions", "repeat or slow the scan on request"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Explore full-size tactile models and indicate a choice with an intentional access signal.",
      supports: ["teacher-prepared boards with no loose small parts", "facilitator confirms the selection after wait time"],
      responseModes: ["selection", "gesture"],
    },
  },
  assets: [
    {
      id: "bean-cycle",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 117"><g font-family="sans-serif" fill="#193343" text-anchor="middle" font-size="13"><rect x="10" y="7" width="400" height="101" rx="9" fill="#ecf2ee" stroke="#1d554b"/><path d="M91 53h22m-7-6l7 6-7 6m91-6h22m-7-6l7 6-7 6m91-6h22m-7-6l7 6-7 6" stroke="#21474c" fill="none"/><ellipse cx="54" cy="55" rx="13" ry="9" fill="#764c32"/><path d="M154 70V42q-19-5-20-15q16-2 20 15q11-16 22-10q-8 11-22 10" stroke="#23634a" fill="#9ac695" stroke-width="3"/><path d="M256 70V30m0 15q21-22 27-7q-8 14-27 7" stroke="#23634a" fill="#9ac695" stroke-width="3"/><ellipse cx="257" cy="29" rx="10" ry="8" fill="#efca54"/><path d="M360 70l-10-33l13 11l12-13l-15 35" fill="none" stroke="#765946" stroke-width="4"/><text x="54" y="94">Seed</text><text x="154" y="94">Seedling</text><text x="260" y="94">New seeds form</text><text x="360" y="94">Plant dies</text></g></svg>`,
      alt: "An example bean plant sequence: seed, seedling grows, mature plant forms new seeds, then the old plant dies.",
    },
    {
      id: "season-temperature",
      kind: "inline_svg",
      src: seasonChart([5, 13, 25, 14], 30, 5, "Example average temperature (°C)"),
      alt: "Example average temperature by season: winter 5, spring 13, summer 25, and autumn 14 degrees Celsius.",
    },
    {
      id: "season-rainfall",
      kind: "inline_svg",
      src: seasonChart([50, 80, 60, 70], 90, 10, "Average monthly rainfall (mm)", false),
      alt: "Example average monthly rainfall by season: winter 50, spring 80, summer 60, and autumn 70 millimeters.",
    },
    {
      id: "freeze-thaw-record",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 425 147"><g font-family="sans-serif" font-size="15" fill="#183245"><rect x="8" y="9" width="405" height="129" rx="7" fill="#f0f3f6" stroke="#17394f"/><path d="M8 50H413M8 93H413M136 9V138M265 9V138" stroke="#496478"/><text x="20" y="35">Sample</text><text x="147" y="35">Before</text><text x="275" y="35">After 5 cycles</text><text x="20" y="77">Wet sample</text><text x="147" y="77">1 piece</text><text x="275" y="77">4 pieces</text><text x="20" y="120">Dry sample</text><text x="147" y="120">1 piece</text><text x="275" y="120">1 piece</text></g></svg>`,
      alt: "Model record of five freeze and thaw cycles. Wet sample: before 1 piece; after 4 pieces. Dry sample: before 1 piece; after 1 piece.",
    },
    {
      id: "particle-comparison",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 385 158"><g fill="#dbeef1" stroke="#234b5d" stroke-width="3"><rect x="16" y="28" width="150" height="99" rx="8"/><rect x="219" y="28" width="150" height="99" rx="8"/></g><g fill="#412741">${[[65,97],[82,97],[99,97],[65,112],[82,112],[99,112],[241,45],[275,63],[336,51],[249,103],[300,92],[344,115]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join("")}</g><g fill="#173344" font-size="14" font-family="sans-serif" text-anchor="middle"><text x="91" y="19">Before stirring</text><text x="294" y="19">After dissolving</text><text x="192" y="148">Each dot represents part of the same added sugar.</text></g></svg>`,
      alt: "Two model cups each show six sugar marks. The six marks start grouped at the bottom. After dissolving, they are spread through the water.",
    },
    {
      id: "lamp-distance-record",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 151"><g font-family="sans-serif" font-size="15" fill="#183245"><rect x="8" y="8" width="404" height="132" rx="7" fill="#f2f4ee" stroke="#17394f"/><path d="M8 50H412M8 94H412M130 8V140M264 8V140" stroke="#496478"/><text x="21" y="35">Trial</text><text x="140" y="35">Lamp distance</text><text x="276" y="35">Sensor reading</text><text x="21" y="77">A</text><text x="140" y="77">1 meter</text><text x="276" y="77">40 units</text><text x="21" y="122">B</text><text x="140" y="122">2 meters</text><text x="276" y="122">10 units</text></g></svg>`,
      alt: "Example measurements from the same lamp on the same setting. At one meter the sensor read 40 units. At two meters it read 10 units.",
    },
  ],
  activities: [
    // Grade 3: compare the shared stages of different life cycles.
    {
      id: "science-35-life-instruction", title: "One life cycle, four stages",
      skillId: LIFE, type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "Trace the bean plant diagram. A seed sprouts and a seedling grows. The mature plant produces new seeds, which can start a new generation. The old plant eventually dies. Birth, growth, reproduction, and death are shared stages, even when two organisms look very different.",
      assetRefs: ["bean-cycle"],
      tags: ["context:bean-plant", "representation:pictorial"],
      adaptations: access(
        "Trace the four bean stages from left to right. Stop at new seeds and see how the next generation begins.",
        "Seed sprouts. Plant grows. New seeds form. Old plant dies. Follow the pictures.",
        "Follow the four panels. Pause at the seedling, then at the panel for new seeds.",
        "Facilitator: offer a wide fixed strip with four raised pictures. Trace one panel at a time. Pause so the learner can signal to continue. Distinguish the old plant panel from the panel that starts the next generation.",
      ),
    },
    {
      id: "science-35-life-guided", title: "Match the work of a stage",
      skillId: LIFE, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      prompt: "The bean plant can make new seeds. An adult butterfly can lay eggs. Which stage do both actions show?",
      assetRefs: ["bean-cycle"],
      choices: choices(["Growth", false], ["Reproduction", true], ["Death", false]),
      tags: ["context:bean-plant"],
      adaptations: access(
        "Find the new seeds in the diagram. A butterfly's eggs can start a new generation too. Select the stage both actions share.",
        "Pick the stage the actions share.",
        "Compare what the plant and butterfly do. Scan the three stage choices and select one.",
        "Facilitator: set down large tactile cards for a seedling growing, offspring beginning, and an old plant dying. Place a seed and egg picture beside the example strip. Scan the three stage cards evenly and record the learner's selection.",
        "The bean plant forms new seeds. An adult butterfly lays eggs.",
      ),
    },
    {
      id: "science-35-life-independent", title: "Read a frog record",
      skillId: LIFE, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "A pond notebook shows a frog at two times. At first it has a tail and lives in the water. Later it develops legs and its tail becomes shorter. The notebook does not show eggs being laid. Which life-cycle stage does the change provide evidence for?",
      choices: choices(["Reproduction", false], ["Death", false], ["Growth", true]),
      tags: ["context:pond-record"],
      adaptations: access(
        "Compare the earlier and later shapes. Choose the stage supported by those changes.",
        "Pick the stage that fits the change.",
        "Consider the frog at both times. Indicate the stage represented by the change.",
        "Facilitator: show two full-page tactile frog outlines in order, first with a long tail and then with legs and a shorter tail. Scan the three stage options without naming a preferred option. Record the response.",
        "First the frog has a long tail. Later it has legs and a shorter tail.",
      ),
    },
    {
      id: "science-35-life-check", title: "Find the next generation",
      skillId: LIFE, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which event in a moth's life cycle starts the next generation?",
      choices: choices(["Eggs are laid", true], ["Larva gets bigger", false], ["Old moth dies", false]),
      tags: ["context:moth"],
      adaptations: access(
        "Think about which event can lead to a new moth. Choose one event.",
        "Which event can begin a new moth? Pick one.",
        "Scan the egg, growing larva, and old moth event pictures. Choose one.",
        "Facilitator: present three large event cards in the displayed order. Use raised outlines for eggs, a growing larva, and an old moth. Read each neutral description and pause equally for a choice.",
      ),
    },
    {
      id: "science-35-life-reteach", title: "Separate growing from making offspring",
      skillId: LIFE, type: "narration", phase: "reteach", difficulty: "intro",
      prompt: "Compare the seedling with the adult bean plant that forms new seeds. The seedling gets bigger, which is growth. The new seeds can become new plants, which is reproduction. Ask whether the same organism changes or a new generation begins.",
      assetRefs: ["bean-cycle"],
      tags: ["context:bean-plant", "representation:pictorial"],
      adaptations: access(
        "Reveal the seedling and new-seed panels one at a time. Compare what happens to the original plant in each.",
        "Same plant gets bigger. New seeds can grow new plants. Compare the two panels.",
        "Trace the seedling panel and the new-seed panel. Follow the facilitator's link from the new seeds back to a new beginning.",
        "Facilitator: use a raised seedling-to-plant strip and a separate seed-to-new-seedling strip. Keep the strips apart. Trace both once, then let the learner signal which strip to revisit.",
      ),
    },
    {
      id: "science-35-life-transfer", title: "Read a wildlife camera record",
      skillId: LIFE, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "A wildlife camera records the same marked bird as a chick, a larger young bird, and later an adult laying eggs that hatch. Which observation gives the best evidence that this bird reproduced?",
      choices: choices(["Larger young bird", false], ["Eggs hatch", true], ["Chick at start", false]),
      tags: ["context:wildlife-camera"],
      adaptations: access(
        "Distinguish an event in the bird’s own growth from an event that starts the next generation.",
        "Which event shows reproduction?",
        "Compare the three recorded events. Select the event that supports the claim about offspring.",
        "Facilitator: offer three large picture cards with raised outlines in the same order as the options. Name what is visible on each. Let the learner indicate which event supports the claim, then record the choice.",
        "A camera records one marked bird as a chick, as a larger young bird, and as an adult laying eggs that hatch.",
      ),
    },
    {
      id: "science-35-life-summative", title: "Complete a sunflower life-cycle record",
      skillId: LIFE, type: "tap", phase: "summative", difficulty: "core",
      prompt: "A sunflower record begins with a seed sprouting and ends when the old plant dies. Which middle pair completes the sequence with growth before reproduction?",
      choices: choices(["New seeds; sprout", false], ["Grow, then wilt", false], ["Grow; form seeds", true]),
      tags: ["context:sunflower-record"],
      rubric: rubric(["stage-sequence", "Recognize growth followed by production of offspring.",
        "Selects a sequence that starts the next generation before the original plant grows.",
        "Selects growth but omits production of offspring.",
        "Selects stem growth followed by formation of new seeds."],
        ["growth-order", "Locate growth before formation of new seeds.",
        "Selects a sequence that starts with seed formation instead of growth.",
        "Places growth first but ends with wilting instead of new seeds.",
        "Places stem growth before formation of new seeds."]),
      adaptations: access(
        "Keep the first and last events fixed. Choose the pair that has growth before reproduction.",
        "Pick the two middle events in order, with growth before reproduction.",
        "Scan the three event pairs. Choose the pair with growth followed by reproduction.",
        "Facilitator: present a wide strip with a raised sprout at the start and a dried old plant at the end. Offer each candidate as a full-width pair of pictures. Keep the order of each pair intact and scan without cueing the answer.",
        "A sunflower seed sprouts first. The old plant dies last.",
      ),
    },
    {
      id: "science-35-weather-model", title: "Read a seasonal temperature chart",
      skillId: WEATHER, type: "multiple_choice", phase: "instruction", difficulty: "intro",
      prompt: "This model chart shows the average afternoon temperature recorded in each season at one school. Higher bars show warmer readings. Which label goes with the highest bar?",
      choices: choices(["Winter", false], ["Spring", false], ["Summer", true], ["Autumn", false]),
      assetRefs: ["season-temperature"],
      adaptations: access(
        "Start at the same baseline for all four bars. Find the tallest and follow it down to its season label.",
        "Higher bar means warmer. Pick the tallest bar’s season.",
        "Trace from the baseline to the top of each bar. Select the season below the tallest bar.",
        "Facilitator: offer four wide raised bars with the same baseline and lengths in chart order. Name each season as the learner explores its bar, then scan the named choices.",
      ),
    },
    {
      id: "science-35-weather-guide", title: "Read rainfall with the chart scale",
      skillId: WEATHER, type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "This chart shows average monthly rainfall for each season at the same school. Start at the spring bar and read across to the millimeter scale. Match spring to its rainfall reading.",
      choices: choices(["50 mm", false], ["60 mm", false], ["70 mm", false], ["80 mm", true]),
      assetRefs: ["season-rainfall"],
      adaptations: access(
        "Find spring before reading a number. Follow the top of that bar to the labeled tick.",
        "Spring bar. Read its top. Choose its rainfall amount.",
        "Find the spring label, trace to the bar top, and select the matching scale value.",
        "Facilitator: provide a raised spring bar aligned to a broad scale with four marked levels. Read the tick labels neutrally during exploration, then scan the amounts in payload order.",
      ),
    },
    {
      id: "science-35-weather-practice", title: "Compare two seasonal temperatures",
      skillId: WEATHER, type: "tap", phase: "independent_practice", difficulty: "core",
      prompt: "Use the temperature chart to compare autumn and winter at this school. Which statement matches the recorded averages?",
      choices: choices(["Autumn is warmer", true], ["Winter is warmer", false], ["Equally warm", false]),
      assetRefs: ["season-temperature"],
      adaptations: access(
        "Use the two named bars and compare their heights from the same baseline.",
        "Autumn and winter. Which is warmer, or are they equal?",
        "Compare the two labeled bars. Select the comparison that matches.",
        "Facilitator: present only the wide raised autumn and winter bars from the chart on a common baseline. Name them, allow comparison, and scan the three statements without emphasis.",
      ),
    },
    {
      id: "science-35-weather-draw", title: "Make a seasonal rainfall bar chart",
      skillId: WEATHER, type: "draw", phase: "independent_practice", difficulty: "stretch",
      prompt: "A school records these average monthly rain amounts: winter 20 mm, spring 50 mm, summer 30 mm, autumn 40 mm. Make a bar chart. Give the chart a title, label the seasons, and mark a millimeter scale.",
      tags: ["context:make-school-rain-chart"],
      rubric: rubric(
        ["season-and-scale", "Build a readable chart with one season per bar and a uniform scale.",
          "Does not label seasons or include a usable scale.",
          "Labels some seasons or attempts a scale but omits labels, units, or even intervals.",
          "Labels all four seasons, names rainfall, and uses equal millimeter intervals."],
        ["plot-four-amounts", "Draw bar heights that represent the four readings.",
          "Draws no bars that match a recorded amount.",
          "Draws one to three bars at the heights of their recorded amounts.",
          "Draws all four bars at the recorded heights on one baseline."]),
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "Use the list one season at a time: winter 20, spring 50, summer 30, autumn 40 mm. Label each bar, show its height on a millimeter scale, and add a chart title.",
            responseMode: "drawing",
            supports: ["Offer a blank coordinate grid with a common baseline but no completed bars."],
          },
        },
      },
    },
    {
      id: "science-35-weather-check", title: "Choose a claim supported by repeated readings",
      skillId: WEATHER, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "A second school recorded afternoon temperatures on three winter days: 4, 7, and 5 °C. On three summer days it recorded 24, 28, and 25 °C. Which claim is supported by these six readings?",
      choices: choices(["Winter warmer", false], ["All six equal", false], ["Summer warmer", true]),
      tags: ["context:second-school-weather"],
      adaptations: access(
        "Compare the winter group with the summer group. Keep the claim to the six days this school recorded.",
        "Which group has warmer days in these records?",
        "Inspect the two sets of readings. Select a statement limited to what the readings show.",
        "Facilitator: represent the six readings with six wide raised bars in two groups, using one common scale. Name the seasons and values; scan the three claims at an even pace.",
        "Afternoon temperatures in °C: winter 4, 7, 5; summer 24, 28, 25.",
      ),
    },
    {
      id: "science-35-weather-reteach", title: "Read the chart named in the question",
      skillId: WEATHER, type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "A tall bar means a larger amount of what that chart measures. This chart measures rainfall, so its tall bars mean more rain. Which season had less rain: spring or summer?",
      choices: choices(["Spring", false], ["Summer", true], ["Same rainfall", false]),
      assetRefs: ["season-rainfall"],
      adaptations: access(
        "Find the word rainfall on the chart. Compare only the two season bars named in the question.",
        "Rain chart. Spring or summer: pick less rain.",
        "Compare the spring and summer bars using their common baseline. Select less or same.",
        "Facilitator: present two wide raised rainfall bars for spring and summer with the same baseline. Identify the bars, reread what less means using an unrelated pair, then scan the choices.",
      ),
    },
    {
      id: "science-35-weather-transfer", title: "Plan from a new set of weather records",
      skillId: WEATHER, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "A park uses its past rainfall records to plan an outdoor event. Its average monthly rainfall was 90 mm in spring, 35 mm in summer, and 65 mm in autumn. Which season had the lowest recorded average?",
      choices: choices(["Spring", false], ["Summer", true], ["Autumn", false]),
      tags: ["context:park-event-weather"],
      adaptations: access(
        "Compare the three past averages. Use them to identify the lowest record; these averages do not tell you exactly what a future day will be like.",
        "Pick the season with the least rain in the records.",
        "Inspect the three season records. Select the season with the lowest measurement.",
        "Facilitator: present three wide raised bars proportional to the park averages on a single baseline. Name each season and reading. Let the learner compare before scanning the choices.",
        "Average monthly park rainfall in mm: spring 90, summer 35, autumn 65.",
      ),
    },
    {
      id: "science-35-weather-summative", title: "Compare rainfall and temperature records",
      skillId: WEATHER, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "The school compares spring and summer. Its report lists the warmer season first and the rainier season second. Which pair matches both charts?",
      choices: choices(["Spring and spring", false], ["Summer and summer", false], ["Summer and spring", true], ["Spring and summer", false]),
      assetRefs: ["season-temperature", "season-rainfall"],
      tags: ["context:school-weather-report"],
      rubric: rubric(["compare-seasonal-data", "Select a claim that accurately combines the temperature and rainfall charts.",
        "Selects a claim that misreads the temperature comparison.",
        "Identifies the warmer season but misreads the rainfall comparison.",
        "Selects summer as warmer and spring as rainier in the displayed records."],
        ["identify-rainier-season", "Read the second season in the selected pair as the rainfall comparison.",
        "Leaves the rainfall comparison unanswered.",
        "Selects summer as the rainier season.",
        "Selects spring as the rainier season."]),
      adaptations: access(
        "Check the two seasons on the temperature chart first, then on the rainfall chart. Use both comparisons before choosing a report.",
        "Spring or summer: warmer? Spring or summer: more rain? Pick the report with both.",
        "Compare each pair of bars separately. Then select one full report; inspect all choices before submitting.",
        "Facilitator: provide two separately labeled raised-bar pairs on matching baselines within each pair. Give time to compare each pair, then scan each full report without revealing either result.",
        "The report lists the warmer season first and the rainier season second.",
      ),
    },
    {
      id: "science-35-weathering-model", title: "Observe a freeze and thaw model",
      skillId: WEATHERING, type: "tap", phase: "instruction", difficulty: "intro",
      prompt: "Water in a crack can expand when it freezes. Repeated freezing and thawing can widen cracks and break rock. The record shows two model blocks, one with water in a crack and one without. Which measure tells you if a block broke into more pieces?",
      choices: choices(["Count the pieces", true], ["Name the color", false], ["Read the test date", false]),
      assetRefs: ["freeze-thaw-record"],
      adaptations: access(
        "The columns show the models at the start and end. Think about what you could measure at both times.",
        "Rock may break. Pick what to measure before and after.",
        "Compare the before and after columns. Select a measure that records whether a block broke.",
        "Facilitator: offer large one-piece boards with raised outlines for the blocks before and after; keep the test virtual. Let the learner explore, then scan possible measurements.",
      ),
    },
    {
      id: "science-35-weathering-guide", title: "Compare the two model blocks",
      skillId: WEATHERING, type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "Both model blocks began as one piece. Both went through five freeze and thaw cycles. Only the wet crack contained water. Match the wet block with its before and after counts from the record.",
      choices: choices(["One to one piece", false], ["One to four pieces", true], ["Four to one piece", false]),
      assetRefs: ["freeze-thaw-record"],
      adaptations: access(
        "Follow the wet block row from start to finish. Read the counts in that order.",
        "Wet block row. Count before. Count after. Match both.",
        "Use the row labeled wet. Match its left and right counts in the order shown.",
        "Facilitator: use a large two-column board with raised regions showing the wet row before and after. Identify the columns. Scan each count pair in the order of the options.",
      ),
    },
    {
      id: "science-35-weathering-practice", title: "Keep the comparison fair",
      skillId: WEATHERING, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "A group wants to compare the effect of water in a crack. Which setup lets the group test this using otherwise identical model blocks? In each option, equal means the same number of cycles.",
      choices: choices(["Wet/wet; not equal", false], ["Wet/dry; equal", true], ["Dry/dry; not equal", false]),
      tags: ["context:plan-freeze-thaw"],
      adaptations: access(
        "Compare the setups and check what would change besides water in the crack.",
        "Test water in the crack. Pick the setup that answers that question.",
        "Inspect each pair of block and cycle conditions. Select the pair that tests the effect of water.",
        "Facilitator: present three large cards, each depicting a full proposed setup. Read the water and cycle conditions for each and record the learner’s selection without choosing for them.",
        "The model test compares water in cracks of identical blocks. In the options, equal means the same number of cycles.",
      ),
    },
    {
      id: "science-35-weathering-check", title: "Find the observation that supports a claim",
      skillId: WEATHERING, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "A group claims that water in the crack helped break the model block during freezing and thawing. Which observation from the record supports the claim?",
      choices: choices(["One each at start", false], ["Wet made more", true], ["Five cycles each", false]),
      assetRefs: ["freeze-thaw-record"],
      adaptations: access(
        "Look for a result that compares how much the two blocks changed. The test conditions help make that comparison fair.",
        "Which recorded result supports the claim about water and breaking?",
        "Inspect the starting and final records for both rows. Select one observation that supports the claim.",
        "Facilitator: provide the wet and dry results on wide tactile boards. Read only the row labels and piece counts, then scan the observation choices.",
      ),
    },
    {
      id: "science-35-weathering-reteach", title: "Separate a starting count from a result",
      skillId: WEATHERING, type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "To tell whether a model block broke, compare its count before and after the test. Which description matches the dry row?",
      choices: choices(["Count went up", false], ["Count went down", false], ["Count stayed same", true]),
      assetRefs: ["freeze-thaw-record"],
      adaptations: access(
        "Keep your place in the dry row. Compare the count under before with the count under after.",
        "Dry row. More pieces, fewer pieces, or the same?",
        "Inspect the two counts in the dry row and select the direction of change.",
        "Facilitator: present two broad dry-block boards for before and after. Have the learner explore both, then scan the three change options without pointing to a result.",
      ),
    },
    {
      id: "science-35-weathering-transfer", title: "Choose evidence from a virtual stream tray",
      skillId: WEATHERING, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "Two identical virtual rock models sit in stream trays for the same time. Flowing water passes over one model; water stays still around the other. The models start equally smooth. What observation would support a claim that the flowing water changed a rock surface?",
      choices: choices(["Flow grooves only", true], ["Same time in trays", false], ["Neither changes", false]),
      tags: ["context:virtual-stream-tray"],
      adaptations: access(
        "Look for a change in a surface that differs between the two trays. Compare results and test setup separately.",
        "One tray flows. One stays still. Which result shows that flow changed a surface?",
        "Compare the three proposed observation pairs. Select the pair that would support the claim.",
        "Facilitator: use large picture or relief cards to represent each result, with both trays shown on each card. Describe each pair neutrally and scan the candidate results.",
        "Two identical smooth virtual rocks sit in water for the same time. Water flows over one rock and stays still around the other.",
      ),
    },
    {
      id: "science-35-weathering-summative", title: "Interpret a second freeze and thaw test",
      skillId: WEATHERING, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "Two otherwise identical model rocks started with a 1 mm crack. After six equal freeze and thaw cycles the wet crack measured 4 mm, while the dry crack still measured 1 mm. Which conclusion is supported?",
      choices: choices(["Both widened", false], ["Dry widened more", false], ["Only wet widened", true]),
      tags: ["context:second-crack-measurement"],
      rubric: rubric(["interpret-crack-change", "Compare measured crack widths before and after a controlled model test.",
        "Selects the dry crack as having the larger change.",
        "Recognizes that the wet crack changed but incorrectly reports change in both cracks.",
        "Selects that only the wet crack widened in this test."],
        ["recognize-dry-control", "Recognize the result for the dry comparison block.",
        "Selects that the dry crack changed more than the wet crack.",
        "Selects that the dry crack widened along with the wet crack.",
        "Selects that the dry crack did not widen."]),
      adaptations: access(
        "Compare before and after for each rock on its own, then compare how the two rocks changed.",
        "Which conclusion fits the change in the two cracks?",
        "Inspect the two before-and-after records. Select the conclusion supported by both.",
        "Facilitator: present two large pairs of boards with exaggerated, proportional crack widths. Label each pair and read the measurements. Scan the conclusions at an even pace.",
        "The two models start with 1 mm cracks. After six equal freeze and thaw cycles, the wet crack is 4 mm and the dry crack is 1 mm.",
      ),
    },
    {
      id: "science-35-matter-model", title: "Represent particles too small to see",
      skillId: MATTER, type: "tap", phase: "instruction", difficulty: "intro",
      prompt: "The dark marks in these two drawings represent sugar particles. Before stirring, the sugar marks are grouped at the bottom. After dissolving, the same marks are spread through the water. What do the dark marks stand for?",
      choices: choices(["Parts of sugar", true], ["Actual grain size", false], ["Holes in water", false]),
      assetRefs: ["particle-comparison"],
      adaptations: access(
        "Use the legend to tell what the drawing represents. The marks are larger than the tiny particles they stand for.",
        "Dark marks stand for something. What do they show?",
        "Follow the key from its symbol to the two containers. Select what the symbol represents.",
        "Facilitator: provide one-piece relief boards for before and after. Identify the raised bumps as diagram symbols as the learner explores. Read the legend and scan all choices.",
      ),
    },
    {
      id: "science-35-matter-guide", title: "Compare what changes in a model",
      skillId: MATTER, type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "Look at the before and after drawings. Count the sugar marks in each, then look at where they sit. Match the model to the change it shows.",
      choices: choices(["Same; spread out", true], ["Fewer; same place", false], ["More; all on top", false]),
      assetRefs: ["particle-comparison"],
      adaptations: access(
        "Compare the number of marks first and their locations second. The model does not show every particle.",
        "Count dark marks in both. Then compare where they are.",
        "Inspect both panels. Select one statement that describes the count and positions.",
        "Facilitator: give two large raised-mark panels. Let the learner inspect both by touch, then scan each complete count-and-position description at an even pace.",
      ),
    },
    {
      id: "science-35-matter-practice", title: "Use a model to explain disappearing crystals",
      skillId: MATTER, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "A class stirs a small amount of salt into water. The visible salt crystals disappear. Which model explains how the salt can still be there?",
      choices: choices(["Salt vanishes", false], ["Salt spreads out", true], ["Salt becomes water", false]),
      tags: ["context:salt-solution-model"],
      adaptations: access(
        "Compare what each model says happened to the salt after you can no longer see the crystals.",
        "The grains are no longer visible. Pick a model that explains how salt is still there.",
        "Inspect the candidate particle models. Select one that explains the observation.",
        "Facilitator: offer a full-width card with a raised cup outline for each candidate. Give each description neutrally, then scan the written options in order.",
        "A class stirs salt into water. The visible crystals disappear.",
      ),
    },
    {
      id: "science-35-matter-draw", title: "Draw air moving into a pouch",
      skillId: MATTER, type: "draw", phase: "independent_practice", difficulty: "stretch",
      prompt: "A sealed virtual device moves air from a large chamber into a small flexible pouch. Draw the chamber and pouch before and after. Use equal marks, each standing for the same amount of air. Label what each mark represents and what moved.",
      tags: ["context:air-transfer-drawing"],
      rubric: rubric(["construct-particle-model", "Construct a symbolic model of air particles changing location within a sealed device.",
        "Draws the device but does not represent air as particles.",
        "Represents air as particles but does not show movement between chamber and pouch, or adds unexplained marks.",
        "Labels air particle marks and shows fewer in the chamber and more in the pouch, with the same total in both panels."],
        ["mark-and-label-air", "Use a consistent symbol and legend for the air in both panels.",
        "Uses no identifiable symbol for air.",
        "Uses symbols for air, but they are inconsistent or the legend is missing.",
        "Labels a consistent symbol for air and uses it in both panels."]),
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "Draw two panels. In each panel, outline a chamber and a pouch. Use equal marks for equal amounts of air. Label what a mark represents and show which marks moved into the pouch.",
            responseMode: "drawing",
            supports: ["Allow paper or on-screen drawing. Offer a blank two-panel frame without any preplaced particle marks."],
          },
        },
      },
    },
    {
      id: "science-35-matter-check", title: "Explain air that cannot be seen",
      skillId: MATTER, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "A pump adds invisible air to a ball. The ball becomes firmer and no air escapes. Which model explains what the pump added?",
      choices: choices(["More air particles", true], ["Empty gaps only", false], ["Bigger particles", false]),
      tags: ["context:pumped-ball"],
      adaptations: access(
        "Consider what entered the ball. Compare models that change the count, the size, or neither.",
        "What changes in a particle model?",
        "Inspect the proposed changes in the ball model. Select the change that explains adding air.",
        "Facilitator: offer three large raised candidate diagrams showing more bumps of equal size, empty gaps without new bumps, and larger bumps. Describe each as a candidate, then scan without pointing.",
        "A pump adds invisible air to a ball. The ball becomes firmer and no air escapes.",
      ),
    },
    {
      id: "science-35-matter-reteach", title: "Distinguish a drawing from what we can see",
      skillId: MATTER, type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "A particle picture uses visible marks for matter that can be too small to see. Where are the marks visible: in the drawing, or as individual particles in a cup of dissolved sugar?",
      choices: choices(["On the model page", true], ["In the cup itself", false], ["Both, actual size", false]),
      assetRefs: ["particle-comparison"],
      adaptations: access(
        "Separate the visible drawing from the actual mixture. A diagram mark is a symbol.",
        "A drawing has marks. Can you see the individual particles in the actual cup?",
        "Inspect the symbol in the model key. Select the location where the marks are visible.",
        "Facilitator: present the relief model and a broad card labeled actual mixture. Compare the model symbol with the real mixture conceptually; no handling or tasting is needed.",
      ),
    },
    {
      id: "science-35-matter-transfer", title: "Use a particle model when air moves",
      skillId: MATTER, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "In a virtual room, a fan blows air across a hanging paper strip. The strip moves even though the air stays invisible. Which model explains what reached the strip?",
      choices: choices(["Air particles", true], ["No matter", false], ["New paper", false]),
      tags: ["context:virtual-fan-and-strip"],
      adaptations: access(
        "Compare the candidate explanations for what moved from the fan to the strip. Base the choice on the observed motion and the particle idea.",
        "Which particle model explains the movement?",
        "Inspect each explanation for what reaches the paper. Select the one supported by the observation.",
        "Facilitator: offer a broad relief board showing the fan and hanging paper, then read each proposed explanation without emphasis. Record the learner’s chosen explanation.",
        "A virtual fan blows toward a hanging paper strip. The strip moves and the air stays invisible.",
      ),
    },
    {
      id: "science-35-matter-summative", title: "Select a model that accounts for dissolved material",
      skillId: MATTER, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "In a virtual test, a spoonful of baking soda dissolves completely in plain water and no material leaves the cup. Each model starts with six marks for the baking soda. Which after model accounts for the material that can no longer be seen?",
      choices: choices(["No marks remain", false], ["Six at bottom", false], ["Six throughout", true]),
      tags: ["context:virtual-baking-soda"],
      rubric: rubric(["represent-dissolved-particles", "Recognize a model that accounts for the dissolved material and shows its changed distribution.",
        "Selects a model in which the dissolved material vanishes.",
        "Selects a model that keeps the marks but leaves them grouped at the bottom.",
        "Selects a model with the same number of marks spread through the cup."],
        ["retain-material", "Account for the dissolved material in the model.",
        "Selects no after marks.",
        "Indicates material remains but leaves the after model unspecified.",
        "Selects an after model retaining all six marks."]),
      adaptations: access(
        "Compare the after models for both count and location, and check them against the observed change.",
        "Pick the best after model.",
        "Inspect the three after models. Select one that fits both the starting model and the observed result.",
        "Facilitator: offer three large one-piece relief cup boards with the candidate mark layouts. Name the choices only after exploration and allow time to scan each.",
        "In a virtual cup, baking soda dissolves completely in plain water. No material leaves. The before model uses six marks.",
      ),
    },
    {
      id: "science-35-brightness-model", title: "Distinguish a light reading from a lamp setting",
      skillId: BRIGHTNESS, type: "tap", phase: "instruction", difficulty: "intro",
      prompt: "This virtual test uses one lamp at one setting. The same sensor reads the light at two distances. The record lists how much light reached the sensor. The reading increases with the amount of light arriving at the sensor. What does a higher reading mean?",
      choices: choices(["More light arrives", true], ["Higher setting", false], ["A different lamp", false]),
      assetRefs: ["lamp-distance-record"],
      adaptations: access(
        "The lamp setting stays fixed. Use the sensor key to interpret a measurement.",
        "Same lamp, same setting. What does a higher sensor reading show?",
        "Inspect the sensor key. Select what the recorded numbers measure.",
        "Facilitator: use a large relief board for one fixed lamp and two sensor positions. Read the diagram key, then scan the meanings without cueing a choice.",
      ),
    },
    {
      id: "science-35-brightness-guide", title: "Compare light at two distances",
      skillId: BRIGHTNESS, type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "The virtual sensor at 1 m recorded 40 units, and at 2 m it recorded 10 units. The lamp and its setting did not change. Match the farther position to its recorded reading.",
      choices: choices(["40 units", false], ["10 units", true], ["Same at both", false]),
      assetRefs: ["lamp-distance-record"],
      adaptations: access(
        "Find the longer measured distance first, then read the number next to that sensor.",
        "Farther sensor. Pick its light reading.",
        "Compare the two distance rows. Select the reading from the farther row.",
        "Facilitator: offer one wide relief board with two paths from the lamp of proportional length and labeled readings. Let the learner trace both before scanning the values.",
      ),
    },
    {
      id: "science-35-brightness-practice", title: "Choose a test of distance alone",
      skillId: BRIGHTNESS, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      prompt: "Which virtual setup tests how distance alone affects the light that reaches a sensor? When an option uses the same lamp, the setting also stays the same.",
      choices: choices(["Same lamp: 1 & 3 m", true], ["Two lamps at 1 m", false], ["Dim 1m; bright 3m", false]),
      tags: ["context:test-light-distance"],
      adaptations: access(
        "Check what changes and what stays the same in each setup. The question is about distance alone.",
        "Test only distance. Pick a setup.",
        "Inspect the source and distance in each setup. Select the one suited to the question.",
        "Facilitator: offer three wide setup cards with source and distance shown. Specify that the same lamp uses the same setting. Read all three setup descriptions without emphasis.",
        "This virtual test asks how distance alone affects a light sensor. A lamp that is used twice stays at the same setting.",
      ),
    },
    {
      id: "science-35-brightness-check", title: "Make a prediction about a fixed source",
      skillId: BRIGHTNESS, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "A sensor moves farther from one virtual lamp in a dark room. The sensor faces the lamp, which stays at the same setting. What change should you predict in the sensor reading?",
      choices: choices(["Reading goes up", false], ["Reading unchanged", false], ["Reading goes down", true]),
      tags: ["context:repeated-lamp-test"],
      adaptations: access(
        "Separate the sensor’s position from the lamp setting. Make a prediction for the light arriving at the new position.",
        "Predict the reading change.",
        "Inspect the before and after sensor positions. Select the predicted direction of change.",
        "Facilitator: present a wide board with a lamp fixed at one end and two marked sensor positions. Indicate the direction of movement without discussing the readings, then scan the choices.",
        "In a dark virtual room, a sensor moves farther from the lamp while facing it. The lamp stays at one setting.",
      ),
    },
    {
      id: "science-35-brightness-reteach", title: "Connect position to the light reaching a sensor",
      skillId: BRIGHTNESS, type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "The lamp stays at one setting. Move the sensor in the model from 2 m to 1 m, closer to the lamp. Compare the readings at those positions. What happened to the amount of light reaching the sensor?",
      choices: choices(["More arrived", true], ["Less arrived", false], ["Same amount", false]),
      assetRefs: ["lamp-distance-record"],
      adaptations: access(
        "Find the starting reading in the 2 m row and the new reading in the 1 m row. The larger reading means more light reached the sensor.",
        "Move closer: 2 m to 1 m. More light, less, or the same?",
        "Compare the 2 m and 1 m readings in order. Select the change in light reaching the sensor.",
        "Facilitator: mark the 2 m and 1 m positions on a wide tactile path with the lamp at one end. Read each sensor value without emphasis and scan the three changes.",
        "The lamp stays fixed at one setting. The sensor moves closer, from 2 m to 1 m.",
      ),
    },
    {
      id: "science-35-brightness-transfer", title: "Explain the Sun’s brightness as seen from Earth",
      skillId: BRIGHTNESS, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "The Sun is a star. Some other stars give off more light than the Sun. Stars differ in their distance from Earth. Use the virtual lamp model to select a reason the Sun appears much brighter from Earth. Use the model only; never look at the Sun.",
      choices: choices(["Sun is much closer", true], ["Sun emits most", false], ["Earth lights Sun", false]),
      tags: ["context:sun-and-distant-stars"],
      adaptations: access(
        "The question is about appearance from Earth. Compare the explanations against both facts about the stars.",
        "Why does the Sun look brighter from Earth? Use the model.",
        "Consider both distance and source output. Select an explanation for how bright the Sun appears from Earth.",
        "Facilitator: use a diagram with Earth, Sun, and a farther star. Label the objects and describe what the prompt says about output. Use the diagram indoors and scan the explanations in order.",
        "The Sun is a star. Some other stars give off more light than it does. Stars differ in distance from Earth. Use only the model; never look at the Sun.",
      ),
    },
    {
      id: "science-35-brightness-summative", title: "Use readings to support an apparent-brightness claim",
      skillId: BRIGHTNESS, type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "A model compares two virtual stars that give off equal amounts of light. Star P is 3 units away and the sensor reads 25. Star Q is 6 units away and the sensor reads 6. Which claim about apparent brightness and distance is supported by these records?",
      choices: choices(["Equal readings", false], ["P brighter: nearer", true], ["Q brighter: far", false]),
      tags: ["context:equal-output-stars"],
      rubric: rubric(["distance-and-apparent-brightness", "Select a claim connecting distance and apparent brightness when light output is held equal.",
        "Treats equal source output as equal light reaching the sensor.",
        "Notices a difference in the star distances but misidentifies which source appears brighter.",
        "Selects that the closer star, Star P, appears brighter."],
        ["compare-sensor-readings", "Select the comparison that matches how much light reached the sensor.",
        "Treats the readings as equal.",
        "Selects that the lower reading represents the apparently brighter star.",
        "Selects Star P as apparently brighter, consistent with the higher reading."]),
      adaptations: access(
        "Compare the two readings, then relate the larger reading to the distance of that star.",
        "Pick the claim that fits both records.",
        "Inspect the distance and reading pairs for both stars. Select a claim supported by the records.",
        "Facilitator: provide two wide raised record cards with proportional distance lines and the sensor readings. Read each record neutrally, then scan each whole claim.",
        "The virtual stars give off equal amounts of light. P: distance 3, sensor reading 25. Q: distance 6, sensor reading 6.",
      ),
    },
  ],
};

// The seal binds the candidate to its exact content. Curriculum owners record
// their approval on the pull request before the pack may merge.
export const science35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [LIFE, WEATHER, WEATHERING, MATTER, BRIGHTNESS],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Five Grades 3–5 sequences cover life cycles, seasonal weather, rock weathering, particles of matter, and apparent brightness.",
});
