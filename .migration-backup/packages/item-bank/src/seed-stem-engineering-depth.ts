/**
 * STEM & Engineering item bank — K-12 depth seed (honest-coverage
 * completion, Sprint 09 follow-up).
 *
 * Hand-authored items layered over the generated expansion baseline
 * (`seed-expansion-subjects.ts`, which recycles 5 prompts across 20
 * items) so every K-12 band clears the >=3 authored-items bar with
 * genuinely distinct, grade-appropriate assessments. Every item targets
 * the engineering design cycle — define → ideate → prototype → test →
 * iterate — plus criteria/constraints and tradeoff reasoning.
 *
 * Skill IDs follow the subject's existing `stem_engineering.<band>.<skill>`
 * convention; `gradeBandFromSkillId` decodes the band from the first
 * dot-separated `K`/`1`-`12` token, so every item here attributes to the
 * band named in its skillId.
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-09-01T00:00:00Z";

function v(itemId: string, body: Record<string, unknown>): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType: "choice_grid",
    },
  ];
}

export const STEM_ENGINEERING_DEPTH_ITEMS: readonly Item[] = [
  // ---- K (+1): define a simple problem ----
  {
    id: "stem_engineering.K.define.wet-teddy",
    skillId: "stem_engineering.K.define",
    variants: v("stem_engineering.K.define.wet-teddy", {
      stem: "Your teddy bear gets wet when you carry it in the rain. What could you design to solve this problem?",
      choices: ["A cover to keep the rain off", "A heavier teddy bear", "A louder bell for your bike"],
      correctAnswer: "A cover to keep the rain off",
    }),
  },

  // ---- 1 (+1): sketch/plan a solution ----
  {
    id: "stem_engineering.1.ideate.bird-feeder-sketch",
    skillId: "stem_engineering.1.ideate",
    variants: v("stem_engineering.1.ideate.bird-feeder-sketch", {
      stem: "Before building a bird feeder, why is it helpful to draw a picture of your idea first?",
      choices: [
        "The drawing helps you plan and share your idea",
        "Drawings are what the birds eat",
        "Drawing means you never have to build it",
      ],
      correctAnswer: "The drawing helps you plan and share your idea",
    }),
  },

  // ---- 2 (+1): compare test results ----
  {
    id: "stem_engineering.2.testing.paper-bridges",
    skillId: "stem_engineering.2.testing",
    variants: v("stem_engineering.2.testing.paper-bridges", {
      stem: "Two paper bridges were tested with blocks. Bridge A held 4 blocks before bending. Bridge B held 7 blocks. What did the test show?",
      choices: [
        "Bridge B's shape held more weight, so it worked better",
        "Bridge A worked better because it bent first",
        "The blocks were the wrong thing to test with",
      ],
      correctAnswer: "Bridge B's shape held more weight, so it worked better",
    }),
  },

  // ---- 3 (+1): identify a constraint ----
  {
    id: "stem_engineering.3.constraints.marble-run",
    skillId: "stem_engineering.3.constraints",
    variants: v("stem_engineering.3.constraints.marble-run", {
      stem: "Your class must build a marble run using no more than 10 straws and finish it by Friday. Which of these is a constraint on the design?",
      choices: [
        "You may use no more than 10 straws",
        "The marble is round",
        "Marble runs are fun to watch",
      ],
      correctAnswer: "You may use no more than 10 straws",
    }),
  },

  // ---- 4 (+1): plan a fair test ----
  {
    id: "stem_engineering.4.testing.fair-airplane-test",
    skillId: "stem_engineering.4.testing",
    variants: v("stem_engineering.4.testing.fair-airplane-test", {
      stem: "You want to find out which of three paper airplane designs flies farthest. Which plan gives a fair test?",
      choices: [
        "Throw each plane the same way, from the same spot, and measure each distance",
        "Throw your favorite design harder than the others",
        "Test only the design you think will win",
      ],
      correctAnswer: "Throw each plane the same way, from the same spot, and measure each distance",
    }),
  },

  // ---- 5 (+1): iterate from test data against a criterion ----
  {
    id: "stem_engineering.5.iteration.solar-oven",
    skillId: "stem_engineering.5.iteration",
    variants: v("stem_engineering.5.iteration.solar-oven", {
      stem: "Your model solar oven reached 60°C, but the success criterion was 75°C. What is the best next step?",
      choices: [
        "Change one part of the design, such as adding foil reflectors, and test again",
        "Say the oven met the goal anyway",
        "Delete the temperature data and stop testing",
      ],
      correctAnswer: "Change one part of the design, such as adding foil reflectors, and test again",
    }),
  },

  // ---- 6 (+1): distinguish criteria from constraints ----
  {
    id: "stem_engineering.6.criteria.phone-case",
    skillId: "stem_engineering.6.criteria",
    variants: v("stem_engineering.6.criteria.phone-case", {
      stem: "A team is designing a phone case. \"Survives a 2-meter drop\" is one requirement, and \"must cost under $5 to manufacture\" is another. In design terms, these are a ___ and a ___.",
      choices: [
        "criterion for success; constraint on the design",
        "constraint on the design; criterion for success",
        "prototype; fair test",
        "tradeoff; iteration",
      ],
      correctAnswer: "criterion for success; constraint on the design",
    }),
  },

  // ---- 7 (+2): evaluate competing solutions; combine best features ----
  {
    id: "stem_engineering.7.evaluation.filter-matrix",
    skillId: "stem_engineering.7.evaluation",
    variants: v("stem_engineering.7.evaluation.filter-matrix", {
      stem: "Three water-filter designs are scored 1-3 in a decision matrix on flow rate, particle removal, and cost. Filter A scores 3, 3, 1. Filter B scores 2, 3, 3. Filter C scores 3, 1, 3. With all criteria weighted equally, which filter ranks highest?",
      choices: ["Filter B", "Filter A", "Filter C", "All three tie"],
      correctAnswer: "Filter B",
    }),
  },
  {
    id: "stem_engineering.7.analysis.combine-features",
    skillId: "stem_engineering.7.analysis",
    variants: v("stem_engineering.7.analysis.combine-features", {
      stem: "Test data shows that Design X's wide base keeps a robot arm from tipping, while Design Y's curved arm lifts objects higher. What should the team do with these results?",
      choices: [
        "Combine the wide base and the curved arm into a new design and test it",
        "Choose Design X and ignore what the data showed about Y",
        "Discard both designs and start with no data",
        "Declare both designs finished without changes",
      ],
      correctAnswer: "Combine the wide base and the curved arm into a new design and test it",
    }),
  },

  // ---- 8 (+2): iterative model refinement; controlled variables ----
  {
    id: "stem_engineering.8.iteration.gripper-trials",
    skillId: "stem_engineering.8.iteration",
    variants: v("stem_engineering.8.iteration.gripper-trials", {
      stem: "A team's cardboard gripper drops the ball in 8 of 20 trials. They adjust the string tension, run the same 20-trial test, and record the new failure rate. This process is best described as:",
      choices: [
        "Iterative testing and refinement of a model",
        "Brainstorming possible solutions",
        "Defining the design problem",
        "Advertising the finished product",
      ],
      correctAnswer: "Iterative testing and refinement of a model",
    }),
  },
  {
    id: "stem_engineering.8.testing.wing-length-controls",
    skillId: "stem_engineering.8.testing",
    variants: v("stem_engineering.8.testing.wing-length-controls", {
      stem: "You are testing whether wing length changes how far a rubber-band airplane flies. Which variables must be held constant across trials?",
      choices: [
        "The number of rubber-band winds, the launch angle, and the plane body",
        "Only the color of the wings",
        "None — every variable should change each trial",
        "The distance the plane flies",
      ],
      correctAnswer: "The number of rubber-band winds, the launch angle, and the plane body",
    }),
  },

  // ---- 9 (+2): frame a global challenge with criteria/constraints ----
  {
    id: "stem_engineering.9.problem-framing.water-scarcity",
    skillId: "stem_engineering.9.problem-framing",
    variants: v("stem_engineering.9.problem-framing.water-scarcity", {
      stem: "An engineering team is framing the challenge of urban water scarcity. Which pair states a quantitative criterion and a constraint precisely enough to guide design work?",
      choices: [
        "\"Deliver at least 50 liters per person per day\" and \"use only the city's existing pipe network\"",
        "\"Water is important\" and \"people like water\"",
        "\"Make the system good\" and \"keep it fairly cheap\"",
        "\"Solve it eventually\" and \"try reasonably hard\"",
      ],
      correctAnswer:
        "\"Deliver at least 50 liters per person per day\" and \"use only the city's existing pipe network\"",
    }),
  },
  {
    id: "stem_engineering.9.stakeholders.ventilator-interviews",
    skillId: "stem_engineering.9.stakeholders",
    variants: v("stem_engineering.9.stakeholders.ventilator-interviews", {
      stem: "Before designing a low-cost ventilator, engineers interview nurses about the conditions it will be used in. Why does this work belong in the problem-definition phase?",
      choices: [
        "Stakeholder needs are translated into measurable criteria and constraints for the design",
        "Interviews make prototyping unnecessary",
        "Interviews delay the schedule so testing can be skipped",
        "The nurses will manufacture the ventilator themselves",
      ],
      correctAnswer:
        "Stakeholder needs are translated into measurable criteria and constraints for the design",
    }),
  },

  // ---- 10 (+2): decompose complex problems; subsystem interfaces ----
  {
    id: "stem_engineering.10.decomposition.food-waste",
    skillId: "stem_engineering.10.decomposition",
    variants: v("stem_engineering.10.decomposition.food-waste", {
      stem: "A team tackles \"reduce campus food waste\" by splitting it into subproblems: measuring waste streams, redesigning serving sizes, and building composting logistics. Which engineering practice is this?",
      choices: [
        "Breaking a complex real-world problem into smaller, more manageable problems",
        "Prototyping the final integrated solution before analysis",
        "Removing constraints so the problem gets simpler",
        "Skipping criteria so any outcome counts as success",
      ],
      correctAnswer: "Breaking a complex real-world problem into smaller, more manageable problems",
    }),
  },
  {
    id: "stem_engineering.10.systems.gokart-interfaces",
    skillId: "stem_engineering.10.systems",
    variants: v("stem_engineering.10.systems.gokart-interfaces", {
      stem: "After decomposing an electric go-kart into battery, motor, and braking subsystems, why must the team agree on the interfaces between subsystems early?",
      choices: [
        "So subsystems designed independently will still integrate and function together",
        "So each sub-team can permanently ignore the other subsystems",
        "Because defined interfaces eliminate the need for any testing",
        "To raise the total cost of the project on purpose",
      ],
      correctAnswer: "So subsystems designed independently will still integrate and function together",
    }),
  },

  // ---- 11 (+2): tradeoff evaluation; broader impacts ----
  {
    id: "stem_engineering.11.tradeoffs.bridge-safety-factor",
    skillId: "stem_engineering.11.tradeoffs",
    variants: v("stem_engineering.11.tradeoffs.bridge-safety-factor", {
      stem: "A pedestrian-bridge review compares two options. Option 1 is cheapest but has a safety factor of 1.5. Option 2 costs 20% more, has a safety factor of 3.0, and is otherwise similar. The review board has prioritized public safety over cost. Which evaluation is sound?",
      choices: [
        "Select Option 2: under the prioritized criteria, the higher safety factor justifies the added cost",
        "Select Option 1: cost always outranks safety in engineering evaluations",
        "Select neither: tradeoffs between criteria can never be resolved",
        "Choose at random: prioritizing criteria makes evaluation arbitrary",
      ],
      correctAnswer:
        "Select Option 2: under the prioritized criteria, the higher safety factor justifies the added cost",
    }),
  },
  {
    id: "stem_engineering.11.impacts.dam-wetlands",
    skillId: "stem_engineering.11.impacts",
    variants: v("stem_engineering.11.impacts.dam-wetlands", {
      stem: "A proposed hydroelectric dam meets its cost and reliability criteria but would flood wetlands used by migratory birds. In a complete evaluation of the design, this environmental impact should be:",
      choices: [
        "Weighed as an evaluation criterion alongside cost, safety, and reliability",
        "Ignored, since the technical criteria are already satisfied",
        "Counted as a benefit of the design",
        "Left out of the engineering documentation",
      ],
      correctAnswer: "Weighed as an evaluation criterion alongside cost, safety, and reliability",
    }),
  },

  // ---- 12 (+2): simulation of complex systems; capstone optimization ----
  {
    id: "stem_engineering.12.simulation.turbine-blade",
    skillId: "stem_engineering.12.simulation",
    variants: v("stem_engineering.12.simulation.turbine-blade", {
      stem: "Why do engineers run a finite-element simulation of a wind-turbine blade across thousands of load cases before fabricating a physical prototype?",
      choices: [
        "Simulation shows how the complex system responds to design changes at far lower cost and risk than building each variant",
        "Simulations are perfectly accurate, so physical testing is obsolete",
        "Running the software physically strengthens the blade material",
        "Regulations prohibit building physical prototypes of turbine blades",
      ],
      correctAnswer:
        "Simulation shows how the complex system responds to design changes at far lower cost and risk than building each variant",
    }),
  },
  {
    id: "stem_engineering.12.optimization.drone-payload",
    skillId: "stem_engineering.12.optimization",
    variants: v("stem_engineering.12.optimization.drone-payload", {
      stem: "In a capstone project, a student's drone meets its flight-time requirement only when the payload is reduced below the specified 500 g minimum. Which response reflects disciplined design optimization?",
      choices: [
        "Re-examine the tradeoff — adjust battery mass, motor efficiency, or frame weight — then retest against both requirements",
        "Quietly redefine success as \"the drone flies at all\"",
        "Report the flight-time result and omit the payload data",
        "Abandon the requirements document and demo whatever works",
      ],
      correctAnswer:
        "Re-examine the tradeoff — adjust battery mass, motor efficiency, or frame weight — then retest against both requirements",
    }),
  },
];
