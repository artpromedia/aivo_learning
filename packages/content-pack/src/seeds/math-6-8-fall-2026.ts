/**
 * Math, grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on `k12w1-math-k-8`
 * (grade 6-8 skills). The unit is one proportional-reasoning arc carried by
 * a single through-line: the Harbor View Middle School robotics club runs a
 * watermelon agua fresca stand at the fall community festival to fund its
 * $600 regional-competition trip. Every number in the unit comes from that
 * stand — its 2:3 purée-to-water recipe, the cup and ice it buys, the car
 * wash that started the fund, the booth fee, and the final tally.
 *
 * Skills in arc order:
 *   grade 6 — ratio language (ccss-math.6.RP.A.1) → unit rate / better buy
 *     (ccss-math.6.RP.A.2) → ratio tables and scaling (ccss-math.6.RP.A.3a)
 *     → percent of a whole and the whole from a part (ccss-math.6.RP.A.3c);
 *   grade 7 — the constant of proportionality as an equation y = kx
 *     (ccss-math.7.RP.A.2c) → reading points such as (0, 0) and (1, k) on a
 *     proportional graph (ccss-math.7.RP.A.2d) → multistep percent: discount
 *     and tax, percent increase, a percent donation (ccss-math.7.RP.A.3);
 *   grade 8 — slope as a constant rate of change shown with similar slope
 *     triangles (ccss-math.8.EE.B.6) → linear models y = mx + b with a rate
 *     and an initial value, contrasted with proportional lines
 *     (ccss-math.8.F.B.4).
 *
 * The SVG math models are the ones the prompts depend on: a double number
 * line, a ratio table, a tape diagram, cup price tags, the proportional
 * recipe graph with two slope triangles, and the cost-vs-revenue graph.
 * Reteaching targets the two misconceptions the formative checks expose:
 * additive scaling ("always one more cup of water") and "every straight line
 * is proportional". Transfer moves to bike-share pricing and mural paint.
 * Numeric answers are always scored by choice, never by voice matching.
 *
 * Levels: STANDARD and SUPPORTED learners work the full problems (SUPPORTED
 * with chunked worked steps and fewer choices); LOW_VERBAL learners answer
 * with one number or word or a tap; NON_VERBAL learners answer every item by
 * tapping or dragging on-screen models; PRE_SYMBOLIC learners work with a
 * facilitator and the real, age-respectful materials of a drink stand
 * (photo-labeled water jugs, a 1-cup measure, full-size plastic cups, a
 * banded goal jar, palm-size foam blocks — no small parts), and evidence is
 * observed anticipation, matching, one-for-each placement and more/same
 * choices.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const RECIPE_DNL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 118'><text x='160' y='14' font-size='9' text-anchor='middle' fill='#333' font-family='sans-serif'>Agua fresca recipe: 2 cups purée for every 3 cups water</text><text x='4' y='48' font-size='9' fill='#c0392b' font-family='sans-serif'>purée (cups)</text><text x='4' y='88' font-size='9' fill='#1f6fb2' font-family='sans-serif'>water (cups)</text><rect x='118' y='22' width='24' height='88' rx='5' fill='none' stroke='#e8a33d' stroke-width='2'/><g stroke='#bbb' stroke-dasharray='3 3'><line x1='90' y1='51' x2='90' y2='79'/><line x1='130' y1='51' x2='130' y2='79'/><line x1='170' y1='51' x2='170' y2='79'/><line x1='210' y1='51' x2='210' y2='79'/><line x1='250' y1='51' x2='250' y2='79'/><line x1='290' y1='51' x2='290' y2='79'/></g><g stroke='#333' stroke-width='2'><line x1='78' y1='45' x2='305' y2='45'/><line x1='78' y1='85' x2='305' y2='85'/><line x1='90' y1='39' x2='90' y2='51'/><line x1='130' y1='39' x2='130' y2='51'/><line x1='170' y1='39' x2='170' y2='51'/><line x1='210' y1='39' x2='210' y2='51'/><line x1='250' y1='39' x2='250' y2='51'/><line x1='290' y1='39' x2='290' y2='51'/><line x1='90' y1='79' x2='90' y2='91'/><line x1='130' y1='79' x2='130' y2='91'/><line x1='170' y1='79' x2='170' y2='91'/><line x1='210' y1='79' x2='210' y2='91'/><line x1='250' y1='79' x2='250' y2='91'/><line x1='290' y1='79' x2='290' y2='91'/></g><g font-size='10' text-anchor='middle' font-family='sans-serif' fill='#c0392b'><text x='90' y='34'>0</text><text x='130' y='34'>2</text><text x='170' y='34'>4</text><text x='210' y='34'>6</text><text x='250' y='34'>8</text><text x='290' y='34'>10</text></g><g font-size='10' text-anchor='middle' font-family='sans-serif' fill='#1f6fb2'><text x='90' y='104'>0</text><text x='130' y='104'>3</text><text x='170' y='104'>6</text><text x='210' y='104'>9</text><text x='250' y='104'>12</text><text x='290' y='104'>15</text></g></svg>`;

const CUP_PRICES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><text x='150' y='14' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>9-ounce festival cups</text><g stroke-width='2'><rect x='14' y='24' width='126' height='76' rx='8' fill='#fdf3d8' stroke='#a8741a'/><rect x='160' y='24' width='126' height='76' rx='8' fill='#e3eefa' stroke='#1f6fb2'/></g><circle cx='28' cy='38' r='4' fill='#fff' stroke='#a8741a'/><circle cx='174' cy='38' r='4' fill='#fff' stroke='#1f6fb2'/><g text-anchor='middle' font-family='sans-serif' fill='#333'><text x='77' y='46' font-size='12' font-weight='bold'>PACK A</text><text x='77' y='66' font-size='11'>50 cups</text><text x='77' y='90' font-size='16' font-weight='bold'>$4.00</text><text x='223' y='46' font-size='12' font-weight='bold'>PACK B</text><text x='223' y='66' font-size='11'>120 cups</text><text x='223' y='90' font-size='16' font-weight='bold'>$8.40</text></g></svg>`;

const RATIO_TABLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 350 110'><rect x='10' y='20' width='90' height='30' fill='#fbe3df'/><rect x='10' y='50' width='90' height='30' fill='#e3eefa'/><rect x='140' y='20' width='40' height='60' fill='#fdf3d8'/><g stroke='#555' stroke-width='1.5' fill='none'><rect x='10' y='20' width='290' height='60'/><line x1='10' y1='50' x2='300' y2='50'/><line x1='100' y1='20' x2='100' y2='80'/><line x1='140' y1='20' x2='140' y2='80'/><line x1='180' y1='20' x2='180' y2='80'/><line x1='220' y1='20' x2='220' y2='80'/><line x1='260' y1='20' x2='260' y2='80'/></g><g font-family='sans-serif' text-anchor='middle' fill='#333'><text x='55' y='38' font-size='9'>purée, p (cups)</text><text x='55' y='68' font-size='9'>water, w (cups)</text><g font-size='11'><text x='120' y='39'>1</text><text x='160' y='39'>2</text><text x='200' y='39'>4</text><text x='240' y='39'>6</text><text x='280' y='39'>10</text><text x='120' y='69'>1.5</text><text x='160' y='69'>3</text><text x='200' y='69'>6</text><text x='240' y='69'>9</text><text x='280' y='69'>15</text></g><text x='175' y='100' font-size='10'>Every column: water = 1.5 × purée</text></g><path d='M306 32 q20 18 0 36' stroke='#e8a33d' stroke-width='2' fill='none'/><polygon points='303,70 312,63 312,74' fill='#e8a33d'/><text x='318' y='54' font-size='10' fill='#a8741a' font-family='sans-serif'>×1.5</text></svg>`;

const GOAL_TAPE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 104'><text x='76' y='18' font-size='9' text-anchor='middle' fill='#333' font-family='sans-serif'>car wash: $240</text><path d='M20 30 V24 H132 V30' fill='none' stroke='#333' stroke-width='1.5'/><g stroke='#333' stroke-width='1.5'><rect x='20' y='32' width='28' height='26' fill='#e8a33d'/><rect x='48' y='32' width='28' height='26' fill='#e8a33d'/><rect x='76' y='32' width='28' height='26' fill='#e8a33d'/><rect x='104' y='32' width='28' height='26' fill='#e8a33d'/><rect x='132' y='32' width='28' height='26' fill='#fff'/><rect x='160' y='32' width='28' height='26' fill='#fff'/><rect x='188' y='32' width='28' height='26' fill='#fff'/><rect x='216' y='32' width='28' height='26' fill='#fff'/><rect x='244' y='32' width='28' height='26' fill='#fff'/><rect x='272' y='32' width='28' height='26' fill='#fff'/></g><g font-size='8' text-anchor='middle' fill='#333' font-family='sans-serif'><text x='20' y='69'>0%</text><text x='132' y='69'>40%</text><text x='300' y='69'>100%</text></g><path d='M20 74 V80 H300 V74' fill='none' stroke='#333' stroke-width='1.5'/><text x='160' y='95' font-size='10' text-anchor='middle' fill='#333' font-family='sans-serif'>trip goal = ? dollars (each part is 10%)</text></svg>`;

const RECIPE_GRAPH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 205'><g stroke='#ddd' stroke-width='1'><line x1='80' y1='20' x2='80' y2='170'/><line x1='120' y1='20' x2='120' y2='170'/><line x1='160' y1='20' x2='160' y2='170'/><line x1='200' y1='20' x2='200' y2='170'/><line x1='240' y1='20' x2='240' y2='170'/><line x1='40' y1='20' x2='240' y2='20'/><line x1='40' y1='50' x2='240' y2='50'/><line x1='40' y1='80' x2='240' y2='80'/><line x1='40' y1='110' x2='240' y2='110'/><line x1='40' y1='140' x2='240' y2='140'/></g><g stroke='#333' stroke-width='1.5'><line x1='40' y1='170' x2='246' y2='170'/><line x1='40' y1='170' x2='40' y2='14'/></g><g font-family='sans-serif' font-size='9' fill='#333' text-anchor='middle'><text x='40' y='182'>0</text><text x='80' y='182'>2</text><text x='120' y='182'>4</text><text x='160' y='182'>6</text><text x='200' y='182'>8</text><text x='240' y='182'>10</text><text x='140' y='198'>purée (cups)</text><text x='12' y='95' transform='rotate(-90 12 95)'>water (cups)</text></g><g font-family='sans-serif' font-size='9' fill='#333' text-anchor='end'><text x='34' y='143'>3</text><text x='34' y='113'>6</text><text x='34' y='83'>9</text><text x='34' y='53'>12</text><text x='34' y='23'>15</text></g><line x1='40' y1='170' x2='240' y2='20' stroke='#c0392b' stroke-width='2.5'/><path d='M80 140 H120 V110' fill='none' stroke='#1f6fb2' stroke-width='2'/><path d='M120 110 H200 V50' fill='none' stroke='#1f9d55' stroke-width='2'/><g font-family='sans-serif' font-size='8'><text x='100' y='152' text-anchor='middle' fill='#1f6fb2'>run 2</text><text x='123' y='130' fill='#1f6fb2'>rise 3</text><text x='165' y='121' text-anchor='middle' fill='#1f9d55'>run 4</text><text x='204' y='83' fill='#1f9d55'>rise 6</text><text x='66' y='166' fill='#333'>(1, 1.5)</text></g><g fill='#c0392b'><circle cx='40' cy='170' r='3.5'/><circle cx='80' cy='140' r='3.5'/><circle cx='120' cy='110' r='3.5'/><circle cx='160' cy='80' r='3.5'/><circle cx='200' cy='50' r='3.5'/></g><circle cx='60' cy='155' r='4.5' fill='#e8a33d' stroke='#333'/></svg>`;

const COST_REVENUE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 205'><g stroke='#ddd' stroke-width='1'><line x1='90' y1='30' x2='90' y2='170'/><line x1='140' y1='30' x2='140' y2='170'/><line x1='190' y1='30' x2='190' y2='170'/><line x1='240' y1='30' x2='240' y2='170'/><line x1='40' y1='30' x2='240' y2='30'/><line x1='40' y1='65' x2='240' y2='65'/><line x1='40' y1='100' x2='240' y2='100'/><line x1='40' y1='135' x2='240' y2='135'/></g><g stroke='#333' stroke-width='1.5'><line x1='40' y1='170' x2='246' y2='170'/><line x1='40' y1='170' x2='40' y2='24'/></g><g font-family='sans-serif' font-size='9' fill='#333' text-anchor='middle'><text x='40' y='182'>0</text><text x='90' y='182'>10</text><text x='140' y='182'>20</text><text x='190' y='182'>30</text><text x='240' y='182'>40</text><text x='140' y='198'>cups sold, n</text><text x='12' y='100' transform='rotate(-90 12 100)'>dollars</text></g><g font-family='sans-serif' font-size='9' fill='#333' text-anchor='end'><text x='34' y='173'>$0</text><text x='34' y='138'>$20</text><text x='34' y='103'>$40</text><text x='34' y='68'>$60</text><text x='34' y='33'>$80</text></g><line x1='40' y1='170' x2='240' y2='30' stroke='#1f9d55' stroke-width='2.5'/><line x1='40' y1='117.5' x2='240' y2='82.5' stroke='#c0392b' stroke-width='2.5'/><g font-family='sans-serif' font-size='9' font-weight='bold'><text x='176' y='62' text-anchor='end' fill='#1f9d55'>revenue</text><text x='236' y='76' text-anchor='end' fill='#c0392b'>cost</text></g><g font-family='sans-serif' font-size='8' fill='#333'><text x='44' y='108'>fee $30</text><text x='146' y='114'>(20, 40)</text></g><circle cx='40' cy='117.5' r='3.5' fill='#c0392b'/><circle cx='140' cy='100' r='4' fill='#e8a33d' stroke='#333'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "math-6-8-fall-2026",
  title: "Math · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "6",
  skillGraphRefs: ["k12w1-math-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-07T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full grade 6-8 problems set in the festival-stand investigation, with the double number line, ratio table, tape diagram, price tags, or graph beside every item; learners select, tap several answers, drag values into tables, match lines to equations, explain a choice aloud to the tutor, and draw cost and revenue graphs.",
      supports: ["math model beside every item", "read-aloud prompt audio with captions"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "The same problems chunked into worked steps (find the unit rate, then scale; find one part, then the whole; sale price, then tax), with a modeled first step, at most three on-screen choices, an on-screen calculator, and extra thinking time always on.",
      supports: ["worked first step before each item", "at most three choices on screen", "on-screen calculator"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Prompts shrink to the key numbers in short lines, with the setup of each calculation shown but never its result; learners answer by tapping one of two or three cards tied to the item's real choices, or by pointing to a spot on the model.",
      supports: ["key numbers highlighted in short-line prompts", "number cards read aloud on touch"],
      responseModes: ["selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: learners tap points and number cards, drag water amounts into ratio-table columns, step through tape-diagram parts, and drag line cards onto equations; captions narrate each model as it animates.",
      supports: ["tap and drag targets on every model", "captioned step-through animations"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Facilitator-mediated work with the real materials of a drink stand, chosen to respect teen learners: photo-labeled water-only jugs, a 1-cup measure, full-size plastic festival cups as batch tokens, a clear goal jar with ten tape bands, and palm-size foam blocks for towers (no small parts). Evidence is observed anticipation of a pattern, matching a 2-and-3 batch, one-for-each placement, and choosing the jar or tower that is more, full, or growing evenly.",
      supports: [
        "drink-stand materials kit (water-only jugs, 1-cup measure, full-size cups, foam blocks)",
        "facilitator script with an observation note for every item",
      ],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-recipe-dnl",
      kind: "inline_svg",
      src: RECIPE_DNL_SVG,
      alt: "Double number line for the agua fresca recipe, 2 cups of purée for every 3 cups of water. The purée line is marked 0, 2, 4, 6, 8, 10 cups; the water line underneath is marked 0, 3, 6, 9, 12, 15 cups, with dashed lines joining matched pairs and the 2-and-3 pair outlined.",
    },
    {
      id: "img-cup-prices",
      kind: "inline_svg",
      src: CUP_PRICES_SVG,
      alt: "Two price tags for 9-ounce festival cups: Pack A is 50 cups for $4.00, and Pack B is 120 cups for $8.40.",
    },
    {
      id: "img-ratio-table",
      kind: "inline_svg",
      src: RATIO_TABLE_SVG,
      alt: "Ratio table with a top row of purée, p, in cups: 1, 2, 4, 6, 10, and a bottom row of water, w, in cups: 1.5, 3, 6, 9, 15. A curved arrow labeled times 1.5 points from the top row to the bottom row, and a caption reads: every column, water = 1.5 × purée.",
    },
    {
      id: "img-goal-tape",
      kind: "inline_svg",
      src: GOAL_TAPE_SVG,
      alt: "Tape diagram of the trip goal split into 10 equal parts, each 10%. The first 4 parts are shaded and bracketed 'car wash: $240'; marks below read 0%, 40%, and 100%, and a bracket under the whole tape reads 'trip goal = ? dollars'.",
    },
    {
      id: "img-recipe-graph",
      kind: "inline_svg",
      src: RECIPE_GRAPH_SVG,
      alt: "Coordinate graph with purée in cups (0 to 10) across and water in cups (0 to 15) up. A straight line starts at (0, 0) and passes through plotted points (2, 3), (4, 6), (6, 9), and (8, 12); the point (1, 1.5) is highlighted and labeled. A small slope triangle from (2, 3) to (4, 6) is labeled run 2, rise 3, and a larger one from (4, 6) to (8, 12) is labeled run 4, rise 6.",
    },
    {
      id: "img-cost-revenue",
      kind: "inline_svg",
      src: COST_REVENUE_SVG,
      alt: "Graph of the stand's money with cups sold, n, from 0 to 40 across and dollars from $0 to $80 up. A green revenue line starts at (0, 0) and rises to $80 at 40 cups. A red cost line starts at the $30 booth fee on the vertical axis and rises to $50 at 40 cups. The two lines cross at the highlighted point (20, 40).",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "math-68-inst-01",
      title: "The festival stand recipe",
      skillId: "ccss-math.6.RP.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Meet the Harbor View Middle School robotics club. To pay for its $600 trip to the regional competition, the club is running a watermelon agua fresca stand at the fall community festival. The recipe is a RATIO: for every 2 cups of watermelon purée, the crew adds 3 cups of water. We write it 2:3, read it '2 to 3,' or say '3 cups of water for every 2 cups of purée.' The double number line keeps the two amounts matched as a batch grows: 4 cups of purée go with 6 cups of water, 6 go with 9, and 10 go with 15. A ratio can also compare a part to the whole: one batch makes 2 + 3 = 5 cups of drink, so purée is 2 of every 5 cups.",
      difficulty: "intro",
      assetRefs: ["img-recipe-dnl"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Recipe: 2 cups purée, 3 cups water. On the number line, point to the water that goes with 4 cups of purée.",
            responseMode: "pointing",
            supports: ["one matched pair highlighted at a time", "numbers read aloud on touch"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the double number line fill in one matched pair at a time, with captions. Tap each pair as it lights up: 2 with 3, 4 with 6, 6 with 9.",
            responseMode: "pointing",
            supports: ["captioned pair-by-pair animation", "large tap targets on each tick mark"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at a table, set out a red-tinted water jug labeled with a watermelon photo, a clear water jug, a large clear pitcher, and a 1-cup measuring cup (water only). Make a batch together hand-under-hand: two cups from the red jug, then three from the clear jug, tapping the table once per pour. Start a second batch the same way and pause after the second red pour. Observe whether the learner reaches for or looks toward the clear jug, anticipating the switch, and how many clear pours they make before stopping.",
            responseMode: "manipulation",
            supports: ["water-only batch kit with photo-labeled jugs", "pause-and-wait probe at the switch point"],
          },
        },
      },
    },
    {
      id: "math-68-inst-02",
      title: "From a ratio table to an equation",
      skillId: "ccss-math.7.RP.A.2c",
      type: "narration",
      phase: "instruction",
      prompt:
        "Mei turns the double number line into a ratio table so the crew can scale any batch. Start with the UNIT RATE: 3 cups of water for 2 cups of purée is 3 ÷ 2 = 1.5 cups of water per cup of purée. Now test every column: 2 × 1.5 = 3, 4 × 1.5 = 6, 10 × 1.5 = 15. The water is ALWAYS 1.5 times the purée. That steady multiplier is the CONSTANT OF PROPORTIONALITY, k = 1.5, and it packs the whole table into one equation: w = 1.5p, where p is cups of purée and w is cups of water. Any relationship you can write as y = kx is proportional.",
      difficulty: "intro",
      assetRefs: ["img-ratio-table"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Every column: water = purée × the same number. Tap the card with that number: ×1, ×1.5, or ×3.",
            responseMode: "selection",
            supports: ["×1.5 arrow animates on each column", "three multiplier cards on screen"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the ×1.5 arrow jump from column to column, with captions. Then tap the water box that belongs with 4 cups of purée.",
            responseMode: "pointing",
            supports: ["captioned column-by-column animation", "table cells are tap targets"],
          },
        },
      },
    },
    {
      id: "math-68-inst-03",
      title: "Steepness that never changes",
      skillId: "ccss-math.8.EE.B.6",
      type: "narration",
      phase: "instruction",
      prompt:
        "Plot the table's pairs on a grid, purée across and water up, and they land on one straight line through (0, 0). How steep is it? Use a slope triangle. From (2, 3) to (4, 6) the line runs 2 to the right and rises 3, so slope = rise ÷ run = 3 ÷ 2 = 1.5. Try a bigger triangle, from (4, 6) to (8, 12): run 4, rise 6, and 6 ÷ 4 = 1.5 again. The two triangles have the same angles, so they are SIMILAR, and similar triangles keep the same rise-to-run ratio. That is why a line's slope is the same everywhere along it. A line through the origin with slope m has the equation y = mx; here that is y = 1.5x, the same k as the table. A line that crosses the vertical axis at b instead has the equation y = mx + b.",
      difficulty: "intro",
      assetRefs: ["img-recipe-graph"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The small slope triangle glows, then the big one, while captions show 3 ÷ 2 and 6 ÷ 4. Tap the small triangle, then the big triangle, then the number card both of them make.",
            responseMode: "pointing",
            supports: ["captioned triangle highlighting", "number cards 1.5, 2 and 3 as tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on the table, build a row of four towers from palm-size foam blocks, 1, 2, 3 and 4 blocks tall, each one block taller than the last. Guide the learner's hand along the tops so they feel the even climb. Then hold out two towers for the next spot: one 5 blocks tall (keeps the even climb) and one 8 blocks tall (jumps). Observe which tower the learner reaches for, touches, or places at the end of the row.",
            responseMode: "manipulation",
            supports: ["palm-size foam block towers (no small parts)", "two-tower choice offered at equal distance"],
          },
        },
      },
    },
    {
      id: "math-68-inst-04",
      title: "Straight, but not proportional",
      skillId: "ccss-math.8.F.B.4",
      type: "narration",
      phase: "instruction",
      prompt:
        "Not every straight line is proportional. The festival charges the club a $30 booth fee for the weekend, and every cup sold uses $0.50 of purée, ice and cup. So the total cost C of selling n cups is C = 0.5n + 30. Check it with a table: 0 cups cost $30, 10 cups cost $35, 20 cups cost $40. The RATE OF CHANGE is $0.50 per cup; that is the slope. The INITIAL VALUE is $30, where the cost line starts on the vertical axis. Compare the revenue line: each cup sells for $2.00, so revenue R = 2n starts at (0, 0). The steeper revenue line catches the cost line at 20 cups, where both equal $40.",
      difficulty: "intro",
      assetRefs: ["img-cost-revenue"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Cost starts at $30. Each cup adds 50 cents. Point to where the cost line starts.",
            responseMode: "pointing",
            supports: ["cost line traced slowly from its start", "two short lines of captioned text"],
          },
          NON_VERBAL: {
            prompt:
              "The cost line's starting point pulses, then the line climbs while captions read '$30 to start, +$0.50 per cup.' Tap the starting point, then tap the spot where the two lines meet.",
            responseMode: "pointing",
            supports: ["captioned line animation", "enlarged tap targets on key points"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "math-68-guided-01",
      title: "Scale up the batch",
      skillId: "ccss-math.6.RP.A.3a",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's scale up together. For Saturday the crew wants to use 12 cups of purée. Step 1: how many 2-cup groups of purée are in 12 cups? Six. Step 2: each group needs its own 3 cups of water, so the water grows by the same factor. To check, extend the double number line one more 2-and-3 jump past its end at 10 and 15. How much water goes with 12 cups of purée?",
      difficulty: "core",
      assetRefs: ["img-recipe-dnl"],
      choices: [
        { id: "eighteen", label: "18 cups of water, because 6 groups × 3 = 18", correct: true },
        { id: "thirteen", label: "13 cups of water, because the recipe always has 1 more cup of water", correct: false },
        { id: "eight", label: "8 cups of water, because 12 × 2/3 = 8", correct: false },
        { id: "thirty-six", label: "36 cups of water, because 12 × 3 = 36", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "12 cups purée = six groups of 2. Each group gets 3 cups water. Tap the water: 8, 13, or 18.",
            responseMode: "selection",
            supports: ["three number cards only", "groups shown as brackets on the number line"],
          },
          NON_VERBAL: {
            prompt:
              "The double number line stretches out to 12 cups of purée. Drag the water tick that belongs underneath it: 8, 13, or 18.",
            responseMode: "manipulation",
            supports: ["snap-to-tick drag target", "captioned group-by-group jumps"],
          },
        },
      },
    },
    {
      id: "math-68-guided-02",
      title: "Which pack of cups?",
      skillId: "ccss-math.6.RP.A.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Diego is buying 9-ounce cups for the stand. Let's compare the two price tags by finding each pack's UNIT PRICE, the cost for ONE cup. Pack A: $4.00 ÷ 50 cups. Pack B: $8.40 ÷ 120 cups. Work out both, then decide: which pack is the better buy, and why?",
      difficulty: "core",
      assetRefs: ["img-cup-prices"],
      choices: [
        { id: "pack-b-unit", label: "Pack B: $0.07 per cup is less than Pack A's $0.08 per cup", correct: true },
        { id: "pack-a-total", label: "Pack A: $4.00 is a lower price than $8.40", correct: false },
        { id: "pack-a-flip", label: "Pack A: 50 ÷ 4.00 = 12.5 cups per dollar, more than Pack B gives", correct: false },
        { id: "cannot-compare", label: "Neither: packs with different numbers of cups can't be compared", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Price for one cup. Pack A: $4.00 ÷ 50. Pack B: $8.40 ÷ 120. Use the calculator, then tap the better buy: Pack A or Pack B.",
            responseMode: "selection",
            supports: ["division set up under each tag, result left for the learner", "on-screen calculator and two pack cards"],
          },
          NON_VERBAL: {
            prompt: "Tap each price tag to flip it and see its price for one cup. Then tap the pack that costs less per cup.",
            responseMode: "selection",
            supports: ["flip-to-unit-price tags", "two large pack buttons"],
          },
        },
      },
    },
    {
      id: "math-68-guided-03",
      title: "Find the trip goal",
      skillId: "ccss-math.6.RP.A.3c",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Before the festival, the club's car wash raised $240, and the advisor says that is 40% of the trip goal. The tape diagram splits the goal into 10 equal parts of 10% each, and 4 parts are shaded. Step 1: 4 parts = $240, so 1 part = $240 ÷ 4 = $60. Step 2: the whole goal is 10 parts. What is the trip goal?",
      difficulty: "core",
      assetRefs: ["img-goal-tape"],
      choices: [
        { id: "six-hundred", label: "$600, which is 10 parts × $60", correct: true },
        { id: "ninety-six", label: "$96, which is 40% of $240", correct: false },
        { id: "two-eighty", label: "$280, which is $240 + 40", correct: false },
        { id: "twenty-four-hundred", label: "$2,400, which is $240 × 10", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "4 parts = $240. 1 part = $60. Tap the goal for all 10 parts.",
            responseMode: "selection",
            supports: ["one part's $60 label shown on the tape", "three goal cards on screen"],
          },
          NON_VERBAL: {
            prompt:
              "Tap the tape's parts one at a time; each tap adds $60 to the on-screen counter. When all 10 parts are counted, tap the goal card that matches the counter.",
            responseMode: "selection",
            supports: ["running $60-per-part counter", "parts change color as they are counted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stand a clear plastic goal jar marked with ten equal tape bands on the table, with a basket of palm-size foam blocks beside it (one block fills one band). Fill four bands together, saying 'car wash.' Then say 'Let's finish the goal' and offer the blocks one at a time. Observe whether the learner keeps adding until the top band is full and then stops, pushes the basket away, or signals 'done.'",
            responseMode: "manipulation",
            supports: ["banded clear goal jar with palm-size foam blocks", "full-versus-not-full stop observation"],
          },
        },
      },
    },
    {
      id: "math-68-guided-04",
      title: "Discount, then tax",
      skillId: "ccss-math.7.RP.A.3",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "The school activities office will pay back the cost of one cooler, so Valentina needs the exact register total for the form. The cooler is listed at $40.00, it is 25% off this week, and 8% sales tax is added to the sale price. Chain it with me. Step 1: 25% off means you pay 75%, so the sale price is 0.75 × $40.00 = $30.00. Step 2: tax adds 8% of the sale price, so multiply $30.00 by 1.08. What does Valentina pay at the register?",
      difficulty: "core",
      choices: [
        { id: "thirty-two-forty", label: "$32.40, because $30.00 × 1.08 = $32.40", correct: true },
        { id: "thirty", label: "$30.00, because the sale price is the final price", correct: false },
        { id: "thirty-three-twenty", label: "$33.20, because 25% off and 8% tax make 17% off in one step", correct: false },
        { id: "sixteen-twenty", label: "$16.20, because 25% off means subtract $25 before the tax", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sale price: $30.00. Add 8% tax. Tap the total: $30.00, $32.40, or $33.20.",
            responseMode: "selection",
            supports: ["sale price worked out on screen", "three total cards with an on-screen calculator"],
          },
        },
      },
    },
    {
      id: "math-68-guided-05",
      title: "What the point (1, 1.5) says",
      skillId: "ccss-math.7.RP.A.2d",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Find the highlighted point (1, 1.5) on the recipe graph. Let's read it as a sentence about the stand: the first number is cups of purée, the second number is cups of water. What does this point tell the crew?",
      difficulty: "core",
      assetRefs: ["img-recipe-graph"],
      choices: [
        { id: "unit-rate", label: "For each 1 cup of purée, use 1.5 cups of water: the unit rate", correct: true },
        { id: "swapped", label: "For each 1.5 cups of purée, use 1 cup of water", correct: false },
        { id: "price", label: "One cup of agua fresca sells for $1.50", correct: false },
        { id: "start", label: "This is where the recipe line starts", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Tap the point on the line straight above 1 cup of purée; a caption shows its water amount. Then tap the card that matches it: '1 purée → 1.5 water' or '1.5 purée → 1 water'.",
            responseMode: "selection",
            supports: ["vertical guide line at 1 cup of purée", "two picture-and-number sentence cards"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "math-68-indep-01",
      title: "Say the recipe ratio three ways",
      skillId: "ccss-math.6.RP.A.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "The crew is printing a recipe card for volunteers who join the stand. Using the 2:3 recipe on the double number line, tap EVERY statement that describes the recipe correctly.",
      difficulty: "core",
      assetRefs: ["img-recipe-dnl"],
      choices: [
        { id: "for-every", label: "For every 2 cups of purée there are 3 cups of water", correct: true },
        { id: "water-to-puree", label: "The ratio of water to purée is 3:2", correct: true },
        { id: "part-whole", label: "Purée is 2 out of every 5 cups of the drink", correct: true },
        { id: "part-part-as-whole", label: "Purée is 2/3 of the drink", correct: false },
        { id: "additive", label: "Every batch, of any size, has exactly 1 more cup of water than purée", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One batch: 2 purée, 3 water. Tap each true card: '2 purée for every 3 water', 'purée is 2 of every 5 cups', 'purée is 2/3 of the drink'.",
            responseMode: "selection",
            supports: ["three statement cards with cup pictures", "cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt:
              "One batch is pictured as 2 red cups and 3 clear cups. Each statement card highlights the cups it talks about. Tap every card that matches the picture, then tap done.",
            responseMode: "selection",
            supports: ["card-to-picture highlighting", "multi-select with a done button"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place one batch of full-size plastic festival cups on a tray in a mixed row: 2 red cups (purée) and 3 clear cups (water). Model moving one red cup to the left side of the tray and one clear cup to the right, then invite the learner to sort the rest the same way. Then ask, 'Which side has more?' Observe whether the learner sorts by color into a group of 2 and a group of 3, and whether they touch, point to, or look at the clear side as the larger group.",
            responseMode: "manipulation",
            supports: ["one batch of full-size red and clear cups on a tray (no small parts)", "sort-then-compare observation note"],
          },
        },
      },
    },
    {
      id: "math-68-indep-02",
      title: "Batch cards for every cooler",
      skillId: "ccss-math.6.RP.A.3a",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "On your own: the crew is writing batch cards for coolers of different sizes, and every batch must taste exactly like the 2:3 recipe. Use the ratio table's pattern to drag each water amount to the purée amount it belongs with: 2, 5, 8, and 14 cups of purée.",
      difficulty: "core",
      assetRefs: ["img-ratio-table"],
      choices: [
        { id: "water-3", label: "3 cups of water", value: "puree-2-cups" },
        { id: "water-7-5", label: "7.5 cups of water", value: "puree-5-cups" },
        { id: "water-12", label: "12 cups of water", value: "puree-8-cups" },
        { id: "water-21", label: "21 cups of water", value: "puree-14-cups" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Purée: 2, 5, 8, 14. Drag each water card to its purée.",
            responseMode: "manipulation",
            supports: ["cards read their number on touch", "one water card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each water card onto its purée column in the batch table. A ×1.5 hint arrow is available on request.",
            responseMode: "manipulation",
            supports: ["snap-to-column targets", "optional ×1.5 hint arrow"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use full-size plastic festival cups as batch tokens on a long tray: red cups stand for purée, clear cups for water. Set down 2 red cups and place 3 clear cups beside them while the learner watches. Set down 2 more red cups, then hand the learner clear cups one at a time. Observe whether the learner places clear cups beside the new pair and stops at 3, matching the batch, or keeps going.",
            responseMode: "manipulation",
            supports: ["red and clear full-size cups as batch tokens (no small parts)", "model-then-match tray routine"],
          },
        },
      },
    },
    {
      id: "math-68-indep-03",
      title: "An equation for the cup cost",
      skillId: "ccss-math.7.RP.A.2c",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Diego chose Pack B from the price tags, where each cup costs $0.07. The total cost C of n cups is proportional to n. Which equation gives the cost of any number of cups?",
      difficulty: "core",
      assetRefs: ["img-cup-prices"],
      choices: [
        { id: "kx", label: "C = 0.07n", correct: true },
        { id: "add", label: "C = n + 0.07", correct: false },
        { id: "swapped", label: "n = 0.07C", correct: false },
        { id: "pack-price", label: "C = 8.40n", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One cup costs 7 cents. Tap the cost rule for n cups: C = 0.07n or C = n + 0.07.",
            responseMode: "selection",
            supports: ["two equation cards only", "each card read aloud on touch"],
          },
        },
      },
    },
    {
      id: "math-68-indep-04",
      title: "Same slope, any two points",
      skillId: "ccss-math.8.EE.B.6",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Diego finds the slope of the recipe line using the points (2, 3) and (8, 12). Mei uses (4, 6) and (6, 9). What slope does each of them get, and why?",
      difficulty: "core",
      assetRefs: ["img-recipe-graph"],
      choices: [
        { id: "both-1-5", label: "Both get 1.5, because their slope triangles are similar, so rise ÷ run matches", correct: true },
        { id: "rise-only", label: "Diego gets 9 and Mei gets 3, because slope is the rise", correct: false },
        { id: "run-over-rise", label: "Both get about 0.67, because slope is run ÷ rise", correct: false },
        { id: "bigger-steeper", label: "Diego's slope is bigger, because his triangle is bigger", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Diego's points (2, 3) and (8, 12) and Mei's points (4, 6) and (6, 9) glow on the recipe line. Captions give each pair's change: Diego rise 9, run 6; Mei rise 3, run 2. Tap the slope card that both pairs share: 0.67, 1.5, or 9.",
            responseMode: "selection",
            supports: ["rise and run labels on both triangles", "three slope cards on screen"],
          },
        },
      },
    },
    {
      id: "math-68-indep-05",
      title: "Read the recipe graph",
      skillId: "ccss-math.7.RP.A.2d",
      type: "tap",
      phase: "independent_practice",
      prompt: "Tap EVERY statement that correctly reads a point on the recipe graph.",
      difficulty: "core",
      assetRefs: ["img-recipe-graph"],
      choices: [
        { id: "origin", label: "(0, 0): with no purée, the recipe calls for no water", correct: true },
        { id: "six-nine", label: "(6, 9): 6 cups of purée go with 9 cups of water", correct: true },
        { id: "unit", label: "(1, 1.5): there are 1.5 cups of water per cup of purée", correct: true },
        { id: "nine-six", label: "(9, 6): 9 cups of purée go with 6 cups of water", correct: false },
        { id: "ten-sixteen", label: "(10, 16): 10 cups of purée go with 16 cups of water", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap each point that sits on the line: (0, 0), (6, 9), (9, 6).",
            responseMode: "selection",
            supports: ["three point cards only", "point lights on the graph when its card is touched"],
          },
          NON_VERBAL: {
            prompt: "Each statement card lights up its point on the graph. Tap every card whose point lands exactly ON the line.",
            responseMode: "selection",
            supports: ["card-to-graph highlighting", "multi-select with a done button"],
          },
        },
      },
    },
    {
      id: "math-68-indep-06",
      title: "Sunday's sales jump",
      skillId: "ccss-math.7.RP.A.3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Sales picked up over the weekend: the stand sold 80 cups on Saturday and 100 cups on Sunday. By what percent did sales increase from Saturday to Sunday?",
      difficulty: "core",
      choices: [
        { id: "twenty-five", label: "25%", correct: true },
        { id: "twenty", label: "20%", correct: false },
        { id: "one-twenty-five", label: "125%", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Saturday: 80 cups. Sunday: 100 cups. Percent increase compares the change to Saturday. Tap: 20%, 25%, or 125%.",
            responseMode: "selection",
            supports: ["Saturday and Sunday bars side by side", "three percent cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt:
              "A bar grows from Saturday's 80 cups to Sunday's 100. Saturday's bar splits into four equal 20-cup chunks, and the extra 20 cups glow beside them. Tap the percent card for the increase: 20%, 25%, or 125%.",
            responseMode: "selection",
            supports: ["animated bar model with equal chunks", "three percent cards on screen"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "math-68-form-01",
      title: "Check: the better bag of ice",
      skillId: "ccss-math.6.RP.A.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Quick check. Amara is buying ice to keep the drinks cold. Store A sells a 10-pound bag for $3.50. Store B sells a 16-pound bag for $4.80. Which store has the lower price per pound?",
      difficulty: "core",
      choices: [
        { id: "store-b", label: "Store B: $0.30 per pound, less than Store A's $0.35", correct: true },
        { id: "store-a-total", label: "Store A: $3.50 is less money than $4.80", correct: false },
        { id: "store-a-flip", label: "Store A: 10 ÷ 3.50 ≈ 2.86, which is the smaller number", correct: false },
        { id: "same", label: "Neither: both bags cost the same per pound", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "A: 10 pounds, $3.50. B: 16 pounds, $4.80. Use the divider. Tap the store that is cheaper per pound.",
            responseMode: "selection",
            supports: ["on-screen divider tool", "two large store buttons"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each bag's price onto the divider with its pounds to see its price for one pound. Then tap the store that costs less per pound.",
            responseMode: "manipulation",
            supports: ["drag-to-divide price tool", "per-pound result shown on each bag"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set two open boxes on the table as two 'packs' at the same price. Put one large laminated price card in front of each box so both clearly cost the same. Box A holds 2 full-size plastic festival cups; box B holds 5. Hand the learner a matching laminated 'pay' card and say, 'Same price. Which pack gets the stand more cups?' Observe which box the learner places the pay card on, reaches for, or looks at, and repeat once with the boxes switched sides.",
            responseMode: "manipulation",
            supports: ["two same-price boxes of full-size cups with large laminated cards (no small parts)", "repeat trial with sides switched to rule out position preference"],
          },
        },
      },
    },
    {
      id: "math-68-form-02",
      title: "Check: Tariq's batch",
      skillId: "ccss-math.6.RP.A.3a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check your scaling. Tariq is making a batch with 7 cups of purée. He says, 'The recipe always has one more cup of water than purée, so I need 8 cups of water.' How much water keeps the 2:3 taste?",
      difficulty: "core",
      assetRefs: ["img-recipe-dnl"],
      choices: [
        { id: "ten-five", label: "10.5 cups, 3.5 batches of 3 cups", correct: true },
        { id: "eight", label: "8 cups, one more than the purée", correct: false },
        { id: "four-seven", label: "About 4.7 cups, two-thirds of 7", correct: false },
        { id: "twenty-one", label: "21 cups, three times the purée", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Recipe 2 : 3. Batch: 7 cups purée. Tap the water: 8 or 10.5.",
            responseMode: "selection",
            supports: ["2-and-3 batch groups shown as brackets", "two number cards only"],
          },
          NON_VERBAL: {
            prompt:
              "Drag the 7-cup purée marker onto the double number line, halfway between 6 and 8. Then tap the water amount that lines up under it: 8, 10.5, or 21.",
            responseMode: "manipulation",
            supports: ["snap-to-half-tick marker", "three water cards on screen"],
          },
        },
      },
    },
    {
      id: "math-68-form-03",
      title: "Check: is the cost proportional?",
      skillId: "ccss-math.8.F.B.4",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check: the club's cost rule is C = 0.5n + 30. Priya says, 'The cost graph is a straight line, so cost is proportional to cups sold.' Is she right?",
      difficulty: "core",
      assetRefs: ["img-cost-revenue"],
      choices: [
        { id: "no-intercept", label: "No: at 0 cups the cost is already $30, so the line misses (0, 0)", correct: true },
        { id: "yes-straight", label: "Yes: every straight line shows a proportional relationship", correct: false },
        { id: "yes-rate", label: "Yes: the cost goes up the same $0.50 for every cup", correct: false },
        { id: "no-small", label: "No: 0.5 is less than 1, so it can't be proportional", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The cost line glows on the graph. Tap the spot where it meets the vertical axis, then tap the card 'proportional' or 'not proportional'.",
            responseMode: "selection",
            supports: ["vertical axis highlighted", "two answer cards with line icons"],
          },
        },
      },
    },
    {
      id: "math-68-form-04",
      title: "Check: how big is the booth fee?",
      skillId: "ccss-math.6.RP.A.3c",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check your percents. Priya wants the club to know how much of the trip money the festival's $30 booth fee uses up. What percent of the $600 trip goal is $30?",
      difficulty: "core",
      choices: [
        { id: "five", label: "5%", correct: true },
        { id: "twenty", label: "20%", correct: false },
        { id: "thirty", label: "30%", correct: false },
        { id: "point-oh-five", label: "0.05%", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fee: $30. Goal: $600. Percent means out of 100. Tap: 5%, 20%, or 30%.",
            responseMode: "selection",
            supports: ["$600 goal shown as a 100-square grid of $6 squares", "three percent cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt:
              "The $600 goal is drawn as 100 squares worth $6 each. Tap squares to shade $30 of them; the counter shows dollars shaded. Then tap the percent card that matches the number of shaded squares: 5%, 20%, or 30%.",
            responseMode: "selection",
            supports: ["100-square grid with a running dollar counter", "three percent cards"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "math-68-reteach-01",
      title: "Reteach: count batches, not extra cups",
      skillId: "ccss-math.6.RP.A.3a",
      type: "narration",
      phase: "reteach",
      prompt:
        "If your scaled batch came out wrong, here is the most common trap: ADDING instead of MULTIPLYING. Going from 2 cups of purée to 3 cups of water looks like 'add 1,' but a ratio is a GROUP: every batch is one group of 2 cups of purée and 3 cups of water. Count groups, not extra cups. Seven cups of purée is 7 ÷ 2 = 3.5 groups, so the water is 3.5 × 3 = 10.5 cups. Here is why 'add 1' fails: 20 cups of purée with 21 cups of water would be almost half purée, a thicker, sweeter drink than the recipe, which needs 30 cups of water for 20 cups of purée. On the double number line, every jump to the right adds a WHOLE group to both lines at once.",
      difficulty: "intro",
      assetRefs: ["img-recipe-dnl"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "A batch is a group: 2 purée and 3 water. 7 purée = 3.5 groups. Point to 3.5 groups of water on the line.",
            responseMode: "pointing",
            supports: ["groups drawn as brackets on both lines", "slowed one-group-at-a-time pacing"],
          },
          NON_VERBAL: {
            prompt:
              "Watch whole 2-and-3 groups snap onto the double number line, one per jump, with captions. Tap each group as it lands, then tap the half group that finishes 7 cups of purée.",
            responseMode: "pointing",
            supports: ["captioned group-by-group animation", "half group shaded differently"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build batches on trays, each tray holding 2 red festival cups and 3 clear ones. Slide one finished tray in front of the learner and say 'one batch.' Set an empty tray and loose cups beside it. Observe whether the learner fills the new tray to match the 2-and-3 group or only adds a single cup to the first tray.",
            responseMode: "manipulation",
            supports: ["batch trays with full-size red and clear cups", "matched-tray observation note"],
          },
        },
      },
    },
    {
      id: "math-68-reteach-02",
      title: "Reteach: the zero test and the doubling test",
      skillId: "ccss-math.8.F.B.4",
      type: "narration",
      phase: "reteach",
      prompt:
        "If C = 0.5n + 30 looked proportional to you, stop judging by straightness and run two quick tests. Test 1, the zero test: put in 0 cups. Revenue gives 2 × 0 = $0, but cost gives $30. A proportional relationship must give 0 for 0. Test 2, the doubling test: double the cups from 10 to 20. Revenue doubles, from $20 to $40. Cost goes from $35 to only $40, not double. The $30 booth fee is a head start that never scales with the cups, so the cost line is LINEAR but NOT PROPORTIONAL. On the graph, look where each line meets the vertical axis: revenue at $0, cost at $30.",
      difficulty: "intro",
      assetRefs: ["img-cost-revenue"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Zero cups: revenue $0, cost $30. Point to the line that starts at zero.",
            responseMode: "pointing",
            supports: ["both lines rewind to 0 cups", "starting values shown in large type"],
          },
          NON_VERBAL: {
            prompt:
              "Both lines rewind to 0 cups while captions read their starting values. Tap the line that starts at $0, then the line that starts at $30.",
            responseMode: "pointing",
            supports: ["captioned rewind animation", "lines thickened as tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set two clear jars side by side. Drop 3 palm-size foam blocks into the right-hand jar first, saying 'booth fee.' Then take turns adding one block to EACH jar per round for three rounds. Hold both jars up and invite the learner to point to, touch, or slide forward the jar that has more. Observe whether they consistently choose the jar that started with the head start.",
            responseMode: "manipulation",
            supports: ["two clear jars with palm-size foam blocks", "more-or-same choice repeated each round"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "math-68-trans-01",
      title: "Riding to the festival",
      skillId: "ccss-math.8.F.B.4",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New situation, same math. Kwame is riding to the festival with the city bike-share, which charges $1.00 to unlock a bike plus $0.20 per minute of riding. Which equation gives the cost C of an m-minute ride, and what does a 15-minute ride cost?",
      difficulty: "stretch",
      choices: [
        { id: "rate-plus-fee", label: "C = 0.20m + 1; $4.00", correct: true },
        { id: "combined", label: "C = 1.20m; $18.00", correct: false },
        { id: "no-fee", label: "C = 0.20m; $3.00", correct: false },
        { id: "swapped", label: "C = m + 0.20; $15.20", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "$1 to start. 20 cents each minute. 15 minutes. Tap the total: $3.00, $4.00, or $18.00.",
            responseMode: "selection",
            supports: ["start fee and per-minute rate shown as icons", "three total cards"],
          },
          NON_VERBAL: {
            prompt:
              "The ride meter starts at $1.00 and adds $0.20 each minute while captions count the minutes. Stop it at 15 minutes and tap the matching total card: $3.00, $4.00, or $18.00.",
            responseMode: "selection",
            supports: ["captioned ride meter with a stop button", "three total cards"],
          },
        },
      },
    },
    {
      id: "math-68-trans-02",
      title: "Mixing paint for the mural",
      skillId: "ccss-math.7.RP.A.2c",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Another new context: the art club is mixing 'harbor teal' paint for the festival mural, using 3 cups of blue for every 5 cups of white. White paint W is proportional to blue paint B. Find the constant of proportionality (cups of white per cup of blue). Which choice gives the correct equation AND the correct amount of white for 12 cups of blue? Test each equation on the recipe itself: 3 cups of blue must give 5 cups of white.",
      difficulty: "stretch",
      choices: [
        { id: "five-thirds", label: "W = (5/3)B; 20 cups of white", correct: true },
        { id: "add-eight", label: "W = B + 8; 20 cups of white", correct: false },
        { id: "three-fifths", label: "W = (3/5)B; 7.2 cups of white", correct: false },
        { id: "five-eighths", label: "W = (5/8)B; 7.5 cups of white", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "3 blue : 5 white. Which rule turns 3 blue into 5 white? Tap: W = (5/3)B or W = B + 8.",
            responseMode: "selection",
            supports: ["two rule cards, each with a 'try 3' button that shows its output", "paint groups pictured as cup icons"],
          },
          NON_VERBAL: {
            prompt:
              "Drag a 3-cup blue scoop onto each rule card to test it; the card shows how much white it makes. Then tap the rule card that gives 5 cups of white for 3 cups of blue; it shows its 12-cup total.",
            responseMode: "selection",
            supports: ["drag-to-test rule cards", "rule cards match the item's four choices"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "math-68-summ-01",
      title: "Final tally for the trip fund",
      skillId: "ccss-math.7.RP.A.3",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final tally. The tape diagram shows the car wash's $240. At the festival the stand sold 180 cups, for a profit of $240 after the booth fee and supplies. Then a local credit union donated an extra 25% of everything the club had raised. What percent of the $600 trip goal does the club have now? After you choose, tell your tutor in one or two sentences why 105% is NOT the answer.",
      difficulty: "stretch",
      assetRefs: ["img-goal-tape"],
      choices: [
        { id: "hundred", label: "100%", correct: true },
        { id: "eighty", label: "80%", correct: false },
        { id: "one-oh-five", label: "105%", correct: false },
        { id: "sixty-five", label: "65%", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "percent-chain",
            description: "Chains the percent steps, as shown by the choice selected",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Selects 65% or 105%, adding percents taken of different wholes." },
              { score: 2, label: "Developing", descriptor: "Selects 80%, stopping at the money raised before the donation." },
              { score: 3, label: "Secure", descriptor: "Selects 100%." },
            ],
          },
          {
            id: "percent-whole",
            description: "Explains, when asked in the prompt, why 105% is not the answer by naming the whole each percent is taken of",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say what each percent is a percent of." },
              { score: 2, label: "Developing", descriptor: "Says 105% is wrong but cannot explain that 80% is of the goal and 25% is of the money raised." },
              { score: 3, label: "Secure", descriptor: "Explains that 25% of $480 is $120, which is 20% of the goal, so 80% + 20% = 100%." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Car wash: $240. Festival: $240. Bonus: 25% of all money raised. Goal: $600. Tap the percent of the goal: 80%, 100%, or 105%. Then tap why 105% is wrong: '25% is of the money raised, not the goal' or '105% is too big to be a percent.'",
            responseMode: "selection",
            supports: ["amounts listed one per line", "three percent cards and two reason cards, with an on-screen calculator"],
          },
        },
      },
    },
    {
      id: "math-68-summ-02",
      title: "Every line, its equation",
      skillId: "ccss-math.8.EE.B.6",
      type: "match",
      phase: "summative",
      prompt:
        "End-of-unit match. Use the recipe graph and the cost-and-revenue graph. For each line, find its slope from the two points given and check where it crosses the vertical axis, then match the line to its equation, written in x and y. After matching, tell your tutor in one sentence why only one of the equations has a '+' term.",
      difficulty: "stretch",
      assetRefs: ["img-recipe-graph", "img-cost-revenue"],
      choices: [
        { id: "recipe-line", label: "Recipe line through (0, 0) and (4, 6)", value: "y = 1.5x" },
        { id: "revenue-line", label: "Revenue line through (0, 0) and (20, 40)", value: "y = 2x" },
        { id: "cost-line", label: "Cost line through (0, 30) and (20, 40)", value: "y = 0.5x + 30" },
      ],
      rubric: {
        criteria: [
          {
            id: "slope-matching",
            description: "Uses slope (rise ÷ run) to tell the two origin lines apart, as shown by the matches",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Neither origin line is matched correctly (for example, recipe and revenue are swapped)." },
              { score: 2, label: "Developing", descriptor: "One origin line is matched to its equation; the other is on y = 0.5x + 30." },
              { score: 3, label: "Secure", descriptor: "Recipe line matched to y = 1.5x and revenue line to y = 2x." },
            ],
          },
          {
            id: "intercept-reasoning",
            description: "Matches the cost line to y = 0.5x + 30 and explains the '+ 30' when asked in the prompt",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cost line matched to a y = mx equation, or the explanation names steepness instead of the starting value." },
              { score: 2, label: "Developing", descriptor: "Cost line matched correctly, but the explanation only says it 'doesn't start at zero' without naming (0, 30) or the $30 fee." },
              { score: 3, label: "Secure", descriptor: "Cost line matched correctly, with an explanation that it crosses the vertical axis at (0, 30), the $30 booth fee, while the other two lines start at (0, 0)." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Each line card shows its line with a slope triangle drawn on it and its two points labeled. Drag each line card onto its y = … equation card. Then tap the reason card for the '+ 30': 'it starts at (0, 30), the $30 fee' or 'it is the steepest line'.",
            responseMode: "manipulation",
            supports: ["slope triangles drawn on every line card", "snap-to-target equation cards and two reason cards"],
          },
        },
      },
    },
    {
      id: "math-68-summ-03",
      title: "Next year's stand plan",
      skillId: "ccss-math.8.F.B.4",
      type: "draw",
      phase: "summative",
      prompt:
        "Plan for next year. The festival is lowering the booth fee to $24. The club will still sell each cup for $2.00 and spend $0.50 per cup on supplies. Write an equation for the cost C and for the revenue R of selling n cups. On a blank grid, draw both lines for 0 to 30 cups. Label each line's slope as a rate in dollars per cup, label where each line starts, and mark the point where revenue catches up to cost. Then write one sentence about what that point means for the club.",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "model-equations",
            description: "Builds both models from the situation: C = 0.5n + 24 and R = 2n",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Neither equation has the right rate and starting value." },
              { score: 2, label: "Developing", descriptor: "One equation is correct, or both rates are right but the $24 fee is missing or on the wrong line." },
              { score: 3, label: "Secure", descriptor: "Writes C = 0.5n + 24 and R = 2n with the variables defined." },
            ],
          },
          {
            id: "graph-accuracy",
            description: "Draws both lines with correct starting points and slopes, and marks the crossing at (16, 32)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Lines start in the wrong places or have no consistent steepness." },
              { score: 2, label: "Developing", descriptor: "Starting points are right (0 and 24) but a slope is off or the crossing is not at 16 cups." },
              { score: 3, label: "Secure", descriptor: "Revenue starts at (0, 0), cost at (0, 24), both slopes are labeled in dollars per cup, and they cross at (16, 32)." },
            ],
          },
          {
            id: "interpretation",
            description: "Explains what the crossing point means for the club",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no sentence, or one that only restates the coordinates." },
              { score: 2, label: "Developing", descriptor: "Says the lines meet at 16 cups but not what that means for money." },
              { score: 3, label: "Secure", descriptor: "Explains that after 16 cups ($32 in and $32 out) every extra cup earns the club profit." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build both models by dragging. First drag rate and starting-value cards into the blanks C = __n + __ and R = __n. Then drag the cost line's start dot and the revenue line's start dot onto the vertical axis, set each line's steepness with the same rate cards, and tap the point where the lines cross. Finish by tapping the sentence card that says what the crossing means for the club.",
            responseMode: "manipulation",
            supports: ["number cards (0, 0.50, 2, 24, 30) for the equation blanks; draggable start dots replace freehand drawing", "gridlines every 4 cups and $8, plus three meaning cards"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: mark two lanes on the table with tape, 'cost' and 'money in.' Start the cost lane with a tower of 4 palm-size foam blocks (the booth fee) and leave the money-in lane empty. Each round, add 1 block to the cost tower and 3 blocks to the money-in tower, side by side, for four rounds. Observe whether the learner notices, by pointing, reaching, looking, or vocalizing, the round when the money-in tower matches the cost tower and the round when it passes it. Photograph the towers as the work sample.",
            responseMode: "gesture",
            supports: ["two-lane tower model with palm-size foam blocks", "photographed work sample with an observation note"],
          },
        },
      },
    },
  ],
};

export const math68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "ccss-math.6.RP.A.1",
    "ccss-math.6.RP.A.2",
    "ccss-math.6.RP.A.3a",
    "ccss-math.6.RP.A.3c",
    "ccss-math.7.RP.A.2c",
    "ccss-math.7.RP.A.2d",
    "ccss-math.7.RP.A.3",
    "ccss-math.8.EE.B.6",
    "ccss-math.8.F.B.4",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for nova (math) (K12-4 Wave 4), a complete 26-activity proportional-reasoning unit from instruction through summative evidence, with five-level adaptations, authored low-communication variants, rubrics on every summative and draw item, and six checksum-verified inline-SVG math models. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. The unit follows a middle-school robotics club's festival drink stand from ratio language, unit rates, ratio tables and percent (grade 6) through constants of proportionality, proportional graphs and multistep percent (grade 7) to slope and linear models with an initial value (grade 8), then transfers to bike-share pricing and mural paint mixing.",
});
