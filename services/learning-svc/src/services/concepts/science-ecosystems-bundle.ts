/**
 * Concept bundle: cycling of matter and flow of energy in ecosystems (Spark) —
 * Grade 7 target (`aivo.sci.g7.ecosystems-matter-energy`, illustrative NGSS
 * MS-LS2-3) with a genuine Grade 5 prerequisite bridge (`ngss.5-PS1-1`,
 * particle model of matter: even invisible gases are made of matter particles
 * that are conserved and rearranged).
 *
 * STATUS: `draft_pending_review` in static code; promoted to `reviewed` at
 * runtime ONLY when `learning_content_reviews` holds current-digest human
 * approvals for every required reviewer group.
 *
 * Age-respectful register: both the Grade 5 prerequisite bridge and the
 * Grade 7 target lesson use middle-school field-science framing (kelp-forest
 * and aquarium carbon/oxygen tracking), never early-elementary phrasing.
 */
import { createHash } from "node:crypto";
import type { LessonTemplate, Step } from "@aivo/lesson-shell";
import type { ConceptContentBundle } from "./types.js";

export const ECOSYSTEMS_CONCEPT_ID = "science.ecosystems.matter-energy" as const;
export const ECOSYSTEMS_BUNDLE_ID = "bundle.science.ecosystems.matter-energy" as const;
export const ECOSYSTEMS_TARGET_SKILL_ID = "aivo.sci.g7.ecosystems-matter-energy" as const;
export const ECOSYSTEMS_PREREQ_SKILL_ID = "ngss.5-PS1-1" as const;

const AUTHORED_BUNDLE_TEXT_VERSION = "science.ecosystems.matter-energy@1";

const grade5BridgeTemplate: LessonTemplate = {
  id: "spark.particle-matter-bridge.g5.v1",
  tutorSlug: "spark",
  version: 1,
  gradeBand: "5",
  skillCode: `${ECOSYSTEMS_PREREQ_SKILL_ID} — Particle model of matter`,
  graphSkillIds: [ECOSYSTEMS_PREREQ_SKILL_ID],
  difficultyBand: "on_grade",
  lesson: {
    title: "Tracking unseen bits of matter",
    objective: "Use a particle model to show that clear air and dissolved stuff still have mass.",
    why: "Before you map how carbon and air move through a food web, you need a clear way to track gas you cannot see.",
    already: ["Solids and liquids take up space and have mass", "Air is all around living things even though we cannot see it"],
    byEnd: "You will show why matter does not vanish when it turns into gas or mixes into water.",
    skillCode: `${ECOSYSTEMS_PREREQ_SKILL_ID} — Particle model of matter`,
    steps: [
      { id: "ep1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "ep2",
        stage: "learn",
        kind: "teach",
        title: "Worked model: clear gas is still made of tiny bits",
        prompt: "A sealed glass jar sits on a lab scale. Inside, a damp wood chip rots and lets off gas. Still, the scale stays at 840 grams.",
        vocab: [
          "particle — a tiny bit of matter too small to see with your eyes",
          "conserved — kept in the closed jar instead of lost",
        ],
        chunks: [
          "Wood, water, and air are all made of tiny bits of matter too small to see.",
          "When wood rots in a closed jar, gas bits spread into the air. They do not vanish.",
          "All those bits stay in the closed jar. That is why the mass stays 840 grams.",
        ],
        visual: { type: "scene", emoji: "⚖️", caption: "Closed lab jar on a scale: 840 g at the start, 840 g at the end" },
        readAloud:
          "Wood, water, and air are made of tiny bits too small to see. In a closed jar, gas from rotting wood stays trapped inside, so the scale stays at 840 grams.",
        hints: [],
        objectiveRole: "bridge",
        brainWhy: "Quick lab model on unseen gas bits so our ecosystem model makes full sense.",
      },
      {
        id: "ep3",
        stage: "guided",
        kind: "guided",
        prompt: "Lab check: a full air tank weighs more on a scale than the same tank after air hisses out. Why?",
        simplePrompt: "Why does the tank weigh more when full of air?",
        choices: [
          { t: "Air is made of tiny bits of matter that have mass", correct: true },
          { t: "Cold steel weighs less when empty" },
          { t: "Gas takes up space but has zero mass" },
        ],
        reduced: [0, 2],
        hints: [
          "Did real bits of air leave the tank?",
          "Even though air is clear, each tiny gas bit has mass.",
        ],
        anotherWay: "Pump up a ball: you push lots of tiny gas bits inside, so its mass goes up.",
        feedbackRight: "Yes — clear air is made of tiny bits of matter with mass.",
        masteryDelta: 6,
        purpose: "practice",
        objectiveRole: "bridge",
        constructId: ECOSYSTEMS_PREREQ_SKILL_ID,
        brainWhy: "Test the idea with help once before your own check.",
      },
      {
        id: "ep4",
        stage: "show",
        kind: "mcq",
        isCheck: true,
        prompt: "You stir sugar into clear water until no grains show. What proof shows the sugar bits are still in the cup?",
        simplePrompt: "How can you prove the sugar bits are still in the water?",
        choices: [
          { t: "The mixed cup weighs the same as the water plus the sugar", correct: true },
          { t: "The cup looks bright under a lab lamp" },
          { t: "The glass feels cool to your hand" },
        ],
        reduced: [0, 1],
        hints: [
          "The sugar broke into bits too small to see. Where did their mass go?",
          "Check the mass on a scale before and after you stir.",
        ],
        anotherWay: "Tiny sugar bits hide in the water, yet every bit stays in the cup and adds to the scale.",
        feedbackRight: "Spot on — matching mass proves the unseen sugar bits are still there.",
        masteryDelta: 12,
        purpose: "independent_check",
        objectiveRole: "bridge",
        constructId: ECOSYSTEMS_PREREQ_SKILL_ID,
        brainWhy: "Show on your own that unseen bits still count on a scale.",
      },
      {
        id: "ep5",
        stage: "show",
        kind: "mcq",
        isCheck: true,
        prompt: "A pumped soccer ball sits on a lab bench. Which clue proves gas bits leaked out?",
        simplePrompt: "Which clue shows gas bits left the ball?",
        choices: [
          { t: "The ball weighs a few grams less on a lab scale", correct: true },
          { t: "The ball has dust on one side" },
          { t: "The room lights turn off at six" },
        ],
        reduced: [0, 1],
        hints: [
          "What happens to mass when gas bits leave?",
          "Fewer gas bits in the ball means a bit less mass.",
        ],
        anotherWay: "When gas leaks out of the valve, those tiny bits take their mass into the room.",
        feedbackRight: "Right — a small drop in mass tracks the gas bits that left.",
        masteryDelta: 12,
        purpose: "independent_check",
        objectiveRole: "bridge",
        constructId: ECOSYSTEMS_PREREQ_SKILL_ID,
        brainWhy: "Check the same model on a second lab case.",
      },
      {
        id: "ep6",
        stage: "show",
        kind: "mcq",
        isCheck: true,
        prompt: "Dry ice turns straight into clear gas inside a tied lab bag. As the white block shrinks, the bag puffs up. Why?",
        simplePrompt: "Why does the tied bag puff up as dry ice turns to gas?",
        choices: [
          { t: "The same bits of matter spread much farther apart as a gas", correct: true },
          { t: "Room light makes brand-new bits inside the bag" },
          { t: "Solid bits vanish and leave nothing behind" },
        ],
        reduced: [0, 1],
        hints: [
          "Did new bits form, or did the old bits spread out?",
          "Gas bits move fast and spread far apart inside the tied bag.",
        ],
        anotherWay: "No bits were lost. Turning from solid to gas spreads those same bits into more space.",
        feedbackRight: "Well done — spacing changed while the bits stayed in the bag.",
        masteryDelta: 12,
        purpose: "independent_check",
        objectiveRole: "bridge",
        constructId: ECOSYSTEMS_PREREQ_SKILL_ID,
        brainWhy: "Now you have a strong base to track gases in a food web.",
      },
      {
        id: "ep7",
        stage: "reflect",
        kind: "reflect",
        prompt: "How does knowing clear air has tiny bits help you track plants and animals?",
        choices: [
          { t: "I can trace gas bits moving between living things and air" },
          { t: "I want one more example when we map the food web" },
        ],
        hints: [],
        brainWhy: "Quick wrap-up before our ecosystem model.",
      },
    ],
    nextUp: "Track how matter loops and energy flows in a kelp forest.",
    homeworkTie: null,
  },
};

const grade5BridgeFreshChecks: Step[] = [
  {
    id: "ep-fresh-1",
    stage: "show",
    kind: "mcq",
    isCheck: true,
    prompt: "Warm bread dough rises under a sealed dome on a scale. Why does the mass stay the same as gas bubbles form?",
    simplePrompt: "Why does mass stay the same under the sealed dome?",
    choices: [
      { t: "Gas bits made in the dough stay trapped under the dome", correct: true },
      { t: "Gas bubbles pull up on the scale" },
      { t: "Only hard solids show up on a scale" },
    ],
    reduced: [0, 2],
    hints: ["Can gas bits pass through a sealed dome?"],
    anotherWay: "In a closed dome, solid, liquid, and gas bits all stay on the scale.",
    feedbackRight: "Correct — trapped gas bits keep the total mass the same.",
    masteryDelta: 12,
    purpose: "independent_check",
    objectiveRole: "bridge",
    constructId: ECOSYSTEMS_PREREQ_SKILL_ID,
  },
];

const targetTemplate: LessonTemplate = {
  id: "spark.ecosystems-matter-energy.g7.v1",
  tutorSlug: "spark",
  version: 1,
  gradeBand: "7",
  skillCode: `${ECOSYSTEMS_TARGET_SKILL_ID} — Matter cycling and energy flow in ecosystems`,
  graphSkillIds: [ECOSYSTEMS_TARGET_SKILL_ID],
  difficultyBand: "on_grade",
  lesson: {
    title: "Matter loops, energy flows one way",
    objective: "Show how matter bits loop between living and nonliving parts of an ecosystem while energy flows one way.",
    why: "This model explains why kelp forests and sealed glass tanks need steady light yet reuse the same carbon and water.",
    already: ["Clear gases and mixed liquids are made of tiny bits of matter with mass"],
    byEnd: "You will tell apart the two-way loop of matter from the one-way path of energy.",
    skillCode: `${ECOSYSTEMS_TARGET_SKILL_ID} — Matter cycling and energy flow in ecosystems`,
    steps: [
      { id: "ec1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "ec2",
        stage: "learn",
        kind: "teach",
        title: "Worked model: kelp carbon loop vs sunlight path",
        prompt: "In a sea kelp bed, kelp, sea urchins, otters, microbes, sea water, and sun rays all link up.",
        vocab: [
          "producer — a living thing like kelp or grass that uses light to build food from air and water",
          "decomposer — microbes or fungi that break down dead waste and return bits to soil, air, and water",
        ],
        chunks: [
          "Matter moves in a loop. Kelp takes in carbon gas and water to build food. Urchins and otters eat that food. Microbes break down waste so kelp can use those bits again.",
          "Energy moves one way. Sun rays hit kelp, pass through food to urchins and otters, and leave as motion and heat.",
          "Kelp cannot reuse lost heat to make food. That is why the web needs fresh sun rays each day even though matter loops back.",
        ],
        visual: { type: "scene", emoji: "🌿", caption: "Matter loops inside the web; light comes in and heat goes out" },
        readAloud:
          "Matter bits loop among kelp, animals, microbes, water, and air. Energy moves one way: it enters as sun light, moves through food, and leaves as heat.",
        hints: [],
        objectiveRole: "target",
        brainWhy: "Hold on to one sharp contrast: atoms loop back, heat does not.",
      },
      {
        id: "ec3",
        stage: "guided",
        kind: "guided",
        prompt: "A sealed glass globe holds green algae, tiny shrimp, microbes, water, and air. Why does it need light from a window even though the glass stays shut?",
        simplePrompt: "Why does a sealed glass globe still need window light?",
        choices: [
          { t: "Matter bits reuse inside the glass, while heat leaves and light must replace it", correct: true },
          { t: "Window light makes brand-new carbon atoms through the glass" },
          { t: "Shrimp turn warm glass straight back into sugar" },
        ],
        reduced: [0, 1],
        hints: [
          "Can atoms pass through sealed glass? Can light and heat?",
          "Atoms loop inside, while heat slips out through the glass.",
        ],
        anotherWay: "Glass traps all the atoms so they loop back, yet glass lets light in to replace the heat that leaves.",
        feedbackRight: "Right — sealed glass keeps the matter loop closed while light tops up one-way energy.",
        masteryDelta: 6,
        purpose: "practice",
        objectiveRole: "target",
        constructId: ECOSYSTEMS_TARGET_SKILL_ID,
        brainWhy: "Practice telling the matter loop apart from the energy path.",
      },
      {
        id: "ec4",
        stage: "show",
        kind: "mcq",
        isCheck: true,
        prompt: "Suppose all microbes and fungi vanished from a woods while sun light stayed bright. What breaks first in the matter loop?",
        simplePrompt: "What happens to matter if decomposers vanish?",
        choices: [
          { t: "Carbon and soil bits stay locked in dead leaves instead of going back to air and soil", correct: true },
          { t: "Heat from owls loops back into oak leaves to feed the trees" },
          { t: "Oak trees build soil bits out of pure sun light" },
        ],
        reduced: [0, 2],
        hints: [
          "Who breaks down dead leaves back into soil and air bits?",
          "With no microbes or fungi, dead waste piles up.",
        ],
        anotherWay: "Microbes and fungi close the loop by turning dead leaves back into air and soil bits for green plants.",
        feedbackRight: "Yes — without them, matter stays locked in dead waste instead of looping back to plants.",
        masteryDelta: 12,
        purpose: "independent_check",
        objectiveRole: "target",
        constructId: ECOSYSTEMS_TARGET_SKILL_ID,
        brainWhy: "Check how microbes close the matter loop.",
      },
      {
        id: "ec5",
        stage: "show",
        kind: "mcq",
        isCheck: true,
        prompt: "A hawk eats a field mouse that ate grass seeds. How do the carbon atoms and the energy from those seeds act differently?",
        simplePrompt: "How do carbon atoms and energy from seeds act differently?",
        choices: [
          { t: "Carbon atoms can loop back to air and new grass, while energy leaves as heat", correct: true },
          { t: "Both carbon atoms and body heat loop back into new grass blades" },
          { t: "Carbon atoms burn up to nothing and turn into pure light" },
        ],
        reduced: [0, 1],
        hints: [
          "Do carbon atoms vanish when an animal breathes out?",
          "Grass takes carbon gas back in from air, yet grass cannot use warm air as fuel.",
        ],
        anotherWay: "Breathing puts carbon gas back in the air for grass to use, while body heat drifts off.",
        feedbackRight: "Spot on — carbon atoms re-enter the air loop while energy leaves as heat.",
        masteryDelta: 12,
        purpose: "independent_check",
        objectiveRole: "target",
        constructId: ECOSYSTEMS_TARGET_SKILL_ID,
        brainWhy: "Check the two-way atom loop vs one-way heat loss.",
      },
      {
        id: "ec6",
        stage: "show",
        kind: "mcq",
        isCheck: true,
        prompt: "Where do most of the new matter bits in a growing kelp blade come from?",
        simplePrompt: "Where do the atoms in new kelp growth come from?",
        choices: [
          { t: "Water and carbon gas in the sea around the kelp", correct: true },
          { t: "Sun rays turning straight into heavy carbon bits" },
          { t: "Warmth rising from rocks on the sea floor" },
        ],
        reduced: [0, 1],
        hints: [
          "Light brings energy, not atoms. Where are the carbon and water bits?",
          "Sea water holds water and dissolved gas all around the kelp.",
        ],
        anotherWay: "Sun light gives the push to link atoms, while water and gas in the sea give the actual bits.",
        feedbackRight: "Right — water and gas in the sea supply the bits that kelp links up using light.",
        masteryDelta: 12,
        purpose: "independent_check",
        objectiveRole: "target",
        constructId: ECOSYSTEMS_TARGET_SKILL_ID,
        brainWhy: "Confirms how nonliving water and gas become living kelp.",
      },
      {
        id: "ec7",
        stage: "reflect",
        kind: "reflect",
        prompt: "Which part of the ecosystem model felt clearest today?",
        choices: [
          { t: "Why matter loops while energy flows one way" },
          { t: "How microbes link dead waste back to green plants" },
        ],
        hints: [],
        brainWhy: "Wrap up your ecosystem model.",
      },
    ],
    nextUp: "Predict how a change in water or food shifts group sizes in a web.",
    homeworkTie: null,
  },
};

const targetFreshChecks: Step[] = [
  {
    id: "ec-fresh-1",
    stage: "show",
    kind: "mcq",
    isCheck: true,
    prompt: "In a fish tank, snails eat green algae and microbes break down snail waste. If a cover blocks all light for weeks, why does the web fail even though no matter left?",
    simplePrompt: "Why does a dark tank fail even when all its matter stays inside?",
    choices: [
      { t: "Energy leaves as heat and is not replaced when light stops, even though matter stays", correct: true },
      { t: "Carbon bits leak out through the glass in the dark" },
      { t: "Water bits lose their mass in the dark" },
    ],
    reduced: [0, 1],
    hints: ["Did any atoms leave the tank, or did the light energy stop?"],
    anotherWay: "All the atoms stay in the tank, yet with no light green algae cannot build new food.",
    feedbackRight: "Correct — matter stays, yet the web stalls when one-way light input stops.",
    masteryDelta: 12,
    purpose: "independent_check",
    objectiveRole: "target",
    constructId: ECOSYSTEMS_TARGET_SKILL_ID,
  },
];

const targetDelayedReviewForms: Step[] = [
  {
    id: "ec-delayed-1",
    stage: "show",
    kind: "mcq",
    isCheck: true,
    prompt: "A compost bin grows warm as microbes break apple cores into rich soil and gas. How does this show matter and energy in action?",
    simplePrompt: "What happens to matter and energy in a warm compost bin?",
    choices: [
      { t: "Microbes return carbon and soil bits to air and earth while stored food energy leaves as heat", correct: true },
      { t: "Microbes turn heat straight back into sun rays for roots" },
      { t: "Matter bits vanish to nothing as the pile shrinks" },
    ],
    reduced: [0, 2],
    hints: ["Where do the bits from the apple cores go, and why does the bin feel warm?"],
    anotherWay: "Atoms move into soil and air for new plants, while stored food energy leaves as warmth.",
    feedbackRight: "Right — matter loops back to soil and air while energy leaves as heat.",
    masteryDelta: 12,
    purpose: "independent_check",
    objectiveRole: "target",
    constructId: ECOSYSTEMS_TARGET_SKILL_ID,
  },
];

export const SCIENCE_ECOSYSTEMS_BUNDLE: ConceptContentBundle = {
  bundleId: ECOSYSTEMS_BUNDLE_ID,
  version: "1",
  conceptId: ECOSYSTEMS_CONCEPT_ID,
  subjectKey: "science",
  tutorSlug: "spark",
  reviewStatus: "draft_pending_review",
  reviewedBy: null,
  reviewedAt: null,
  targetSkillId: ECOSYSTEMS_TARGET_SKILL_ID,
  overlayNodes: [
    {
      id: ECOSYSTEMS_TARGET_SKILL_ID,
      title: "Matter cycling and energy flow in ecosystems",
      gradeBand: "7",
      prerequisites: [ECOSYSTEMS_PREREQ_SKILL_ID],
      standardCode: null,
    },
  ],
  overlayEdges: {},
  template: targetTemplate,
  prerequisiteTemplates: {
    [ECOSYSTEMS_PREREQ_SKILL_ID]: grade5BridgeTemplate,
  },
  prerequisiteFreshChecks: {
    [ECOSYSTEMS_PREREQ_SKILL_ID]: grade5BridgeFreshChecks,
  },
  representations: {
    ec4: {
      prerequisiteSkillId: ECOSYSTEMS_PREREQ_SKILL_ID,
      alternateExplanation:
        "Decomposers break dead organisms down into nonliving carbon dioxide, water, and mineral particles so producers can build food molecules again.",
      concreteExample:
        "Fallen oak leaves rot on a forest floor because fungi and bacteria return their carbon and mineral atoms to soil and air.",
      diagramId: "ecosystem-matter-energy-flow",
    },
    ec5: {
      alternateExplanation:
        "Atoms are conserved and reused by producers, whereas energy transfers through food and leaves the ecosystem as heat.",
      diagramId: "ecosystem-matter-energy-flow",
    },
  },
  prerequisiteTeaching: [
    {
      skillId: ECOSYSTEMS_PREREQ_SKILL_ID,
      title: "Matter particles stay conserved even as invisible gas",
      chunks: [
        "Gases like carbon dioxide and oxygen are made of tiny matter particles with mass.",
        "When solids break down into gas, particles rearrange and spread out rather than disappearing.",
      ],
      check: grade5BridgeFreshChecks[0]!,
    },
  ],
  freshChecks: targetFreshChecks,
  delayedReviewForms: targetDelayedReviewForms,
  modelConstructionTasks: [
    {
      taskId: "ec-model-pond-transfer",
      role: "independent_model_construction",
      constructId: ECOSYSTEMS_TARGET_SKILL_ID,
      standardReference: "NGSS MS-LS2-3 (Develop a model to describe the cycling of matter and flow of energy among living and nonliving parts of an ecosystem)",
      systemContext: "Freshwater meadow pond (distinct transfer context from the kelp forest modeled during instruction)",
      systemBoundary: "Pond surface, shoreline, and bottom sediment (matter stays inside the closed pond boundary; sunlight enters from outside and thermal energy leaves across the boundary).",
      prompt:
        "Build a bounded model of a freshwater pond showing how matter cycles among living and nonliving parts and how energy flows through the pond. Then revise your model when dense floating duckweed blocks half the sunlight entering the water.",
      simplePrompt:
        "Build a pond model with matter loops and one-way energy arrows, then update it when duckweed blocks half the sunlight.",
      availableComponents: [
        { id: "sunlight", label: "Sunlight entering pond surface", category: "abiotic_energy_input" },
        { id: "dissolved_nutrients", label: "Dissolved carbon dioxide, water, and mineral nutrients", category: "abiotic_matter_pool" },
        { id: "pond_algae", label: "Pond algae (producers)", category: "producer" },
        { id: "mayfly_larvae", label: "Mayfly larvae (primary consumers)", category: "consumer" },
        { id: "bluegill", label: "Bluegill fish (secondary consumers)", category: "consumer" },
        { id: "pond_bacteria", label: "Bottom-sediment bacteria and fungi (decomposers)", category: "decomposer" },
        { id: "thermal_heat_out", label: "Thermal energy leaving the pond", category: "energy_output_heat" },
      ],
      allowedRelationshipTypes: [
        {
          id: "matter_cycle",
          label: "Matter cycle arrow (conserved atoms)",
          rule: "Connects living and nonliving components inside the pond boundary into a closed loop through decomposers back to producers.",
        },
        {
          id: "energy_flow",
          label: "One-way energy flow arrow",
          rule: "Enters producers from sunlight and transfers along feeding links without returning from consumers or heat back to sunlight.",
        },
        {
          id: "energy_loss_heat",
          label: "Thermal energy exit arrow",
          rule: "Exits across the pond boundary from producers, consumers, and decomposers as heat.",
        },
      ],
      changedConditionRevision: {
        scenario: "A thick mat of floating duckweed covers the pond surface and blocks half the incoming sunlight for three weeks.",
        prompt:
          "Revise your pond model and explain what changes for algae, mayfly larvae, bluegill, total conserved atoms inside the boundary, and energy input.",
        expectedRevisionSummary:
          "Incoming light-energy flow into submerged algae decreases, reducing food production and consumer population support while energy continues exiting as heat; total matter atoms remain conserved inside the pond boundary and shift into nonliving pools and decomposers rather than vanishing.",
      },
      accessibleModes: [
        {
          modeId: "graphic_node_link_canvas",
          label: "Interactive Pond Model Canvas",
          learnerInstructions:
            "Place the pond boundary ring around living and nonliving pond components, connect closed-loop matter arrows in blue, connect one-way energy arrows in amber from sunlight through organisms to heat leaving the boundary, then toggle the duckweed condition to annotate affected arrows.",
          constructEquivalence: "Directly encodes boundary membership, directed matter-cycle edges, directed energy-flow/heat-exit edges, and changed-condition revision notes.",
          requiresPointerDrag: true,
        },
        {
          modeId: "keyboard_relationship_editor",
          label: "Keyboard Relationship Table Editor",
          learnerInstructions:
            "Use Tab and Enter to mark each component inside or outside the pond boundary, then add structured relationship rows (Source -> Relationship Type -> Target) and enter your duckweed revision note. Every row announces its full statement to screen readers.",
          constructEquivalence: "Produces the exact same boundary set, typed directed edge list, and changed-condition revision record as the canvas with zero pointer or drag requirement.",
          requiresPointerDrag: false,
        },
        {
          modeId: "aac_structured_statement_builder",
          label: "AAC / Switch Structured Statement Builder",
          learnerInstructions:
            "Select slot tiles to assemble system statements: [Component] transfers [matter (atoms) / energy] to [Component] [inside pond boundary / leaving pond as heat], then select the duckweed impact statement and evidence reason.",
          constructEquivalence: "Parses directly into the identical relational graph and revision justification scored by ecosystem_model_rubric_v1 without simplifying the science construct.",
          requiresPointerDrag: false,
        },
      ],
      rubricId: "ecosystem_model_rubric_v1",
      scoringGuide: {
        requiredMatterCycleEdges: [
          { from: "dissolved_nutrients", to: "pond_algae" },
          { from: "pond_algae", to: "mayfly_larvae" },
          { from: "mayfly_larvae", to: "bluegill" },
          { from: "bluegill", to: "pond_bacteria" },
          { from: "pond_bacteria", to: "dissolved_nutrients" },
        ],
        requiredEnergyFlowEdges: [
          { from: "sunlight", to: "pond_algae" },
          { from: "pond_algae", to: "mayfly_larvae" },
          { from: "mayfly_larvae", to: "bluegill" },
          { from: "bluegill", to: "thermal_heat_out" },
        ],
        prohibitedMisconceptionEdges: [
          {
            from: "thermal_heat_out",
            to: "pond_algae",
            misconceptionId: "energy_recycles_like_matter",
            feedback: "Heat leaving organisms cannot be captured by algae to rebuild food. Show energy entering from sunlight and exiting as heat.",
          },
          {
            from: "sunlight",
            to: "dissolved_nutrients",
            misconceptionId: "light_becomes_atoms",
            feedback: "Sunlight brings energy rather than matter particles. Atoms come from dissolved carbon dioxide, water, and minerals.",
          },
        ],
      },
    },
  ],
  assessmentRubric: {
    rubricId: "ecosystem_model_rubric_v1",
    version: 1,
    title: "Grade 7 Bounded Ecosystem Model Rubric (MS-LS2-3)",
    standardReference: "NGSS MS-LS2-3",
    reviewStatus: "draft_pending_review",
    criteria: [
      {
        criterionId: "system_boundary_and_components",
        dimension: "System boundary and living/nonliving components",
        standardAlignment: "MS-LS2-3 Modeling System Boundaries",
        meetsDescription: "Defines the pond boundary accurately, places producers, consumers, decomposers, and dissolved nutrients inside the boundary, and places sunlight input and heat output crossing the boundary.",
        partialDescription: "Includes living organisms inside the pond but omits decomposers, nonliving matter pools, or the boundary separating system inputs/outputs.",
        misconceptionIndicators: ["Treats nonliving nutrients as outside the ecosystem", "Omits decomposers from the model"],
        nextTeachingMove: "Contrast a closed jar terrarium boundary with open sunlight entry and heat exit before revising components.",
      },
      {
        criterionId: "matter_cycling_conservation",
        dimension: "Conserved matter cycling through decomposers",
        standardAlignment: "MS-LS2-3 Cycling of Matter / Conservation of Atoms",
        meetsDescription: "Models a complete closed loop of matter arrows connecting dissolved nutrients -> algae -> consumers -> decomposers -> dissolved nutrients without atoms disappearing.",
        partialDescription: "Traces matter from producers to consumers but leaves dead matter or waste unreturned to nonliving pools.",
        misconceptionIndicators: ["Claims dead matter vanishes into nothing", "Routes to Grade 5 particle bridge ngss.5-PS1-1 if conservation of matter is unmastered"],
        nextTeachingMove: "If the learner models atoms disappearing during decay, launch the Grade 5 particle bridge (ngss.5-PS1-1) using middle-school lab language, then return to a fresh ecosystem model.",
      },
      {
        criterionId: "one_way_energy_flow",
        dimension: "One-way energy flow distinguished from matter cycling",
        standardAlignment: "MS-LS2-3 Flow of Energy",
        meetsDescription: "Models energy entering exclusively via sunlight at producers, transferring through feeding relationships, and exiting as thermal energy without looping back from heat to producers.",
        partialDescription: "Shows sunlight entering algae and moving to consumers but omits heat dissipation or merges matter and energy into one unlabeled arrow.",
        misconceptionIndicators: ["Draws heat recycling back into algae or sunlight", "Draws sunlight turning directly into matter atoms"],
        nextTeachingMove: "Use the dual-arrow comparison diagram separating reusable building blocks (matter) from one-way fuel-to-warmth flow (energy).",
      },
      {
        criterionId: "changed_condition_revision",
        dimension: "Evidence-based model revision under a changed condition",
        standardAlignment: "MS-LS2-3 Predicting System Changes",
        meetsDescription: "Revises the pond model accurately for reduced sunlight under duckweed: predicts lower producer energy capture and consumer support while explicitly preserving total conserved atoms inside the boundary.",
        partialDescription: "Identifies reduced algae growth but does not distinguish energy starvation from matter loss.",
        misconceptionIndicators: ["Claims blocking light destroys carbon or water atoms in the pond"],
        nextTeachingMove: "Compare total mass of a sealed shaded aquarium versus its declining usable energy flow.",
      },
    ],
  },
  claimScopeBoundary: {
    selectedResponseClaim:
      "Selected-response items (ec4, ec5, ec6, ec-fresh-1, ec-delayed-1) support narrower component-recognition claims distinguishing matter cycling from one-way energy flow.",
    constructedModelClaim:
      "Claiming the full NGSS MS-LS2-3 performance expectation requires scoring a learner-constructed or learner-directed bounded ecosystem model (ec-model-pond-transfer, via canvas, keyboard relationship editor, or AAC statement builder) against a human-reviewed ecosystem_model_rubric_v1.",
    prerequisiteBridgeIsolationRule:
      "Success on the Grade 5 particle bridge (spark.particle-matter-bridge.g5.v1 / ngss.5-PS1-1) credits only ngss.5-PS1-1 and never promotes Grade 7 mastery (aivo.sci.g7.ecosystems-matter-energy).",
  },
  misconceptions: [
    {
      id: "energy_recycles_like_matter",
      signature: "Claims heat energy loops back to plants just like carbon atoms do",
      correction: "Matter particles cycle repeatedly, while energy flows one way from light to food to heat.",
      preferredRepresentation: "diagram_model",
    },
    {
      id: "light_becomes_atoms",
      signature: "Claims sunlight turns directly into heavy plant matter without air or water",
      correction: "Water and carbon dioxide provide the atoms; sunlight provides the energy to rearrange them.",
      preferredRepresentation: "concrete_example",
    },
  ],
  glossary: {
    producer: "an organism that uses light energy to assemble food molecules from carbon dioxide and water",
    consumer: "an organism that gets matter and energy by eating other organisms",
    decomposer: "an organism that breaks down dead material and waste into nonliving air, water, and soil particles",
  },
  diagrams: [
    {
      id: "ecosystem-matter-energy-flow",
      kind: "ecosystem_matter_energy_flow",
      title: "Ecosystem matter loop and one-way energy path",
      modelDisclaimer: "Representative system model showing closed matter arrows and open energy arrows.",
      labels: [
        { id: "light-in", label: "Sunlight in", description: "Continuous energy input captured by producers", revealOrder: 1 },
        { id: "matter-loop", label: "Matter loop", description: "Atoms cycle among producers, consumers, decomposers, air, water, and soil", revealOrder: 2 },
        { id: "heat-out", label: "Heat out", description: "Energy leaves the food web as motion and warmth", revealOrder: 3 },
      ],
      accessibleDescription:
        "A system diagram with two arrow styles. Solid circular arrows show carbon, water, and mineral particles looping from air and water into producers, then to consumers, then to decomposers, and back into air, water, and soil. Dashed straight arrows enter from sunlight at producers and exit from every organism as heat.",
      checkSafeDescription:
        "A system diagram showing producers, consumers, decomposers, and nonliving air, water, and soil connected by arrows.",
    },
  ],
  sources: [],
  essentialDistinctions: [
    "matter particles cycle repeatedly between living and nonliving parts of an ecosystem",
    "energy flows one way entering as light and leaving as heat",
    "light supplies energy rather than matter atoms",
  ],
};

function ecosystemsBundleDigest(bundle: ConceptContentBundle): string {
  const body = JSON.stringify({
    version: AUTHORED_BUNDLE_TEXT_VERSION,
    template: bundle.template,
    prerequisiteTemplates: bundle.prerequisiteTemplates,
    representations: bundle.representations,
    prerequisiteTeaching: bundle.prerequisiteTeaching,
    freshChecks: bundle.freshChecks,
    delayedReviewForms: bundle.delayedReviewForms,
    modelConstructionTasks: bundle.modelConstructionTasks,
    assessmentRubric: bundle.assessmentRubric,
    claimScopeBoundary: bundle.claimScopeBoundary,
    glossary: bundle.glossary,
    diagrams: bundle.diagrams,
  });
  return `sha256:${createHash("sha256").update(body).digest("hex")}`;
}

SCIENCE_ECOSYSTEMS_BUNDLE.sources.push(
  {
    sourceId: `aivo-content:${AUTHORED_BUNDLE_TEXT_VERSION}`,
    contentHash: ecosystemsBundleDigest(SCIENCE_ECOSYSTEMS_BUNDLE),
    kind: "authored_bundle",
    citation: "AIVO authored concept bundle — ecosystems matter cycling and energy flow, v1 (Grade 7 target + MS-LS2-3 pond model construction & rubric + Grade 5 particle bridge)",
  },
  {
    sourceId: "ngss:MS-LS2-3+5-PS1-1",
    contentHash: `sha256:${createHash("sha256").update("NGSS MS-LS2-3 cycling of matter and flow of energy in ecosystems + NGSS 5-PS1-1 particle model of matter").digest("hex")}`,
    kind: "standard_reference",
    citation: "NGSS MS-LS2-3 and 5-PS1-1 (illustrative middle-school target and Grade 5 prerequisite reference)",
  },
);
