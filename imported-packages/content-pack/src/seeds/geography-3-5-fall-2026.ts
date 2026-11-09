/**
 * Atlas Grades 3–5 geography candidate. The curriculum owner's review
 * of the pull request is the review of record for this AI-authored pack.
 */
import { sealAuthoredPack } from "../digest.js";
import type {
  Activity, Asset, ContentPack, DifficultyLevel, Rubric, RubricCriterion,
} from "../types.js";

const mapSkill = "ncge.std1.elem";
const placeSkill = "ncge.std4.elem";
const tallySkill = "aivo.geography.5.map-school-issue";

type Access = readonly [
  supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string,
];
type SelectionPhase = "guided_practice" | "independent_practice" | "formative_check" | "transfer" | "summative";

function inlineMap(id: string, alt: string, width: number, height: number, body: string): Asset {
  return {
    id, kind: "inline_svg", alt,
    src: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}'>
      <rect width='${width}' height='${height}' fill='#f8fafc'/>
      <g fill='#182f43' font-family='sans-serif' font-size='14'>${body}</g></svg>`,
  };
}

type Mark = readonly [label: string, column: number, row: number];

function distanceMap(id: string, title: string, marks: readonly Mark[], metres: number): Asset {
  const points = marks.map(([name, col, row]) => {
    const x = 80 + col * 92;
    const y = 94 + row * 92;
    return `<circle cx='${x}' cy='${y}' r='4'/><text x='${x}' y='${y + 19}' text-anchor='middle'>${name}</text>`;
  }).join("");
  const columns = ["A", "B", "C", "D", "E"].map((name, i) =>
    `<text x='${80 + i * 92}' y='40' text-anchor='middle'>${name}</text>`).join("");
  const rows = [1, 2, 3, 4].map((name, i) =>
    `<text x='17' y='${98 + i * 92}'>${name}</text>`).join("");
  return inlineMap(id,
    `${title}. North is up. Legend: a dot marks a place. ${marks.map(([name, col, row]) => `${name}: ${"ABCDE"[col]}${row + 1}`).join("; ")}. One horizontal or vertical grid step represents ${metres} metres.`,
    584, 461,
    `<text x='33' y='20' font-weight='bold'>${title}</text>
     <path d='M34 48h460v368H34z M126 48v368m92-368v368m92-368v368m92-368v368 M34 140h460m-460 92h460m-460 92h460' fill='none' stroke='#667c90'/>
     <path d='M535 93V60l-6 8m6-8 6 8' fill='none' stroke='#182f43' stroke-width='2'/>
     <text x='535' y='53' text-anchor='middle'>N</text>
     ${columns}${rows}${points}
     <path d='M34 434h92m-92-5v10m92-10v10' fill='none' stroke='#182f43' stroke-width='2'/>
     <text x='34' y='455'>0</text><text x='126' y='455' text-anchor='end'>${metres} m</text>
     <circle cx='230' cy='434' r='4'/><text x='242' y='439'>Place</text>`);
}

const parkMap = distanceMap("atlas-park-map", "Alder Park grid", [
  ["Pond", 1, 0], ["Garden", 2, 1], ["Gate", 1, 2], ["Shelter", 4, 2],
], 25);
const harborMap = distanceMap("atlas-harbor-map", "Harbor field trip grid", [
  ["Museum", 3, 0], ["Ferry", 0, 2], ["Bus Stop", 3, 2], ["Pier", 3, 3],
], 40);

function survey(
  id: string, title: string, alt: string, line: string, left: string, right: string,
): Asset {
  return inlineMap(id, alt, 550, 171,
    `<text x='24' y='25' font-weight='bold'>${title}</text>
     <rect x='24' y='41' width='502' height='97' fill='#eaf2f6' stroke='#516c80'/>
     <path d='${line}' fill='none' stroke='#2a6684' stroke-width='3'/>
     <rect x='382' y='76' width='31' height='26' fill='#fff' stroke='#273b4d' stroke-width='2'/>
     <circle cx='104' cy='95' r='4'/><path d='M104 95 138 115 M412 98l22 18' stroke='#263f53'/>
     <text x='142' y='123'>${left}</text><text x='434' y='123'>${right}</text>
     <circle cx='30' cy='154' r='4'/><text x='42' y='159'>Observation point</text>
     <rect x='238' y='146' width='16' height='12' fill='#fff' stroke='#273b4d'/>
     <text x='265' y='159'>Built structure</text>`);
}
const coastSketch = survey("atlas-coast-survey", "Harbor Bend coast sketch",
  "Harbor Bend field sketch. A dot marks the dune observation. A rectangle marks the built ferry terminal. The curved line shows the coast. Schematic, with no scale.",
  "M24 62q70-29 124 9t116 7q60-28 129-22t133 3", "Dunes", "Terminal");
const valleySketch = survey("atlas-valley-survey", "Fern Valley river sketch",
  "Fern Valley field sketch. A dot marks the floodplain observation. A rectangle marks the greenhouse. The curved line shows the river. Schematic, with no scale.",
  "M24 56q77 35 149 4t155 13Q423 59 526 57", "Floodplain", "Greenhouse");

function campusMap(id: string, title: string, sites: readonly [string, string, string]): Asset {
  const marks = sites.map((name, i) => {
    const x = 103 + i * 150;
    return `<circle cx='${x}' cy='85' r='5'/>
      <text x='${x}' y='110' text-anchor='middle'>${name}</text>
      <rect x='${x - 52}' y='123' width='104' height='44' fill='#fff' stroke='#516c80'/>`;
  }).join("");
  return inlineMap(id, `${title}. Three labeled observation sites from left to right: ${sites.join(", ")}. A blank space beneath each site is available for the count. The map does not show distance.`,
    505, 203,
    `<text x='24' y='25' font-weight='bold'>${title}</text>
     <path d='M28 85h449' stroke='#637c8c' stroke-width='3'/>${marks}
     <circle cx='33' cy='187' r='5'/><text x='46' y='192'>Observation site</text>`);
}
const schoolMap = campusMap("atlas-school-tally", "School courtyard observation map",
  ["Bike Gate", "East Bench", "Water Station"]);
const fairMap = campusMap("atlas-fair-tally", "Community fair observation map",
  ["Ticket Tent", "Stage Gate", "Rest Area"]);

const park = "Alder Park grid: north is up and east is right. The dot key marks places. Gate B3, Pond B1, Garden C2, Shelter E3. A grid step between adjacent cell centers is 25 m in either direction.";
const harbor = "Harbor field trip grid: north is up, west is left, and the dot key marks places. Bus Stop D3, Museum D1, Ferry A3, Pier D4. A grid step between adjacent cell centers is 40 m in either direction.";
const coast = "Harbor Bend practice survey. The sketch marks dunes as an observation point and the ferry terminal as a built structure. Field notes: wind piles sand into dunes. Workers built a terminal where passengers board ferries. On the survey day, a strong wind blew along the shore.";
const valley = "Fern Valley practice survey. The sketch marks a floodplain beside the river and a greenhouse with a rectangle. Field notes: the river sometimes overflows onto the flat ground. Growers built the greenhouse to raise seedlings.";
const school = "Courtyard practice log, Tuesday, 12:10–12:20. Three observers watched at the same time, one per map site. Each counted every cup already on the ground at the start, once: Bike Gate 2, East Bench 6, Water Station 4. A tally stroke can stand for one counted cup.";
const fair = "Community fair practice log, Saturday, 10:00–10:10. Three observers watched at the same time, one at each site. Each counted people once as they joined that site's line: Ticket Tent 7, Stage Gate 3, Rest Area 5. Use one symbol per visitor at the corresponding map site.";

function modes(source: string, cues: Access): NonNullable<Activity["adaptations"]> {
  const [supported, low, nonverbal, tactile] = cues;
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: `${source}\n\n${supported}`, responseMode: "selection",
        supports: ["keep the source in view", "reveal the decision in separate steps"],
      },
      LOW_VERBAL: {
        prompt: `${source}\n\n${low}`, responseMode: "selection",
        supports: ["one short cue at a time", "point, tap, or use a device to respond"],
      },
      NON_VERBAL: {
        prompt: `${source}\n\n${nonverbal}`, responseMode: "selection",
        supports: ["use a stable option order", "accept a deliberate gaze, point, or confirmed partner scan"],
      },
      PRE_SYMBOLIC: {
        prompt: `${source}\n\n${tactile}`, responseMode: "selection",
        supports: ["large boards or cards with fixed textures; no loose pieces", "record only a deliberate choice"],
      },
    },
  };
}

function model(
  id: string, skillId: string, title: string, phase: "instruction" | "reteach",
  asset: Asset, source: string, prompt: string, cues: Access,
): Activity {
  return {
    id, skillId, title, type: "narration", phase, difficulty: "intro",
    prompt: `${source}\n\n${prompt}`, assetRefs: [asset.id], adaptations: modes(source, cues),
    evidenceClaim: { demand: "unscored_expression", note: "Follow a worked example; record participation only." },
  };
}

interface Check {
  id: string;
  skill: string;
  title: string;
  phase: SelectionPhase;
  difficulty: DifficultyLevel;
  asset: Asset;
  source: string;
  prompt: string;
  labels: readonly [string, string, string];
  key: 0 | 1 | 2;
  note: string;
  rubric?: Rubric;
  context?: string;
}

function check(item: Check, cues: Access): Activity {
  return {
    id: item.id, skillId: item.skill, title: item.title,
    type: item.phase === "summative" ? "tap" : "multiple_choice",
    phase: item.phase, difficulty: item.difficulty, assetRefs: [item.asset.id],
    prompt: `${item.source}\n\n${item.prompt}`,
    choices: item.labels.map((label, index) => ({ id: `pick-${index + 1}`, label, correct: item.key === index })),
    adaptations: modes(item.source, cues),
    evidenceClaim: { demand: "recognition", note: item.note },
    ...(item.rubric ? { rubric: item.rubric } : {}),
    ...(item.context ? { tags: [`context:${item.context}`] } : {}),
  };
}

function criterion(
  id: string, description: string, emerging: string, developing: string, secure: string,
): RubricCriterion {
  return {
    id, description,
    levels: [
      { score: 0, label: "Emerging", descriptor: emerging },
      { score: 1, label: "Developing", descriptor: developing },
      { score: 2, label: "Secure", descriptor: secure },
    ],
  };
}

function construct(
  id: string, skillId: string, title: string, asset: Asset, source: string,
  prompt: string, supported: string, rubric: Rubric, note: string,
): Activity {
  return {
    id, skillId, title, type: "draw", phase: "independent_practice", difficulty: "core",
    assetRefs: [asset.id], prompt: `${source}\n\n${prompt}`, rubric,
    evidenceClaim: { demand: "independent_generation", note },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: { SUPPORTED: {
        prompt: `${source}\n\n${supported}`, responseMode: "drawing",
        supports: ["leave the map and source record available", "offer a blank map outline without plotted answers"],
      } },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "geography-3-5-fall-2026",
  title: "Atlas Geography: Grades 3–5",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "3",
  skillGraphRefs: ["ncge-geography-3-12", "k12w2-geography-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-06T00:00:00Z",
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 7000 },
  levelAdaptations: {
    STANDARD: {
      description: "Read and draw maps, distinguish physical and human features, and map comparable observations.",
      supports: ["maps with labeled keys", "practice survey and field logs"], responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Read one map element or observation at a time. Keep the learner's route, category, or mapped count their own.",
      supports: ["separate map reading from the response", "blank workspaces"], responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use short action cues with the complete map or record. Respond by picking a place, comparison, or mapped result.",
      supports: ["pause between cue and response", "read options aloud on request"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Keep options fixed so a learner can indicate a map reading or judgment by gaze, point, or partner scan.",
      supports: ["neutral partner scan", "access device or agreed signal"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Model the map or evidence on a large tactile board. Facilitate a deliberate choice among complete options.",
      supports: ["secured textures on full-size boards", "no loose pieces", "wait and verify the learner's chosen signal"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [parkMap, harborMap, coastSketch, valleySketch, schoolMap, fairMap],
  activities: [
    // Grade 3: use a grid, north arrow, legend, and scale to read a map.
    model(
      "atlas35-grid-model", mapSkill, "Read a park map from its key", "instruction", parkMap, park,
      "Find the gate by matching its dot to the key. Read the column header B and the row label 3: B3. To find the pond, follow column B from row 3 to row 1. That is two steps north. The scale says 25 m per step, so the straight-line distance is 50 m.",
      [
        "Match the dot to the key first. Trace Gate B3 to Pond B1 along column B. Touch the 25 m scale bar and count that length twice.",
        "Gate dot. Pond dot. Trace two steps north. Two lengths of 25 m make 50 m.",
        "Watch or feel the partner trace the two grid intervals from gate to pond. Signal to repeat the trace or move on.",
        "Facilitator: offer a large raised grid with attached place markers and a fixed one-step scale bar. Name and trace the two intervals north. Invite the learner to request a repeat with their agreed signal.",
      ],
    ),
    check({
      id: "atlas35-grid-guided", skill: mapSkill, title: "Guide a visitor from the gate",
      phase: "guided_practice", difficulty: "intro", asset: parkMap, source: park,
      prompt: "Start on the gate dot. Stay in its row and go toward Shelter E3. In which direction do you move?",
      labels: ["South", "East", "West"], key: 1,
      note: "Recognizes the direction of a move from a fixed start by using the north-up grid.",
    }, [
      "Touch the gate and shelter dots. They share a row, so compare the columns. Which direction does the map give?",
      "Gate to shelter. Same row. Find the direction.",
      "Keep gate and shelter dots marked. Ask for the direction from gate to shelter, then scan each option in order.",
      "Facilitator: show the gate and shelter with fixed raised dots. Ask which way to go from gate to shelter. Scan full-size direction cards with arrows without tracing the move.",
    ]),
    check({
      id: "atlas35-grid-practice", skill: mapSkill, title: "Measure a park map interval",
      phase: "independent_practice", difficulty: "core", asset: parkMap, source: park,
      prompt: "A volunteer measures directly from Gate B3 to Shelter E3. What is the straight-line distance in metres?",
      labels: ["100 m", "25 m", "75 m"], key: 2,
      note: "Recognizes the correct distance estimate; drawing work separately shows how the scale was used.",
    }, [
      "Count the intervals from Gate B3 to Shelter E3, rather than the dots. Use the scale to select the distance.",
      "Gate to shelter. Count gaps. Use 25 m for each gap.",
      "Keep the scale bar available. Ask for the direct gate-to-shelter distance. Let the learner review the two dots and choose.",
      "Facilitator: show the fixed map and one-step raised scale. Ask how far it is directly from gate to shelter. Read the three distances at the same pace without counting gaps for the learner.",
    ]),
    construct(
      "atlas35-grid-draw", mapSkill, "Make a route note for the park guide", parkMap, park,
      "Sketch the row that contains the gate and shelter. Label both places and show the direction from the shelter to the gate. Mark the grid intervals between them and write the straight-line distance in metres.",
      "Start with a blank row of five equally spaced cells. Add the two places from the map. Draw an arrow from the shelter to the gate. Mark the intervals and write the distance in metres.",
      { criteria: [
        criterion("direction", "Map the two places and direction from shelter to gate.",
          "The two places are missing or the direction cannot be read.",
          "Both places are placed correctly but the arrow is missing or reversed.",
          "Both places are on row 3 in columns E and B and the arrow points west from shelter to gate."),
        criterion("distance", "Show the scale conversion.",
          "The work has no usable distance or grid intervals.",
          "The work shows three intervals or 75 m, but does not connect both.",
          "The work connects three 25 m intervals to a straight-line distance of 75 m."),
      ] },
      "The learner constructs the direction and scale record using the source map.",
    ),
    check({
      id: "atlas35-grid-check", skill: mapSkill, title: "Check a map reader's count",
      phase: "formative_check", difficulty: "core", asset: parkMap, source: park + " A new sign will go at A2.",
      prompt: "Which count describes the straight line from Garden C2 to the sign?",
      labels: ["2 gaps at 25 m", "3 dots at 25 m", "1 gap at 25 m"], key: 0,
      note: "Recognizes that the scale measures intervals between place positions.",
    }, [
      "Check the stretch from column C to column A. Find the option that counts gaps rather than positions.",
      "Garden to sign. Find the correct gap count.",
      "Ask for a count of the steps from garden to sign. Scan each count and its unit together, and give time to check the map.",
      "Facilitator: mark the proposed sign at A2 on the raised grid. Offer the one-step scale and ask which count describes the line from garden to sign. Read the three counts as printed.",
    ]),
    model(
      "atlas35-grid-reteach", mapSkill, "Separate steps from marked points", "reteach", parkMap, park,
      "A reader counted B3, C3, D3, and E3 as four steps. These are four positions. Trace only the gaps: B3 to C3, C3 to D3, and D3 to E3. The gate and shelter are three steps apart, so the direct distance is 75 m. That does not tell us the length of a winding path.",
      [
        "Point to a position, then touch the blank space to the next position. Trace the three spaces on row 3 and read 25 m for each one.",
        "Four positions. Three gaps. Each gap is 25 m.",
        "Watch or feel each gap as the facilitator traces it once. Signal whether to replay the first or the whole row.",
        "Facilitator: on a full-size raised row, pause on a fixed position, then slowly trace the interval to the next. Model all three gaps and say that the scale counts gaps.",
      ],
    ),
    check({
      id: "atlas35-grid-transfer", skill: mapSkill, title: "Read a map with a different scale",
      phase: "transfer", difficulty: "stretch", asset: harborMap, source: harbor, context: "harbor-field-trip",
      prompt: "Starting at the bus stop, go directly to the ferry. Which note gives both the direction and the straight-line distance?",
      labels: ["North, 120 m", "West, 75 m", "West, 120 m"], key: 2,
      note: "Recognizes a direction and applies the harbor map's scale in a new context.",
    }, [
      "Check the direction from bus stop to ferry first. Then count the gaps and use this map's 40 m scale.",
      "Bus stop to ferry. Find the direction. Use 40 m per gap.",
      "Ask for the direction and direct distance from bus stop to ferry. Read each option as a pair; let the learner revisit the map or scale before selecting.",
      "Facilitator: present the raised harbor grid and its 40 m scale. Ask for direction and direct distance from bus stop to ferry. Read both parts of each option without tracing the route.",
    ]),
    check({
      id: "atlas35-grid-summative", skill: mapSkill, title: "Check a field trip map note",
      phase: "summative", difficulty: "core", asset: harborMap, source: harbor,
      prompt: "Which entry correctly describes the pier's direction and straight-line distance from the bus stop?",
      labels: ["North, 40 m", "South, 40 m", "South, 80 m"], key: 1,
      note: "The selected entry shows recognition of the direction and the correct distance scale.",
      rubric: { criteria: [
        criterion("direction", "Recognize direction from the bus stop.",
          "No readable direction is selected.", "A direction is selected but it reverses the map relationship.",
          "The selected entry places the pier south of the bus stop."),
        criterion("scale", "Recognize distance between adjacent centers.",
          "No readable distance is selected.", "The entry uses two 40 m steps.",
          "The selected entry uses one 40 m step."),
      ] },
    }, [
      "Compare the bus stop and pier row numbers to work out direction. Then use the number of gaps to choose the direct distance from the bus stop to the pier.",
      "Bus stop to pier. Pick direction plus distance.",
      "Ask for the direction and direct distance from bus stop to pier. Scan each pair together; accept a deliberate signal for one full entry.",
      "Facilitator: provide the raised map and matching tactile scale strip. Ask for direction and direct distance from bus stop to pier. Read all entries at the same pace without indicating a route.",
    ]),

    // Grade 4: describe physical and human characteristics using field evidence.
    model(
      "atlas35-place-model", placeSkill, "Read a field sketch and notes together", "instruction", coastSketch, coast,
      "Look at the dune dot and the note about wind moving sand. The dunes are a physical feature. Now match the terminal rectangle to the note about workers who built it. The terminal is a human feature. A description of Harbor Bend can include both details.",
      [
        "Find the dune label first and link it to the wind note. Then find the terminal label and its building note. Say or point to the two kinds of features.",
        "Dunes: wind shapes sand. Terminal: people built it. Find both on the sketch.",
        "Follow each sketch label to its field note. Signal to repeat a label or continue; speaking is optional.",
        "Facilitator: use a full-size relief board with a fixed rough sand patch and a fixed building outline. Name and describe each feature and point out its place on the sketch.",
      ],
    ),
    check({
      id: "atlas35-place-guided", skill: placeSkill, title: "Describe one feature of Harbor Bend",
      phase: "guided_practice", difficulty: "intro", asset: coastSketch, source: coast,
      prompt: "A park guide has room for one physical feature. Use the sketch and note about how each feature formed. Which detail should the guide include?",
      labels: ["Ferry terminal", "Boarding sign", "Sand dunes"], key: 2,
      note: "Recognizes a physical land feature from the formation clue and sketch.",
    }, [
      "Match the sketch labels to the notes. Choose the land feature shaped by a process described in the notes.",
      "Find the physical land feature. Use the field notes.",
      "Ask which name describes a physical land feature. Keep the sketch labels available and scan the names with no added hints.",
      "Facilitator: let the learner explore the coast board. Ask which option is a physical land feature. Read all three names at an even pace and confirm the indicated choice.",
    ]),
    check({
      id: "atlas35-place-practice", skill: placeSkill, title: "Link a built feature to its use",
      phase: "independent_practice", difficulty: "core", asset: coastSketch, source: coast,
      prompt: "What human feature belongs in a description of this place, and what do people use it for?",
      labels: ["Terminal: board", "Dune: buy tickets", "Coast: raise crops"], key: 0,
      note: "Recognizes a built feature and its documented purpose.",
    }, [
      "First identify the built feature in the survey. Then select the use the note gives for it.",
      "Built feature. How is it used? Choose the pair.",
      "Ask which pair names a built feature and its use. Read each pair with both survey notes available for checking.",
      "Facilitator: let the learner feel the fixed textures. Ask which pair names a built feature and its use. Read each card without touching its corresponding map feature during the scan.",
    ]),
    construct(
      "atlas35-place-draw", placeSkill, "Make a two-feature field sketch", valleySketch, valley,
      "Make a sketch or labeled record of the river area. Mark one physical feature and one human feature at their indicated spots. For each, add a field-note clue that explains the label.",
      "On a blank sketch outline, put one feature at each spot. Add a Physical or Human label and one reason from the survey to each feature.",
      { criteria: [
        criterion("physical-feature", "Locate and describe the floodplain.",
          "The record does not identify the floodplain.",
          "It identifies the floodplain but gives no relevant feature clue or puts it away from the river.",
          "It places the floodplain by the river and explains that river water sometimes covers the flat ground."),
        criterion("human-feature", "Locate and describe the greenhouse.",
          "The record does not identify the greenhouse.",
          "It identifies the greenhouse without a clue showing it is human-built.",
          "It maps the greenhouse at the rectangle and says growers built it or use it to raise seedlings."),
      ] },
      "A labeled sketch or record connects the learner's own physical and human descriptions to the supplied evidence.",
    ),
    check({
      id: "atlas35-place-check", skill: placeSkill, title: "Separate weather from climate evidence",
      phase: "formative_check", difficulty: "core", asset: coastSketch, source: coast,
      prompt: "The survey mentions one windy day. Which statement describes Harbor Bend without claiming more than the survey shows?",
      labels: ["Windy that day", "Windy all year", "Calm every day"], key: 0,
      note: "Recognizes the difference between a dated observation and a long-term claim about a place.",
    }, [
      "Find how much time the field note covers. Choose the claim that fits that period.",
      "One survey day. Which weather claim fits?",
      "Keep the one-day note visible. Ask which weather claim the notes support, then scan the options without stressing a choice.",
      "Facilitator: pair the survey notes with a full-size single-day card. Ask which weather claim fits the record. Scan all options without a leading gesture.",
    ]),
    model(
      "atlas35-place-reteach", placeSkill, "Look past the material",
      "reteach", coastSketch, coast,
      "A learner says the ferry terminal is physical because it is beside the coast. Place can give us a clue about use, but it does not tell us who made the feature. The survey says workers built the terminal. Nearby, wind moved sand to shape the dunes. The field notes help us sort both features.",
      [
        "Compare the terminal's location with how it was made. Use the building note to explain Human and the wind note to explain Physical.",
        "Coast is location. Workers built the terminal. Wind shaped the dunes.",
        "Follow each label as the partner separates location from formation or construction. Signal to repeat either example.",
        "Facilitator: trace the terminal and coast on the same large sketch. Read both notes. Model a two-column mat by matching the terminal to Built and the dunes to Shaped by nature.",
      ],
    ),
    check({
      id: "atlas35-place-transfer", skill: placeSkill, title: "Describe an inland river valley",
      phase: "transfer", difficulty: "stretch", asset: valleySketch, context: "inland-river-valley",
      source: valley + " Three guide entries: Entry A: greenhouse, then river. Entry B: floodplain, then greenhouse. Entry C: river, then flat ground.",
      prompt: "Which note describes a physical feature first and a human feature second at Fern Valley?",
      labels: ["Entry A", "Entry B", "Entry C"], key: 1,
      note: "Recognizes a physical land feature and a human-built structure in a new place.",
    }, [
      "Use the two field clues to check which kind of feature comes first and which comes second in each entry.",
      "Physical first. Human second. Pick an entry.",
      "Ask for a physical feature first and a human feature second. Read each pair in order, with the field notes in view.",
      "Facilitator: share the full-size relief sketch. Ask which pair gives a physical feature before a human one. Scan all pairs with the same pause.",
    ]),
    check({
      id: "atlas35-place-summative", skill: placeSkill, title: "Verify a description of Fern Valley",
      phase: "summative", difficulty: "core", asset: valleySketch,
      source: valley + " Three proposed entries: Field note A says growers built the floodplain and the river formed the greenhouse. Field note B says the river sometimes covers the floodplain and winds built the greenhouse. Field note C says the river sometimes covers the floodplain and growers built the greenhouse.",
      prompt: "Which field note correctly describes both a physical feature and a human feature?",
      labels: ["Field note A", "Field note B", "Field note C"], key: 2,
      note: "The selected field note shows recognition of physical and human characteristics, with evidence for both.",
      rubric: { criteria: [
        criterion("river-clue", "Recognize the survey description of the floodplain.",
          "No description of the floodplain is selected.", "A description is selected but attributes the floodplain to construction.",
          "The selected description says the river sometimes covers the floodplain."),
        criterion("built-clue", "Recognize the origin of the greenhouse.",
          "No greenhouse description is selected.", "The selected description attributes the greenhouse to the river or wind.",
          "The selected description says growers built the greenhouse."),
      ] },
    }, [
      "Check the floodplain part of each note first. Then check the greenhouse part before selecting one whole note.",
      "Check river clue. Check greenhouse clue. Pick one note.",
      "Ask which note describes both features accurately. Keep the survey available and scan one complete note at a time.",
      "Facilitator: let the learner review both full-size feature markers. Ask which note describes both accurately, then scan the notes neutrally before discussing evidence.",
    ]),

    // Grade 5: map a local issue from comparable counts, then qualify the result.
    model(
      "atlas35-tally-model", tallySkill, "Turn a count into a mapped symbol", "instruction", schoolMap, school,
      "On a sample copy of the courtyard map, start at Bike Gate. Its log count is two. Draw two short strokes in that site's box. Add a legend: one stroke means one cup counted. Repeat the same rule for East Bench and Water Station. Using one rule makes the sites comparable.",
      [
        "Find Bike Gate on the map before looking up its count. Model two strokes, then show how the legend tells the reader what one stroke means.",
        "Find Bike Gate. Log says two. Mark two strokes. One stroke means one cup.",
        "Follow the two strokes at Bike Gate and the one-stroke key. Signal to repeat the map location or the legend.",
        "Facilitator: show a full-size three-site board and a separate large practice panel with two raised strokes fixed in place. Model matching Bike Gate's two cups to two strokes.",
      ],
    ),
    check({
      id: "atlas35-tally-guided", skill: tallySkill, title: "Use the same key at each site",
      phase: "guided_practice", difficulty: "intro", asset: schoolMap, source: school,
      prompt: "On the courtyard map, what belongs in the Water Station box if each stroke means one counted cup?",
      labels: ["Six strokes", "Two strokes", "Four strokes"], key: 2,
      note: "Recognizes the mapped count for the site named in the observation log.",
    }, [
      "Find Water Station on the map, then find its line in the log. Match that count to the one-stroke rule.",
      "Water Station. Read its count. Pick the matching strokes.",
      "Ask how many strokes represent the Water Station count. Keep the key and site visible while scanning the three counts.",
      "Facilitator: mark Water Station with a fixed texture on the full map. Ask which set matches its count. Offer equal-sized boards with the three stroke patterns and allow exploration before a choice.",
    ]),
    check({
      id: "atlas35-tally-practice", skill: tallySkill, title: "Find the highest mapped count",
      phase: "independent_practice", difficulty: "core", asset: schoolMap,
      source: school + " A draft map uses one stroke per cup: Bike Gate has 2 strokes, East Bench has 6, and Water Station has 4.",
      prompt: "Which labeled site should the map reader mark as having the most cups in this observation?",
      labels: ["East Bench", "Water Station", "Bike Gate"], key: 0,
      note: "Recognizes the observed hotspot from three mapped counts with a consistent key.",
    }, [
      "Compare the three stroke counts, then find the location that matches the greatest count.",
      "Read the mapped counts. Find the site with most cups.",
      "Present each count next to its marker. Ask which site has the most cups, and scan the site choices in their displayed order.",
      "Facilitator: prepare the tactile draft map with three fixed stroke groups. Ask which site had the most cups. Let the learner check all groups and choose one site.",
    ]),
    construct(
      "atlas35-tally-draw", tallySkill, "Draw a courtyard cup-count map", schoolMap, school,
      "Copy or sketch the three labeled sites. Plot each count using the same symbol rule and add a legend. Mark the site with the most cups in this sample. Add one note about when or what this count did not cover.",
      "Start from the three-site outline. Add each site's marks using one symbol rule, then draw a legend for it. Circle the site with the greatest count and add a short note: ‘This count does not tell us ...’",
      { criteria: [
        criterion("mapped-counts", "Plot three counts at the correct sites with a consistent key.",
          "Fewer than two counts can be read from the map.",
          "Two counts match their sites, or all counts match but the legend is missing or unclear.",
          "Bike Gate has 2, East Bench has 6, and Water Station has 4 represented consistently with an accurate key."),
        criterion("hotspot", "Identify the highest site in the observation.",
          "The map marks no highest site.", "It marks more than one site or gives no identifiable location.",
          "It identifies East Bench as the single highest site in the sample."),
        criterion("observation-limit", "Name a valid limitation of the observation.",
          "No limit is stated, or the response treats the count as true at all times.",
          "It acknowledges a limited sample but gives no specific boundary.",
          "It notes a valid limit, such as no observations at other times, other days, or other sites."),
      ] },
      "The learner plots three counts, supplies a legend, locates a hotspot, and records a limitation.",
    ),
    check({
      id: "atlas35-tally-check", skill: tallySkill, title: "Check whether the counts can be compared",
      phase: "formative_check", difficulty: "core", asset: schoolMap,
      source: school + " Another team proposes three plans for a follow-up: Same Time counts cups at all three sites when the same break starts. Different Times counts at three different breaks. Mixed Items counts cups at two sites and wrappers at the third.",
      prompt: "Which plan would make a fair comparison among the three sites on the follow-up map?",
      labels: ["Different Times", "Same Time", "Mixed Items"], key: 1,
      note: "Recognizes comparable timing and item definitions before mapping counts.",
    }, [
      "Check what each plan counts and when. Select the plan that holds both rules steady across the sites.",
      "Same item? Same time? Check each plan, then choose.",
      "Ask which plan gives a fair comparison. Read each plan's item and time together, with site names kept in the same order.",
      "Facilitator: use a large cup photo card and one break cue board as references. Ask which plan gives a fair comparison. Scan all plans equally without matching the references to an answer.",
    ]),
    model(
      "atlas35-tally-reteach", tallySkill, "Keep the conclusion inside the sample",
      "reteach", schoolMap, school,
      "A note says ‘East Bench always has the most cups.’ Place the counts on the map again and circle East Bench. Six is greatest in this observation. Now check the log date and time: the class has no count from later that day or from another day. Revise the note to ‘East Bench had the most cups counted at the start of Tuesday's survey.’",
      [
        "Compare the three counts and find the highest. Underline the date and start time. Use that time boundary when you describe the result.",
        "East Bench had most in this count. Other times are unknown.",
        "Follow the marker from the East Bench count to the dated log. Signal if you want to revisit either detail.",
        "Facilitator: trace the East Bench location and the single dated entry on separate full-size panels. Model the limited statement and pause for a continuation signal.",
      ],
    ),
    check({
      id: "atlas35-tally-transfer", skill: tallySkill, title: "Map where a fair gets busy",
      phase: "transfer", difficulty: "stretch", asset: fairMap, source: fair + " Three proposed maps use one mark per visitor. Map A shows Ticket 5, Stage 7, Rest 3. Map B shows Ticket 7, Stage 3, Rest 5. Map C shows Ticket 7, Stage 5, Rest 3.",
      context: "community-fair-observation",
      prompt: "Which proposed map records each count at the correct site?",
      labels: ["Map A", "Map B", "Map C"], key: 1,
      note: "Recognizes correctly plotted counts across three sites in a new map and observation context.",
    }, [
      "Check Ticket Tent, then Stage Gate, then Rest Area against each proposed map. Choose the map that matches all three.",
      "Read three site counts. Pick the map with all three right.",
      "Keep the map and log available. Ask which proposed map matches all three counts. Read each map's sites and counts in the same order.",
      "Facilitator: offer the tactile base map with three fixed markers. Ask which proposed pattern matches the full log. Scan each pattern neutrally and confirm the choice.",
    ]),
    check({
      id: "atlas35-tally-summative", skill: tallySkill, title: "Review the fair map before publishing",
      phase: "summative", difficulty: "core", asset: fairMap,
      source: fair + " The fair map has seven visitor marks at Ticket Tent, three at Stage Gate, and five at Rest Area. Three captions are proposed. Caption A: The most people joined the line at Ticket Tent during the observation; other times were not observed. Caption B: The most people joined the line at Rest Area during the observation; other times were not observed. Caption C: Ticket Tent is always busiest.",
      prompt: "Which caption identifies the highest count and stays within the evidence?",
      labels: ["Caption A", "Caption B", "Caption C"], key: 0,
      note: "The selected caption shows recognition of the mapped hotspot and a real sampling limit.",
      rubric: { criteria: [
        criterion("observed-hotspot", "Recognize where the highest count occurs.",
          "No site is selected.", "The selected caption names Rest Area instead of the highest site.",
          "The selected caption names Ticket Tent as the site with the most people joining its line during the observation."),
        criterion("scope", "Recognize what the ten-minute survey supports.",
          "The caption generalizes to all times.", "A time reference is attempted but does not connect to the actual observation.",
          "The caption limits the finding to the observation and notes that other times were not observed."),
      ] },
    }, [
      "Find the largest count, then reread the observation time. Check both details in the caption you pick.",
      "Find the highest count. Pick a caption about this count only.",
      "Ask which caption names the highest count for the observed time only. Keep the log visible and read each whole caption.",
      "Facilitator: offer the full fair tally in large print or raised strokes. Ask which caption names the highest site just for the observed time. Scan all captions equally.",
    ]),
  ],
};

export const geography35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: "2026-11-06T00:00:00Z",
  standards: [mapSkill, placeSkill, tallySkill],
  releaseNotes:
    "AI-authored candidate for curriculum-owner review. Learners read a scaled map, describe physical and human features from field evidence, and map comparable observation counts.",
});
