/**
 * Concept bundle: plant and animal cells (Spark) — the flagship vertical
 * slice of the Child-Profile Adaptive Teaching pack (journey J1).
 *
 * STATUS: draft_pending_review. Authored for accuracy against the
 * distinctions J1(c) names, but NOT yet signed by a science content
 * reviewer; it serves only where the draft-content policy allows it and
 * never as qualified target instruction until a reviewer is recorded.
 *
 * Scope follows the middle-school cell-parts boundary used as an
 * ILLUSTRATIVE reference (NGSS MS-LS1-2: the cell as a whole system and the
 * primary role of the nucleus, chloroplasts, mitochondria, cell membrane and
 * cell wall; no biochemistry). It is not an assertion about any learner's
 * school curriculum.
 *
 * Accuracy rules this content keeps (and the bundle test enforces):
 *   - the membrane and the wall are different layers; plant cells have a
 *     membrane too, just inside the wall;
 *   - plant cells have mitochondria;
 *   - not every plant cell has chloroplasts (root cells usually do not);
 *   - "plant cells have walls, animal cells do not" is scoped to plants vs
 *     animals — cell walls are not exclusive to plants across all life;
 *   - the nucleus holds instructions; the "control center" analogy says
 *     where it stops being literal (it does not think);
 *   - diagrams are representative models.
 *
 * Arc (F3): concrete building-block idea → a few parts and their jobs →
 * plant/animal comparison → fresh independent application in a new context.
 */
import { createHash } from "node:crypto";
import type { ConceptContentBundle } from "./types.js";

export const CELLS_TARGET_SKILL_ID = "aivo.sci.cells.parts-functions";

const AUTHORED_BUNDLE_TEXT_VERSION = "science.cells.plant-animal@1";

const template: ConceptContentBundle["template"] = {
  id: "spark.plant-animal-cells.v1",
  tutorSlug: "spark",
  version: 1,
  skillCode: `${CELLS_TARGET_SKILL_ID} — Plant and animal cell parts and their jobs`,
  // K12-7 (trace defect D-2): the concept's target node id is the evidence
  // key. Without it the session's evidence fell back to the DISPLAY skillCode
  // above (graph-evidence.ts legacy key), which the planner's mastered set
  // and prerequisite walk never read — so a completed concept lesson could
  // not move the learner's state for this concept. Bridge steps already key
  // their own evidence through `constructId`.
  graphSkillIds: [CELLS_TARGET_SKILL_ID],
  difficultyBand: "on_grade",
  lesson: {
    title: "Plant and animal cells",
    objective: "Explain what a few cell parts do, and compare typical plant and animal cells.",
    why: "Every living thing you have ever seen — you, a tree, a mushroom on a log — is built from cells. Knowing their parts explains how living things stay alive.",
    already: ["Living things grow, use energy and respond to their surroundings", "Parts of a thing can each have a job"],
    byEnd: "You'll explain what the cell membrane, cell wall, nucleus, mitochondria and chloroplasts do, and tell how plant and animal cells are alike and different.",
    skillCode: `${CELLS_TARGET_SKILL_ID} — Plant and animal cell parts and their jobs`,
    steps: [
      { id: "cl1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "cl2", stage: "ready", kind: "mcq",
        prompt: "Warm-up: which of these is made of cells?",
        simplePrompt: "Which one is made of cells?",
        choices: [{ t: "A goldfish", e: "🐟", correct: true }, { t: "A rock", e: "🪨" }, { t: "A plastic toy", e: "🧸" }],
        reduced: [0, 1],
        hints: ["Which one is alive?"],
        anotherWay: "Only living things are made of cells. A goldfish is alive; a rock and a plastic toy are not.",
        feedbackRight: "Yes — living things are made of cells.",
        masteryDelta: 4,
        purpose: "entry_check",
        objectiveRole: "bridge",
        // Evidence for the "living things are made of cells" prerequisite.
        constructId: "ngss.MS-LS1-1.g6",
        brainWhy: "We start with something you already know about living things.",
      },
      {
        id: "cl3", stage: "learn", kind: "teach",
        title: "Cells: the building blocks of living things",
        prompt: "Every living thing is made of one or more cells.",
        vocab: ["cell — the smallest unit of a living thing that can carry out the jobs of life", "microscope — a tool that makes tiny things look bigger"],
        chunks: [
          "Every living thing is made of one or more cells. A cell is the smallest unit that can do the jobs of life: take in materials, use energy, and make more cells.",
          "Some living things are just one cell, like many bacteria. Your body is made of trillions of cells.",
          "Most cells are far too small to see without a microscope.",
          "A cell is a bit like a brick in a wall: many cells together build a living thing. But a brick is not alive — a cell is. That's where the comparison stops.",
        ],
        visual: { type: "scene", emoji: "🔬", caption: "Under a microscope: many tiny cells side by side" },
        readAloud: "Every living thing is made of one or more cells. A cell is the smallest unit that can do the jobs of life. Some living things are just one cell. Your body is made of trillions. Most cells are too small to see without a microscope.",
        hints: [],
        objectiveRole: "bridge",
        brainWhy: "Before the parts, we make sure the big idea is clear: living things are built from cells.",
      },
      {
        id: "cl4", stage: "learn", kind: "teach",
        title: "A few cell parts and their jobs",
        prompt: "Each part of a cell has a job. Here are three that plant AND animal cells share.",
        vocab: [
          "boundary — the edge that separates the inside of something from the outside",
          "cell membrane — the thin, flexible boundary around a cell",
          "nucleus — the part that holds the cell's instructions (DNA)",
          "mitochondria — parts that release energy from food for the cell to use",
        ],
        chunks: [
          "Cell membrane: a thin, flexible boundary around every cell. It controls what goes into and out of the cell.",
          "Nucleus: holds the cell's instructions, called DNA. People sometimes call it the cell's control center — but it doesn't think the way a brain does. It stores the instructions the cell uses.",
          "Mitochondria: release energy from food so the cell can do its jobs. Plant cells and animal cells both have mitochondria.",
        ],
        visual: {
          type: "passage",
          sentences: [
            "The cell membrane is the boundary around the cell.",
            "The nucleus holds the cell's instructions.",
            "Mitochondria release energy the cell can use.",
          ],
          terms: [
            { term: "boundary", gloss: "the edge between inside and outside" },
            { term: "membrane", gloss: "a thin, flexible boundary" },
          ],
        },
        readAloud: "Cell membrane: a thin boundary around every cell that controls what goes in and out. Nucleus: holds the cell's instructions, called DNA. Mitochondria: release energy from food for the cell. Plant and animal cells both have all three.",
        hints: [],
        objectiveRole: "target",
        brainWhy: "One part at a time, each with its job — not a long list to memorize.",
      },
      {
        id: "cl5", stage: "guided", kind: "guided",
        prompt: "Let's try one together. Which part controls what goes into and out of a cell?",
        simplePrompt: "Which part lets things in and out of a cell?",
        choices: [{ t: "The cell membrane", correct: true }, { t: "The nucleus" }, { t: "The mitochondria" }],
        reduced: [0, 1],
        hints: ["Which part is the boundary around the cell?", "Things have to cross the boundary to get in or out."],
        anotherWay: "Think of the edge of the cell as a gate. The cell membrane is that edge: it decides what crosses into and out of the cell.",
        feedbackRight: "Right — the cell membrane is the boundary that controls what goes in and out.",
        masteryDelta: 6,
        purpose: "practice",
        objectiveRole: "target",
        brainWhy: "One together first — then you'll show it on your own.",
      },
      {
        id: "cl6", stage: "learn", kind: "teach",
        title: "Plant cells and animal cells",
        prompt: "Plant and animal cells share a lot. Here is what's different.",
        vocab: [
          "cell wall — a stiff layer outside the cell membrane of plant cells",
          "chloroplast — the part where a plant cell uses light to make food",
          "model — a picture or object that represents something real in a simpler way",
        ],
        chunks: [
          "Plant and animal cells both have a cell membrane, a nucleus and mitochondria.",
          "Plant cells also have a cell wall: a stiff layer OUTSIDE the cell membrane. It gives the cell support and shape. The membrane is still there, just inside the wall. Animal cells have a membrane but no cell wall.",
          "Many plant cells, like leaf cells, have chloroplasts, where the plant uses light to make food. Not every plant cell has them — root cells growing underground usually don't.",
          "This picture is a model. Real cells come in many shapes and sizes.",
        ],
        visual: { type: "scene", emoji: "🌿", caption: "Model: a plant cell (wall outside the membrane) beside an animal cell (membrane only)" },
        readAloud: "Plant and animal cells both have a cell membrane, a nucleus and mitochondria. Plant cells also have a stiff cell wall outside the membrane, which gives support and shape. Animal cells have no cell wall. Many plant cells, like leaf cells, have chloroplasts to make food from light, but root cells usually don't. This picture is a model; real cells come in many shapes.",
        hints: [],
        objectiveRole: "target",
        brainWhy: "Comparing the two shows which parts every cell needs and which are special to plants.",
      },
      {
        id: "cl7", stage: "guided", kind: "guided",
        prompt: "A plant cell has a cell wall. Does it also have a cell membrane?",
        simplePrompt: "Plant cells have a wall. Do they have a membrane too?",
        choices: [
          { t: "Yes — the membrane is just inside the wall", correct: true },
          { t: "No — the wall replaces the membrane" },
          { t: "Only in the roots" },
        ],
        reduced: [0, 1],
        hints: ["Every cell needs a boundary that controls what goes in and out.", "Where is the wall — inside or outside the membrane?"],
        anotherWay: "Picture a balloon inside a cardboard box. The balloon is the membrane; the box is the wall that adds support. The balloon is still there. (In a real cell, water and materials pass through the wall — a box is only for picturing the layers.)",
        feedbackRight: "Exactly — plant cells have both: a membrane, and a wall outside it.",
        masteryDelta: 6,
        purpose: "practice",
        objectiveRole: "target",
        brainWhy: "Wall and membrane are easy to mix up, so we check that one carefully.",
      },
      {
        id: "cl8", stage: "practice", kind: "mcq",
        prompt: "Which part do BOTH plant cells and animal cells have?",
        simplePrompt: "Which part is in plant AND animal cells?",
        choices: [{ t: "Mitochondria", correct: true }, { t: "A cell wall" }, { t: "Chloroplasts" }],
        reduced: [0, 1],
        hints: ["Which part releases energy? Both kinds of cells need energy."],
        anotherWay: "Plants need energy to grow, just like animals do. The part that releases energy for the cell — mitochondria — is in both.",
        feedbackRight: "Yes — plant and animal cells both have mitochondria.",
        masteryDelta: 8,
        purpose: "practice",
        objectiveRole: "target",
      },
      {
        id: "cl9", stage: "practice", kind: "mcq",
        prompt: "A cell from a carrot root grows underground, in the dark. Which part is it LEAST likely to have?",
        simplePrompt: "A root cell lives in the dark. Which part does it probably not have?",
        choices: [{ t: "Chloroplasts", correct: true }, { t: "A cell membrane" }, { t: "A nucleus" }],
        reduced: [0, 1],
        hints: ["Which part uses light to make food?", "Is there light underground?"],
        anotherWay: "Chloroplasts use light to make food. A root cell underground gets no light, so it usually has no chloroplasts — but it is still a plant cell with a wall, a membrane and a nucleus.",
        feedbackRight: "Right — not every plant cell has chloroplasts. Root cells usually don't.",
        masteryDelta: 8,
        purpose: "practice",
        objectiveRole: "target",
      },
      {
        id: "cl10", stage: "show", kind: "mcq",
        prompt: "Show what you know: a scientist looks at a cell under a microscope. It has a cell membrane, a nucleus, mitochondria and a stiff cell wall — but no chloroplasts. Could it be a plant cell?",
        simplePrompt: "A cell has a wall but no chloroplasts. Could it be a plant cell?",
        noHintPenalty: true,
        choices: [
          { t: "Yes — it could be a plant cell that doesn't make food, like a root cell", correct: true },
          { t: "No — every plant cell has chloroplasts" },
          { t: "No — plant cells don't have mitochondria" },
        ],
        reduced: [0, 1],
        hints: ["Do ALL plant cells make food from light?"],
        anotherWay: "Plant cells have walls. Only some plant cells, like leaf cells, have chloroplasts. So a walled cell without chloroplasts can still be a plant cell.",
        feedbackRight: "Great reasoning — you used what the parts do, not just their names.",
        masteryDelta: 12,
        isCheck: true,
        purpose: "independent_check",
        objectiveRole: "target",
      },
      {
        id: "cl11", stage: "show", kind: "mcq",
        prompt: "Why does a plant cell have a cell wall that an animal cell doesn't?",
        simplePrompt: "What does the cell wall do for a plant cell?",
        noHintPenalty: true,
        choices: [
          { t: "It gives the plant cell extra support and shape", correct: true },
          { t: "It is the plant cell's only boundary — it has no membrane" },
          { t: "It makes the plant cell's food" },
        ],
        reduced: [0, 1],
        hints: ["Think about how plants stand up without bones."],
        anotherWay: "The wall is a stiff outer layer. Millions of stiff walls together help a plant stand up and keep its shape.",
        feedbackRight: "Yes — the wall adds support and shape; the membrane inside it still controls what goes in and out.",
        masteryDelta: 12,
        isCheck: true,
        purpose: "independent_check",
        objectiveRole: "target",
      },
      {
        id: "cl12", stage: "reflect", kind: "reflect",
        prompt: "Which idea from today would you explain to a friend?",
        choices: [
          { t: "Living things are made of cells", e: "🧱" },
          { t: "What the membrane and wall do", e: "🛡️" },
          { t: "How plant and animal cells differ", e: "🌿" },
          { t: "Why root cells don't need chloroplasts", e: "🥕" },
        ],
        reduced: [0, 1],
        hints: [],
      },
      {
        id: "cl13", stage: "reflect", kind: "exit",
        prompt: "Exit ticket: true or false — animal cells have a cell membrane but no cell wall.",
        simplePrompt: "Animal cells: membrane yes, wall no. True or false?",
        choices: [{ t: "True", correct: true }, { t: "False" }],
        reduced: [0, 1],
        hints: ["Which kind of cell has the stiff outer layer?"],
        anotherWay: "Animal cells are bounded by a flexible membrane only. Plant cells add a stiff wall outside their membrane.",
        feedbackRight: "Exit ticket: correct. Nice work, scientist!",
        masteryDelta: 6,
      },
    ],
    nextUp: "How do cells work together to make tissues and organs?",
    homeworkTie: "Science journal: draw a plant cell and an animal cell as models, and label one part each has and one part only the plant cell has.",
  },
};

export const SCIENCE_CELLS_BUNDLE: ConceptContentBundle = {
  bundleId: "bundle.science.cells.plant-animal",
  version: "1",
  conceptId: "science.cells.plant-animal",
  subjectKey: "science",
  tutorSlug: "spark",
  reviewStatus: "draft_pending_review",
  reviewedBy: null,
  reviewedAt: null,
  targetSkillId: CELLS_TARGET_SKILL_ID,
  overlayNodes: [
    {
      id: CELLS_TARGET_SKILL_ID,
      title: "Plant and animal cell parts and their jobs",
      gradeBand: "7",
      // The existing graph node for "living things are made of cells".
      prerequisites: ["ngss.MS-LS1-1.g6", "aivo.sci.structure-function", "aivo.sci.boundary-idea"],
      standardCode: null,
    },
    {
      id: "aivo.sci.structure-function",
      title: "A part of a living thing can have a job",
      gradeBand: "4",
      prerequisites: [],
      standardCode: null,
    },
    {
      id: "aivo.sci.boundary-idea",
      title: "A boundary separates inside from outside",
      gradeBand: "3",
      prerequisites: [],
      standardCode: null,
    },
    {
      id: "aivo.sci.living-things",
      title: "What makes something alive",
      gradeBand: "1",
      prerequisites: [],
      standardCode: null,
    },
  ],
  // Living vs non-living underpins "living things are made of cells".
  overlayEdges: { "ngss.MS-LS1-1.g6": ["aivo.sci.living-things"] },
  template,
  representations: {
    cl2: {
      prerequisiteSkillId: "aivo.sci.living-things",
      concreteExample: "A goldfish eats, grows and makes more goldfish — it is alive, so it is made of cells. A rock never eats or grows.",
      chunks: ["Living things grow, use energy and make more of themselves.", "Everything that is alive is made of cells.", "So: is the goldfish, the rock or the toy alive?"],
    },
    cl3: {
      prerequisiteSkillId: "aivo.sci.living-things",
      alternateExplanation: "Think of a living thing as built from tiny living pieces. Each piece is a cell, and each cell does the jobs of staying alive on its own.",
      concreteExample: "If you looked at a thin slice of onion skin under a microscope, you would see many small cells lined up next to each other.",
      chunks: ["Living things are made of cells.", "A cell is tiny — usually too small to see.", "Some living things are one cell; you are trillions."],
    },
    cl4: {
      prerequisiteSkillId: "aivo.sci.structure-function",
      alternateExplanation: "A cell has a boundary (the membrane), a place that stores its instructions (the nucleus), and parts that release energy (mitochondria).",
      concreteExample: "When you eat, your cells use mitochondria to release energy from that food — that energy helps you run and think.",
      chunks: [
        "Membrane = the boundary. It controls what goes in and out.",
        "Nucleus = the instructions (DNA).",
        "Mitochondria = release energy from food.",
      ],
      diagramId: "animal-cell-model",
    },
    cl5: {
      prerequisiteSkillId: "aivo.sci.boundary-idea",
      alternateExplanation: "The question asks about going in and out. The part that does that job is the one at the edge: the cell membrane.",
      concreteExample: "When a cell takes in water or sugar, those materials cross the cell membrane.",
      diagramId: "animal-cell-model",
      workedExample: ["Going in and out means crossing the edge of the cell.", "The edge of the cell is the cell membrane.", "So the cell membrane controls what goes in and out."],
      misconceptionByChoice: { 1: "nucleus_is_brain" },
    },
    cl6: {
      prerequisiteSkillId: "aivo.sci.structure-function",
      alternateExplanation: "Start with what's the same: membrane, nucleus, mitochondria. Then add two plant extras: a stiff wall outside the membrane, and — in many plant cells — chloroplasts.",
      concreteExample: "Celery is crunchy partly because of its stiff cell walls. Your skin is soft and stretchy — animal cells have no walls.",
      chunks: [
        "Same in both: membrane, nucleus, mitochondria.",
        "Plant extra #1: a stiff cell wall outside the membrane.",
        "Plant extra #2: chloroplasts — in many plant cells, not all.",
      ],
      diagramId: "plant-animal-comparison",
    },
    cl7: {
      prerequisiteSkillId: "aivo.sci.boundary-idea",
      alternateExplanation: "A wall and a membrane are different layers. The plant cell keeps its membrane and adds a wall around it.",
      concreteExample: "Peel apart the layers in your mind: wall on the outside, membrane right inside it, then the inside of the cell.",
      diagramId: "plant-cell-model",
      workedExample: ["Every cell needs a boundary that controls what goes in and out: the membrane.", "Plant cells add a stiff wall outside that membrane.", "So a plant cell has both a wall and a membrane."],
      misconceptionByChoice: { 1: "membrane_wall_confusion", 2: "membrane_wall_confusion" },
    },
    cl8: {
      prerequisiteSkillId: "aivo.sci.structure-function",
      alternateExplanation: "Both plants and animals need energy to grow and stay alive, so both kinds of cells have the part that releases energy.",
      concreteExample: "A growing sunflower needs energy just like a running dog does — both use mitochondria.",
      diagramId: "plant-animal-comparison",
      workedExample: ["A cell wall is only in plant cells here.", "Chloroplasts are only in some plant cells.", "Mitochondria are in plant AND animal cells."],
      misconceptionByChoice: { 1: "walls_only_in_plants", 2: "all_plant_cells_have_chloroplasts" },
    },
    cl9: {
      prerequisiteSkillId: "aivo.sci.structure-function",
      alternateExplanation: "Chloroplasts are for using light. No light underground means a root cell has no use for them.",
      concreteExample: "A carrot is orange, not green — the carrot root's cells don't have the green chloroplasts leaves have.",
      diagramId: "plant-cell-model",
      workedExample: ["Chloroplasts use light to make food.", "Underground there is no light.", "So the root cell is least likely to have chloroplasts."],
      misconceptionByChoice: { 1: "membrane_wall_confusion" },
    },
    cl10: {
      misconceptionByChoice: { 1: "all_plant_cells_have_chloroplasts", 2: "plants_lack_mitochondria" },
    },
    cl11: {
      misconceptionByChoice: { 1: "membrane_wall_confusion", 2: "all_plant_cells_have_chloroplasts" },
    },
  },
  prerequisiteTeaching: [
    {
      skillId: "aivo.sci.boundary-idea",
      title: "A boundary separates inside from outside",
      chunks: [
        "A boundary is the edge that separates the inside of something from the outside.",
        "Your skin is a boundary for your body. A fence is a boundary for a garden.",
        "Some things have more than one layer at the edge — like a balloon inside a box. The balloon is one layer; the box is another layer outside it.",
      ],
      check: {
        id: "pre-boundary-check",
        stage: "practice",
        kind: "mcq",
        prompt: "An egg has a hard shell, and just inside the shell is a thin, soft skin. How many layers are at the egg's edge?",
        simplePrompt: "Shell outside, thin skin inside. How many layers?",
        choices: [{ t: "Two — the shell and the thin skin inside it", correct: true }, { t: "One — the shell replaces the skin" }, { t: "None — an egg has no edge" }],
        reduced: [0, 1],
        hints: ["Is the thin skin still there under the shell?"],
        anotherWay: "Peel an egg in your mind: first the hard shell, then a thin skin, then the inside. Two layers at the edge.",
        feedbackRight: "Yes — two layers: an outer one and an inner one. Cells can have layers like that too.",
        masteryDelta: 0,
      },
    },
    {
      skillId: "aivo.sci.structure-function",
      title: "A part of a living thing can have a job",
      chunks: [
        "Living things are made of parts, and each part can have a job.",
        "Your heart pumps blood. A plant's roots take in water. A bird's wings help it fly.",
        "When you learn a new part, ask: what job does it do?",
      ],
      check: {
        id: "pre-function-check",
        stage: "practice",
        kind: "mcq",
        prompt: "A fish has gills. What job do gills do?",
        simplePrompt: "What do a fish's gills do?",
        choices: [{ t: "Help the fish get oxygen from water", correct: true }, { t: "Give the fish its color" }, { t: "Gills don't have a job" }],
        reduced: [0, 1],
        hints: ["Fish live underwater. What do they need to breathe?"],
        anotherWay: "Gills are like the fish's lungs: they take oxygen out of the water.",
        feedbackRight: "Right — the gills' job is to get oxygen. Every part can have a job.",
        masteryDelta: 0,
      },
    },
    {
      skillId: "ngss.MS-LS1-1.g6",
      title: "Living things are made of cells",
      chunks: [
        "Every living thing is made of one or more cells.",
        "Plants, animals, mushrooms and bacteria are all made of cells. Rocks, metal and plastic are not.",
        "Cells are usually too small to see without a microscope.",
      ],
      check: {
        id: "pre-cells-check",
        stage: "practice",
        kind: "mcq",
        prompt: "Which of these is made of cells?",
        simplePrompt: "Which one is made of cells?",
        choices: [{ t: "A blade of grass", correct: true }, { t: "A glass bottle" }, { t: "A coin" }],
        reduced: [0, 1],
        hints: ["Which one is alive?"],
        anotherWay: "Grass grows and needs water — it is alive, so it is made of cells.",
        feedbackRight: "Yes — the grass is alive, so it is made of cells.",
        masteryDelta: 0,
      },
    },
    {
      skillId: "aivo.sci.living-things",
      title: "What makes something alive",
      chunks: [
        "Living things grow, need energy (like food or sunlight), and can make more of their own kind.",
        "A dog and a tree are alive. A rock is not — it doesn't grow, eat or make more rocks.",
      ],
      check: {
        id: "pre-living-check",
        stage: "practice",
        kind: "mcq",
        prompt: "Which one is a living thing?",
        simplePrompt: "Which one is alive?",
        choices: [{ t: "A sunflower", correct: true }, { t: "A toy car" }, { t: "A pebble" }],
        reduced: [0, 1],
        hints: ["Which one grows and needs water and light?"],
        anotherWay: "A sunflower grows from a seed and needs water and light — it's alive.",
        feedbackRight: "Yes — a sunflower is alive.",
        masteryDelta: 0,
      },
    },
  ],
  freshChecks: [
    {
      id: "cl-fresh-1",
      stage: "show",
      kind: "mcq",
      prompt: "A student says: “Animal cells have no boundary, because they have no cell wall.” What is wrong with that idea?",
      simplePrompt: "Do animal cells have a boundary?",
      noHintPenalty: true,
      choices: [
        { t: "Animal cells have a cell membrane as their boundary", correct: true },
        { t: "Nothing — animal cells have no boundary" },
        { t: "Animal cells use their nucleus as a boundary" },
      ],
      reduced: [0, 1],
      hints: ["Which layer do ALL cells have?"],
      anotherWay: "Every cell has a cell membrane around it. A wall is an extra layer plant cells have outside the membrane.",
      feedbackRight: "Exactly — the membrane is every cell's boundary; the wall is extra.",
      masteryDelta: 12,
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
    },
  ],
  misconceptions: [
    {
      id: "membrane_wall_confusion",
      signature: "Thinks the cell wall replaces the membrane, or that the two are the same layer.",
      correction: "Plant cells have a membrane AND a wall; the wall is a stiff layer outside the membrane.",
      preferredRepresentation: "diagram_model",
    },
    {
      id: "plants_lack_mitochondria",
      signature: "Thinks plant cells use chloroplasts instead of mitochondria.",
      correction: "Plant cells have mitochondria too; chloroplasts make food, mitochondria release energy from it.",
      preferredRepresentation: "concrete_example",
    },
    {
      id: "all_plant_cells_have_chloroplasts",
      signature: "Thinks every plant cell has chloroplasts.",
      correction: "Many plant cells (like leaf cells) have chloroplasts; cells that get no light, like root cells, usually don't.",
      preferredRepresentation: "concrete_example",
    },
    {
      id: "walls_only_in_plants",
      signature: "Generalizes 'plant cells have walls' to 'only plants have cell walls'.",
      correction: "Among plants and animals, only plant cells have walls — but fungi and many bacteria have cell walls too.",
      preferredRepresentation: "alternate_explanation",
    },
    {
      id: "nucleus_is_brain",
      signature: "Treats the nucleus as a brain that thinks or decides.",
      correction: "The nucleus stores the cell's instructions (DNA); it does not think.",
      preferredRepresentation: "alternate_explanation",
    },
  ],
  glossary: {
    cell: "the smallest unit of a living thing that can carry out the jobs of life",
    boundary: "the edge that separates the inside of something from the outside",
    "cell membrane": "the thin, flexible boundary around a cell that controls what goes in and out",
    membrane: "a thin, flexible boundary",
    "cell wall": "a stiff layer outside the cell membrane of plant cells that gives support and shape",
    nucleus: "the part of a cell that holds its instructions (DNA)",
    mitochondria: "parts of a cell that release energy from food for the cell to use",
    chloroplast: "the part of many plant cells where light is used to make food",
    model: "a simpler picture or object that represents something real",
    microscope: "a tool that makes tiny things look bigger",
  },
  diagrams: [
    {
      id: "animal-cell-model",
      kind: "animal_cell_model",
      title: "Model of an animal cell",
      modelDisclaimer: "This is a model. Real animal cells come in many shapes and sizes.",
      labels: [
        { id: "membrane", label: "Cell membrane", description: "Flexible boundary; controls what goes in and out", revealOrder: 1 },
        { id: "nucleus", label: "Nucleus", description: "Holds the cell's instructions (DNA)", revealOrder: 2 },
        { id: "mitochondria", label: "Mitochondria", description: "Release energy from food", revealOrder: 3 },
      ],
      accessibleDescription: "A rounded animal cell model. A thin flexible line around the outside is the cell membrane, the boundary that controls what goes in and out. Near the middle is a round nucleus that holds the cell's instructions. Several small bean-shaped mitochondria, which release energy, sit inside. There is no cell wall.",
      checkSafeDescription: "A rounded cell model with a thin outer boundary, a round part near the middle and several small bean-shaped parts inside.",
    },
    {
      id: "plant-cell-model",
      kind: "plant_cell_model",
      title: "Model of a plant leaf cell",
      modelDisclaimer: "This is a model of a leaf cell. Real plant cells vary — root cells, for example, usually have no chloroplasts.",
      labels: [
        { id: "wall", label: "Cell wall", description: "Stiff outer layer; support and shape", revealOrder: 1 },
        { id: "membrane", label: "Cell membrane", description: "Just inside the wall; controls what goes in and out", revealOrder: 2 },
        { id: "nucleus", label: "Nucleus", description: "Holds the cell's instructions (DNA)", revealOrder: 3 },
        { id: "mitochondria", label: "Mitochondria", description: "Release energy from food", revealOrder: 4 },
        { id: "chloroplasts", label: "Chloroplasts", description: "Use light to make food (in many plant cells)", revealOrder: 5 },
      ],
      accessibleDescription: "A boxy plant leaf cell model. The thick outer layer is the cell wall, which gives support and shape. Directly inside it is a thin cell membrane that controls what goes in and out. Inside are a nucleus holding the cell's instructions, small mitochondria that release energy, and green oval chloroplasts that use light to make food.",
      checkSafeDescription: "A boxy cell model with a thick outer layer, a thin layer just inside it, a round part, small bean-shaped parts and green oval parts.",
    },
    {
      id: "plant-animal-comparison",
      kind: "plant_animal_comparison",
      title: "Plant cell and animal cell models side by side",
      modelDisclaimer: "These are models. Real cells come in many shapes; not every plant cell has chloroplasts.",
      labels: [
        { id: "shared", label: "In both", description: "Cell membrane, nucleus, mitochondria", revealOrder: 1 },
        { id: "wall", label: "Plant cell only (vs animal)", description: "Cell wall outside the membrane", revealOrder: 2 },
        { id: "chloroplasts", label: "Many plant cells", description: "Chloroplasts, where light is used to make food", revealOrder: 3 },
      ],
      accessibleDescription: "Two models side by side. Both cells have a cell membrane, a nucleus and mitochondria. The plant cell on the left also has a stiff cell wall outside its membrane and green chloroplasts. The animal cell on the right has a membrane but no wall and no chloroplasts.",
      checkSafeDescription: "Two cell models side by side; the left one has an extra thick outer layer and green oval parts.",
    },
  ],
  sources: [],
  essentialDistinctions: [
    "plant cells have a cell membrane inside the cell wall",
    "plant cells have mitochondria",
    "not every plant cell has chloroplasts",
    "cell walls are not exclusive to plants across all life",
    "the nucleus stores instructions and does not think",
    "diagrams are representative models",
  ],
};

/** sha256 over the authored instructional text, so every serve carries the exact bundle digest. */
function bundleDigest(bundle: ConceptContentBundle): string {
  const body = JSON.stringify({
    version: AUTHORED_BUNDLE_TEXT_VERSION,
    template: bundle.template,
    representations: bundle.representations,
    prerequisiteTeaching: bundle.prerequisiteTeaching,
    freshChecks: bundle.freshChecks,
    glossary: bundle.glossary,
    diagrams: bundle.diagrams,
  });
  return `sha256:${createHash("sha256").update(body).digest("hex")}`;
}

SCIENCE_CELLS_BUNDLE.sources.push(
  {
    sourceId: `aivo-content:${AUTHORED_BUNDLE_TEXT_VERSION}`,
    contentHash: bundleDigest(SCIENCE_CELLS_BUNDLE),
    kind: "authored_bundle",
    citation: "AIVO authored concept bundle — plant and animal cells, v1 (draft, pending science content review)",
  },
  {
    sourceId: "ngss:MS-LS1-2",
    contentHash: `sha256:${createHash("sha256").update("NGSS MS-LS1-2 assessment boundary: nucleus, chloroplasts, mitochondria, cell membrane, cell wall; structure-function limited to wall and membrane; no biochemistry").digest("hex")}`,
    kind: "standard_reference",
    citation: "NGSS MS-LS1-2 (illustrative middle-school reference and assessment boundary; not an assertion about the learner's assigned curriculum)",
  },
);
