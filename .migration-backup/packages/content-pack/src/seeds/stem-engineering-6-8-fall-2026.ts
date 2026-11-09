/**
 * STEM Engineering, Grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `k12w2-engineering-k-8` (grade 6-8 skills). The whole unit is ONE design
 * challenge: the Eastside Community Garden board asks the Lincoln Middle
 * School Makers Club for a battery-powered path marker light that turns
 * on at dusk, can be seen from the gate, and is safe and fair to everyone
 * the light affects. The arc follows the middle-school design cycle:
 *
 *   1. Define — turn community concerns into testable criteria and
 *      constraints (ngss.MS-ETS1-1.impact-limits, g6).
 *   2. Work safely — spot bench hazards and know who to get
 *      (aivo.engineering.6.spot-electrical-hazards, g6).
 *   3. Generate & evaluate — screen out rule-breaking designs, then score
 *      the rest in a weighted decision matrix
 *      (ngss.MS-ETS1-2.constraint-screen, g6).
 *   4. Build the circuit — size the LED's protective resistor
 *      (aivo.engineering.8.size-led-resistor, g8), read it with a
 *      multimeter without making an unintended current path
 *      (aivo.engineering.6.use-multimeter, g6), and predict what adding a
 *      second LED branch does (aivo.engineering.6.predict-bulb-brightness, g6).
 *   5. Test & iterate — control current with a slider
 *      (aivo.engineering.7.dim-with-resistance, g7), use an adjustable
 *      model's data to choose a setting (ngss.MS-ETS1-4.data-model, g6),
 *      and set the light sensor's trigger from field readings
 *      (aivo.engineering.8.build-sensor-circuit, g8).
 *
 * Summative evidence: a screened, weighted decision (MS-ETS1-2), an LED
 * current check from a meter reading, a slider setting for a 5 mA
 * late-night mode (g7), and a circuit drawing with both meters placed.
 * Rubrics on choice items score only the option chosen and attempts.
 *
 * Circuit numbers are consistent throughout: 4.5 V pack (3 × AA), amber LED
 * with a 2.0 V forward drop and a 20 mA maximum, 150 Ω protective resistor
 * (minimum 125 Ω) → 2.5 V across the resistor and ≈16.7 mA. Only low-voltage
 * battery circuits are built; wall power appears only as a hazard to report.
 *
 * Levels: STANDARD and SUPPORTED learners work the full numeric design
 * cycle (SUPPORTED with chunked steps and fewer choices); LOW_VERBAL
 * learners answer with one number or word; NON_VERBAL learners tap, drag
 * and point on the brief, matrix, circuit and data cards; PRE_SYMBOLIC
 * learners work with a facilitator and real, age-respectful, choke-safe
 * equipment (sealed battery path lights, a dusk-sensor puck light, a
 * dimmable lantern, a large-format snap circuit, a physical HELP card),
 * with the observable evidence named in every script.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const BRIEF_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 180'><rect x='1' y='1' width='318' height='178' fill='#f7f9fc' stroke='#9aa7b8'/><text x='160' y='17' font-size='11' font-weight='bold' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>DESIGN BRIEF: Eastside Garden Path Marker</text><text x='160' y='30' font-size='8' text-anchor='middle' fill='#444' font-family='sans-serif'>Battery light that turns on at dusk · Lincoln MS Makers Club</text><rect x='8' y='40' width='148' height='96' fill='#e9f6ec' stroke='#1f9d55'/><text x='82' y='53' font-size='8.5' font-weight='bold' text-anchor='middle' fill='#17703d' font-family='sans-serif'>CRITERIA (score 1-5 x weight)</text><text x='14' y='72' font-size='8' fill='#222' font-family='sans-serif'>Seen from the gate, 10 m (x3)</text><text x='14' y='92' font-size='8' fill='#222' font-family='sans-serif'>Battery life (x2)</text><text x='14' y='112' font-size='8' fill='#222' font-family='sans-serif'>Easy for the club to build (x1)</text><rect x='164' y='40' width='148' height='96' fill='#fdeeee' stroke='#c0392b'/><text x='238' y='53' font-size='8.5' font-weight='bold' text-anchor='middle' fill='#a0291d' font-family='sans-serif'>CONSTRAINTS (pass / fail)</text><text x='170' y='70' font-size='8' fill='#222' font-family='sans-serif'>C1 Cost $8 or less per marker</text><text x='170' y='86' font-size='8' fill='#222' font-family='sans-serif'>C2 4.5 V AA pack only, no wall power</text><text x='170' y='102' font-size='8' fill='#222' font-family='sans-serif'>C3 No exposed wires or contacts</text><text x='170' y='118' font-size='8' fill='#222' font-family='sans-serif'>C4 Shield: no light above level</text><rect x='8' y='144' width='304' height='28' fill='#fff7e0' stroke='#d4a017'/><text x='160' y='156' font-size='8' text-anchor='middle' fill='#5a4300' font-family='sans-serif'>Affected: night walkers, neighbors on Pine St,</text><text x='160' y='167' font-size='8' text-anchor='middle' fill='#5a4300' font-family='sans-serif'>kids who play at the garden, night insects</text></svg>`;

const MATRIX_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 150'><rect x='1' y='1' width='318' height='148' fill='#fff' stroke='#9aa7b8'/><text x='160' y='15' font-size='10' font-weight='bold' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>Decision matrix: four marker designs</text><rect x='6' y='22' width='308' height='20' fill='#dde7f3'/><text x='10' y='35' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Design</text><text x='74' y='35' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Rules C1-C4</text><text x='172' y='35' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Seen x3</text><text x='218' y='35' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Battery x2</text><text x='272' y='35' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Build x1</text><text x='10' y='58' font-size='8' fill='#222' font-family='sans-serif'>Solar Stake</text><text x='74' y='58' font-size='8' fill='#c0392b' font-family='sans-serif'>FAIL C1 (costs $11)</text><text x='186' y='58' font-size='9' fill='#222' font-family='sans-serif'>5</text><text x='236' y='58' font-size='9' fill='#222' font-family='sans-serif'>5</text><text x='286' y='58' font-size='9' fill='#222' font-family='sans-serif'>3</text><text x='10' y='80' font-size='8' fill='#222' font-family='sans-serif'>Jar Lantern</text><text x='74' y='80' font-size='8' fill='#c0392b' font-family='sans-serif'>FAIL C4 (shines up)</text><text x='186' y='80' font-size='9' fill='#222' font-family='sans-serif'>5</text><text x='236' y='80' font-size='9' fill='#222' font-family='sans-serif'>3</text><text x='286' y='80' font-size='9' fill='#222' font-family='sans-serif'>5</text><text x='10' y='102' font-size='8' fill='#222' font-family='sans-serif'>Post Cap</text><text x='74' y='102' font-size='8' fill='#17703d' font-family='sans-serif'>PASS all ($6)</text><text x='186' y='102' font-size='9' fill='#222' font-family='sans-serif'>4</text><text x='236' y='102' font-size='9' fill='#222' font-family='sans-serif'>3</text><text x='286' y='102' font-size='9' fill='#222' font-family='sans-serif'>2</text><text x='10' y='124' font-size='8' fill='#222' font-family='sans-serif'>Rock Light</text><text x='74' y='124' font-size='8' fill='#17703d' font-family='sans-serif'>PASS all ($7)</text><text x='186' y='124' font-size='9' fill='#222' font-family='sans-serif'>3</text><text x='236' y='124' font-size='9' fill='#222' font-family='sans-serif'>4</text><text x='286' y='124' font-size='9' fill='#222' font-family='sans-serif'>4</text><text x='160' y='142' font-size='7.5' text-anchor='middle' fill='#555' font-family='sans-serif'>Scores: 1 = poor, 5 = excellent. Total = each score x its weight, added up.</text></svg>`;

const HAZARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 140'><rect x='1' y='1' width='328' height='138' fill='#f4f4f0' stroke='#999'/><rect x='5' y='6' width='104' height='128' fill='#fff' stroke='#bbb'/><circle cx='17' cy='18' r='8' fill='#1d3f61'/><text x='17' y='21' font-size='9' text-anchor='middle' fill='#fff' font-family='sans-serif'>1</text><rect x='22' y='48' width='68' height='34' rx='3' fill='#3a3a3a'/><rect x='28' y='43' width='10' height='5' fill='#c9a227'/><rect x='74' y='43' width='10' height='5' fill='#c9a227'/><text x='33' y='68' font-size='10' fill='#fff' font-family='sans-serif'>+</text><text x='76' y='68' font-size='10' fill='#fff' font-family='sans-serif'>-</text><path d='M33 43 q24 -22 46 0' stroke='#8d99a6' stroke-width='3' fill='none'/><path d='M48 26 q4 -4 0 -8 q-4 -4 0 -8' stroke='#e8710a' stroke-width='2' fill='none'/><path d='M62 26 q4 -4 0 -8 q-4 -4 0 -8' stroke='#e8710a' stroke-width='2' fill='none'/><text x='57' y='104' font-size='7.5' text-anchor='middle' fill='#222' font-family='sans-serif'>Paper clip across</text><text x='57' y='115' font-size='7.5' text-anchor='middle' fill='#222' font-family='sans-serif'>the pack's + and -</text><rect x='113' y='6' width='104' height='128' fill='#fff' stroke='#bbb'/><circle cx='125' cy='18' r='8' fill='#1d3f61'/><text x='125' y='21' font-size='9' text-anchor='middle' fill='#fff' font-family='sans-serif'>2</text><rect x='122' y='36' width='24' height='38' rx='3' fill='#e6e6e6' stroke='#888'/><rect x='128' y='46' width='12' height='9' fill='#555'/><path d='M140 52 q30 2 30 22 q0 14 22 14' stroke='#222' stroke-width='3' fill='none'/><rect x='161' y='64' width='12' height='7' fill='#e8710a'/><rect x='190' y='80' width='22' height='14' rx='3' fill='#2a7de1'/><text x='165' y='104' font-size='7.5' text-anchor='middle' fill='#222' font-family='sans-serif'>Plugged-in glue gun,</text><text x='165' y='115' font-size='7.5' text-anchor='middle' fill='#222' font-family='sans-serif'>bare wire on cord</text><rect x='221' y='6' width='104' height='128' fill='#fff' stroke='#bbb'/><circle cx='233' cy='18' r='8' fill='#1d3f61'/><text x='233' y='21' font-size='9' text-anchor='middle' fill='#fff' font-family='sans-serif'>3</text><rect x='240' y='34' width='76' height='30' fill='#f2efe6' stroke='#888'/><rect x='252' y='44' width='18' height='8' fill='#d9b38c' stroke='#6b4c1a'/><circle cx='292' cy='48' r='5' fill='#f2a33a'/><rect x='246' y='72' width='52' height='20' rx='3' fill='#3a3a3a'/><text x='272' y='86' font-size='8' text-anchor='middle' fill='#fff' font-family='sans-serif'>OFF</text><text x='273' y='104' font-size='7.5' text-anchor='middle' fill='#222' font-family='sans-serif'>Pack switched OFF</text><text x='273' y='115' font-size='7.5' text-anchor='middle' fill='#222' font-family='sans-serif'>while rewiring</text></svg>`;

const CIRCUIT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 160'><rect x='1' y='1' width='298' height='158' fill='#fff' stroke='#9aa7b8'/><polyline points='40,72 40,30 110,30' fill='none' stroke='#222' stroke-width='2'/><rect x='110' y='22' width='60' height='16' fill='#d9b38c' stroke='#6b4c1a'/><text x='140' y='16' font-size='9' text-anchor='middle' fill='#222' font-family='sans-serif'>resistor 150 ohm</text><polyline points='170,30 260,30 260,70' fill='none' stroke='#222' stroke-width='2'/><polygon points='250,70 270,70 260,88' fill='#f2a33a' stroke='#222'/><line x1='250' y1='88' x2='270' y2='88' stroke='#222' stroke-width='2'/><text x='245' y='76' font-size='8' text-anchor='end' fill='#222' font-family='sans-serif'>amber LED</text><text x='245' y='87' font-size='8' text-anchor='end' fill='#222' font-family='sans-serif'>drop 2.0 V, max 20 mA</text><polyline points='260,88 260,130 40,130 40,84' fill='none' stroke='#222' stroke-width='2'/><line x1='28' y1='72' x2='52' y2='72' stroke='#222' stroke-width='3'/><line x1='34' y1='84' x2='46' y2='84' stroke='#222' stroke-width='3'/><text x='56' y='70' font-size='9' fill='#222' font-family='sans-serif'>+</text><text x='56' y='90' font-size='9' fill='#222' font-family='sans-serif'>4.5 V pack</text><circle cx='75' cy='30' r='4' fill='#2a7de1'/><text x='75' y='48' font-size='10' font-weight='bold' text-anchor='middle' fill='#2a7de1' font-family='sans-serif'>A</text><circle cx='215' cy='30' r='4' fill='#2a7de1'/><text x='215' y='48' font-size='10' font-weight='bold' text-anchor='middle' fill='#2a7de1' font-family='sans-serif'>B</text><circle cx='150' cy='130' r='4' fill='#2a7de1'/><text x='150' y='148' font-size='10' font-weight='bold' text-anchor='middle' fill='#2a7de1' font-family='sans-serif'>C</text></svg>`;

const BRANCH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 160'><rect x='1' y='1' width='298' height='158' fill='#fff' stroke='#9aa7b8'/><polyline points='40,72 40,25 240,25 240,35' fill='none' stroke='#222' stroke-width='2'/><polyline points='40,84 40,140 240,140 240,118' fill='none' stroke='#222' stroke-width='2'/><line x1='28' y1='72' x2='52' y2='72' stroke='#222' stroke-width='3'/><line x1='34' y1='84' x2='46' y2='84' stroke='#222' stroke-width='3'/><text x='22' y='100' font-size='8' fill='#222' font-family='sans-serif'>4.5 V</text><line x1='150' y1='25' x2='150' y2='40' stroke='#222' stroke-width='2'/><rect x='143' y='40' width='14' height='28' fill='#d9b38c' stroke='#6b4c1a'/><text x='138' y='58' font-size='8' text-anchor='end' fill='#222' font-family='sans-serif'>150 ohm</text><line x1='150' y1='68' x2='150' y2='88' stroke='#222' stroke-width='2'/><polygon points='141,88 159,88 150,104' fill='#f2a33a' stroke='#222'/><line x1='141' y1='104' x2='159' y2='104' stroke='#222' stroke-width='2'/><text x='164' y='100' font-size='8' fill='#222' font-family='sans-serif'>LED 1</text><line x1='150' y1='104' x2='150' y2='140' stroke='#222' stroke-width='2'/><line x1='240' y1='35' x2='254' y2='50' stroke='#222' stroke-width='2'/><circle cx='240' cy='52' r='2.5' fill='#222'/><text x='258' y='42' font-size='8' fill='#c0392b' font-family='sans-serif'>S2 open</text><line x1='240' y1='52' x2='240' y2='60' stroke='#222' stroke-width='2'/><rect x='233' y='60' width='14' height='24' fill='#d9b38c' stroke='#6b4c1a'/><text x='252' y='76' font-size='8' fill='#222' font-family='sans-serif'>150 ohm</text><line x1='240' y1='84' x2='240' y2='98' stroke='#222' stroke-width='2'/><polygon points='231,98 249,98 240,114' fill='#f2a33a' stroke='#222'/><line x1='231' y1='114' x2='249' y2='114' stroke='#222' stroke-width='2'/><text x='252' y='110' font-size='8' fill='#222' font-family='sans-serif'>LED 2</text><line x1='240' y1='114' x2='240' y2='118' stroke='#222' stroke-width='2'/><rect x='62' y='88' width='40' height='14' fill='#222'/><rect x='102' y='90' width='8' height='10' fill='#e8f4fd' stroke='#2a7de1'/><text x='82' y='98' font-size='7' text-anchor='middle' fill='#fff' font-family='sans-serif'>sensor</text><text x='86' y='82' font-size='7' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>black tube aimed</text><text x='86' y='74' font-size='7' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>at LED 1 only</text><text x='86' y='116' font-size='8' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>reads 410 lux</text><text x='86' y='126' font-size='7' text-anchor='middle' fill='#555' font-family='sans-serif'>(S2 open)</text></svg>`;

const TEST_DATA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 150'><rect x='1' y='1' width='298' height='148' fill='#fff' stroke='#9aa7b8'/><text x='150' y='15' font-size='9.5' font-weight='bold' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>Adjustable model: fixed 150 ohm + 1000 ohm slider</text><text x='150' y='27' font-size='7.5' text-anchor='middle' fill='#555' font-family='sans-serif'>4.5 V pack, amber LED (2.0 V drop), tested on the garden path</text><rect x='8' y='33' width='284' height='18' fill='#dde7f3'/><text x='14' y='45' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Setting</text><text x='72' y='45' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Total R</text><text x='142' y='45' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>LED current</text><text x='222' y='45' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Seen from</text><text x='24' y='66' font-size='9' fill='#222' font-family='sans-serif'>A</text><text x='72' y='66' font-size='9' fill='#222' font-family='sans-serif'>150 ohm</text><text x='142' y='66' font-size='9' fill='#222' font-family='sans-serif'>16.7 mA</text><text x='222' y='66' font-size='9' fill='#222' font-family='sans-serif'>18 m</text><text x='24' y='84' font-size='9' fill='#222' font-family='sans-serif'>B</text><text x='72' y='84' font-size='9' fill='#222' font-family='sans-serif'>250 ohm</text><text x='142' y='84' font-size='9' fill='#222' font-family='sans-serif'>10.0 mA</text><text x='222' y='84' font-size='9' fill='#222' font-family='sans-serif'>13 m</text><text x='24' y='102' font-size='9' fill='#222' font-family='sans-serif'>C</text><text x='72' y='102' font-size='9' fill='#222' font-family='sans-serif'>500 ohm</text><text x='142' y='102' font-size='9' fill='#222' font-family='sans-serif'>5.0 mA</text><text x='222' y='102' font-size='9' fill='#222' font-family='sans-serif'>9 m</text><text x='24' y='120' font-size='9' fill='#222' font-family='sans-serif'>D</text><text x='72' y='120' font-size='9' fill='#222' font-family='sans-serif'>1000 ohm</text><text x='142' y='120' font-size='9' fill='#222' font-family='sans-serif'>2.5 mA</text><text x='222' y='120' font-size='9' fill='#222' font-family='sans-serif'>5 m</text><text x='150' y='140' font-size='8' text-anchor='middle' fill='#a0291d' font-family='sans-serif'>The garden gate is 10 m from the marker.</text></svg>`;

const SENSOR_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><rect x='1' y='1' width='298' height='118' fill='#fff' stroke='#9aa7b8'/><text x='150' y='15' font-size='9.5' font-weight='bold' text-anchor='middle' fill='#1d3f61' font-family='sans-serif'>Light-sensor readings on the garden path, Oct 14 (pm)</text><rect x='8' y='24' width='284' height='18' fill='#dde7f3'/><text x='12' y='36' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Time</text><text x='70' y='36' font-size='8' text-anchor='middle' fill='#222' font-family='sans-serif'>6:00</text><text x='103' y='36' font-size='8' text-anchor='middle' fill='#222' font-family='sans-serif'>6:10</text><text x='136' y='36' font-size='8' text-anchor='middle' fill='#222' font-family='sans-serif'>6:20</text><text x='169' y='36' font-size='8' text-anchor='middle' fill='#222' font-family='sans-serif'>6:30</text><text x='202' y='36' font-size='8' text-anchor='middle' fill='#222' font-family='sans-serif'>6:40</text><text x='235' y='36' font-size='8' text-anchor='middle' fill='#222' font-family='sans-serif'>6:50</text><text x='268' y='36' font-size='8' text-anchor='middle' fill='#222' font-family='sans-serif'>7:00</text><text x='12' y='58' font-size='8' font-weight='bold' fill='#222' font-family='sans-serif'>Lux</text><text x='70' y='58' font-size='9' text-anchor='middle' fill='#222' font-family='sans-serif'>820</text><text x='103' y='58' font-size='9' text-anchor='middle' fill='#222' font-family='sans-serif'>540</text><text x='136' y='58' font-size='9' text-anchor='middle' fill='#222' font-family='sans-serif'>310</text><text x='169' y='58' font-size='9' text-anchor='middle' fill='#222' font-family='sans-serif'>120</text><text x='202' y='58' font-size='9' font-weight='bold' text-anchor='middle' fill='#a0291d' font-family='sans-serif'>35</text><text x='235' y='58' font-size='9' text-anchor='middle' fill='#222' font-family='sans-serif'>8</text><text x='268' y='58' font-size='9' text-anchor='middle' fill='#222' font-family='sans-serif'>2</text><line x1='202' y1='64' x2='202' y2='80' stroke='#a0291d' stroke-width='2'/><polygon points='197,66 207,66 202,60' fill='#a0291d'/><text x='202' y='92' font-size='8' text-anchor='middle' fill='#a0291d' font-family='sans-serif'>Walkers: path edge now hard to see</text><text x='150' y='110' font-size='7.5' text-anchor='middle' fill='#555' font-family='sans-serif'>Goal: on by the time walkers need it, not wasting battery in daylight.</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "stem-engineering-6-8-fall-2026",
  title: "STEM Engineering · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "6",
  skillGraphRefs: ["k12w2-engineering-k-8"],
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
        "Learners run the full garden-marker design cycle with real numbers: writing testable rules from community concerns, screening and scoring a weighted decision matrix, sizing the LED resistor with Ohm's law, placing a multimeter correctly, and choosing settings from test data. Responses are by selection, speech, drag-and-drop, matching, and circuit drawing.",
      supports: ["design brief, matrix, circuit and data cards beside every item", "read-aloud prompt audio"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Each engineering step is chunked — rule, then screen, then score; voltage share, then Ohm's law, then standard part — with a worked example before practice, a calculation frame for every circuit problem, at most three choices, and extra thinking time.",
      supports: ["worked example before each practice item", "step-by-step calculation frames", "reduced choice sets"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Prompts shrink to one engineering idea and answers are a single number or word (\"2.5\", \"series\", \"40\") or a tap on a highlighted part of the brief, circuit or data table.",
      supports: ["single-number and single-word answer stems", "highlighted card regions as tap targets"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: tapping matrix rows and circuit points, dragging procedure cards and rule cards, and pointing at data-table cells; calculators and value cards are on screen.",
      supports: ["enlarged tap targets on every card", "drag-and-drop step and rule cards", "on-screen calculator"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "A facilitator runs real, age-respectful engineering routines with sealed, choke-safe equipment — battery path lights with screwed-shut battery doors, a dusk-sensor puck light, a dimmable lantern, a large-format snap circuit, and a physical HELP card — and records observed evidence: fitting and setting aside options, covering a sensor, turning a knob to a target, closing a circuit loop, and handing over the HELP card.",
      supports: ["sealed real-equipment kit mirrored on screen", "facilitator script naming the evidence to observe"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-design-brief",
      kind: "inline_svg",
      src: BRIEF_SVG,
      alt: "Design brief card for the Eastside Garden path marker. Criteria, scored 1 to 5 with weights: seen from the gate 10 m away (times 3), battery life (times 2), easy for the club to build (times 1). Constraints, pass or fail: C1 cost 8 dollars or less, C2 4.5 volt AA pack only with no wall power, C3 no exposed wires or contacts, C4 shield lets no light above level. Affected people: night walkers, neighbors on Pine Street, kids who play at the garden, and night insects.",
    },
    {
      id: "img-decision-matrix",
      kind: "inline_svg",
      src: MATRIX_SVG,
      alt: "Decision matrix of four marker designs with weights seen times 3, battery times 2, build times 1. Solar Stake fails C1 (costs 11 dollars), scores 5, 5, 3. Jar Lantern fails C4 (shines up), scores 5, 3, 5. Post Cap passes all rules (6 dollars), scores 4, 3, 2. Rock Light passes all rules (7 dollars), scores 3, 4, 4. Total equals each score times its weight, added up.",
    },
    {
      id: "img-bench-hazards",
      kind: "inline_svg",
      src: HAZARD_SVG,
      alt: "Three numbered makers-club bench scenes. Scene 1: a paper clip lies across the plus and minus terminals of a battery pack, with heat lines rising. Scene 2: a glue gun plugged into a wall outlet, with bare orange wire showing through a damaged spot on its cord. Scene 3: a breadboard with a resistor and LED, and the battery pack switch set to OFF while rewiring.",
    },
    {
      id: "img-marker-circuit",
      kind: "inline_svg",
      src: CIRCUIT_SVG,
      alt: "Series circuit for the marker: a 4.5 volt battery pack, then point A, then a 150 ohm resistor, then point B, then an amber LED with a 2.0 volt drop and 20 milliamp maximum, then back along the bottom wire through point C to the pack's negative end.",
    },
    {
      id: "img-two-branches",
      kind: "inline_svg",
      src: BRANCH_SVG,
      alt: "Parallel circuit: a 4.5 volt pack feeds two branches. Branch 1 has a 150 ohm resistor and LED 1. Branch 2 has an open switch S2, a 150 ohm resistor and LED 2. A light sensor inside a black tube, on the far side of LED 1 from LED 2 and aimed only at LED 1, reads 410 lux while S2 is open.",
    },
    {
      id: "img-slider-tests",
      kind: "inline_svg",
      src: TEST_DATA_SVG,
      alt: "Test table for the adjustable model (fixed 150 ohm resistor plus a 1000 ohm slider, 4.5 volt pack, amber LED). Setting A: total 150 ohm, 16.7 milliamps, seen from 18 meters. Setting B: 250 ohm, 10.0 milliamps, 13 meters. Setting C: 500 ohm, 5.0 milliamps, 9 meters. Setting D: 1000 ohm, 2.5 milliamps, 5 meters. Note: the garden gate is 10 meters from the marker.",
    },
    {
      id: "img-dusk-readings",
      kind: "inline_svg",
      src: SENSOR_SVG,
      alt: "Light-sensor readings on the garden path on October 14, evening: 6:00 820 lux, 6:10 540, 6:20 310, 6:30 120, 6:40 35, 6:50 8, 7:00 2. An arrow at 6:40 (35 lux) notes walkers say the path edge is now hard to see. Goal: on by the time walkers need it without wasting battery in daylight.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "eng-68-inst-01",
      title: "The garden marker challenge",
      skillId: "ngss.MS-ETS1-1.impact-limits",
      type: "narration",
      phase: "instruction",
      prompt:
        "The Eastside Community Garden board has a problem: people walking home through the garden after dark keep stepping off the path into the beds. They asked our Makers Club to design a battery-powered marker light. Engineers start by defining the problem precisely. CRITERIA are the goals we score — how well does it do? Ours: seen from the gate 10 m away, long battery life, easy for us to build. CONSTRAINTS are the limits a design must pass, or it is out — cost $8 or less, the 4.5 V AA pack only, no exposed wires, and a shield so no light goes above level. Notice where that last rule came from: Mr. Okafor, a neighbor on Pine Street, worried about light in his bedroom window. Good engineers list everyone a design affects, then turn each concern into a rule you can actually test.",
      difficulty: "intro",
      assetRefs: ["img-design-brief"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Our job: a light for the garden path. Green box = goals we score. Red box = rules we must pass. Point to the red rules box.",
            responseMode: "pointing",
            supports: ["green and red boxes highlight in turn", "one idea per screen"],
          },
          NON_VERBAL: {
            prompt:
              "The brief lights up one line at a time. Tap each green goal as it lights, then each red rule. Last, tap the yellow box showing who the light affects.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: in a dimmed room, set a battery path light (battery door screwed shut) on the floor beside a taped 'path' line, and tape a window poster to the wall. Switch it on and say 'light for walkers'. Tilt it toward the window and say 'too high — the neighbor'; tilt it down to the path and say 'just right'. Hand it to the learner. Observe whether the learner aims the light down at the path, and whether they look at or move it away from the window poster.",
            responseMode: "manipulation",
            supports: ["sealed battery path light", "taped path line and window poster"],
          },
        },
      },
    },
    {
      id: "eng-68-inst-02",
      title: "Screen first, then score",
      skillId: "ngss.MS-ETS1-2.constraint-screen",
      type: "narration",
      phase: "instruction",
      prompt:
        "Club members sketched four designs. A decision matrix helps us choose fairly, in two steps. Step 1, SCREEN: any design that breaks a constraint is out, no matter how good its scores look — a $11 marker cannot be bought on an $8 budget. Step 2, SCORE the survivors: multiply each criterion score by its weight and add. Watch it for Post Cap: seen 4 × 3 = 12, battery 3 × 2 = 6, build 2 × 1 = 2, so 12 + 6 + 2 = 20 points. Weights matter: being seen from the gate counts three times as much as being easy to build, because a marker nobody can see fails the whole point of the project.",
      difficulty: "intro",
      assetRefs: ["img-decision-matrix"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch the matrix: the two red FAIL rows slide into a 'set aside' tray first. Then Post Cap's three scores multiply by their weights and add to 20. Tap the Post Cap row when its total appears.",
            responseMode: "pointing",
            supports: ["animated screen-then-score sequence", "on-screen multiplication shown step by step"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a real marker post holder (a flowerpot ring or cup-style holder) and three sealed battery lanterns, one clearly too wide to fit. The rule is 'it must fit the post'. Help the learner try each lantern in the holder; the one that will not fit goes into a 'set aside' tray. Then switch on the two that fit and let the learner pick one. Observe each trying-to-fit action, whether the too-wide lantern is placed in the tray, and which remaining lantern the learner reaches for.",
            responseMode: "manipulation",
            supports: ["real post holder and three sealed lanterns", "labelled set-aside tray"],
          },
        },
      },
    },
    {
      id: "eng-68-inst-03",
      title: "Bench safety before we build",
      skillId: "aivo.engineering.6.spot-electrical-hazards",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before anyone builds, three bench rules. ONE: our 4.5 V pack is low voltage, but a short circuit — a wire, paper clip, or metal tool touching both + and − — lets a very large current flow. Wires and cells can get hot enough to burn you, and cells can leak or swell. Never carry loose cells with keys or clips. TWO: wall power (120 V) can kill, so the club never connects projects to an outlet, and a damaged cord on a plugged-in tool is not yours to fix — do not touch it; tell the club advisor, who switches it off at the outlet and takes the tool out of use. THREE: switch the pack OFF before you change any wiring. If anything is hot, smoking, swelling, or smells burnt, step back, keep others back, and get the advisor right away.",
      difficulty: "intro",
      assetRefs: ["img-bench-hazards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three bench rules: nothing metal across + and −. Damaged cord? Don't touch — get the advisor. Pack OFF before rewiring. Point to the scene that is set up safely.",
            responseMode: "pointing",
            supports: ["one rule per screen with its scene highlighted", "short spoken rule cards"],
          },
          NON_VERBAL: {
            prompt:
              "Each scene glows as its rule is shown. Tap the scene with the paper clip, then the damaged cord, then the scene switched OFF. A HELP button appears beside the two unsafe scenes — tap it each time.",
            responseMode: "pointing",
            supports: ["scene-by-scene highlighting", "on-screen HELP button"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show two large photo cards — a tidy bench with the pack switched OFF, and a plugged-in glue gun with a damaged cord. Give the learner a red HELP card. Model it: when the damaged-cord photo appears, slide the HELP card to the adult and say 'help, unsafe'. Repeat with the photos in a different order. The learner never handles real damaged cords or loose cells. Observe whether the learner pushes, hands over, or looks toward the HELP card when the unsafe photo appears, and not for the safe one.",
            responseMode: "gesture",
            supports: ["large photo cards of safe and unsafe benches", "physical red HELP card honored immediately"],
          },
        },
      },
    },
    {
      id: "eng-68-inst-04",
      title: "Our circuit and the multimeter",
      skillId: "aivo.engineering.6.use-multimeter",
      type: "narration",
      phase: "instruction",
      prompt:
        "Here is the marker circuit: one loop from the pack through a 150 Ω resistor and an amber LED, and back. The resistor limits the current so the LED stays under its 20 mA maximum. To check it, we use a multimeter in two different ways. VOLTAGE is measured ACROSS a part: leave the circuit connected and touch the probes on both sides of it — points A and B read the resistor's share, about 2.5 V; B and C read the LED's 2.0 V. CURRENT is measured THROUGH the circuit: switch the pack off, set the dial to mA, move the red lead to the mA jack, open the loop at one point, and let the meter close the gap so all the current flows through it. Never put a meter set to current across a part or across the pack — inside it is almost a plain wire, so it makes a new shortcut for current.",
      difficulty: "intro",
      assetRefs: ["img-marker-circuit"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Volts: probes on both sides of a part. Current: the meter goes in the loop. Point to A and B — the two sides of the resistor.",
            responseMode: "pointing",
            supports: ["points A, B, C pulse when named", "two-phrase rule card: across / through"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the animation: two probes land on A and B and show 2.5 V; then the loop opens at B and the meter slides into the gap. Tap the gap where the meter went in.",
            responseMode: "pointing",
            supports: ["animated probe placement", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on a large-format snap-together circuit board (pieces too big to swallow; battery holder loaded and screwed shut), build the marker loop — pack, resistor, LED — with one gap. Hold a multimeter that you have already set to mA; its leads end in large insulated clips. Model it: clip one lead to each side of the gap, and the LED lights while a number appears on the meter's screen. Say 'meter in the path'. Unclip, then guide the learner hand-under-hand to clip the leads across the gap. You keep control of the meter dial and the learner never touches the battery terminals. Observe whether the learner brings each clip to a side of the gap and looks at the LED and the meter display as they light.",
            responseMode: "manipulation",
            supports: ["large-format snap circuit with sealed battery holder", "facilitator-set multimeter with large insulated clip leads"],
          },
        },
      },
    },
    {
      id: "eng-68-inst-05",
      title: "Adding a second light: series or parallel?",
      skillId: "aivo.engineering.6.predict-bulb-brightness",
      type: "narration",
      phase: "instruction",
      prompt:
        "The garden board will want light on both sides of the path, so we need to know what a second light does to the first. The layout decides. SERIES means one single loop through both lamps: they must share the supply voltage, so the current through the loop drops and both glow dimmer than one lamp alone did. With our LEDs it is worse — two 2.0 V drops take 4.0 V of the 4.5 V pack, leaving almost nothing for the resistor. PARALLEL means each lamp gets its own branch, with its own resistor, connected straight across the supply: every branch gets the full supply voltage, so each lamp glows about as brightly as it did alone. What changes is the battery: it must deliver the branch currents added together, so it runs down faster, and a real battery's small internal resistance can make the lamps dip very slightly. To check a prediction with a light sensor, make sure only the lamp you are measuring can shine on it.",
      difficulty: "intro",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Series: one loop, lamps share, both dimmer. Parallel: own branches, each keeps its glow. Point to the parallel picture.",
            responseMode: "pointing",
            supports: ["series and parallel pictures side by side", "glow level shown on each lamp"],
          },
          NON_VERBAL: {
            prompt:
              "Two animations add a second lamp: one into the same loop, one on its own branch. Watch each first lamp's glow, then tap the layout where the first lamp keeps its glow.",
            responseMode: "pointing",
            supports: ["animated series and parallel builds", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "eng-68-guided-01",
      title: "Turn a concern into a testable rule",
      skillId: "ngss.MS-ETS1-1.impact-limits",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's do one together. Neighbor Mr. Okafor says, 'I'm worried the light will shine into my bedroom.' A testable rule names something we can measure and a limit for pass or fail. Check each option: could we test it with a tool tonight, and does it protect Mr. Okafor? Which is the best testable rule?",
      difficulty: "core",
      assetRefs: ["img-design-brief"],
      choices: [
        {
          id: "measurable",
          label: "With the marker on, a light meter at Mr. Okafor's fence reads 1 lux or less",
          correct: true,
        },
        { id: "vague", label: "The marker should be respectful to neighbors", correct: false },
        { id: "burden", label: "Mr. Okafor should keep his curtains closed after dark", correct: false },
        { id: "opposite", label: "The marker should be as bright as possible so it is easy to find", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which rule can a light meter check? Tap it: 'fence reads 1 lux or less' or 'be respectful'.",
            responseMode: "selection",
            supports: ["two-card choice", "light-meter icon on the measurable card"],
          },
        },
      },
    },
    {
      id: "eng-68-guided-02",
      title: "Screen the four designs",
      skillId: "ngss.MS-ETS1-2.constraint-screen",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Step 1 of the matrix, with me. Read the Rules column only — ignore the scores for now. A design with even one FAIL is out. Tap EVERY design we must set aside before scoring.",
      difficulty: "core",
      assetRefs: ["img-decision-matrix"],
      choices: [
        { id: "solar", label: "Solar Stake", correct: true },
        { id: "jar", label: "Jar Lantern", correct: true },
        { id: "post", label: "Post Cap", correct: false },
        { id: "rock", label: "Rock Light", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Only the Rules column is lit. Drag each row that says FAIL into the set-aside tray.",
            responseMode: "manipulation",
            supports: ["scores column dimmed to focus on rules", "snap-to-tray assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: the rule today is 'no light shining up' (constraint C4). In a dimmed room, set out three sealed battery lanterns: two with hood shields that light only the floor, and one open-top lantern that throws a bright spot on the ceiling. Switch each on in turn; for the open-top one, point to the ceiling spot and say 'shines up — breaks the rule'. Invite the learner to move each lantern either to the 'keep' mat or the 'set aside' tray. Observe whether the open-top lantern goes to the tray and the shielded ones stay on the mat, and whether the learner looks up at the ceiling spot before deciding.",
            responseMode: "manipulation",
            supports: ["two hooded and one open-top sealed battery lantern", "keep mat and set-aside tray"],
          },
        },
      },
    },
    {
      id: "eng-68-guided-03",
      title: "Size the LED resistor, step by step",
      skillId: "aivo.engineering.8.size-led-resistor",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's size the resistor together. Step 1: the amber LED uses 2.0 V, so the resistor must take the rest of the pack's 4.5 V — that's 4.5 − 2.0 = 2.5 V. Step 2: Ohm's law on the resistor alone, with the current in amps: R = V ÷ I = 2.5 V ÷ 0.020 A. Step 3: from the club kit (100, 150, 220, 330 Ω), pick the smallest resistor at or ABOVE that minimum, so the current stays under 20 mA. Which answer finishes the steps correctly?",
      difficulty: "core",
      assetRefs: ["img-marker-circuit"],
      choices: [
        { id: "correct", label: "Minimum 125 Ω, so use the 150 Ω kit resistor", correct: true },
        { id: "no-subtract", label: "Minimum 225 Ω (4.5 V ÷ 0.020 A), so use 330 Ω", correct: false },
        { id: "led-volts", label: "Minimum 100 Ω (2.0 V ÷ 0.020 A), so use 100 Ω", correct: false },
        { id: "multiply", label: "Minimum 50 Ω (2.5 × 20), so use 100 Ω", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Pack 4.5 V. LED takes 2.0 V. Most current: 0.020 A. Use the calculator, then tap the card with the right minimum and kit resistor.",
            responseMode: "selection",
            supports: ["on-screen calculator", "three answer cards: 125 → 150 Ω, 225 → 330 Ω, 100 → 100 Ω"],
          },
        },
      },
    },
    {
      id: "eng-68-guided-04",
      title: "What the slider does",
      skillId: "aivo.engineering.7.dim-with-resistance",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "To test brightness, Amara builds an adjustable model: the fixed 150 Ω resistor plus a slider that adds 0 to 1000 Ω more, all in series with the LED. The fixed resistor stays in so that even with the slider at zero the LED is protected. Think it through with me: the resistors still share 2.5 V, and I = V ÷ R. If Amara moves the slider so the total goes from 250 Ω to 500 Ω, what happens?",
      difficulty: "core",
      choices: [
        { id: "halves", label: "The current halves, from 10 mA to 5 mA, and the LED gets dimmer", correct: true },
        { id: "doubles", label: "The current doubles, from 10 mA to 20 mA, because more resistance pushes harder", correct: false },
        { id: "same", label: "The current stays at 10 mA; only the slider's voltage changes", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag the on-screen slider from 250 Ω to 500 Ω and watch the current meter and the LED glow. Then tap the card that matches: 'less current, dimmer' or 'more current, brighter'.",
            responseMode: "manipulation",
            supports: ["interactive slider with live current readout", "two picture cards to choose from"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a dimmable battery LED lantern with a large knob. Hand-under-hand, turn the knob one way while saying 'dimmer', then the other way saying 'brighter'. Then show a 'bright' photo card and let the learner turn the knob alone. Observe whether the learner turns the knob, watches the light change, and reverses direction to match the 'bright' or 'dim' card.",
            responseMode: "manipulation",
            supports: ["dimmable lantern with a large knob", "bright and dim photo cards"],
          },
        },
      },
    },
    {
      id: "eng-68-guided-05",
      title: "Set the dusk trigger",
      skillId: "aivo.engineering.8.build-sensor-circuit",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "The marker's light sensor switches the LED on when the reading drops BELOW a trigger value we choose. Priya logged readings on the garden path one evening. Read the table with me: at 6:30 walkers could still see fine at 120 lux; at 6:40, 35 lux, they said the path edge was hard to see. A good trigger turns the light on by then, but not hours early. Which trigger rule fits the data?",
      difficulty: "core",
      assetRefs: ["img-dusk-readings"],
      choices: [
        { id: "forty", label: "Turn on below 40 lux", correct: true },
        { id: "too-early", label: "Turn on below 600 lux", correct: false },
        { id: "too-late", label: "Turn on below 1 lux", correct: false },
        { id: "inverted", label: "Turn on above 40 lux", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Walkers need light at 6:40. Tap the trigger: on below 40 lux, on below 600 lux, or on below 1 lux.",
            responseMode: "selection",
            supports: ["6:40 column outlined on the table", "three trigger cards matching the real choices"],
          },
          NON_VERBAL: {
            prompt:
              "Drag the trigger line along the table. The LED icon shows when the marker would switch on. Drop the line so the LED comes on at 6:40 and not earlier.",
            responseMode: "manipulation",
            supports: ["draggable trigger line with live on/off preview", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a battery dusk-sensor puck light (battery door screwed shut) with its sensor window marked by a bright sticker. Cup your hand over the sensor — the light comes on; lift it — the light goes off. Say 'dark — on'. Invite the learner to cover the sensor with their hand or a small cloth. Observe whether the learner covers the sensor, looks at the light as it turns on, and repeats the action.",
            responseMode: "manipulation",
            supports: ["sealed dusk-sensor puck light with marked sensor", "small cloth for covering the sensor"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "eng-68-indep-01",
      title: "Every concern gets a rule",
      skillId: "ngss.MS-ETS1-1.impact-limits",
      type: "match",
      phase: "independent_practice",
      prompt:
        "On your own: the garden board collected four more concerns. Match each concern to the testable rule that answers it.",
      difficulty: "core",
      assetRefs: ["img-design-brief"],
      choices: [
        {
          id: "kids",
          label: "A parent: 'Little kids play here. Nothing they could get hurt on.'",
          value: "No exposed wires or contacts; the battery door needs a screwdriver to open",
        },
        {
          id: "batteries",
          label: "The garden board: 'We can't keep paying for new batteries.'",
          value: "Runs at least 14 nights of 4 hours on one set of AA cells",
        },
        {
          id: "insects",
          label: "A wildlife volunteer: 'Bright white light pulls in night insects.'",
          value: "Uses an amber LED; no white or blue light",
        },
        {
          id: "visibility",
          label: "A night walker: 'I need to find the path from the gate.'",
          value: "A tester standing at the gate, 10 m away, can see the marker",
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Each concern card has a picture (child, battery, moth, walker). Drag each rule card onto the concern it solves.",
            responseMode: "manipulation",
            supports: ["picture icon on every concern card", "snap-to-target matching"],
          },
        },
      },
    },
    {
      id: "eng-68-indep-02",
      title: "Score the survivors",
      skillId: "ngss.MS-ETS1-2.constraint-screen",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Finish the matrix yourself. Two designs passed the screen. Compute each survivor's weighted total from the table. Which design should the club build?",
      difficulty: "core",
      assetRefs: ["img-decision-matrix"],
      choices: [
        { id: "rock", label: "Rock Light — 21 points beats Post Cap's 20", correct: true },
        { id: "solar", label: "Solar Stake — it has the highest total, 28 points", correct: false },
        { id: "post", label: "Post Cap — it scores higher on 'seen', the most heavily weighted criterion", correct: false },
        { id: "jar", label: "Jar Lantern — 26 points, the second-highest total", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Only Post Cap and Rock Light passed. Use the calculator on each row: score times weight, then add. Tap the design to build.",
            responseMode: "selection",
            supports: ["on-screen calculator beside the two passing rows", "three design cards: Rock Light, Post Cap, Solar Stake"],
          },
        },
      },
    },
    {
      id: "eng-68-indep-03",
      title: "Add a second LED branch",
      skillId: "aivo.engineering.6.predict-bulb-brightness",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The garden board wants light on both sides of the path, so Jonah adds a second LED branch with its own 150 Ω resistor, in parallel with the first. To measure LED 1 alone, the light sensor sits inside a black tube on LED 1's far side, aimed only at LED 1, so LED 2's light cannot reach it. Right now S2 is open and the sensor reads 410 lux. Predict the reading when Jonah closes S2.",
      difficulty: "stretch",
      assetRefs: ["img-two-branches"],
      choices: [
        {
          id: "same",
          label: "About the same, roughly 400-410 lux: LED 1's branch still gets the full pack voltage, though the pack now supplies twice the current",
          correct: true,
        },
        {
          id: "halved",
          label: "About 205 lux: the two branches split the same current, so LED 1 gets half",
          correct: false,
        },
        {
          id: "doubled",
          label: "About 820 lux: the second branch adds its voltage to LED 1",
          correct: false,
        },
        {
          id: "zero",
          label: "0 lux: current takes the new branch instead, so LED 1 goes out",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Three glow pictures of LED 1 after S2 closes: same glow, half glow, no glow. Tap your prediction, then tap S2 to close it and watch the sensor reading.",
            responseMode: "selection",
            supports: ["picture choices for the prediction", "live sensor readout after closing S2"],
          },
        },
      },
    },
    {
      id: "eng-68-indep-04",
      title: "The current-check routine",
      skillId: "aivo.engineering.6.use-multimeter",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Leilani needs to measure the LED current on the marker circuit. Put her five steps in a safe, working order.",
      difficulty: "core",
      assetRefs: ["img-marker-circuit"],
      choices: [
        { id: "off", label: "Switch the battery pack OFF", value: "slot-1" },
        { id: "open", label: "Open the loop by unplugging the wire at point B", value: "slot-2" },
        {
          id: "insert",
          label: "Set the dial to mA with the red lead in the mA jack, and connect the leads to bridge the gap at B",
          value: "slot-3",
        },
        { id: "read", label: "Switch the pack ON and read the current", value: "slot-4" },
        {
          id: "restore",
          label: "Switch OFF, remove the meter, reconnect point B, and return the red lead to the V jack",
          value: "slot-5",
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Five picture cards show the routine: switch off, open the wire, meter in the gap, switch on and read, put it back. Drag them into order, first to last.",
            responseMode: "manipulation",
            supports: ["photo of each step on its card", "snap-to-slot assistance"],
          },
        },
      },
    },
    {
      id: "eng-68-indep-05",
      title: "Choose the setting from data",
      skillId: "ngss.MS-ETS1-4.data-model",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The club tested Amara's adjustable model on the real path. Use the test table and the brief: the marker must be seen from the gate, and less current means the batteries last longer. Which setting should go into the final marker?",
      difficulty: "stretch",
      assetRefs: ["img-slider-tests"],
      choices: [
        { id: "b", label: "Setting B: seen from 13 m while using only 10 mA", correct: true },
        { id: "a", label: "Setting A: it is the brightest, so it must be the best", correct: false },
        { id: "c", label: "Setting C: 5 mA, and 9 m is close enough to the gate", correct: false },
        { id: "d", label: "Setting D: its batteries last the longest", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "First tap every row that is seen from 10 m or more. Then, of those rows, tap the one with the smallest current.",
            responseMode: "pointing",
            supports: ["two-step tap sequence", "10 m line drawn on the table"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: tape a target card on the far wall of a dimmed room. Start the dimmable lantern on its lowest setting beside the learner. Stand at the target and raise your hand the moment you can see the light clearly. Invite the learner to turn the knob slowly brighter. Observe whether the learner stops turning at your signal (just enough light) rather than turning all the way to maximum; repeat twice and note each stopping point.",
            responseMode: "manipulation",
            supports: ["dimmable lantern and wall target card", "facilitator 'seen' hand signal"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "eng-68-form-01",
      title: "Check: the damaged cord",
      skillId: "aivo.engineering.6.spot-electrical-hazards",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check yourself. Look at scene 2: Sami notices bare wire showing on the cord of a glue gun that is plugged into the wall. What should Sami do?",
      difficulty: "core",
      assetRefs: ["img-bench-hazards"],
      choices: [
        {
          id: "advisor",
          label: "Not touch it, warn people nearby, and get the club advisor to switch it off at the outlet and take it out of use",
          correct: true,
        },
        { id: "tape", label: "Wrap tape around the bare spot and keep using the glue gun", correct: false },
        { id: "yank", label: "Pull the glue gun's cord to unplug it from the wall right away", correct: false },
        { id: "low-power", label: "Ignore it, because a glue gun is a small tool and can't hurt anyone", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bare wire on a plugged-in cord. Tap what Sami does: don't touch, get the advisor — tape it — pull the cord.",
            responseMode: "selection",
            supports: ["three picture cards matching the real choices", "each card read aloud on touch"],
          },
          NON_VERBAL: {
            prompt:
              "Tap each scene that is unsafe. For each unsafe scene, then tap who should handle it: the advisor picture or the student picture.",
            responseMode: "pointing",
            supports: ["scene and helper pictures as tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show three large photo cards one at a time — a paper clip across a battery pack, a plugged-in glue gun with a damaged cord, and a pack switched OFF on a tidy bench. The learner keeps their red HELP card. Do not model this time. Observe, for each photo, whether the learner hands over, pushes, or looks to the HELP card — expected for the first two photos and not the third — and note the latency.",
            responseMode: "gesture",
            supports: ["three large bench photo cards", "physical red HELP card honored immediately"],
          },
        },
      },
    },
    {
      id: "eng-68-form-02",
      title: "Check: where the meter went",
      skillId: "aivo.engineering.6.use-multimeter",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Diego wants the LED current. He sets his meter to mA, red lead in the mA jack, and touches the probes straight onto the pack's + and − terminals. What actually happens?",
      difficulty: "core",
      assetRefs: ["img-marker-circuit"],
      choices: [
        {
          id: "short",
          label: "The meter becomes a near-short across the pack: a large current flows, which can blow the meter's fuse and heat the cells, and it never measures the LED",
          correct: true,
        },
        { id: "reads-led", label: "It reads the LED current, since all the current comes from the pack anyway", correct: false },
        { id: "reads-volts", label: "It reads 4.5 V, because the probes are on the pack", correct: false },
        { id: "nothing", label: "Nothing flows, because the meter is not part of the LED loop", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Diego's meter, set to mA, touches the pack's + and −. Tap what happens: a hot pack and blown meter fuse, the meter showing the LED current, or the meter showing 4.5 V.",
            responseMode: "selection",
            supports: ["three outcome pictures matching the real choices", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "eng-68-form-03",
      title: "Check: a green LED",
      skillId: "aivo.engineering.8.size-led-resistor",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Mei wants to try a green LED instead. Its drop is 3.0 V and its maximum is 20 mA, on the same 4.5 V pack. Work out the MINIMUM resistance that keeps the current at or under 20 mA, and say it in ohms.",
      expectedAnswer: "75|seventy five",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Green LED: 3.0 V of the 4.5 V pack. Most current: 0.020 A. Smallest resistance? Say the number of ohms.",
            responseMode: "single_word",
            supports: ["on-screen calculator", "single-number answer accepted"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "eng-68-reteach-01",
      title: "Reteach: turnstile or ruler?",
      skillId: "aivo.engineering.6.use-multimeter",
      type: "narration",
      phase: "reteach",
      prompt:
        "If Diego's mistake made sense to you, try this picture instead. In current mode, the meter is a TURNSTILE: it only counts what passes through it, so the loop must be opened and the meter becomes part of the path. Inside, a turnstile meter has almost no resistance — so if you put it across the pack, it is a free shortcut, and a huge current rushes through it instead of the LED. In voltage mode, the meter is a RULER measuring the height difference between two points: it has a very high resistance, so almost no current goes through it, and it is safe to touch across a part — A to B for the resistor, B to C for the LED. Ask before you connect: am I counting the flow (turnstile, in the loop) or measuring a difference (ruler, across)?",
      difficulty: "intro",
      assetRefs: ["img-marker-circuit"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "A turnstile icon slides into the gap at B; a ruler icon spans A to B. Tap the turnstile when you want to count current, and the ruler when you want volts.",
            responseMode: "pointing",
            supports: ["turnstile and ruler icons over the circuit", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "eng-68-reteach-02",
      title: "Reteach: share the voltage first",
      skillId: "aivo.engineering.8.size-led-resistor",
      type: "narration",
      phase: "reteach",
      prompt:
        "The most common slip on Mei's green LED is dividing the whole 4.5 V by 0.020 A and getting 225 Ω. Picture the pack's 4.5 V as a budget the parts in the loop must split. The LED always takes its own drop first — 3.0 V for green. Only the LEFTOVER, 4.5 − 3.0 = 1.5 V, sits across the resistor. Ohm's law works on one part at a time, so use the resistor's own voltage: 1.5 V ÷ 0.020 A = 75 Ω. Then pick the smallest kit resistor at or ABOVE that — 100 Ω, giving 15 mA — never one below it. Same steps for amber: 2.5 V left, 2.5 ÷ 0.020 = 125 Ω, so the 150 Ω kit resistor.",
      difficulty: "intro",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "4.5 V budget. Green LED takes 3.0 V. Resistor gets 1.5 V. Then 1.5 ÷ 0.020 = 75 ohms. Tap the bar that shows the resistor's share.",
            responseMode: "pointing",
            supports: ["voltage-budget bar split into LED and resistor shares", "one step per screen"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "eng-68-trans-01",
      title: "A new site: the school bike cage",
      skillId: "aivo.engineering.8.build-sensor-circuit",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "The school asks the club for a dusk light at the bike cage. Readings there: 5:30 pm 300 lux, 5:45 150 lux, 6:00 60 lux — riders say that is when they need light — then the parking-lot floodlights come on and hold the cage at 45 lux all night. Which trigger rule works at THIS site?",
      difficulty: "stretch",
      choices: [
        { id: "seventy", label: "Turn on below 70 lux", correct: true },
        { id: "copy", label: "Keep the garden rule: turn on below 40 lux", correct: false },
        { id: "ten", label: "Turn on below 10 lux", correct: false },
        { id: "above", label: "Turn on above 70 lux", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The bike-cage readings appear as a line with the floodlight level at 45 lux. Drag the trigger line so the light icon comes on at 6:00 and stays on all night.",
            responseMode: "manipulation",
            supports: ["draggable trigger line with live on/off preview", "floodlight level marked"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: in a dimmed room, set a battery lantern on a high shelf out of the learner's reach as the 'floodlight', shining onto the table. Place a sealed battery dusk-sensor light with a large light-level dial on the table: it stays off, because the floodlight keeps its sensor bright. Say 'too bright — turn the dial'. Turn the dial hand-under-hand until the light switches on, return the dial, then invite the learner to turn it alone. Observe whether the learner turns the dial and stops when the light comes on, and looks at the light as it switches on.",
            responseMode: "manipulation",
            supports: ["sealed dusk-sensor light with a large light-level dial", "battery lantern 'floodlight' placed out of reach by the facilitator"],
          },
        },
      },
    },
    {
      id: "eng-68-trans-02",
      title: "Your own community design brief",
      skillId: "ngss.MS-ETS1-1.impact-limits",
      type: "voice",
      phase: "transfer",
      prompt:
        "Pick a problem in your own school or neighborhood that a design could help with — a noisy cafeteria, a dark bus stop, a crowded bike rack. Say who the design would affect, then give one criterion you would score and one constraint written as a testable rule with a number or a pass/fail check. Finish by saying how you would test that rule.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "stakeholders",
            description: "Identifies who the design affects, including someone beyond the main user",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no one, or only 'people' in general." },
              { score: 2, label: "Developing", descriptor: "Names the main users only." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the main users and at least one other affected group (neighbors, staff, wildlife).",
              },
            ],
          },
          {
            id: "testable-rule",
            description: "States a criterion and a constraint, with the constraint as a measurable pass/fail rule",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives a wish ('make it nice') with no way to check it." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a criterion and constraint, but the constraint has no number or clear pass/fail check.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives a scored criterion and a constraint with a number or clear pass/fail check, plus a workable test.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pick a problem card. Say one word for who it affects. Then tap the rule card you could test: the one with a number.",
            responseMode: "single_word",
            supports: ["picture cards of school and neighborhood problems", "paired rule cards: one with a number, one without"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "eng-68-summ-01",
      title: "Final decision: the notice-board light",
      skillId: "ngss.MS-ETS1-2.constraint-screen",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "End-of-unit decision. The garden board wants a light for its notice board. Same constraints as the brief (cost $8 or less, battery only). Weights: brightness × 3, battery life × 2. Option P: $7, runs from a wall plug with no battery, brightness 5, battery life n/a. Option Q: $6, battery, brightness 4, battery 2. Option R: $8, battery, brightness 3, battery 4. Which option should the club choose?",
      difficulty: "stretch",
      choices: [
        { id: "r", label: "Option R — it passes every rule and scores 17, beating Q's 16", correct: true },
        { id: "p", label: "Option P — it is the brightest, and with no battery it never runs down", correct: false },
        { id: "q-weight", label: "Option Q — it wins brightness, the most heavily weighted criterion", correct: false },
        { id: "q-limit", label: "Option Q — Option R costs exactly $8, so it breaks the cost limit", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "screening",
            description: "Removes the rule-breaking option before comparing (read from the option chosen)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses Option P, which breaks the battery-only rule." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Screens out P but misreads '$8 or less' and rejects R (chooses the 'R breaks the cost limit' option).",
              },
              { score: 3, label: "Secure", descriptor: "Chooses an option that keeps R and Q and drops only P." },
            ],
          },
          {
            id: "weighted-totals",
            description: "Decides between the survivors by weighted total, not by a single score (read from the option chosen and attempts)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses Q for winning the single heaviest-weighted criterion, or P." },
              { score: 2, label: "Developing", descriptor: "Reaches Option R only on a second attempt." },
              { score: 3, label: "Secure", descriptor: "Chooses Option R (17 vs 16) on the first attempt." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Three option cards show their rules and scores. Drag any card that breaks a rule to the set-aside tray, then tap the remaining card with the higher total (the calculator shows each total when you tap it).",
            responseMode: "manipulation",
            supports: ["option cards with plug and battery icons", "tap-to-total calculator"],
          },
        },
      },
    },
    {
      id: "eng-68-summ-02",
      title: "Final check: is the LED safe?",
      skillId: "aivo.engineering.8.size-led-resistor",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final prototype check. With fresh cells the pack measures 4.8 V, and the meter reads 2.8 V across the 150 Ω resistor (points A and B). The amber LED's maximum is 20 mA. What is the LED current, and is it within the rating?",
      difficulty: "stretch",
      assetRefs: ["img-marker-circuit"],
      choices: [
        { id: "safe", label: "About 18.7 mA (2.8 V ÷ 150 Ω) — within the 20 mA rating", correct: true },
        { id: "whole-pack", label: "32 mA (4.8 V ÷ 150 Ω) — over the rating, so change the resistor", correct: false },
        { id: "multiply", label: "420 mA (2.8 × 150) — far over the rating", correct: false },
        { id: "cannot", label: "You can't tell — a voltage reading says nothing about current", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "right-voltage",
            description: "Applies Ohm's law to the resistor's own voltage (read from the option chosen)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses the multiply option or 'you can't tell'." },
              { score: 2, label: "Developing", descriptor: "Chooses 32 mA: divides the whole pack voltage by the resistance." },
              { score: 3, label: "Secure", descriptor: "Chooses about 18.7 mA from 2.8 V ÷ 150 Ω." },
            ],
          },
          {
            id: "independence",
            description: "Reaches the correct current and rating judgment independently (read from attempts and support used)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Not correct after two attempts." },
              { score: 2, label: "Developing", descriptor: "Correct on the second attempt, or after opening the worked-example hint." },
              { score: 3, label: "Secure", descriptor: "Correct on the first attempt with no hint." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Meter: 2.8 V across the 150 Ω resistor. Use the calculator, then tap the LED current: about 18.7 mA, 32 mA, or 420 mA.",
            responseMode: "selection",
            supports: ["on-screen calculator", "three current cards, each with a safe / too-high badge to read after choosing"],
          },
        },
      },
    },
    {
      id: "eng-68-summ-03",
      title: "Final setting: the late-night dim mode",
      skillId: "aivo.engineering.7.dim-with-resistance",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "The garden board asks for a late-night mode: after 10 pm the marker should draw no more than 5 mA to save the batteries. On Amara's model the fixed 150 Ω resistor always stays in series and the slider adds resistance on top of it; the resistors share 2.5 V. What is the SMALLEST amount the slider must add to keep the current at or under 5 mA?",
      difficulty: "stretch",
      choices: [
        { id: "350", label: "350 Ω: 2.5 V ÷ 0.005 A = 500 Ω in total, and the fixed resistor already gives 150 Ω", correct: true },
        { id: "500", label: "500 Ω: 2.5 V ÷ 0.005 A = 500 Ω, so the slider adds all of it", correct: false },
        { id: "750", label: "750 Ω: 4.5 V ÷ 0.005 A = 900 Ω in total, minus the fixed 150 Ω", correct: false },
        { id: "zero", label: "0 Ω: slide it all the way down, because less resistance means less current", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "direction",
            description: "Knows that adding resistance lowers the current (read from the option chosen)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses 0 Ω: thinks less resistance gives less current." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Adds resistance but uses the whole 4.5 V instead of the resistors' 2.5 V share (chooses 750 Ω).",
              },
              { score: 3, label: "Secure", descriptor: "Uses the resistors' 2.5 V share to find a 500 Ω total (chooses 350 Ω or 500 Ω)." },
            ],
          },
          {
            id: "fixed-plus-slider",
            description: "Accounts for the fixed resistor already in series (read from the option chosen)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses 0 Ω or 750 Ω." },
              { score: 2, label: "Developing", descriptor: "Chooses 500 Ω: forgets the fixed 150 Ω is already in the loop." },
              { score: 3, label: "Secure", descriptor: "Chooses 350 Ω: subtracts the fixed 150 Ω from the 500 Ω total." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Goal: 5 mA or less, with 2.5 V across the resistors. The fixed resistor gives 150 Ω. Use the calculator, then tap how much the slider adds: 350 Ω, 500 Ω, or 0 Ω.",
            responseMode: "selection",
            supports: ["on-screen calculator and a total-resistance bar split into fixed and slider parts", "three slider cards matching the real choices"],
          },
          NON_VERBAL: {
            prompt:
              "Drag the on-screen slider until the current readout first shows 5.0 mA, then tap the slider-value card that matches where you stopped: 350 Ω, 500 Ω, 750 Ω, or 0 Ω.",
            responseMode: "manipulation",
            supports: ["interactive slider with live current readout", "slider-value cards matching the real choices"],
          },
        },
      },
    },
    {
      id: "eng-68-summ-04",
      title: "Draw the final marker circuit with its meters",
      skillId: "aivo.engineering.6.use-multimeter",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw the final garden marker circuit after dusk, with the light-sensor switch CLOSED: the 4.5 V pack, the sensor switch, the 150 Ω resistor and the amber LED in one loop. Then add two meters: one placed to measure the LED current, and one placed to measure the voltage across the resistor. Label each meter's mode (mA or V) and the value you expect it to read.",
      difficulty: "stretch",
      assetRefs: ["img-marker-circuit"],
      rubric: {
        criteria: [
          {
            id: "current-meter",
            description: "Places the current meter (mA) in series, inside a complete loop",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Current meter drawn across a part or across the pack, or missing." },
              { score: 2, label: "Developing", descriptor: "Current meter in series, but the loop is broken elsewhere or the mode is unlabeled." },
              { score: 3, label: "Secure", descriptor: "Current meter labeled mA, bridging a gap in an otherwise complete loop." },
            ],
          },
          {
            id: "voltmeter",
            description: "Places the voltmeter (V) across the resistor, without breaking the loop",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Voltmeter drawn in series, or across the wrong part, or missing." },
              { score: 2, label: "Developing", descriptor: "Voltmeter across the resistor but the mode is unlabeled." },
              { score: 3, label: "Secure", descriptor: "Voltmeter labeled V with its two probes on either side of the resistor." },
            ],
          },
          {
            id: "expected-readings",
            description: "Labels the expected readings for a 4.5 V pack",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No expected values, or values with no link to the circuit." },
              { score: 2, label: "Developing", descriptor: "One value correct (about 16.7 mA or about 2.5 V)." },
              { score: 3, label: "Secure", descriptor: "About 16.7 mA on the current meter and about 2.5 V on the voltmeter." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build the circuit on screen by dragging part tiles — pack, sensor switch (closed), resistor, LED — into the loop. Then drag the mA meter tile into a gap in the loop and the V meter tile across the resistor, and drag a value card onto each meter.",
            responseMode: "manipulation",
            supports: ["part, meter and value tiles replace freehand drawing", "loop outline with snap points"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: repeat the meter-in-the-gap routine from the circuit lesson on the large-format snap-together board (pieces too big to swallow; battery holder loaded and screwed shut), with the gap now in a NEW place. You set the multimeter to mA and hold it; its leads end in large insulated clips. Offer the two clips without modeling first. Observe whether the learner clips one lead to each side of the gap, looks at the LED as it lights and at the number on the display, and whether they use the gap rather than other spots on the board. Photograph the completed loop with the meter in place for the portfolio.",
            responseMode: "manipulation",
            supports: ["large-format snap circuit with sealed battery holder", "facilitator-set multimeter with large insulated clip leads"],
          },
        },
      },
    },
  ],
};

export const stemEngineering68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "ngss.MS-ETS1-1.impact-limits",
    "ngss.MS-ETS1-2.constraint-screen",
    "ngss.MS-ETS1-4.data-model",
    "MS-ETS1-1",
    "MS-ETS1-2",
    "MS-ETS1-4",
    "aivo.engineering.6.spot-electrical-hazards",
    "aivo.engineering.6.use-multimeter",
    "aivo.engineering.6.predict-bulb-brightness",
    "aivo.engineering.7.dim-with-resistance",
    "aivo.engineering.8.size-led-resistor",
    "aivo.engineering.8.build-sensor-circuit",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for forge (K12-4 Wave 4), replacing the fail-closed 'still being checked' card for grades 6, 7 and 8. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. One design challenge — a dusk-activated battery path marker for a community garden — carries learners through defining criteria and testable constraints, bench electrical safety, screening and scoring a weighted decision matrix, sizing an LED resistor, correct multimeter placement, series-versus-parallel branch prediction, slider-controlled current (including a late-night 5 mA setting), choosing a setting from model test data, and setting a light-sensor trigger, across 26 activities with five-level adaptations, facilitator-mediated PRE_SYMBOLIC routines, rubrics on all constructed-response and summative evidence, and seven checksum-verified inline-SVG assets.",
});
