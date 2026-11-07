/**
 * Geography, grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the reviewed
 * `k12w2-geography-k-8` graph (grade 6-8 skills). The unit runs one
 * investigation through a clearly FICTIONAL example region, Sorrel Valley:
 * learners sit on the valley's Youth Planning Council, which must advise the
 * county on where about 6,000 newcomers should live by 2035 — and whether
 * there is water for them. Every figure about Sorrel Valley is invented for
 * the case study and internally consistent (six districts, 60,000 people,
 * 400 km²); the only real-world figures (Canada and Japan, transfer item) are
 * rounded public totals.
 *
 * Skills (7), in the order the unit teaches them:
 *   1. aivo.geography.6.calculate-population-density (g6) — people ÷ area per
 *      district, and why the valley average (150/km²) describes no district.
 *   2. aivo.geography.7.interpret-choropleth (g7) — the same densities shaded
 *      in three classes; reading ranks, ties, and what a class hides.
 *   3. aivo.geography.6.classify-settlement-patterns (g6) — clustered Old
 *      Town, linear Junction, dispersed Mesa Flats, and the reason for each.
 *   4. aivo.geography.7.analyze-water-scarcity (g7) — Mesa Flats' falling
 *      wells (supply) vs. Canyon's unconnected homes (access).
 *   5. aivo.geography.8.forecast-development-effects (g8) — the now / adds /
 *      two-changes method, modeled on a Junction warehouse proposal.
 *   6. aivo.geography.6.analyze-migration-case (g6) — newcomer accounts
 *      separated into push, pull, and barrier (taught by modeled guided
 *      practice with Amara's account).
 *   7. aivo.geography.8.combine-two-layers (g8) — overlaying flat land and the
 *      water-service area to find cells where both conditions hold (taught by
 *      modeled guided practice on cell B2).
 * Instruction items 1-5 come first, then modeled guided practice (skills 1-3, 6, 7),
 * independent practice, a formative check per skill except forecasting,
 * reteaches of the two formative misconceptions most likely to recur
 * (flipped density division; push/pull read as barrier), transfer (Canada vs.
 * Japan density; a project beside the learner's own school), and summatives
 * (re-classed choropleth, a layered build-zone map, the Solar Village
 * forecast on Mesa Flats).
 *
 * How levels are served: STANDARD and SUPPORTED learners work the full data
 * tables and maps (SUPPORTED with chunked steps, modeled think-alouds and
 * fewer choices); LOW_VERBAL learners answer with one word or a tap;
 * NON_VERBAL learners answer every item by tapping, dragging, or AAC; and
 * PRE_SYMBOLIC learners work through age-respectful, choke-safe,
 * facilitator-mediated real-material models (equal-size boards with large
 * blocks, clear water bottles, overlay transparencies, a jug and cups) with
 * the observable evidence named in each script. Inline-SVG assets keep the
 * pack self-contained and every one is something a prompt depends on.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const DISTRICT_TABLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 190'><rect width='300' height='190' fill='#fff'/><g font-family='sans-serif' font-size='11' fill='#222'><text x='150' y='15' text-anchor='middle' font-weight='bold'>Sorrel Valley districts (fictional), 2026</text><rect x='8' y='23' width='284' height='20' fill='#e3ebf5'/><text x='16' y='37' font-weight='bold'>District</text><text x='196' y='37' text-anchor='end' font-weight='bold'>Population</text><text x='286' y='37' text-anchor='end' font-weight='bold'>Area (km²)</text><text x='16' y='58'>Old Town</text><text x='196' y='58' text-anchor='end'>15,000</text><text x='286' y='58' text-anchor='end'>10</text><text x='16' y='78'>Riverside</text><text x='196' y='78' text-anchor='end'>24,000</text><text x='286' y='78' text-anchor='end'>40</text><text x='16' y='98'>Junction</text><text x='196' y='98' text-anchor='end'>9,000</text><text x='286' y='98' text-anchor='end'>30</text><text x='16' y='118'>Mesa Flats</text><text x='196' y='118' text-anchor='end'>6,000</text><text x='286' y='118' text-anchor='end'>120</text><text x='16' y='138'>Canyon</text><text x='196' y='138' text-anchor='end'>2,400</text><text x='286' y='138' text-anchor='end'>80</text><text x='16' y='158'>Ridge</text><text x='196' y='158' text-anchor='end'>3,600</text><text x='286' y='158' text-anchor='end'>120</text><line x1='8' y1='166' x2='292' y2='166' stroke='#555'/><g font-weight='bold'><text x='16' y='182'>Valley total</text><text x='196' y='182' text-anchor='end'>60,000</text><text x='286' y='182' text-anchor='end'>400</text></g></g></svg>`;

const CHOROPLETH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 215'><rect width='300' height='215' fill='#fff'/><g font-family='sans-serif' fill='#222'><text x='150' y='14' text-anchor='middle' font-size='11' font-weight='bold'>Sorrel Valley: people per km² (fictional)</text><g stroke='#fff' stroke-width='2'><rect x='10' y='22' width='90' height='70' fill='#cde2fb'/><rect x='100' y='22' width='90' height='70' fill='#cde2fb'/><rect x='190' y='22' width='90' height='70' fill='#cde2fb'/><rect x='10' y='92' width='90' height='70' fill='#1c5cab'/><rect x='100' y='92' width='90' height='70' fill='#1c5cab'/><rect x='190' y='92' width='90' height='70' fill='#6da7ec'/></g><g font-size='11' text-anchor='middle'><text x='55' y='61'>Ridge</text><text x='145' y='61'>Canyon</text><text x='235' y='61'>Mesa Flats</text><text x='55' y='131' fill='#fff'>Old Town</text><text x='145' y='131' fill='#fff'>Riverside</text><text x='235' y='131'>Junction</text></g><text x='288' y='32' font-size='9'>N</text><path d='M291 50 V36 M287 41 L291 36 L295 41' stroke='#222' fill='none'/><g font-size='10'><rect x='10' y='176' width='16' height='12' fill='#cde2fb' stroke='#888'/><text x='30' y='186'>under 100</text><rect x='96' y='176' width='16' height='12' fill='#6da7ec'/><text x='116' y='186'>100 to 499</text><rect x='186' y='176' width='16' height='12' fill='#1c5cab'/><text x='206' y='186'>500 and over</text></g><text x='150' y='206' text-anchor='middle' font-size='9' fill='#555'>District boxes are schematic, not to scale.</text></g></svg>`;

const SETTLEMENT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 140'><g font-family='sans-serif' font-size='9' fill='#222'><rect x='2' y='20' width='96' height='100' fill='#f3efe2' stroke='#999'/><rect x='102' y='20' width='96' height='100' fill='#f3efe2' stroke='#999'/><rect x='202' y='20' width='96' height='100' fill='#f3efe2' stroke='#999'/><text x='50' y='14' text-anchor='middle' font-weight='bold'>A · Old Town</text><text x='150' y='14' text-anchor='middle' font-weight='bold'>B · Junction</text><text x='250' y='14' text-anchor='middle' font-weight='bold'>C · Mesa Flats</text><path d='M2 76 q24 -8 48 0 t48 0' stroke='#5aa0dc' stroke-width='9' fill='none'/><rect x='45' y='64' width='10' height='24' fill='#777'/><text x='6' y='34' fill='#2a6fb0'>Sorrel River</text><line x1='102' y1='72' x2='198' y2='72' stroke='#777' stroke-width='5'/><text x='106' y='114'>Highway 9</text><g fill='#8a5a2b'><rect x='30' y='48' width='7' height='7'/><rect x='40' y='44' width='7' height='7'/><rect x='52' y='46' width='7' height='7'/><rect x='62' y='50' width='7' height='7'/><rect x='35' y='56' width='7' height='7'/><rect x='58' y='58' width='7' height='7'/><rect x='32' y='90' width='7' height='7'/><rect x='44' y='94' width='7' height='7'/><rect x='56' y='90' width='7' height='7'/><rect x='66' y='94' width='7' height='7'/><rect x='50' y='102' width='7' height='7'/><rect x='108' y='60' width='7' height='7'/><rect x='122' y='60' width='7' height='7'/><rect x='136' y='60' width='7' height='7'/><rect x='150' y='60' width='7' height='7'/><rect x='164' y='60' width='7' height='7'/><rect x='178' y='60' width='7' height='7'/><rect x='108' y='78' width='7' height='7'/><rect x='122' y='78' width='7' height='7'/><rect x='136' y='78' width='7' height='7'/><rect x='150' y='78' width='7' height='7'/><rect x='164' y='78' width='7' height='7'/><rect x='178' y='78' width='7' height='7'/><rect x='212' y='34' width='7' height='7'/><rect x='268' y='30' width='7' height='7'/><rect x='238' y='66' width='7' height='7'/><rect x='282' y='72' width='7' height='7'/><rect x='216' y='96' width='7' height='7'/><rect x='264' y='100' width='7' height='7'/></g><g fill='none' stroke='#2a6fb0' stroke-width='1.5'><circle cx='224' cy='38' r='2.5'/><circle cx='280' cy='34' r='2.5'/><circle cx='250' cy='70' r='2.5'/><circle cx='293' cy='76' r='2.5'/><circle cx='228' cy='100' r='2.5'/><circle cx='276' cy='104' r='2.5'/></g><text x='150' y='134' text-anchor='middle' fill='#555'>square = building · ring = private well</text></g></svg>`;

const ACCOUNTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 196'><rect width='320' height='196' fill='#fff'/><g font-family='sans-serif' font-size='9' fill='#222'><text x='160' y='12' text-anchor='middle' font-size='10' font-weight='bold'>Newcomers to Sorrel Valley (fictional accounts)</text><rect x='4' y='18' width='312' height='56' rx='5' fill='#eef4fb' stroke='#7a9cc6'/><text x='10' y='31' font-weight='bold'>AMARA, nurse, moved from Lakeport</text><text x='10' y='44'>1 “Valley Hospital in Old Town offered me a job.”</text><text x='10' y='56'>2 “No rentals were open here for three months.”</text><text x='10' y='68'>3 “My Lakeport rent went up 40% in one year.”</text><rect x='4' y='78' width='312' height='56' rx='5' fill='#f6f1e6' stroke='#b39a6b'/><text x='10' y='91' font-weight='bold'>OKAFOR-REYES FAMILY, moved from Dunmore</text><text x='10' y='104'>4 “We could not move until our house sold.”</text><text x='10' y='116'>5 “The factory where Dad worked closed.”</text><text x='10' y='128'>6 “Cousins said Highway 9 warehouses were hiring.”</text><rect x='4' y='138' width='312' height='56' rx='5' fill='#eef6ee' stroke='#7fa57f'/><text x='10' y='151' font-weight='bold'>WEN, retired teacher, moved from Harbor City</text><text x='10' y='164'>7 “My daughter and grandkids live in Riverside.”</text><text x='10' y='176'>8 “Icy winters made walking outside risky for me.”</text><text x='10' y='188'>9 “I almost stayed: Sorrel Valley’s clinic had an 8-month wait.”</text></g></svg>`;

const WATER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 178'><rect width='330' height='178' fill='#fff'/><g font-family='sans-serif' font-size='9' fill='#222'><text x='165' y='13' text-anchor='middle' font-size='10' font-weight='bold'>Sorrel Valley water by district (fictional data)</text><rect x='4' y='20' width='322' height='18' fill='#e3ebf5'/><g font-weight='bold'><text x='8' y='32'>District</text><text x='70' y='32'>Main source</text><text x='196' y='32' text-anchor='middle'>Homes on pipes</text><text x='236' y='32'>Note</text></g><text x='8' y='52'>Old Town</text><text x='70' y='52'>Sorrel Reservoir</text><text x='196' y='52' text-anchor='middle'>100%</text><text x='236' y='52'>steady</text><text x='8' y='70'>Riverside</text><text x='70' y='70'>Sorrel Reservoir</text><text x='196' y='70' text-anchor='middle'>99%</text><text x='236' y='70'>steady</text><text x='8' y='88'>Junction</text><text x='70' y='88'>Sorrel Reservoir</text><text x='196' y='88' text-anchor='middle'>96%</text><text x='236' y='88'>steady</text><rect x='4' y='94' width='322' height='25' fill='#fbeee0'/><text x='8' y='106'>Mesa Flats</text><text x='70' y='106'>private wells</text><text x='196' y='106' text-anchor='middle'>0%</text><text x='236' y='106'>well levels down</text><text x='236' y='116' font-size='8'>14 m since 2010</text><rect x='4' y='122' width='322' height='25' fill='#e6f3f1'/><text x='8' y='134'>Canyon</text><text x='70' y='134'>Sorrel River, 200 m</text><text x='196' y='134' text-anchor='middle'>58%</text><text x='236' y='134'>hookup fee</text><text x='236' y='144' font-size='8'>$6,500 per home</text><text x='8' y='160'>Ridge</text><text x='70' y='160'>spring + wells</text><text x='196' y='160' text-anchor='middle'>0%</text><text x='236' y='160'>steady</text><text x='165' y='174' text-anchor='middle' font-size='8' fill='#555'>0% on pipes in Mesa Flats and Ridge = homes use their own wells</text></g></svg>`;

const LAYERS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 160'><rect width='300' height='160' fill='#fff'/><g font-family='sans-serif' font-size='9' fill='#222'><text x='72' y='12' text-anchor='middle' font-weight='bold'>Layer 1: flat land</text><text x='222' y='12' text-anchor='middle' font-weight='bold'>Layer 2: water service</text><g fill='#e3c58a'><rect x='20' y='56' width='26' height='26'/><rect x='46' y='30' width='26' height='26'/><rect x='46' y='56' width='26' height='26'/><rect x='72' y='56' width='26' height='26'/><rect x='72' y='82' width='26' height='26'/><rect x='98' y='82' width='26' height='26'/></g><g fill='#86b6ef'><rect x='170' y='82' width='26' height='26'/><rect x='196' y='56' width='26' height='26'/><rect x='196' y='82' width='26' height='26'/><rect x='222' y='56' width='26' height='26'/><rect x='222' y='82' width='26' height='26'/></g><g fill='none' stroke='#555'><rect x='20' y='30' width='104' height='78'/><path d='M46 30v78M72 30v78M98 30v78M20 56h104M20 82h104'/><rect x='170' y='30' width='104' height='78'/><path d='M196 30v78M222 30v78M248 30v78M170 56h104M170 82h104'/></g><g text-anchor='middle'><text x='33' y='26'>A</text><text x='59' y='26'>B</text><text x='85' y='26'>C</text><text x='111' y='26'>D</text><text x='183' y='26'>A</text><text x='209' y='26'>B</text><text x='235' y='26'>C</text><text x='261' y='26'>D</text><text x='12' y='47'>1</text><text x='12' y='73'>2</text><text x='12' y='99'>3</text><text x='162' y='47'>1</text><text x='162' y='73'>2</text><text x='162' y='99'>3</text></g><rect x='20' y='118' width='12' height='10' fill='#e3c58a'/><text x='36' y='127'>tan = slope under 8%</text><rect x='170' y='118' width='12' height='10' fill='#86b6ef'/><text x='186' y='127'>blue = pipes reach</text><text x='150' y='150' text-anchor='middle' fill='#555'>Fictional growth study area: same cells on both layers</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "geography-6-8-fall-2026",
  title: "Geography · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "6",
  skillGraphRefs: ["k12w2-geography-k-8"],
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
        "Full planning-council case study: learners calculate from the district table, read the shaded map and water table, sort newcomer accounts, overlay map layers, and defend forecasts by selecting, speaking, dragging, tapping, or drawing.",
      supports: ["read-aloud prompt audio", "the relevant table or map pinned beside every item"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Each task is chunked into one step at a time (find the row, then divide, then compare) with a modeled think-aloud before new task types; choice sets are trimmed to three, a calculator is allowed, and extra thinking time is always on.",
      supports: ["modeled think-aloud before each new task type", "row and cell highlighting on tables and grids", "calculator allowed"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Prompts shrink to one short question with the needed table row or map cell highlighted; learners answer with a single word or number (fifty, supply, linear) or by tapping a card.",
      supports: ["single-word answer cards", "highlighted table rows and map cells"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is fully answerable without speech: learners tap districts and grid cells, drag statement cards into push / pull / barrier zones, and use an AAC page with unit vocabulary (more crowded, less crowded, supply, access, both layers).",
      supports: ["AAC page with unit geography vocabulary", "large tap targets on maps, tables and grids"],
      responseModes: ["selection", "pointing", "manipulation", "aac_symbol"],
    },
    PRE_SYMBOLIC: {
      description:
        "Concepts are carried by age-respectful, facilitator-mediated real materials — two equal-size boards with large wooden blocks for crowding, clear water bottles for supply vs. access, two overlay transparencies for map layers, a jug and cups for shared demand. All pieces are larger than 4.5 cm (choke-safe). Evidence is the learner's observed reach, gaze, placement, or hand-over, recorded by the facilitator.",
      supports: ["choke-safe real-material kit mirrored on screen", "facilitator co-engagement script with an observation note"],
      responseModes: ["manipulation", "eye_gaze", "gesture"],
    },
  },
  assets: [
    {
      id: "img-district-table",
      kind: "inline_svg",
      src: DISTRICT_TABLE_SVG,
      alt: "Data table of fictional Sorrel Valley districts, 2026. Population and area in square kilometers: Old Town 15,000 and 10; Riverside 24,000 and 40; Junction 9,000 and 30; Mesa Flats 6,000 and 120; Canyon 2,400 and 80; Ridge 3,600 and 120; valley total 60,000 and 400.",
    },
    {
      id: "img-density-choropleth",
      kind: "inline_svg",
      src: CHOROPLETH_SVG,
      alt: "Shaded map of fictional Sorrel Valley showing people per square kilometer in three classes. Top row, west to east: Ridge, Canyon and Mesa Flats are all the lightest shade (under 100). Bottom row: Old Town and Riverside are the darkest shade (500 and over) and Junction is the middle shade (100 to 499). A north arrow points up; boxes are schematic, not to scale.",
    },
    {
      id: "img-settlement-patterns",
      kind: "inline_svg",
      src: SETTLEMENT_SVG,
      alt: "Three views from above. A, Old Town: buildings packed tightly on both banks of the Sorrel River around a bridge. B, Junction: two straight rows of buildings lining both sides of Highway 9. C, Mesa Flats: six buildings spread far apart, each with its own private well.",
    },
    {
      id: "img-newcomer-accounts",
      kind: "inline_svg",
      src: ACCOUNTS_SVG,
      alt: "Three fictional newcomer accounts with numbered quotes. Amara, a nurse from Lakeport: 1 Valley Hospital in Old Town offered me a job; 2 no rentals were open here for three months; 3 my Lakeport rent went up 40 percent in one year. The Okafor-Reyes family from Dunmore: 4 we could not move until our house sold; 5 the factory where Dad worked closed; 6 cousins said Highway 9 warehouses were hiring. Wen, a retired teacher from Harbor City: 7 my daughter and grandkids live in Riverside; 8 icy winters made walking outside risky for me; 9 I almost stayed, Sorrel Valley’s clinic had an 8-month wait.",
    },
    {
      id: "img-water-table",
      kind: "inline_svg",
      src: WATER_SVG,
      alt: "Fictional Sorrel Valley water table by district, giving main source, share of homes on public pipes, and a note. Old Town, Riverside and Junction use Sorrel Reservoir with 100, 99 and 96 percent of homes on pipes, steady. Mesa Flats uses private wells, 0 percent on pipes, well levels down 14 meters since 2010. Canyon: Sorrel River 200 meters away, 58 percent on pipes, hookup fee 6,500 dollars per home. Ridge: spring and wells, 0 percent on pipes, steady.",
    },
    {
      id: "img-growth-layers",
      kind: "inline_svg",
      src: LAYERS_SVG,
      alt: "Two matching 4-by-3 grids of a fictional growth study area, columns A to D and rows 1 to 3. Layer 1, flat land with slope under 8 percent, shades cells A2, B1, B2, C2, C3 and D3 tan. Layer 2, inside the water pipe service area, shades cells A3, B2, B3, C2 and C3 blue.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "geo-68-inst-01",
      title: "The Sorrel Valley case: how crowded is each district?",
      skillId: "aivo.geography.6.calculate-population-density",
      type: "narration",
      phase: "instruction",
      prompt:
        "Welcome to the Sorrel Valley Youth Planning Council. Sorrel Valley is a fictional valley built for this case study, and the county expects about 6,000 newcomers by 2035 — your council advises where they should live. Start with population density: people divided by area, written as people per square kilometer (km²). Worked example from the table: Junction has 9,000 people on 30 km², and 9,000 ÷ 30 = 300 people per km². The whole valley is 60,000 ÷ 400 = 150 per km². But look at the table — no district actually has 150. An average describes the whole area, not how any one neighborhood lives.",
      difficulty: "intro",
      assetRefs: ["img-district-table"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Density = people ÷ area. Junction: 9,000 ÷ 30 = 300 per km². Point to Junction's row, then say its density: three hundred.",
            responseMode: "single_word",
            supports: ["Junction row highlighted", "division shown one step per screen"],
          },
          NON_VERBAL: {
            prompt:
              "Watch Junction's row light up: 9,000 people, 30 km². The screen divides them and shows 300 per km². Tap the 300 card to place it in Junction's row.",
            responseMode: "pointing",
            supports: ["animated division on the highlighted row", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set two equal-size boards side by side (about 30 cm square). Place 3 large wooden blocks (larger than 4.5 cm) on one board and 9 on the other, saying 'same space — fewer people' and 'same space — more people.' Guide the learner's hand across each board. Then ask 'Which one is crowded?' and observe which board the learner reaches toward, looks at, or pats.",
            responseMode: "manipulation",
            supports: ["two equal-size boards with large wooden blocks", "hand-under-hand exploration before the choice"],
          },
        },
      },
    },
    {
      id: "geo-68-inst-02",
      title: "Reading a shaded (choropleth) map",
      skillId: "aivo.geography.7.interpret-choropleth",
      type: "narration",
      phase: "instruction",
      prompt:
        "The council's map turns the district densities into shades. This is a choropleth map: each district gets the color of the RANGE its value falls in. The legend has three ranges — under 100, 100 to 499, and 500 and over people per km². Darker means more crowded. Two warnings before you rely on it. First, one shade covers a whole range, so two districts with the same shade can have very different values. Second, the shade tells you about density, not about how many people live there or how big the district is — the boxes here are not even drawn to scale. Always check the shade against the underlying numbers.",
      difficulty: "intro",
      assetRefs: ["img-density-choropleth"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The legend's three shades light up from light to dark: under 100, 100 to 499, 500 and over. Tap the darkest legend square, then tap one district on the map that wears that shade.",
            responseMode: "pointing",
            supports: ["legend squares are large tap targets", "matching district glows after each tap"],
          },
        },
      },
    },
    {
      id: "geo-68-inst-03",
      title: "Three shapes a settlement can take",
      skillId: "aivo.geography.6.classify-settlement-patterns",
      type: "narration",
      phase: "instruction",
      prompt:
        "Zoom in from districts to buildings. Seen from above, settlements tend to take one of three shapes. CLUSTERED: buildings bunch together around one point — Old Town grew tight around the only bridge over the Sorrel River. LINEAR: buildings follow a line — in Junction, shops and homes string along both sides of Highway 9. DISPERSED: buildings spread far apart — Mesa Flats ranches each sit on large plots with their own wells. A geographer never stops at the label: ask what the pattern is following. A crossing, a road, a river, flat land, or a water source usually explains it.",
      difficulty: "intro",
      assetRefs: ["img-settlement-patterns"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three shapes: clustered, linear, dispersed. Look at panel B and the highway. Say the shape word for B.",
            responseMode: "single_word",
            supports: ["shape-word cards under each panel", "highway in panel B highlighted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stick a wide strip of painted tape across a table mat as a 'road' (tape, not rope or cord). Place four large wooden blocks (larger than 4.5 cm) in a row along the tape while saying 'along the road.' Hand the learner a fifth block and pause. Observe whether the learner sets it next to the tape (continuing the line), elsewhere, or hands it back; note where it lands.",
            responseMode: "manipulation",
            supports: ["taped-strip road on a table mat with large blocks", "model-then-pause placement routine"],
          },
        },
      },
    },
    {
      id: "geo-68-inst-04",
      title: "Two kinds of water scarcity",
      skillId: "aivo.geography.7.analyze-water-scarcity",
      type: "narration",
      phase: "instruction",
      prompt:
        "Newcomers need water, and the council's water table shows that 'not enough water' can mean two different things. SUPPLY scarcity: less water is available — in Mesa Flats, private well levels have dropped 14 meters since 2010 because pumping takes groundwater faster than rain refills it. ACCESS scarcity: the water exists, but people cannot reach or afford it — in Canyon the Sorrel River is only 200 meters away, yet just 58% of homes are on the pipes, and a hookup costs $6,500. The fixes are different, so a planner has to name the right kind first.",
      difficulty: "intro",
      assetRefs: ["img-water-table"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mesa Flats: wells dropping — less water, a supply problem. Canyon: river close, no pipes — an access problem. Point to Canyon's row and say its problem word.",
            responseMode: "single_word",
            supports: ["two highlighted table rows", "supply / access word cards"],
          },
          NON_VERBAL: {
            prompt:
              "Mesa Flats' row glows with a falling-arrow icon (SUPPLY). Canyon's row glows with a locked-pipe icon (ACCESS). Tap each row as it glows, then press the matching AAC button: supply or access.",
            responseMode: "aac_symbol",
            supports: ["supply and access icons on the AAC page", "rows glow one at a time"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show two clear 1-liter bottles. Bottle 1 holds only a little water with the cap loose ('not much water'). Bottle 2 is full but sealed inside a clear latched box ('water is there, but you can't reach it'). Let the learner handle both. Observe which one the learner tries to open, shakes, or hands to you for help — reaching for the box shows noticing a barrier to full water.",
            responseMode: "manipulation",
            supports: ["two clear bottles and a clear latched box", "learner-led handling before naming"],
          },
        },
      },
    },
    {
      id: "geo-68-inst-05",
      title: "How planners forecast a project's effects",
      skillId: "aivo.geography.8.forecast-development-effects",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before the council votes on any project, it forecasts what would change. A forecast is not a guess: it starts from how the place works NOW. Worked example: a company proposes a distribution warehouse beside Highway 9 in Junction, with 500 jobs and about 300 truck trips a day. Step 1, NOW: Junction has 9,000 people on 30 km² (300 per km²), and its homes and shops line both sides of Highway 9. Step 2, WHAT THE PROJECT ADDS: jobs, trucks, one very large building. Step 3, TWO CHANGES, each tied to a place and a group: first, the roadside homes and shops along Highway 9 would see heavy truck traffic all day; second, the jobs could pull newcomers — if 1,500 more people settled in Junction, its density would rise to 10,500 ÷ 30 = 350 per km². Name who feels each change and where.",
      difficulty: "intro",
      assetRefs: ["img-district-table", "img-settlement-patterns"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Forecast in three steps: NOW, ADD, CHANGE. A warehouse adds trucks on Highway 9. Point to the Junction homes in panel B that would hear the trucks.",
            responseMode: "pointing",
            supports: ["three step cards: now, add, change", "panel B enlarged"],
          },
          NON_VERBAL: {
            prompt:
              "Three step cards light up in turn: NOW, ADD, CHANGE. Tap each card as it lights. Then tap the homes in panel B that sit beside Highway 9, where the new trucks would pass.",
            responseMode: "pointing",
            supports: ["step cards light up one at a time", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "geo-68-guided-01",
      title: "Calculate Riverside with me",
      skillId: "aivo.geography.6.calculate-population-density",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's work Riverside together. Step 1: find its row — 24,000 people and 40 km². Step 2: people go on top, area on the bottom, because we want people PER km². Step 3: divide. What is Riverside's population density?",
      difficulty: "core",
      assetRefs: ["img-district-table"],
      choices: [
        { id: "600", label: "600 people per km²", correct: true },
        { id: "multiplied", label: "960,000 people per km²", correct: false },
        { id: "flipped", label: "About 0.0017 people per km²", correct: false },
        { id: "dropped-zero", label: "6,000 people per km²", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Riverside: 24,000 ÷ 40. Tap the answer: 600 or 6,000.",
            responseMode: "selection",
            supports: ["two answer cards", "calculator on screen"],
          },
        },
      },
    },
    {
      id: "geo-68-guided-02",
      title: "Same shade, same number?",
      skillId: "aivo.geography.7.interpret-choropleth",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Think it through with me. On the map, Old Town and Riverside wear the same darkest shade. The table lets us check: Old Town is 15,000 ÷ 10 = 1,500 per km², and Riverside is 600 per km². So what does the shared shade really tell us?",
      difficulty: "core",
      assetRefs: ["img-density-choropleth", "img-district-table"],
      choices: [
        {
          id: "range-not-value",
          label: "Both are 500 or more per km², but Old Town is 2.5 times as dense as Riverside",
          correct: true,
        },
        { id: "same-value", label: "The two districts have the same density", correct: false },
        {
          id: "most-people",
          label: "Riverside must be denser, because it has more people than Old Town",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Old Town and Riverside share the dark shade. Their numbers pop up: 1,500 and 600. What does the shared shade mean? Tap a card: 'same number' or 'different numbers, same range'.",
            responseMode: "pointing",
            supports: ["density numbers appear on the map", "two meaning cards tied to the answer choices"],
          },
        },
      },
    },
    {
      id: "geo-68-guided-03",
      title: "Name each pattern and its reason",
      skillId: "aivo.geography.6.classify-settlement-patterns",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Let's classify together. For each panel, first ask 'Are the buildings bunched, in a line, or spread out?' then ask 'What are they following?' Match each panel to the pattern and the reason that explains it.",
      difficulty: "core",
      assetRefs: ["img-settlement-patterns"],
      choices: [
        { id: "panel-a", label: "A · Old Town", value: "clustered — packed around the river bridge" },
        { id: "panel-b", label: "B · Junction", value: "linear — lined up along Highway 9" },
        { id: "panel-c", label: "C · Mesa Flats", value: "dispersed — spread out, each home with its own well" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each pattern card — bunched, in a line, spread out — onto the panel it describes.",
            responseMode: "manipulation",
            supports: ["picture icon on each pattern card", "snap-to-panel assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on a table mat, build two arrangements of large wooden blocks — a tight bunch around a flat 'bridge' tile, and a scattered spread across the mat. Hand the learner one more block and say 'add a home to the busy town.' Observe whether the learner places it in or beside the bunch, in the spread, or not at all.",
            responseMode: "manipulation",
            supports: ["large blocks in two contrasting arrangements", "single spoken cue with wait time"],
          },
        },
      },
    },
    {
      id: "geo-68-guided-04",
      title: "Amara's move: push, pull, or barrier",
      skillId: "aivo.geography.6.analyze-migration-case",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Migration accounts mix three kinds of evidence. A PUSH is a reason to leave the old place. A PULL is a reason to choose the new place. A BARRIER is something that got in the way. Let's sort Amara's quotes together — ask of each one: 'Is this about Lakeport, about Sorrel Valley, or about the move itself?' Drag quotes 1, 2 and 3 into the push, pull, and barrier boxes.",
      difficulty: "core",
      assetRefs: ["img-newcomer-accounts"],
      choices: [
        { id: "q1", label: "1 Valley Hospital in Old Town offered me a job", value: "pull" },
        { id: "q2", label: "2 No rentals were open here for three months", value: "barrier" },
        { id: "q3", label: "3 My Lakeport rent went up 40% in one year", value: "push" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Three boxes: LEAVE (push), CHOOSE (pull), IN THE WAY (barrier). Each quote reads aloud when touched. Drag Amara's quotes into the boxes.",
            responseMode: "manipulation",
            supports: ["quotes read aloud on touch", "box icons: door out, map pin, roadblock"],
          },
        },
      },
    },
    {
      id: "geo-68-guided-05",
      title: "Overlay two layers with me",
      skillId: "aivo.geography.8.combine-two-layers",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "The council wants new homes only where the land is flat AND water pipes already reach. Those are two different maps, so we line them up cell by cell. Check B2 together: tan on Layer 1? Yes. Blue on Layer 2? Yes. So B2 meets both. Now ask the same two questions about B1 and B3. Which statement is right?",
      difficulty: "core",
      assetRefs: ["img-growth-layers"],
      choices: [
        {
          id: "neither",
          label: "B1 is flat but has no pipes; B3 has pipes but is not flat — neither meets both",
          correct: true,
        },
        { id: "either-layer", label: "Both meet the rule, because each is shaded on at least one layer", correct: false },
        { id: "b1-only", label: "B1 meets both conditions; B3 does not", correct: false },
        { id: "b3-only", label: "B3 meets both conditions; B1 does not", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Find B1 on both layers. Is B1 tan? Is B1 blue? Now B3: tan? blue? Tap a card: 'neither meets both', 'only B1 meets both', or 'only B3 meets both'.",
            responseMode: "selection",
            supports: ["B1 and B3 outlined on both layers", "three answer cards tied to the choices"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner two clear plastic sheets (letter size), one with a large tan square, one with a large blue square. Hand-under-hand, lay the blue sheet over the tan sheet so the squares overlap, and say 'both.' Slide it so they no longer overlap and say 'not both.' Then return the top sheet to the learner and observe whether they slide it back toward the overlap.",
            responseMode: "manipulation",
            supports: ["two letter-size overlay transparencies", "hand-under-hand overlay with planned fading"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "geo-68-indep-01",
      title: "Find the hidden tie",
      skillId: "aivo.geography.7.interpret-choropleth",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own: the map puts Ridge, Canyon and Mesa Flats in the same lightest class, so the map cannot rank them. Use the table to calculate each density. Which two of those districts actually have exactly the SAME density?",
      difficulty: "core",
      assetRefs: ["img-density-choropleth", "img-district-table"],
      choices: [
        { id: "ridge-canyon", label: "Ridge and Canyon", correct: true },
        { id: "ridge-mesa", label: "Ridge and Mesa Flats", correct: false },
        { id: "canyon-mesa", label: "Canyon and Mesa Flats", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The three light districts show their densities when tapped. Tap the two districts with the same number.",
            responseMode: "selection",
            supports: ["tap-to-reveal density labels", "selected districts outlined"],
          },
        },
      },
    },
    {
      id: "geo-68-indep-02",
      title: "Sort two more moves",
      skillId: "aivo.geography.6.analyze-migration-case",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Now sort the Okafor-Reyes family's and Wen's accounts by yourself. Drag quotes 4 through 9 into the push, pull, and barrier boxes. Watch out: a quote about the new place is not automatically a pull.",
      difficulty: "core",
      assetRefs: ["img-newcomer-accounts"],
      choices: [
        { id: "q4", label: "4 We could not move until our house sold", value: "barrier" },
        { id: "q5", label: "5 The factory where Dad worked closed", value: "push" },
        { id: "q6", label: "6 Cousins said Highway 9 warehouses were hiring", value: "pull" },
        { id: "q7", label: "7 My daughter and grandkids live in Riverside", value: "pull" },
        { id: "q8", label: "8 Icy winters made walking outside risky for me", value: "push" },
        { id: "q9", label: "9 I almost stayed: Sorrel Valley’s clinic had an 8-month wait", value: "barrier" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Wen's three quotes only. Drag each one into LEAVE, CHOOSE, or IN THE WAY.",
            responseMode: "manipulation",
            supports: ["quotes read aloud on touch", "three quotes instead of six"],
          },
        },
      },
    },
    {
      id: "geo-68-indep-03",
      title: "Supply or access?",
      skillId: "aivo.geography.7.analyze-water-scarcity",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Use the water table to brief the council on Mesa Flats and Canyon. Which statement correctly separates supply scarcity from access scarcity?",
      difficulty: "core",
      assetRefs: ["img-water-table"],
      choices: [
        {
          id: "correct-split",
          label: "Mesa Flats has a supply problem (wells down 14 m since 2010); Canyon has an access problem (river 200 m away, but 42% of homes are off the pipes and a hookup costs $6,500)",
          correct: true,
        },
        {
          id: "reversed",
          label: "Mesa Flats has an access problem and Canyon has a supply problem",
          correct: false,
        },
        {
          id: "both-supply",
          label: "Both have supply problems, because both are upland districts with few people",
          correct: false,
        },
        {
          id: "neither",
          label: "Neither has a real problem, because most valley homes are on reservoir pipes",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mesa Flats: wells dropping. Canyon: river close, many homes have no pipe. Tap a card: 'Mesa supply, Canyon access' or 'Mesa access, Canyon supply'.",
            responseMode: "selection",
            supports: ["Mesa Flats and Canyon rows highlighted", "two answer cards tied to the choices"],
          },
        },
      },
    },
    {
      id: "geo-68-indep-04",
      title: "Tap every cell that meets both",
      skillId: "aivo.geography.8.combine-two-layers",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Overlay the two layers yourself. Tap EVERY cell that is both flat (tan on Layer 1) and inside the water service area (blue on Layer 2). Leave cells that pass only one layer untapped.",
      difficulty: "core",
      assetRefs: ["img-growth-layers"],
      choices: [
        { id: "a2", label: "A2", correct: false },
        { id: "a3", label: "A3", correct: false },
        { id: "b1", label: "B1", correct: false },
        { id: "b2", label: "B2", correct: true },
        { id: "b3", label: "B3", correct: false },
        { id: "c2", label: "C2", correct: true },
        { id: "c3", label: "C3", correct: true },
        { id: "d3", label: "D3", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Slide Layer 2 on top of Layer 1 with the overlay slider. Tap each cell where tan and blue overlap.",
            responseMode: "selection",
            supports: ["on-screen overlay slider", "tapped cells outlined in bold"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a clear sheet marked with a large blue square over a printed tan grid so the blue covers one tan cell. Hand the learner a large flat counter (larger than 4.5 cm) and say 'put it where both colors are.' Observe whether the learner places the counter on the overlapping cell, on a single-color cell, or elsewhere.",
            responseMode: "manipulation",
            supports: ["printed tan grid with one clear blue overlay", "large flat counter for placement"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "geo-68-form-01",
      title: "Check: Mesa Flats density",
      skillId: "aivo.geography.6.calculate-population-density",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Quick check. Mesa Flats has 6,000 people on 120 km². Say its population density in people per square kilometer.",
      expectedAnswer: "50",
      difficulty: "core",
      assetRefs: ["img-district-table"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Mesa Flats: 6,000 ÷ 120. Say the number.",
            responseMode: "single_word",
            supports: ["Mesa Flats row highlighted", "calculator on screen"],
          },
        },
      },
    },
    {
      id: "geo-68-form-02",
      title: "Check: the homes along Canyon Road",
      skillId: "aivo.geography.6.classify-settlement-patterns",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "In the Canyon district, about 40 homes stand in a single row for 3 kilometers, squeezed between the steep canyon wall and Canyon Road, which follows the Sorrel River. Which classification and reason fit best?",
      difficulty: "core",
      choices: [
        {
          id: "linear-river",
          label: "Linear — the homes follow the road and river along the narrow strip of flat canyon floor",
          correct: true,
        },
        { id: "clustered-count", label: "Clustered — 40 homes is a lot of buildings in one place", correct: false },
        { id: "dispersed-length", label: "Dispersed — the row stretches out over 3 kilometers", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Canyon homes: 40 homes, 3 km, between a cliff and the road. Tap one card: clustered, linear, or dispersed.",
            responseMode: "selection",
            supports: ["three shape-word cards tied to the choices", "row sketch shown beside the prompt"],
          },
          NON_VERBAL: {
            prompt:
              "A sketch shows Canyon's homes in one long row beside the road. Tap the pattern picture that matches: bunched, in a line, or spread out.",
            responseMode: "selection",
            supports: ["three pattern pictures as tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "geo-68-form-03",
      title: "Check: find the barrier",
      skillId: "aivo.geography.6.analyze-migration-case",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A new account: Lucía moved her family to Junction. 'Wildfire smoke closed my town's schools for weeks, two summers in a row. Junction's high school has the robotics team my son wanted to join. Moving cost more than we had saved, so we had to borrow from my sister.' Which part of Lucía's account is the BARRIER?",
      difficulty: "core",
      choices: [
        { id: "cost", label: "Moving cost more than the family had saved", correct: true },
        { id: "smoke", label: "Wildfire smoke closed her town's schools", correct: false },
        { id: "robotics", label: "Junction's high school robotics team", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Lucía: smoke, robotics team, moving cost. Which one got in the way? Tap it.",
            responseMode: "selection",
            supports: ["three picture cards: smoke, robot, wallet", "one-line prompt audio"],
          },
        },
      },
    },
    {
      id: "geo-68-form-04",
      title: "Check: fix Canyon's water",
      skillId: "aivo.geography.7.analyze-water-scarcity",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A Canyon family tells the council: 'The river is right behind our house, but we buy bottled water.' Using the water table, which fix most directly matches the kind of scarcity they face?",
      difficulty: "core",
      assetRefs: ["img-water-table"],
      choices: [
        {
          id: "pipes-fee",
          label: "Extend pipes to unconnected homes and help families pay the $6,500 hookup fee",
          correct: true,
        },
        { id: "reservoir", label: "Build a second reservoir upstream to store more river water", correct: false },
        {
          id: "mesa-well",
          label: "Drill a deeper well into Mesa Flats' groundwater and truck it to Canyon",
          correct: false,
        },
        { id: "showers", label: "Ask Canyon families to take shorter showers", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Canyon's row glows: river 200 m away, 58% of homes on pipes. Which fix matches Canyon's problem? Tap one picture: pipe to the house, bigger reservoir, deeper well, or shorter showers.",
            responseMode: "selection",
            supports: ["four fix pictures tied to the choices", "Canyon row stays highlighted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: bring back the model bottle sealed in the clear latched box (a teaching model, not the learner's drink — the learner's own drink stays freely available). Model opening and closing the latch once. Then offer the closed box. If the learner reaches for, taps, or pushes the box toward you, open the latch together right away — that is the 'access fix.' Note the learner's request behavior and the support level needed (independent, gesture prompt, or hand-under-hand).",
            responseMode: "gesture",
            supports: ["clear latched box with a full bottle", "request behavior honored immediately"],
          },
        },
      },
    },
    {
      id: "geo-68-form-05",
      title: "Check: what can the map alone prove?",
      skillId: "aivo.geography.7.interpret-choropleth",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Cover the table and use ONLY the shaded map and its legend. Every statement below is true, but only one can be proven from the map by itself. Which one?",
      difficulty: "core",
      assetRefs: ["img-density-choropleth"],
      choices: [
        { id: "junction-mesa", label: "Junction is more crowded than Mesa Flats", correct: true },
        { id: "oldtown-riverside", label: "Old Town is more crowded than Riverside", correct: false },
        { id: "ridge-canyon-equal", label: "Ridge and Canyon are equally crowded", correct: false },
        { id: "junction-people", label: "Junction has more people than Ridge", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Only the map and legend are on screen. Tap the one pair of districts whose shades show which is more crowded.",
            responseMode: "selection",
            supports: ["district pairs as large tap cards", "legend stays pinned beside the map"],
          },
        },
      },
    },
    {
      id: "geo-68-form-06",
      title: "Check: does cell A3 qualify?",
      skillId: "aivo.geography.8.combine-two-layers",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A developer tells the council: 'Cell A3 qualifies for new homes — it is already inside the water service area.' Check A3 on both layers. Is the developer right?",
      difficulty: "core",
      assetRefs: ["img-growth-layers"],
      choices: [
        {
          id: "fails-flat",
          label: "No — A3 has pipes but is not flat on Layer 1, so it fails one of the two conditions",
          correct: true,
        },
        { id: "pipes-enough", label: "Yes — being inside the water service area is enough", correct: false },
        { id: "neighbor-flat", label: "Yes — the cell next to it, A2, is flat land", correct: false },
        { id: "layers-swapped", label: "No — A3 is flat but outside the water service area", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "A3 is outlined on both layers. Tap a card for each layer: tan or not tan on Layer 1, blue or not blue on Layer 2. Then tap 'qualifies' or 'does not qualify'.",
            responseMode: "selection",
            supports: ["A3 outlined on both layers", "layer-by-layer tap cards"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "geo-68-reteach-01",
      title: "Reteach: share the land out square by square",
      skillId: "aivo.geography.6.calculate-population-density",
      type: "narration",
      phase: "reteach",
      prompt:
        "If your Mesa Flats answer was 0.02 or 720,000, try this picture instead of the formula. Imagine cutting Mesa Flats into 120 squares, each one kilometer on a side. Now deal its 6,000 people out evenly, like cards: each square gets 6,000 ÷ 120 = 50 people. That is why people go on top — you are sharing PEOPLE among SQUARES. Dividing 120 ÷ 6,000 instead gives 0.02 km² per person: the space each person gets, a real number but the wrong measure. Multiplying, 6,000 × 120 = 720,000, fails a quick sense check: the whole district only has 6,000 people, so no single square could hold more than that. Before you report a density, ask: could one square really hold this many?",
      difficulty: "intro",
      assetRefs: ["img-district-table"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Cut the land into squares. Share the people. 6,000 people, 120 squares: 50 in each. Say the number in each square.",
            responseMode: "single_word",
            supports: ["animated dealing of people into squares", "one step per screen"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out three equal-size boards. Hand-under-hand, deal six large wooden blocks one at a time onto the boards in turn, saying 'one for you, one for you, one for you' until each board holds two. Then hand the learner a seventh block and pause. Observe whether the learner places it on a board, and on which one (continuing the turn-taking pattern is evidence of even sharing).",
            responseMode: "manipulation",
            supports: ["three equal-size boards and large blocks", "turn-by-turn dealing routine with a pause"],
          },
        },
      },
    },
    {
      id: "geo-68-reteach-02",
      title: "Reteach: where does each reason live on the trip?",
      skillId: "aivo.geography.6.analyze-migration-case",
      type: "narration",
      phase: "reteach",
      prompt:
        "If Lucía's smoke or robotics team looked like the barrier, picture the move as a trip with three zones. START, the old place: pushes live here — Lucía's school closures from smoke. FINISH, the new place: pulls live here — the robotics team in Junction. THE ROAD BETWEEN, including the gate at the end: barriers live here — anything that made the trip harder, such as the moving cost. A barrier never explains WHY someone moved; it explains what nearly stopped them. Test it on Wen: icy winters (start), her daughter in Riverside (finish), and Sorrel Valley’s 8-month clinic wait (the gate) — quote 9 is her barrier.",
      difficulty: "intro",
      assetRefs: ["img-newcomer-accounts"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "A trip line shows three zones: START, ROAD, FINISH. Drag Wen's quotes 7, 8 and 9 onto the zone where each one belongs.",
            responseMode: "manipulation",
            supports: ["trip-line board with three zones", "quotes read aloud on touch"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "geo-68-trans-01",
      title: "Two real countries, one measure",
      skillId: "aivo.geography.6.calculate-population-density",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Take the density tool beyond Sorrel Valley to two real countries (rounded figures). Japan: about 123 million people on about 378,000 km², roughly 325 people per km². Canada: about 41 million people on about 10 million km², roughly 4 people per km². Which conclusion is sound?",
      difficulty: "stretch",
      choices: [
        {
          id: "average-caution",
          label: "Japan is far denser overall, but both numbers are averages — most Canadians live in southern cities that are much more crowded than 4 per km²",
          correct: true,
        },
        {
          id: "uniform",
          label: "A typical Canadian shares each square kilometer with only about 3 other people",
          correct: false,
        },
        {
          id: "density-is-population",
          label: "Japan is about 80 times as dense, so Japan must have about 80 times as many people",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "geo-68-trans-02",
      title: "Forecast a project near your school",
      skillId: "aivo.geography.8.forecast-development-effects",
      type: "voice",
      phase: "transfer",
      prompt:
        "New place, same thinking. Imagine your town plans to turn an empty lot beside your school into a lighted skate park and turf soccer field, open until 10 p.m. First describe how that spot works NOW (who uses it, traffic, noise, light, rain). Then forecast TWO changes people could see after it opens, and say who or where each change would affect.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "baseline",
            description: "Describes how the site works now as the basis for the forecast",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no description of current conditions." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names one current condition but does not connect it to a forecast.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names a current condition and uses it as the starting point for at least one forecast.",
              },
            ],
          },
          {
            id: "two-forecasts",
            description: "Forecasts two distinct, plausible consequences tied to specific people or places",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Forecasts nothing, or only says it would be 'good' or 'bad'.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives one specific consequence, or two that overlap or name no affected group.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives two different consequences (e.g. evening traffic on a named street, light for nearby homes) and names who each affects.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look at the empty lot by your school today. Say one word for how it is now. Then the skate park opens, lights on until 10 p.m. Say one word for each of two things that change.",
            responseMode: "single_word",
            supports: ["before / after pictures of the lot without word labels", "one question per screen: now, change 1, change 2"],
          },
          NON_VERBAL: {
            prompt:
              "Look at the lot as it is today. On your AAC page, choose one symbol for how it is NOW. Then look at the after picture and choose two symbols for things that CHANGE, and one symbol for who is affected.",
            responseMode: "aac_symbol",
            supports: ["AAC page with place, change and people symbols (including ones that do not fit)", "before / after pictures pinned on screen"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "geo-68-summ-01",
      title: "Redraw the class breaks",
      skillId: "aivo.geography.7.interpret-choropleth",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "A council member redraws the density map with four classes: under 50, 50 to 299, 300 to 999, and 1,000 and over people per km². Part 1: drag each district's density card into its new class box. Part 2: in one or two sentences (spoken, typed, or AAC), name the two districts that now share a shade even though one is twice as dense as the other, and say what the new map hides about them.",
      difficulty: "stretch",
      assetRefs: ["img-density-choropleth", "img-district-table"],
      choices: [
        { id: "old-town", label: "Old Town · 1,500 per km²", value: "1,000 and over" },
        { id: "riverside", label: "Riverside · 600 per km²", value: "300 to 999" },
        { id: "junction", label: "Junction · 300 per km²", value: "300 to 999" },
        { id: "mesa-flats", label: "Mesa Flats · 50 per km²", value: "50 to 299" },
        { id: "canyon", label: "Canyon · 30 per km²", value: "under 50" },
        { id: "ridge", label: "Ridge · 30 per km²", value: "under 50" },
      ],
      rubric: {
        criteria: [
          {
            id: "classify-values",
            description: "Part 1: places each district's density in the correct new class",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Places three or fewer cards correctly, or sorts by the old map's shades.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Places four or five cards correctly; the miss is usually an edge value (50 or 300).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Places all six cards correctly, including the edge values 50 and 300.",
              },
            ],
          },
          {
            id: "explain-hidden",
            description: "Part 2: names the pair that shares a shade and says what the shade hides",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names no pair, or says a shared shade means equal values.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names Junction and Riverside but does not say what is hidden, or names Ridge and Canyon (a true tie) as the hidden difference.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names Junction and Riverside and explains that 300 and 600 fall in one range, so the map hides a 2-to-1 difference.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The new legend has four class boxes. Drag each district's density card into its box. Then, on your AAC page, select the two district names that share a box but are NOT equal, and one symbol for how they differ.",
            responseMode: "manipulation",
            supports: ["density cards and four class boxes", "AAC page with district names and comparison symbols (same, twice as much, half)"],
          },
        },
      },
    },
    {
      id: "geo-68-summ-02",
      title: "Mark the council's build zone",
      skillId: "aivo.geography.8.combine-two-layers",
      type: "draw",
      phase: "summative",
      prompt:
        "Final map task. The county adds a rule: cell C3 sits in a protected wash, a dry stream bed that floods in storms, so no homes may go there. On a blank copy of the growth grid, shade every cell that is flat AND inside the water service area, cross out any shaded cell the new rule removes, and star the cell you would recommend building first. Label your star with one reason from the layers.",
      difficulty: "stretch",
      assetRefs: ["img-growth-layers"],
      rubric: {
        criteria: [
          {
            id: "overlap",
            description: "Combines both layers and applies the wash rule (correct result: B2 and C2 remain)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Shades cells from only one layer, or shades every cell on either layer.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shades B2, C2 and C3 correctly but does not remove C3, or misses one overlap cell.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Shades B2, C2 and C3, crosses out C3, and leaves only B2 and C2 as build cells.",
              },
            ],
          },
          {
            id: "recommendation",
            description: "Stars a remaining build cell and justifies it with layer evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Stars no cell, or stars a cell that fails a rule." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Stars B2 or C2 with a general reason ('it's good').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Stars B2 or C2 and cites the layers (flat land, existing pipes, outside the wash) as the reason.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Tap to shade every cell that is tan on Layer 1 and blue on Layer 2. Then tap C3 again to cross it out for the wash, and drag the star onto the cell you would build first.",
            responseMode: "manipulation",
            supports: ["tap-to-shade grid replaces freehand drawing", "draggable star and cross-out stamps"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay the blue transparency over the printed tan grid so blue and tan overlap on two cells, and set a large textured 'no' card (a rough sandpaper square) on one overlapping cell as the wash. Hand the learner a large flat counter and say 'build where it's safe.' Observe whether the counter goes on the open overlap cell, the covered cell, or a single-color cell; photograph the result as the work sample.",
            responseMode: "manipulation",
            supports: ["overlay transparency, printed grid, and sandpaper 'no' card", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "geo-68-summ-03",
      title: "Forecast Solar Village",
      skillId: "aivo.geography.8.forecast-development-effects",
      type: "voice",
      phase: "summative",
      prompt:
        "Capstone. A developer proposes Solar Village: 2,000 homes for about 6,000 people on Mesa Flats, every home on its own private well. Mesa Flats today has 6,000 people on 120 km², and its well levels are already down 14 m since 2010. Give the council two forecasts (speak, type, or use AAC): first, Mesa Flats' new density and which class on the council's three-class map it would move into; second, what would likely happen to the wells and whether that is a supply problem or an access problem. Use a number from the tables in each forecast.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-district-table", "img-water-table", "img-density-choropleth"],
      rubric: {
        criteria: [
          {
            id: "quantitative-forecast",
            description: "Forecast 1: recalculates density from the changed population and places it in a map class",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Keeps the old density of 50, adopts the valley average, or gives no number.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States 12,000 ÷ 120 = 100 per km² but names the wrong class or no class.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States 100 per km² and that Mesa Flats would move from the under-100 class into the 100 to 499 class.",
              },
            ],
          },
          {
            id: "resource-forecast",
            description: "Forecast 2: predicts the water consequence from the recorded trend and names the scarcity type",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Predicts no water effect, or says more wells mean more water.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the wells would drop or water would run short, but cites no figure or calls it an access problem.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Links about twice as much pumping to the 14 m drop already recorded and calls it a supply problem.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Solar Village: Mesa Flats grows to 12,000 people on 120 km². Say the new density number. Then say what happens to the wells: up or down?",
            responseMode: "single_word",
            supports: ["Mesa Flats row with the new population filled in", "calculator on screen; one question per screen"],
          },
          NON_VERBAL: {
            prompt:
              "Solar Village doubles Mesa Flats' people. Choose the new density card (50, 100, or 150 per km²) and drag it onto its map class. Then, on your AAC page, choose a well symbol (rising, steady, or falling) and a problem symbol (supply or access).",
            responseMode: "aac_symbol",
            supports: ["density cards with the three-class legend", "AAC page with well-trend and scarcity symbols"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a clear 2-liter jug of water marked with a tape line, and three cups. Pour one cup for each 'home' together, then pause and show the jug's level. Add three more cups and pour again hand-under-hand. Point to the jug and ask 'more water or less water now?' Observe whether the learner looks at, touches, or tilts the jug, and whether they choose the low-level jug over a full reference jug when both are offered.",
            responseMode: "manipulation",
            supports: ["clear jug with tape line, cups, and a full reference jug", "pour-pause-compare routine"],
          },
        },
      },
    },
  ],
};

export const geography68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "aivo.geography.6.calculate-population-density",
    "aivo.geography.6.classify-settlement-patterns",
    "aivo.geography.6.analyze-migration-case",
    "aivo.geography.7.interpret-choropleth",
    "aivo.geography.7.analyze-water-scarcity",
    "aivo.geography.8.combine-two-layers",
    "aivo.geography.8.forecast-development-effects",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for atlas (K12-4 Wave 4), anchored on the reviewed k12w2-geography-k-8 graph. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. Learners sit on the Youth Planning Council of Sorrel Valley, a clearly fictional example region, and work from population density, a choropleth map, settlement patterns, newcomer push/pull/barrier accounts and supply-vs-access water data to layered site selection and forecasts for a proposed development, across 27 activities from instruction to summative with five-level adaptations and six inline-SVG data assets.",
});
