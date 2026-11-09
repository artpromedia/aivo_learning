/**
 * Science item bank — production seed (Sprint 2).
 *
 * Items reference NGSS skillIds (substring `science|ngss`) so the
 * coverage scanner attributes every item to `science`. Items are direct
 * object literals so the audit's `{ id ... skillId }` regex matches.
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-05-25T00:00:00Z";

function v(
  itemId: string,
  body: Record<string, unknown>,
  surfaceType: NonNullable<ItemVariant["surfaceType"]>,
): ItemVariant[] {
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
      surfaceType,
    },
  ];
}

export const SCIENCE_PRODUCTION_ITEMS: readonly Item[] = [
  // Kindergarten — Forces & Energy
  {
    id: "science.k.ps2.push-pull",
    skillId: "ngss.K-PS2-1",
    variants: v(
      "science.k.ps2.push-pull",
      {
        stem: "Which is a push?",
        choices: ["Pulling a wagon toward you", "Pushing a swing away", "Holding still"],
        correctAnswer: "Pushing a swing away",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.k.ps2.direction",
    skillId: "ngss.K-PS2-2",
    variants: v(
      "science.k.ps2.direction",
      {
        stem: "You roll a ball forward. To make it roll left instead, you should ___.",
        choices: ["Push it from the right side", "Hold it still", "Pull it backwards"],
        correctAnswer: "Push it from the right side",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.k.ps3.sunlight-warm",
    skillId: "ngss.K-PS3-1",
    variants: v(
      "science.k.ps3.sunlight-warm",
      {
        stem: "What does sunlight do to objects on Earth?",
        choices: ["Cools them", "Warms them", "Makes them quiet"],
        correctAnswer: "Warms them",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.k.ps2.gentle-push",
    skillId: "ngss.K-PS2-1",
    variants: v(
      "science.k.ps2.gentle-push",
      {
        stem: "A gentle push moves an object ___ than a strong push.",
        choices: ["Slower", "Faster", "The same"],
        correctAnswer: "Slower",
      },
      "choice_grid",
    ),
  },

  // Grade 1-2
  {
    id: "science.1.ps.materials",
    skillId: "ngss.K-PS2-1",
    variants: v(
      "science.1.ps.materials",
      {
        stem: "Which material is best for a raincoat: cotton, plastic, or paper?",
        choices: ["Cotton", "Plastic", "Paper"],
        correctAnswer: "Plastic",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.2.ps.melting",
    skillId: "ngss.K-PS3-1",
    variants: v(
      "science.2.ps.melting",
      {
        stem: "What happens to an ice cube left in the sun?",
        choices: ["It stays frozen", "It melts into water", "It turns into a rock"],
        correctAnswer: "It melts into water",
      },
      "choice_grid",
    ),
  },

  // Grade 3 — Life Science + Forces
  {
    id: "science.3.ls1.lifecycle",
    skillId: "ngss.3-LS1-1",
    variants: v(
      "science.3.ls1.lifecycle",
      {
        stem: "Which is the correct order for a butterfly's life cycle?",
        choices: [
          "Egg → Caterpillar → Chrysalis → Butterfly",
          "Butterfly → Egg → Caterpillar",
          "Chrysalis → Egg → Butterfly",
        ],
        correctAnswer: "Egg → Caterpillar → Chrysalis → Butterfly",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.3.ps2.balanced-forces",
    skillId: "ngss.3-PS2-1",
    variants: v(
      "science.3.ps2.balanced-forces",
      {
        stem: "Two students pull a rope in opposite directions with equal force. The rope ___.",
        choices: ["Moves to the stronger side", "Stays still", "Falls down"],
        correctAnswer: "Stays still",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.3.ls1.plant-growth",
    skillId: "ngss.3-LS1-1",
    variants: v(
      "science.3.ls1.plant-growth",
      {
        stem: "A seed needs ___ to grow.",
        choices: ["Water and light", "Only sand", "Only darkness"],
        correctAnswer: "Water and light",
      },
      "choice_grid",
    ),
  },

  // Grade 4 — Energy & Earth Science
  {
    id: "science.4.ps3.energy-speed",
    skillId: "ngss.4-PS3-1",
    variants: v(
      "science.4.ps3.energy-speed",
      {
        stem: "A car moving 60 mph has ___ kinetic energy than a car moving 30 mph.",
        choices: ["Less", "More", "The same"],
        correctAnswer: "More",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.4.ess2.weathering",
    skillId: "ngss.4-ESS2-1",
    variants: v(
      "science.4.ess2.weathering",
      {
        stem: "Wind and water slowly breaking a rock into smaller pieces is called ___.",
        choices: ["Erosion", "Weathering", "Building"],
        correctAnswer: "Weathering",
      },
      "choice_grid",
    ),
  },

  // Grade 5 — Matter & Astronomy
  {
    id: "science.5.ps1.particles",
    skillId: "ngss.5-PS1-1",
    variants: v(
      "science.5.ps1.particles",
      {
        stem: "All matter is made of tiny pieces too small to see. These are called ___.",
        choices: ["Particles", "Pieces", "Cells"],
        correctAnswer: "Particles",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.5.ess1.sun-star",
    skillId: "ngss.5-ESS1-1",
    variants: v(
      "science.5.ess1.sun-star",
      {
        stem: "Why does the Sun look brighter than other stars?",
        choices: ["It is hotter", "It is closer to Earth", "It is bigger"],
        correctAnswer: "It is closer to Earth",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.5.ps1.states",
    skillId: "ngss.5-PS1-1",
    variants: v(
      "science.5.ps1.states",
      {
        stem: "Which is NOT a state of matter?",
        choices: ["Solid", "Liquid", "Gas", "Energy"],
        correctAnswer: "Energy",
      },
      "choice_grid",
    ),
  },

  // Grade 6 — Chemistry & Biology
  {
    id: "science.6.ps1.molecule",
    skillId: "ngss.MS-PS1-1.g6",
    variants: v(
      "science.6.ps1.molecule",
      { stem: "A water molecule (H₂O) is made of how many hydrogen atoms?", correctAnswer: "2" },
      "math_expression",
    ),
  },
  {
    id: "science.6.ls1.cells",
    skillId: "ngss.MS-LS1-1.g6",
    variants: v(
      "science.6.ls1.cells",
      {
        stem: "All living things are made of ___.",
        choices: ["Rocks", "Cells", "Wires"],
        correctAnswer: "Cells",
      },
      "choice_grid",
    ),
  },

  // Grade 7 — Forces & Ecosystems
  {
    id: "science.7.ps2.net-force",
    skillId: "ngss.MS-PS2-2.g7",
    variants: v(
      "science.7.ps2.net-force",
      {
        stem: "If 10 N pushes a box right and 6 N pushes left, what is the net force in N (right)?",
        correctAnswer: "4",
      },
      "math_expression",
    ),
  },
  {
    id: "science.7.ls2.ecosystem-change",
    skillId: "ngss.MS-LS2-4.g7",
    variants: v(
      "science.7.ls2.ecosystem-change",
      {
        stem: "Removing wolves from a forest is most likely to cause ___.",
        choices: ["A drop in deer population", "An increase in deer population", "No change"],
        correctAnswer: "An increase in deer population",
      },
      "choice_grid",
    ),
  },

  // Grade 8 — Earth/Space & Energy
  {
    id: "science.8.ess1.phases",
    skillId: "ngss.MS-ESS1-1.g8",
    variants: v(
      "science.8.ess1.phases",
      {
        stem: "A lunar eclipse happens when ___.",
        choices: [
          "The Moon is between the Sun and Earth",
          "Earth is between the Sun and the Moon",
          "The Sun moves between Earth and the Moon",
        ],
        correctAnswer: "Earth is between the Sun and the Moon",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.8.ps3.kinetic-mass",
    skillId: "ngss.MS-PS3-1.g8",
    variants: v(
      "science.8.ps3.kinetic-mass",
      {
        stem: "Doubling the speed of an object multiplies its kinetic energy by ___.",
        choices: ["2", "4", "0.5"],
        correctAnswer: "4",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.8.ps3.kinetic-graph",
    skillId: "ngss.MS-PS3-1.g8",
    variants: v(
      "science.8.ps3.kinetic-graph",
      {
        stem: "Kinetic energy depends on which two quantities?",
        choices: ["Mass and speed", "Mass and colour", "Speed and weight"],
        correctAnswer: "Mass and speed",
      },
      "choice_grid",
    ),
  },

  // ---------------------------------------------------------------------
  // K-12 completion pack (Sprint: honest-coverage remediation).
  // Grade 1-2 items reference the NGSS 1-PS4 / 2-PS1 skills in
  // `ngss-k2-physical-science`; grade 9-12 items reference HS performance
  // expectations in `ngss-science-9-12`, with a `.g<N>` grade suffix so
  // `gradeBandForItem` attributes each item to the band the graph anchors
  // that PE to (same convention as the MS `.g6/.g7/.g8` items above).
  // ---------------------------------------------------------------------

  // Grade 1 — Waves: Light and Sound (1-PS4)
  {
    id: "science.1.ps4.vibration-sound",
    skillId: "ngss.1-PS4-1",
    variants: v(
      "science.1.ps4.vibration-sound",
      {
        stem: "A student plucks a stretched rubber band and hears a sound. What is the rubber band doing while the sound plays?",
        choices: ["Shaking back and forth very fast", "Staying perfectly still", "Getting colder"],
        correctAnswer: "Shaking back and forth very fast",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.1.ps4.seeing-in-dark",
    skillId: "ngss.1-PS4-2",
    variants: v(
      "science.1.ps4.seeing-in-dark",
      {
        stem: "A toy is on a table in a room with no windows and the lamp turned off. What do you need so you can see the toy?",
        choices: ["Light shining on the toy", "A quieter room", "A bigger table"],
        correctAnswer: "Light shining on the toy",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.1.ps4.light-through",
    skillId: "ngss.1-PS4-3",
    variants: v(
      "science.1.ps4.light-through",
      {
        stem: "You shine a flashlight at three objects. Which one lets the MOST light pass through?",
        choices: ["A clear glass window", "A wooden door", "A brick wall"],
        correctAnswer: "A clear glass window",
      },
      "choice_grid",
    ),
  },

  // Grade 2 — Matter and Its Interactions (2-PS1)
  {
    id: "science.2.ps1.sort-properties",
    skillId: "ngss.2-PS1-1",
    variants: v(
      "science.2.ps1.sort-properties",
      {
        stem: "A class is sorting materials into groups. Which is a way to sort them by a property you can observe?",
        choices: [
          "By whether they feel hard or soft",
          "By how much they cost at the store",
          "By who brought them to class",
        ],
        correctAnswer: "By whether they feel hard or soft",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.2.ps1.boat-material",
    skillId: "ngss.2-PS1-2",
    variants: v(
      "science.2.ps1.boat-material",
      {
        stem: "Students test materials to build a toy boat that must float. Which test result shows the BEST material for the boat?",
        choices: [
          "Foam that floats and does not soak up water",
          "A sponge that soaks up water and sinks lower and lower",
          "A metal block that sinks right away",
        ],
        correctAnswer: "Foam that floats and does not soak up water",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.2.ps1.reversible-change",
    skillId: "ngss.2-PS1-4",
    variants: v(
      "science.2.ps1.reversible-change",
      {
        stem: "Which change can be undone (reversed)?",
        choices: [
          "Freezing water into ice",
          "Baking batter into a cake",
          "Burning a piece of paper",
        ],
        correctAnswer: "Freezing water into ice",
      },
      "choice_grid",
    ),
  },

  // Grade 4 — Earth's changing surface (4-ESS2)
  {
    id: "science.4.ess2.chalk-model",
    skillId: "ngss.4-ESS2-1",
    variants: v(
      "science.4.ess2.chalk-model",
      {
        stem: "Students put pieces of chalk in a jar of water and gently shake the jar once a day. After a week the pieces are smaller and rounder. What real process does this model show?",
        choices: [
          "Water weathering rock by slowly wearing it down",
          "Rock melting because the water is hot",
          "New rock growing when minerals get wet",
        ],
        correctAnswer: "Water weathering rock by slowly wearing it down",
      },
      "choice_grid",
    ),
  },

  // Grade 6 — Structure of matter (MS-PS1)
  {
    id: "science.6.ps1.co2-model",
    skillId: "ngss.MS-PS1-1.g6",
    variants: v(
      "science.6.ps1.co2-model",
      {
        stem: "Carbon dioxide has the chemical formula CO₂. Which model correctly describes ONE molecule of carbon dioxide?",
        choices: [
          "One carbon atom joined to two oxygen atoms",
          "Two carbon atoms joined to one oxygen atom",
          "One carbon atom joined to two hydrogen atoms",
          "A mixture of separate carbon and oxygen atoms that are not joined",
        ],
        correctAnswer: "One carbon atom joined to two oxygen atoms",
      },
      "choice_grid",
    ),
  },

  // Grade 7 — Forces and motion (MS-PS2)
  {
    id: "science.7.ps2.cart-mass",
    skillId: "ngss.MS-PS2-2.g7",
    variants: v(
      "science.7.ps2.cart-mass",
      {
        stem: "Two identical shopping carts each get the same strength push. Cart A is empty; Cart B is loaded with heavy bags. What happens, and why?",
        choices: [
          "Cart A speeds up more, because the same force acts on less mass",
          "Cart B speeds up more, because heavier objects always move faster",
          "Both speed up the same amount, because the pushes are equal",
          "Neither cart moves, because the forces cancel out",
        ],
        correctAnswer: "Cart A speeds up more, because the same force acts on less mass",
      },
      "choice_grid",
    ),
  },

  // Grade 9 — Introductory chemistry, physics, and biology (HS PEs)
  {
    id: "science.9.ps1.group-trends",
    skillId: "ngss.HS-PS1-1.g9",
    variants: v(
      "science.9.ps1.group-trends",
      {
        stem: "Sodium (Na) and potassium (K) are both in Group 1 of the periodic table. Based on periodic table patterns, what should you predict about potassium's chemistry?",
        choices: [
          "It reacts similarly to sodium, because elements in the same group have the same number of valence electrons",
          "It is chemically inert, because all metals resist reaction",
          "It behaves like chlorine, because both have high atomic numbers",
          "Its behavior cannot be predicted without testing every element",
        ],
        correctAnswer:
          "It reacts similarly to sodium, because elements in the same group have the same number of valence electrons",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.9.ps2.second-law",
    skillId: "ngss.HS-PS2-1.g9",
    variants: v(
      "science.9.ps2.second-law",
      {
        stem: "A 1,200 kg car accelerates at 2.5 m/s² on a straight, level road. According to Newton's second law (F = ma), what is the net force acting on the car?",
        choices: ["3,000 N", "480 N", "1,202.5 N", "300 N"],
        correctAnswer: "3,000 N",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.9.ls1.dna-to-protein",
    skillId: "ngss.HS-LS1-1.g9",
    variants: v(
      "science.9.ls1.dna-to-protein",
      {
        stem: "A mutation changes the base sequence of a gene. How could this change affect the protein that the gene codes for?",
        choices: [
          "The order of amino acids may change, which can alter the protein's structure and function",
          "Nothing changes, because DNA sequence and protein structure are unrelated",
          "The protein gains extra DNA bases in its chain",
          "The protein's function changes only if the cell membrane also mutates",
        ],
        correctAnswer:
          "The order of amino acids may change, which can alter the protein's structure and function",
      },
      "choice_grid",
    ),
  },

  // Grade 10 — Quantitative chemistry, ecology, and climate (HS PEs)
  {
    id: "science.10.ps1.mass-conservation",
    skillId: "ngss.HS-PS1-7.g10",
    variants: v(
      "science.10.ps1.mass-conservation",
      {
        stem: "In the combustion reaction CH₄ + 2O₂ → CO₂ + 2H₂O, 16 g of methane reacts completely with 64 g of oxygen. What total mass of products must form?",
        choices: ["80 g", "48 g", "16 g", "It cannot be determined from the information given"],
        correctAnswer: "80 g",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.10.ls2.trophic-energy",
    skillId: "ngss.HS-LS2-4.g10",
    variants: v(
      "science.10.ls2.trophic-energy",
      {
        stem: "Producers in a grassland store 10,000 kJ of energy. Using the approximate 10% rule for energy transfer between trophic levels, about how much of that energy is available to secondary consumers (the third trophic level)?",
        choices: ["100 kJ", "1,000 kJ", "10,000 kJ", "5,000 kJ"],
        correctAnswer: "100 kJ",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.10.ess2.ice-albedo",
    skillId: "ngss.HS-ESS2-4.g10",
    variants: v(
      "science.10.ess2.ice-albedo",
      {
        stem: "As Arctic sea ice melts, darker ocean water is exposed. The darker water absorbs more sunlight, warms, and melts more ice. In Earth's climate system, this process is best described as ___.",
        choices: [
          "A positive feedback loop that amplifies the initial warming",
          "A negative feedback loop that returns the system to its starting state",
          "A random fluctuation with no net effect on energy flow",
          "A process confined to the geosphere",
        ],
        correctAnswer: "A positive feedback loop that amplifies the initial warming",
      },
      "choice_grid",
    ),
  },

  // Grade 11 — Waves, genetics, and evolution (HS PEs)
  {
    id: "science.11.ps4.wave-equation",
    skillId: "ngss.HS-PS4-1.g11",
    variants: v(
      "science.11.ps4.wave-equation",
      {
        stem: "A sound wave in air has a frequency of 440 Hz and travels at 343 m/s. Using v = fλ, what is its approximate wavelength?",
        choices: ["0.78 m", "1.28 m", "0.44 m", "150,920 m"],
        correctAnswer: "0.78 m",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.11.ls3.new-alleles",
    skillId: "ngss.HS-LS3-2.g11",
    variants: v(
      "science.11.ls3.new-alleles",
      {
        stem: "Which process introduces entirely NEW alleles into a population's gene pool, rather than reshuffling alleles that already exist?",
        choices: [
          "Mutation of DNA sequences",
          "Crossing over during meiosis",
          "Independent assortment of chromosomes",
          "Random fertilization of gametes",
        ],
        correctAnswer: "Mutation of DNA sequences",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.11.ls4.antibiotic-selection",
    skillId: "ngss.HS-LS4-2.g11",
    variants: v(
      "science.11.ls4.antibiotic-selection",
      {
        stem: "A bacterial population is exposed to an antibiotic. A few cells already carry an allele for resistance; they survive and reproduce, and after many generations most of the population is resistant. Which statement best explains this outcome?",
        choices: [
          "Individuals with a heritable advantage reproduced more, shifting allele frequencies across generations",
          "The antibiotic caused each surviving bacterium to deliberately change its own DNA",
          "The population evolved because every cell mutated in the same way at the same time",
          "Allele frequencies stayed the same while only the bacteria's behavior changed",
        ],
        correctAnswer:
          "Individuals with a heritable advantage reproduced more, shifting allele frequencies across generations",
      },
      "choice_grid",
    ),
  },

  // Grade 12 — Capstone: nuclear processes, Earth-systems modeling,
  // and engineering simulation (HS PEs)
  {
    id: "science.12.ps1.fission-fusion",
    skillId: "ngss.HS-PS1-8.g12",
    variants: v(
      "science.12.ps1.fission-fusion",
      {
        stem: "Which statement correctly contrasts nuclear fission and nuclear fusion?",
        choices: [
          "Fission splits a heavy nucleus into lighter nuclei, while fusion combines light nuclei into a heavier nucleus",
          "Fission combines light nuclei, while fusion splits heavy nuclei apart",
          "Both processes leave the composition of the nucleus unchanged",
          "Fusion releases no energy, while fission releases energy only in stars",
        ],
        correctAnswer:
          "Fission splits a heavy nucleus into lighter nuclei, while fusion combines light nuclei into a heavier nucleus",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.12.ess3.ocean-acidification",
    skillId: "ngss.HS-ESS3-6.g12",
    variants: v(
      "science.12.ess3.ocean-acidification",
      {
        stem: "A computational climate model shows that as atmospheric CO₂ rises, ocean surface water absorbs more CO₂ and its pH decreases. Which relationship among Earth's systems does this output illustrate?",
        choices: [
          "The atmosphere and hydrosphere exchange matter, so a human-driven change in one modifies the other",
          "The geosphere sets ocean chemistry, so atmospheric changes cannot affect pH",
          "Ocean pH is controlled only by the biosphere and is independent of CO₂ levels",
          "Earth's systems are isolated, so added CO₂ stays in the atmosphere",
        ],
        correctAnswer:
          "The atmosphere and hydrosphere exchange matter, so a human-driven change in one modifies the other",
      },
      "choice_grid",
    ),
  },
  {
    id: "science.12.ets1.levee-simulation",
    skillId: "ngss.HS-ETS1-4.g12",
    variants: v(
      "science.12.ets1.levee-simulation",
      {
        stem: "An engineering team must evaluate how a proposed levee system would perform across thousands of storm scenarios with interacting variables such as rainfall, tide, and soil saturation. Why is a computer simulation the most appropriate tool for this evaluation?",
        choices: [
          "It can model interactions among many variables across scenarios that would be impractical to test physically",
          "It guarantees the levee can never fail once the model runs without errors",
          "It removes the need to define design criteria and constraints",
          "It produces a single exact prediction with no uncertainty",
        ],
        correctAnswer:
          "It can model interactions among many variables across scenarios that would be impractical to test physically",
      },
      "choice_grid",
    ),
  },
];
