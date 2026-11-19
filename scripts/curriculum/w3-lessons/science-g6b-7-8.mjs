/**
 * K12-9 Wave 3 authored skill-lesson source: Science Grades 6 (Part B), 7, and 8
 * (`science-g6b-7-8`, 39 skills: 29 Grade 6 + 5 Grade 7 + 5 Grade 8).
 *
 * Middle-school NGSS MS inquiry lessons for Spark covering life science
 * (ecosystems, genetics, fossil record, comparative anatomy, embryology,
 * natural and artificial selection), physical science (extended atomic
 * networks, chemical reactions, thermal particle models, conservation of mass,
 * Newton's laws, force fields, potential/kinetic/thermal energy, waves, and
 * digital signals), earth-space science (Earth-Sun-Moon system), and Grades
 * 7-8 science practices (counterarguments, trial/control justification,
 * testing model limits, evaluating studies, diagnostic questions, and graphs).
 */

export const lessons = {
  // =========================================================================
  // GRADE 6 SCIENCE — PART B: LIFE SCIENCE (12 skills)
  // =========================================================================

  "ngss.ms-ls2-1.g6": {
    materials: "population trend graphs, rainfall-to-biomass tables, and limiting-factor highlighter strips",
    stimulus:
      "Cedar Basin Meadow Field Survey (Years 1–5)\nYear 1 (68 cm rain): Clover 420 g/m2 | Field Voles 310 | Red-Tailed Hawks 14\nYear 2 (71 cm rain): Clover 445 g/m2 | Field Voles 340 | Red-Tailed Hawks 16\nYear 3 (34 cm rain): Clover 190 g/m2 | Field Voles 165 | Red-Tailed Hawks 11\nYear 4 (29 cm rain): Clover 140 g/m2 | Field Voles 115 | Red-Tailed Hawks 7\nYear 5 (66 cm rain): Clover 395 g/m2 | Field Voles 275 | Red-Tailed Hawks 12",
    teach:
      "Every organism in an ecosystem depends on limited abiotic resources, such as water, sunlight, and shelter, as well as biotic resources like food plants or prey. When a key resource expands, individuals grow better and leave more surviving offspring, so the population rises. When that resource shrinks, growth slows, competition intensifies, and population size drops. In the Cedar Basin survey, rainfall fell from 71 cm in Year 2 to 29 cm in Year 4, which cut clover biomass by more than half. Because voles rely on clover and hawks hunt voles, both animal counts dropped right behind the plant decline, then rebounded once rain returned in Year 5.",
    guided: {
      prompt:
        "Using the Cedar Basin Meadow Field Survey, which claim best explains why the field vole count fell from 340 in Year 2 to 115 in Year 4?",
      choices: [
        "Two dry years reduced clover growth from 445 g/m2 to 140 g/m2, shrinking the voles' food supply",
        "Hawks doubled their hunting rate in Year 4 because hawk numbers jumped from 16 to 32 birds",
        "Clover roots released toxic minerals during Year 4 that drove voles permanently out of the basin",
      ],
      correct: 0,
      hint: "Compare the rainfall and clover columns for Years 2, 3, and 4 alongside the vole counts.",
    },
    practice: {
      prompt:
        "During Year 5 of the Cedar Basin survey, rainfall returned to 66 cm and clover recovered to 395 g/m2. What pattern does the table show for red-tailed hawks that year?",
      choices: [
        "Hawk counts dropped to zero because clover stems grew too dense for birds to spot prey",
        "Hawk numbers rose from 7 to 12 as larger vole populations restored their prey base",
        "Hawk numbers immediately exceeded Year 2 levels before vole numbers began climbing",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each field observation by whether it reflects resource abundance supporting growth or resource scarcity limiting a population.",
      pairs: [
        ["Warm spring runoff carries extra dissolved nutrients, tripling pond algae density", "Resource abundance supporting growth"],
        ["A late frost kills 80% of oak acorns, and winter squirrel survival drops sharply", "Resource scarcity limiting a population"],
        ["Clearing fallen logs removes damp shelter, cutting woodland salamander counts in half", "Resource scarcity limiting a population"],
        ["Opening a forest canopy lets sunlight reach the floor, boosting wild berry shrubs", "Resource abundance supporting growth"],
      ],
    },
    check: {
      prompt:
        "A biologist measures young trout length in two streams with equal water temperature. Stream A holds 9.2 mg/L dissolved oxygen and trout average 14.5 cm; Stream B holds 4.1 mg/L dissolved oxygen and trout average 8.8 cm. What does this evidence show?",
      choices: [
        "Dissolved oxygen affects only adult fish and leaves juvenile trout body size unchanged",
        "Stream B trout grew shorter strictly because Stream B had fewer submerged rocks for shade",
        "Lower dissolved oxygen in Stream B limited individual trout growth compared with Stream A",
      ],
      correct: 2,
    },
    reteach:
      "Read ecosystem resource tables from the bottom of the resource chain upward. First check the abiotic input, such as rainfall, light, dissolved oxygen, or soil nitrogen. Second check the producers that depend directly on that abiotic factor. Third trace how herbivores and predators respond to changes in their food or habitat. Remember that scarcity affects both individual organisms—smaller size, fewer eggs—and total population counts across the habitat.",
    transfer: {
      setting: "coastal kelp forest monitoring",
      prompt:
        "Marine logs from Monterey Cove show that when cold, nutrient-rich upwelling slowed during an El Nino year, kelp frond growth fell 60% and juvenile sea otter survival dropped 35%. Which conclusion matches these data?",
      choices: [
        "Reduced upwelling nutrients shrank kelp habitat and food availability, lowering otter survival",
        "Warmer surface water caused kelp plants to convert into rocky coral reefs overnight",
        "Sea otters stopped needing shelter or prey once coastal surface temperatures warmed",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A prairie reserve tracks wildflower nectar volume and bumblebee colonies for four summers: Summer 1 (high nectar: 48 colonies), Summer 2 (high nectar: 52 colonies), Summer 3 (drought, low nectar: 21 colonies), Summer 4 (moderate nectar: 34 colonies). Which explanation is best backed by this dataset?",
      choices: [
        "Bumblebee colony counts stay constant every summer regardless of local nectar supply",
        "Colony abundance rose and fell with nectar availability, dropping by more than half in the drought year",
        "Summer 3 had fewer colonies only because bees migrated permanently to arctic tundra",
      ],
      correct: 1,
      rubric: {
        what: "Cite quantitative resource data to explain changes in organism growth or population size",
        notYet: "States a conclusion about organisms without linking population or growth shifts to recorded resource values.",
        partly: "Identifies that a population changed when conditions shifted, needing one cue to cite exact numbers linking the resource to the population.",
        yes: "Uses specific resource and population data from the table to explain cause-and-effect changes in organism growth or abundance.",
      },
    },
  },

  "ngss.ms-ls2-2.g6": {
    materials: "biome interaction cards, ecological relationship matrices, and dual-ecosystem comparison mats",
    stimulus:
      "Cross-Ecosystem Interaction Log\nSonoran Desert: Cactus wren nests in cholla cactus (wren gains shelter; cactus unaffected); Desert kit fox hunts kangaroo rats; Creosote bushes drain shallow soil moisture around neighboring seedlings.\nCoral Reef: Cleaner wrasse eats parasites off grouper gills (both benefit); Barracuda ambushes parrotfish; Staghorn corals shade neighboring brain corals competing for sunlit reef space.",
    teach:
      "Even though a desert and a coral reef look completely different, the same core patterns of organism interaction repeat in both places. In predation, one organism captures and eats another for food, like a kit fox hunting a kangaroo rat or a barracuda ambushing a parrotfish. In competition, organisms draw from the same scarce resource, such as soil water for desert shrubs or sunlit attachment space for reef corals. In mutualism, both partners gain a benefit—as when a cleaner wrasse gets a meal while removing harmful parasites from a grouper. Spotting these repeating patterns lets ecologists predict how species will interact in unfamiliar biomes.",
    guided: {
      prompt:
        "According to the Cross-Ecosystem Interaction Log, which pair of interactions shows the same ecological pattern across two different biomes?",
      choices: [
        "Cleaner wrasse removing grouper parasites and creosote bushes draining soil water from neighbors",
        "Cactus wren nesting in cholla cactus and barracuda ambushing parrotfish along the reef slope",
        "Kit fox hunting kangaroo rats in the desert and barracuda ambushing parrotfish on the reef",
      ],
      correct: 2,
      hint: "Identify whether each interaction is predation, competition, mutualism, or commensalism, then pick the matching pair.",
    },
    practice: {
      prompt:
        "In a deciduous forest, ticks feed on white-tailed deer blood, weakening the deer while nourishing the ticks. On an African savanna, oxpecker birds eat ticks off buffalo backs. How do these two interactions differ?",
      choices: [
        "Tick-on-deer is parasitism harming the host, whereas oxpecker-with-buffalo is mutualism benefiting both",
        "Tick-on-deer is mutualism helping the deer stay warm, whereas oxpecker-with-buffalo is resource competition",
        "Both interactions are examples of commensalism because neither bird nor tick alters the mammal's health",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each cross-ecosystem example to the repeating biological interaction pattern it represents.",
      pairs: [
        ["Mycorrhizal fungi trade soil phosphorus to pine roots in exchange for plant sugars", "Mutualism"],
        ["Barnacles ride on gray whale skin to reach plankton without helping or harming the whale", "Commensalism"],
        ["Two warbler species forage for the same caterpillars in spruce treetops", "Competition"],
        ["Sea lampreys attach to lake trout and draw blood, lowering trout survival", "Parasitism"],
      ],
    },
    check: {
      prompt:
        "Ecologists discover a new deep-sea vent crab that scrapes toxic sulfur bacteria off tubeworm plumes for food, letting the tubeworms absorb oxygen more easily. What interaction pattern should they predict if the crab population vanishes?",
      choices: [
        "Tubeworms will thrive because their main reef predator disappeared from the vent",
        "Tubeworms will lose a mutualistic partner and struggle as buildup blocks their plumes",
        "Tubeworms will start competing with crabs for sunlight along the ocean floor",
      ],
      correct: 1,
    },
    reteach:
      "Use a quick plus-minus-zero scorecard for both species in any interaction. Predation and parasitism score (+, -) because one organism gains nutrition while the other is eaten or harmed. Competition scores (-, -) because sharing a scarce resource reduces what each competitor can get. Mutualism scores (+, +) because both partners gain a survival or reproduction boost, and commensalism scores (+, 0) because one gains while the other is essentially unaffected. The biome changes, yet the scorecard stays identical everywhere on Earth.",
    transfer: {
      setting: "urban rooftop pollinator garden",
      prompt:
        "On a city school roof, native mason bees collect pollen from purple coneflowers while transferring pollen grains between blossoms, and praying mantises ambush visiting flies. Which pair of patterns operates on this rooftop?",
      choices: [
        "Parasitism between bees and flowers alongside commensalism between mantises and flies",
        "Competition between bees and coneflowers alongside mutualism between mantises and flies",
        "Mutualism between mason bees and coneflowers alongside predation between mantises and flies",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A prairie dog colony shares grassland with black-footed ferrets that hunt them and with bison that graze the same short grasses during dry months. Which prediction uses repeating ecological patterns accurately?",
      choices: [
        "Prairie dogs face predation from ferrets and resource competition with bison when grass is scarce",
        "Prairie dogs share a mutualistic bond with ferrets because both live underground in winter",
        "Bison and prairie dogs show commensalism because grass regenerates instantly during drought",
      ],
      correct: 0,
      rubric: {
        what: "Classify and predict repeating organism interaction patterns across different ecosystems",
        notYet: "Confuses who benefits or is harmed in the interaction or treats biome scenery as the defining rule.",
        partly: "Names one interaction pattern accurately but mixes up a second pattern or omits how each species is affected.",
        yes: "Accurately classifies predation, competition, mutualism, parasitism, or commensalism across ecosystems and predicts effects on each partner.",
      },
    },
  },

  "ngss.ms-ls2-3.g6": {
    materials: "carbon-atom token bowls, one-way energy arrows, and freshwater food-web boards",
    stimulus:
      "Willow Pond Matter & Energy Budget\nSunlight Input: 10,000 kJ/m2 -> Pondweed (Producers) store 1,000 kJ\nPondweed -> Minnows (Primary Consumers) store 100 kJ (900 kJ lost as heat/waste)\nMinnows -> Bass (Secondary Consumers) store 10 kJ (90 kJ lost as heat/waste)\nDecomposers (bacteria & fungi) break down dead pondweed, minnows, and bass, returning CO2 and mineral nutrients to pond water and mud.",
    teach:
      "Matter and energy behave in fundamentally different ways inside an ecosystem. Matter—carbon, nitrogen, hydrogen, and oxygen atoms—cycles endlessly between nonliving reservoirs and living organisms. Producers take in carbon dioxide and water to build sugars, consumers eat those carbon-rich molecules, and decomposers break down dead organisms and waste to return mineral nutrients and gases to soil, water, and air. Energy, by contrast, flows in one direction: sunlight enters through producers, moves along food chains, and dissipates into the surroundings as thermal energy at every step, so an ecosystem needs continuous new sunlight rather than recycling old heat.",
    guided: {
      prompt:
        "Look at the Willow Pond Matter & Energy Budget. Why can carbon atoms from a fallen bass eventually become part of new pondweed leaves, while the heat released by minnows cannot power pondweed photosynthesis?",
      choices: [
        "Minnows destroy carbon atoms during swimming, whereas bass rebuild fresh atoms in pond mud",
        "Matter cycles repeatedly through decomposers back to producers, whereas dissipated thermal energy flows out and cannot be reused by photosynthesis",
        "Pondweed absorbs thermal energy directly from warm bass bodies instead of using incoming sunlight",
      ],
      correct: 1,
      hint: "Contrast how decomposers recycle atoms with what happens to the 900 kJ dissipated as heat at each consumer level.",
    },
    practice: {
      prompt:
        "In a sealed glass terrarium placed beside a sunny window, moss, springtails, and soil bacteria survive for over a year without anyone opening the lid. Which process keeps the sealed system running?",
      choices: [
        "Soil bacteria create new carbon atoms from window glass whenever moss runs low on nutrients",
        "Thermal energy from springtails loops straight back into sunlight inside the closed jar",
        "Decomposers recycle carbon and minerals from dead matter while sunlight continuously supplies fresh energy through the glass",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each ecosystem pathway by whether it represents matter cycling or one-way energy flow.",
      pairs: [
        ["Bacteria break down dead autumn leaves, releasing nitrogen back into forest soil", "Matter cycling"],
        ["Producers absorb CO2 from air and build glucose molecules later eaten by deer", "Matter cycling"],
        ["Sunlight captured by algae passes to snails and exits the food web as metabolic heat", "One-way energy flow"],
        ["Cellular respiration in owls releases thermal energy that radiates into night air", "One-way energy flow"],
      ],
    },
    check: {
      prompt:
        "A student draws a closed circle of arrows labeled 'Energy' going from decomposers straight back into the Sun and plants. Which revision fixes the scientific flaw in that model?",
      choices: [
        "Keep a closed loop for cycling matter through decomposers, and redraw energy as a one-way arrow from sunlight through trophic levels out as heat",
        "Remove decomposers from the entire diagram because bacteria only consume water, not dead organisms",
        "Reverse the food chain arrows so bass transfer chemical energy directly into pondweed roots",
      ],
      correct: 0,
    },
    reteach:
      "Picture an ecosystem using two colored markers. Use a blue marker to draw a closed loop for matter: air and soil -> producers -> consumers -> decomposers -> back to air and soil, because atoms are rearranged and conserved, never used up. Use an orange marker to draw a one-way path for energy: Sun -> producers -> consumers -> heat leaving the system. If you ever see an arrow returning heat from decomposers to power plant photosynthesis, pause and fix it—only matter makes the full loop.",
    transfer: {
      setting: "school garden compost bin",
      prompt:
        "After vegetable scraps decompose inside a warm garden compost pile, students mix the finished dark compost into tomato beds. Which statement accurately describes the matter and energy in that compost?",
      choices: [
        "The compost carries original solar energy stored as heat that replaces sunlight for tomato leaves",
        "Decomposers recycled carbon and mineral atoms back into plant-usable soil nutrients while releasing heat to the air",
        "Compost worms destroyed the old vegetable atoms and generated new nitrogen elements from air",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In the Willow Pond budget, 1,000 kJ stored in pondweed yields only 10 kJ stored in bass, yet total carbon mass across water, air, mud, and organisms remains conserved. Which model summary is scientifically accurate?",
      choices: [
        "Both matter and energy vanish by 90% at every feeding step, leaving bass with almost no atoms",
        "Energy cycles back from bass to pondweed through decomposers, while carbon escapes into space",
        "Carbon atoms cycle continuously between biotic and abiotic pools, while usable energy diminishes at each trophic transfer as heat escapes",
      ],
      correct: 2,
      rubric: {
        what: "Distinguish cycling of conserved matter from one-way flow and thermal dissipation of energy in an ecosystem model",
        notYet: "Treats energy as cycling endlessly back to producers or claims matter disappears along the food chain.",
        partly: "Traces either matter cycling through decomposers or one-way energy loss accurately, needing one cue to contrast both in one model.",
        yes: "Clearly models atoms cycling between living and nonliving reservoirs while energy enters from sunlight and exits as thermal energy.",
      },
    },
  },

  "ngss.ms-ls2-5.g6": {
    materials: "watershed design matrices, cost-benefit rubrics, and wetland restoration case cards",
    stimulus:
      "Mill Creek Stormwater & Biodiversity Proposals (Budget Cap: $180,000)\nPlan A (Concrete Channel): Cost $165,000 | Flood Reduction 70% | Nitrate Filtering 5% | Native Species Retained 12\nPlan B (Restored Sedge Wetland): Cost $155,000 | Flood Reduction 65% | Nitrate Filtering 68% | Native Species Retained 54\nPlan C (Small Rain Barrels Only): Cost $40,000 | Flood Reduction 15% | Nitrate Filtering 12% | Native Species Retained 29",
    teach:
      "Ecosystems deliver vital services that human communities depend on, including flood buffering, water purification, soil stabilization, and crop pollination. When engineers and ecologists evaluate competing plans to protect biodiversity and ecosystem services, they weigh measurable criteria—such as pollutant filtering, species richness, and storm control—against real-world constraints like budget, land area, and long-term maintenance. In the Mill Creek table, Plan A cuts floods slightly more than Plan B, yet its concrete lining destroys habitat and barely filters nitrates. Plan B stays under the $180,000 cap while protecting 54 native species and filtering 68% of nitrates.",
    guided: {
      prompt:
        "Using the Mill Creek Proposals table, which argument best justifies choosing Plan B over Plan A and Plan C?",
      choices: [
        "Plan B stays within the $180,000 budget, delivers strong flood reduction (65%), filters 68% of nitrates, and supports 54 native species",
        "Plan B costs the least money of all three designs and eliminates 100% of creek flooding forever",
        "Plan A should be rejected solely because concrete channels require less digging than wetlands",
      ],
      correct: 0,
      hint: "Compare all four columns—cost, flood reduction, nitrate filtering, and native species—against the $180,000 budget cap.",
    },
    practice: {
      prompt:
        "A coastal town must reduce beach erosion while keeping sea-turtle nesting beaches intact. Plan X builds a tall steel seawall that blocks storms ($200k, 0% nesting habitat kept). Plan Y restores native dune grasses and oyster reefs ($190k, reduces wave energy 60%, keeps 90% nesting habitat). Which evaluation applies criteria and trade-offs accurately?",
      choices: [
        "Plan X is better for ecosystem services because steel walls eliminate sand movement completely",
        "Plan Y better balances storm protection with biodiversity because it cuts wave energy while preserving 90% of nesting habitat",
        "Plan Y must be discarded because native grasses cannot lower wave height at all",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each conservation design feature to the primary ecosystem service it maintains.",
      pairs: [
        ["Planting deep-rooted native grass strips beside farm fields", "Soil erosion control and runoff filtration"],
        ["Leaving dead flowering hedgerows along orchard edges", "Wild pollinator habitat supporting crop yield"],
        ["Reconnecting a river to its vegetated seasonal floodplain", "Natural floodwater absorption and storage"],
        ["Building wildlife overpasses across a divided highway", "Genetic movement and habitat connectivity"],
      ],
    },
    check: {
      prompt:
        "A city council rejects Plan C from the Mill Creek table even though it costs only $40,000. Which evidence-based critique explains why Plan C falls short of the engineering goal?",
      choices: [
        "Plan C exceeds the $180,000 municipal budget cap by more than forty thousand dollars",
        "Plan C harms more native species than the concrete channel listed in Plan A",
        "Plan C leaves flood reduction at 15% and nitrate filtering at 12%, missing core water-protection targets",
      ],
      correct: 2,
    },
    reteach:
      "Evaluating rival conservation plans works like scoring a multi-column report card. First write down every non-negotiable constraint, such as budget limit or space. Second list the ecosystem services the site needs—water filtration, pollination, flood absorption, or species diversity. Third compare the data in each row instead of picking only the cheapest option or the one with a single top score. Strong engineering choices explain both why the winning design meets key criteria and what trade-offs remain.",
    transfer: {
      setting: "suburban watershed advisory board",
      prompt:
        "A watershed board compares two park designs: Lawn Turf ($60k, absorbs 20% storm rain, supports 4 pollinator species) versus Native Prairie Meadow ($75k, absorbs 78% storm rain, supports 42 pollinator species, needs two annual mowing trims). Budget is $90k. Which recommendation is best supported?",
      choices: [
        "Select the Native Prairie Meadow because it fits the $90k cap while sharply boosting stormwater capture and pollinator diversity",
        "Select Lawn Turf because a $15k savings outweighs losing 38 pollinator species and 58% storm absorption",
        "Reject both designs because any park requiring twice-yearly mowing provides zero ecosystem services",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An orchard faces declining apple yields after spraying killed wild bees. Option 1 rents honeybee hives yearly ($9,000/yr; pollinates apples only; no runoff control). Option 2 plants flowering native border strips ($11,000 once, $800/yr upkeep; boosts 18 wild bee species and cuts pesticide runoff 45%). Which evaluation best weighs long-term biodiversity and services?",
      choices: [
        "Option 1 provides broader ecosystem services because renting hives costs less in Year 1",
        "Option 2 delivers stronger multi-year value by sustaining diverse wild pollinators and filtering runoff at lower ongoing cost",
        "Option 2 cannot help apple trees because native wild bees never visit fruit blossoms",
      ],
      correct: 1,
      rubric: {
        what: "Evaluate competing conservation designs using explicit criteria, constraints, biodiversity metrics, and ecosystem-service trade-offs",
        notYet: "Chooses a proposal based on a single price figure or preference without weighing biodiversity and ecosystem-service data.",
        partly: "Cites one ecosystem benefit of the stronger plan but overlooks budget constraints or trade-offs against the rival design.",
        yes: "Weighs quantitative criteria, constraints, and trade-offs across proposals to defend the design best maintaining biodiversity and ecosystem services.",
      },
    },
  },

  "ngss.ms-ls3-1.g6": {
    materials: "chromosome-to-protein model strips, amino-acid bead chains, and mutation outcome cards",
    stimulus:
      "Gene-to-Protein Mutation Model (Pocket Mouse & Hemoglobin Cases)\nGene Segment on Chromosome -> Encodes Amino Acid Chain -> Folds into Functional Protein -> Shapes Trait\nCase 1 (Lava-Flow Pocket Mouse MC1R gene): Base change alters receptor protein -> dark fur -> camouflages mouse on dark basalt rock (Beneficial on lava).\nCase 2 (Silent Codon Change): Base change codes for the exact same amino acid -> identical enzyme shape -> unchanged function (Neutral).\nCase 3 (Beta-Globin Gene Change): Base change swaps one amino acid -> hemoglobin clumps into stiff rods -> red blood cells bend and clog vessels (Harmful in low oxygen).",
    teach:
      "Genes are segments of DNA arranged on chromosomes that hold instructions for assembling specific proteins. Those proteins fold into precise three-dimensional shapes that perform cell jobs, from carrying oxygen to producing coat pigment. A mutation is a structural change in a gene's DNA sequence. If the altered gene produces a differently shaped protein, the organism's traits can change in three possible ways: harmful if the protein loses vital function, beneficial if the altered trait improves survival in that environment, or neutral if the protein shape stays unchanged or does not alter fitness.",
    guided: {
      prompt:
        "Look at Case 1 and Case 2 in the Gene-to-Protein Mutation Model. Why did the MC1R mutation change pocket mouse fur color while the silent codon change left enzyme function untouched?",
      choices: [
        "The MC1R mutation moved the gene off the chromosome, while the silent change stayed on the chromosome",
        "Only pigment genes can mutate in mammals, whereas digestive enzyme genes cannot undergo DNA changes",
        "The MC1R change altered the resulting protein's structure and action, whereas the silent change built an identical protein",
      ],
      correct: 2,
      hint: "Trace the middle column of the model from DNA change to amino acid chain and folded protein shape.",
    },
    practice: {
      prompt:
        "In a population of cavefish living in total darkness, a mutation disables a retinal protein needed for sharp eyesight. Why is this mutation roughly neutral in the pitch-black cave even though it would be harmful in a sunlit river?",
      choices: [
        "Whether a protein change helps, harms, or stays neutral depends on how the altered trait performs in the organism's environment",
        "Cavefish chromosomes automatically repair disabled proteins whenever water turns cold",
        "Eye proteins are built from dietary minerals rather than instructions stored on chromosomes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each genetic change scenario into Beneficial mutation, Harmful mutation, or Neutral mutation.",
      pairs: [
        ["DNA shift alters a bacterial pump protein so it expels an antibiotic in a treated dish", "Beneficial mutation"],
        ["DNA deletion breaks a chlorophyll-making enzyme, preventing a corn seedling from photosynthesizing", "Harmful mutation"],
        ["Base swap in a non-coding DNA stretch leaves all cell proteins and traits completely unchanged", "Neutral mutation"],
        ["Gene change alters a hemoglobin subunit so red blood cells distort and block capillaries", "Harmful mutation"],
      ],
    },
    check: {
      prompt:
        "A classmate argues that every mutation in a chromosome must make an organism sick. Which evidence from the model directly refutes that claim?",
      choices: [
        "All mutations happen outside cells and therefore never touch chromosomes or proteins",
        "Mutations can alter proteins in helpful ways—such as dark lava-rock camouflage—or leave protein function unchanged",
        "Organisms choose which genes to mutate whenever they want a healthier coat color",
      ],
      correct: 1,
    },
    reteach:
      "Follow a four-box domino chain whenever you model a mutation: Gene (DNA on chromosome) -> Protein sequence -> Protein shape -> Organism trait. If a DNA edit changes the protein's shape, the trait shifts. Next ask a second question: does that shifted trait help, hurt, or make no difference in this habitat? A dark coat protein helps a mouse on black lava rock, hurts it on pale sand, and a DNA change that builds the exact same amino acid causes no trait change at all.",
    transfer: {
      setting: "dairy-lactase genetics seminar",
      prompt:
        "Some humans carry a DNA variant near the lactase gene that keeps the lactase enzyme switched on into adulthood, allowing them to digest milk sugar without cramps. How does the gene-to-protein model explain this trait?",
      choices: [
        "Drinking milk physically rewrites stomach chromosomes during a single lunch meal",
        "The DNA variant destroys digestive enzymes so milk passes straight through without absorption",
        "The regulatory DNA change keeps cells producing functional lactase protein throughout adulthood",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A mutation in a sea-snail gene swaps two amino acids in a shell-building protein, creating a thicker spiral ridge that crabs cannot crack easily. Which model explanation is accurate?",
      choices: [
        "A chromosomal gene change altered the shell protein's structure, creating a thicker ridge that improves survival against crabs",
        "Crabs pushed on snail shells so hard that the snails' chromosomes deliberately thickened their own DNA",
        "Because proteins never affect outer body structures, the thicker shell must have come solely from salty water",
      ],
      correct: 0,
      rubric: {
        what: "Model how chromosomal gene mutations alter protein structure and lead to harmful, beneficial, or neutral trait outcomes",
        notYet: "Claims all mutations are harmful or omits the role of proteins linking genes to observable traits.",
        partly: "Connects a DNA change to a trait outcome but misses how protein structure mediates the effect or omits environment context.",
        yes: "Clearly traces gene mutation -> protein structure/function change -> harmful, beneficial, or neutral effect on the organism.",
      },
    },
  },

  "ngss.ms-ls3-2.g6": {
    materials: "two-parent allele cards, Punnett square dry-erase grids, and vegetative-runner diagram cards",
    stimulus:
      "Greenhouse Reproduction Comparison (Strawberry Plants)\nMethod A — Asexual Runners: Parent plant (genotype Rr for fruit size, Dd for disease resistance) sends out a horizontal stem that roots into a new plant. Offspring genotype: Rr Dd (100% identical to parent).\nMethod B — Sexual Cross (Pollen + Ovule): Parent 1 (Rr) crossed with Parent 2 (Rr). Each parent passes one allele randomly -> Offspring genotypes: 25% RR, 50% Rr, 25% rr.",
    teach:
      "Organisms pass genetic information to offspring in two distinct ways. In asexual reproduction—such as strawberry runners, budding hydra, or splitting bacteria—a single parent copies its chromosomes and passes the full set to its offspring, producing clones with identical genetic information (aside from rare mutations). In sexual reproduction, each of two parents contributes half of the genetic information through specialized sex cells. Because each parent randomly passes one allele of every gene pair, offspring inherit new allele combinations and vary genetically from their parents and siblings.",
    guided: {
      prompt:
        "Look at Method A and Method B in the Greenhouse Reproduction Comparison. Why can two Rr strawberry parents produce an rr offspring through sexual reproduction, whereas a single Rr parent reproducing by runners never produces an rr plant?",
      choices: [
        "Runners delete recessive alleles from chromosomes before touching the greenhouse soil",
        "Sexual reproduction randomly combines one allele from each parent (r + r), whereas a runner copies the parent's full Rr set unchanged",
        "Sexual pollination doubles the total chromosome count in every seed so recessive traits appear",
      ],
      correct: 1,
      hint: "Compare how many alleles each parent passes in Method A (full copy) versus Method B (one allele per parent).",
    },
    practice: {
      prompt:
        "A grower plants 400 potato eyes cut from a single Russet parent tuber, and a blight fungus wipes out the entire field. In a neighboring plot grown from sexually cross-pollinated potato seeds, 35% of plants survive the blight. What genetic mechanism explains this difference?",
      choices: [
        "Sexually produced seeds carried more soil fertilizer inside their coats than cut potato eyes",
        "Asexual potato eyes mutated randomly into fungus-eating roots during spring rain",
        "Asexual tuber cuttings were genetically uniform and equally vulnerable, while sexual seed crosses mixed alleles so some plants carried resistance",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each reproductive event by whether it yields genetically identical offspring or genetically varied offspring.",
      pairs: [
        ["A sea star regrows an entire new individual from a separated arm segment", "Genetically identical offspring"],
        ["A yeast cell pinches off a daughter bud containing an exact copy of its chromosomes", "Genetically identical offspring"],
        ["Pollen from a tall pea plant fertilizes ovules of a short pea plant", "Genetically varied offspring"],
        ["Male and female salmon release sperm and eggs into a gravel stream bed", "Genetically varied offspring"],
      ],
    },
    check: {
      prompt:
        "In pea plants, purple flowers (P) are dominant over white flowers (p). Two heterozygous purple plants (Pp x Pp) are crossed sexually. What fraction of offspring are predicted by a Punnett square to have white flowers (pp)?",
      choices: [
        "1 out of 4 (25%), when both parents happen to pass their p allele",
        "0 out of 4 (0%), because both parents display purple petals",
        "3 out of 4 (75%), because recessive alleles always outnumber dominant ones",
      ],
      correct: 0,
    },
    reteach:
      "Compare asexual and sexual reproduction using a deck-of-cards analogy. Asexual reproduction is like photocopying one player's entire hand—the offspring holds the exact same cards as the single parent. Sexual reproduction is like two players each randomly dealing half a hand into a new pile—every sibling ends up with a fresh mix of cards, and even hidden recessive alleles (like r from each Rr parent) can pair up to form a brand-new trait combination.",
    transfer: {
      setting: "commercial banana plantation brief",
      prompt:
        "Grocery Cavendish bananas are propagated exclusively from underground shoots rather than seeds. Why do plant breeders worry that a single new fungal strain could threaten plantations worldwide?",
      choices: [
        "Shoot-grown banana trees lack chromosomes and cannot produce defensive leaf proteins",
        "Because asexual shoot propagation creates genetically identical clones, if one tree lacks resistance, nearly all trees lack resistance",
        "Sexual pollination makes fruit trees weaker against soil fungi than cloning from shoots",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A gardener crosses a spotted-leaf coleus (Ss) with a solid-leaf coleus (ss) using pollen and also roots stem cuttings from the Ss parent. Which outcome matches a middle-school genetic model?",
      choices: [
        "Both the stem cuttings and the pollinated seeds will be 100% Ss spotted plants",
        "Stem cuttings will split 50% Ss and 50% ss, while pollinated seeds will all be identical clones",
        "All stem cuttings will be genetically identical Ss clones, while pollinated seeds will vary (~50% Ss and ~50% ss)",
      ],
      correct: 2,
      rubric: {
        what: "Model how asexual cloning preserves parent genotypes while sexual reproduction recombines alleles from two parents to create genetic variation",
        notYet: "Predicts variation from asexual cloning or predicts identical clones from sexual crosses between heterozygous parents.",
        partly: "Identifies which method creates variation but omits the mechanism of single-parent full copying versus half-and-half allele pairing.",
        yes: "Uses allele models to explain why asexual reproduction yields identical genotypes and sexual reproduction yields genetically varied offspring.",
      },
    },
  },

  "ngss.ms-ls4-1.g6": {
    materials: "stratigraphic fossil-column strips, index-fossil keys, and geological timeline bands",
    stimulus:
      "Red Canyon Sedimentary Rock Column (Undisturbed Strata, Top = Youngest)\nLayer 1 (15 Ma): Grass pollen, three-toed horse teeth, modern-style clam shells\nLayer 2 (65 Ma): Thin iridium-rich clay band; zero ammonites or large dinosaur bones above this line\nLayer 3 (70 Ma): Tyrannosaurid teeth, coiled ammonites, early flowering-plant leaves\nLayer 4 (220 Ma): Early small dinosaurs, abundant ammonites, conifer needles, no flowering plants\nLayer 5 (450 Ma): Trilobites, brachiopods, jawless armored fish, no land vertebrates",
    teach:
      "Undisturbed sedimentary rock layers stack with the oldest sediments at the bottom and progressively younger layers near the top. Assuming physical and biological laws have operated consistently through Earth's history, paleontologists read fossils across strata like chapters in a chronological archive. In the Red Canyon column, Layer 5 holds only marine invertebrates and jawless fish; land vertebrates and conifers appear in Layer 4; flowering plants enter by Layer 3; then ammonites and large dinosaurs disappear abruptly at the Layer 2 boundary while mammals and grasses diversify in Layer 1. Together, these patterns document origin, diversification, extinction, and gradual anatomical change over deep time.",
    guided: {
      prompt:
        "Examine the Red Canyon Sedimentary Rock Column. What pattern across Layers 3, 2, and 1 gives the strongest evidence of a major extinction event around 65 million years ago?",
      choices: [
        "Ammonites and large dinosaur fossils are present below the Layer 2 clay band (70 Ma) and disappear completely from younger layers above it",
        "Trilobites appear in Layer 5 and then reappear in Layer 1 alongside three-toed horse teeth",
        "Grass pollen and horse teeth occur in every single stratum from 450 Ma up to 15 Ma",
      ],
      correct: 0,
      hint: "Compare which organism groups appear in Layers 4 and 3 versus which ones vanish above Layer 2.",
    },
    practice: {
      prompt:
        "A geologist finds marine brachiopod shells in Layer 5 (450 Ma) and terrestrial conifer needles plus early dinosaur tracks in Layer 4 (220 Ma) at the same inland canyon wall. What does this fossil sequence indicate?",
      choices: [
        "Dinosaurs swam exclusively in deep ocean trenches while brachiopods lived on dry hilltops",
        "The local environment shifted over millions of years from an ancient sea to a forested land habitat",
        "Layer 5 must be younger than Layer 4 because ocean animals always fossilize above forest plants",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fossil-record pattern to the evolutionary or historical inference it supports.",
      pairs: [
        ["Multiple unrelated marine and land groups vanish together at one sharp rock boundary", "Mass extinction event"],
        ["Whale fossils progress upward from four-legged land walkers to flippered sea swimmers", "Gradual anatomical change over time"],
        ["Single-celled stromatolites appear in far deeper strata than fish or mammals", "Earlier existence of simpler life forms"],
        ["Identical freshwater fern fossils appear in matching-age strata on two continents", "Shared ancient distribution before separation"],
      ],
    },
    check: {
      prompt:
        "Why do paleontologists rarely find fossils of soft-bodied jellyfish even though jellyfish have lived in Earth's oceans for over 500 million years?",
      choices: [
        "Jellyfish live only in boiling lava vents where sedimentary rock cannot form",
        "Natural laws prevented marine organisms from leaving impressions before 100 million years ago",
        "Fossilization strongly favors hard parts like shells, teeth, and bones buried rapidly in sediment, making the fossil record incomplete",
      ],
      correct: 2,
    },
    reteach:
      "Read a rock column from the bottom up, because older sediment settles first unless tectonic folding flips the strata. As you climb upward, watch for four big signals: first appearances of new body plans, widening diversity of species, gradual shifts in bone shapes across neighboring layers, and sudden disappearances across many groups that mark mass extinctions. Always keep in mind that fossilization is rare, so missing soft-bodied species reflect preservation limits rather than proof they never existed.",
    transfer: {
      setting: "natural history museum quarry exhibit",
      prompt:
        "At an exhibit, four stacked shale beds show horse ankle and tooth fossils shifting from four-toed browsing teeth in the deepest bed (50 Ma) to single-hoofed grazing teeth in the top bed (5 Ma), matching increasing grass pollen upward. What story does this sequence document?",
      choices: [
        "Over 45 million years, horse lineages changed structurally in step with expanding grasslands",
        "One individual horse lived for 45 million years and gradually shed three toes while chewing grass",
        "Grass pollen caused rock layers to flip upside down so older hooved horses sank to the top",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In an undisturbed cliff, Bed D (bottom, 380 Ma) holds lobe-finned fish; Bed C (375 Ma) holds fish-like fossils with sturdy wrist-bone fins; Bed B (365 Ma) holds four-limbed early amphibians; Bed A (top, 310 Ma) holds early reptiles. Which claim is best supported by this stratigraphic pattern?",
      choices: [
        "Early reptiles existed millions of years before lobe-finned fish appeared in Earth's waters",
        "Fossil layers document a chronological progression of transitional forms linking finned aquatic vertebrates to four-limbed land vertebrates",
        "Because Bed A sits at the top, its reptile fossils must be the oldest specimens in the cliff",
      ],
      correct: 1,
      rubric: {
        what: "Analyze stratigraphic fossil patterns to infer chronology, anatomical change, diversification, and extinction",
        notYet: "Reverses stratigraphic age order or treats fossil sequences as random rather than chronological patterns of change.",
        partly: "Identifies older versus younger layers correctly, needing one cue to connect fossil transitions or disappearances to biological change or extinction.",
        yes: "Interprets undisturbed rock layers accurately to explain chronological appearances, anatomical transitions, extinctions, and fossil-record preservation limits.",
      },
    },
  },

  "ngss.ms-ls4-2.g6": {
    materials: "vertebrate forelimb bone overlays, fossil skeletal plates, and homology-vs-analogy T-charts",
    stimulus:
      "Vertebrate Forelimb & Wing Anatomy Table\nHuman Arm: 1 humerus, 2 forearm bones (radius/ulna), wrist carpals, 5 finger digits — grasping\nWhale Flipper: 1 short humerus, 2 flat forearm bones, fused wrist bones, 5 elongated digits — steering in water\nBat Wing: 1 slender humerus, 2 forearm bones, tiny wrist bones, 4 ultra-long digits supporting skin membrane — flight\nDragonfly Wing: Chitin membrane stiffened by hollow veins, zero internal bones — flight",
    teach:
      "Comparing bone arrangements across living species and fossils reveals evolutionary history that surface shape can disguise. Even though a human arm, a whale flipper, and a bat wing perform wildly different tasks—grasping, swimming, and flying—all three share the exact same underlying bone blueprint: one upper arm bone, two forearm bones, wrist bones, and five-digit hand bones. Scientists call these homologous structures because they were inherited from a common four-limbed ancestor and modified over generations. By contrast, a bat wing and a dragonfly wing share a similar function (flight) yet have completely different internal anatomy, making them analogous structures rather than proof of recent common ancestry.",
    guided: {
      prompt:
        "Use the Vertebrate Forelimb & Wing Anatomy Table to decide which pair of organisms shares the closest evolutionary ancestry based on internal anatomy.",
      choices: [
        "Bat and dragonfly, because both animals use wide flat wings to fly through the night air",
        "Whale and dragonfly, because neither creature uses its limbs to grasp classroom pencils",
        "Whale and bat, because both retain the same homologous humerus-radius-ulna-wrist-digit bone plan despite different functions",
      ],
      correct: 2,
      hint: "Look past the outer job (flying vs. swimming) and compare the internal bone blueprint listed in the table.",
    },
    practice: {
      prompt:
        "Paleontologists uncover a 40-million-year-old fossil whale (Dorudon) with tiny hind-leg bones embedded near its pelvis, and modern baleen whales still carry small internal pelvic bones unconnected to their spine. What evolutionary inference do these vestigial structures support?",
      choices: [
        "Whales descended from four-legged land-dwelling ancestors whose hind limbs gradually shrank as lineages adapted to ocean life",
        "Modern whales are currently growing brand-new legs so they can climb back onto sandy beaches",
        "Whale pelvic bones prove whales evolved directly from bony tuna rather than land mammals",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each anatomical comparison into Homologous structures (shared ancestry) or Analogous structures (similar function, separate origins).",
      pairs: [
        ["Seal front flipper bones and mole digging paw bones sharing humerus, radius, ulna, and digits", "Homologous structures (shared ancestry)"],
        ["Shark cartilage dorsal fin and dolphin fleshy dorsal fin aiding underwater balance", "Analogous structures (similar function, separate origins)"],
        ["Bird hollow feathered wing and butterfly scale-covered wing used for flight", "Analogous structures (similar function, separate origins)"],
        ["Fossil Tiktaalik fin-wrist bones and modern salamander forelimb bones", "Homologous structures (shared ancestry)"],
      ],
    },
    check: {
      prompt:
        "A fossil bird-like dinosaur (Archaeopteryx) has feathered wings like modern birds, yet it also has teeth in its jaw, clawed fingers on its wings, and a long bony tail like small theropod dinosaurs. What does this mosaic anatomy demonstrate?",
      choices: [
        "Fossil bones from two unrelated creatures accidentally glued together inside one limestone block",
        "Birds share evolutionary ancestry with theropod dinosaurs, retaining ancestral traits alongside newly modified ones",
        "Modern birds evolved straight from flying insects before dinosaurs ever walked on land",
      ],
      correct: 1,
    },
    reteach:
      "When comparing anatomy, follow the rule: 'Blueprint beats outer job.' Two animals solving the same engineering problem—like a shark and a dolphin swimming, or a bat and a dragonfly flying—often evolve similar outer shapes (analogous structures) from totally different body parts. To trace family history, look inside for shared structural blueprints (homologous structures), like the 1-2-many-5 limb bone pattern shared by humans, cats, whales, and bats, or shrunken leftover bones (vestigial structures) left behind by ancestors.",
    transfer: {
      setting: "marine mammal osteology lab",
      prompt:
        "A student examines skeletons of a penguin flipper, a sea-turtle flipper, and a giant-squid fin. Both the penguin and sea-turtle flippers contain upper-arm, forearm, and digit bones, while the squid fin is purely soft muscle with no skeleton. Which conclusion fits the anatomical evidence?",
      choices: [
        "Penguins are more closely related to giant squids because both hunt fish in cold polar seas",
        "Sea turtles and squids share a closer bone blueprint than sea turtles and penguins",
        "Penguins and sea turtles share vertebrate tetrapod ancestry shown by homologous limb bones, unlike the muscular squid fin",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Cactus spines and sweet-pea tendrils look totally different and do opposite jobs—defense versus climbing—yet microscopic anatomy proves both grow from modified leaf buds on the stem. Meanwhile, rose prickles grow only from outer stem bark. Which inference is supported?",
      choices: [
        "Cactus spines and pea tendrils are homologous modified leaves pointing to shared leafy ancestry, whereas rose prickles are analogous defenses",
        "Cactus spines and rose prickles must share identical leaf ancestry because both feel sharp to touch",
        "Anatomy cannot be used to compare plants because plants lack internal skeletons",
      ],
      correct: 0,
      rubric: {
        what: "Use homologous, analogous, and vestigial anatomical comparisons across living and fossil species to infer evolutionary relationships",
        notYet: "Groups species strictly by outer function or habitat (such as both flying or both swimming) while ignoring internal structural blueprints.",
        partly: "Identifies shared bone patterns between two species but needs a cue to distinguish homologous shared ancestry from analogous convergence.",
        yes: "Distinguishes homologous and vestigial structures from analogous ones to construct an evidence-based inference of evolutionary relatedness.",
      },
    },
  },

  "ngss.ms-ls4-3.g6": {
    materials: "vertebrate embryo stage-comparison plates, anatomical marker tags, and transparency overlays",
    stimulus:
      "Early-to-Late Embryo Comparison Chart (Fish, Salamander, Turtle, Chick, Human)\nEarly Stage: All five embryos display a curved backbone rod (notochord), a post-anal tail, and paired pharyngeal pouches along the neck region.\nMiddle Stage: Fish pouches develop into gill slits; turtle, chick, and human pouches reorganize into jaw, ear, and throat structures; limb buds emerge on all four land vertebrates.\nLate Stage: Species-specific adult traits dominate—scales and fins in fish, shell plates in turtles, feathers in chicks, and grasping hands with reduced tailbone in humans.",
    teach:
      "Adult vertebrates—such as a trout, a box turtle, a robin, and a human—look strikingly different once fully grown. Yet when biologists photograph their early embryos side by side, hidden similarities jump out immediately. At early developmental stages, all five vertebrates in the chart share a dorsal supporting rod, paired pharyngeal pouches near the neck, and a post-anal tail. Later in development, those shared embryonic structures branch onto different paths: fish pouches become gills, while mammal pouches reshape into middle-ear bones and throat glands. Because closely related lineages inherit shared early developmental genes from a common ancestor, embryology uncovers family links that adult anatomy masks.",
    guided: {
      prompt:
        "Study the Early-to-Late Embryo Comparison Chart. Which observation reveals an evolutionary connection among fish, turtles, chicks, and humans that is hidden when comparing adults?",
      choices: [
        "Adult humans, turtles, and fish all breathe underwater through matching feathery gills",
        "All four embryos share early pharyngeal pouches and a post-anal tail before developing distinct adult structures",
        "Only fish and salamanders form a backbone rod during the earliest embryonic stage",
      ],
      correct: 1,
      hint: "Look closely at the Early Stage row to see which traits appear across every listed vertebrate before diverging.",
    },
    practice: {
      prompt:
        "Adult baleen whales have zero teeth and zero hind legs, yet whale embryos briefly develop tiny tooth buds and small hind-limb buds that are later reabsorbed before birth. How does this embryological evidence inform whale ancestry?",
      choices: [
        "Whale embryos accidentally absorb stray fish bones from seawater before birth",
        "Adult whales secretly keep functional walking legs hidden inside their blowholes",
        "Embryonic tooth and hind-limb buds indicate whales evolved from toothed, four-limbed ancestors",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each embryological observation to the scientific conclusion it best supports.",
      pairs: [
        ["Chick and turtle embryos stay nearly indistinguishable far longer than chick and fish embryos", "Chicks and turtles share a more recent common ancestor than chicks and fish"],
        ["Human embryonic pharyngeal pouches reshape into jaw and middle-ear parts rather than gills", "Ancestral developmental structures can be repurposed in descendent lineages"],
        ["Adult snakes lack legs, yet python embryos briefly form small hind-limb buds", "Snakes descended from limbed reptile ancestors"],
        ["Insect and vertebrate embryos establish body plans through different early tissue layers", "More distant evolutionary divergence between invertebrates and vertebrates"],
      ],
    },
    check: {
      prompt:
        "A student looks at an early human embryo diagram and says, 'Humans briefly grow functioning fish gills before birth.' Which correction makes the embryology accurate?",
      choices: [
        "Early human embryos form pharyngeal pouches shared with vertebrate ancestors, which develop into ear and throat structures rather than functioning gills",
        "Early human embryos never show pharyngeal pouches or a post-anal tail at any stage of growth",
        "Fish embryos actually lack pharyngeal pouches and only grow gill arches after hatching into adults",
      ],
      correct: 0,
    },
    reteach:
      "Think of embryo development like trees branching from shared roots. At the earliest stage, vertebrates start along a closely shared genetic trunk—notochord, pharyngeal pouches, and a tail behind the gut. The longer two species stay nearly identical as their embryos grow, the more recently their lineages split from a common ancestor. When an adult animal like a snake or whale lacks a limb or tooth, checking the embryo can still reveal brief ancestral buds before later genes turn them off.",
    transfer: {
      setting: "marine biology museum panel",
      prompt:
        "An adult barnacle cemented inside a crusty shell looks like a clam, whereas an adult crab scuttles on jointed legs. However, microscope photos show barnacles and crabs both hatch as nearly identical jointed nauplius larvae, totally unlike clam larvae. What relationship do the larval images uncover?",
      choices: [
        "Barnacles are a specialized type of clam that borrows crab shells for camouflage",
        "Barnacles are crustaceans closely related to crabs, a link hidden by their shell-like adult bodies",
        "Larval stages cannot reveal relatedness once an animal glues itself to an intertidal rock",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Three unnamed vertebrate embryo sets (X, Y, Z) are photographed at Early, Middle, and Late stages. All three share pharyngeal pouches and tails at Early stage. At Middle stage, X and Y both form four limb buds and scaly skin folds, while Z forms fin rays. At Late stage, X grows feathers and Y grows lizard scales. Which relationship do the images best support?",
      choices: [
        "Species X and Z are closest relatives because both lack lizard scales at the Late stage",
        "Species X, Y, and Z share no common ancestry because their Late-stage bodies look different",
        "All three share vertebrate ancestry, with X and Y sharing a closer ancestral branch than either shares with Z",
      ],
      correct: 2,
      rubric: {
        what: "Compare staged embryonic images across species to infer evolutionary relationships obscured in adult anatomy",
        notYet: "Bases relatedness solely on adult appearance or claims embryos transform into adult forms of other living species.",
        partly: "Notes early shared embryonic features across species, needing one cue to interpret divergence timing or repurposed structures accurately.",
        yes: "Uses both shared early embryonic traits and timing of developmental divergence to infer relative evolutionary relationships accurately.",
      },
    },
  },

  "ngss.ms-ls4-4.g6": {
    materials: "trait-survival data cards, predator-prey simulation counters, and environmental shift mats",
    stimulus:
      "Galapagos Medium Ground Finch Drought Study (Daphne Major Island)\nPre-Drought Year: Abundant small soft seeds; Mean beak depth 9.4 mm (range 7.5–11.5 mm); Population 1,200\nDrought Year: Small soft seeds vanished; Only large tough Tribulus seeds remained.\nSurvivors After Drought: Population 180; Mean beak depth of survivors 10.1 mm; Survival rate was 28% for birds with beaks >= 10.5 mm versus 6% for birds with beaks <= 8.5 mm.",
    teach:
      "Within any natural population, individuals carry slightly different inherited versions of traits, such as beak depth, shell thickness, or enzyme efficiency. That genetic variation already exists before an environment shifts. When environmental conditions favor certain traits, individuals possessing those advantageous traits survive at higher rates and leave more offspring carrying the same genes. On Daphne Major, the drought did not make individual finches stretch their beaks thicker; instead, birds that already had deeper inherited beaks could crack tough Tribulus seeds, surviving at 28% compared with 6% for narrow-beaked birds.",
    guided: {
      prompt:
        "Using the Galapagos Medium Ground Finch Drought Study, why did average beak depth rise from 9.4 mm to 10.1 mm among drought survivors?",
      choices: [
        "Finches already born with deeper beaks could crack the remaining tough seeds, so they survived at 28% versus 6% for shallow-beaked birds",
        "Every shallow-beaked finch exercised its jaw muscles until its beak grew 0.7 mm deeper during the dry season",
        "Large seeds physically glued onto narrow beaks, making every bird measure thicker in the field log",
      ],
      correct: 0,
      hint: "Compare the survival percentages of birds with beaks >= 10.5 mm and birds with beaks <= 8.5 mm during the drought.",
    },
    practice: {
      prompt:
        "A mountain meadow hosts green and brown grasshoppers. After a wildfire turns the meadow floor dark charcoal and brown for three summers, hawks eat 72% of green grasshoppers before mating but only 18% of brown ones. What explains the increased survival of brown grasshoppers?",
      choices: [
        "Green grasshoppers intentionally changed their skin genes to brown after watching hawks fly overhead",
        "Pre-existing inherited brown coloration blended with the burned ground, lowering predation odds and boosting reproduction",
        "Wildfire smoke poisoned only green pigment molecules while making brown grasshoppers fly twice as high",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each statement by whether it accurately explains genetic variation and survival odds or expresses an unsupported evolutionary claim.",
      pairs: [
        ["Genetic differences already present in a population give some individuals higher survival odds in a given habitat", "Accurate evolutionary explanation"],
        ["An advantage in one environment can become a disadvantage if food or background color shifts", "Accurate evolutionary explanation"],
        ["Individual organisms purposefully mutate their DNA during their lifetime to survive a new danger", "Unsupported evolutionary claim"],
        ["All members of a species share identical survival odds until every food source vanishes completely", "Unsupported evolutionary claim"],
      ],
    },
    check: {
      prompt:
        "Five years after the Daphne Major drought, heavy rains brought back abundant tiny soft seeds that small-beaked finches handled easily. What should a biologist predict if shallow-beaked birds now gather seeds with less wasted effort?",
      choices: [
        "Beak depth can only ever increase over time, so beaks must keep getting deeper even in wet years",
        "Shallow-beaked birds will immediately disappear because deep beaks are permanently superior in every habitat",
        "Shallow-beaked birds will gain higher survival and reproduction odds under the new conditions, shifting average beak size downward",
      ],
      correct: 2,
    },
    reteach:
      "Check any natural-selection explanation against three non-negotiable steps: Variation, Differential Survival, and Inheritance. Step 1: Does the population already contain heritable trait differences before the pressure arrives? Step 2: Which individuals survive and reproduce more successfully in this specific environment—and why? Step 3: Do survivors pass those genes to offspring? Whenever an answer claims an individual chose to change its own genes or grew a new trait because it needed one, cross it out and trace population-level survival odds instead.",
    transfer: {
      setting: "hospital antibiotic-stewardship case",
      prompt:
        "A bacterial culture contains millions of cells, including a tiny fraction carrying a random gene variant that breaks down penicillin. When penicillin is applied, 99.9% of cells die, yet the resistant cells survive and divide. Which explanation fits the evidence?",
      choices: [
        "Pre-existing genetic variation let resistant bacteria survive penicillin exposure and pass that resistance gene to daughter cells",
        "Penicillin taught every bacterium in the dish how to build a new enzyme within one minute",
        "All bacteria died during treatment, and penicillin itself transformed into new antibiotic-proof cells",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a cold coastal bay, sea-urchin larvae vary genetically in shell-thickness genes. When bay water grows slightly more acidic, 64% of thick-shelled larvae survive to adulthood compared with 19% of thin-shelled larvae. Which conclusion is best supported by this evidence?",
      choices: [
        "Acidic water caused every thin-shelled urchin larva to immediately switch its chromosomes to thick-shell genes",
        "Inherited variation in shell thickness gave thick-shelled larvae better survival and reproductive odds in more acidic water",
        "Thin-shelled larvae survived at 19% only because they preferred deeper water away from sunlight",
      ],
      correct: 1,
      rubric: {
        what: "Construct an evidence-based explanation showing how pre-existing genetic variation alters survival and reproduction odds in a specific environment",
        notYet: "Claims individuals willfully change their own traits to survive or omits the survival-rate evidence.",
        partly: "Identifies which trait survived better using data, needing one cue to clarify that variation existed prior to selection and is inherited.",
        yes: "Uses quantitative survival data to explain how pre-existing heritable variation confers differential survival and reproductive advantage in that environment.",
      },
    },
  },

  "ngss.ms-ls4-5.g6": {
    materials: "breeding-and-biotech case briefs, trade-off evaluation tables, and source credibility checklists",
    stimulus:
      "Human-Guided Inheritance Technology Brief\n1. Selective Breeding (Traditional): Farmers cross only corn plants yielding the largest kernels across many generations; slow, restricted to compatible species, can narrow genetic diversity.\n2. Artificial Insemination & Pollination: Breeders transfer chosen pollen or sperm from high-performing parents over long distances; speeds herd/crop trait selection.\n3. Genetic Engineering (CRISPR / Transgenic Insertion): Scientists edit or insert a targeted gene directly—such as Bt insect-resistance in cotton or insulin production in E. coli bacteria; precise and rapid, yet raises ecological, labeling, and access questions.",
    teach:
      "For thousands of years, humans have steered which traits organisms pass to the next generation—long before anyone knew what DNA was. Traditional selective breeding transformed wild teosinte grass into sweet corn and wild wolves into dozens of dog breeds simply by choosing which individuals reproduced. Modern technologies expanded that reach dramatically: artificial pollination moves desirable traits across continents, and direct genetic engineering inserts or edits specific genes so bacteria manufacture human insulin or crops tolerate drought. Evaluating these tools requires gathering credible scientific sources and weighing concrete benefits against ethical, economic, and ecological trade-offs.",
    guided: {
      prompt:
        "Compare Selective Breeding and Genetic Engineering in the Technology Brief. What key capability does genetic engineering provide that traditional selective breeding cannot achieve?",
      choices: [
        "Genetic engineering guarantees every engineered crop will require zero water or sunlight to grow",
        "Genetic engineering works only on livestock animals and cannot be applied to bacteria or plants",
        "Genetic engineering can introduce or edit a targeted gene directly—even across distant species—without waiting many generations of crosses",
      ],
      correct: 2,
      hint: "Look at how insulin-producing E. coli or targeted gene edits compare with crossing two compatible parent plants.",
    },
    practice: {
      prompt:
        "Before 1982, people with diabetes relied on insulin extracted from pig and cow pancreases, which sometimes triggered allergic reactions. Today, genetically engineered bacteria carrying the human insulin gene produce pure human insulin in large vats. Which statement best synthesizes the societal impact of this technology?",
      choices: [
        "Inserting the human insulin gene into bacteria created a safer, scalable medicine supply for millions of patients",
        "Bacterial insulin proved that traditional selective breeding could cross cows directly with bacteria",
        "Engineered bacteria eliminated diabetes permanently by replacing human chromosomes during an injection",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each real-world example to the trait-steering technology used.",
      pairs: [
        ["Crossing wild mustard plants over centuries to produce broccoli, kale, and cabbage", "Selective breeding"],
        ["Transferring pollen by hand from blight-tolerant chestnut trees onto nursery blossoms", "Artificial pollination"],
        ["Editing a single base in rice DNA to boost vitamin A precursor production", "Genetic engineering"],
        ["Pairing high-milk-yield dairy cattle across generations on a farm", "Selective breeding"],
      ],
    },
    check: {
      prompt:
        "A researcher compares two credible reports on herbicide-tolerant engineered soybeans. Report 1 documents lower soil erosion because farmers plow less often. Report 2 documents weeds evolving resistance when the same herbicide is sprayed repeatedly. What balanced synthesis follows from both reports?",
      choices: [
        "Report 2 proves Report 1 fabricated its soil erosion measurements entirely",
        "The technology delivers real soil-conservation benefits alongside an ecological trade-off requiring rotating weed-control strategies",
        "Both reports show that engineered traits disappear automatically after one harvest season",
      ],
      correct: 1,
    },
    reteach:
      "When synthesizing sources on human-influenced inheritance, ask three sorting questions. First, what is the mechanism: choosing parents (selective breeding/artificial pollination) or directly modifying DNA (genetic engineering/gene therapy)? Second, what problem does the desired trait solve—nutrition, medicine, yield, or conservation? Third, what limits or risks do independent studies note, such as reduced genetic diversity in purebred dogs or pest resistance in monoculture fields? Strong scientific summaries combine reliable evidence on both gains and trade-offs.",
    transfer: {
      setting: "agricultural extension town hall",
      prompt:
        "Purebred bulldogs were selectively bred for flat snouts and stocky frames, yet veterinary surveys show high rates of breathing and joint disorders in the breed. Which conclusion connects selective breeding to this health finding?",
      choices: [
        "Selective breeding affects only outer coat color and never alters internal skeletal structures",
        "Breathing disorders happen solely because bulldogs eat genetically modified kibble",
        "Intensely selecting for narrow cosmetic traits can unintentionally concentrate harmful inherited alleles alongside desired looks",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Scientists are researching a gene-edited chestnut tree carrying a wheat enzyme gene that neutralizes a deadly bark fungus, aiming to restore forests devastated a century ago. Which synthesis best reflects scientific evaluation of this proposal?",
      choices: [
        "Transferring a specific enzyme gene may restore a lost native canopy species, while field trials must still monitor wild cross-pollination and ecosystem impacts",
        "Because the enzyme gene comes from wheat, the restored chestnut trees will grow ears of wheat instead of nuts",
        "Traditional selective breeding could transfer a wheat gene into chestnut trees in a single afternoon by hand pollination",
      ],
      correct: 0,
      rubric: {
        what: "Synthesize credible information on how selective breeding and genetic technologies steer inheritance and carry societal/ecological trade-offs",
        notYet: "Confuses selective breeding with direct gene editing or presents only a one-sided opinion without factual evidence.",
        partly: "Explains how one technology alters inherited traits accurately, needing a prompt to incorporate trade-offs or compare methods.",
        yes: "Accurately distinguishes trait-steering technologies and synthesizes both verified benefits and realistic ecological or ethical trade-offs.",
      },
    },
  },

  "ngss.ms-ls4-6.g6": {
    materials: "generation-frequency tables, proportional bar-graph grids, and scientific calculators",
    stimulus:
      "Peppered Moth Wing-Color Census (Industrial Birch Forest)\nGen 1 (Pale Bark): 160 Light, 40 Dark (Total 200) -> 80% Light, 20% Dark\nGen 3 (Soot-Darkened Bark): 110 Light, 90 Dark (Total 200) -> 55% Light, 45% Dark\nGen 6 (Soot-Darkened Bark): 50 Light, 150 Dark (Total 200) -> 25% Light, 75% Dark\nGen 10 (Post-Clean-Air Pale Bark): 136 Light, 64 Dark (Total 200) -> 68% Light, 32% Dark",
    teach:
      "Natural selection is not just a verbal story—mathematicians and biologists track it by calculating trait proportions and percentages across generations. In the Peppered Moth census, each generation samples 200 moths. When tree bark was pale in Generation 1, dark moths made up 40/200 = 20% of the population. After coal soot darkened the birch trunks, dark moths escaped bird predation more reliably, so their share climbed to 90/200 = 45% in Generation 3 and 150/200 = 75% in Generation 6—an increase of 55 percentage points. Once clean-air laws restored pale bark, light moths rose back to 136/200 = 68% by Generation 10.",
    guided: {
      prompt:
        "Use the Peppered Moth Wing-Color Census. Between Generation 1 and Generation 6, how did the mathematical proportion of dark-winged moths change?",
      choices: [
        "It rose by 25 percentage points, moving from 50% to 75% of the sampled moths",
        "It climbed by 55 percentage points, increasing from 20% (40/200) to 75% (150/200)",
        "It stayed constant at 40 moths per generation because total population stayed at 200",
      ],
      correct: 1,
      hint: "Compute 40/200 and 150/200 as percentages, then subtract to find the percentage-point gain.",
    },
    practice: {
      prompt:
        "A rock-pocket mouse colony on dark lava starts with 30 dark mice and 120 sandy mice (150 total). Five generations later, a survey catches 108 dark mice and 72 sandy mice (180 total). Which quantitative comparison accurately describes the trait shift?",
      choices: [
        "Dark mice rose from 30% to 108% because 108 dark mice were caught in Generation 5",
        "Dark mice stayed at 20% in both generations because sandy mice also increased in number",
        "Dark mice tripled in frequency from 20% (30/150) to 60% (108/180) as dark camouflage raised survival",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each population count to its exact trait percentage and selection direction relative to a 25% starting frequency.",
      pairs: [
        ["120 thick-shelled snails out of 200 total snails", "60% — trait frequency increased"],
        ["24 thick-shelled snails out of 160 total snails", "15% — trait frequency decreased"],
        ["45 thick-shelled snails out of 180 total snails", "25% — trait frequency unchanged"],
        ["96 thick-shelled snails out of 120 total snails", "80% — trait frequency increased"],
      ],
    },
    check: {
      prompt:
        "Why must biologists convert raw counts into percentages or proportions before comparing trait frequencies between a small survey (N = 80) and a large survey (N = 250)?",
      choices: [
        "Raw counts depend on total sample size, whereas proportions show the true share of the population carrying the trait",
        "Percentages automatically double small counts so two unequal samples have identical totals",
        "Raw counts are only valid for plant populations and cannot be used for insects or mammals",
      ],
      correct: 0,
    },
    reteach:
      "Never compare raw headcounts when total sample sizes differ! Always divide the number of individuals with the trait by the total number of individuals surveyed, then multiply by 100 to get a percentage. For example, 36/60 = 0.60 = 60%, which is actually a LARGER share than 50/125 = 0.40 = 40%, even though 50 is bigger than 36. Plotting those percentages across Generations 1, 3, 6, and 10 makes natural selection visible as a rising or falling trend line.",
    transfer: {
      setting: "orchard pest-management report",
      prompt:
        "Before a spray program, 12 out of 240 apple-moth larvae (5%) carried an insecticide-resistance allele. Four generations after spraying, 84 out of 140 larvae carried the allele. What is the new percentage, and what does the math show?",
      choices: [
        "84%, showing resistance increased only because the orchard farmer counted fewer total larvae",
        "60% (84/140), showing a twelvefold jump in frequency because resistant larvae survived spraying and reproduced",
        "35% (84/240), showing the resistance trait is slowly fading out of the moth population",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a fish-tank simulation, guppies with dull spots start at 36 out of 120 fish (Gen 1) and reach 99 out of 150 fish after predators are added (Gen 5). Which mathematical argument best supports natural selection here?",
      choices: [
        "Dull-spotted guppies grew from 36% to 99%, proving bright guppies disappeared completely",
        "Because 150 is larger than 120, bright-spotted guppies actually gained 30 new members",
        "Dull-spotted guppies more than doubled in share from 30% (36/120) to 66% (99/150) as predators selectively ate brighter fish",
      ],
      correct: 2,
      rubric: {
        what: "Calculate and compare trait proportions across generations to support a mathematical explanation of natural selection",
        notYet: "Treats raw counts as percentages or omits total sample size when comparing trait prevalence across generations.",
        partly: "Computes one generation's percentage accurately but needs a cue to compare the proportional shift to differential survival.",
        yes: "Accurately converts counts to proportions/percentages across unequal sample sizes and links the numerical shift to natural selection.",
      },
    },
  },

  // =========================================================================
  // GRADE 6 SCIENCE — PART B: PHYSICAL SCIENCE (17 skills)
  // =========================================================================

  "ngss.ms-ps1-1.g6.extended": {
    materials: "ball-and-stick crystal lattice kits, molecular-model cards, and table-salt hand lenses",
    stimulus:
      "Atomic Arrangement Comparison Table\nWater (H2O): Discrete simple molecule — 2 H atoms bonded to 1 O atom in separate 3-atom units; Melting point 0 C.\nCarbon Dioxide (CO2): Discrete simple molecule — 1 C atom bonded to 2 O atoms in independent linear units; Gas at room temperature.\nTable Salt (NaCl): Extended 3D ionic lattice — alternating Na+ and Cl- ions bonded continuously in every direction with no standalone NaCl pairs; Melting point 801 C.\nDiamond (C): Extended 3D covalent network — every carbon atom bonded rigidly to 4 neighbors across the entire crystal; Melting point > 3,500 C.",
    teach:
      "Not all pure substances are built from small, separate molecules. Water (H2O) and carbon dioxide (CO2) form discrete molecules—self-contained clusters of a few atoms that drift apart easily when heated. By contrast, extended structures consist of atoms or ions linked continuously into a repeating crystal lattice or network that spans the whole solid grain. A grain of sodium chloride (NaCl) is not a pile of tiny two-atom salt pairs; it is one connected cubic grid of alternating sodium and chloride ions in a 1:1 ratio. Similarly, diamond links carbon atoms in a continuous 3D tetrahedral network, explaining its extreme hardness and high melting point.",
    guided: {
      prompt:
        "Using the Atomic Arrangement Comparison Table, how does a structural model of solid table salt (NaCl) differ from a model of frozen water (H2O)?",
      choices: [
        "Table salt forms one continuous repeating 3D lattice of alternating Na and Cl ions, whereas ice consists of discrete 3-atom H2O molecules",
        "Table salt consists of floating two-atom NaCl gas pairs, whereas ice is a single uninterrupted covalent carbon network",
        "Table salt contains zero chemical bonds between ions, whereas water molecules fuse into one giant oxygen atom",
      ],
      correct: 0,
      hint: "Compare whether each substance is made of separate few-atom units or one repeating continuous crystal network.",
    },
    practice: {
      prompt:
        "Quartz (SiO2) melts near 1,700 C and forms hard hexagonal crystals, whereas carbon dioxide (CO2) turns straight to gas at -78 C even though both formulas show a 1:2 ratio of atoms. What does a structural model reveal about quartz?",
      choices: [
        "Quartz is composed of loose 3-atom SiO2 molecules identical in arrangement to carbon dioxide gas",
        "Quartz forms a continuous 3D extended network of linked silicon and oxygen atoms in a 1:2 ratio rather than separate 3-atom units",
        "Quartz crystals contain extra water molecules trapped between isolated silicon atoms",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each pure substance into Discrete simple molecule or Extended repeating structure.",
      pairs: [
        ["Ammonia (NH3) — independent 4-atom pyramids of 1 nitrogen and 3 hydrogens", "Discrete simple molecule"],
        ["Sodium chloride (NaCl) — cubic alternating grid of Na+ and Cl- ions", "Extended repeating structure"],
        ["Graphite (C) — stacked hexagonal sheets of continuously bonded carbon atoms", "Extended repeating structure"],
        ["Methane (CH4) — separate 5-atom units of 1 carbon and 4 hydrogens", "Discrete simple molecule"],
      ],
    },
    check: {
      prompt:
        "A classmate builds a model of table salt by placing six loose pairs of one green bead and one purple bead spaced far apart on the desk. What edit makes the model scientifically accurate for solid NaCl?",
      choices: [
        "Replace every green bead with three oxygen beads so each cluster holds four atoms",
        "Group all purple beads into one pile on the left and all green beads into a separate pile on the right",
        "Connect the beads into one alternating 3D grid where each ion touches oppositely charged neighbors on all sides",
      ],
      correct: 2,
    },
    reteach:
      "Picture the difference between a bowl of marbles and a jungle gym. Discrete simple molecules like H2O or CH4 are like small snapped-together Lego pods sitting in a bin—you can lift one 3-atom pod away without breaking covalent bonds inside it. An extended structure like NaCl salt, quartz, or diamond is like a giant interlocking jungle gym: every bar connects continuously to its neighbors across the entire crystal. Chemical formulas for extended structures—such as NaCl or SiO2—state the repeating ratio of atoms, not an isolated molecule size.",
    transfer: {
      setting: "materials science lab tour",
      prompt:
        "Diamond and graphite are both made 100% of carbon atoms, yet diamond scratches steel while graphite smears cleanly onto paper as pencil lead. How do extended-structure models explain this contrast?",
      choices: [
        "Diamond bonds carbon atoms in a rigid 3D tetrahedral network, whereas graphite bonds carbon in flat hexagonal sheets that slide past one another",
        "Diamond consists of pure extended carbon crystals, whereas graphite is made of loose single-atom carbon gas",
        "Graphite contains heavy lead atoms mixed between discrete two-carbon molecules",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Substance X has formula MgO, melts at 2,852 C, and breaks along flat cubic crystal faces. Substance Y has formula O2, boils at -183 C, and exists as isolated two-atom pairs. Which model conclusion is accurate?",
      choices: [
        "Both Substance X and Substance Y consist of discrete two-atom molecules with identical spacing",
        "Substance X is an extended repeating crystal lattice with a 1:1 Mg-to-O ratio, whereas Substance Y forms discrete simple molecules",
        "Substance Y forms a 3D covalent lattice, while Substance X consists of unbonded floating atoms",
      ],
      correct: 1,
      rubric: {
        what: "Distinguish extended repeating crystal/network structures from discrete simple molecules using structural models and properties",
        notYet: "Treats ionic salts or covalent networks like NaCl or SiO2 as isolated few-atom molecules.",
        partly: "Identifies salt or diamond as a crystal, needing one cue to explain the continuous repeating bonding pattern and ratio meaning.",
        yes: "Accurately models extended structures as continuous repeating networks/lattices and contrasts them with discrete simple molecules.",
      },
    },
  },

  "ngss.ms-ps1-2.g6": {
    materials: "characteristic-property data cards, density-and-melting reference charts, and lab-reaction logs",
    stimulus:
      "Unknown Powder & Liquid Interaction Lab Log\nBefore Mixing — Substance 1 (White solid): Density 2.16 g/cm3, soluble in water, melting point 801 C.\nBefore Mixing — Substance 2 (Clear liquid): Density 1.00 g/cm3, boiling point 100 C, odorless.\nTrial A (Substance 1 + Substance 2): Solid disappears into clear liquid; evaporating the water leaves back white cubic crystals with density 2.16 g/cm3 and melting point 801 C.\nTrial B (Iron filings + Yellow sulfur powder, strongly heated): Forms a black non-magnetic solid with density 4.84 g/cm3 and melting point 1,194 C (neither iron's 7.87 g/cm3 nor sulfur's 2.07 g/cm3; iron was magnetic before heating).",
    teach:
      "A pure substance is identified by its characteristic properties—density, melting point, boiling point, solubility, magnetism, and flammability—which stay constant regardless of sample size. To decide whether mixing two substances caused a chemical reaction or merely a physical change, scientists measure characteristic properties before and after the interaction. In Trial A, dissolving salt in water and evaporating it returns crystals with the exact same 2.16 g/cm3 density and 801 C melting point, proving no new substance formed. In Trial B, heating iron and sulfur creates a black, non-magnetic solid with a brand-new density (4.84 g/cm3) and melting point (1,194 C), confirming a chemical reaction.",
    guided: {
      prompt:
        "Examine the Unknown Powder & Liquid Interaction Lab Log. Which piece of data provides the strongest proof that Trial B produced a chemical reaction while Trial A did not?",
      choices: [
        "Trial A changed appearance when crystals dissolved in water, which always proves new molecules formed",
        "Trial B used a hot plate, and applying thermal energy to any solid automatically creates a chemical compound",
        "Trial B yielded a solid with brand-new density, magnetism, and melting point, whereas Trial A's recovered solid kept its original 2.16 g/cm3 density and 801 C melting point",
      ],
      correct: 2,
      hint: "Compare measured characteristic properties (density, melting point, magnetism) before and after in both trials.",
    },
    practice: {
      prompt:
        "Students mix two clear, odorless aqueous solutions—lead nitrate and potassium iodide—at room temperature. Instantly, a dense bright-yellow solid settles to the bottom that does not dissolve in water (density 6.16 g/cm3). What does this property shift demonstrate?",
      choices: [
        "A chemical reaction occurred because the new insoluble yellow solid has different solubility, color, and density than either starting solution",
        "Only a physical mixture occurred because both starting liquids remained clear at room temperature",
        "Water froze around yellow food coloring rather than rearranging reactant atoms",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each laboratory test result as Evidence of a chemical reaction or Evidence of a physical change only.",
      pairs: [
        ["Two clear liquids produce a white insoluble precipitate with a new melting point", "Evidence of a chemical reaction"],
        ["Copper wire hammered flat keeps its exact 8.96 g/cm3 density and reddish luster", "Evidence of a physical change only"],
        ["Baking soda mixed with vinegar generates a gas that extinguishes a flame, unlike room air", "Evidence of a chemical reaction"],
        ["Wax melts from a solid block into liquid pools and refreezes with the same 54 C melting point", "Evidence of a physical change only"],
      ],
    },
    check: {
      prompt:
        "Why is comparing total mass before and after mixing NOT enough on its own to prove a chemical reaction occurred?",
      choices: [
        "Total mass always drops to half during every chemical reaction in a sealed flask",
        "Both physical changes and chemical reactions conserve mass, so only changes in characteristic properties confirm new substances formed",
        "Characteristic properties like density and melting point change every time you cut a solid in half",
      ],
      correct: 1,
    },
    reteach:
      "Treat characteristic properties like chemical fingerprints. Size, shape, and total mass can change when you chop a carrot or dissolve sugar without creating any new substance. Instead, check fingerprints before and after: density, melting point, boiling point, solubility, magnetism, or flammability. If the recovered matter still has identical fingerprints, only a physical change happened. If at least one substance with brand-new fingerprints appears—like a non-magnetic black iron sulfide solid replacing magnetic iron and yellow sulfur—a chemical reaction took place.",
    transfer: {
      setting: "kitchen food-chemistry bench",
      prompt:
        "A student melts table sugar gently to dissolve it in tea (sweet taste, still white when recrystallized), then heats a second spoonful strongly until it smokes and forms a bitter black solid that will not dissolve in water. Which conclusion matches the property data?",
      choices: [
        "Both spoonfuls underwent identical physical melting because both started as white sucrose crystals",
        "Dissolving sugar in tea was a chemical reaction, whereas charring it black was simple melting",
        "Dissolving was a physical change keeping sugar's properties, whereas charring was a chemical reaction forming new insoluble substances",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Metal M (silvery, density 1.74 g/cm3, reacts with acid) is burned in air (gas, density 0.0012 g/cm3). The resulting white ash has density 3.58 g/cm3 and melts at 2,852 C (far above Metal M's 650 C melting point). Which claim is supported by these measurements?",
      choices: [
        "A chemical reaction took place because the white ash has a distinct density and melting point unlike either starting substance",
        "Only physical melting occurred because heating a silvery metal turns it white without altering its atoms",
        "No reaction occurred because Metal M and the white ash are both solid at room temperature",
      ],
      correct: 0,
      rubric: {
        what: "Analyze characteristic properties measured before and after an interaction to determine whether a chemical reaction occurred",
        notYet: "Judges reaction status by appearance or phase change alone without comparing characteristic property data.",
        partly: "Identifies whether a reaction happened correctly, needing a cue to cite specific before-and-after characteristic properties like density or melting point.",
        yes: "Uses quantitative before-and-after characteristic property comparisons to distinguish chemical reactions from physical changes accurately.",
      },
    },
  },

  "ngss.ms-ps1-3.g6": {
    materials: "raw-material-to-synthetic flowcharts, lifecycle impact cards, and product-origin briefs",
    stimulus:
      "Synthetic Material Origin & Impact Table\nNylon Fabric: Natural Resource = Crude petroleum hydrocarbons | Process = Chemical polymerization into long chains | Benefit = Strong, moisture-resistant gear | Trade-off = Non-renewable oil use; sheds microplastics.\nAspirin (Acetylsalicylic Acid): Natural Resource = Originally willow-bark salicin; now synthesized from petroleum/plant-derived precursors | Benefit = Pure, affordable, consistent pain/fever medicine | Trade-off = Industrial chemical waste management.\nPLA Bioplastic Cups: Natural Resource = Fermented corn starch | Process = Polymerization into lactic-acid chains | Benefit = Renewable plant feedstock | Trade-off = Requires industrial composting facilities and farmland water.",
    teach:
      "Every synthetic material on Earth—from waterproof nylon jackets and life-saving medicines to smartphone glass and bioplastic cups—begins as natural resources extracted from Earth's crust, plants, or atmosphere. Chemists use controlled chemical reactions to rearrange those raw-material atoms into new molecular structures with engineered properties that natural materials lack, such as higher tensile strength, uniform purity, or lighter weight. Because synthesizing materials requires energy, land, and chemical processing—and because persistent synthetic polymers can accumulate as waste—communities weigh societal benefits against resource and environmental impacts across a material's entire life cycle.",
    guided: {
      prompt:
        "Use the Synthetic Material Origin & Impact Table. What do nylon fabric, aspirin, and PLA bioplastic cups all share despite having very different uses?",
      choices: [
        "All three are dug directly out of rock mines in their finished consumer shape without chemical reactions",
        "All three originate from natural resources transformed through chemical processes into materials with engineered properties and trade-offs",
        "All three break down completely within one week when tossed into ordinary backyard soil",
      ],
      correct: 1,
      hint: "Look down the Natural Resource, Process, Benefit, and Trade-off columns for all three rows.",
    },
    practice: {
      prompt:
        "Before synthetic rubber was developed in the 20th century, tires relied entirely on sap tapped from tropical rubber trees, straining rainforest land and supply chains. Synthetic rubber made from petroleum hydrocarbons expanded tire durability and supply. Which statement captures the societal impact honestly?",
      choices: [
        "Synthetic rubber eliminated all natural-resource use because petroleum is manufactured in space",
        "Synthetic rubber offered zero practical advantages over raw tree sap in cold or hot climates",
        "Synthetic rubber relieved pressure on rubber-tree forests and boosted durability, while creating reliance on non-renewable oil and tire-waste disposal challenges",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each synthetic product to the natural resource feedstock from which chemists manufacture it.",
      pairs: [
        ["Polyethylene plastic milk jugs", "Crude oil and natural gas hydrocarbons"],
        ["Rayon clothing fibers", "Wood-pulp plant cellulose chemically dissolved and respun"],
        ["Borosilicate laboratory glassware", "Silica sand and boron minerals melted and reacted"],
        ["PLA compostable cafeteria utensils", "Fermented corn or sugarcane plant starch"],
      ],
    },
    check: {
      prompt:
        "A student claims that 'synthetic' means 'made without any natural resources.' Which evidence from the table corrects that misconception?",
      choices: [
        "Synthetic materials like nylon (from petroleum) and PLA (from corn starch) start as natural resources whose atoms are chemically rearranged",
        "Synthetic materials are always identical to raw tree bark because no chemical bonds ever break during manufacturing",
        "Only plant-based fibers count as synthetic, whereas oil-based plastics are pure natural minerals",
      ],
      correct: 0,
    },
    reteach:
      "Follow a synthetic material along a four-station map: (1) Natural Resource -> (2) Chemical Reaction -> (3) Engineered Property -> (4) Societal Impact & Disposal. Nothing is created out of thin air; atoms from crude oil, quartz sand, wood pulp, or corn starch are chemically rearranged into new structures like polymers or medicines. When evaluating a synthetic product, ask two balanced questions: what real human need does its engineered structure solve, and what resource extraction or end-of-life waste costs come with it?",
    transfer: {
      setting: "school cafeteria packaging review",
      prompt:
        "A school district compares petroleum polystyrene foam trays (cheap, light, persists in landfills for centuries) with molded sugarcane-bagasse fiber trays (made from leftover sugar-mill stalks, composts in months, costs 3 cents more per tray). Which informed conclusion integrates science and society?",
      choices: [
        "Polystyrene trays use zero natural resources, so switching to sugarcane increases resource mining",
        "Both trays start from natural resources, and switching to sugarcane fiber trades a small per-tray cost rise for renewable waste reduction",
        "Sugarcane trays cannot hold hot food because plant cellulose is always liquid at room temperature",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Chemists synthesize synthetic vanillin flavor from wood-pulp lignin or petroleum compounds so bakeries do not rely solely on labor-intensive tropical vanilla orchids. Which statement best synthesizes the science and societal impact?",
      choices: [
        "Synthetic vanillin contains different chemical elements that do not exist in natural vanilla beans",
        "Because synthetic vanillin is made in a lab, its production consumes zero energy or natural starting materials",
        "Chemists rearrange atoms from abundant natural feedstocks into the same flavor molecule, lowering cost and orchid-land pressure while requiring responsible factory waste control",
      ],
      correct: 2,
      rubric: {
        what: "Trace synthetic materials back to natural resource feedstocks and evaluate their engineered benefits and societal/environmental trade-offs",
        notYet: "Claims synthetic materials come from no natural resources or evaluates them without weighing both benefits and impacts.",
        partly: "Connects a synthetic product to its natural resource or names a benefit, needing a cue to address chemical transformation and societal trade-offs.",
        yes: "Accurately traces natural feedstock -> chemical restructuring -> engineered function -> balanced societal and environmental impacts.",
      },
    },
  },

  "ngss.ms-ps1-4.g6": {
    materials: "particle-motion storyboard trays, heating-curve graphs, and colored kinetic-arrow counters",
    stimulus:
      "Pure Water Heating Curve Lab Data (Steady Heat Added at 1 atm)\nSegment A (-10 C to 0 C, Solid Ice): Particles locked in crystal lattice vibrate with rising kinetic energy as temperature climbs.\nSegment B (0 C Plateau, Melting): Temperature stays steady at 0 C while added thermal energy overcomes attractive forces holding particles in fixed positions.\nSegment C (0 C to 100 C, Liquid Water): Particles slide past one another with increasing average speed as temperature climbs.\nSegment D (100 C Plateau, Boiling): Temperature stays steady at 100 C while thermal energy separates liquid particles into freely moving gas particles.",
    teach:
      "Every pure substance is made of constantly moving particles whose motion and arrangement shift as thermal energy enters or leaves. Temperature measures the average kinetic energy of those particles. In a solid, particles stay packed closely and vibrate in fixed positions; adding thermal energy boosts their vibration until they reach the melting point, where added energy breaks rigid attractions so particles slide freely as a liquid. Adding more thermal energy raises liquid particle motion until the boiling point, when particles break nearly free of attractions to zoom widely apart as a gas. Removing thermal energy reverses every step—condensing gas to liquid and freezing liquid to solid.",
    guided: {
      prompt:
        "Look at Segment B of the Pure Water Heating Curve Lab Data. Why does the thermometer stay stuck at 0 C while the burner keeps adding thermal energy to melting ice?",
      choices: [
        "Added thermal energy is overcoming attractive forces between locked ice particles to change state rather than raising average particle kinetic energy",
        "The lab burner stops transferring thermal energy to the beaker the moment any liquid water appears",
        "Ice particles stop moving entirely at 0 C until every solid crystal turns into steam",
      ],
      correct: 0,
      hint: "Distinguish thermal energy that increases particle speed (temperature) from thermal energy that breaks particle attractions during a phase change.",
    },
    practice: {
      prompt:
        "A sealed flexible balloon filled with air is moved from a warm 25 C classroom into a -15 C freezer, and the balloon visibly shrinks. Which particle-level model explains this observation?",
      choices: [
        "Cold freezer air makes the rubber walls destroy half of the nitrogen molecules inside the balloon",
        "Removing thermal energy lowers gas particles' average kinetic energy and collision impact against the walls, reducing pressure and volume",
        "Gas particles freeze immediately into solid ice cubes that weigh less than warm air",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each particle-level description to the state of matter or phase change it models.",
      pairs: [
        ["Particles packed tightly in fixed positions, vibrating in place", "Solid state"],
        ["Particles close together yet sliding freely past one another", "Liquid state"],
        ["Particles spaced far apart moving independently in straight paths until colliding", "Gas state"],
        ["Removing thermal energy slows gas particles enough for attractions to pull them into liquid droplets", "Condensation"],
      ],
    },
    check: {
      prompt:
        "A student boils water in a pot and claims the water molecules themselves swell larger and expand like sponges when turning into steam. What is the accurate particle model of boiling?",
      choices: [
        "Each individual H2O molecule doubles in diameter while the empty distance between molecules shrinks",
        "H2O molecules split apart into separate solid hydrogen pellets and liquid oxygen droplets",
        "Individual H2O molecules stay the same size, while added thermal energy lets them break free of neighbors and spread much farther apart",
      ],
      correct: 2,
    },
    reteach:
      "When modeling matter and heat, track two separate dials: Particle Speed (shown by temperature) and Particle Spacing/Freedom (shown by state). On sloped parts of a heating curve, adding thermal energy turns up the Speed dial, so temperature climbs. On flat plateaus—melting at 0 C or boiling at 100 C—the Speed dial pauses while incoming energy loosens attractions and turns up the Freedom dial. And remember: individual atoms and molecules never expand or shrink; only their kinetic energy and the spacing between them change.",
    transfer: {
      setting: "cold-weather bathroom mirror",
      prompt:
        "After a hot shower, clear water vapor in the humid bathroom air forms tiny liquid water droplets across the cool glass mirror. Which particle model explains this condensation?",
      choices: [
        "Warm water-vapor molecules lose thermal energy upon touching the cool mirror, slowing enough for attractive forces to cluster them into liquid droplets",
        "Cold glass pushes liquid water straight through solid silver mirror backing from outside walls",
        "Water molecules gain thermal energy from the cool mirror and freeze straight into invisible gas",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Pure candle wax cools in a metal cup from 80 C (liquid) to 25 C (solid), pausing steadily at 54 C for four minutes before dropping again. Which particle explanation accounts for the four-minute pause at 54 C?",
      choices: [
        "Wax molecules stop colliding altogether at 54 C and stay frozen at absolute zero before warming back up to 25 C",
        "Freezing wax particles lock into solid positions while releasing stored energy, holding temperature steady at 54 C",
        "The metal cup blocked heat loss for four minutes because solid wax conducts zero thermal energy into room air",
      ],
      correct: 1,
      rubric: {
        what: "Model changes in particle kinetic energy, spacing, attractive forces, and state when thermal energy is added or removed",
        notYet: "Claims individual molecules expand/shrink, stop moving completely in solids, or change temperature during pure phase plateaus.",
        partly: "Describes particle motion changing with heat accurately, needing one cue to connect plateaus to overcoming or forming intermolecular attractions.",
        yes: "Uses particle kinetic energy, spacing, and attractive forces accurately to explain both temperature changes and constant-temperature phase transitions.",
      },
    },
  },

  "ngss.ms-ps1-5.g6": {
    materials: "color-coded atom tiles, sealed-flask balance cards, and chemical-equation inventory mats",
    stimulus:
      "Balanced Atom-Inventory Lab Sheet\nReaction 1 (Combustion of Methane): CH4 + 2 O2 -> CO2 + 2 H2O\n  Reactant Atoms: 1 C, 4 H, 4 O (Total = 9 atoms)\n  Product Atoms:  1 C, 4 H, 4 O (Total = 9 atoms)\nReaction 2 (Baking Soda + Vinegar Mass Test):\n  Closed Zip-Bag System: Before = 148.4 g | After fizzing (bag inflates) = 148.4 g\n  Open Beaker System: Before = 148.4 g | After fizzing = 146.1 g (2.3 g of CO2 gas escaped into room air)",
    teach:
      "During a chemical reaction, starting molecules break their existing bonds and their atoms rearrange into brand-new molecules—yet no atoms are ever created or destroyed. Because every single atom present in the reactants also appears somewhere in the products, total mass stays strictly conserved. In Reaction 1, burning methane rearranges 1 carbon, 4 hydrogen, and 4 oxygen atoms into carbon dioxide and water with identical atom counts before and after. In Reaction 2, the open beaker dropped by 2.3 g only because 2.3 g of invisible carbon dioxide gas drifted out into the room; sealing the system inside a zip bag trapped every gas atom and kept the balance steady at 148.4 g.",
    guided: {
      prompt:
        "Use the Balanced Atom-Inventory Lab Sheet. Why did the digital scale read 146.1 g after fizzing in the open beaker even though atoms are always conserved in a chemical reaction?",
      choices: [
        "Vinegar acid permanently destroyed 2.3 g of baking-soda carbon atoms during the reaction",
        "Gas molecules weigh zero grams once they leave liquid solution, lowering the balance reading",
        "The 2.3 g of carbon dioxide gas escaped into room air from the open beaker, whereas sealing the bag trapped all atoms at 148.4 g",
      ],
      correct: 2,
      hint: "Compare the Closed Zip-Bag System row with the Open Beaker System row in Reaction 2.",
    },
    practice: {
      prompt:
        "Hydrogen gas reacts with oxygen gas to form water: 2 H2 + O2 -> 2 H2O. If a sealed steel cylinder starts with 4.0 g of hydrogen and 32.0 g of oxygen and all reactants combine completely, how many grams of water form and why?",
      choices: [
        "36.0 g of water, because all 4 H atoms and 2 O atoms rearrange into H2O with total mass conserved (4.0 g + 32.0 g)",
        "28.0 g of water, because bonding hydrogen to oxygen destroys 8.0 g of atomic weight",
        "72.0 g of water, because forming liquid molecules doubles the mass of gas atoms",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each chemical-reaction observation to the conservation-of-mass explanation it illustrates.",
      pairs: [
        ["Iron wool rusting inside a sealed glass jar shows zero change on a precision scale", "Closed system traps oxygen and iron atoms so total mass stays constant"],
        ["Iron wool rusting on an open lab tray gains 0.8 g on the balance", "Oxygen atoms from surrounding air bonded with iron, adding measurable mass to the tray"],
        ["A campfire log turns from 2,000 g of wood into 90 g of gray ash", "Most carbon and hydrogen atoms escaped as CO2 and water vapor gases"],
        ["Reacting 10 g of calcium carbonate yields 5.6 g solid oxide and 4.4 g CO2 gas", "Sum of solid and gas product masses equals the exact reactant mass"],
      ],
    },
    check: {
      prompt:
        "A student writes an unbalanced particle model for making ammonia: N2 + H2 -> NH3 (showing 2 N and 2 H before, and 1 N and 3 H after). Why does this diagram violate conservation of matter?",
      choices: [
        "Nitrogen and hydrogen cannot form covalent bonds in the same container",
        "One nitrogen atom vanished and an extra hydrogen atom appeared out of nowhere instead of balancing as N2 + 3 H2 -> 2 NH3",
        "Chemical reactions must always produce equal numbers of reactant and product molecules, never equal atoms",
      ],
      correct: 1,
    },
    reteach:
      "Treat a chemical reaction like rebuilding a Lego car into a Lego boat using the exact same bin of bricks. Count every color brick on the left (reactants) and match it brick-for-brick on the right (products): 1 C, 4 H, 4 O before MUST equal 1 C, 4 H, 4 O after. Whenever a real-world scale seems to gain or lose grams—like burning a candle or rusting iron—never blame vanished atoms! Ask instead whether invisible gas atoms entered from room air or floated out of an open container.",
    transfer: {
      setting: "steel-bridge corrosion inspection",
      prompt:
        "An engineer weighs a clean 500.0 g iron bolt, leaves it outdoors in humid air for six months until thick orange rust coats the surface, and weighs it again at 528.4 g. Where did the extra 28.4 g come from?",
      choices: [
        "Rusting caused iron nuclei to duplicate themselves spontaneously inside the solid metal",
        "Rainwater soaked into empty iron atoms and converted them into heavier gold atoms",
        "Oxygen and water molecules from the open air chemically bonded with iron atoms to form heavier iron oxide rust",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a sealed flask containing 12.0 g of solid carbon and 32.0 g of oxygen gas, electric ignition burns every atom completely into carbon dioxide gas (C + O2 -> CO2). Which statement accurately models both atoms and mass?",
      choices: [
        "Every carbon and oxygen atom is conserved in new CO2 bonds, so the sealed flask holds 44.0 g of carbon dioxide",
        "Because solid carbon turned completely into invisible gas, the sealed flask now weighs 32.0 g",
        "Combustion destroys the 12.0 g of carbon atoms as heat, leaving zero mass inside the flask",
      ],
      correct: 0,
      rubric: {
        what: "Use atom-inventory models to show that chemical reactions rearrange existing atoms without creating or destroying mass",
        notYet: "Claims gases have no mass or that burning/dissolving destroys reactant atoms.",
        partly: "States that mass stays the same in a closed container, needing a cue to account for escaping or entering gases in open systems.",
        yes: "Uses balanced atom counts and open-versus-closed system reasoning to prove total atoms and mass are conserved in reactions.",
      },
    },
  },

  "ngss.ms-ps1-6.g6": {
    materials: "digital thermometer probes, insulated pouch prototypes, and chemical-pack design tables",
    stimulus:
      "Portable Cold-Pack Prototype Test Log (Target: Drop 100 mL water by 10–14 C safely under $1.20/pack)\nPrototype 1 (15 g Urea + 100 mL water, thin film): Delta T = -6 C | Cost $0.65 | Pouch intact.\nPrototype 2 (35 g Urea + 100 mL water, double-seal sleeve): Delta T = -12 C | Cost $1.05 | Pouch intact.\nPrototype 3 (25 g Calcium Chloride + 100 mL water, double-seal sleeve): Delta T = +22 C | Cost $0.95 | Pouch intact.\nPrototype 4 (60 g Ammonium Nitrate + 100 mL water, thin film): Delta T = -19 C | Cost $1.45 | Film leaked at seam.",
    teach:
      "Engineers harness exothermic and endothermic chemical processes inside portable thermal devices such as emergency cold packs, winter hand warmers, and self-heating meals. An exothermic process releases thermal energy to the surroundings, raising the temperature (positive Delta T), whereas an endothermic process absorbs thermal energy from the surroundings, dropping the temperature (negative Delta T). Designing a reliable device means matching the chemical process to the target direction of heat flow, then iteratively testing reactant mass, pouch insulation, leak resistance, safety, and cost until every design criterion is met.",
    guided: {
      prompt:
        "Inspect the Portable Cold-Pack Prototype Test Log. Why must the engineering team immediately rule out Prototype 3 for an athletic ankle cold pack?",
      choices: [
        "Prototype 3 exceeded the $1.20 budget cap by more than twenty-five cents per pack",
        "Calcium chloride dissolving is exothermic (+22 C), warming the pack instead of absorbing heat to cool the injury",
        "Double-seal sleeves prevent any chemical dissolution from taking place in water",
      ],
      correct: 1,
      hint: "Check the sign (+ or -) of Delta T for Prototype 3 against the goal of cooling an ankle.",
    },
    practice: {
      prompt:
        "Compare Prototype 1 and Prototype 2 in the Cold-Pack Test Log. What design revision moved the urea cold pack into the target -10 C to -14 C range?",
      choices: [
        "Swapping urea for exothermic calcium chloride while switching back to a thin outer film",
        "Removing half the water so the pouch froze completely solid before reaching the athlete",
        "Increasing endothermic urea mass from 15 g to 35 g and upgrading to a double-seal sleeve while keeping cost at $1.05",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each chemical-device test result into Exothermic process (releases heat) or Endothermic process (absorbs heat).",
      pairs: [
        ["Iron powder oxidizing with air inside a winter glove warmer raises pouch temperature to 52 C", "Exothermic process (releases heat)"],
        ["Citric acid reacting with baking soda in water drops solution temperature from 22 C to 13 C", "Endothermic process (absorbs heat)"],
        ["Calcium oxide reacting with water in a trail-meal pouch heats soup from 20 C to 68 C", "Exothermic process (releases heat)"],
        ["Urea crystals dissolving in an injury pack pull heat from skin, dropping water to 10 C", "Endothermic process (absorbs heat)"],
      ],
    },
    check: {
      prompt:
        "A team's self-heating baby-bottle sleeve reaches 58 C (target is 38–42 C) using 30 g of iron-salt oxidation mix. Which targeted iteration best refines the prototype?",
      choices: [
        "Lower the exothermic iron-salt mass and test smaller doses (18 g and 22 g) while tracking peak temperature",
        "Switch completely to an endothermic urea dissolving pack so the sleeve cools the warm bottle down to 10 C",
        "Remove the digital thermometer probe and insulate the outer sleeve with thicker aluminum foil for trial two",
      ],
      correct: 0,
    },
    reteach:
      "Designing a chemical thermal device follows a clear three-step loop: Direction, Dosage, and Containment. First check Direction: do you want temperature to rise (exothermic, releases heat) or drop (endothermic, absorbs heat)? Second tune Dosage: changing reactant mass scales how much thermal energy is released or absorbed. Third verify Containment & Constraints: test whether the pouch stays leak-free, safe on skin, and within budget. Never change three things at once—adjust one variable per trial so your thermometer data tells you exactly what worked.",
    transfer: {
      setting: "reptile-egg winter shipping box",
      prompt:
        "A zoo ships heat-sensitive turtle eggs during January and needs an interior warmer holding 26–30 C for 24 hours without overheating above 34 C. Trial 1 (40 g iron warmer, unvented wrap) hit 46 C in two hours and died out in six hours. Which redesign applies chemistry and engineering trade-offs best?",
      choices: [
        "Double the iron powder to 80 g so the peak temperature jumps even higher during hour one",
        "Use a smaller iron mass behind a slow-airflow microporous wrap so oxygen reacts gradually, holding a steady 28 C all day",
        "Replace the iron warmer with an endothermic ammonium-chloride pack to pull heat out of the box",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Students design a camp hand-warmer (target: +18 to +24 C rise, safe pouch, under $1.00). Trial A (10 g CaCl2 + 50 mL water) gave +11 C ($0.55). Trial B (20 g CaCl2 + 50 mL water) gave +21 C ($0.80, sealed). Trial C (35 g CaCl2 + 50 mL water) gave +35 C ($1.15, too hot to grip). Which prototype and justification meet all criteria?",
      choices: [
        "Trial C, because producing the highest possible temperature is always the sole goal of an exothermic design",
        "Trial A, because endothermic dissolution keeps hands comfortable even at +11 C",
        "Trial B, because 20 g of exothermic CaCl2 hits the +18 to +24 C target safely under $1.00 in a sealed pouch",
      ],
      correct: 2,
      rubric: {
        what: "Design, evaluate, and iteratively refine a chemical thermal-energy device using exothermic/endothermic principles and quantitative test data",
        notYet: "Confuses exothermic and endothermic temperature shifts or ignores safety, target-range, and budget constraints.",
        partly: "Identifies the right thermal direction (warming or cooling), needing a cue to adjust reactant mass or containment based on trial metrics.",
        yes: "Matches exothermic or endothermic chemistry to the problem and uses quantitative prototype data to select or revise dosage, safety, and cost.",
      },
    },
  },

  "ngss.ms-ps2-1.g6": {
    materials: "dual spring-scale force sensors, rolling lab carts, and foam-bumper crash-test sheets",
    stimulus:
      "Cart-Collision Force-Sensor Lab Data (Newton's Third Law)\nTrial 1 (Bare Metal Bumpers, 0.5 kg Cart A hits stationary 1.5 kg Cart B at 1.2 m/s): Peak Force of A on B = 18.0 N right | Peak Force of B on A = 18.0 N left | Collision duration = 0.02 s.\nTrial 2 (4 cm Crumple-Foam Bumper Added, Same Masses & Speed): Peak Force of A on B = 6.0 N right | Peak Force of B on A = 6.0 N left | Collision duration = 0.06 s.",
    teach:
      "Newton's Third Law states that whenever two objects collide or push on each other, they exert forces of equal magnitude in opposite directions at the exact same instant—even when one object is much heavier or moving faster than the other. In Trial 1, the 0.5 kg cart and 1.5 kg cart both experienced an 18.0 N impact force, pointing in opposite directions (though the lighter cart recoiled more sharply because of its smaller mass). Engineers use this law to protect people and cargo: adding a foam bumper or car crumple zone lengthens the collision time from 0.02 s to 0.06 s, cutting peak impact force to 6.0 N on BOTH colliding objects.",
    guided: {
      prompt:
        "Examine Trial 1 and Trial 2 in the Cart-Collision Force-Sensor Lab Data. When the 0.5 kg cart collides with the heavier 1.5 kg cart, how do the two impact forces compare?",
      choices: [
        "Both carts experience equal-magnitude, opposite-direction forces (18.0 N in Trial 1; 6.0 N in Trial 2), and foam lowers the peak force on both equally",
        "The heavier 1.5 kg cart exerts three times as much force on the lighter cart because its mass is three times larger",
        "The moving 0.5 kg cart exerts 18.0 N while the stationary 1.5 kg cart exerts 0 N until it begins rolling",
      ],
      correct: 0,
      hint: "Read both Peak Force columns side by side for Trial 1 and Trial 2.",
    },
    practice: {
      prompt:
        "During a highway fender bender, a 2,400 kg delivery truck strikes a 1,200 kg compact car from behind. A witness claims the truck hit the car with twice the force that the car exerted back on the truck. How does Newton's Third Law evaluate that claim?",
      choices: [
        "The witness is right because the larger vehicle's engine doubles the contact force on the smaller bumper",
        "Both vehicles exert equal-magnitude, opposite-direction forces on each other; the lighter car suffers a larger sudden velocity change because it has half the mass",
        "Neither vehicle exerts a force on the other once their bumpers make physical contact",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each crash-safety design feature to how it applies Newton's Third Law and collision mechanics.",
      pairs: [
        ["Bicycle helmet EPS crushable foam liner", "Compresses during head-ground impact to lengthen stopping time and cut peak reaction force"],
        ["Highway water-filled plastic crash barrels at exit ramps", "Deform and splash outward to extend collision distance, lowering equal-and-opposite impact forces"],
        ["Cell-phone silicone corner bumpers", "Spread impact time over extra milliseconds so floor pushes back on phone glass with smaller peak force"],
        ["Rigid solid-steel bumper with zero give", "Stops motion in a tiny fraction of a second, producing huge equal-and-opposite peak forces"],
      ],
    },
    check: {
      prompt:
        "Students design a shipping sleeve to protect a 120 g glass vial dropped onto a tile floor. Prototype A uses rigid cardboard (stopping distance 0.2 cm, vial shatters). Prototype B uses corrugated honeycomb inserts that crush 2.5 cm (vial survives). Why did Prototype B protect the glass?",
      choices: [
        "Honeycomb cardboard eliminated Earth's downward gravitational pull before the box hit the tile",
        "Crushing cardboard prevented the tile floor from exerting any upward force on the falling box",
        "Extending stopping distance and time reduced the peak upward reaction force the floor exerted on the box and vial",
      ],
      correct: 2,
    },
    reteach:
      "Separate two ideas people often tangle together: Force Pair Size versus Motion Result. By Newton's Third Law, the push of Object A on Object B is ALWAYS equal in newtons and opposite in direction to the push of Object B on Object A—whether it is a fly hitting a windshield or a bowling ball hitting a pin. Why does the pin fly backward while the bowling ball barely slows? Because equal force causes a huge motion change on small mass and a tiny motion change on huge mass! To design safer collisions, add crushable foam or spring zones that stretch out stopping time and lower peak force on both objects.",
    transfer: {
      setting: "warehouse robotics bumper upgrade",
      prompt:
        "Autonomous 80 kg warehouse carts occasionally bump into steel shelving posts, jarring delicate electronics on board. Which bumper redesign best uses Newton's Third Law to reduce impact force on both cart electronics and shelves?",
      choices: [
        "Mount compressible rubber accordion bumpers that flex 6 cm on contact, extending impact duration and cutting peak contact force on both cart and post",
        "Bolt heavy solid-iron spikes onto the front of every cart so the shelves absorb 100% of the collision force while carts experience 0 N",
        "Polish the steel posts with wax so the cart passes through the steel without exerting a reaction force",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A 0.8 kg soccer ball kicks off a player's cleat with a peak contact force of 420 N forward. A sports engineer tests a padded shin guard designed for collisions with stray balls. Which statement correctly applies Newton's Third Law to both the kick and the shin guard?",
      choices: [
        "The cleat pushes the ball forward with 420 N while the lighter soccer ball pushes back on the cleat with only 42 N",
        "The ball pushes back on the cleat with 420 N, and compressible shin padding extends contact time to cut peak impact force",
        "Shin-guard foam cancels Newton's Third Law during a kick so only the soccer ball experiences an impact force on contact",
      ],
      correct: 1,
      rubric: {
        what: "Apply Newton's Third Law (equal-and-opposite force pairs) to evaluate or design collision-protection solutions",
        notYet: "Claims the heavier or moving object exerts a larger impact force or states padding eliminates the reaction force altogether.",
        partly: "States that collision forces are equal and opposite, needing a cue to explain how compressible materials lower peak force by extending collision duration/distance.",
        yes: "Applies equal-and-opposite force pairs accurately and explains how energy-absorbing designs reduce peak impact force on both colliding objects.",
      },
    },
  },

  "ngss.ms-ps2-3.g6": {
    materials: "electromagnet nail coils, battery holders, paper-clip strength logs, and variable-question cards",
    stimulus:
      "Electromagnet & Static-Charge Lab Data\nElectromagnet Test (Steel Bolt Core):\n  Run 1: 20 wire turns, 1.5 V (1 cell) -> Lifted 6 paper clips\n  Run 2: 40 wire turns, 1.5 V (1 cell) -> Lifted 13 paper clips\n  Run 3: 40 wire turns, 3.0 V (2 cells) -> Lifted 25 paper clips\n  Run 4: 40 wire turns, 3.0 V, Plastic straw core -> Lifted 2 paper clips\nCharged Balloon Test (Distance to confetti): At 2 cm -> Strong lift; At 6 cm -> Weak flutter; At 12 cm -> Zero motion.",
    teach:
      "Electric and magnetic forces can act across empty space, and their strength depends on specific measurable factors. For electromagnets, increasing the electric current (more voltage/cells), wrapping more wire coils, or using a ferromagnetic iron/steel core strengthens the magnetic force dramatically. For both electric and magnetic interactions, increasing the magnitude of electric charge or magnet strength boosts the force, while increasing separation distance weakens the force sharply. Scientists ask targeted, data-driven questions to isolate one factor at a time and test whether an observed pattern holds across new conditions.",
    guided: {
      prompt:
        "Review Runs 1–4 in the Electromagnet & Static-Charge Lab Data. Which testable follow-up question best isolates a factor that the current data table has NOT yet tested directly?",
      choices: [
        "Why do steel paper clips look shinier than plastic straws under fluorescent classroom lights?",
        "Did increasing the wire turns from 20 to 40 at 1.5 V change the number of paper clips lifted?",
        "Holding turns at 40 and voltage at 3.0 V, how does changing separation distance from 0 cm to 2 cm affect the number of clips lifted?",
      ],
      correct: 2,
      hint: "Check which variables (turns, voltage, core material) were already tested in Runs 1–4, then spot a key force factor still untested for the electromagnet.",
    },
    practice: {
      prompt:
        "Compare Run 3 and Run 4 in the Electromagnet table. Both used 40 wire turns and 3.0 V, yet Run 3 lifted 25 paper clips while Run 4 lifted only 2. What factor caused that massive difference?",
      choices: [
        "Replacing the ferromagnetic steel bolt core with a non-magnetic plastic straw sharply reduced magnetic field concentration",
        "Plastic straws reversed the direction of electric current inside the two battery cells",
        "Using two battery cells drained all electric charge out of the copper wire before Run 4 began",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each experimental adjustment to its predicted effect on electric or magnetic force strength.",
      pairs: [
        ["Doubling electric current through an electromagnet's copper coil", "Increases magnetic force strength"],
        ["Moving two negatively charged balloons three times farther apart", "Decreases electric repulsive force sharply"],
        ["Rubbing a vinyl rod longer with wool to transfer extra electrons onto it", "Increases electric attractive force on neutral paper bits"],
        ["Swapping a soft iron core out for a wooden dowel inside a powered coil", "Decreases magnetic force strength"],
      ],
    },
    check: {
      prompt:
        "Two teams test how rubbing a balloon affects static force. Team A rubs a balloon 5 strokes and holds it 2 cm from tinsel (strong pull). Team B rubs a balloon 15 strokes and holds it 10 cm from tinsel (no pull). Team B claims extra strokes weakened the static charge. What critical question exposes the flaw in Team B's conclusion?",
      choices: [
        "What color dye did the factory use to tint Team A's and Team B's latex balloons?",
        "Did holding the balloon 10 cm away instead of 2 cm confound the test by weakening the force through greater distance?",
        "Does static electricity only operate when balloons are filled with pure helium gas?",
      ],
      correct: 1,
    },
    reteach:
      "Keep a four-factor checklist whenever you question electric and magnetic force data: (1) Charge or Current strength, (2) Number of wire coils, (3) Core material (iron/steel vs. wood/plastic), and (4) Distance between interacting objects. Increasing charge, current, or coil turns strengthens the force; increasing distance drops the force rapidly. When reading any data table, check whether two rows changed ONE factor cleanly—and frame your scientific questions around isolating any factor that changed together or has not been measured yet.",
    transfer: {
      setting: "scrapyard crane electromagnet spec",
      prompt:
        "A recycling yard's electromagnet drops heavy steel beams when lifting them from a pile 15 cm below the magnet face. Which engineering question targets the data needed to strengthen lifting force without redesigning the steel beams?",
      choices: [
        "Does painting the crane cab bright yellow increase the magnetic pull on rusty scrap beams?",
        "Will replacing the iron core inside the crane magnet with a plastic core double its lift capacity?",
        "How much does lifting force increase if we raise coil current by 25% and lower the magnet face from 15 cm to 2 cm above the pile?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student records magnetic pull on a spring scale using one neodymium magnet at different gaps: 1 cm = 4.8 N, 2 cm = 1.4 N, 3 cm = 0.5 N, 4 cm = 0.2 N. Which question and factor identification best extend this dataset?",
      choices: [
        "Distance sharply weakens magnetic force; next ask how stacking a second identical magnet changes the force measured at those exact same 1–4 cm gaps",
        "Distance has no measurable effect on magnetism; next ask why the spring scale changed colors at 4 cm",
        "Magnetic force increases with distance; next ask how much louder the magnet hums at 10 cm",
      ],
      correct: 0,
      rubric: {
        what: "Question experimental datasets to isolate factors governing electric and magnetic force strength (current, coils, charge, core material, and distance)",
        notYet: "Asks non-testable questions or ignores confounded variables such as unequal separation distances.",
        partly: "Identifies one valid factor from the table (like coil turns or distance) but needs a cue to frame a controlled follow-up question.",
        yes: "Interrogates data accurately to identify governing factors and poses controlled scientific questions isolating untested or confounded variables.",
      },
    },
  },

  "ngss.ms-ps2-4.g6": {
    materials: "planetary mass-and-weight tables, Cavendish torsion-balance diagrams, and argument claim frames",
    stimulus:
      "Gravitational Attraction Evidence Table (10 kg Probe Measured at Surface)\nMoon (Mass 0.012 Earths, Radius 0.27 Earths): Weight = 16.2 N (pulls toward Moon center)\nMars (Mass 0.11 Earths, Radius 0.53 Earths): Weight = 37.2 N (pulls toward Mars center)\nEarth (Mass 1.00 Earth, Radius 1.00 Earth): Weight = 98.0 N (pulls toward Earth center)\nJupiter (Mass 318 Earths, Radius 11.2 Earths): Weight = 247.9 N (pulls toward Jupiter center)\nLaboratory Torsion Balance: Two stationary 50 kg lead spheres measurably pull smaller suspended lead balls toward them—never pushing them away.",
    teach:
      "Gravity is a universal force of attraction acting between ANY two objects that have mass—from planets orbiting the Sun down to two lead spheres sitting in a physics laboratory. Unlike electric and magnetic forces, which can either attract or repel, gravitational interactions are always attractive. How strong is that pull? It increases directly with the masses of both interacting objects (and decreases as the distance between their centers grows). That is why a 10 kg probe feels a 98.0 N downward pull on Earth, only 16.2 N on the far less massive Moon, and 247.9 N at Jupiter's cloud tops—while the probe simultaneously pulls back on each world with an equal attractive force.",
    guided: {
      prompt:
        "Use the Gravitational Attraction Evidence Table. What two pieces of evidence together support the argument that gravity is always attractive and increases with object mass?",
      choices: [
        "All planets rotate on tilted axes, and Mars contains iron-rich red surface dust that pulls steel spacecraft magnetically",
        "Every world pulls the 10 kg probe inward with larger force for greater mass (16.2 N to 247.9 N), and lab lead spheres also attract",
        "The probe weighs only 16.2 N on the Moon strictly because the Moon lacks a thick atmosphere pushing down on top of it",
      ],
      correct: 1,
      hint: "Look at the direction of every weight entry, compare planetary masses with force in newtons, and check the Laboratory Torsion Balance note.",
    },
    practice: {
      prompt:
        "A student argues that gravity disappears in outer space because astronauts float inside the International Space Station, and claims objects on the Moon only feel gravity if they contain magnetic metal. Which evidence-based rebuttal addresses both errors?",
      choices: [
        "Astronauts float because Earth's gravitational pull drops to zero 10 km above the clouds, while lunar craters contain magnetic rock",
        "Gravity repels orbiting astronauts outward from Earth while pulling non-magnetic ocean water toward the Moon and Sun",
        "Earth's attractive gravity still pulls strongly at station orbit, and non-magnetic lead spheres or dust attract strictly because they have mass",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each claim about gravitational interactions into Supported by scientific evidence or Contradicted by scientific evidence.",
      pairs: [
        ["Two bowling balls on a wooden desk exert a tiny, attractive gravitational pull on each other", "Supported by scientific evidence"],
        ["Doubling the mass of a planet while keeping radius unchanged doubles the gravitational pull on a satellite", "Supported by scientific evidence"],
        ["Because the Moon has no air, a dropped hammer floats upward off the lunar surface", "Contradicted by scientific evidence"],
        ["Objects with very large mass sometimes switch to gravitational repulsion to push moons away", "Contradicted by scientific evidence"],
      ],
    },
    check: {
      prompt:
        "Why don't we notice two classmates sitting 1 meter apart sliding toward each other under their mutual gravitational pull?",
      choices: [
        "Human masses are tiny compared with Earth's huge mass, so their mutual gravitational pull is far smaller than chair friction, though it still exists",
        "Gravity acts only between planets and stars and turns off completely for objects under 1,000 kg",
        "Human bodies repel each other gravitationally whenever they stand on Earth's crust",
      ],
      correct: 0,
    },
    reteach:
      "Remember two rock-solid rules of gravity: (1) Always Attractive—gravity pulls masses together and NEVER repels; (2) Mass Matters—the greater the masses of the two objects, the stronger the attractive force between them. People confuse 'no air' with 'no gravity,' yet astronauts dropped a feather and hammer side by side on the airless Moon and both fell straight down! Even tiny objects like apples and lead balls pull on one another; we just feel Earth's pull overwhelmingly because Earth packs about 6 septillion kilograms of mass beneath our feet.",
    transfer: {
      setting: "asteroid-deflection mission briefing",
      prompt:
        "Space engineers study a 'gravity tractor' concept where a heavy uncrewed spacecraft hovers beside a small asteroid for years without touching it, gently tugging the asteroid onto a safer path. Which gravitational principle makes this mission scientifically plausible?",
      choices: [
        "The heavy spacecraft fires gravitational repulsion waves that shove the rocky asteroid smoothly onto a different orbit",
        "Both the spacecraft and asteroid have mass, so their mutual attractive gravity steadily tugs the asteroid toward the craft",
        "Gravitational pulls only act between asteroids and spacecraft once steel cables physically bolt the two masses together",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Astronomers track an exoplanet orbiting a star twice as massive as our Sun at the exact same orbital distance as Earth. A probe of 20 kg also measures surface weight on two equal-radius moons: Moon P (mass 1 unit) = 18 N; Moon Q (mass 3 units) = 54 N. Which evidence-based argument is strongest?",
      choices: [
        "Moon Q pulled with 54 N only because it spun three times more smoothly than Moon P",
        "Gravity switches from attractive on Moon P to repulsive around stars larger than our Sun",
        "Both planetary orbits and the 3-to-1 jump from 18 N to 54 N confirm that gravity is always attractive and scales directly with interacting mass",
      ],
      correct: 2,
      rubric: {
        what: "Construct evidence-based arguments that gravitational force is always attractive and depends on the masses of interacting objects",
        notYet: "Claims gravity requires air, acts only on planets, or can repel massive objects.",
        partly: "States gravity pulls objects together and grows with mass, needing one cue to cite empirical evidence such as planetary weight data or torsion-balance tests.",
        yes: "Integrates planetary and laboratory mass-force evidence to argue accurately that gravity is universally attractive and mass-dependent.",
      },
    },
  },

  "ngss.ms-ps2-5.g6": {
    materials: "bar-magnet compass grids, aluminum/acrylic barrier plates, and static-electroscope lab cards",
    stimulus:
      "Non-Contact Force Field Investigation Log\nSetup 1 (Magnetic Field Map): A neodymium magnet rests under a 1 cm thick solid glass plate. Iron filings sprinkled on top form curved loops from North to South pole, and a small compass needle rotates 90 degrees even 12 cm away across empty air.\nSetup 2 (Vacuum Bell Jar Check): A compass sits inside a sealed bell jar with 99% of air pumped out. Moving a bar magnet outside the glass still swings the interior compass needle immediately.\nSetup 3 (Electrostatic Field Test): A negatively charged PVC pipe held 5 cm above a hanging foil pith ball attracts and deflects the ball without touching; placing a grounded metal shield in between blocks the deflection.",
    teach:
      "When a magnet twists a compass needle across a room or a charged rod bends a stream of tap water without touching it, how does one object exert a force across empty space? Scientists explain action-at-a-distance using force fields—invisible regions of influence (magnetic, electric, or gravitational) surrounding an object that push or pull on other responsive objects entering that region. To prove fields really exist and are not just air currents or hidden strings, experimenters design controlled tests: blocking wind with a sealed vacuum bell jar, mapping field direction at multiple grid points with a compass, and testing whether plastic or glass barriers stop the non-contact pull.",
    guided: {
      prompt:
        "Look at Setup 2 in the Non-Contact Force Field Investigation Log. Why was pumping 99% of the air out of the sealed bell jar a crucial control in proving a magnetic field exists?",
      choices: [
        "It ruled out moving air currents pushing the needle, showing the magnetic force acted across nearly empty space and solid glass",
        "It increased air pressure inside the jar so oxygen molecules could physically shove the steel needle",
        "It magnetized the glass walls of the bell jar so the bar magnet was no longer needed",
      ],
      correct: 0,
      hint: "Think about what alternative non-field explanation (like a breeze or air push) the vacuum jar eliminated.",
    },
    practice: {
      prompt:
        "A student tries to prove an electric field exists by blowing lightly on hanging paper strips while waving a charged plastic comb 3 cm away. The strips sway wildly. Which critique best improves this experimental design?",
      choices: [
        "Blow harder while holding the comb 1 meter away so the paper strips flutter more visibly",
        "Enclose the hanging strips inside a clear draft-free acrylic box or hold breath still, and test an uncharged comb first as a negative control",
        "Dip the hanging paper strips in heavy glue so neither wind nor electric fields can ever move them",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each experimental design step to the scientific purpose it serves in a force-field investigation.",
      pairs: [
        ["Testing an uncharged acrylic rod at the exact same 4 cm gap before testing the rubbed rod", "Control trial confirming motion comes from charge, not hand movement"],
        ["Placing compasses at 12 grid coordinates around a bar magnet and drawing arrow headings", "Mapping field direction and spatial pattern around the source"],
        ["Enclosing a suspended magnet inside a sealed glass jar during attraction tests", "Eliminating air drafts and direct physical contact"],
        ["Sliding a thin sheet of cardboard between a magnet and paper clip to confirm attraction continues", "Demonstrating field penetration without contact"],
      ],
    },
    check: {
      prompt:
        "During Setup 1, iron filings line up in curved arcs connecting both ends of the magnet, denser right near the poles and sparser 10 cm away. What two properties of the magnetic field does this pattern reveal?",
      choices: [
        "The field exists only inside solid steel and disappears completely once iron filings touch cardboard",
        "Magnetic fields always push north poles straight upward away from Earth's gravity",
        "The field has both a specific three-dimensional direction pattern and greater strength near the poles than farther away",
      ],
      correct: 2,
    },
    reteach:
      "A solid force-field experiment answers two tough skeptics: 'Did they touch?' and 'Did air push it?' First keep a visible gap or solid non-magnetic divider (glass, plastic, or wood) between the source and test object so direct touch is impossible. Second eliminate breezes using a closed jar and run an uncharged or non-magnetic control object in the same motion. Third measure direction and strength at several positions—like compass needles on a grid—to map the invisible field extending through space.",
    transfer: {
      setting: "wireless phone charging pad test",
      prompt:
        "A smartphone begins charging when placed 4 mm above a powered inductive charging pad separated by a plastic case, yet stops charging when moved 5 cm higher or when the pad is unplugged. How does this real-world setup provide evidence of a field?",
      choices: [
        "Energy transfers across the non-conducting plastic gap without metal-to-metal contact, weakening with distance and vanishing when the coil's field switches off",
        "Tiny copper wires shoot out of the plastic pad and plug invisibly into the phone's speaker holes",
        "Warm air rising from the charging pad spins a tiny battery fan inside the smartphone case",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A group plans an investigation to show that a charged wool-rubbed rod creates an electric field around it. Which experimental design and critique gives the clearest evidence of a non-contact field?",
      choices: [
        "Rub the rod and touch it directly onto confetti on an open windy table beside an electric fan",
        "Suspend a lightweight foil ball inside a draft-free clear dome, test an unrubbed control rod at 3 cm (no movement), then hold the rubbed rod at 3 cm and 8 cm to record angle of deflection",
        "Weigh the plastic rod on a digital scale before and after rubbing it with wool while keeping it away from all test objects",
      ],
      correct: 1,
      rubric: {
        what: "Design and critique controlled non-contact investigations providing evidence that electric, magnetic, or gravitational fields act across space",
        notYet: "Allows direct physical contact or uncontrolled air drafts, or omits an uncharged/non-magnetic control trial.",
        partly: "Shows non-contact movement across a gap accurately, needing one cue to critique air-draft confounds or add a control/mapping step.",
        yes: "Designs and critiques controlled, draft-free non-contact experiments with negative controls and spatial measurements evidencing force fields.",
      },
    },
  },

  "ngss.ms-ps3-2.g6": {
    materials: "magnetic-track energy sliders, spring-launch carts, and potential-energy bar-chart boards",
    stimulus:
      "System Potential Energy Position Table\nSystem A (Earth-Book Gravitational System, 2 kg book): On floor (0 m) = 0 J | On shelf (1.0 m) = 19.6 J | On high rack (2.0 m) = 39.2 J.\nSystem B (Two Repelling Bar Magnets, North facing North): Held 10 cm apart = Low stored PE | Pushed to 2 cm apart = High stored PE (releasing lets magnets shoot apart into kinetic energy).\nSystem C (Two Attracting Bar Magnets, North facing South): Touching at 0 cm = Lowest stored PE | Pulled apart to 6 cm = Higher stored PE (releasing pulls magnets slamming back together).",
    teach:
      "When two objects interact across a distance through a gravitational, magnetic, or electric field, the system stores potential energy based on the objects' relative positions. Moving objects AGAINST the field's natural force increases stored potential energy—just like lifting a book upward against gravity, pulling attracting North-South magnets apart, or squeezing repelling North-North magnets closer together. Letting objects move WITH the field's natural force decreases stored potential energy as that stored energy converts into kinetic energy of motion. Notice that potential energy belongs to the whole interacting SYSTEM, not to one isolated object alone.",
    guided: {
      prompt:
        "Compare System B and System C in the System Potential Energy Position Table. Why does moving two magnets closer together INCREASE potential energy in System B yet DECREASE potential energy in System C?",
      choices: [
        "Bar magnets can store magnetic potential energy only when both north poles point toward Earth's geographic north pole",
        "System B's magnets carry twice the iron mass of System C's magnets whenever their poles sit 2 cm apart on the track",
        "Pushing repelling N–N poles closer works against repulsion (raising PE), while attracting N–S poles move with pull (lowering PE)",
      ],
      correct: 2,
      hint: "Check whether moving the magnets closer goes AGAINST the magnetic force or WITH the magnetic force in each system.",
    },
    practice: {
      prompt:
        "Two negatively charged pith balls repel each other strongly. A student uses insulated tweezers to push the two balls from 8 cm apart down to 2 cm apart and holds them still. How did the electrostatic potential energy of the two-ball system change?",
      choices: [
        "Stored potential energy increased because pushing like charges closer worked against their electric repulsion",
        "Stored potential energy decreased to zero because both balls stopped moving once held still",
        "Stored potential energy stayed unchanged because only gravity can store potential energy in a field",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each rearrangement of interacting objects into Increases system potential energy or Decreases system potential energy.",
      pairs: [
        ["Lifting a 15 kg crate from ground level onto a 2 m loading dock", "Increases system potential energy"],
        ["Pulling an iron nail away from a strong bar magnet across a table", "Increases system potential energy"],
        ["Letting a positively charged bead snap toward a negatively charged metal plate", "Decreases system potential energy"],
        ["Allowing a sled at the top of a snowy hill to coast down into the valley", "Decreases system potential energy"],
      ],
    },
    check: {
      prompt:
        "A roller-coaster car sits motionless at the peak of a 40 m hill, then rolls down to the 10 m trough below. Which energy-model statement accurately locates and tracks the potential energy?",
      choices: [
        "The coaster car created brand-new potential energy inside its steel wheels while dropping toward the bottom",
        "Gravitational potential energy was stored in the Earth-car system at 40 m and decreased as the car moved closer to Earth, converting into kinetic energy",
        "Potential energy stayed highest at the 10 m trough because the car reached its greatest speed there",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Work Against the Field' test every time you model potential energy! First identify whether the force between the objects is ATTRACTIVE (gravity, N–S magnets, opposite charges) or REPULSIVE (N–N magnets, like charges). Second ask: did you push or pull them AGAINST what they naturally want to do? If yes—lifting away from Earth, pulling attracting poles apart, or pushing repelling poles together—you loaded MORE potential energy into the system. If you let them go the way they want to move, stored potential energy drops and turns into motion!",
    transfer: {
      setting: "hydroelectric reservoir dam model",
      prompt:
        "At a pumped-storage power station, surplus daytime solar electricity pumps millions of liters of river water uphill into a high mountain reservoir, and at night water flows back downhill through turbines. How does this plant model potential energy?",
      choices: [
        "Water molecules absorb daytime solar radiation directly and release electric currents while resting in the upper lake",
        "Pumping river water uphill destroys kinetic energy permanently so the surrounding mountain reservoir stays cooler",
        "Pumping water uphill against gravity stores gravitational PE in the Earth-water system, later converted to motion and electricity",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Magnet X is bolted to a track with its South pole facing right. Loose Magnet Y slides along the track with its South pole facing left. A student pushes Magnet Y from 12 cm away inward to 3 cm, then lets go so Magnet Y zips backward across the track. Which system model describes all three stages accurately?",
      choices: [
        "Pushing S–S poles closer raised stored magnetic PE against repulsion; releasing converted that PE into Magnet Y's kinetic energy",
        "Sliding S–S poles inward dropped stored magnetic PE to zero, and compressed room air shoved Magnet Y backward down the track",
        "Stored magnetic PE stayed constant at 12 cm and 3 cm because neither bar magnet changed its iron mass during the push",
      ],
      correct: 0,
      rubric: {
        what: "Model how changing relative positions of objects interacting via gravitational, magnetic, or electric fields changes stored system potential energy",
        notYet: "Assumes closer always means lower (or higher) potential energy without considering whether the interaction is attractive or repulsive.",
        partly: "Correctly states PE rises or falls for one arrangement, needing a cue to link the change to working against versus moving with the field force.",
        yes: "Accurately models system potential energy increases and decreases for both attractive and repulsive distance interactions.",
      },
    },
  },

  "ngss.ms-ps3-3.g6": {
    materials: "insulated thermos prototypes, aluminum fin heat sinks, infrared thermometers, and R-value data cards",
    stimulus:
      "Solar-Oven & Cold-Box Thermal Transfer Test Data (30-Minute Trials)\nGoal A — Keep 200 mL of 4 C Ice Water Cold in 28 C Room (Minimize Heat Gain):\n  Design 1 (Single metal can): Final Temp = 19.5 C (Delta T = +15.5 C)\n  Design 2 (Foam wrap + tight lid): Final Temp = 9.2 C (Delta T = +5.2 C)\n  Design 3 (Reflective foil + trapped air gap + foam + tight lid): Final Temp = 6.1 C (Delta T = +2.1 C)\nGoal B — Cool a 75 C Electronic Chip (Maximize Heat Loss):\n  Flat bare chip: Final Temp = 69 C | Black finned aluminum heat sink with fan: Final Temp = 41 C",
    teach:
      "Thermal energy always transfers spontaneously from warmer regions to cooler regions through three mechanisms: conduction (direct particle collisions through solids), convection (bulk circulation of warm and cool fluids like air or water), and radiation (electromagnetic infrared waves). Engineers design thermal devices to control all three pathways at once. To minimize thermal transfer—as in a vaccine cooler or thermos—engineers block conduction with foam or vacuum gaps, stop convection with tight lids, and reflect radiation with shiny foil. To maximize thermal transfer—as in a laptop heat sink or radiator—they choose high-conductivity metals like copper or aluminum, widen surface area with fins, and boost airflow.",
    guided: {
      prompt:
        "Inspect Goal A in the Thermal Transfer Test Data. Why did Design 3 limit warming to +2.1 C compared with +15.5 C in Design 1?",
      choices: [
        "Design 3 stopped heat transfer purely by turning the cold water into solid aluminum metal",
        "Design 3 blocked all three transfer paths—foil reflected radiation, trapped air and foam slowed conduction, and the tight lid stopped warm air convection",
        "Design 1 gained more heat strictly because metal cans generate their own interior nuclear heat",
      ],
      correct: 1,
      hint: "Match each layer of Design 3 (reflective foil, foam/air gap, tight lid) to radiation, conduction, and convection.",
    },
    practice: {
      prompt:
        "Look at Goal B in the Thermal Transfer Test Data. Why did attaching a finned aluminum block with a small fan drop the hot chip's temperature from 69 C down to 41 C?",
      choices: [
        "Aluminum acts as an electrical insulator that traps cold air permanently inside the processor",
        "Adding fins reduced total metal surface area so infrared rays bounced straight back into the chip",
        "Aluminum conducts thermal energy readily out of the chip, wide fins expose large surface area, and the fan drives convection carrying warm air away",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each engineering feature by whether it minimizes thermal energy transfer or maximizes thermal energy transfer.",
      pairs: [
        ["Double-walled stainless flask with air evacuated from the middle gap", "Minimizes thermal energy transfer"],
        ["Copper frying-pan base contacting a stove burner directly", "Maximizes thermal energy transfer"],
        ["Reflective Mylar rescue blanket wrapped around a cold hiker", "Minimizes thermal energy transfer"],
        ["Corrugated aluminum radiator fins placed behind a car's front grille", "Maximizes thermal energy transfer"],
      ],
    },
    check: {
      prompt:
        "A student builds a soup thermos using thick foam walls and shiny foil lining, yet leaves the top completely uncovered during testing. After 20 minutes, the soup cools almost twice as much as expected. Which heat-transfer pathway caused most of that loss?",
      choices: [
        "Convection currents of hot air and rising steam escaped freely out the open top",
        "Thick foam conducted cold air straight up from the wooden tabletop into the soup",
        "Shiny foil absorbed all heat from the soup and destroyed it inside the walls",
      ],
      correct: 0,
    },
    reteach:
      "Think of heat flow as water trying to escape through three pipes: Conduction (touching solids), Convection (moving air or liquid), and Radiation (invisible infrared light). If your goal is to TRAP heat (or keep cold things cold), plug all three pipes: low-conductivity foam or vacuum, sealed lids against airflow, and shiny reflective foil. If your goal is to MOVE heat rapidly—like cooling a motor or warming a solar water heater—open all three pipes wide: high-conductivity metal, dark matte surfaces that absorb/emit radiation well, big finned surface area, and strong fluid circulation.",
    transfer: {
      setting: "rural solar-water-heater prototype",
      prompt:
        "Students design a passive solar water heater to warm 500 mL of water outdoors. Which combination of materials maximizes thermal energy entering the water while minimizing heat lost back to breezy air?",
      choices: [
        "White reflective plastic tubing coiled openly on a shaded concrete slab without any cover",
        "Matte-black copper tubing coiled inside a clear glass-topped foam-backed box to absorb sunlight and trap warmed air",
        "Thick white foam wrapped completely over the outside of the pipes so sunlight cannot reach the metal",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A clinic must transport 5 C insulin vials for 4 hours in a 35 C van (budget $12). Prototype P (bare aluminum tin) ends at 24 C. Prototype Q (foam box, loose cardboard lid) ends at 14 C. Prototype R (foam box, foil-lined outer shell, gasket-sealed lid) ends at 7 C. Which evaluation best explains Prototype R's performance?",
      choices: [
        "Prototype R worked best because aluminum tins cannot hold cold packs safely",
        "Prototype Q failed only because cardboard generates heat when exposed to sunlight",
        "Prototype R minimized conduction (foam), radiation (foil), and convection (gasket seal) simultaneously, keeping insulin near 5 C",
      ],
      correct: 2,
      rubric: {
        what: "Apply conduction, convection, and radiation principles to design, test, and evaluate devices minimizing or maximizing thermal energy transfer",
        notYet: "Confuses conductors with insulators or neglects major transfer pathways such as open-top convection.",
        partly: "Identifies a strong material choice for insulation or cooling, needing a cue to link all three mechanisms (conduction, convection, radiation) to test results.",
        yes: "Evaluates and refines thermal-transfer designs by coordinating conduction, convection, and radiation evidence across prototype test data.",
      },
    },
  },

  "ngss.ms-ps3-4.g6": {
    materials: "immersion heaters, equal-mass metal and water calorimeters, digital probes, and lab plan sheets",
    stimulus:
      "Specific Heat & Mass Thermal Investigation Data (Identical 60 W Heater Run for 3 Minutes = 10,800 J)\nTrial 1: 100 g Water (start 20.0 C) -> Final 45.8 C (Delta T = +25.8 C)\nTrial 2: 200 g Water (start 20.0 C) -> Final 32.9 C (Delta T = +12.9 C)\nTrial 3: 100 g Cooking Oil (start 20.0 C) -> Final 74.0 C (Delta T = +54.0 C)\nTrial 4: 100 g Aluminum Block (start 20.0 C) -> Final 140.0 C (Delta T = +120.0 C)",
    teach:
      "Adding the exact same amount of thermal energy does NOT raise every object's temperature by the same number of degrees. Temperature reflects the average kinetic energy of particles in a sample, so three variables control how much temperature changes: (1) total thermal energy transferred, (2) total mass of the sample (more particles share the same energy, cutting Delta T proportionally), and (3) the type of matter, since different substances have different specific heat capacities. In our lab data, doubling water mass from 100 g to 200 g cut Delta T exactly in half (+25.8 C to +12.9 C), and swapping 100 g of water for 100 g of aluminum produced a +120.0 C jump because aluminum requires far less energy per gram to raise particle kinetic energy by 1 C.",
    guided: {
      prompt:
        "Examine Trials 1 and 2 in the Specific Heat & Mass Thermal Investigation Data. Why did 200 g of water rise by +12.9 C while 100 g of water rose by +25.8 C under the identical 10,800 J heater input?",
      choices: [
        "Twice as many water molecules shared the same 10,800 J of thermal energy, giving each particle half the average kinetic energy boost",
        "The 60 W electric heater automatically cut its power output in half when placed inside a larger beaker",
        "Larger masses of water turn heat into cold air rather than increasing molecular motion",
      ],
      correct: 0,
      hint: "Compare the mass (100 g vs. 200 g) and the temperature change (+25.8 C vs. +12.9 C) when total energy transferred stayed constant.",
    },
    practice: {
      prompt:
        "A student wants to plan an investigation testing ONLY how the type of matter (water vs. sand vs. iron) affects temperature change when heated. Which experimental setup controls variables properly?",
      choices: [
        "Heat 50 g of iron for 5 minutes, 200 g of water for 2 minutes, and 100 g of sand for 4 minutes on different burners",
        "Heat equal 100 g masses of water, dry sand, and iron from the same 20 C start using identical heat inputs for equal duration in matched insulated cups",
        "Measure only the starting temperature of each material without supplying any thermal energy at all",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each planned experimental change to its predicted effect on the sample's temperature rise (Delta T).",
      pairs: [
        ["Doubling thermal energy transferred to the same 150 g water beaker", "Doubles the temperature rise (Delta T)"],
        ["Tripling the mass of water heated with the same energy input", "Cuts the temperature rise to one-third"],
        ["Replacing 100 g water with 100 g aluminum under identical energy input", "Produces a much larger temperature rise due to lower specific heat"],
        ["Splitting heated water into two identical cups receiving equal energy per gram", "Yields the same temperature rise in both cups"],
      ],
    },
    check: {
      prompt:
        "On a sunny July afternoon at the beach, dry sand becomes painfully hot underfoot (52 C) while shallow ocean water right beside it stays cool (22 C) under the same sunlight. Which physical principle from Trials 1, 3, and 4 explains this?",
      choices: [
        "Sunlight hits dry beach sand with ten times more energy per square meter than neighboring ocean water",
        "Ocean water reflects 100% of sunlight and never warms even a tenth of a degree in summer",
        "Water has a much higher specific heat capacity than sand, requiring far more thermal energy per gram to raise its average particle kinetic energy by 1 C",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three-part temperature recipe: Energy In, Mass, and Material Type. Picture splitting a stack of energy tokens among particles: (1) More Energy In = bigger share per particle = bigger temperature jump; (2) More Mass = more particles dividing the same tokens = smaller temperature jump; (3) Different Material = different 'cost per degree' (water is an energy sponge with very high specific heat, whereas metals and sand heat up dramatically with modest energy). When planning your lab, lock TWO of those three factors constant and vary only ONE!",
    transfer: {
      setting: "industrial bakery oven stone test",
      prompt:
        "A baker tests two pizza baking plates heated in the same 230 C oven: a 1 kg thin aluminum sheet and a 4 kg thick ceramic stone. When cold dough is placed on each, the thin sheet cools sharply while the heavy stone holds its heat steadily. Why?",
      choices: [
        "The 4 kg stone holds far more thermal energy at 230 C than the 1 kg sheet, so warming cold dough drops its temperature much less",
        "Ceramic baking stones sit at a much hotter starting temperature than thin aluminum sheets inside the same 230 C oven",
        "Thin aluminum sheets cannot store any thermal energy above 100 C once cold pizza dough touches their metal surface",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A lab team heats 250 g of water with a steady burner for 4 minutes and measures a +12.0 C rise (20 C to 32 C). Next they test 500 g of water with the identical burner for 4 minutes, and 250 g of glycerin (lower specific heat than water) for 4 minutes. Which pair of predicted results and plan logic is sound?",
      choices: [
        "500 g water rises +24.0 C because doubled mass generates extra heat, while 250 g glycerin rises +6.0 C over 4 minutes",
        "500 g water rises +6.0 C (half the rise for double mass) and 250 g glycerin rises above +12.0 C due to lower specific heat",
        "Both 500 g water and 250 g glycerin rise exactly +12.0 C because burner power and heating time stayed constant at 4 minutes",
      ],
      correct: 1,
      rubric: {
        what: "Plan controlled investigations and predict temperature change from energy transferred, sample mass, and substance type",
        notYet: "Predicts larger mass produces larger temperature rise or varies mass, energy, and material simultaneously in one test.",
        partly: "Predicts either the mass effect or material effect accurately, needing one cue to keep energy input and starting temperature controlled.",
        yes: "Plans controlled tests isolating one factor and accurately predicts temperature change from energy input, mass, and specific heat.",
      },
    },
  },

  "ngss.ms-ps3-5.g6": {
    materials: "motion-detector carts, elastic-collision tracks, brake-pad IR thermometers, and energy-bar charts",
    stimulus:
      "Kinetic Energy Transfer Investigation Log\nEvent 1 (Pool-Ball Collision): Moving 0.16 kg Cue Ball hits stationary 0.16 kg Eight Ball head-on. Before: Cue KE = 0.80 J, Eight Ball KE = 0 J. After: Cue KE = 0.02 J, Eight Ball KE = 0.76 J, Sound/Heat = 0.02 J.\nEvent 2 (Sliding Wooden Block): Block launches across rough table with KE = 1.20 J and slides to a stop (KE = 0 J). IR thermometer shows block bottom and tabletop warmed by +1.4 C.\nEvent 3 (Stretched Slingshot Band): Releasing band holding 2.50 J elastic PE launches marble with KE = 2.35 J (+0.15 J heat/sound).",
    teach:
      "Energy is conserved: it never simply evaporates into nothingness or appears from thin air. Whenever an object's kinetic energy increases, energy MUST have transferred INTO that object from another object or stored energy source (like a compressed spring, stretched elastic band, or gravitational field). Whenever an object's kinetic energy decreases—such as a cue ball stopping on impact or a wooden block braking to a halt—that exact amount of energy transferred OUT of the object into another object's motion, sound waves, or thermal energy of warming surfaces.",
    guided: {
      prompt:
        "Examine Event 1 and Event 2 in the Kinetic Energy Transfer Investigation Log. What empirical evidence proves that kinetic energy did NOT simply vanish when the cue ball and wooden block slowed down?",
      choices: [
        "Both the cue ball and wooden block gained extra solid mass as soon as their forward speed dropped to zero",
        "The cue ball kept all 0.80 J stored quietly inside its solid plastic core even after colliding with the eight ball",
        "The cue ball's lost KE moved into the eight ball (0.76 J) and sound/heat, while the block's KE warmed both surfaces +1.4 C",
      ],
      correct: 2,
      hint: "Trace where the missing joules showed up in the After measurements for Event 1 and Event 2.",
    },
    practice: {
      prompt:
        "A cyclist cruising at 7 m/s squeezes the hand brakes and rolls smoothly to a complete stop at a crosswalk. Afterward, the metal brake pads feel noticeably hot to the touch. Which energy-transfer claim is best supported by this observation?",
      choices: [
        "As the bicycle's kinetic energy dropped to zero, friction transferred that energy out of motion into thermal energy warming the brake pads and wheel rim",
        "Squeezing the brake lever destroyed the cyclist's kinetic energy permanently while sunlight warmed the rims",
        "Thermal energy from the cool wheel rim flowed into the bicycle to halt its forward motion",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each real-world motion change to the direction and form of energy transfer involved.",
      pairs: [
        ["Wind gusts spin stationary turbine blades up to operating speed", "Energy transfers INTO blades from moving air's kinetic energy"],
        ["A bowling ball slows after striking ten pins and sending them flying", "Energy transfers OUT of ball into pins' kinetic energy and sound"],
        ["A compressed pinball plunger launches a steel ball up the chute", "Energy transfers INTO ball from spring's elastic potential energy"],
        ["A hockey puck skids across rough ice until stopping", "Energy transfers OUT of puck into thermal energy of puck and ice"],
      ],
    },
    check: {
      prompt:
        "A marble rolls up a smooth ramp and slows down from 1.8 m/s at the bottom to 0 m/s at the top before turning around. A student claims energy was lost because the marble's kinetic energy reached zero at the peak. How do you rebut that claim with evidence?",
      choices: [
        "The marble actually gained kinetic energy at the peak because higher elevation always raises rolling speed automatically",
        "Motion energy transferred into gravitational potential energy in the Earth-marble system, shown when it speeds up rolling down",
        "All of the marble's kinetic energy converted into electric charge inside the wooden ramp when forward speed hit zero",
      ],
      correct: 1,
    },
    reteach:
      "Play 'Energy Accountant' whenever you watch an object speed up or slow down. If Kinetic Energy went UP, ask: 'Who paid for it?' (A pushed spring, falling height, colliding ball, wind, or fuel). If Kinetic Energy went DOWN, ask: 'Where did the payment go?' (Into a struck object's motion, lifted height, sound, or friction warmth measured by an IR thermometer). Balancing the ledger every time proves energy transferred in or out rather than vanishing.",
    transfer: {
      setting: "hybrid car regenerative braking brief",
      prompt:
        "Unlike standard cars that dump all braking energy into hot brake pads, a hybrid electric car slows down by routing wheel rotation into an electric generator that charges the battery pack. How does this design confirm kinetic energy transfer?",
      choices: [
        "The hybrid car eliminates kinetic energy without transferring it anywhere during braking",
        "The battery sends kinetic energy into the road asphalt to stop the spinning tires",
        "As the car's kinetic energy decreases, energy transfers out of wheel motion into electrical and chemical energy stored in the battery",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a lab collision, Cart 1 (KE = 1.50 J) crashes into stationary Cart 2 fitted with a soft clay bumper. After impact, both carts stick together moving slowly with combined KE = 0.75 J, and an IR probe shows the crushed clay warmed by +0.6 C. Which argument is best supported?",
      choices: [
        "Energy was conserved: 0.75 J stayed as kinetic energy of the joined carts while the remaining 0.75 J transferred into deforming and warming the clay plus sound",
        "Half of the system's energy vanished permanently because sticking together violates energy conservation",
        "Cart 1 transferred zero energy to Cart 2 because their combined speed dropped after impact",
      ],
      correct: 0,
      rubric: {
        what: "Construct evidence-based arguments demonstrating that changes in an object's kinetic energy correspond to energy transfers into or out of the object",
        notYet: "Claims kinetic energy simply disappears when an object stops or appears without a source when an object speeds up.",
        partly: "Identifies that energy moved out of a slowing object, needing a cue to cite observable evidence (thermal rise, second object's motion, sound, or stored PE).",
        yes: "Builds a complete evidence-based argument accounting for kinetic energy gains or losses through measured transfers into motion, potential energy, sound, or thermal energy.",
      },
    },
  },

  "ngss.ms-ps4-1.g6": {
    materials: "coiled slinky wave tracks, ripple-tank amplitude rulers, and wave-energy graph cards",
    stimulus:
      "Ripple-Tank Wave Mathematics Table (Constant Frequency f = 4 Hz, Constant Wavelength = 0.50 m)\nWave A: Amplitude = 1.0 cm | Energy Carried = 2.0 J\nWave B: Amplitude = 2.0 cm | Energy Carried = 8.0 J\nWave C: Amplitude = 3.0 cm | Energy Carried = 18.0 J\nWave D: Amplitude = 4.0 cm | Energy Carried = 32.0 J\nWave Speed Relation: Speed = Frequency x Wavelength -> 4 Hz x 0.50 m = 2.0 m/s",
    teach:
      "A simple repeating wave is described mathematically by four key quantities: wavelength (distance between neighboring crests), frequency (number of wave cycles passing per second in hertz, Hz), wave speed (frequency multiplied by wavelength), and amplitude (maximum displacement from the rest line to a crest or trough). Look closely at the Ripple-Tank table: wave energy is NOT merely linear with amplitude—it scales with the SQUARE of amplitude! Doubling amplitude from 1.0 cm to 2.0 cm multiplies wave energy by 2^2 = 4 (from 2.0 J to 8.0 J). Tripling amplitude from 1.0 cm to 3.0 cm multiplies wave energy by 3^2 = 9 (from 2.0 J to 18.0 J).",
    guided: {
      prompt:
        "Use the Ripple-Tank Wave Mathematics Table. How does doubling wave amplitude from 2.0 cm (Wave B) to 4.0 cm (Wave D) change the energy carried by the wave?",
      choices: [
        "Energy doubles from 8.0 J to 16.0 J because energy grows linearly with wave height",
        "Energy quadruples from 8.0 J to 32.0 J because wave energy is proportional to amplitude squared (2^2 = 4)",
        "Energy stays constant at 8.0 J because frequency and wavelength did not change",
      ],
      correct: 1,
      hint: "Divide Wave D's energy (32.0 J) by Wave B's energy (8.0 J) and compare that ratio to how much amplitude multiplied.",
    },
    practice: {
      prompt:
        "In a water tank where waves travel at a constant speed of 2.4 m/s, a student switches the paddle from 3 Hz to 6 Hz (doubling the frequency). What happens to the wavelength?",
      choices: [
        "Wavelength doubles from 0.80 m to 1.60 m to match the doubled paddle frequency",
        "Wavelength stays fixed at 0.80 m while amplitude automatically drops to zero",
        "Wavelength halves from 0.80 m to 0.40 m because Speed = Frequency x Wavelength stays constant at 2.4 m/s",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each mathematical wave property to its accurate definition or measurement on a wave diagram.",
      pairs: [
        ["Amplitude", "Vertical distance from the central rest line to a crest or trough"],
        ["Wavelength", "Horizontal distance from one crest to the very next adjacent crest"],
        ["Frequency", "Number of complete wave cycles passing a fixed point each second (Hz)"],
        ["Amplitude-energy scaling", "Tripling wave amplitude multiplies wave energy by nine (3 squared)"],
      ],
    },
    check: {
      prompt:
        "A transverse rope wave has crest-to-trough total vertical height of 12 cm, crest-to-crest distance of 40 cm, and 5 crests pass a ribbon every second. What are its amplitude and wave speed?",
      choices: [
        "Amplitude = 6 cm (half the crest-to-trough height) and Wave speed = 200 cm/s (5 Hz x 40 cm)",
        "Amplitude = 12 cm and Wave speed = 8 cm/s (40 cm divided by 5 Hz)",
        "Amplitude = 24 cm and Wave speed = 45 cm/s (40 cm plus 5 Hz)",
      ],
      correct: 0,
    },
    reteach:
      "Keep two simple wave formulas on your mental index card. First, measure amplitude from the MIDDLE rest line to one crest—never crest-to-trough—and remember the Square Rule: if amplitude multiplies by k, wave energy multiplies by k x k (2x amplitude -> 4x energy; 3x amplitude -> 9x energy; 5x amplitude -> 25x energy!). Second, use Wave Speed = Frequency x Wavelength: when wave speed in a rope or pond stays steady, raising frequency squeezes crests closer together (shorter wavelength).",
    transfer: {
      setting: "coastal tsunami-buoy sensor briefing",
      prompt:
        "An ocean-monitoring buoy records offshore swells growing from 0.5 m amplitude during calm weather to 1.5 m amplitude during a winter storm (3 times the amplitude). By what factor does the wave energy striking the seawall increase?",
      choices: [
        "By a factor of 3, because wave energy increases in exact 1-to-1 proportion with height",
        "By a factor of 9 (3 squared), because wave energy scales with the square of amplitude",
        "By a factor of 1.5, because deeper water absorbs half of every storm wave's amplitude",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Wave X on a stretched cord has amplitude 2.0 cm, wavelength 0.60 m, and frequency 5.0 Hz, carrying 12 J of energy. Wave Y on the same cord has amplitude 6.0 cm and frequency 10.0 Hz. What are Wave Y's wavelength and energy?",
      choices: [
        "Wavelength = 1.20 m (doubling frequency doubles spacing) and Energy = 36 J (3x amplitude gives 3 x 12 J)",
        "Wavelength = 0.60 m (cord tension fixes spacing) and Energy = 72 J (2x frequency times 3x amplitude)",
        "Wavelength = 0.30 m (speed stays 3.0 m/s) and Energy = 108 J (3x amplitude gives 9 x 12 J)",
      ],
      correct: 2,
      rubric: {
        what: "Use mathematical wave models (wavelength, frequency, speed, and E proportional to A^2) to describe and predict wave behavior",
        notYet: "Confuses amplitude with crest-to-trough height or treats wave energy as strictly linear with amplitude.",
        partly: "Computes either wave speed/wavelength or the squared energy factor accurately, needing a cue to apply both relations together.",
        yes: "Accurately applies both v = f * wavelength and the quadratic amplitude-to-energy relationship to analyze and predict wave data.",
      },
    },
  },

  "ngss.ms-ps4-2.g6": {
    materials: "ray-box laser lenses, tinted acrylic filters, acoustic foam panels, and wave-behavior mats",
    stimulus:
      "Wave-Material Interaction Optical & Acoustic Lab Log\nMaterial 1 (Silvered Glass Mirror, Light Wave): 95% Reflected | 5% Absorbed | 0% Transmitted.\nMaterial 2 (Clear Glass Prism, Light Wave): 8% Reflected | 2% Absorbed | 90% Transmitted (bends/refracts at angle).\nMaterial 3 (Matte Black Wool Cloth, Light Wave): 3% Reflected | 97% Absorbed (warms +4.2 C) | 0% Transmitted.\nMaterial 4 (Red Acrylic Filter, White Light): Transmits red wavelengths; absorbs blue and green wavelengths.\nMaterial 5 (Open-Cell Acoustic Foam, Sound Wave): 10% Reflected | 85% Absorbed (as tiny warmth) | 5% Transmitted.",
    teach:
      "Whenever a light wave or mechanical sound wave strikes a boundary between two materials, three outcomes happen in combination: reflection (bouncing back), absorption (transferring wave energy into thermal energy of the material), and transmission (passing through, often bending—refracting—when wave speed changes in the new medium). Which outcome dominates depends on both the material's properties and the wave's frequency or wavelength. Clear glass transmits 90% of visible light yet bends its path; matte black wool absorbs 97% of light and warms up; red acrylic transmits red wavelengths while absorbing other colors; and porous acoustic foam absorbs 85% of sound waves to quiet echoes.",
    guided: {
      prompt:
        "Use the Wave-Material Interaction Optical & Acoustic Lab Log. Why did Matte Black Wool Cloth warm by +4.2 C under the lamp while the Silvered Glass Mirror stayed nearly room temperature?",
      choices: [
        "Matte black wool absorbed 97% of incoming light energy and converted it to thermal energy, whereas the mirror reflected 95% away",
        "The silvered glass mirror transmitted 95% of the light straight into the ceiling above the lamp",
        "Black wool absorbed sound waves from the room while reflecting 100% of visible light",
      ],
      correct: 0,
      hint: "Compare the Reflected and Absorbed percentages for Material 1 and Material 3.",
    },
    practice: {
      prompt:
        "A student shines a pure green laser beam through the Red Acrylic Filter listed in Material 4. What should a wave-interaction model predict on the white screen behind the filter?",
      choices: [
        "A bright red dot appears because the filter paints green light red as it passes through",
        "Almost no light reaches the screen because the red filter absorbs green wavelengths while transmitting only red wavelengths",
        "A bright white dot appears because acrylic filters always add blue and yellow light together",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each everyday wave phenomenon to its primary wave-material interaction.",
      pairs: [
        ["A straw appearing bent at the air-water surface inside a clear drinking glass", "Transmission with refraction (bending as wave speed shifts)"],
        ["Hearing your shout bounce back sharply off a smooth granite canyon wall", "Reflection of sound waves"],
        ["A dark asphalt parking lot growing hotter than pale concrete in midday sun", "Absorption of light energy converting to thermal energy"],
        ["X-rays passing through soft skin while being blocked by dense calcium bone", "Frequency-dependent transmission and absorption"],
      ],
    },
    check: {
      prompt:
        "A musician practices drums in a bare concrete basement and hears loud, muddy echoes. Hanging thick grooved foam panels along the concrete walls sharply reduces the echo. How does a wave model explain this improvement?",
      choices: [
        "Grooved foam reflects 100% of drum sound waves directly back into the drumheads",
        "Foam panels increase sound speed through air so echoes outrun human ears",
        "Porous foam absorbs most acoustic wave energy—dissipating it as tiny thermal motion—instead of reflecting waves back across the room",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a wave hits a material, check the 'R-A-T Budget': Reflected % + Absorbed % + Transmitted % = 100%! Energy is always conserved across those three buckets. Smooth mirrors push almost all light into Reflection; clear glass and water push light into Transmission (with refraction bending if it hits at an angle); dark matte surfaces and acoustic foam push wave energy into Absorption, turning wave energy into warmth. And remember color: a blue shirt looks blue because it reflects blue wavelengths and absorbs other visible colors!",
    transfer: {
      setting: "greenhouse window coating evaluation",
      prompt:
        "Building engineers coat south-facing office windows with a thin 'low-E' metallic layer that transmits 75% of visible daylight while reflecting 80% of invisible infrared heat rays outdoors. Which wave-model principle makes this coating possible?",
      choices: [
        "Reflection and transmission depend on wavelength, so one layer can transmit visible light while reflecting longer infrared rays",
        "Visible daylight waves and infrared heat waves physically collide and cancel inside clear window glass during afternoon sun",
        "Low-E metallic coatings destroy infrared radiation energy completely so heat disappears right at the outside glass surface",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A beam of light hits a frosted bathroom window (translucent glass). Sensors measure 18% bouncing back toward the lamp, 72% emerging scattered out the far side, and 10% warming the glass slightly. Which model summary accounts for 100% of the wave?",
      choices: [
        "The glass absorbed 72% of the light and reflected 10% into the bathroom air",
        "The glass reflected 18%, transmitted (and scattered) 72%, and absorbed 10% as thermal energy—conserving 100% of the wave energy",
        "Frosted glass blocks transmission entirely because clear images cannot be seen through it",
      ],
      correct: 1,
      rubric: {
        what: "Model how materials reflect, absorb, or transmit (including refract) light and sound waves depending on material and wave properties",
        notYet: "Confuses reflection, absorption, and transmission or claims absorbed wave energy simply disappears.",
        partly: "Identifies one wave behavior accurately, needing one cue to account for energy conservation across all three pathways or wavelength dependence.",
        yes: "Uses wave models accurately to explain reflection, absorption, transmission, refraction, and frequency-dependent filtering across materials.",
      },
    },
  },

  "ngss.ms-ps4-3.g6": {
    materials: "analog-vs-digital waveform comparison strips, binary noise-threshold cards, and barcode error logs",
    stimulus:
      "Signal Transmission & Noise Lab Comparison (Over 2 km Cable with +/- 0.15 V Random Static Noise)\nAnalog Signal (Continuous Voltage 0.00 V to 5.00 V): Original message = 2.40 V -> Arrives with noise at 2.55 V -> Receiver cannot tell whether 2.55 V was the true signal or corrupted noise; copying 5 times compounds static.\nDigital Signal (Binary Levels: 0 = 0.0 V, 1 = 5.0 V; Threshold = 2.5 V): Original bits '1 0 1 1' sent as [5.0, 0.0, 5.0, 5.0] V -> Arrives with noise as [4.85, 0.15, 5.12, 4.88] V -> Receiver snaps every voltage above 2.5 V back to exact '1' and below 2.5 V to exact '0' -> Restored perfectly as '1 0 1 1'!",
    teach:
      "Information can travel on waves as either an analog signal or a digitized signal. An analog signal varies continuously—like grooves on a vinyl record or a smoothly changing voltage—so ANY tiny noise bump alters the recorded value permanently, and re-copying an analog tape stacks noise on top of noise. A digitized signal encodes information into discrete numerical states (binary 0s and 1s, such as 0 V vs. 5 V pulses). Because the receiver only decides whether each pulse sits above or below a clear threshold—and can add check bits to detect errors—moderate static noise gets stripped away cleanly, making digitized signals far more reliable for long-distance transmission and exact storage.",
    guided: {
      prompt:
        "Inspect the Signal Transmission & Noise Lab Comparison. Why did the digital receiver restore '1 0 1 1' with zero errors despite +/- 0.15 V of line static, while the analog receiver could not recover the exact 2.40 V value?",
      choices: [
        "Digital copper wires magnetically block all electrical static noise so line voltage never fluctuates even by 0.01 V",
        "Analog waves travel slower along cables than digital pulses and lose half their voltage to Earth's gravitational field",
        "Digital pulses use separated 0 V and 5 V levels with a 2.5 V threshold to snap off noise, while analog noise blends permanently",
      ],
      correct: 2,
      hint: "Compare how +/- 0.15 V affects a continuous 2.40 V reading versus discrete 0.0 V / 5.0 V binary pulses.",
    },
    practice: {
      prompt:
        "NASA receives high-resolution photographs of Pluto transmitted across nearly 5 billion kilometers of noisy deep space from the New Horizons probe. Why did NASA engineers encode every pixel as binary digital streams instead of continuous analog radio waves?",
      choices: [
        "Analog radio waves cannot propagate through the vacuum of outer space beyond the orbit of Mars",
        "Weak, noisy digital pulses still decode cleanly into exact 0s and 1s with error-checking codes across vast space",
        "Digital radio waves bypass the speed-of-light limit and deliver deep-space images to Earth instantaneously",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each encoding or transmission characteristic into Digitized signal property or Analog signal property.",
      pairs: [
        ["Represents sound or images as discrete sequences of binary 0s and 1s", "Digitized signal property"],
        ["Varies smoothly across infinite in-between voltage or groove levels", "Analog signal property"],
        ["Allows exact error-free cloning across thousands of copies and repeaters", "Digitized signal property"],
        ["Accumulates hiss, static, or fuzz permanently with each copied generation", "Analog signal property"],
      ],
    },
    check: {
      prompt:
        "A student makes five photocopy-of-a-photocopy duplicates of a printed photo (analog copying) and notices the fifth copy turns blurry and speckled. Meanwhile, copying a digital PNG image file five times across USB drives leaves the fifth file pixel-for-pixel identical. What explains this difference?",
      choices: [
        "Digital files copy exact binary bit values below noise thresholds, while analog photocopies accumulate specks each pass",
        "USB flash drives contain internal camera software that automatically sharpens blurry artistic edges during each file transfer",
        "Digital PNG image files store only text titles and contain zero numerical data about color brightness or pixel location",
      ],
      correct: 0,
    },
    reteach:
      "Compare writing a message on a chalkboard with two methods. Analog is like tracing a wavy pencil line by hand five times in a row—every tiny hand wobble gets traced into the next copy until the curve loses its original shape. Digital is like reading out a list of binary switches ('ON, OFF, ON, ON')—even if someone scribbles a slightly messy 'ON' with smudges around it, you still know it means 'ON' and write a crisp fresh 'ON' on the next board. Wide spacing between 0 and 1 plus error-checking bits lets digital signals shrug off real-world noise!",
    transfer: {
      setting: "hospital patient-monitor telemetry",
      prompt:
        "A hospital upgrades heart-rate wireless monitors from older analog FM radio links (which picked up elevator motor static as fake heart-beat spikes) to encrypted digital packet monitors. Which technical justification backs this safety upgrade?",
      choices: [
        "Digital wireless telemetry eliminates electromagnetic radio waves altogether inside steel-framed hospital hallways",
        "Continuous analog FM radio waves are physically incapable of encoding any repeating pattern such as a heartbeat",
        "Digitized packets strip mild motor static via binary thresholds and reject corrupted packets using check bits",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An audio engineer compares a 40-year-old analog cassette tape copy with a digital FLAC file of the same concert stored on redundant drives, noting the tape gained hiss and warble while the digital bits matched their checksums identically. Which claim is best supported by technical evidence?",
      choices: [
        "Analog cassettes are more reliable than digital files because continuous magnetic particles never degrade",
        "Digitized signals store and transmit information more reliably than analog signals because discrete binary states resist minor noise and support exact error verification",
        "Digital signals are completely immune to severe physical destruction even if a storage drive is melted",
      ],
      correct: 1,
      rubric: {
        what: "Integrate qualitative scientific and technical evidence to argue why digitized signals encode and transmit information more reliably than analog signals",
        notYet: "Claims digital waves experience zero physical noise or travel faster than light, or confuses analog continuity with digital reliability.",
        partly: "States that digital signals resist noise better than analog, needing a cue to explain discrete thresholds, clean regeneration, or error checking.",
        yes: "Clearly explains how discrete binary levels, threshold decoding, clean regeneration, and error checking make digitized signals more reliable than analog.",
      },
    },
  },

  // =========================================================================
  // GRADE 7 SCIENCE (5 skills)
  // =========================================================================

  "aivo.science.7.argue-with-counterargument": {
    materials: "CER-plus-rebuttal graphic organizers, dual-evidence highlight strips, and peer-critique cards",
    stimulus:
      "Oakridge Middle School Athletic Field Runoff Study\nClaim Under Review: Replacing the compacted clay lot with permeable paver blocks will better protect Bear Creek.\nEvidence 1 (Stormwater Flow): Permeable pavers infiltrated 78% of a 5 cm storm, cutting peak runoff into Bear Creek from 420 L/min to 95 L/min.\nEvidence 2 (Water Quality): Suspended sediment entering Bear Creek fell from 185 mg/L to 34 mg/L across six autumn storms.\nCounterargument Raised by Facilities Manager: 'Permeable pavers cost $28,000 more upfront than asphalt and require annual vacuum sweeping so sand does not clog the joints.'\nMaintenance Life-Cycle Data: Over 10 years, avoided storm-drain flood repairs save $41,000, and annual sweeping takes 4 hours ($600/yr).",
    teach:
      "A persuasive Grade 7 scientific argument does more than list one favorable fact—it builds a multi-evidence case AND answers the strongest counterargument honestly. Start with a clear claim, then pair at least two independent lines of empirical evidence (for instance, BOTH peak runoff reduction from 420 to 95 L/min AND sediment reduction from 185 to 34 mg/L). Next, state the opposing concern fairly without distorting it—such as higher upfront price and joint clogging—and rebut it using data rather than insults or dismissal (showing $41,000 in avoided flood repairs outweighs the $28,000 upfront cost and $6,000 ten-year sweeping budget).",
    guided: {
      prompt:
        "Using the Oakridge Middle School Athletic Field Runoff Study, which written argument combines two distinct pieces of evidence AND directly answers the facilities manager's counterargument?",
      choices: [
        "Pavers cut runoff (420 to 95 L/min) and sediment (185 to 34 mg/L); though upfront cost is $28,000 higher plus $600/yr sweeping, $41,000 saved in flood repairs pays back over 10 years",
        "Permeable pavers look cleaner than dark asphalt in school photos, and facilities staff who question upfront installation budgets simply care more about pavement than creek wildlife",
        "Permeable pavers lowered peak storm runoff to 95 L/min during autumn storms, which automatically eliminates all joint clogging and removes every dollar of upkeep over ten years",
      ],
      correct: 0,
      hint: "Check that the paragraph cites BOTH stormwater flow and sediment numbers AND responds to cost/sweeping with 10-year data.",
    },
    practice: {
      prompt:
        "A town debates installing motion-dimming LED streetlights along a riverfront trail. Data show LEDs cut energy use 58% and reduce moth deaths near the stream by 64%. A resident argues that dimmed streets could make evening cyclists harder to spot. Which rebuttal addresses that counterargument effectively with evidence?",
      choices: [
        "Set aside cyclist visibility complaints right away because cutting town energy bills 58% outweighs every concern about evening bike traffic",
        "Address cyclist safety directly: motion sensors restore 100% brightness 40 m ahead of bikes while keeping 58% energy savings and 64% fewer moth deaths",
        "Point out that few residents ride bicycles after dusk and repeat the 58% electricity savings statistic without mentioning sensor brightness",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each excerpt from a middle-school lab argument to the structural component it fulfills.",
      pairs: [
        ["Adding crushed oyster shells raised stream pH from 5.6 to 6.8 across four weekly samples", "Empirical Evidence 1"],
        ["Mayfly nymph density simultaneously climbed from 9 to 31 per square meter downstream", "Empirical Evidence 2"],
        ["Some critics note oyster shells dissolve gradually and must be replenished every two years", "Fair statement of counterargument"],
        ["Even factoring in biennial restocking at $400, shell buffers cost one-fifth as much as mechanical dosing tanks", "Data-backed rebuttal"],
      ],
    },
    check: {
      prompt:
        "Why does addressing a real counterargument with data make a scientific argument STRONGER rather than weaker?",
      choices: [
        "Mentioning an opposing concern automatically doubles the sample size of the original lab experiment",
        "Scientific essays require every author to switch sides halfway through the conclusion",
        "Showing you tested and answered the toughest competing objection proves your conclusion holds up under critical scrutiny",
      ],
      correct: 2,
    },
    reteach:
      "Build every Grade 7 argument with a four-brick checklist: Brick 1 = Clear Claim. Brick 2 = First Empirical Evidence (specific measurement). Brick 3 = Second Independent Evidence (a second measurement or variable). Brick 4 = Counterargument + Rebuttal ('Although critics point out X, data Y show...'). Watch out for two common traps: repeating the same measurement twice instead of giving two distinct facts, or mocking a critic's concern instead of answering it with evidence.",
    transfer: {
      setting: "district solar-canopy board hearing",
      prompt:
        "Students propose shading the school parking lot with solar canopies: Data 1 shows panels supply 42% of school electricity; Data 2 shows shaded asphalt stays 14 C cooler in August. Critics worry winter snow could block panels. Which statement completes a strong multi-evidence argument?",
      choices: [
        "Canopies supply 42% of power and cool August lots 14 C; though winter snow blocks panels briefly, tilted glass sheds snow in 1–2 days and annual totals include winter",
        "Solar canopies cool August asphalt by 14 C every afternoon, which proves residents worried about winter snowfall misunderstand how modern school parking lots operate",
        "Because heavy winter snow slides off before ever landing on angled solar panels, canopies will supply 100% of winter heating power without any seasonal dip",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A science club advocates replacing single-use plastic lab pipettes with reusable glass pipettes. Evidence A: cuts plastic waste by 1,800 pipettes/semester. Evidence B: lowers 3-year supply cost from $640 to $210. Counterargument: glass pipettes can break and need washing. Which written argument fulfills every Grade 7 criterion?",
      choices: [
        "Glass pipettes eliminate 1,800 plastic units each semester, and teachers worrying about glass breakage or washing are simply exaggerating ordinary lab cleanup routines",
        "Glass cuts 1,800 plastic pipettes/semester and saves $430 over 3 years; though glass needs washing and care, sturdy borosilicate tips and 5-minute rack rinses keep breakage under 2%",
        "Reusable glass pipettes are completely shatterproof and require zero rinsing between chemistry trials, which alone explains why the lab saves $430 over three years",
      ],
      correct: 1,
      rubric: {
        what: "Construct a scientific argument combining at least two independent pieces of empirical evidence with a fair, data-backed response to a counterargument",
        notYet: "Cites fewer than two distinct pieces of evidence or ignores/dismisses the counterargument without reasoning.",
        partly: "Provides two evidence statements accurately, needing a cue to acknowledge the opposing viewpoint fairly and rebut it using data.",
        yes: "Integrates a clear claim, two independent empirical evidence points, a fair counterargument, and an evidence-backed rebuttal.",
      },
    },
  },

  "aivo.science.7.justify-trials-and-controls": {
    materials: "experimental-design blueprint sheets, random-error spread cards, and trial-count decision charts",
    stimulus:
      "Pendulum & Seed-Germination Trial-Spread Pilot Log\nPilot A (Steel Pendulum Period, Digital Photogate): 3 test runs at 50 cm length gave 1.42 s, 1.42 s, 1.43 s (Range = 0.01 s — very low variability).\nPilot B (Parachute Drop Time from 3 m Balcony, Handheld Stopwatch): 3 test runs gave 2.1 s, 3.0 s, 2.5 s (Range = 0.9 s — high variability from drafts and reaction timing).\nPilot C (Radish Seed Sprout Percentage in Salty Soil): Individual seeds vary biologically; testing only 2 seeds per cup can only yield 0%, 50%, or 100%, whereas 20 seeds per cup across 3 replicate trays (60 seeds) captures true germination rates reliably.",
    teach:
      "Designing a trustworthy middle-school investigation requires two deliberate choices: locking down controlled variables and justifying how many trials you run. Controlled variables are every factor besides your independent variable that could skew measurements—such as drop height, parachute mass, or room temperature. Trial count is never a random guess like 'always do three.' Look at the Pilot Log: when a digital photogate shows tiny 0.01 s spread, 3–5 trials give a razor-sharp mean; when air drafts and handheld timing cause a 0.9 s spread—or biological traits vary from seed to seed—you need more trials (such as 8–10 drops or 30+ seeds) so random outliers do not distort your average.",
    guided: {
      prompt:
        "Compare Pilot A and Pilot B in the Trial-Spread Pilot Log. Why does Pilot B require significantly more repeated trials per parachute design than Pilot A requires per pendulum length?",
      choices: [
        "Pendulums obey physics laws whereas parachutes never respond to air resistance or gravity",
        "Running fewer trials in Pilot B would save battery power on the handheld digital stopwatch",
        "Pilot B shows a wide 0.9 s random spread from drafts and timing variation, so extra trials are needed to spot outliers and obtain a reliable mean",
      ],
      correct: 2,
      hint: "Compare the measurement range (0.01 s vs. 0.9 s) in Pilot A and Pilot B and think about how spread affects an average.",
    },
    practice: {
      prompt:
        "A student tests how blade pitch angle (15, 30, 45 degrees) affects model wind-turbine voltage output. Which plan controls confounding variables properly AND justifies an appropriate trial count?",
      choices: [
        "Fix fan distance, speed, blade length, and hub; run 5 trials per angle so +/- 0.15 V turbulence flicker averages cleanly",
        "Adjust fan speed and blade length together with each pitch angle, and run 1 reading per angle to keep tables compact",
        "Run 200 trials on the 15-degree blade indoors while testing 30-degree and 45-degree blades outdoors in shifting gusts",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each experimental-design choice to the scientific reason that justifies it.",
      pairs: [
        ["Keeping water volume, stirring rate, and beaker shape identical while testing water temperature", "Isolates the independent variable by controlling confounders"],
        ["Using 30 bean seeds per soil treatment instead of 2 seeds per treatment", "Reduces biological sampling noise among individual living organisms"],
        ["Increasing cart drops from 3 trials to 7 trials after early runs varied by +/- 18 cm", "Compensates for high trial-to-trial variability to stabilize the mean"],
        ["Including an untreated plain-water group alongside three fertilizer concentrations", "Establishes a baseline control group for valid comparison"],
      ],
    },
    check: {
      prompt:
        "During a friction test pulling a shoe across tile with a spring scale, a lab pair records Trial 1 = 3.2 N and Trial 2 = 4.9 N. Their partner says, 'Two trials are plenty—let's average 4.05 N and move on.' What is the strongest scientific objection?",
      choices: [
        "Averaging two numbers is mathematically impossible whenever values contain decimal places",
        "With a 1.7 N gap between just two readings, you cannot tell which value is a snag outlier or estimate the true average without running additional trials",
        "Spring scales should always be read only once because repeated pulls alter Earth's gravity",
      ],
      correct: 1,
    },
    reteach:
      "When planning an investigation, answer two audit questions before touching lab gear: (1) Control Check—what 3–4 factors could secretly push my measurement up or down if I let them drift? Lock every single one constant! (2) Trial-Count Justification—how noisy is my measurement? Low-noise digital sensors need fewer trials (3–5); noisy mechanical drops, human reaction timing, or living organisms need more trials (8–10 runs or 20–30 organisms per group) so one lucky or unlucky outlier never hijacks your conclusion.",
    transfer: {
      setting: "water-filter durability testing",
      prompt:
        "An engineering team tests whether sand depth (5 cm, 10 cm, 15 cm) improves muddy-water clarity measured in NTU. Pilot pours through 10 cm sand gave 24 NTU, 26 NTU, and 38 NTU when mud settled unevenly in the pitcher. Which investigation plan is strongest?",
      choices: [
        "Pour only one trial per sand depth without stirring the mud pitcher so every column filters water before sediment settles",
        "Change both filter cup width and sand depth together while running two trials per depth to save laboratory testing time",
        "Stir the mud stock identically, fix cup width and 250 mL volume, and run 6 trials per depth to average settling noise",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You must design a lab testing how rubber-band launch stretch (4 cm, 8 cm, 12 cm) changes foam-glider flight distance in a gym. Early test flights at 8 cm varied by +/- 0.8 m from tiny launch-angle wobbles. Which plan states proper controls AND scientifically justifies its trial count?",
      choices: [
        "Use one glider, a fixed wooden launch rail at 20 degrees, and a closed-door gym to control confounders; run 8 trials per stretch length so +/- 0.8 m launch-wobble noise averages reliably and stray crashes can be identified",
        "Swap gliders between stretch lengths to make testing exciting, and run 2 trials per stretch because 2 flights always match perfectly",
        "Run 3 trials outdoors on a breezy track while letting different teammates launch by hand at whatever angle feels comfortable",
      ],
      correct: 0,
      rubric: {
        what: "Design a controlled investigation specifying constant variables, an explicit trial count, and a statistical/variability justification for that count",
        notYet: "Leaves key confounding variables uncontrolled or selects an arbitrary trial count with no link to measurement variability.",
        partly: "Lists strong controlled variables or states a sensible trial count, needing one cue to justify the trial number using spread, noise, or outlier detection.",
        yes: "Controls relevant confounding variables systematically, specifies a clear trial count, and justifies it using measurement spread, biological/mechanical noise, or outlier control.",
      },
    },
  },

  "aivo.science.7.test-model-limits": {
    materials: "model-prediction vs. new-data residual sheets, phase-diagram cards, and system-boundary checklists",
    stimulus:
      "Simple Linear Cooling Model Test (Hot Tea in 22 C Room)\nStudent Model: 'Tea loses 4.0 C every minute: T(t) = 90 - 4t.'\nNew Unseen Lab Data Collected Over 25 Minutes:\n  t = 0 min: Model = 90 C | Measured = 90 C (Error 0 C)\n  t = 3 min: Model = 78 C | Measured = 79 C (Error -1 C)\n  t = 6 min: Model = 66 C | Measured = 70 C (Error -4 C)\n  t = 15 min: Model = 30 C | Measured = 51 C (Error -21 C)\n  t = 25 min: Model = -10 C | Measured = 38 C (Error -48 C — impossible below 22 C room temp!)",
    teach:
      "Every scientific model simplifies reality by making assumptions—and knowing where a model breaks down is just as important as knowing where it works. Testing a model means pitting its predictions against brand-new measurements it has never seen. Look at the Simple Linear Cooling Model: for the first 3–5 minutes, subtracting 4 C per minute matches the real mug within about 1–2 C. By 15 and 25 minutes, however, the linear model fails badly—even predicting tea will freeze at -10 C inside a warm 22 C room! Why did it break? Because real cooling slows down as the temperature gap between tea and room air shrinks, asymptotically approaching 22 C.",
    guided: {
      prompt:
        "Examine the Simple Linear Cooling Model Test table. Which statement accurately maps both where the student's model succeeds AND where it breaks down against the new measurements?",
      choices: [
        "The model is useless at every single minute because any 1 C difference proves cooling cannot be modeled mathematically",
        "The model predicts tea temperature well during the first ~3–5 minutes (within ~1–2 C), but breaks down at longer times because real cooling slows and cannot drop below the 22 C room temperature",
        "The model becomes far more accurate at 25 minutes because predicting -10 C proves evaporation froze the ceramic mug",
      ],
      correct: 1,
      hint: "Compare the Model and Measured columns at t = 0–3 min versus t = 15–25 min, and note the 22 C room temperature.",
    },
    practice: {
      prompt:
        "A wooden ball-and-stick model of a water molecule (H2O) accurately shows the 2:1 hydrogen-to-oxygen ratio and bent ~104.5-degree shape. When tested against new data showing ice floats on liquid water and dissolves table salt via partial electric charges, where does the wooden ball-and-stick model break down?",
      choices: [
        "It wrongly shows each water molecule holding three hydrogen atoms bonded tightly around two oxygen atoms",
        "It breaks down because wooden dowels and drilled spheres cannot depict the bent angle of a water molecule",
        "It omits partial charges, intermolecular hydrogen bonds, and thermal motion needed to explain dissolving and ice density",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each classic middle-school scientific model to the boundary or regime where it breaks down.",
      pairs: [
        ["Linear spring equation (Stretch = k x Force) tested with a 200 N boulder", "Breaks once metal coils permanently bend past their elastic limit"],
        ["Exponential bacterial doubling model (N doubles every 20 min) run for 10 days", "Breaks once nutrients run out and toxic waste caps population growth"],
        ["Flat local street-map grid used to plan a transpacific flight path", "Breaks at planetary scale where Earth's spherical curvature changes shortest routes"],
        ["Frictionless ramp equation predicting sled speed down wet grassy hillside", "Breaks when grass drag and air resistance siphon mechanical energy to heat"],
      ],
    },
    check: {
      prompt:
        "An ecologist's simple model predicts algae biomass increases by +15 mg/L for every +1 mg/L of added phosphorus. New pond tests match closely from 0 to 4 mg/L phosphorus, yet at 6, 8, and 10 mg/L phosphorus, algae biomass plateaus flat at 60 mg/L. What model limit did the new data uncover?",
      choices: [
        "The linear model holds below 4 mg/L phosphorus, then breaks down above that threshold where another resource—such as sunlight or nitrogen—becomes limiting",
        "The new pond measurements must be discarded because linear models never reach ceilings in nature",
        "Phosphorus turns toxic to all pond algae the exact moment concentration crosses 4.1 mg/L",
      ],
      correct: 0,
    },
    reteach:
      "When evaluating ANY model against fresh data, run a two-part diagnostic: (1) Valid Zone—in which range of inputs do model predictions stay close to measured data? (2) Breakdown Zone—where do residuals (Model minus Measured) grow large or violate a physical law, like tea cooling below room temperature or bacteria outgrowing Earth's mass? Naming the broken hidden assumption—constant cooling rate, unlimited food, zero friction—tells scientists exactly how to build a stronger Version 2 model.",
    transfer: {
      setting: "city bike-share demand model",
      prompt:
        "A student builds a weather model predicting daily bike-share rentals rise by +40 rides for every +1 C increase in daytime temperature. Tested against unseen July data, the model predicts well from 8 C to 26 C, then wildly overpredicts during a 39 C heat wave when rentals actually plunged 50%. What should the report conclude?",
      choices: [
        "Daytime temperature has zero measurable relationship with outdoor city cycling demand during any season of the year",
        "The linear model works well from 8–26 C but breaks down in extreme heat (>30 C), where discomfort reverses ridership",
        "Bike-share docking computers miscounted July riders because valid linear trends always keep rising indefinitely",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A physics app models falling objects using pure free fall (Distance = 4.9 t^2, assuming zero air drag). Unseen drop data from a 45 m tower show a dense bowling ball lands in 3.04 s (model predicts 3.03 s), while an open coffee filter lands in 16.8 s (model predicts 3.03 s). Which evaluation maps the model's strengths and limits accurately?",
      choices: [
        "The free-fall model breaks down for both dense balls and coffee filters because 3.04 s differs from 3.03 s",
        "The coffee filter proves gravity pulls with one-fifth normal strength on lightweight paper objects",
        "The model predicts compact, dense objects accurately over 45 m where air drag is tiny, but breaks down sharply for wide, low-mass objects where air resistance balances gravity",
      ],
      correct: 2,
      rubric: {
        what: "Test a scientific model against unseen data to distinguish regimes it predicts well from conditions where its simplifying assumptions break down",
        notYet: "Declares a model either completely perfect or totally worthless without identifying specific data regimes and broken assumptions.",
        partly: "Spots where predictions mismatch unseen data, needing a cue to state both the valid prediction range and the underlying assumption that broke.",
        yes: "Uses unseen quantitative measurements to map both where the model succeeds and where its assumptions fail, explaining the physical cause of the breakdown.",
      },
    },
  },

  "ngss.ms-ls2-4.g7": {
    materials: "multi-trophic population logs, abiotic-disturbance case cards, and trophic-cascade arrow boards",
    stimulus:
      "Clearwater River Dam-Removal & Mussel Survey (Years 1–6)\nYears 1–2 (Lowhead Dam Intact): Water Temp 24 C (warm stagnant pool) | Migrating Shad 0/km | Native Freshwater Mussels 12/m2 | Invasive Carp 48/km.\nYear 3: Old concrete dam removed; river returns to cool flowing riffles.\nYears 4–6 (Free-Flowing River): Water Temp 17 C (cool oxygenated riffles) | Migrating Shad 320/km | Native Freshwater Mussels 64/m2 (mussel larvae ride shad gills!) | Invasive Carp 11/km.",
    teach:
      "An ecosystem is an interconnected web of physical (abiotic) components—such as water flow, temperature, pH, sunlight, and sediment—and biological (biotic) components, including producers, consumers, decomposers, and invasive species. Changing even a single physical or biological component ripples across multiple populations. In the Clearwater River survey, removing one physical barrier (the dam) dropped water temperature from 24 C to 17 C and restored fish migration; returning shad then carried native mussel larvae upstream, boosting mussel density more than fivefold while cool fast-flowing riffles shrank stagnant-water carp populations.",
    guided: {
      prompt:
        "Use the Clearwater River Dam-Removal & Mussel Survey. Which empirical argument best shows how changing a physical component rippled through biological populations?",
      choices: [
        "Removing the dam cooled water (24 to 17 C) and reopened passage, lifting shad (0 to 320/km) and mussels (12 to 64/m2) while cutting carp",
        "Removing the concrete dam shifted nonliving water temperature slightly while leaving migrating shad, mussels, and carp unchanged",
        "Native mussel counts rose from 12 to 64/m2 strictly because mussels started digesting crushed concrete washed from the old dam",
      ],
      correct: 0,
      hint: "Link the physical change (dam removal and temperature/flow shift) to the numerical population shifts in shad, mussels, and carp.",
    },
    practice: {
      prompt:
        "On an Alaskan rocky reef, disease wipes out 85% of predatory sea stars (a biological change). Within two years, sea-urchin populations triple and kelp forest cover plunges by 70%, reducing shelter for juvenile rockfish. Which ecosystem-disruption argument fits this empirical pattern?",
      choices: [
        "Removing a top predator only affects that single predator species and never changes plant abundance",
        "Kelp forests collapsed strictly because sea stars used to fertilize kelp blades directly with sunlight",
        "Losing predatory sea stars triggered a trophic cascade—unchecked urchins overgrazed kelp beds, shrinking habitat for rockfish",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each ecosystem disturbance into Physical (abiotic) component change or Biological (biotic) component change.",
      pairs: [
        ["Acid rain lowers mountain lake pH from 6.8 to 4.9, reducing trout egg hatching", "Physical (abiotic) component change"],
        ["Introducing zebra mussels filters out lake plankton, starving native baitfish", "Biological (biotic) component change"],
        ["Extended heatwave warms coral reef waters by +2.5 C, triggering coral bleaching", "Physical (abiotic) component change"],
        ["Bark-beetle outbreak kills 60% of lodgepole pines, opening sunny gaps for shrubs", "Biological (biotic) component change"],
      ],
    },
    check: {
      prompt:
        "A student claims that after a severe wildfire clears mature pines from a hillside, EVERY animal population in the forest must decline for decades. Which ecological evidence challenges that overgeneralization?",
      choices: [
        "Severe forest wildfires never alter soil mineral nutrients, ground-level sunlight, or canopy cover across a slope",
        "Although canopy birds drop, sunlit ash-rich soil boosts grasses and wildflowers, growing deer, beetle, and woodpecker counts",
        "Burned pine trees regenerate back to full 30-meter canopy height within two weeks of any summer mountain wildfire",
      ],
      correct: 1,
    },
    reteach:
      "When arguing how an ecosystem disruption affects populations, trace the chain step by step: Disturbance (Physical or Biological?) -> Direct Population Effect -> Indirect Ripple Effect. Remember two key middle-school insights: (1) Changing an abiotic condition like temperature, salinity, or a river barrier changes which species thrive; (2) A disruption rarely affects every species identically—winners and losers emerge (just as dam removal boosted native shad and mussels while shrinking stagnant-water carp). Cite before-and-after population numbers at every link!",
    transfer: {
      setting: "estuary salt-marsh monitoring report",
      prompt:
        "Dredging a deep shipping channel lets extra ocean saltwater surge 12 km upstream into a freshwater tidal marsh (salinity rises from 0.5 ppt to 9.0 ppt). Freshwater cattails die back 75%, marsh-wren nests drop 60%, and salt-tolerant cordgrass expands 300%. Which argument best captures the evidence?",
      choices: [
        "Raising physical water salinity shifted plant dominance from cattails to cordgrass, cutting wren nesting habitat by 60% while favoring salt-tolerant species",
        "Dredging proved that aquatic plant populations are unaffected by changes in dissolved salt levels",
        "Marsh wrens declined by 60% purely because cordgrass produces toxic salt crystals that repel birds",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After wolves (apex predators) were reintroduced to a valley (biological change), elk counts dropped from 18,000 to 6,000 and avoided riverbanks; willow height grew from 0.4 m to 2.8 m, beaver colonies rose from 1 to 12, and shaded trout streams cooled by 2 C. Which evidence-based argument best explains this dataset?",
      choices: [
        "Wolves directly planted willow saplings and constructed eleven new beaver dams along the stream",
        "Reintroducing wolves changed only elk numbers without affecting plants, beavers, or physical stream temperature",
        "Restoring one biological component (wolves) lowered elk browsing, allowing willows to recover, which supported 12 beaver colonies and even cooled physical stream temperature",
      ],
      correct: 2,
      rubric: {
        what: "Argue from empirical before-and-after data that physical or biological changes in an ecosystem ripple across multiple populations",
        notYet: "Claims an ecosystem change impacts only one species or argues without citing empirical population data.",
        partly: "Connects a disturbance to one population shift with data, needing a cue to trace indirect ripples across other trophic levels or abiotic links.",
        yes: "Constructs an empirical argument citing quantitative data to trace both direct and indirect population effects of physical or biological ecosystem shifts.",
      },
    },
  },

  "ngss.ms-ps2-2.g7": {
    materials: "low-friction dynamic carts, calibrated hanging masses, dual force probes, and motion-graph boards",
    stimulus:
      "Dynamics Track Net-Force & Mass Pilot Table (Friction Controlled at 1.0 N Left)\nRun 1: Cart Mass 1.0 kg | Applied Pull 5.0 N Right | Net Force = 4.0 N Right | Measured Acceleration = 4.0 m/s^2\nRun 2: Cart Mass 1.0 kg | Applied Pull 9.0 N Right | Net Force = 8.0 N Right | Measured Acceleration = 8.0 m/s^2\nRun 3: Cart Mass 2.0 kg | Applied Pull 9.0 N Right | Net Force = 8.0 N Right | Measured Acceleration = 4.0 m/s^2\nRun 4: Cart Mass 2.0 kg | Applied Pull 1.0 N Right | Net Force = 0.0 N (Balanced) | Measured Acceleration = 0.0 m/s^2 (Constant Velocity)",
    teach:
      "An object's change in motion (acceleration—speeding up, slowing down, or turning) is determined by two quantities: the SUM of all forces acting on the object (net force) and the object's mass. When opposing forces balance to 0 N net force (Run 4), a resting cart stays at rest and a moving cart glides at constant velocity. When net force is nonzero, acceleration increases directly with net force (doubling net force from 4.0 N to 8.0 N doubles acceleration from 4.0 to 8.0 m/s^2) and decreases inversely with mass (doubling mass from 1.0 kg to 2.0 kg under the same 8.0 N net force cuts acceleration in half to 4.0 m/s^2). Planning a valid investigation means varying net force in Part A while locking mass constant, then varying mass in Part B while locking net force constant.",
    guided: {
      prompt:
        "Inspect Runs 1–4 in the Dynamics Track Net-Force & Mass Pilot Table. Which pair of runs isolates ONLY the effect of object mass on acceleration, and what pattern do those runs show?",
      choices: [
        "Runs 1 and 2 isolate mass because both used 1.0 kg carts under different net forces",
        "Runs 2 and 3 isolate mass because net force stayed fixed at 8.0 N right while doubling mass from 1.0 kg to 2.0 kg halved acceleration from 8.0 to 4.0 m/s^2",
        "Runs 3 and 4 isolate mass because both carts accelerated at 4.0 m/s^2 regardless of applied pull",
      ],
      correct: 1,
      hint: "Find two runs where Net Force is identical (8.0 N) and only Cart Mass changes.",
    },
    practice: {
      prompt:
        "A student wants to plan an investigation testing how BOTH net force and mass affect a lab cart's change in motion. Which experimental design separates both variables cleanly?",
      choices: [
        "Part 1: Fix cart mass at 1.5 kg across three net forces (3, 6, 9 N). Part 2: Fix net force at 6 N across three masses (1, 2, 3 kg) on one track",
        "Bolt iron bricks onto the cart at the exact same moment you triple the hanging weight, switching between smooth tile and carpet",
        "Push three carts by hand without recording pushing force or track friction, then estimate each run's speed visually by eye",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each force-and-mass situation to its resulting net force and change in motion.",
      pairs: [
        ["12 N east and 4 N west act on a 2 kg cart", "Net force 8 N east; accelerates east at 4 m/s^2"],
        ["6 N north and 6 N south act on a glider already sliding at 3 m/s north", "Net force 0 N; continues moving at steady 3 m/s north"],
        ["Net force 12 N acts on a 6 kg crate instead of a 3 kg crate", "Half the acceleration (2 m/s^2 instead of 4 m/s^2)"],
        ["Net force triples from 4 N to 12 N on a fixed 2 kg puck", "Acceleration triples from 2 m/s^2 to 6 m/s^2"],
      ],
    },
    check: {
      prompt:
        "A hockey puck glides across smooth ice at a steady 5.0 m/s east with negligible friction. A classmate insists a steady forward force MUST still be pushing the puck east to keep it moving. How does your investigation data (Run 4) refute that claim?",
      choices: [
        "Sliding objects on ice halt the exact millisecond any forward pushing force drops to zero along the rink",
        "Run 4 proves balanced forces (0 N net) give 0.0 m/s^2 acceleration, so a moving object cruises at steady velocity",
        "Frozen ice crystals exert an invisible magnetic pull east that automatically replaces the hockey stick's force",
      ],
      correct: 1,
    },
    reteach:
      "Always draw a quick arrow sum BEFORE predicting motion! Add forces pointing the same way and subtract forces pointing opposite ways to find the NET force—and define your reference direction (like east = positive). If Net Force = 0 N, motion does NOT change (stays stopped or cruises at constant speed). If Net Force is not zero, use a = Net Force / Mass: larger net force boosts acceleration, while larger mass resists acceleration! In any lab plan, test net force first (mass locked), then test mass second (net force locked).",
    transfer: {
      setting: "freight-elevator cable engineering check",
      prompt:
        "An elevator motor lifts an empty 600 kg cab upward with a net upward force of 900 N (acceleration = 1.5 m/s^2). When cargo raises total mass to 1,200 kg, how must the net upward force change if engineers want to keep the exact same 1.5 m/s^2 upward acceleration?",
      choices: [
        "Cut net upward force in half to 450 N because heavier cabs resist gravity automatically",
        "Keep net upward force at 900 N because acceleration depends only on motor speed, not mass",
        "Double the net upward force to 1,800 N so Net Force / Mass stays 1,800 / 1,200 = 1.5 m/s^2",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A lab team plans to measure how a 3.0 kg sled accelerates when pulled 15.0 N east against 6.0 N west of track drag, then repeats the test after bolting a 3.0 kg steel block onto the sled (keeping net force at 9.0 N east). Which planned prediction and variable control is accurate?",
      choices: [
        "Net force is 21.0 N east (15 + 6), so both sleds accelerate at 7.0 m/s^2 regardless of the extra 3.0 kg steel block",
        "With 9.0 N east net force, the 3.0 kg sled accelerates at 3.0 m/s^2 and the 6.0 kg sled accelerates at 6.0 m/s^2 because extra mass boosts speed",
        "Using the track as a fixed frame with constant 9.0 N east net force (15.0 - 6.0), the 3.0 kg sled accelerates at 3.0 m/s^2 while doubling mass to 6.0 kg halves acceleration to 1.5 m/s^2",
      ],
      correct: 2,
      rubric: {
        what: "Plan controlled investigations and compute motion changes from net force (vector sum of forces) and object mass",
        notYet: "Adds opposing forces instead of subtracting, claims constant motion requires unbalanced net force, or varies force and mass together.",
        partly: "Finds net force or predicts mass effect accurately, needing one cue to keep the second variable controlled in a two-part lab plan.",
        yes: "Plans clean two-part controlled tests isolating net force and mass, correctly computing net force and inverse mass scaling (a = F_net / m).",
      },
    },
  },

  // =========================================================================
  // GRADE 8 SCIENCE (5 skills)
  // =========================================================================

  "aivo.science.8.evaluate-published-claims": {
    materials: "science-news critique rubrics, study-design evaluation cards, and bias-detection checklists",
    stimulus:
      "Three Published Articles Claiming 'Blue-Light Glasses Boost Teen Sleep'\nArticle A (Influencer Blog, Sponsored by Eyewear Brand): '12 volunteers wore our tinted lenses for 3 nights and reported feeling rested! No comparison group tested.'\nArticle B (University Pilot Study): '80 teens split randomly into two groups for 2 weeks; Group 1 wore blue-blocking lenses and turned off phones at 9 PM, while Group 2 wore no glasses and kept phones until midnight. Group 1 slept 45 min longer.'\nArticle C (Independent Multi-Site Trial): '360 teens across 4 schools randomly assigned to either blue-blocking lenses or identical-looking clear placebo lenses (blinded); all kept the same 10 PM screen routine for 4 weeks. Replicated at 3 separate labs -> Mean sleep gain was 11 minutes (p < 0.05).'",
    teach:
      "Headlines love bold scientific claims, yet middle-school scientists judge a claim's strength by auditing the study behind it using four rigorous checks: (1) Sample Size—larger, representative samples (360 vs. 12) reduce fluke results; (2) Control Group & Blinding—comparing against an identical placebo group isolates the treatment's real effect; (3) Confounding Variables—if two things changed at once (like glasses AND earlier 9 PM phone shutoff in Article B), you cannot credit the glasses alone; and (4) Independent Replication & Funding Bias—results repeated by separate labs without financial conflicts carry far stronger weight than one sponsor-funded post.",
    guided: {
      prompt:
        "Compare Articles A, B, and C in the Blue-Light Glasses brief. Which study provides the strongest scientific evidence, and why?",
      choices: [
        "Article A, because 12 enthusiastic volunteers sponsored by the manufacturer immediately reported feeling rested",
        "Article C, because it used a large sample (360 teens), a blinded placebo control, held screen curfew constant, and was replicated independently at 3 labs",
        "Article B, because a 45-minute gain is bigger than 11 minutes, proving earlier phone shutoff does not confound glasses testing",
      ],
      correct: 1,
      hint: "Audit sample size, control group, confounders, and independent replication across Articles A, B, and C.",
    },
    practice: {
      prompt:
        "Look closely at Article B (80 teens). Why can't a critical reader conclude from Article B that blue-blocking glasses caused the 45-minute sleep gain?",
      choices: [
        "Earlier 9 PM phone shutoff confounded the lenses, so extra sleep could stem from screen curfew rather than glasses",
        "Testing 80 teenage participants is far too large a sample size to track nightly sleep durations accurately over two weeks",
        "University sleep researchers never measure nightly sleep gains using minutes or randomized comparison groups",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each feature of a published study into Strengthens scientific claim or Weakens scientific claim.",
      pairs: [
        ["Three independent research teams reproduce the same dosage effect across 450 participants", "Strengthens scientific claim"],
        ["Double-blind randomized assignment with an indistinguishable placebo control group", "Strengthens scientific claim"],
        ["Tiny sample of 9 friends recruited from the product company's own marketing list", "Weakens scientific claim"],
        ["Treatment group received both the new sports drink AND extra daily coaching not given to controls", "Weakens scientific claim"],
      ],
    },
    check: {
      prompt:
        "A viral news article declares, 'Eating dark chocolate triples middle-school math scores!' Reading the original study shows N = 14 students, zero control group, no replication, and funding from a candy manufacturer. What is the most accurate scientific evaluation?",
      choices: [
        "The claim is rock-solid because any published study reporting a triple increase must be accurate",
        "The claim is proven false strictly because chocolate contains sugar rather than protein",
        "The evidence is very weak due to tiny sample size, lack of a control group, zero replication, and financial conflict of interest—making the headline unsupported",
      ],
      correct: 2,
    },
    reteach:
      "Run every science headline through the 'S-C-C-R' quality scanner before trusting it! S = Sample size (is N large and diverse, or just 10 volunteers?). C = Controls & Blinding (was there a matched placebo/control group so expectations didn't skew results?). C = Confounders (did ONLY the tested factor vary, or did diet, sleep, or curfew change too?). R = Repeatability & Independence (did independent labs replicate the finding, and who paid for the study?). A dramatic claim with weak S-C-C-R scores deserves skepticism until stronger evidence arrives.",
    transfer: {
      setting: "school wellness committee review",
      prompt:
        "A beverage distributor cites a single study claiming its 'FocusFizz' drink raises reading concentration 40%. Your audit reveals: 18 adult office workers tested on Monday vs. Friday with no plain-water control group, never replicated. What recommendation should you give the committee?",
      choices: [
        "Approve vending machines immediately because a 40% gain exceeds every rival beverage advertisement",
        "Reject the claim as poorly supported due to small non-student sample (18 adults), missing control group, day-of-week confound, and lack of independent replication",
        "Buy the drink only on Fridays because Friday tests always eliminate sample-size weaknesses",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Journal Report 1 tests a new biodegradable mulch on 6 backyard tomato pots with no untreated control plot and claims 'yields double.' Journal Report 2 tests the same mulch across 180 matched field plots at 4 agricultural colleges using randomized untreated controls over 3 seasons and finds a repeatable 14% yield gain. Which evaluation is scientifically sound?",
      choices: [
        "Report 2 is far stronger despite a smaller 14% gain because large plots, randomized controls, and 3-year replication confirm it",
        "Report 1 provides far stronger proof because doubling tomato yield in 6 pots is a much bigger headline gain than 14%",
        "Both published reports carry identical scientific credibility because both appeared in printed agricultural magazines",
      ],
      correct: 0,
      rubric: {
        what: "Evaluate the evidential strength of published claims using sample size, controls/blinding, confounding variables, bias, and replication",
        notYet: "Judges claim strength by headline drama or effect size alone while overlooking tiny samples, missing controls, or confounders.",
        partly: "Flags one flaw such as small sample size or funding bias, needing a cue to inspect controls, confounders, and independent replication together.",
        yes: "Systematically audits sample size, control design, confounders, bias, and repeatability to justify how strongly evidence backs a published claim.",
      },
    },
  },

  "aivo.science.8.question-to-decide": {
    materials: "competing-hypothesis matrix cards, diagnostic-question sorting mats, and evidence-branch diagrams",
    stimulus:
      "Mystery Phenomenon: Maple Leaves Turning Brown Along Pine Street in July\nExplanation 1 (Road-Salt Soil Toxicity): Winter de-icing salt accumulated in roadside soil is burning roots and scorching leaf edges.\nExplanation 2 (Fungal Leaf-Spot Infection): A wind-borne leaf fungus is spreading across Pine Street maples during humid weather.\nCandidate Questions:\n  Q1: 'How old are the maple trees growing along Pine Street?'\n  Q2: 'Do soil chloride levels and leaf sodium concentrations match salt burn, or do microscope swabs reveal fungal spores spreading to salt-free backyard maples?'\n  Q3: 'How many total maple trees line Pine Street compared with oak trees?'",
    teach:
      "Good scientists can brainstorm dozens of questions about a puzzling phenomenon, yet great scientists know how to pick the ONE diagnostic question that decisively separates two rival explanations. A diagnostic question predicts two DIFFERENT, mutually distinguishable outcomes depending on which explanation is right. In the Pine Street mystery, asking tree age (Q1) or tree count (Q3) gives background trivia that fits BOTH salt burn and fungal infection—so neither answer settles the debate. Question Q2 directly splits the two hypotheses: high roadside chloride with healthy salt-free backyard trees points to salt toxicity, whereas microscopic spores infecting salt-free backyard trees points to fungus.",
    guided: {
      prompt:
        "Review the Pine Street Maple Mystery stimulus. Why is Question Q2 superior to Q1 and Q3 for deciding between Explanation 1 (Road Salt) and Explanation 2 (Leaf Fungus)?",
      choices: [
        "Q2 uses more specialized biology and chemistry vocabulary words in its phrasing than either Q1 or Q3",
        "Q1 and Q3 cannot be answered using numbers, whereas Q2 produces exact whole-number tree ages along Pine Street",
        "Q2 yields contrasting predictions—roadside chloride buildup versus spores on salt-free trees—separating both causes",
      ],
      correct: 2,
      hint: "Ask yourself: if I get the answer to Q1, Q2, or Q3, which answer actually rules OUT one of the two explanations?",
    },
    practice: {
      prompt:
        "A classroom battery-powered fan stops spinning. Explanation A: The batteries are dead. Explanation B: The electric motor inside the fan burned out. Which diagnostic question best decides between Explanation A and Explanation B in a single test?",
      choices: [
        "What shade of molded plastic did the appliance factory choose when manufacturing the fan blades?",
        "Does the fan spin normally when we install fresh charged batteries (or test the old cells in a working lamp)?",
        "How many decibels of airflow hum did the fan produce last Tuesday morning before stopping?",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "For the phenomenon 'Amphibian counts dropped sharply in Cedar Marsh,' sort each student question into Decides between Chemical Runoff vs. Invasive Bullfrog Predation or Background question (does not separate the two).",
      pairs: [
        ["Do dead frog tissue samples show lethal pesticide levels while bullfrog stomach contents contain zero native frogs?", "Decides between Chemical Runoff vs. Invasive Bullfrog Predation"],
        ["Do fenced marsh enclosures that block bullfrogs—yet share the exact same marsh water—show normal native frog survival?", "Decides between Chemical Runoff vs. Invasive Bullfrog Predation"],
        ["How many square hectares does Cedar Marsh cover on the county map?", "Background question (does not separate the two)"],
        ["In what calendar year was Cedar Marsh first designated as a county park?", "Background question (does not separate the two)"],
      ],
    },
    check: {
      prompt:
        "Two geologists debate why boulders sit scattered across a flat Illinois prairie. Hypothesis 1: Ancient continental glaciers carried and dropped them. Hypothesis 2: An ancient river flood rolled them there. Which question best discriminates between the two hypotheses?",
      choices: [
        "Are the boulders angular and grooved in unsorted clay (glacial till) or rounded in size-sorted layered beds (river)?",
        "What is the exact total count of surface boulders sitting inside the county's outer boundary lines today?",
        "How many centimeters tall does native prairie grass grow around those scattered boulders during late August?",
      ],
      correct: 0,
    },
    reteach:
      "Test every candidate question with the 'Fork-in-the-Road' rule! Write down Hypothesis A on the left and Hypothesis B on the right. Now imagine running your question or measurement: would Hypothesis A predict Answer YES while Hypothesis B predicts Answer NO? If BOTH hypotheses predict the exact same answer—like how tall the trees are or when the park opened—it's background info, NOT a deciding question. Pick the question whose answer forces one explanation off the table!",
    transfer: {
      setting: "home-kitchen sourdough troubleshooting",
      prompt:
        "Bread dough fails to rise. Explanation 1: The yeast packet is dead. Explanation 2: The kitchen room is too cold (14 C) for living yeast to ferment rapidly. Which single diagnostic question decides between the two explanations?",
      choices: [
        "How many grams of white flour came inside the grocery paper bag?",
        "What brand of stainless-steel mixing bowl did the baker use to stir the dough?",
        "Does a spoonful of that exact yeast packet foam vigorously when stirred into warm 38 C sugar water?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Metal streetlights near a coastal boardwalk are rusting rapidly. Hypothesis 1: Salty ocean spray is driving salt-accelerated corrosion. Hypothesis 2: Acidic exhaust from an adjacent bus depot is corroding the poles. Which diagnostic question best separates Hypothesis 1 from Hypothesis 2?",
      choices: [
        "How many watts of electrical power does each boardwalk streetlight fixture draw overnight during summer months?",
        "Does heavy rust hit coastal poles 3 km from bus routes while inland poles right beside the bus depot stay clean?",
        "What brand of gray primer paint did the city public-works office order for next summer's maintenance budget?",
      ],
      correct: 1,
      rubric: {
        what: "Generate and select a diagnostic scientific question whose observable answer discriminates decisively between two competing explanations",
        notYet: "Selects a background trivia or non-testable question whose answer is consistent with both competing explanations.",
        partly: "Picks a relevant investigative question touching one hypothesis, needing a cue to ensure the test yields distinct predictions for both explanations.",
        yes: "Selects a sharp diagnostic question with contrasting observable predictions that clearly rules in one explanation while ruling out the other.",
      },
    },
  },

  "aivo.science.8.read-relationships-from-graphs": {
    materials: "coordinate-grid overlays, straightedge slope rulers, and linear-vs-nonlinear dataset cards",
    stimulus:
      "Dual Lab Graph Dataset\nDataset 1 — Calibrated Steel Spring Stretch vs. Hanging Force:\n  Force (N):   0 |  2  |  4  |  6  |  8\n  Stretch (cm): 0.0 | 3.0 | 6.0 | 9.0 | 12.0\n  Change per +2 N step: +3.0 cm, +3.0 cm, +3.0 cm, +3.0 cm (Constant rate = 1.5 cm/N -> Linear)\nDataset 2 — Bicycle Braking Distance vs. Initial Speed:\n  Speed (m/s):    10 | 20 | 30 | 40\n  Stop Dist (m):   8 | 32 | 72 | 128\n  Change per +10 m/s step: +24 m, +40 m, +56 m (Increasing rate -> Nonlinear curve)",
    teach:
      "Graphs let scientists see quantitative relationships at a glance, yet reading them rigorously requires checking the rate of change across equal horizontal intervals. A relationship is LINEAR if equal steps in x always produce the exact same step in y—plotted points fall along a straight line with a constant slope (like Dataset 1's steel spring stretching +3.0 cm for every +2 N, or 1.5 cm/N). A relationship is NONLINEAR if the vertical jump shrinks or grows across equal x steps, forming a curve (like Dataset 2's braking distance jumping +24 m, +40 m, and +56 m). Once a clear trend is established, you can INTERPOLATE an unmeasured value smoothly between recorded points—for instance, predicting 7.5 cm stretch at 5 N—while staying cautious about extrapolating far beyond measured data.",
    guided: {
      prompt:
        "Use Dataset 1 and Dataset 2 in the Dual Lab Graph Dataset. How do the step differences prove Dataset 1 is linear while Dataset 2 is nonlinear, and what interpolated stretch is supported at 5 N?",
      choices: [
        "Dataset 1 rises steadily +3.0 cm per +2 N (linear -> 7.5 cm at 5 N), while Dataset 2's jumps grow (+24, +40, +56 m -> curved)",
        "Both datasets represent linear straight lines because vertical values rise across every measured horizontal column",
        "Dataset 1 is nonlinear because 3.0 cm does not match 2 N numerically, so 5 N should produce 10.5 cm of spring stretch",
      ],
      correct: 0,
      hint: "Compute the change in y across each equal x step in both tables, then find halfway between 4 N (6.0 cm) and 6 N (9.0 cm).",
    },
    practice: {
      prompt:
        "A chemistry student plots maximum salt dissolved in 100 mL water against temperature: 10 C -> 18 g, 20 C -> 24 g, 30 C -> 30 g, 40 C -> 36 g. Is this graphed relationship linear over 10–40 C, and what is the best interpolated value at 25 C?",
      choices: [
        "Nonlinear, because temperature starts at 10 C instead of 0 C; predicted value at 25 C is 20 g",
        "Linear with slope +6 g per 1 C; predicted value at 25 C is 54 g",
        "Linear with constant rate +6 g per 10 C (0.6 g/C); interpolating halfway between 20 C and 30 C gives 27 g",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each plotted data table into Linear relationship (constant rate of change) or Nonlinear relationship (changing rate of change).",
      pairs: [
        ["(0 s, 0 m), (2 s, 10 m), (4 s, 20 m), (6 s, 30 m) — steady +10 m every 2 s", "Linear relationship (constant rate of change)"],
        ["(0 hr, 100%), (2 hr, 82%), (4 hr, 64%), (6 hr, 46%) — steady -18% every 2 hr", "Linear relationship (constant rate of change)"],
        ["(0 hr, 50 cells), (1 hr, 100 cells), (2 hr, 200 cells), (3 hr, 400 cells) — jumps grow +50, +100, +200", "Nonlinear relationship (changing rate of change)"],
        ["(1 cm, 48 N), (2 cm, 12 N), (3 cm, 5.3 N), (4 cm, 3 N) — steep drop flattening toward zero", "Nonlinear relationship (changing rate of change)"],
      ],
    },
    check: {
      prompt:
        "On Dataset 2 (Bicycle Braking Distance: 10 m/s -> 8 m, 20 m/s -> 32 m, 30 m/s -> 72 m), a student uses a straight ruler connecting (20, 32) and (30, 72) to guess 52 m at 25 m/s, while the smooth quadratic curve through the points passes through 50 m. Why is reading off the fitted curve better than assuming a straight line across a nonlinear graph?",
      choices: [
        "Interpolation between measured points is strictly prohibited on any science graph unless its slope equals exactly 1.0",
        "A straight ruler ignores upward curvature across a nonlinear trend, slightly overestimating the midpoint between points",
        "Bicycle braking distance at 25 m/s must drop below the 32 m stopping distance measured at 20 m/s on dry pavement",
      ],
      correct: 1,
    },
    reteach:
      "Run a quick 'Equal-Steps Test' on any science graph or table: pick consecutive points spaced evenly along the x-axis, then subtract neighboring y-values. Same jump every time (like +6, +6, +6 or -9, -9, -9)? It is LINEAR—trace a straight line of best fit and use slope to interpolate cleanly between points! Shrinking or growing jumps (like +24, +40, +56)? It is NONLINEAR—follow the smooth curve through the plotted points rather than forcing a rigid straight line, and always double-check that your interpolated estimate sits logically between its left and right neighbors.",
    transfer: {
      setting: "portable weather-station battery log",
      prompt:
        "A remote mountain sensor logs remaining battery charge evenly over time: 0 hr = 100%, 2 hr = 82%, 4 hr = 64%, 6 hr = 46%. Which relationship analysis and 3-hour interpolation are best supported?",
      choices: [
        "The charge drops linearly at a constant -9% per hour (-18% per 2 hr), supporting an interpolated reading of 73% at 3 hours",
        "The battery drains nonlinearly because percentages go down instead of up, giving 60% at 3 hours",
        "Because 3 hours was not directly measured, any estimate between 0% and 100% is equally valid",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two plotted lab experiments show: Graph A (Heating Water: 0 min -> 20 C, 2 min -> 26 C, 4 min -> 32 C, 6 min -> 38 C) and Graph B (Yeast Count: 0 hr -> 100, 1 hr -> 200, 2 hr -> 400, 3 hr -> 800). Which statement accurately evaluates linearity and interpolates Graph A at 5 minutes?",
      choices: [
        "Both Graph A and Graph B show constant linear slopes across every interval, predicting 41 C on Graph A at 5 minutes",
        "Graph B is linear (+100 cells per hour), whereas Graph A bends nonlinearly and drops to 30 C at 5 minutes",
        "Graph A is linear (+3 C/min -> 35 C at 5 min), whereas Graph B is nonlinear because hourly jumps double (+100, +200, +400)",
      ],
      correct: 2,
      rubric: {
        what: "Determine whether graphed data show linear or nonlinear relationships via constant rate of change and interpolate sensible in-between values",
        notYet: "Calls any rising graph linear without checking constant step differences or estimates an interpolated value outside neighboring bounds.",
        partly: "Identifies linearity accurately or computes a midpoint estimate, needing a cue to verify constant rate of change and explain curve vs. line behavior.",
        yes: "Uses equal-interval differences to distinguish linear from nonlinear graphs accurately and interpolates mathematically well-supported in-between values.",
      },
    },
  },

  "ngss.ms-ess1-1.g8": {
    materials: "tilted 23.5-degree Earth globes, lamp Sun sources, Styrofoam Moon-phase spheres, and orbital-plane rings",
    stimulus:
      "Earth-Sun-Moon System Orbital Reference Data\nEarth Axial Tilt: 23.5 degrees fixed toward Polaris throughout its 365.25-day orbit.\n  June Solstice: Northern Hemisphere tilts toward Sun (higher noon Sun angle, ~15 hr daylight -> Summer); Southern Hemisphere tilts away (~9 hr daylight -> Winter). Earth-Sun distance = 152 million km (FARTHEST).\n  December Solstice: Northern Hemisphere tilts away (low Sun angle -> Winter); Southern Hemisphere tilts toward Sun (-> Summer). Earth-Sun distance = 147 million km (CLOSEST).\nMoon Orbit (~29.5-day synodic phase cycle): Tilted ~5 degrees relative to Earth's orbital plane -> Moon passes slightly above or below Earth's shadow most Full/New Moons; eclipses occur only when alignment crosses orbital nodes.",
    teach:
      "The repeating cycles of lunar phases, eclipses, and Earth's seasons all arise from the predictable three-dimensional geometry of the Earth-Sun-Moon system. Half of the Moon is always sunlit; lunar phases cycle every ~29.5 days purely because our viewing angle from Earth shows changing fractions of that lit half as the Moon orbits us. Eclipses require Sun-Earth-Moon alignment at New Moon (solar eclipse: Moon shadows Earth) or Full Moon (lunar eclipse: Earth shadows Moon)—and do not happen every month because the Moon's orbit tilts ~5 degrees. Finally, Earth's seasons are driven by its constant 23.5-degree axial tilt changing sunlight angle and daylight hours—NOT by Earth's distance from the Sun, since Earth is actually CLOSEST to the Sun during Northern Hemisphere winter!",
    guided: {
      prompt:
        "Use the Earth-Sun-Moon System Orbital Reference Data. What single astronomical fact directly disproves the misconception that Northern Hemisphere summer occurs because Earth swings closer to the Sun?",
      choices: [
        "The Moon completes one synodic phase cycle every 29.5 days inside a 5-degree tilted orbital plane around Earth",
        "Earth is farthest from the Sun in June (152M km) during Northern summer and closest in December (147M km) with opposite seasons",
        "The Sun's core cools slightly each December so Northern Hemisphere cities receive dimmer sunlight and shorter days",
      ],
      correct: 1,
      hint: "Compare Earth-Sun distances in June versus December and note that the Northern and Southern Hemispheres have opposite seasons at the same time.",
    },
    practice: {
      prompt:
        "A student holds a lamp (Sun), a globe (Earth), and a white foam ball (Moon). When the foam ball is placed directly between the lamp and the globe, it casts a small dark shadow onto one narrow strip of the globe. Which event and lunar phase does this position model?",
      choices: [
        "A total lunar eclipse occurring during a Full Moon phase",
        "A First Quarter Moon producing autumn equinoxes in both hemispheres",
        "A solar eclipse occurring during a New Moon phase, visible only inside the Moon's narrow shadow path",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Earth-Sun-Moon alignment or geometry feature to the cyclic phenomenon it explains.",
      pairs: [
        ["Earth positioned directly between Sun and Full Moon at an orbital node", "Lunar eclipse (Earth's shadow falls across the Moon)"],
        ["Moon positioned directly between Sun and Earth at an orbital node", "Solar eclipse (Moon blocks Sun's light on part of Earth)"],
        ["Moon's orbital plane tilted ~5 degrees relative to Earth's orbit around Sun", "Why eclipses happen only a few times a year instead of every month"],
        ["Earth's 23.5-degree axial tilt changing Sun elevation angle and daylight length", "Opposite annual seasons in Northern and Southern Hemispheres"],
      ],
    },
    check: {
      prompt:
        "A seventh-grade friend says, 'A crescent moon happens because Earth's round shadow is covering most of the Moon.' Using your Earth-Sun-Moon model, how do you correct this confusion between phases and eclipses?",
      choices: [
        "Phases reflect viewing angles of the Moon's sunlit half; Earth's shadow hits the Moon only during Full Moon eclipses",
        "Crescent moons happen whenever thick clouds in Earth's upper atmosphere block sunlight from shining across space",
        "Earth's shadow carves crescent moons every month, whereas brief lunar eclipses occur when Jupiter blocks the Sun",
      ],
      correct: 0,
    },
    reteach:
      "Lock in three crystal-clear geometry rules for the Earth-Sun-Moon system. Rule 1 (Phases): The Sun ALWAYS lights half the Moon; phases are viewing angles as the Moon orbits Earth—NOT Earth's shadow! Rule 2 (Eclipses): Shadows DO cause eclipses, ONLY at New Moon (solar: Sun-Moon-Earth) or Full Moon (lunar: Sun-Earth-Moon), and ONLY a few times per year thanks to the Moon's 5-degree orbital tilt. Rule 3 (Seasons): Tilt, not distance! Tilting toward the Sun raises the Sun higher overhead (concentrating rays on less ground area) and lengthens daylight hours.",
    transfer: {
      setting: "Southern Hemisphere solstice observatory",
      prompt:
        "On June 21, students in Chicago (42 degrees North) measure 15 hours of daylight and a high noon Sun, while students in Buenos Aires, Argentina (35 degrees South) bundle in winter coats with under 10 hours of daylight. How does the tilted-Earth orbital model explain both cities on the exact same day?",
      choices: [
        "Argentina sits 5 million km farther from the Sun on June 21 because Earth's crust stretches toward North America",
        "Earth's 23.5-degree tilt aims Northern cities toward direct rays (long summer days) while tilting Southern cities away",
        "The Moon's orbital shadow lingers over Buenos Aires every afternoon throughout June, July, and August",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Suppose a planet had a 0-degree axial tilt (spinning perfectly upright relative to its orbit) and a moon orbiting in the exact same flat 0-degree plane as its orbit around its star. What would an Earth-Sun-Moon model predict for that planet?",
      choices: [
        "Extreme winter blizzards at the equator every six months and zero lunar phases all year",
        "Normal four Earth-like seasons caused by distance, plus eclipses occurring only once every ten years",
        "Virtually no tilt-driven seasonal changes across the year, alongside a solar eclipse at every New Moon and a lunar eclipse at every Full Moon",
      ],
      correct: 2,
      rubric: {
        what: "Use a 3D Earth-Sun-Moon orbital model to explain lunar phases, solar/lunar eclipses with orbital tilt, and axial-tilt seasons",
        notYet: "Attributes seasons to Earth-Sun distance or claims Earth's shadow causes monthly lunar phases.",
        partly: "Explains either axial-tilt seasons or phase/eclipse geometry accurately, needing a cue to incorporate the 5-degree lunar tilt or direct-ray sunlight concentration.",
        yes: "Uses Earth's 23.5-degree tilt, viewing-angle lunar illumination, and 5-degree lunar orbital tilt accurately to explain and predict seasons, phases, and eclipses.",
      },
    },
  },

  "ngss.ms-ps3-1.g8": {
    materials: "photogate velocity tracks, kinetic-energy graphing boards, and mass-vs-speed scaling cards",
    stimulus:
      "Kinetic Energy (KE = 1/2 m v^2) Graphical Lab Data\nGraph A — Varying Mass at Constant Speed (v = 4.0 m/s):\n  Mass (kg):    1.0 | 2.0 | 3.0 | 4.0\n  KE (Joules):  8.0 | 16.0 | 24.0 | 32.0  (Straight line through origin -> Linear proportional to mass)\nGraph B — Varying Speed at Constant Mass (m = 2.0 kg):\n  Speed (m/s):  1.0 | 2.0 | 3.0 | 4.0\n  KE (Joules):  1.0 | 4.0 | 9.0 | 16.0  (Steep upward parabola -> Proportional to speed squared)",
    teach:
      "An object's kinetic energy (energy of motion, KE = 1/2 m v^2) depends on BOTH its mass and its speed—yet those two relationships look completely different on a graph! Holding speed steady (Graph A), plotting kinetic energy versus mass creates a straight line through the origin: doubling mass doubles kinetic energy (16 J to 32 J). Holding mass steady (Graph B), plotting kinetic energy versus speed creates a steep upward curve: doubling speed from 2.0 m/s to 4.0 m/s QUADRUPLES kinetic energy (4.0 J to 16.0 J), and tripling speed from 1.0 to 3.0 m/s multiplies kinetic energy by NINE (1.0 J to 9.0 J). That is why increasing speed raises crash impact energy far more dramatically than increasing mass by the same factor.",
    guided: {
      prompt:
        "Compare Graph A and Graph B in the Kinetic Energy Graphical Lab Data. How does doubling mass (from 2.0 kg to 4.0 kg in Graph A) compare with doubling speed (from 2.0 m/s to 4.0 m/s in Graph B)?",
      choices: [
        "Doubling mass doubles KE linearly (16.0 J to 32.0 J), whereas doubling speed quadruples KE quadratically (4.0 J to 16.0 J)",
        "Both doubling mass and doubling speed exactly double kinetic energy along identical straight lines",
        "Doubling mass quadruples KE while doubling speed raises KE by only 50%",
      ],
      correct: 0,
      hint: "Compute the ratio 32.0/16.0 in Graph A and compare it with 16.0/4.0 in Graph B.",
    },
    practice: {
      prompt:
        "A 1,000 kg compact car cruising at 10 m/s has 50,000 J of kinetic energy. How does its kinetic energy compare if you (1) double the vehicle mass to 2,000 kg at 10 m/s versus (2) double the speed to 20 m/s with the original 1,000 kg car?",
      choices: [
        "Both changes produce exactly 100,000 J because doubling either variable has the same effect",
        "Doubling mass to 2,000 kg doubles KE to 100,000 J, whereas doubling speed to 20 m/s quadruples KE to 200,000 J",
        "Doubling mass quadruples KE to 200,000 J, whereas doubling speed doubles KE to 100,000 J",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mass or speed adjustment to its exact scaling effect on kinetic energy.",
      pairs: [
        ["Tripling an object's mass while keeping speed unchanged", "Kinetic energy multiplies by 3 (linear graph)"],
        ["Tripling an object's speed while keeping mass unchanged", "Kinetic energy multiplies by 9 (parabolic curve)"],
        ["Cutting an object's mass in half at the same speed", "Kinetic energy drops to 1/2 its starting value"],
        ["Cutting an object's speed in half with the same mass", "Kinetic energy drops to 1/4 its starting value"],
      ],
    },
    check: {
      prompt:
        "A student plots experimental KE versus speed for a 2.0 kg cart: (1 m/s, 1 J), (2 m/s, 4 J), (3 m/s, 9 J), (4 m/s, 16 J), and then draws a straight diagonal ruler line from (0, 0) to (4, 16) claiming KE is directly proportional to speed. What graphical feature proves that straight line misrepresents the data?",
      choices: [
        "Every measured cart data point lies directly on top of the straight diagonal line connecting (0, 0) to (4, 16)",
        "Kinetic energy steadily drops toward zero whenever the 2.0 kg cart's speed climbs past 3 m/s on the track",
        "Middle points—(1, 1), (2, 4), and (3, 9)—sit below the line's 4, 8, and 12 J predictions, proving a curved trend",
      ],
      correct: 2,
    },
    reteach:
      "Remember the 'Line vs. Curve' slogan for kinetic energy: Mass = Straight Line; Speed = Steep Squared Curve! Multiply mass by k -> KE multiplies by k. Multiply speed by k -> KE multiplies by k squared (k x k). Check real numbers to feel the gap: doubling speed gives 4x the energy (2 x 2), tripling speed gives 9x the energy (3 x 3), and halving speed slashes energy down to 1/4! Whenever you sketch or inspect a KE graph, verify straight equal steps for mass and accelerating curved jumps for speed.",
    transfer: {
      setting: "school-zone speed-limit safety brief",
      prompt:
        "Traffic safety engineers lower a school-zone speed limit from 20 m/s down to 10 m/s (cutting speed in half). Using the KE-versus-speed graph relationship, how much does a car's impact kinetic energy drop?",
      choices: [
        "Impact kinetic energy drops to one-fourth (75% reduction) because halving speed reduces speed-squared by (1/2)^2 = 1/4",
        "Impact kinetic energy drops by half (50% reduction) because kinetic energy scales linearly with speed",
        "Impact kinetic energy stays unchanged because the car's mass did not change when slowing down",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A 4.0 kg bowling ball rolls down a lane at 3.0 m/s with 18.0 J of kinetic energy. A bowler tests two alternatives: Ball X has mass 8.0 kg rolled at 3.0 m/s, and Ball Y has mass 4.0 kg rolled at 6.0 m/s. Which graphical interpretation and KE values are accurate?",
      choices: [
        "Ball X has 72.0 J and Ball Y has 36.0 J because mass curves upward faster than speed",
        "Ball X doubles KE linearly to 36.0 J (2x mass), while Ball Y quadruples KE quadratically to 72.0 J (2x speed squared)",
        "Both Ball X and Ball Y carry exactly 36.0 J because both doubled one physical variable",
      ],
      correct: 1,
      rubric: {
        what: "Construct and interpret KE-vs-mass (linear) and KE-vs-speed (quadratic nonlinear) graphs to calculate and compare kinetic energy changes",
        notYet: "Treats both mass and speed as identically linear on KE graphs or reverses the linear and squared scaling rules.",
        partly: "Applies either linear mass scaling or quadratic speed scaling accurately, needing a cue to contrast both graph shapes quantitatively.",
        yes: "Accurately constructs and interprets linear KE-mass graphs and quadratic KE-speed curves to compute and compare kinetic energy changes.",
      },
    },
  },
};
