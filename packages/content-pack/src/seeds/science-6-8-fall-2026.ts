/**
 * Science, grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence for the `spark` science tutor,
 * anchored on `k12w1-science-k-8` (grade 6-8 skills). The arc runs one
 * phenomenon investigation — "The Hot Lot": every September the blacktop
 * basketball court at Westbrook Middle School gets so hot that the
 * after-school league moves indoors, while the grass field next to it
 * stays comfortable. The school's Green Team (a 6th-8th grade club)
 * measures surface temperatures, builds a heat-lamp-and-sand lab model,
 * analyzes trial data and graphs, weighs two competing models, and
 * argues for a shade sail. Skills in arc order:
 *
 *   1. aivo.science.6.refine-to-measurable (g6) — "why is the court so
 *      hot?" becomes a question about measured surface temperatures;
 *   2. ngss.MS-PS3-4.g6 (g6) — the same energy added to more matter gives
 *      a smaller temperature change (particle-motion model);
 *   3. aivo.science.7.justify-trials-and-controls (g7) — independent,
 *      dependent and controlled variables; why three trials are enough;
 *   4. aivo.science.6.compute-from-data (g6) — rates and differences from
 *      the surface-temperature table;
 *   5. aivo.science.8.read-relationships-from-graphs (g8) — judging that
 *      the warming curve is close to linear and interpolating between
 *      measured points;
 *   6. aivo.science.7.find-patterns-and-error (g7) — spotting the outlier
 *      trial and reasoning about how the error would bias the conclusion;
 *   7. aivo.science.8.compare-competing-models (g8) — "asphalt is a hot
 *      material" vs. "surfaces warm by absorbing sunlight";
 *   8. ngss.MS-PS3-3.g6 (g6) — transfer: designing to slow thermal-energy
 *      transfer (cross-country bottle wraps; a shaded bench station);
 *   9. aivo.science.7.argue-with-counterargument (g7) — the culminating
 *      evidence-based argument for a shade sail.
 *
 * Every number in the prompts comes from the four data assets (surface
 * table, trial table, warming graph, bottle-wrap bar chart), which are
 * mutually consistent (e.g. graph trial 1 rises 12.0 and 6.2 °C, matching
 * the trial table). Lab safety is stated wherever a hands-on step appears
 * (heat lamp, infrared thermometer, warm materials in PRE_SYMBOLIC
 * routines).
 *
 * Levels: STANDARD and SUPPORTED get the full investigation (SUPPORTED
 * with chunked, modeled steps); LOW_VERBAL answers by single word, tap or
 * pointing; NON_VERBAL answers every item by tap, drag or pointing;
 * PRE_SYMBOLIC learners work through facilitator-mediated, age-respectful
 * real-material routines (window-warmed ceramic tiles that must read
 * 40 °C or less on a thermometer before any touch, sealed water bottles,
 * cold cans with and without a foam sleeve, thermometer-checked warm
 * water) whose observed choices evidence the same warmer/cooler,
 * more-matter/less-change ideas. Inline-SVG assets are checksum-verified
 * by the publish floor.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const SURFACE_TEMPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 150'><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='13' text-anchor='middle' font-weight='bold'>Green Team data · Surface temperature (°C) · Sept 12</text><rect x='4' y='20' width='292' height='18' fill='#dde8f3'/><rect x='4' y='56' width='292' height='18' fill='#f3f6f9'/><rect x='4' y='92' width='292' height='18' fill='#f3f6f9'/><rect x='4' y='20' width='292' height='108' fill='none' stroke='#8899aa'/><text x='8' y='32' font-weight='bold'>Surface</text><g text-anchor='middle' font-weight='bold'><text x='150' y='32'>9 am</text><text x='190' y='32'>11 am</text><text x='230' y='32'>1 pm</text><text x='270' y='32'>3 pm</text></g><text x='8' y='50'>Sunny blacktop court</text><text x='8' y='68'>White court line (painted)</text><text x='8' y='86'>Shaded blacktop (trees)</text><text x='8' y='104'>Grass field</text><text x='8' y='122'>Air, 1.5 m above ground</text><g text-anchor='middle'><text x='150' y='50'>32</text><text x='190' y='50'>43</text><text x='230' y='50'>52</text><text x='270' y='50'>49</text><text x='150' y='68'>28</text><text x='190' y='68'>34</text><text x='230' y='68'>38</text><text x='270' y='68'>37</text><text x='150' y='86'>27</text><text x='190' y='86'>30</text><text x='230' y='86'>34</text><text x='270' y='86'>33</text><text x='150' y='104'>26</text><text x='190' y='104'>29</text><text x='230' y='104'>32</text><text x='270' y='104'>31</text><text x='150' y='122'>24</text><text x='190' y='122'>28</text><text x='230' y='122'>31</text><text x='270' y='122'>31</text></g><text x='150' y='143' text-anchor='middle' font-size='7.5' fill='#555'>Surfaces: infrared thermometer, avg of 3 readings · Air: shaded air thermometer</text></g></svg>`;

const LAB_SETUP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 186'><g font-family='sans-serif' font-size='8' fill='#222'><text x='150' y='11' text-anchor='middle' font-weight='bold' font-size='9'>Lab model: the lamp is the sun, the sand is the court</text><g stroke='#555' stroke-width='3'><line x1='20' y1='14' x2='20' y2='112'/><line x1='170' y1='14' x2='170' y2='112'/><line x1='20' y1='24' x2='62' y2='24'/><line x1='170' y1='17' x2='212' y2='17'/></g><polygon points='52,24 72,24 80,40 44,40' fill='#777'/><polygon points='202,17 222,17 230,33 194,33' fill='#777'/><circle cx='62' cy='42' r='6' fill='#ffd84d'/><circle cx='212' cy='35' r='6' fill='#ffd84d'/><g stroke='#e0a800' stroke-dasharray='3 3'><line x1='56' y1='48' x2='40' y2='104'/><line x1='62' y1='48' x2='62' y2='104'/><line x1='68' y1='48' x2='84' y2='104'/><line x1='206' y1='41' x2='190' y2='97'/><line x1='212' y1='41' x2='212' y2='97'/><line x1='218' y1='41' x2='234' y2='97'/></g><rect x='32' y='92' width='60' height='20' fill='#e6e6e6' stroke='#555' stroke-width='2'/><rect x='33' y='104' width='58' height='7' fill='#4a3b2a'/><rect x='182' y='92' width='60' height='20' fill='#e6e6e6' stroke='#555' stroke-width='2'/><rect x='183' y='97' width='58' height='14' fill='#4a3b2a'/><line x1='76' y1='100' x2='76' y2='110' stroke='#c0392b' stroke-width='2'/><line x1='226' y1='93' x2='226' y2='110' stroke='#c0392b' stroke-width='2'/><g stroke='#333'><line x1='104' y1='48' x2='104' y2='104'/><line x1='100' y1='48' x2='108' y2='48'/><line x1='100' y1='104' x2='108' y2='104'/><line x1='254' y1='41' x2='254' y2='97'/><line x1='250' y1='41' x2='258' y2='41'/><line x1='250' y1='97' x2='258' y2='97'/></g><text x='108' y='79'>30 cm</text><text x='258' y='72'>30 cm</text><text x='62' y='124' text-anchor='middle'>Tray A: 100 g dark sand</text><text x='212' y='124' text-anchor='middle'>Tray B: 200 g dark sand</text><text x='150' y='135' text-anchor='middle'>Same-size metal trays · same 60 W bulb · 30 cm from bulb to sand</text><text x='150' y='145' text-anchor='middle'>Same start temperature · 10 min · red line = temperature probe</text><rect x='4' y='150' width='292' height='33' rx='3' fill='#fdecea' stroke='#c0392b'/><g text-anchor='middle' font-size='7.5'><text x='150' y='159'>SAFETY: goggles · never touch bulb or shade · cords away from water</text><text x='150' y='169'>lamp clamped to stand · never leave a lit lamp unattended</text><text x='150' y='179'>keep paper away from bulb · cool 10 min before moving · wash hands</text></g></g></svg>`;

const TRIAL_TABLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 112'><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='13' text-anchor='middle' font-weight='bold'>Temperature rise after 10 min under the lamp (°C)</text><rect x='4' y='20' width='292' height='18' fill='#dde8f3'/><rect x='4' y='56' width='292' height='18' fill='#f3f6f9'/><rect x='4' y='20' width='292' height='72' fill='none' stroke='#8899aa'/><line x1='246' y1='20' x2='246' y2='92' stroke='#8899aa'/><text x='8' y='32' font-weight='bold'>Tray</text><g text-anchor='middle' font-weight='bold'><text x='130' y='32'>Trial 1</text><text x='170' y='32'>Trial 2</text><text x='210' y='32'>Trial 3</text><text x='271' y='32'>Mean</text></g><text x='8' y='50'>100 g dark sand</text><text x='8' y='68'>200 g dark sand</text><text x='8' y='86'>100 g light sand</text><g text-anchor='middle'><text x='130' y='50'>12.0</text><text x='170' y='50'>11.6</text><text x='210' y='50'>12.4</text><text x='271' y='50'>12.0</text><text x='130' y='68'>6.2</text><text x='170' y='68'>5.8</text><text x='210' y='68'>9.9</text><text x='271' y='68'>7.3</text><text x='130' y='86'>7.1</text><text x='170' y='86'>6.8</text><text x='210' y='86'>7.4</text><text x='271' y='86'>7.1</text></g><text x='150' y='106' text-anchor='middle' font-size='7.5' fill='#555'>Every trial: 60 W bulb 30 cm above the sand, same tray, sand starts at 22 °C</text></g></svg>`;

const WARMING_GRAPH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 200'><g font-family='sans-serif' font-size='8' fill='#222'><text x='160' y='12' text-anchor='middle' font-weight='bold' font-size='9'>Trial 1: sand temperature under the lamp</text><g stroke='#e3e3e3'><line x1='40' y1='26' x2='280' y2='26'/><line x1='40' y1='62' x2='280' y2='62'/><line x1='40' y1='98' x2='280' y2='98'/><line x1='40' y1='134' x2='280' y2='134'/></g><g stroke='#333'><line x1='40' y1='170' x2='280' y2='170'/><line x1='40' y1='26' x2='40' y2='170'/></g><g text-anchor='end'><text x='36' y='173'>20</text><text x='36' y='137'>24</text><text x='36' y='101'>28</text><text x='36' y='65'>32</text><text x='36' y='29'>36</text></g><g text-anchor='middle'><text x='40' y='181'>0</text><text x='88' y='181'>2</text><text x='136' y='181'>4</text><text x='184' y='181'>6</text><text x='232' y='181'>8</text><text x='280' y='181'>10</text><text x='160' y='194'>Time under lamp (min)</text></g><text x='10' y='98' text-anchor='middle' transform='rotate(-90 10 98)'>Sand temperature (°C)</text><polyline points='40,152 88,129.5 136,109.7 184,86.3 232,66.5 280,44' fill='none' stroke='#c0392b' stroke-width='2'/><polyline points='40,152 88,141.2 136,129.5 184,118.7 232,107 280,96.2' fill='none' stroke='#2a6fb0' stroke-width='2' stroke-dasharray='5 3'/><g fill='#c0392b'><circle cx='88' cy='129.5' r='3'/><circle cx='136' cy='109.7' r='3'/><circle cx='184' cy='86.3' r='3'/><circle cx='232' cy='66.5' r='3'/><circle cx='280' cy='44' r='3'/></g><g fill='#2a6fb0'><rect x='85' y='138.2' width='6' height='6'/><rect x='133' y='126.5' width='6' height='6'/><rect x='181' y='115.7' width='6' height='6'/><rect x='229' y='104' width='6' height='6'/><rect x='277' y='93.2' width='6' height='6'/></g><circle cx='40' cy='152' r='3' fill='#555'/><text x='252' y='40' fill='#c0392b'>34.0</text><text x='252' y='92' fill='#2a6fb0'>28.2</text><g font-size='7'><text x='190' y='73' fill='#c0392b'>29.3</text><text x='122' y='103' fill='#c0392b'>26.7</text><text x='190' y='128' fill='#2a6fb0'>25.7</text><text x='140' y='140' fill='#2a6fb0'>24.5</text></g><line x1='50' y1='34' x2='66' y2='34' stroke='#c0392b' stroke-width='2'/><text x='70' y='37'>100 g dark sand (circles)</text><line x1='50' y1='46' x2='66' y2='46' stroke='#2a6fb0' stroke-width='2' stroke-dasharray='5 3'/><text x='70' y='49'>200 g dark sand (squares)</text></g></svg>`;

const BOTTLE_WRAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 172'><g font-family='sans-serif' font-size='8' fill='#222'><text x='150' y='11' text-anchor='middle' font-weight='bold' font-size='9'>Bottle wraps: water temperature after 60 min in sun</text><text x='150' y='22' text-anchor='middle' fill='#555'>Metal bottles, cold water started at 4 °C · mean of 3 bottles each</text><g stroke='#333'><line x1='36' y1='130' x2='290' y2='130'/><line x1='36' y1='34' x2='36' y2='130'/></g><g text-anchor='end'><text x='32' y='133'>0</text><text x='32' y='109'>4</text><text x='32' y='85'>8</text><text x='32' y='61'>12</text><text x='32' y='37'>16</text></g><text x='10' y='82' text-anchor='middle' transform='rotate(-90 10 82)'>Water temp (°C)</text><line x1='36' y1='106' x2='290' y2='106' stroke='#888' stroke-dasharray='4 3'/><text x='288' y='103' text-anchor='end' fill='#555'>start 4 °C</text><rect x='50' y='40' width='40' height='90' fill='#c0392b'/><rect x='110' y='64' width='40' height='66' fill='#e08e3c'/><rect x='170' y='88' width='40' height='42' fill='#3a8fd0'/><rect x='230' y='94' width='40' height='36' fill='#2a6f60'/><g stroke='#111' stroke-width='1.5'><line x1='70' y1='35.2' x2='70' y2='44.8'/><line x1='65' y1='35.2' x2='75' y2='35.2'/><line x1='65' y1='44.8' x2='75' y2='44.8'/><line x1='130' y1='60.4' x2='130' y2='67.6'/><line x1='125' y1='60.4' x2='135' y2='60.4'/><line x1='125' y1='67.6' x2='135' y2='67.6'/><line x1='190' y1='85.6' x2='190' y2='90.4'/><line x1='185' y1='85.6' x2='195' y2='85.6'/><line x1='185' y1='90.4' x2='195' y2='90.4'/><line x1='250' y1='92.2' x2='250' y2='95.8'/><line x1='245' y1='92.2' x2='255' y2='92.2'/><line x1='245' y1='95.8' x2='255' y2='95.8'/></g><g text-anchor='middle' font-weight='bold'><text x='84' y='33'>15</text><text x='144' y='58'>11</text><text x='204' y='83'>7</text><text x='264' y='90'>6</text></g><g text-anchor='middle' font-size='7'><text x='70' y='141'>No wrap</text><text x='130' y='141'>Cotton sock (dry)</text><text x='190' y='141'>Foam sleeve</text><text x='250' y='141'>Foam + foil</text><text x='70' y='150'>14.2 to 15.8</text><text x='130' y='150'>10.4 to 11.6</text><text x='190' y='150'>6.6 to 7.4</text><text x='250' y='150'>5.7 to 6.3</text></g><text x='150' y='165' text-anchor='middle' fill='#555'>Whiskers and lower row: range of the 3 bottles · taller bar = warmer</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "science-6-8-fall-2026",
  title: "Science · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "6",
  skillGraphRefs: ["k12w1-science-k-8"],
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
        "Full investigation prompts at a grade 6-8 reading level with the data table, lab diagram, trial table or graph beside every item; learners calculate, interpret graphs, sort variables, weigh competing models, and argue from evidence by selecting, dragging, speaking, or drawing.",
      supports: ["read-aloud prompt audio", "data asset displayed beside every data item", "calculator available"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "The same investigation, chunked: each calculation or graph reading is modeled step by step (find the change, find the time, divide), the relevant table cells are highlighted, choice sets drop to three, and extra thinking time is always on.",
      supports: ["worked step-by-step model before each data item", "highlighted table cells and graph points", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Science ideas stay intact but answers shrink to a single word, a number, or a touch: say 'yes'/'no', say the number read from the table or graph, or point to the outlier, the hottest cell, or the winning design.",
      supports: ["short one-idea prompts with key numbers bolded", "single-word or number answers accepted", "tappable table cells and graph points"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: table cells and graph points are tap targets, variables and evidence cards are dragged into bins, graph values are read with a slider, and arguments are assembled from claim and evidence cards.",
      supports: ["tap targets on every data cell and graph point", "drag-and-drop card bins and argument frames", "captioned animations of energy flow"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Facilitator-mediated, age-respectful real-material routines carry the warmer/cooler and more-matter/less-change ideas: large smooth ceramic tiles warmed in indirect window light, sealed small and large water bottles, cold cans with and without a foam sleeve, and thermometer-checked warm water. Every material is large and sealed (no loose sand, small parts, or cords), anything warmed must read 40 °C or less on a thermometer before any touch (if hotter: shade, cool, re-check), and evidence is the learner's observed reaching, holding, choosing, and returning.",
      supports: ["thermometer reading of 40 °C or less before every touch", "facilitator co-engagement script with consent before guiding a hand", "sealed, large, choke-safe real materials"],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-surface-temps",
      kind: "inline_svg",
      src: SURFACE_TEMPS_SVG,
      alt: "Green Team data table of surface temperatures in °C on September 12. Sunny blacktop court: 32 at 9 am, 43 at 11 am, 52 at 1 pm, 49 at 3 pm. White painted court line: 28, 34, 38, 37. Shaded blacktop under trees: 27, 30, 34, 33. Grass field: 26, 29, 32, 31. Air 1.5 m above ground: 24, 28, 31, 31. Surfaces were measured with an infrared thermometer (each cell averages 3 readings); air was measured with a shaded air thermometer.",
    },
    {
      id: "img-lab-setup",
      kind: "inline_svg",
      src: LAB_SETUP_SVG,
      alt: "Lab model diagram: two clamp lamps on ring stands above two identical metal trays. Tray A holds 100 g of dark sand (a thin layer); Tray B holds 200 g of dark sand (a layer twice as deep), so lamp B is clamped a little higher and both bulbs sit 30 cm above their sand surface, marked with measuring bars. A red temperature probe sits in each tray's sand. Same 60 W bulb, start temperature and 10 minutes. A red safety strip reads: goggles, never touch bulb or shade, cords away from water, lamp clamped to stand, never leave a lit lamp unattended, keep paper away from bulb, cool 10 minutes before moving, wash hands.",
    },
    {
      id: "img-trial-table",
      kind: "inline_svg",
      src: TRIAL_TABLE_SVG,
      alt: "Table of temperature rise in °C after 10 minutes under the lamp. 100 g dark sand: trials 12.0, 11.6, 12.4, mean 12.0. 200 g dark sand: trials 6.2, 5.8, 9.9, mean 7.3. 100 g light sand: trials 7.1, 6.8, 7.4, mean 7.1. Every trial used the same 60 W bulb 30 cm above the sand surface, the same tray, and sand starting at 22 °C.",
    },
    {
      id: "img-warming-graph",
      kind: "inline_svg",
      src: WARMING_GRAPH_SVG,
      alt: "Line graph of trial 1, sand temperature in °C (20 to 36) against time under the lamp in minutes (0 to 10). Both lines start at 22.0 °C. The 100 g dark sand line (solid, circles) passes 24.5 at 2 min, 26.7 at 4, 29.3 at 6, 31.5 at 8 and 34.0 at 10 — nearly straight. The 200 g dark sand line (dashed, squares) passes 23.2 at 2 min, 24.5 at 4, 25.7 at 6, 27.0 at 8 and 28.2 at 10 — also nearly straight but half as steep. No point is plotted at 5 minutes.",
    },
    {
      id: "img-bottle-wrap",
      kind: "inline_svg",
      src: BOTTLE_WRAP_SVG,
      alt: "Bar chart of water temperature after 60 minutes in the sun in metal bottles that started with cold water at 4 °C, mean of 3 bottles each, with whiskers showing the range of the 3 bottles: no wrap 15 °C (14.2 to 15.8), dry cotton sock 11 °C (10.4 to 11.6), foam sleeve 7 °C (6.6 to 7.4), foam sleeve plus foil outer layer 6 °C (5.7 to 6.3). A dashed line marks the 4 °C start; a taller bar means the water warmed more.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "sci-68-inst-01",
      title: "The Hot Lot",
      skillId: "aivo.science.6.refine-to-measurable",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every September, the blacktop basketball court at Westbrook Middle School gets so hot that the after-school league moves practice indoors — while the grass field right next to it stays comfortable. The school's Green Team, a club of 6th, 7th and 8th graders, started with a wondering: 'Why is the court so hot?' That is a fine start, but nobody can measure 'so hot.' Scientists rewrite a fuzzy wondering until it says exactly what to measure and how the measurements might connect: 'How does the surface temperature of the sunny blacktop compare with the white court line, the shaded blacktop, and the grass, from 9 a.m. to 3 p.m.?' Now the question names the variable (surface temperature), the tools (an infrared thermometer for surfaces, plus a shaded air thermometer for the air temperature), and the comparisons. The table shows the data that measurable question produced. Safety: many infrared thermometers have an aiming laser — never point it at anyone's eyes — and check surfaces with the thermometer, never with bare hands or feet.",
      difficulty: "intro",
      assetRefs: ["img-surface-temps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The court gets hot. The grass stays cooler. We measure surface temperature with a thermometer. Point to the hottest number in the 1 pm column.",
            responseMode: "pointing",
            supports: ["one idea per line with key words bolded", "1 pm column highlighted"],
          },
          NON_VERBAL: {
            prompt:
              "The table lights up one row at a time with captions: sunny court, white line, shade, grass, air. Tap the row that was hottest at 1 pm.",
            responseMode: "pointing",
            supports: ["row-by-row captioned highlighting", "every row is a tap target"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: before the session, set one dark and one white large ceramic tile (at least 15 cm, smooth edges) on a windowsill in indirect light or partial shade for 10 minutes. Before any touch, measure each tile's surface with the infrared thermometer (aimed down at the tile, away from faces): offer a tile only if it reads 40 °C or less; if it is hotter, move it into shade, let it cool, and re-check. With the learner's okay, rest their hand beside each tile in turn, saying 'dark tile' and 'white tile.' Observe whether the learner keeps a hand on, pulls away from, or reaches back toward the warmer dark tile, and record which tile they return to.",
            responseMode: "manipulation",
            supports: ["infrared reading of 40 °C or less before any touch", "large smooth ceramic tiles, no loose materials"],
          },
        },
      },
    },
    {
      id: "sci-68-inst-02",
      title: "Same energy, more matter",
      skillId: "ngss.MS-PS3-4.g6",
      type: "narration",
      phase: "instruction",
      prompt:
        "To test ideas about the court indoors, the Green Team built a lab model: a 60-watt clamp lamp stands in for the sun and trays of dark sand stand in for the court. The key science: temperature measures the average energy of motion of a material's particles — how fast they jiggle and move. When a material absorbs energy, its particles speed up and its temperature rises. But the SAME energy spread through MORE matter speeds up each particle less, so the temperature rises less. Both trays are the same size, under the same 60 W bulb, with the bulb 30 cm above each sand surface, for the same 10 minutes, so they take in about the same energy — but Tray A holds 100 g of sand and Tray B holds 200 g. Predict before you see the data: which tray's temperature will rise more? Lab safety for this setup: goggles on; use heat-safe metal trays; never touch the bulb or the metal shade; keep cords away from water and paper or cloth away from the bulb; clamp the lamp to the ring stand so it cannot tip; never leave a lit lamp unattended; switch it off and let it cool 10 minutes before moving it; wash your hands after handling sand.",
      difficulty: "intro",
      assetRefs: ["img-lab-setup"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Same lamp. Same time. Tray A has less sand; Tray B has more. Which tray warms up more? Say 'A' or 'B'.",
            responseMode: "single_word",
            supports: ["trays labeled A and B in large print", "one-word answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the captioned animation: equal yellow energy arrows enter both trays, and the particle dots in Tray A (less sand) speed up more than in Tray B. Tap the tray whose particles sped up more.",
            responseMode: "pointing",
            supports: ["captioned particle-motion animation", "each tray is a large tap target"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: fill one small (250 mL) and one large (1 L) sealed plastic water bottle with the same cool tap water and set both in the same sunny window for 30 minutes. Check both with the infrared thermometer first and offer them only if they read 40 °C or less. Hand the learner each bottle in turn, then both together. Say 'warmer' while guiding a hand, with their okay, to the small bottle. Later, ask for 'warmer' and observe whether the learner lingers on, chooses, or hands you the small bottle.",
            responseMode: "manipulation",
            supports: ["sealed small and large bottles warmed side by side", "model-then-request co-engagement routine"],
          },
        },
      },
    },
    {
      id: "sci-68-inst-03",
      title: "A fair test, repeated",
      skillId: "aivo.science.7.justify-trials-and-controls",
      type: "narration",
      phase: "instruction",
      prompt:
        "A fair test changes ONE variable on purpose — the independent variable, here the mass of sand — and measures what responds — the dependent variable, here the temperature rise after 10 minutes. Everything else stays the same: the controlled variables, such as bulb wattage, bulb-to-sand distance, tray size, sand color, starting temperature, and heating time. Then the test is repeated, because one trial can be thrown off by a bumped lamp or a misread probe. If one trial lands far from its repeats, treat it as a possible outlier: look for an error that could explain it, think about which way it would push the result, and redo that trial instead of quietly deleting it. The Green Team ran 3 trials of each tray. How many trials is enough? Compare the spread between repeated trials with the difference you are trying to detect. If repeats land close together and the difference between trays is much bigger than that spread, three trials can be enough. If repeats scatter about as widely as the difference, run more.",
      difficulty: "intro",
      assetRefs: ["img-lab-setup"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Change one thing: the amount of sand. Keep everything else the same. Repeat 3 times. What do we change — 'sand' or 'lamp'?",
            responseMode: "single_word",
            supports: ["change / keep-same icons on the diagram", "one-word answer accepted"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "sci-68-guided-01",
      title: "Sharpen Amara's question",
      skillId: "aivo.science.6.refine-to-measurable",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's sharpen a question together. Amara, a 7th grader on the Green Team, asks: 'Does shade help the court?' Step 1: what could we actually measure? Step 2: what would we compare it with? Which rewrite turns her wondering into a measurable question?",
      difficulty: "core",
      choices: [
        {
          id: "measurable",
          label: "At 1 p.m., how many degrees cooler is shaded blacktop than sunny blacktop, measured with the same infrared thermometer?",
          correct: true,
        },
        { id: "value-judgment", label: "Is shade good or bad for the basketball court?", correct: false },
        { id: "opinion", label: "Why do people like playing in the shade more?", correct: false },
        { id: "unmeasurable", label: "How hot is the sun itself on a September afternoon?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Which question can a thermometer answer? Tap one: 'Is shade good?' or 'How many degrees cooler is the shaded court at 1 p.m.?'",
            responseMode: "selection",
            supports: ["two-card choice read aloud on touch", "thermometer icon beside measurable words"],
          },
        },
      },
    },
    {
      id: "sci-68-guided-02",
      title: "Work out the warming rate",
      skillId: "aivo.science.6.compute-from-data",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Work it with me. How fast did the sunny blacktop warm up between 9 a.m. and 1 p.m.? Step 1: find the change — 52 °C minus 32 °C. Step 2: find the time — 9 a.m. to 1 p.m. is 4 hours. Step 3: divide the change by the time. What is the warming rate?",
      difficulty: "core",
      assetRefs: ["img-surface-temps"],
      choices: [
        { id: "five", label: "5 °C per hour", correct: true },
        { id: "total-change", label: "20 °C per hour", correct: false },
        { id: "no-subtract", label: "13 °C per hour", correct: false },
        { id: "grass-rate", label: "1.5 °C per hour", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The 9 am and 1 pm blacktop cells glow, and a number line from 32 to 52 splits into 4 equal hour-jumps. Tap the size of one jump: 5, 13, or 20.",
            responseMode: "pointing",
            supports: ["animated number line split into hour-jumps", "number choices as large tap targets"],
          },
        },
      },
    },
    {
      id: "sci-68-guided-03",
      title: "Give every variable a job",
      skillId: "aivo.science.7.justify-trials-and-controls",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Plan the fair test together. Drag each item into its job: CHANGE ON PURPOSE (independent variable), MEASURE (dependent variable), or KEEP THE SAME (controlled variable). Hint: exactly one item goes in CHANGE and exactly one goes in MEASURE.",
      difficulty: "core",
      assetRefs: ["img-lab-setup"],
      choices: [
        { id: "mass", label: "Mass of sand in the tray (100 g or 200 g)", value: "change" },
        { id: "rise", label: "Temperature rise after 10 minutes", value: "measure" },
        { id: "height", label: "Distance from bulb to sand surface (30 cm)", value: "keep-same" },
        { id: "watts", label: "Bulb wattage (60 W)", value: "keep-same" },
        { id: "color", label: "Sand color (dark)", value: "keep-same" },
        { id: "time", label: "Heating time (10 minutes)", value: "keep-same" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each picture card — kitchen scale, thermometer, ruler to the lamp, bulb, sand-color swatch, timer — into one of three bins: change, measure, or keep the same.",
            responseMode: "manipulation",
            supports: ["picture cards for every variable", "snap-to-bin assistance"],
          },
        },
      },
    },
    {
      id: "sci-68-guided-04",
      title: "Is the warming line straight?",
      skillId: "aivo.science.8.read-relationships-from-graphs",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Read the graph with me. Trace the 100 g line: do the points rise by about the same amount every 2 minutes? 24.5 − 22.0 = 2.5; 26.7 − 24.5 = 2.2; 29.3 − 26.7 = 2.6; 31.5 − 29.3 = 2.2; 34.0 − 31.5 = 2.5. When the jumps are nearly equal, the points fall close to a straight line. What does that pattern tell you?",
      difficulty: "core",
      assetRefs: ["img-warming-graph"],
      choices: [
        {
          id: "steady",
          label: "The 100 g sand warmed at a nearly steady rate, about 1.2 °C each minute, so a straight line fits the points",
          correct: true,
        },
        { id: "accelerating", label: "The sand warmed faster and faster, so the line curves upward", correct: false },
        { id: "stopped", label: "The sand stopped warming after about 4 minutes", correct: false },
        { id: "irrelevant", label: "The line is straight because both trays started at 22 °C", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the solid 100 g line. Tap the card that fits it: 'steady rise, straight line', 'curves upward', or 'stops rising'.",
            responseMode: "selection",
            supports: ["100 g line highlighted, 200 g line dimmed", "three picture cards tied to the answer choices"],
          },
          NON_VERBAL: {
            prompt:
              "A see-through ruler slides along the 100 g points. Tap 'straight' if the points stay close to the ruler, or 'curved' if they bend away from it.",
            responseMode: "selection",
            supports: ["animated ruler overlay", "two large answer buttons"],
          },
        },
      },
    },
    {
      id: "sci-68-guided-05",
      title: "Answer the other side",
      skillId: "aivo.science.7.argue-with-counterargument",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Strong arguments answer the other side. Marcus says: 'The air was only 31 °C at 1 p.m. — a normal warm day — so the court is fine for practice.' Build a reply together: first accept what is true in his point, then bring evidence that changes the picture. Which reply answers his counterargument best?",
      difficulty: "core",
      assetRefs: ["img-surface-temps"],
      choices: [
        {
          id: "accept-then-evidence",
          label: "True, the air was 31 °C — but the court surface measured 52 °C at 1 p.m., 21 degrees hotter than the air, and the surface is what players sit on, fall on, and touch.",
          correct: true,
        },
        { id: "feeling", label: "Marcus is wrong, because the court just feels really hot to me.", correct: false },
        { id: "misread", label: "The grass was 32 °C, so the court must be cooler than the grass.", correct: false },
        { id: "dismiss", label: "Air temperature doesn't matter, so we should just ignore his point.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sci-68-guided-06",
      title: "Test a model against the shade",
      skillId: "aivo.science.8.compare-competing-models",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's test two competing models together. Jae's model: 'The court is hot because of what it's made of — asphalt is a hot material.' Priya's model: 'A surface warms when it absorbs sunlight; less sunlight absorbed means less warming.' Step 1 — make each model predict something. The shaded blacktop is the same asphalt as the sunny court, so Jae's model predicts it should be about as hot; Priya's model predicts it should be much cooler, because it absorbs less sunlight. Step 2 — check the 1 p.m. column. Which model does the shaded-court reading support?",
      difficulty: "stretch",
      assetRefs: ["img-surface-temps"],
      choices: [
        {
          id: "priya",
          label: "Priya's — the shaded asphalt (34 °C) was 18 degrees cooler than the sunny asphalt (52 °C), so the same material warms far less with less sunlight",
          correct: true,
        },
        {
          id: "jae-vs-grass",
          label: "Jae's — the shaded asphalt (34 °C) was still warmer than the grass (32 °C), so asphalt must be a hot material",
          correct: false,
        },
        { id: "neither", label: "Neither — trees are in the way, so the shade reading can't tell us anything", correct: false },
        { id: "jae-hottest", label: "Jae's — sunny asphalt was the hottest surface at every time of day", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Same asphalt. In sun: 52. In shade: 34. Tap the model this supports: the sunlight model or the hot-material model.",
            responseMode: "selection",
            supports: ["sun and shade cells highlighted side by side", "two model cards with picture icons (sun rays vs. asphalt block)"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "sci-68-indep-01",
      title: "Sun versus shade",
      skillId: "aivo.science.6.compute-from-data",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own: use the table. At 1 p.m., how many degrees hotter was the sunny blacktop than the shaded blacktop?",
      difficulty: "core",
      assetRefs: ["img-surface-temps"],
      choices: [
        { id: "eighteen", label: "18 °C", correct: true },
        { id: "vs-grass", label: "20 °C", correct: false },
        { id: "vs-line", label: "14 °C", correct: false },
        { id: "added", label: "86 °C", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sunny court: 52. Shaded court: 34. How many degrees apart? Tap the number card: 14, 18, or 20.",
            responseMode: "selection",
            supports: ["the two numbers shown large", "three number cards tied to the answer choices"],
          },
          NON_VERBAL: {
            prompt:
              "Tap the 1 pm cells for sunny blacktop and shaded blacktop, then tap the difference on the answer strip: 14, 18, or 20.",
            responseMode: "pointing",
            supports: ["table cells are tap targets", "three-number answer strip"],
          },
        },
      },
    },
    {
      id: "sci-68-indep-02",
      title: "Find the reading that breaks the pattern",
      skillId: "aivo.science.7.find-patterns-and-error",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Scan the trial table on your own. If nothing went wrong, the three trials in each row should land close together. Tap the ONE reading that breaks its row's pattern.",
      difficulty: "core",
      assetRefs: ["img-trial-table"],
      choices: [
        { id: "outlier", label: "200 g dark sand, Trial 3: 9.9 °C", correct: true },
        { id: "low-but-close", label: "100 g dark sand, Trial 2: 11.6 °C", correct: false },
        { id: "light-high", label: "100 g light sand, Trial 3: 7.4 °C", correct: false },
        { id: "heavy-first", label: "200 g dark sand, Trial 1: 6.2 °C", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One number does not fit its row. Point to it.",
            responseMode: "pointing",
            supports: ["one row highlighted at a time", "table cells are tap targets"],
          },
          NON_VERBAL: {
            prompt:
              "Each row's three trials appear as dots on a short number line. Tap the dot that sits far away from the other two in its row.",
            responseMode: "pointing",
            supports: ["dot-plot view of each row", "dots are large tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: line up three identical sealed 500 mL water bottles filled to the same level, then place a fourth bottle filled only halfway among them. Model running your hand along the bottle tops. Invite the learner to find the one that is different, and observe touching, lifting, pushing aside, or a steady look toward the half-filled bottle.",
            responseMode: "manipulation",
            supports: ["sealed same-size bottles with one clear odd one out", "model-then-invite routine"],
          },
        },
      },
    },
    {
      id: "sci-68-indep-03",
      title: "Predict the 400 g tray",
      skillId: "ngss.MS-PS3-4.g6",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Use the trial data, setting aside the questionable 9.9 reading: 100 g of dark sand rose about 12 °C and 200 g rose about 6 °C under the same lamp for 10 minutes. Suppose the Green Team filled the same tray with 400 g of the same sand. Assuming the lamp's energy spreads evenly through all the sand and little of it escapes, what rise does the same-energy-shared model predict — and what would a real 400 g run tell the team?",
      difficulty: "stretch",
      assetRefs: ["img-trial-table"],
      choices: [
        { id: "three", label: "A predicted rise of about 3 °C (the same energy shared by four times the sand); a real 400 g run would test whether those assumptions hold for deeper sand", correct: true },
        { id: "more-mass-hotter", label: "About 24 °C — more sand soaks up more energy, so it gets hotter", correct: false },
        { id: "mass-irrelevant", label: "About 12 °C — the lamp is the same, so the amount of sand doesn't matter", correct: false },
        { id: "none", label: "About 0 °C — that much sand is too much to warm at all", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sci-68-indep-04",
      title: "Read between the points",
      skillId: "aivo.science.8.read-relationships-from-graphs",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Nobody took a reading at 5 minutes. Use the 200 g line on the graph to estimate the 200 g sand's temperature at 5 minutes.",
      difficulty: "core",
      assetRefs: ["img-warming-graph"],
      choices: [
        { id: "twenty-five", label: "About 25 °C", correct: true },
        { id: "other-line", label: "About 28 °C", correct: false },
        { id: "end-of-other", label: "About 34 °C", correct: false },
        { id: "start", label: "About 22 °C", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag the time slider to 5 minutes; a dashed line rises until it meets the 200 g line. Tap the temperature where they meet: 22, 25, or 28.",
            responseMode: "selection",
            supports: ["draggable time slider with guide line", "three large answer buttons"],
          },
        },
      },
    },
    {
      id: "sci-68-indep-05",
      title: "Are three trials enough?",
      skillId: "aivo.science.7.justify-trials-and-controls",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "In the 100 g dark-sand row, the three trials range from 11.6 to 12.4 °C — a spread of 0.8 degrees. The difference between the 100 g and 200 g trays (with the questionable trial set aside) is about 6 degrees. Rosa says three trials aren't enough and the team should run twenty. Which response is best justified by the data?",
      difficulty: "stretch",
      assetRefs: ["img-trial-table"],
      choices: [
        {
          id: "enough-redo-one",
          label: "Three is enough here: the 6-degree difference is more than seven times the 0.8-degree spread, so more repeats won't flip the conclusion — but the questionable 200 g trial should be redone",
          correct: true,
        },
        { id: "always-more", label: "Run twenty, because more trials is always the scientific way", correct: false },
        { id: "one-enough", label: "One trial is enough, because the first trial already showed the answer", correct: false },
        { id: "never-enough", label: "No number of trials is enough, because the trials never match exactly", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "sci-68-form-01",
      title: "Check: less warming, less energy?",
      skillId: "ngss.MS-PS3-4.g6",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check your understanding. After 10 minutes under the same lamp, the 100 g tray reached 34.0 °C but the 200 g tray reached only 28.2 °C. Did the 200 g tray absorb LESS energy from the lamp?",
      difficulty: "core",
      assetRefs: ["img-warming-graph"],
      choices: [
        {
          id: "shared",
          label: "No — the same-size trays caught about the same lamp energy, but in the 200 g tray it was shared by twice as many particles, so each sped up less",
          correct: true,
        },
        { id: "lower-means-less", label: "Yes — a lower temperature always means less energy was absorbed", correct: false },
        { id: "blocked", label: "Yes — the extra sand blocked the lamp's light from reaching the tray", correct: false },
        { id: "twice-energy", label: "No — the 200 g tray absorbed twice as much energy, and that is why it rose less", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Same lamp, same time, same tray size. Did the bigger pile of sand get less energy? Tap a card: 'No — same energy, more sand sharing it' or 'Yes — less energy got in'.",
            responseMode: "selection",
            supports: ["lamp and trays pictured side by side", "two cards tied to the answer choices"],
          },
          NON_VERBAL: {
            prompt:
              "Two energy meters show the lamp energy each tray caught. Tap the true card: 'same energy, shared by more sand' or 'less energy reached the big tray'.",
            responseMode: "selection",
            supports: ["animated energy meters", "two large answer cards"],
          },
        },
      },
    },
    {
      id: "sci-68-form-02",
      title: "Check: what went wrong in trial 3?",
      skillId: "aivo.science.7.find-patterns-and-error",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The 200 g row reads 6.2, 5.8 and 9.9 °C. Which possible error could explain the 9.9 reading — and what would keeping it do to the team's conclusion?",
      difficulty: "stretch",
      assetRefs: ["img-trial-table", "img-lab-setup"],
      choices: [
        {
          id: "closer-lamp",
          label: "The lamp may have slipped closer to the sand (or the probe touched the hot surface), adding energy; keeping 9.9 raises the 200 g mean from 6.0 to 7.3 °C and makes the mass effect look smaller than it is",
          correct: true,
        },
        {
          id: "heavier-probe",
          label: "The extra sand made the probe heavier, so 9.9 is accurate and the 7.3 °C mean is the true result",
          correct: false,
        },
        {
          id: "flip",
          label: "The 9.9 shows that bigger trays warm faster, so the team should flip its conclusion",
          correct: false,
        },
        {
          id: "farther-lamp",
          label: "The lamp may have slipped farther from the sand; keeping 9.9 changes nothing about the conclusion",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Three picture cards show what might have gone wrong in trial 3: the lamp slipped closer to the sand, the lamp slipped farther away, or the timer was stopped early. Tap the card that could explain a rise BIGGER than the other two trials. Then tap what keeping the 9.9 does to the 200 g average: 'raises it' or 'lowers it'.",
            responseMode: "selection",
            supports: ["three picture-cause cards", "two-card bias-direction follow-up"],
          },
        },
      },
    },
    {
      id: "sci-68-form-03",
      title: "Check: estimate the 5-minute reading",
      skillId: "aivo.science.8.read-relationships-from-graphs",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Use the solid 100 g line on the graph. Nobody measured at 5 minutes. Say your estimate of the 100 g sand's temperature at 5 minutes, to the nearest half degree Celsius.",
      expectedAnswer: "28|twenty-eight|27.5|28.5",
      difficulty: "core",
      assetRefs: ["img-warming-graph"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Solid line. 5 minutes. Say the temperature number.",
            responseMode: "single_word",
            supports: ["5-minute gridline highlighted", "number answer accepted"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "sci-68-reteach-01",
      title: "Reteach: one cooler, more players",
      skillId: "ngss.MS-PS3-4.g6",
      type: "narration",
      phase: "reteach",
      prompt:
        "If the 200 g tray still seems like it 'got less energy,' try a team picture. A coach delivers one cooler of 24 sports drinks to a squad. If the squad has 12 players, each gets 2 more drinks; if it has 24 players, each gets 1 more. The delivery was the same size — more players shared it. The delivery is like the energy TRANSFERRED from the lamp: about the same for both same-size trays. Temperature is like drinks per player: the average energy of motion per particle. Twice the sand means twice as many particles sharing the same delivered energy, so the temperature rises about half as much: about 12 °C for 100 g, about 6 °C for 200 g. One more distinction: a tray's TOTAL thermal energy counts the energy of every particle it holds, so the bigger tray, with twice as many particles, can hold more total thermal energy even while its temperature is lower.",
      difficulty: "intro",
      assetRefs: ["img-lab-setup"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Same energy. More sand shares it. Each bit gets less. Which tray warms less — say 'big' or 'small'.",
            responseMode: "single_word",
            supports: ["cooler-and-players picture beside the trays", "one-word answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "Watch 24 energy tokens drop into a tray of 12 particles and a tray of 24 particles, with captions. Tap the tray where each particle got fewer tokens.",
            responseMode: "pointing",
            supports: ["captioned token-sharing animation", "trays are large tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: check a pitcher of warm water with a thermometer (no warmer than 40 °C). Pour one measuring cup of it into a small bowl of cool water and one measuring cup into a large tub of cool water. With the learner's okay, guide a hand into each. Say 'warmer' at the small bowl. Then ask for 'warmer' and observe which container the learner keeps a hand in, returns to, or looks toward.",
            responseMode: "manipulation",
            supports: ["thermometer-checked warm water, 40 °C maximum", "same-cup pour into small and large containers"],
          },
        },
      },
    },
    {
      id: "sci-68-reteach-02",
      title: "Reteach: three moves to read between points",
      skillId: "aivo.science.8.read-relationships-from-graphs",
      type: "narration",
      phase: "reteach",
      prompt:
        "Missed the 5-minute estimate? Read between points in three moves. Move 1: put a finger on 5 on the time axis — halfway between the 4 and 6 tick marks. Move 2: slide straight up until you meet the solid 100 g line, between its points at 26.7 °C (4 min) and 29.3 °C (6 min). Move 3: slide straight left to the temperature axis. Halfway between 26.7 and 29.3 is 28.0, so the estimate is about 28 °C. A common slip is reading the wrong line — the dashed 200 g line at 5 minutes is near 25 °C. This in-between reading works because the points follow a nearly straight line; if they curved, you would follow the curve instead.",
      difficulty: "intro",
      assetRefs: ["img-warming-graph"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger on 5. Up to the solid line. Left to the numbers. Say the number you land on.",
            responseMode: "single_word",
            supports: ["each move animated in turn", "number answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "Follow the glowing arrows — up from 5 minutes to the solid line, then left to the temperature axis. Tap the temperature where the arrow lands.",
            responseMode: "pointing",
            supports: ["animated guide arrows", "axis values are tap targets"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "sci-68-trans-01",
      title: "Keep the cross-country water cold",
      skillId: "ngss.MS-PS3-3.g6",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New problem, same science. At meets, the cross-country team leaves metal bottles of cold water (4 °C) on sunny bleachers, and by the last race the water is warm. Remember the two ways energy reached the sand in the lab: radiation from the lamp, absorbed by the surface, and conduction from a warmer thing touching a cooler one. Trapped air is an insulator that slows conduction; shiny surfaces reflect radiation. The Green Team tested four bottle wraps for 60 minutes in the sun, three bottles each. Use the chart, including the whiskers that show each wrap's range: which wrap works best, and why?",
      difficulty: "stretch",
      assetRefs: ["img-bottle-wrap"],
      choices: [
        {
          id: "foam-foil",
          label: "Foam + foil, by a small but consistent margin over foam alone (its whole range, 5.7 to 6.3 °C, sits below foam's 6.6 to 7.4 °C): the foam's trapped air slows conduction and the shiny foil reflects sunlight",
          correct: true,
        },
        {
          id: "cold-escapes",
          label: "Cotton sock: it is the thickest wrap, so it stops the cold from escaping",
          correct: false,
        },
        {
          id: "bare-metal",
          label: "No wrap: bare metal lets the cold flow out and cool the air around the bottle",
          correct: false,
        },
        {
          id: "misread-bar",
          label: "Foam sleeve alone: it kept the water coldest, at 7 °C",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Shortest bar = coldest water. Tap the winning wrap's card: no wrap, cotton sock, foam sleeve, or foam + foil.",
            responseMode: "selection",
            supports: ["four wrap cards matching the chart labels, read aloud on touch", "'shorter bar = colder water' caption"],
          },
          NON_VERBAL: {
            prompt: "Tap the shortest bar on the chart — the wrap that kept the water coldest.",
            responseMode: "pointing",
            supports: ["bars are large tap targets", "'shorter bar = colder water' caption"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on a warm day, take two cans of water from the fridge, slide one into a foam can sleeve, leave the other bare, and set both in the sun for 20 minutes. Check both cans with the infrared thermometer (they should read well under 40 °C). Remove the sleeve so both cans feel the same in the hand, then offer each can in turn. Observe which can the learner holds longer, presses to their arm, or picks when you offer 'the cold one.'",
            responseMode: "manipulation",
            supports: ["real cans with and without a foam sleeve", "sleeve removed before offering so only temperature differs"],
          },
        },
      },
    },
    {
      id: "sci-68-trans-02",
      title: "Design a cool bench station",
      skillId: "ngss.MS-PS3-3.g6",
      type: "draw",
      phase: "transfer",
      prompt:
        "Design a station that keeps the league's water bottles and bags cool on the courtside bench. Draw (1) the sun and arrows showing how thermal energy would reach the bench and bottles, (2) your design and how each part blocks or slows an arrow — by shading, reflecting, or insulating — using the bottle-wrap results as clues for materials, and (3) one test you would run with the infrared thermometer to show it works, including what you would keep the same. Safety for your test: never point the thermometer's aiming laser at anyone's eyes, and check hot surfaces with the thermometer, never with your hands.",
      difficulty: "stretch",
      assetRefs: ["img-bottle-wrap"],
      rubric: {
        criteria: [
          {
            id: "energy-pathways",
            description: "Models how thermal energy reaches the bench (sunlight absorbed, warm air or hot surfaces conducting)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No energy arrows, or arrows show 'cold' moving instead of thermal energy." },
              { score: 2, label: "Developing", descriptor: "Shows sunlight reaching the bench but no second pathway, or arrows are unlabeled." },
              { score: 3, label: "Secure", descriptor: "Shows and labels at least two pathways (e.g. absorbed sunlight and conduction from hot air or surfaces)." },
            ],
          },
          {
            id: "design-reasoning",
            description: "Explains how each design feature reduces thermal-energy transfer, citing the bottle-wrap data",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Design features are drawn with no stated reason, or the reason is incorrect." },
              { score: 2, label: "Developing", descriptor: "Gives a correct reason for one feature (shade, reflect, or insulate) without using the data." },
              { score: 3, label: "Secure", descriptor: "Gives correct reasons for two or more features and cites a bottle-wrap result (e.g. foam + foil kept water at 6 °C vs. 15 °C bare)." },
            ],
          },
          {
            id: "test-plan",
            description: "Plans a fair infrared-thermometer test of the design",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No test, or a test with nothing measured." },
              { score: 2, label: "Developing", descriptor: "Names what to measure but compares with nothing or keeps nothing the same." },
              { score: 3, label: "Secure", descriptor: "Compares the station with an unshaded bench, measures temperature at the same time of day, and names at least one controlled variable." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build the design by dragging tiles onto the courtside bench scene — shade sail, foil cover, foam cooler — then drag yellow energy arrows and drop a 'blocked' stamp on each arrow a tile stops.",
            responseMode: "manipulation",
            supports: ["design-tile palette replaces freehand drawing", "snap-on energy arrows and blocked stamps"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set two identical large dark ceramic tiles in a spot with partial sun (a window ledge in indirect light works). Together with the learner — hand-under-hand if they welcome it — prop a real umbrella or drape a towel over a frame above one tile. After 10 minutes, measure both tiles with the infrared thermometer (aimed down at the tile, away from faces) and offer a tile only if it reads 40 °C or less; if it is hotter, move it into shade, let it cool, and re-check. Then offer them. Observe how the learner places or adjusts the cover and whether they choose or stay with the shaded, cooler tile.",
            responseMode: "manipulation",
            supports: ["real umbrella or towel shade built together", "infrared reading of 40 °C or less before offering tiles"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "sci-68-summ-01",
      title: "Which model explains more?",
      skillId: "aivo.science.8.compare-competing-models",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "End-of-unit evidence. Look at ALL of the table, across the whole day. Jae's model says the court is hot because asphalt is a hot material. Priya's model says surfaces warm by absorbing sunlight, and darker surfaces absorb more. Careful: the white court line is a layer of paint on top of the asphalt — a different material at the surface. Which conclusion is best supported by the evidence? After you choose, say in one sentence which readings decided it.",
      difficulty: "stretch",
      assetRefs: ["img-surface-temps"],
      choices: [
        {
          id: "priya-all",
          label: "Priya's: the same asphalt read 52 °C in sun but 34 °C in shade at 1 p.m., and the sunny asphalt warmed 20 degrees from 9 a.m. to 1 p.m. while the air warmed only 7 — the same material changed with the sunlight it absorbed",
          correct: true,
        },
        {
          id: "jae-one-point",
          label: "Jae's: the sunny blacktop was the hottest surface, just as an asphalt model predicts",
          correct: false,
        },
        {
          id: "tie",
          label: "Both equally: each model predicts the sunny court is hotter than the grass",
          correct: false,
        },
        {
          id: "white-line-proof",
          label: "Priya's: the white line is the same material as the asphalt, so its 38 °C alone proves color is all that matters",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "separating-evidence",
            description: "Identifies the evidence that separates the two models (the same asphalt under different sunlight)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses a model by evidence both models explain equally, or by preference." },
              { score: 2, label: "Developing", descriptor: "Chooses Priya's model citing one same-material comparison (sun vs. shade, or 9 a.m. vs. 1 p.m.), or leans on the white line as if it were the same material." },
              { score: 3, label: "Secure", descriptor: "Chooses Priya's model citing both same-asphalt comparisons, and treats the white line only as supporting evidence because paint is a different material." },
            ],
          },
          {
            id: "data-precision",
            description: "Names the deciding readings accurately (the one-sentence follow-up the prompt asks for, or the readings dragged into the 'decides it' tray)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cites no numbers, or misreads rows or times." },
              { score: 2, label: "Developing", descriptor: "Cites one or two correct values without comparing them." },
              { score: 3, label: "Secure", descriptor: "Cites correct values and states a difference (e.g. the shaded asphalt is 18 degrees cooler than sunny asphalt at 1 p.m.)." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Four reading cards: sunny court 9 am 32, sunny court 1 pm 52, shaded court 1 pm 34, white painted line 1 pm 38. Drag into the 'decides it' tray only the cards that compare the SAME asphalt under different sunlight, then tap the model those cards support.",
            responseMode: "manipulation",
            supports: ["reading cards show surface pictures and values", "model banners with picture icons (asphalt block vs. sun rays)"],
          },
        },
      },
    },
    {
      id: "sci-68-summ-02",
      title: "Match the change to the warming",
      skillId: "ngss.MS-PS3-4.g6",
      type: "match",
      phase: "summative",
      prompt:
        "Final check on energy and matter. Start from the 100 g dark-sand test, which rose about 12 °C in 10 minutes. Each change below is made to that test, with everything else kept the same. Use the trial table — setting aside the questionable 9.9 trial, so 200 g rose about 6 °C — and, for the change nobody has tested yet, the same-energy-shared model's prediction (assuming the energy spreads evenly through the sand and little escapes). Match each change to its most likely temperature rise.",
      difficulty: "stretch",
      assetRefs: ["img-trial-table"],
      choices: [
        { id: "double-mass", label: "Use 200 g of the same dark sand", value: "a rise of about 6 °C" },
        { id: "triple-mass", label: "Use 300 g of the same dark sand", value: "a predicted rise of about 4 °C" },
        { id: "light-sand", label: "Use 100 g of light-colored sand", value: "a rise of about 7 °C" },
        { id: "repeat", label: "Repeat the test exactly as before", value: "a rise of about 12 °C" },
      ],
      rubric: {
        criteria: [
          {
            id: "mass-relationship",
            description: "Uses the measured mass result and the same-energy-shared model's prediction (more sand, proportionally smaller rise) for the same energy input",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Matches more sand to a bigger rise, or treats mass as irrelevant." },
              { score: 2, label: "Developing", descriptor: "Matches more sand to a smaller rise but mixes up the 200 g and 300 g amounts." },
              { score: 3, label: "Secure", descriptor: "Matches 200 g to about 6 °C and 300 g to about 4 °C." },
            ],
          },
          {
            id: "energy-input",
            description: "Distinguishes a change in energy absorbed (sand color) from a change in mass, and recognizes a repeat should reproduce the result",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Matches neither the light-sand nor the repeat change correctly." },
              { score: 2, label: "Developing", descriptor: "Matches one of the two correctly." },
              { score: 3, label: "Secure", descriptor: "Matches both correctly on the first attempt." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each change card — 200 g, 300 g, light sand, same again — onto the thermometer showing its rise: 4, 6, 7, or 12 °C.",
            responseMode: "manipulation",
            supports: ["picture change cards", "four labeled thermometer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set a small (250 mL) and a large (1 L) sealed bottle of cool water, plus one dark and one white large ceramic tile, on a window ledge in indirect light for 20 minutes. Before any touch, measure everything with the infrared thermometer (aimed away from faces) and offer an item only if it reads 40 °C or less; if it is hotter, move it into shade, let it cool, and re-check. Present the bottles as a pair, then the tiles as a pair, each time asking for 'warmer.' Observe and record whether the learner chooses the small bottle and the dark tile, by touch, reach, or a steady look.",
            responseMode: "manipulation",
            supports: ["two warmer/cooler pairs presented one pair at a time", "choice recorded as touch, reach, or eye gaze"],
          },
        },
      },
    },
    {
      id: "sci-68-summ-03",
      title: "Make the case for the shade sail",
      skillId: "aivo.science.7.argue-with-counterargument",
      type: "voice",
      phase: "summative",
      prompt:
        "Final argument. The principal can fund ONE summer project: a shade sail over the basketball court or new paint for the hallway lockers. Make the case for the shade sail in about a minute. Include your claim, at least TWO pieces of evidence from this unit with their numbers, how the science explains them, and a reply to this counterargument: 'The league can just move practice indoors on hot days.'",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-surface-temps"],
      rubric: {
        criteria: [
          {
            id: "claim-evidence",
            description: "States a clear claim supported by at least two accurate pieces of unit evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "States a claim with no evidence, or with incorrect numbers." },
              { score: 2, label: "Developing", descriptor: "States a claim with one accurate piece of evidence." },
              { score: 3, label: "Secure", descriptor: "States a claim with two or more accurate pieces (e.g. shaded 34 °C vs. sunny 52 °C at 1 p.m.; sunny court 21 degrees above the air)." },
            ],
          },
          {
            id: "reasoning",
            description: "Connects the evidence to the science: shade reduces absorbed sunlight, so the surface warms less",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no reasoning, or reasoning that conflicts with the evidence (e.g. shade adds cold)." },
              { score: 2, label: "Developing", descriptor: "Says shade keeps it cooler without explaining absorbed energy." },
              { score: 3, label: "Secure", descriptor: "Explains that blocking sunlight cuts the energy the asphalt absorbs, so its temperature rises less." },
            ],
          },
          {
            id: "counterargument",
            description: "Answers the 'move indoors' counterargument with a reason or evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Ignores the counterargument or only says it is wrong." },
              { score: 2, label: "Developing", descriptor: "Responds with a reason that is not tied to evidence." },
              { score: 3, label: "Secure", descriptor: "Acknowledges the point and rebuts it with evidence or a concrete cost (e.g. the court is used at recess and by the community, and shade made the same asphalt 18 degrees cooler)." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Build the argument with cards: tap the claim card, then two evidence cards with numbers, then the 'because' science card, then the card that answers 'just move indoors.'",
            responseMode: "selection",
            supports: ["claim, evidence, because, and reply cards read aloud on touch", "opinion and wrong-science cards mixed in as distractors"],
          },
          NON_VERBAL: {
            prompt:
              "Drag cards into the argument frame: CLAIM, EVIDENCE 1, EVIDENCE 2, BECAUSE (the science), and ANSWER TO THE OTHER SIDE. Cards that are only opinions or wrong science go in the discard tray.",
            responseMode: "manipulation",
            supports: ["five-slot argument frame", "evidence cards show their table values"],
          },
        },
      },
    },
  ],
};

export const science68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "aivo.science.6.refine-to-measurable",
    "aivo.science.6.compute-from-data",
    "ngss.MS-PS3-4.g6",
    "ngss.MS-PS3-3.g6",
    "aivo.science.7.justify-trials-and-controls",
    "aivo.science.7.find-patterns-and-error",
    "aivo.science.7.argue-with-counterargument",
    "aivo.science.8.read-relationships-from-graphs",
    "aivo.science.8.compare-competing-models",
    "MS-PS3-4",
    "MS-PS3-3",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for spark (science) (K12-4 Wave 4), replacing the fail-closed 'still being checked' state for grades 6, 7 and 8. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. Content: one 24-activity thermal-energy investigation ('The Hot Lot' — why a school's blacktop court overheats) that moves from a measurable question through a lamp-and-sand lab model, rate and difference calculations, graph interpolation, outlier and trial-count reasoning, competing models, a bottle-wrap design transfer, and an evidence-based argument with counterargument, with lab safety, five-level adaptations, and five checksum-verified data SVGs.",
});
