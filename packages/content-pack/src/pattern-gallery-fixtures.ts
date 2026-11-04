import { P4_ACTIVITY_KINDS } from "./science-engine.js";
import { P4_SCENE_GALLERY_INPUTS } from "./scenes/p4-science.js";
import { LITERACY_SCENES, P4_SCIENCE_SCENES, P5_SCIENCE_SCENES } from "./scenes/index.js";
import { projectSceneForClient } from "./scene-client.js";
import { P7_SCENE_INPUTS } from "./scenes/p7.js";
import { P3_MODES, P3_SKILLS } from "./scenes/math-workbenches.js";
import { NOVA_EXEMPLARS } from "./nova-exemplars.js";
import { PATTERN_COVERAGE } from "./pattern-coverage.js";
import {
  WHOLE_LEARNER_GALLERY_FIXTURES,
  WHOLE_LEARNER_GALLERY_SKILL_IDS,
} from "./whole-learner-exemplars.js";

export const GALLERY_CARD_SKILL_IDS = {
  ...WHOLE_LEARNER_GALLERY_SKILL_IDS,
  "kit-frame": ["ccss-math.3.OA.A.1"],
  "kit-canvas": ["ccss-math.5.G.A.1"],
  "kit-slider": [],
  "kit-stepper": ["ccss-math.K.CC.A.1"],
  "kit-number": ["ccss-math.3.NF.A.1"],
  "kit-data": ["ccss-math.6.SP.B.5"],
  "kit-sim": ["ngss.2-PS1-4"],
  "kit-sort": [],
  "kit-sequence": ["ngss.3-LS1-1"],
  "band-fracline": ["ccss-math.3.NF.A.1"],
  "band-angle": ["ccss-math.8.G.B.7"],
  "band-balance": ["ccss-math.6.EE.B.5"],
  "band-coordplot": ["ccss-math.5.G.A.1"],
  "band-evidence": ["ccss-ela.4.RI.2"],
  "band-funcgraph": ["ccss-math.8.F.A.1"],
  "p4-fairtest": [],
  "p4-particles": [],
  "p4-atoms": [],
  "p4-forces": ["ngss.K-PS2-1", "ngss.3-PS2-1", "ngss.MS-PS2-2.g7"],
  "p4-wave": [],
  "p4-circuit": [],
  "p4-linkdiagram": ["ngss.MS-ESS1-1.g8", "ngss.MS-ETS1-2"],
  "p4-labeldiagram": [],
  "p4-design": ["ngss.MS-ETS1-2", "ngss.HS-ETS1-2.stem"],
  "p4-lever": ["ngss.MS-ETS1-2", "ngss.HS-ETS1-2.stem"],
  "p4-orbit": ["ngss.MS-ESS1-1.g8"],
  "p4-punnett": [],
  "p4-observe": [],
  "literacy-compose-k5": ["ccss.writing.k.w.1"],
  "literacy-compose-revise": ["ccss.writing.1.w.5"],
  "literacy-organizer-k5": ["ccss.writing.k.w.1"],
  "literacy-organizer-68": ["ccss.writing.1.w.5"],
  "literacy-organizer-912": ["ccss.writing.11.w.5"],
  "literacy-trace-latin": ["ccss.writing.k.w.1"],
  "literacy-trace-cjk": ["actfl.nl.com.greet"],
  "literacy-trace-arabic": ["actfl.nl.com.greet"],
  "literacy-soundbox-k5": ["ccss.ela.k.rf.2"],
  "literacy-reader-print-k5": ["ccss.ela.k.rf.3"],
  "literacy-reader-decodable-es": ["ccss.ela.2.rf.4"],
  "literacy-reader-culture": ["actfl.nl.cultures.product"],
  "literacy-annotate-context": ["ccss.ela.k.rl.1"],
  "literacy-annotate-theme": ["ccss.ela.3.rl.2"],
  "literacy-annotate-literary": ["ccss.ela.rl.9-10.4"],
  "literacy-listen-pick": ["ccss.ela.k.rf.2"],
  "literacy-listen-minimal": ["ccss.ela.k.rf.2"],
  "literacy-listen-match-es": ["actfl.nl.interp.menu"],
  "literacy-rehearse-mirror": ["asha.early.vocab.core"],
  "literacy-rehearse-retell": ["asha.early.narrate.event"],
  "literacy-rehearse-present": ["asha.school.narr.expos"],
  "literacy-rehearse-interview": ["asha.speech.9.audience"],
  "literacy-converse-turns": ["asha.early.convo.turn"],
  "literacy-converse-fr": ["actfl.il.inters.10"],
  "literacy-listen-match-es-k5": ["actfl.nl.interp.menu"],
  "literacy-organizer-timeline-es": ["actfl.nl.com.ask"],
  "literacy-compose-es": ["actfl.il.present.10"],
  "stage-register": ["ccss-math.K.CC.B.5"],
  "sci-scilab": ["ngss.HS-PS1-1"],
  "sci-atom": ["ngss.HS-PS1-1"],
  "sci-periodic": ["ngss.HS-PS1-1"],
  "sci-bonding": ["ngss.HS-PS1-1"],
  "sci-balance-eq": ["ngss.HS-PS1-7"],
  "sci-stoich": ["ngss.HS-PS1-7"],
  "sci-genetics": ["ngss.HS-LS3-2"],
  "sci-genetics-punnett": ["ngss.HS-LS3-2"],
  "sci-genetics-punnett-dihybrid": ["ngss.HS-LS3-2"],
  "sci-genetics-pedigree": ["ngss.HS-LS3-2"],
  "sci-genetics-codon": ["ngss.HS-LS3-2"],
  "sci-vectors": ["ngss.HS-PS2-1"],
  "sci-datasets": ["ngss.HS-ESS3-5"],
  "sci-scilab-ideal-gas": ["ngss.HS-PS1-1"],
  "sci-scilab-logistic-population": ["ngss.HS-LS2-4"],
  "sci-scilab-plate-spreading": ["ngss.HS-ESS2-4"],
  "domain-nova-ratio": [],
  "domain-sage-dec": [],
  "domain-sage-flu": [],
  "domain-sage-comp": [],
  "domain-sage-wri": [],
  "domain-echo-comm": [],
  "domain-pixel-code": [],
  "domain-muse-proc": [],
  "domain-spark-poe": [],
  "domain-chr-seq": [],
  "domain-chr-src": [],
  "domain-atl-map": [],
  "domain-cad-beat": [],
  "domain-cad-note": [],
  "domain-vig-hlth": [],
  "domain-ling-l": [],
  "domain-ling-r": [],
  "domain-ling-s": [],
  "domain-ling-w": [],
  "domain-frg-out": [],
  "domain-frg-proc": [],
  "domain-comp-seq": [],
  "domain-har-id": [],
  "domain-nova-wp": [],
  "domain-lang-sent": [],
  "domain-lang-tense": [],
} as const;

export const LITERACY_GALLERY_FIXTURES = [
  { cardId: "literacy-compose-k5", sceneId: "literacy-compose-sentence-k5" },
  { cardId: "literacy-compose-revise", sceneId: "literacy-compose-revise-68" },
  { cardId: "literacy-organizer-k5", sceneId: "literacy-organizer-story-k5" },
  { cardId: "literacy-organizer-68", sceneId: "literacy-organizer-essay-68" },
  {
    cardId: "literacy-organizer-912",
    sceneId: "literacy-organizer-research-912",
  },
  { cardId: "literacy-trace-latin", sceneId: "literacy-trace-latin-k5" },
  { cardId: "literacy-trace-cjk", sceneId: "literacy-trace-cjk-68" },
  { cardId: "literacy-trace-arabic", sceneId: "literacy-trace-arabic-68" },
  { cardId: "literacy-soundbox-k5", sceneId: "literacy-soundbox-segment-k5" },
  { cardId: "literacy-reader-print-k5", sceneId: "literacy-reader-print-k5" },
  {
    cardId: "literacy-reader-decodable-es",
    sceneId: "literacy-reader-decodable-es-68",
  },
  { cardId: "literacy-reader-culture", sceneId: "literacy-reader-culture-912" },
  {
    cardId: "literacy-annotate-context",
    sceneId: "literacy-annotate-context-k5",
  },
  { cardId: "literacy-annotate-theme", sceneId: "literacy-annotate-theme-68" },
  {
    cardId: "literacy-annotate-literary",
    sceneId: "literacy-annotate-literary-912",
  },
  { cardId: "literacy-listen-pick", sceneId: "literacy-listen-pick-k5" },
  { cardId: "literacy-listen-minimal", sceneId: "literacy-listen-minimal-68" },
  {
    cardId: "literacy-listen-match-es",
    sceneId: "literacy-listen-match-es-912",
  },
  {
    cardId: "literacy-rehearse-mirror",
    sceneId: "literacy-rehearse-mirror-k5",
  },
  {
    cardId: "literacy-rehearse-retell",
    sceneId: "literacy-rehearse-retell-k5",
  },
  { cardId: "literacy-converse-turns", sceneId: "literacy-converse-turns-68" },
  {
    cardId: "literacy-rehearse-present",
    sceneId: "literacy-rehearse-present-912",
  },
  {
    cardId: "literacy-rehearse-interview",
    sceneId: "literacy-rehearse-interview-912",
  },
  {
    cardId: "literacy-listen-match-es-k5",
    sceneId: "literacy-listen-match-es-k5",
  },
  {
    cardId: "literacy-converse-fr",
    sceneId: "literacy-converse-conversation-fr-68",
  },
  {
    cardId: "literacy-organizer-timeline-es",
    sceneId: "literacy-organizer-timeline-tense-68",
  },
  {
    cardId: "literacy-compose-es",
    sceneId: "literacy-compose-sentence-es-912",
  },
] as const;

const taskSupportHeader = {
  contractVersion: "task-support@v1",
  subjects: ["gallery.synthetic"],
  demand: "independent_generation",
  gradeBand: "K-2",
  language: { instruction: "en", target: "en", response: "en" },
  responseMethods: ["text"],
  readAloud: "permitted",
} as const;

function domainFixture(
  cardId: keyof typeof GALLERY_CARD_SKILL_IDS,
  schema: string,
  construct: string,
  payload: Record<string, unknown>,
) {
  return {
    cardId,
    schema,
    step: {
      id: `gallery-${cardId}`,
      stage: "practice",
      kind: "guided",
      prompt: `Synthetic ${construct} practice`,
      domainTask: {
        schema,
        construct,
        scored: true,
        itemRef: { itemKey: `gallery-${cardId}`, version: 1 },
        payload,
      },
    },
  } as const;
}

export const DOMAIN_TASK_GALLERY_FIXTURES = [
  domainFixture("domain-nova-ratio", "NOVA-RATIO@v1", "ratio", {
    rows: [{ cells: [2, 4, null] }],
    prompt: "Complete the table.",
  }),
  domainFixture("domain-sage-dec", "SAGE-DEC@v1", "decoding", {
    words: ["sun", "map"],
    target: "Read each word.",
  }),
  domainFixture("domain-sage-flu", "SAGE-FLU@v1", "fluency", {
    passage: "A small bird rests in a tree.",
    wordCount: 7,
  }),
  domainFixture("domain-sage-comp", "SAGE-COMP@v1", "comprehension", {
    passage: "Rain fills the pond.",
    questions: [{ q: "What fills the pond?", choices: ["Rain", "Sand"] }],
  }),
  domainFixture("domain-sage-wri", "SAGE-WRI@v1", "writing", {
    prompt: "Write one sentence about a garden.",
    minWords: 3,
  }),
  domainFixture("domain-echo-comm", "ECHO-COMM@v1", "communication", {
    prompt: "Choose a message.",
    choices: ["hello", "help"],
    aacBoard: ["hello", "help"],
  }),
  domainFixture("domain-pixel-code", "PIXEL-CODE@v1", "coding", {
    program: "move right",
    goal: "Reach the star.",
    execution: { status: "ok", stdout: "Reached the star." },
  }),
  domainFixture("domain-muse-proc", "MUSE-PROC@v1", "process", {
    medium: "Drawing",
    prompt: "Show one way to make a pattern.",
    unscoredReflection: true,
  }),
  domainFixture("domain-spark-poe", "SPARK-POE@v1", "prediction", {
    prediction: "The plant will grow.",
    observationRows: [{ day: "1", height: 2 }],
    explanation: "It has light and water.",
  }),
  domainFixture("domain-chr-seq", "CHR-SEQ@v1", "sequence", {
    events: ["Plant a seed", "Water the soil", "See a sprout"],
  }),
  domainFixture("domain-chr-src", "CHR-SRC@v1", "source-analysis", {
    sources: [
      {
        id: "source-a",
        title: "Garden notes",
        snippet: "The seed was planted on Monday.",
      },
    ],
  }),
  domainFixture("domain-atl-map", "ATL-MAP@v1", "mapping", {
    routeNodes: [
      { id: "start", label: "Start" },
      { id: "finish", label: "Finish" },
    ],
    textSteps: ["Start", "Finish"],
  }),
  domainFixture("domain-cad-beat", "CAD-BEAT@v1", "rhythm", {
    beats: 4,
    bpm: 80,
  }),
  domainFixture("domain-cad-note", "CAD-NOTE@v1", "notation", {
    notes: ["C", "D", "E"],
  }),
  domainFixture("domain-vig-hlth", "VIG-HLTH@v1", "wellbeing", {
    topic: "Taking a break",
    choices: ["Stretch", "Breathe"],
    unscoredParticipation: true,
  }),
  domainFixture("domain-ling-l", "LING-L@v1", "listening", {
    audioScript: "The blue kite is high.",
    prompt: "Listen to the sentence.",
  }),
  domainFixture("domain-ling-r", "LING-R@v1", "reading", {
    passage: "A red boat floats.",
    readAloudOff: true,
  }),
  domainFixture("domain-ling-s", "LING-S@v1", "speaking", {
    prompt: "Say hello.",
    targetUtterance: "Hello.",
  }),
  domainFixture("domain-ling-w", "LING-W@v1", "writing", {
    prompt: "Write a greeting.",
  }),
  domainFixture("domain-frg-out", "FRG-OUT@v1", "output", {
    sections: ["Plan", "Create", "Reflect"],
  }),
  domainFixture("domain-frg-proc", "FRG-PROC@v1", "process", {
    steps: ["Choose materials", "Make a model", "Share the result"],
  }),
  domainFixture("domain-comp-seq", "COMP-SEQ@v1", "sequence", {
    steps: ["Put on socks", "Put on shoes"],
  }),
  domainFixture("domain-har-id", "HAR-ID@v1", "feelings", {
    items: [
      { id: "calm", label: "Calm" },
      { id: "curious", label: "Curious" },
    ],
    multiAnswer: true,
    shareSkippable: true,
  }),
  domainFixture("domain-nova-wp", "NOVA-WP@v1", "word-problem", {
    ...taskSupportHeader,
    family: "word_problem",
    problem: {
      text: "Mina has 2 seeds and gets 1 more. How many seeds now?",
      segments: [
        { id: "start", text: "Mina has 2 seeds" },
        { id: "change", text: "gets 1 more" },
        { id: "question", text: "How many seeds now?" },
      ],
    },
    presentations: [
      {
        id: "original",
        kind: "original",
        text: "Mina has 2 seeds and gets 1 more. How many seeds now?",
      },
    ],
    stages: ["understand", "facts", "represent", "solve", "check"],
    representations: ["equation", "objects"],
    units: ["seeds"],
    allowNotEnoughInfo: false,
  }),
  domainFixture("domain-lang-sent", "LANG-SENT@v1", "sentence", {
    ...taskSupportHeader,
    family: "sentence",
    prompt: "Build a sentence about a bird.",
    stimulus: { kind: "idea", text: "A bird sings." },
    progression: "idea",
    tokens: [
      { id: "a", text: "A" },
      { id: "bird", text: "bird" },
      { id: "sings", text: "sings" },
    ],
  }),
  domainFixture("domain-lang-tense", "LANG-TENSE@v1", "tense", {
    ...taskSupportHeader,
    family: "tense",
    prompt: "Tell what happened yesterday.",
    stimulus: { kind: "event", text: "A learner walks to school." },
    phase: "meaning",
    target: { feature: "past", label: "Past", reference: "past" },
    time: { cue: "Yesterday" },
  }),
] as const;
const p4SceneById = new Map(P4_SCIENCE_SCENES.map((scene) => [scene.sceneId, scene]));

export const P4_PATTERN_GALLERY_FIXTURES = P4_ACTIVITY_KINDS.flatMap((kind) => {
  const scenes = P4_SCENE_GALLERY_INPUTS
    .filter(({ scene }) => scene.bandActivity?.kind === kind)
    .flatMap(({ density, code, scene }) => {
      const seededScene = p4SceneById.get(scene.sceneId);
      return seededScene ? [{ density, code, scene: seededScene }] : [];
  });
  return scenes.length ? [{ cardId: `p4-${kind}`, kind, scenes }] : [];
});

function scienceFixture(
  cardId: keyof typeof GALLERY_CARD_SKILL_IDS,
  sceneId: string,
) {
  const scene = P5_SCIENCE_SCENES.find(
    (candidate) => candidate.sceneId === sceneId,
  );
  if (!scene)
    throw new Error(`science gallery fixture scene "${sceneId}" is missing`);
  return { cardId, scene: projectSceneForClient(scene) };
}

export const SCIENCE_GALLERY_FIXTURES = [
  scienceFixture("sci-scilab", "p5-chemistry-gas-law"),
  scienceFixture("sci-atom", "p5-chemistry-atom-isotope"),
  scienceFixture("sci-periodic", "p5-chemistry-periodic-trend"),
  scienceFixture("sci-bonding", "p5-chemistry-vsepr-shape"),
  scienceFixture("sci-balance-eq", "p5-chemistry-balance-equation"),
  scienceFixture("sci-stoich", "p5-chemistry-stoichiometry-molarity"),
  scienceFixture("sci-genetics", "p5-biology-punnett"),
  scienceFixture("sci-genetics-punnett", "p5-biology-punnett"),
  scienceFixture(
    "sci-genetics-punnett-dihybrid",
    "p5-biology-punnett-dihybrid",
  ),
  scienceFixture("sci-genetics-pedigree", "p5-biology-pedigree"),
  scienceFixture("sci-genetics-codon", "p5-biology-codon-chain"),
  scienceFixture("sci-vectors", "p5-physics-free-body"),
  scienceFixture("sci-datasets", "p5-earth-hr-diagram"),
  scienceFixture("sci-scilab-ideal-gas", "p5-chemistry-gas-law"),
  scienceFixture(
    "sci-scilab-logistic-population",
    "p5-biology-population-capacity",
  ),
  scienceFixture(
    "sci-scilab-plate-spreading",
    "p5-earth-plate-spreading-model",
  ),
] as const;

const galleryRendererSuffixes: Record<string, readonly string[]> = {
  "kit-frame": ["WorkbenchFrame.tsx", "Stepper.tsx", "LocaleNumberInput.tsx"],
  "kit-canvas": ["InteractiveCanvas.tsx"],
  "kit-slider": ["ScanSlider.tsx"],
  "kit-stepper": ["Stepper.tsx"],
  "kit-number": ["LocaleNumberInput.tsx"],
  "kit-data": ["DataTableChart.tsx"],
  "kit-sim": ["SimControls.tsx"],
  "kit-sort": ["SortBins.tsx"],
  "kit-sequence": ["Sequencer.tsx"],
  "band-fracline": ["FractionLine.tsx"],
  "band-angle": ["AngleTool.tsx"],
  "band-balance": ["BalanceAlgebra.tsx"],
  "band-coordplot": ["CoordinatePlane.tsx"],
  "band-evidence": ["EvidenceHighlighter.tsx"],
  "band-funcgraph": ["FunctionGrapher.tsx"],
  "stage-register": ["StageScene.tsx"],
};

const sciencePatternByCard: Record<string, string> = {
  "sci-scilab": "P-SCILAB",
  "sci-scilab-ideal-gas": "P-SCILAB",
  "sci-scilab-logistic-population": "P-SCILAB",
  "sci-scilab-plate-spreading": "P-SCILAB",
  "sci-atom": "P-ATOM",
  "sci-periodic": "P-PERIODIC",
  "sci-bonding": "P-BONDING",
  "sci-balance-eq": "P-BALANCEEQ",
  "sci-stoich": "P-STOICH",
  "sci-genetics": "P-GENETICS",
  "sci-genetics-punnett": "P-GENETICS",
  "sci-genetics-punnett-dihybrid": "P-GENETICS",
  "sci-genetics-pedigree": "P-GENETICS",
  "sci-genetics-codon": "P-GENETICS",
  "sci-vectors": "P-VECTORS",
  "sci-datasets": "P-DATASETS",
};

const p4PatternByKind: Record<string, string> = {
  fairtest: "P-LAB",
  particles: "P-PARTICLE",
  atoms: "P-ATOMS",
  forces: "P-FORCE",
  wave: "P-WAVE",
  circuit: "P-CIRCUIT",
  linkdiagram: "P-DIAGRAM",
  labeldiagram: "P-LABEL",
  design: "P-DESIGN",
  lever: "P-LEVER",
  orbit: "P-SKY",
  punnett: "P-PUNNETT",
  observe: "P-OBSERVE",
};

const literacyPatternForScene = (scene: (typeof LITERACY_SCENES)[number]) => {
  const activity = scene.bandActivity;
  if (!activity) return [];
  if (activity.kind === "compose") {
    return [scene.tutor === "lingua" ? "P-LIT-COMPOSE-WL" : "P-LIT-COMPOSE"];
  }
  if (activity.kind === "organizer") {
    return [
      scene.tutor === "lingua"
        ? "P-LIT-ORGANIZER-TIMELINE-WL"
        : "P-LIT-ORGANIZER",
    ];
  }
  if (activity.kind === "trace") return ["P-LIT-TRACE"];
  if (activity.kind === "reader") return ["P-LIT-READER"];
  if (activity.kind === "soundbox") return ["P-LIT-SOUNDBOX"];
  if (activity.kind === "annotate") return ["P-LIT-ANNOTATE"];
  if (activity.kind === "listen") {
    return [
      scene.tutor === "lingua" ? "P-LIT-LISTEN-MATCH-WL" : "P-LIT-LISTEN",
    ];
  }
  if (activity.kind === "rehearse") {
    return [`P-LIT-REHEARSE-${activity.mode.toUpperCase()}`];
  }
  if (activity.kind === "converse") {
    return [
      `P-LIT-CONVERSE-${
        activity.mode === "conversation" ? "CONVERSATION" : "TURNS"
      }`,
    ];
  }
  return [];
};

const cardPatterns = new Map<string, Set<string>>();
const addCardPattern = (cardId: string, patternId: string) => {
  if (!PATTERN_COVERAGE.some((entry) => entry.id === patternId)) return;
  const patterns = cardPatterns.get(cardId) ?? new Set<string>();
  patterns.add(patternId);
  cardPatterns.set(cardId, patterns);
};

for (const [cardId, suffixes] of Object.entries(galleryRendererSuffixes)) {
  for (const pattern of PATTERN_COVERAGE) {
    if (
      pattern.web?.some((webPath) =>
        suffixes.some((suffix) => webPath.endsWith(suffix)),
      )
    ) {
      addCardPattern(cardId, pattern.id);
    }
  }
}

for (const fixture of LITERACY_GALLERY_FIXTURES) {
  const scene = LITERACY_SCENES.find(
    (item) => item.sceneId === fixture.sceneId,
  );
  for (const patternId of scene ? literacyPatternForScene(scene) : []) {
    addCardPattern(fixture.cardId, patternId);
  }
}

for (const fixture of P4_PATTERN_GALLERY_FIXTURES) {
  const patternId = p4PatternByKind[fixture.kind];
  if (patternId) addCardPattern(fixture.cardId, patternId);
}

for (const [cardId, patternId] of Object.entries(sciencePatternByCard)) {
  addCardPattern(cardId, patternId);
}

for (const fixture of [
  ...DOMAIN_TASK_GALLERY_FIXTURES,
  ...WHOLE_LEARNER_GALLERY_FIXTURES,
]) {
  for (const pattern of PATTERN_COVERAGE) {
    if ("schema" in pattern && pattern.schema === fixture.schema) {
      addCardPattern(fixture.cardId, pattern.id);
    }
  }
}

const p7PatternByKind: Record<string, string> = {
  timeline: "P-TIME",
  mapgrid: "P-MAP",
  program: "P-CODE",
};
for (const scene of P7_SCENE_INPUTS) {
  const kind = scene.bandActivity?.kind;
  const patternId = kind ? p7PatternByKind[kind] : undefined;
  if (patternId) addCardPattern(scene.sceneId, patternId);
}

for (const exemplar of NOVA_EXEMPLARS) {
  for (const pattern of PATTERN_COVERAGE) {
    if (
      pattern.id.startsWith("P2-") &&
      (pattern.exemplars as readonly string[]).includes(exemplar.skill)
    ) {
      addCardPattern(`nova-${exemplar.id}`, pattern.id);
    }
  }
}

const p3PatternByMode: Record<(typeof P3_MODES)[number], string> = {
  ratio: "P3-RATIO",
  rational: "P3-RATIONAL",
  equation: "P3-EQUATION",
  function: "P3-FUNCTION",
  geometry: "P3-GEOMETRY",
  statistics: "P3-DISTRIBUTION",
  probability: "P3-PROBABILITY",
  trigonometry: "P3-TRIG",
  proof: "P3-PROOF",
};
for (const mode of P3_MODES) {
  addCardPattern(`p3-${mode}`, p3PatternByMode[mode]);
  if (P3_SKILLS[mode]) {
    const pattern = PATTERN_COVERAGE.find(
      (entry) =>
        entry.id === p3PatternByMode[mode] &&
        (entry.exemplars as readonly string[]).includes(P3_SKILLS[mode]!),
    );
    if (pattern) addCardPattern(`p3-${mode}`, pattern.id);
  }
}

export const GALLERY_CARD_PATTERN_IDS = Object.fromEntries(
  [...cardPatterns.entries()].map(([cardId, patterns]) => [
    cardId,
    [...patterns].sort(),
  ]),
) as Readonly<Record<string, readonly string[]>>;
