/**
 * Geography item bank — K-12 depth authoring (honest-coverage sprint).
 *
 * Hand-authored, band-targeted items layered over the generated
 * `GEOGRAPHY_PRODUCTION_ITEMS` baseline in `seed-expansion-subjects.ts`
 * so every K-12 band clears the >= 3 authored-active-items bar enforced
 * by `services/tutor-svc/scripts/curriculum-coverage-check.ts`.
 *
 * Skill IDs follow the subject's existing convention —
 * `geography.<band>.<strand>` — so `gradeBandFromSkillId` attributes
 * each item to the intended band (the first dot-separated `K` / 1-12
 * token wins). Strands follow the NCGE Geography for Life progression:
 * map skills and location (K-2), landforms and regions (3-5), human and
 * physical systems (6-8), and geospatial/cultural analysis (9-12).
 *
 * Every item is a distinct, grade-appropriate multiple-choice
 * assessment: one correct answer present in `choices`, plausible
 * distractors, no answer leakage in the stem, and no image dependency.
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

const META = {
  source: "AIVO K-12 depth authoring (honest-coverage sprint)",
  reviewStatus: "engineering-authored",
};

export const GEOGRAPHY_DEPTH_ITEMS: readonly Item[] = [
  // ---- Kindergarten (+1): globes show land and water ----
  {
    id: "geography.K.globe-basics.blue-areas",
    skillId: "geography.K.globe-basics",
    authoringMeta: META,
    variants: v("geography.K.globe-basics.blue-areas", {
      stem: "You spin a globe and see big blue parts all over it. What do the blue parts show?",
      choices: ["Water", "Forests", "Deserts"],
      correctAnswer: "Water",
    }),
  },

  // ---- Grade 1 (+1): relative location words ----
  {
    id: "geography.1.relative-location.beside-station",
    skillId: "geography.1.relative-location",
    authoringMeta: META,
    variants: v("geography.1.relative-location.beside-station", {
      stem: "A town map shows the library beside the fire station. What does the word 'beside' tell you about the library?",
      choices: ["Where it is", "How old it is", "Who works there"],
      correctAnswer: "Where it is",
    }),
  },

  // ---- Grade 2 (+1): continents vs. oceans vs. countries ----
  {
    id: "geography.2.continents-oceans.which-continent",
    skillId: "geography.2.continents-oceans",
    authoringMeta: META,
    variants: v("geography.2.continents-oceans.which-continent", {
      stem: "Which of these is one of Earth's seven continents?",
      choices: ["Africa", "The Pacific Ocean", "Canada"],
      correctAnswer: "Africa",
    }),
  },

  // ---- Grade 3 (+1): landform vocabulary ----
  {
    id: "geography.3.landforms.high-flat-land",
    skillId: "geography.3.landforms",
    authoringMeta: META,
    variants: v("geography.3.landforms.high-flat-land", {
      stem: "Which landform is a large, mostly flat area of land that is raised high above the land around it, often with steep sides?",
      choices: ["A plateau", "A valley", "An island", "A bay"],
      correctAnswer: "A plateau",
    }),
  },

  // ---- Grade 4 (+1): physical regions ----
  {
    id: "geography.4.regions.rockies-plains",
    skillId: "geography.4.regions",
    authoringMeta: META,
    variants: v("geography.4.regions.rockies-plains", {
      stem: "The Rocky Mountains, the Great Plains, and the Coastal Plain are names for different regions. What are these regions based on?",
      choices: [
        "The physical features of the land",
        "The languages people speak there",
        "The names of state capitals",
      ],
      correctAnswer: "The physical features of the land",
    }),
  },

  // ---- Grade 5 (+1): latitude and longitude ----
  {
    id: "geography.5.coordinates.ship-position",
    skillId: "geography.5.coordinates",
    authoringMeta: META,
    variants: v("geography.5.coordinates.ship-position", {
      stem: "A ship's captain radios the position 30°S, 150°E. What do those two numbers describe?",
      choices: [
        "The ship's exact location on Earth, using latitude and longitude",
        "How deep the ocean is under the ship",
        "How fast the ship is sailing",
      ],
      correctAnswer: "The ship's exact location on Earth, using latitude and longitude",
    }),
  },

  // ---- Grade 6 (+1): rivers and early settlement ----
  {
    id: "geography.6.river-settlement.mesopotamia",
    skillId: "geography.6.river-settlement",
    authoringMeta: META,
    variants: v("geography.6.river-settlement.mesopotamia", {
      stem: "Early civilizations in Mesopotamia and Egypt both grew up along large rivers. What did those rivers provide that made permanent settlement possible?",
      choices: [
        "Fresh water and fertile soil for farming",
        "Protection from all diseases",
        "Cold storage for preserving food",
        "Gold in every riverbed",
      ],
      correctAnswer: "Fresh water and fertile soil for farming",
    }),
  },

  // ---- Grade 7 (+2): population density; economic interdependence ----
  {
    id: "geography.7.population-density.two-countries",
    skillId: "geography.7.population-density",
    authoringMeta: META,
    variants: v("geography.7.population-density.two-countries", {
      stem: "Country A has 50 million people living on a small island. Country B has 50 million people spread across a huge landmass. Which statement is accurate?",
      choices: [
        "Country A has a higher population density than Country B",
        "Country B has a higher population density than Country A",
        "Both countries have the same population density",
        "Population density cannot be compared between countries",
      ],
      correctAnswer: "Country A has a higher population density than Country B",
    }),
  },
  {
    id: "geography.7.interdependence.phone-supply-chain",
    skillId: "geography.7.interdependence",
    authoringMeta: META,
    variants: v("geography.7.interdependence.phone-supply-chain", {
      stem: "A smartphone is designed in one country, its chips are manufactured in a second, and the finished phone is assembled in a third. What does this supply chain best illustrate?",
      choices: [
        "Global economic interdependence",
        "Subsistence farming",
        "Complete national self-sufficiency",
        "A barter economy",
      ],
      correctAnswer: "Global economic interdependence",
    }),
  },

  // ---- Grade 8 (+2): migration factors; human-environment interaction ----
  {
    id: "geography.8.migration.drought-farm",
    skillId: "geography.8.migration",
    authoringMeta: META,
    variants: v("geography.8.migration.drought-farm", {
      stem: "A family decides to move away after a long drought ruins their farm's harvests year after year. In the language of migration, what is the drought best described as?",
      choices: ["A push factor", "A pull factor", "A trade barrier", "A cultural hearth"],
      correctAnswer: "A push factor",
    }),
  },
  {
    id: "geography.8.human-environment.wetland-flooding",
    skillId: "geography.8.human-environment",
    authoringMeta: META,
    variants: v("geography.8.human-environment.wetland-flooding", {
      stem: "As a city expands, developers pave over wetlands at its edge to build new neighborhoods. Afterward, nearby streets flood more often during storms. What relationship does this sequence show?",
      choices: [
        "Human changes to the environment can produce unintended consequences",
        "Cities have no measurable effect on natural systems",
        "Flooding causes cities to expand",
        "Wetlands grow larger when they are paved",
      ],
      correctAnswer: "Human changes to the environment can produce unintended consequences",
    }),
  },

  // ---- Grade 9 (+2): map projections; population structure ----
  {
    id: "geography.9.map-projections.mercator-greenland",
    skillId: "geography.9.map-projections",
    authoringMeta: META,
    variants: v("geography.9.map-projections.mercator-greenland", {
      stem: "On a Mercator projection map, Greenland appears roughly as large as Africa, even though Africa's actual area is about fourteen times greater. What explains this?",
      choices: [
        "Every flat map distorts the globe, and the Mercator projection inflates areas near the poles",
        "Greenland's ice sheet reflects more light in satellite imagery",
        "Cartographers lack accurate measurements of Greenland",
        "Africa's landmass has shrunk over geologic time",
      ],
      correctAnswer:
        "Every flat map distorts the globe, and the Mercator projection inflates areas near the poles",
    }),
  },
  {
    id: "geography.9.population-structure.wide-base-pyramid",
    skillId: "geography.9.population-structure",
    authoringMeta: META,
    variants: v("geography.9.population-structure.wide-base-pyramid", {
      stem: "A country's population pyramid has a very wide base and narrows sharply toward the top. What does this shape indicate about the country?",
      choices: [
        "It has a high birth rate and a young population",
        "It has a shrinking, mostly elderly population",
        "It has equal numbers of people in every age group",
        "It receives mostly elderly immigrants",
      ],
      correctAnswer: "It has a high birth rate and a young population",
    }),
  },

  // ---- Grade 10 (+2): cultural diffusion; language and trade ----
  {
    id: "geography.10.cultural-diffusion.global-examples",
    skillId: "geography.10.cultural-diffusion",
    authoringMeta: META,
    variants: v("geography.10.cultural-diffusion.global-examples", {
      stem: "Sushi restaurants thriving in Brazil, K-pop fan clubs in France, and Hollywood films drawing audiences in India are all examples of which geographic process?",
      choices: [
        "Cultural diffusion",
        "Environmental determinism",
        "Physical weathering",
        "Electoral redistricting",
      ],
      correctAnswer: "Cultural diffusion",
    }),
  },
  {
    id: "geography.10.language-geography.swahili-trade",
    skillId: "geography.10.language-geography",
    authoringMeta: META,
    variants: v("geography.10.language-geography.swahili-trade", {
      stem: "Swahili developed along East Africa's coast, combining Bantu grammar with vocabulary absorbed from Arabic-speaking traders who crossed the Indian Ocean for centuries. What does this history best illustrate?",
      choices: [
        "Trade routes can shape a region's languages and culture over time",
        "Languages stop changing once they are first established",
        "Coastal regions are unable to develop shared languages",
        "New vocabulary spreads only through written texts",
      ],
      correctAnswer: "Trade routes can shape a region's languages and culture over time",
    }),
  },

  // ---- Grade 11 (+2): resource sustainability; watershed systems ----
  {
    id: "geography.11.sustainability.aquifer-depletion",
    skillId: "geography.11.sustainability",
    authoringMeta: META,
    variants: v("geography.11.sustainability.aquifer-depletion", {
      stem: "An aquifer beneath a farming region is being pumped faster than rainfall can recharge it, and the water table falls each year. Which policy response most directly addresses the long-term sustainability problem?",
      choices: [
        "Limiting withdrawals and shifting toward less water-intensive crops",
        "Drilling deeper wells so withdrawals can keep increasing",
        "Disregarding recharge rates because the aquifer is out of sight",
        "Paving the recharge zone to reduce evaporation",
      ],
      correctAnswer: "Limiting withdrawals and shifting toward less water-intensive crops",
    }),
  },
  {
    id: "geography.11.watersheds.gulf-dead-zone",
    skillId: "geography.11.watersheds",
    authoringMeta: META,
    variants: v("geography.11.watersheds.gulf-dead-zone", {
      stem: "Fertilizer runoff from farms hundreds of miles upstream contributes to an oxygen-depleted 'dead zone' where the Mississippi River enters the Gulf. Why does managing this problem require cooperation across many states?",
      choices: [
        "A watershed links distant land uses to downstream effects, regardless of political boundaries",
        "Dead zones are produced only by ocean currents, not river inputs",
        "Fertilizer applied on a farm affects only that farm's own county",
        "State borders are drawn to follow watershed boundaries exactly",
      ],
      correctAnswer:
        "A watershed links distant land uses to downstream effects, regardless of political boundaries",
    }),
  },

  // ---- Grade 12 (+2): GIS siting analysis; geospatial data interpretation ----
  {
    id: "geography.12.gis-analysis.shelter-siting",
    skillId: "geography.12.gis-analysis",
    authoringMeta: META,
    variants: v("geography.12.gis-analysis.shelter-siting", {
      stem: "A city planner overlays GIS layers showing flood zones, elevation, road access, and existing housing to choose candidate sites for a new emergency shelter. Which geospatial method is the planner using?",
      choices: [
        "Spatial analysis of layered data to support a siting decision",
        "Random selection of parcels to eliminate bias",
        "An opinion survey of residents about shelter design",
        "Estimating flood risk from a single street-level photograph",
      ],
      correctAnswer: "Spatial analysis of layered data to support a siting decision",
    }),
  },
  {
    id: "geography.12.geospatial-data.choropleth-comparison",
    skillId: "geography.12.geospatial-data",
    authoringMeta: META,
    variants: v("geography.12.geospatial-data.choropleth-comparison", {
      stem: "One choropleth map shades countries by median age; a second shades the same countries by GDP per capita. An analyst wants to know whether the two variables are related. What is the sound first step?",
      choices: [
        "Compare the spatial patterns, then examine the underlying data statistically",
        "Assume the darker-shaded countries on either map cause the pattern on the other",
        "Discard one map, since two variables can never be compared",
        "Redraw both maps with a more decorative color scheme",
      ],
      correctAnswer: "Compare the spatial patterns, then examine the underlying data statistically",
    }),
  },
];
