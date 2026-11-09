/**
 * All-Tutors Agentic Program — lookup_geography_fact executor (atlas, the
 * geography/world-cultures tutor).
 *
 * The registry below is a REPOSITORY-OWNED AUTHORED DATASET, not model
 * output and not a search index: every entry was written and verified at
 * check-in, and the provenance string rides on every result. Only facts
 * that are stable and checkable belong here — capitals, continents,
 * regions, major rivers/ranges/deserts, and named cultural products or
 * practices. A query the registry cannot answer gets an honest not-found,
 * never a guess, because the result is fed back to the model as ground
 * truth.
 *
 * Authoring rules for `notable` (curation-enforced, test-asserted):
 *   - at most 2 facts per entry, each a neutral description of a place,
 *     product, or practice ("origin of flamenco music and dance");
 *   - NEVER a trait generalization about people or groups — this tool
 *     describes places and must not hand the model people-claims to repeat.
 *
 * Safety invariant: the executor reads NOTHING from ctx — not learnerId,
 * not the observation, not ctx.brain. A geography lookup must return the
 * same answer for every learner; there is deliberately no code path that
 * could personalize (or profile) the result.
 */
import type { DomainToolContext } from "../tools.js";

export const LOOKUP_GEOGRAPHY_FACT_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Look up a VERIFIED geography fact from atlas's reviewed registry: all continents and oceans, " +
    "plus 50+ countries with capitals and regions. Matching is case- and accent-insensitive across " +
    "names and capitals; `kind` narrows the search (`capital` finds a country by its capital city, " +
    "`region` finds countries in a named region). Returns the entry with provenance, up to 3 " +
    "candidates when the query is ambiguous, or an honest not-found — it never guesses.",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Place to look up: a country, capital city, continent, ocean, or region name.",
      },
      kind: {
        type: "string",
        enum: ["country", "capital", "continent", "ocean", "region"],
        description: "Narrow the lookup to one entry type.",
      },
    },
    required: ["query"],
    additionalProperties: false,
  },
};

export const GEOGRAPHY_PROVENANCE =
  "repository-owned authored dataset; reviewed 2026-08" as const;

export interface GeographyEntry {
  kind: "country" | "continent" | "ocean";
  name: string;
  /** Countries only. Multi-capital states carry all seats in one string. */
  capital?: string;
  /** Countries only; transcontinental states name both. */
  continent?: string;
  /** Countries only; the sub-continental region used by kind:"region". */
  region?: string;
  /** Continents and oceans: rank by surface area, 1 = largest. */
  areaRank?: number;
  /** <=2 verified, neutrally phrased facts (see authoring rules above). */
  notable: string[];
}

/** Exported for audit and tests only — the executor is the read surface. */
export const GEOGRAPHY_REGISTRY: readonly GeographyEntry[] = [
  // ── Continents (all 7, area rank 1-7) ─────────────────────────────────
  {
    kind: "continent",
    name: "Asia",
    areaRank: 1,
    notable: [
      "contains the Himalaya range, including Mount Everest, Earth's highest peak",
      "the Gobi Desert spans southern Mongolia and northern China",
    ],
  },
  {
    kind: "continent",
    name: "Africa",
    areaRank: 2,
    notable: [
      "the Sahara is the largest hot desert on Earth",
      "the Nile, among the longest rivers in the world, flows north to the Mediterranean",
    ],
  },
  {
    kind: "continent",
    name: "North America",
    areaRank: 3,
    notable: [
      "the Rocky Mountains run from Canada into the southwestern United States",
      "the Mississippi River system drains much of the continent's interior",
    ],
  },
  {
    kind: "continent",
    name: "South America",
    areaRank: 4,
    notable: [
      "the Andes are the longest continental mountain range on Earth",
      "the Amazon River carries more water than any other river",
    ],
  },
  {
    kind: "continent",
    name: "Antarctica",
    areaRank: 5,
    notable: [
      "almost entirely covered by an ice sheet",
      "the coldest continent, with no permanent human settlement",
    ],
  },
  {
    kind: "continent",
    name: "Europe",
    areaRank: 6,
    notable: [
      "the Alps arc across its south-central regions",
      "the Volga is Europe's longest river",
    ],
  },
  {
    kind: "continent",
    name: "Australia",
    areaRank: 7,
    notable: [
      "much of its interior is arid, including the Great Victoria Desert",
      "the Great Dividing Range runs along its eastern coast",
    ],
  },
  // ── Oceans (all 5, area rank 1-5) ──────────────────────────────────────
  {
    kind: "ocean",
    name: "Pacific Ocean",
    areaRank: 1,
    notable: [
      "the largest and deepest ocean; the Mariana Trench is Earth's deepest point",
      "ringed by the seismically active zone called the Ring of Fire",
    ],
  },
  {
    kind: "ocean",
    name: "Atlantic Ocean",
    areaRank: 2,
    notable: [
      "separates the Americas from Europe and Africa",
      "the Mid-Atlantic Ridge, a vast undersea mountain chain, runs along its floor",
    ],
  },
  {
    kind: "ocean",
    name: "Indian Ocean",
    areaRank: 3,
    notable: [
      "bounded by Africa, Asia, and Australia",
      "monsoon winds above it reverse direction with the seasons",
    ],
  },
  {
    kind: "ocean",
    name: "Southern Ocean",
    areaRank: 4,
    notable: [
      "encircles Antarctica",
      "carries the Antarctic Circumpolar Current, the strongest ocean current",
    ],
  },
  {
    kind: "ocean",
    name: "Arctic Ocean",
    areaRank: 5,
    notable: [
      "the smallest and shallowest of the five oceans",
      "much of its surface is covered by sea ice",
    ],
  },
  // ── Countries — Europe ─────────────────────────────────────────────────
  {
    kind: "country",
    name: "France",
    capital: "Paris",
    continent: "Europe",
    region: "Western Europe",
    notable: ["the Seine flows through Paris", "origin of the Tour de France cycling race"],
  },
  {
    kind: "country",
    name: "Germany",
    capital: "Berlin",
    continent: "Europe",
    region: "Western Europe",
    notable: [
      "the Rhine flows along its western regions",
      "the Brandenburg Gate stands in central Berlin",
    ],
  },
  {
    kind: "country",
    name: "Spain",
    capital: "Madrid",
    continent: "Europe",
    region: "Southern Europe",
    notable: ["origin of flamenco music and dance", "the Pyrenees form its border with France"],
  },
  {
    kind: "country",
    name: "Portugal",
    capital: "Lisbon",
    continent: "Europe",
    region: "Southern Europe",
    notable: ["origin of fado music", "the Tagus River meets the Atlantic at Lisbon"],
  },
  {
    kind: "country",
    name: "Italy",
    capital: "Rome",
    continent: "Europe",
    region: "Southern Europe",
    notable: ["the ancient Colosseum stands in Rome", "opera developed as an art form here"],
  },
  {
    kind: "country",
    name: "Greece",
    capital: "Athens",
    continent: "Europe",
    region: "Southern Europe",
    notable: [
      "the ancient Olympic Games began at Olympia",
      "the Parthenon stands on the Acropolis of Athens",
    ],
  },
  {
    kind: "country",
    name: "United Kingdom",
    capital: "London",
    continent: "Europe",
    region: "Northern Europe",
    notable: [
      "the River Thames flows through London",
      "Stonehenge, a prehistoric stone monument, stands in southern England",
    ],
  },
  {
    kind: "country",
    name: "Ireland",
    capital: "Dublin",
    continent: "Europe",
    region: "Northern Europe",
    notable: ["the Shannon is the longest river in Ireland", "origin of Irish step dance"],
  },
  {
    kind: "country",
    name: "Netherlands",
    capital: "Amsterdam",
    continent: "Europe",
    region: "Western Europe",
    notable: [
      "much of the land lies at or below sea level, protected by dikes",
      "the government sits in The Hague, though Amsterdam is the capital",
    ],
  },
  {
    kind: "country",
    name: "Belgium",
    capital: "Brussels",
    continent: "Europe",
    region: "Western Europe",
    notable: [
      "Brussels hosts headquarters of the European Union",
      "known for chocolate- and waffle-making traditions",
    ],
  },
  {
    kind: "country",
    name: "Switzerland",
    capital: "Bern",
    continent: "Europe",
    region: "Western Europe",
    notable: [
      "the Alps cover much of the country",
      "the Rhine and the Rhône both rise in its mountains",
    ],
  },
  {
    kind: "country",
    name: "Austria",
    capital: "Vienna",
    continent: "Europe",
    region: "Central Europe",
    notable: [
      "the Danube flows through Vienna",
      "Vienna was a working home of composers such as Mozart and Beethoven",
    ],
  },
  {
    kind: "country",
    name: "Poland",
    capital: "Warsaw",
    continent: "Europe",
    region: "Central Europe",
    notable: [
      "the Vistula is Poland's longest river",
      "composer Frédéric Chopin was born near Warsaw",
    ],
  },
  {
    kind: "country",
    name: "Czech Republic",
    capital: "Prague",
    continent: "Europe",
    region: "Central Europe",
    notable: [
      "the Vltava River flows through Prague",
      "Prague's Charles Bridge dates to the 14th century",
    ],
  },
  {
    kind: "country",
    name: "Hungary",
    capital: "Budapest",
    continent: "Europe",
    region: "Central Europe",
    notable: [
      "the Danube divides Buda and Pest",
      "origin of the Rubik's Cube puzzle",
    ],
  },
  {
    kind: "country",
    name: "Romania",
    capital: "Bucharest",
    continent: "Europe",
    region: "Eastern Europe",
    notable: [
      "the Carpathian Mountains arc through the country",
      "the Danube forms much of its southern border",
    ],
  },
  {
    kind: "country",
    name: "Ukraine",
    capital: "Kyiv",
    continent: "Europe",
    region: "Eastern Europe",
    notable: [
      "the Dnipro River flows through Kyiv",
      "the largest country lying entirely within Europe",
    ],
  },
  {
    kind: "country",
    name: "Russia",
    capital: "Moscow",
    continent: "Europe and Asia",
    region: "Eastern Europe and Northern Asia",
    notable: [
      "the largest country in the world by area, spanning two continents",
      "Lake Baikal in Siberia is the world's deepest lake",
    ],
  },
  {
    kind: "country",
    name: "Norway",
    capital: "Oslo",
    continent: "Europe",
    region: "Northern Europe",
    notable: [
      "its coastline is cut by deep fjords",
      "areas north of the Arctic Circle see the midnight sun in summer",
    ],
  },
  {
    kind: "country",
    name: "Sweden",
    capital: "Stockholm",
    continent: "Europe",
    region: "Northern Europe",
    notable: [
      "Stockholm is built across a group of islands",
      "most Nobel Prizes are awarded in Stockholm",
    ],
  },
  {
    kind: "country",
    name: "Denmark",
    capital: "Copenhagen",
    continent: "Europe",
    region: "Northern Europe",
    notable: [
      "comprises the Jutland peninsula and hundreds of islands",
      "origin of LEGO building bricks",
    ],
  },
  {
    kind: "country",
    name: "Finland",
    capital: "Helsinki",
    continent: "Europe",
    region: "Northern Europe",
    notable: [
      "often called the land of a thousand lakes",
      "the sauna is a traditional practice here",
    ],
  },
  {
    kind: "country",
    name: "Iceland",
    capital: "Reykjavík",
    continent: "Europe",
    region: "Northern Europe",
    notable: [
      "volcanically active, with geysers and hot springs",
      "Reykjavík is the northernmost capital of a sovereign state",
    ],
  },
  // ── Countries — Africa ─────────────────────────────────────────────────
  {
    kind: "country",
    name: "Egypt",
    capital: "Cairo",
    continent: "Africa",
    region: "North Africa",
    notable: [
      "the pyramids of Giza stand near Cairo",
      "the Nile flows the length of the country",
    ],
  },
  {
    kind: "country",
    name: "Morocco",
    capital: "Rabat",
    continent: "Africa",
    region: "North Africa",
    notable: [
      "the Atlas Mountains cross the country",
      "tagine is a traditional slow-cooked dish",
    ],
  },
  {
    kind: "country",
    name: "Algeria",
    capital: "Algiers",
    continent: "Africa",
    region: "North Africa",
    notable: [
      "the largest country in Africa by area",
      "much of its south lies within the Sahara",
    ],
  },
  {
    kind: "country",
    name: "Tunisia",
    capital: "Tunis",
    continent: "Africa",
    region: "North Africa",
    notable: [
      "site of the ancient city of Carthage",
      "the northernmost country in Africa",
    ],
  },
  {
    kind: "country",
    name: "Nigeria",
    capital: "Abuja",
    continent: "Africa",
    region: "West Africa",
    notable: [
      "the most populous country in Africa",
      "the Niger River delta meets the Atlantic here",
    ],
  },
  {
    kind: "country",
    name: "Ghana",
    capital: "Accra",
    continent: "Africa",
    region: "West Africa",
    notable: [
      "a major producer of cocoa",
      "Lake Volta is among the world's largest reservoirs by surface area",
    ],
  },
  {
    kind: "country",
    name: "Senegal",
    capital: "Dakar",
    continent: "Africa",
    region: "West Africa",
    notable: [
      "the westernmost point of mainland Africa lies near Dakar",
      "origin of the mbalax musical style",
    ],
  },
  {
    kind: "country",
    name: "Kenya",
    capital: "Nairobi",
    continent: "Africa",
    region: "East Africa",
    notable: [
      "the Great Rift Valley runs through the country",
      "Mount Kenya is Africa's second-highest peak",
    ],
  },
  {
    kind: "country",
    name: "Ethiopia",
    capital: "Addis Ababa",
    continent: "Africa",
    region: "East Africa",
    notable: [
      "widely regarded as the origin of coffee cultivation",
      "the Blue Nile rises at Lake Tana",
    ],
  },
  {
    kind: "country",
    name: "Tanzania",
    capital: "Dodoma",
    continent: "Africa",
    region: "East Africa",
    notable: [
      "Mount Kilimanjaro is Africa's highest peak",
      "the Serengeti hosts a vast annual wildebeest migration",
    ],
  },
  {
    kind: "country",
    name: "Democratic Republic of the Congo",
    capital: "Kinshasa",
    continent: "Africa",
    region: "Central Africa",
    notable: [
      "the Congo River is the world's deepest river",
      "the second-largest country in Africa by area",
    ],
  },
  {
    kind: "country",
    name: "South Africa",
    capital: "Pretoria (executive); Cape Town (legislative); Bloemfontein (judicial)",
    continent: "Africa",
    region: "Southern Africa",
    notable: [
      "has three capital cities serving different branches of government",
      "Table Mountain overlooks Cape Town",
    ],
  },
  // ── Countries — Asia ───────────────────────────────────────────────────
  {
    kind: "country",
    name: "China",
    capital: "Beijing",
    continent: "Asia",
    region: "East Asia",
    notable: [
      "the Great Wall stretches thousands of kilometres",
      "the Yangtze is Asia's longest river",
    ],
  },
  {
    kind: "country",
    name: "Japan",
    capital: "Tokyo",
    continent: "Asia",
    region: "East Asia",
    notable: [
      "an archipelago of four main islands and many smaller ones",
      "origin of origami paper folding",
    ],
  },
  {
    kind: "country",
    name: "South Korea",
    capital: "Seoul",
    continent: "Asia",
    region: "East Asia",
    notable: [
      "the Han River flows through Seoul",
      "hangul, its alphabet, was introduced in the 15th century",
    ],
  },
  {
    kind: "country",
    name: "Mongolia",
    capital: "Ulaanbaatar",
    continent: "Asia",
    region: "East Asia",
    notable: [
      "the Gobi Desert covers much of its south",
      "portable round dwellings called gers are a traditional housing form",
    ],
  },
  {
    kind: "country",
    name: "India",
    capital: "New Delhi",
    continent: "Asia",
    region: "South Asia",
    notable: [
      "the Taj Mahal stands in Agra",
      "the Ganges is a major river of the northern plains",
    ],
  },
  {
    kind: "country",
    name: "Pakistan",
    capital: "Islamabad",
    continent: "Asia",
    region: "South Asia",
    notable: [
      "K2, the world's second-highest peak, rises in its north",
      "the Indus River runs the length of the country",
    ],
  },
  {
    kind: "country",
    name: "Bangladesh",
    capital: "Dhaka",
    continent: "Asia",
    region: "South Asia",
    notable: [
      "much of the country sits on the Ganges-Brahmaputra delta",
      "among the most densely populated large countries",
    ],
  },
  {
    kind: "country",
    name: "Nepal",
    capital: "Kathmandu",
    continent: "Asia",
    region: "South Asia",
    notable: [
      "Mount Everest lies on its border with China",
      "the Himalaya span the country's north",
    ],
  },
  {
    kind: "country",
    name: "Thailand",
    capital: "Bangkok",
    continent: "Asia",
    region: "Southeast Asia",
    notable: [
      "the Chao Phraya River flows through Bangkok",
      "origin of the martial art muay thai",
    ],
  },
  {
    kind: "country",
    name: "Vietnam",
    capital: "Hanoi",
    continent: "Asia",
    region: "Southeast Asia",
    notable: [
      "the Mekong delta lies in its south",
      "Ha Long Bay is known for its limestone karst islands",
    ],
  },
  {
    kind: "country",
    name: "Indonesia",
    capital: "Jakarta",
    continent: "Asia",
    region: "Southeast Asia",
    notable: [
      "the world's largest archipelagic country, with thousands of islands",
      "batik textile dyeing is a long-standing tradition here",
    ],
  },
  {
    kind: "country",
    name: "Philippines",
    capital: "Manila",
    continent: "Asia",
    region: "Southeast Asia",
    notable: [
      "an archipelago of more than 7,000 islands",
      "origin of the jeepney, a distinctive form of public transport",
    ],
  },
  {
    kind: "country",
    name: "Malaysia",
    capital: "Kuala Lumpur",
    continent: "Asia",
    region: "Southeast Asia",
    notable: [
      "split between the Malay Peninsula and the island of Borneo",
      "the Petronas Towers stand in Kuala Lumpur",
    ],
  },
  {
    kind: "country",
    name: "Singapore",
    capital: "Singapore",
    continent: "Asia",
    region: "Southeast Asia",
    notable: [
      "a city-state at the tip of the Malay Peninsula",
      "one of the world's busiest ports",
    ],
  },
  {
    kind: "country",
    name: "Kazakhstan",
    capital: "Astana",
    continent: "Asia",
    region: "Central Asia",
    notable: [
      "the world's largest landlocked country",
      "the Caspian Sea, the largest inland body of water, borders its west",
    ],
  },
  {
    kind: "country",
    name: "Turkey",
    capital: "Ankara",
    continent: "Asia and Europe",
    region: "Western Asia",
    notable: [
      "Istanbul spans two continents across the Bosphorus strait",
      "Cappadocia is known for its rock-cut dwellings",
    ],
  },
  {
    kind: "country",
    name: "Saudi Arabia",
    capital: "Riyadh",
    continent: "Asia",
    region: "Western Asia",
    notable: [
      "the Rub' al Khali (Empty Quarter) is a vast sand desert",
      "Mecca is the destination of the annual hajj pilgrimage",
    ],
  },
  {
    kind: "country",
    name: "United Arab Emirates",
    capital: "Abu Dhabi",
    continent: "Asia",
    region: "Western Asia",
    notable: [
      "a federation of seven emirates",
      "the Burj Khalifa in Dubai is the world's tallest building",
    ],
  },
  {
    kind: "country",
    name: "Iran",
    capital: "Tehran",
    continent: "Asia",
    region: "Western Asia",
    notable: [
      "origin of the hand-woven Persian carpet tradition",
      "the Alborz Mountains rise north of Tehran",
    ],
  },
  // ── Countries — Americas ───────────────────────────────────────────────
  {
    kind: "country",
    name: "United States",
    capital: "Washington, D.C.",
    continent: "North America",
    region: "North America",
    notable: [
      "the Grand Canyon was carved by the Colorado River",
      "jazz music developed in New Orleans",
    ],
  },
  {
    kind: "country",
    name: "Canada",
    capital: "Ottawa",
    continent: "North America",
    region: "North America",
    notable: [
      "the second-largest country in the world by area",
      "shares Niagara Falls with the United States",
    ],
  },
  {
    kind: "country",
    name: "Mexico",
    capital: "Mexico City",
    continent: "North America",
    region: "North America",
    notable: [
      "site of the ancient Maya and Aztec civilizations",
      "origin of the Día de los Muertos (Day of the Dead) observance",
    ],
  },
  {
    kind: "country",
    name: "Guatemala",
    capital: "Guatemala City",
    continent: "North America",
    region: "Central America",
    notable: [
      "the Maya city of Tikal lies in its northern rainforest",
      "a chain of volcanoes runs across its south",
    ],
  },
  {
    kind: "country",
    name: "Costa Rica",
    capital: "San José",
    continent: "North America",
    region: "Central America",
    notable: [
      "has coastlines on both the Caribbean and the Pacific",
      "known for extensive national parks and biodiversity",
    ],
  },
  {
    kind: "country",
    name: "Panama",
    capital: "Panama City",
    continent: "North America",
    region: "Central America",
    notable: [
      "the Panama Canal links the Atlantic and Pacific oceans",
      "forms the land bridge between North and South America",
    ],
  },
  {
    kind: "country",
    name: "Cuba",
    capital: "Havana",
    continent: "North America",
    region: "Caribbean",
    notable: [
      "the largest island in the Caribbean",
      "origin of son cubano, an ancestor of salsa music",
    ],
  },
  {
    kind: "country",
    name: "Jamaica",
    capital: "Kingston",
    continent: "North America",
    region: "Caribbean",
    notable: ["origin of reggae music", "the Blue Mountains rise in its east"],
  },
  {
    kind: "country",
    name: "Brazil",
    capital: "Brasília",
    continent: "South America",
    region: "South America",
    notable: [
      "the largest country in South America",
      "origin of samba and bossa nova music",
    ],
  },
  {
    kind: "country",
    name: "Argentina",
    capital: "Buenos Aires",
    continent: "South America",
    region: "South America",
    notable: [
      "the tango developed in the Río de la Plata region, including Buenos Aires",
      "Aconcagua, the highest peak outside Asia, stands in its Andes",
    ],
  },
  {
    kind: "country",
    name: "Chile",
    capital: "Santiago",
    continent: "South America",
    region: "South America",
    notable: [
      "the Atacama Desert is one of the driest places on Earth",
      "stretches more than 4,000 km from north to south",
    ],
  },
  {
    kind: "country",
    name: "Peru",
    capital: "Lima",
    continent: "South America",
    region: "South America",
    notable: [
      "Machu Picchu is a 15th-century Inca site in the Andes",
      "shares Lake Titicaca, the highest large navigable lake, with Bolivia",
    ],
  },
  {
    kind: "country",
    name: "Colombia",
    capital: "Bogotá",
    continent: "South America",
    region: "South America",
    notable: ["origin of cumbia music", "a major producer of coffee"],
  },
  {
    kind: "country",
    name: "Ecuador",
    capital: "Quito",
    continent: "South America",
    region: "South America",
    notable: [
      "named for the equator, which crosses the country",
      "the Galápagos Islands are an Ecuadorian province",
    ],
  },
  {
    kind: "country",
    name: "Bolivia",
    capital: "Sucre (constitutional); La Paz (seat of government)",
    continent: "South America",
    region: "South America",
    notable: [
      "Salar de Uyuni is the world's largest salt flat",
      "La Paz is the world's highest seat of national government",
    ],
  },
  {
    kind: "country",
    name: "Venezuela",
    capital: "Caracas",
    continent: "South America",
    region: "South America",
    notable: [
      "Angel Falls is the world's tallest uninterrupted waterfall",
      "the Orinoco is one of South America's longest rivers",
    ],
  },
  {
    kind: "country",
    name: "Uruguay",
    capital: "Montevideo",
    continent: "South America",
    region: "South America",
    notable: [
      "the Río de la Plata separates it from Argentina",
      "candombe drumming is a traditional practice in Montevideo",
    ],
  },
  {
    kind: "country",
    name: "Paraguay",
    capital: "Asunción",
    continent: "South America",
    region: "South America",
    notable: [
      "a landlocked country crossed by the Paraguay River",
      "the Itaipú Dam on the Paraná is among the world's largest hydroelectric plants",
    ],
  },
  // ── Countries — Oceania ────────────────────────────────────────────────
  {
    kind: "country",
    name: "Australia",
    capital: "Canberra",
    continent: "Australia",
    region: "Oceania",
    notable: [
      "the Great Barrier Reef is the world's largest coral reef system",
      "Uluru is a massive sandstone monolith near its centre",
    ],
  },
  {
    kind: "country",
    name: "New Zealand",
    capital: "Wellington",
    continent: "Australia",
    region: "Oceania",
    notable: [
      "comprises two main islands, North and South",
      "the haka is a traditional Māori performance",
    ],
  },
  {
    kind: "country",
    name: "Fiji",
    capital: "Suva",
    continent: "Australia",
    region: "Oceania",
    notable: [
      "an archipelago of more than 300 islands",
      "kava drinking is a traditional ceremonial practice",
    ],
  },
  {
    kind: "country",
    name: "Papua New Guinea",
    capital: "Port Moresby",
    continent: "Australia",
    region: "Oceania",
    notable: [
      "shares the island of New Guinea with Indonesia",
      "among the most linguistically diverse countries, with over 800 languages",
    ],
  },
];

type LookupKind = "country" | "capital" | "continent" | "ocean" | "region";
const LOOKUP_KINDS = new Set<string>(["country", "capital", "continent", "ocean", "region"]);

// Common learner spellings that exact-match no registry name. Values are
// canonical entry names; applied only to name lookups (kind absent or
// "country") so a capital/region search stays literal.
const ALIASES: Record<string, string> = {
  usa: "United States",
  us: "United States",
  "united states of america": "United States",
  "washington dc": "United States",
  uk: "United Kingdom",
  britain: "United Kingdom",
  "great britain": "United Kingdom",
  england: "United Kingdom",
  holland: "Netherlands",
  czechia: "Czech Republic",
  turkiye: "Turkey",
  "republic of korea": "South Korea",
  drc: "Democratic Republic of the Congo",
  "dr congo": "Democratic Republic of the Congo",
  uae: "United Arab Emirates",
  nz: "New Zealand",
  png: "Papua New Guinea",
};

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

// Case/diacritic folding: NFD strips accents, apostrophes vanish
// ("Rub' al Khali" ~ "rub al khali"), all other punctuation becomes a
// single-space word break ("Washington, D.C." → "washington d c").
const normalize = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Whole-word containment in either direction, so "korea" finds
// "South Korea" and "the pacific ocean" finds "Pacific Ocean" — but "an"
// never matches inside "Japan".
const containsWords = (hay: string, needle: string): boolean =>
  needle.length > 0 && ` ${hay} `.includes(` ${needle} `);

interface IndexedField {
  entry: GeographyEntry;
  field: "name" | "capital" | "region";
  norm: string;
}

// Name rows precede capital/region rows per entry, so when one entry
// matches on several fields (Singapore is its own capital) the dedupe
// keeps "name" as matched_by.
const INDEX: readonly IndexedField[] = GEOGRAPHY_REGISTRY.flatMap((entry) => {
  const rows: IndexedField[] = [{ entry, field: "name", norm: normalize(entry.name) }];
  if (entry.capital) rows.push({ entry, field: "capital", norm: normalize(entry.capital) });
  if (entry.region) rows.push({ entry, field: "region", norm: normalize(entry.region) });
  return rows;
});

// Without kind, the searchable surface is names + capitals (regions only
// open up under kind:"region" so a broad query stays tight).
function admits(row: IndexedField, kind: LookupKind | null): boolean {
  switch (kind) {
    case null:
      return row.field === "name" || row.field === "capital";
    case "country":
      return row.entry.kind === "country" && row.field === "name";
    case "capital":
      return row.entry.kind === "country" && row.field === "capital";
    case "continent":
      return row.entry.kind === "continent" && row.field === "name";
    case "ocean":
      return row.entry.kind === "ocean" && row.field === "name";
    case "region":
      return row.entry.kind === "country" && row.field === "region";
  }
}

function toFact(entry: GeographyEntry): Record<string, unknown> {
  const fact: Record<string, unknown> = { kind: entry.kind, name: clip(entry.name, 120) };
  if (entry.capital) fact.capital = clip(entry.capital, 120);
  if (entry.continent) fact.continent = clip(entry.continent, 60);
  if (entry.region) fact.region = clip(entry.region, 80);
  if (entry.areaRank !== undefined) fact.area_rank = entry.areaRank;
  fact.notable = entry.notable.slice(0, 2).map((f) => clip(f, 200));
  fact.provenance = GEOGRAPHY_PROVENANCE;
  return fact;
}

export function lookupGeographyFact(
  args: Record<string, unknown>,
  _ctx: DomainToolContext,
): Record<string, unknown> {
  if (args.kind !== undefined && (typeof args.kind !== "string" || !LOOKUP_KINDS.has(args.kind))) {
    return { error: "kind must be one of country, capital, continent, ocean, region" };
  }
  const kind = (typeof args.kind === "string" ? args.kind : null) as LookupKind | null;

  const rawQuery = typeof args.query === "string" ? args.query.trim() : "";
  if (!rawQuery) {
    return {
      error: "query is required — pass a country, capital, continent, ocean, or region name",
    };
  }
  // 120 raw chars is far beyond any registry name; the clip bounds both
  // the matching work and everything echoed back into the prompt.
  let q = normalize(rawQuery.slice(0, 120));
  if (!q) {
    return {
      error: "query has no readable letters — pass a place name like \"Kenya\" or \"Pacific\"",
    };
  }
  const alias = kind === null || kind === "country" ? ALIASES[q] : undefined;
  if (alias) q = normalize(alias);

  const exact: IndexedField[] = [];
  const partial: IndexedField[] = [];
  for (const row of INDEX) {
    if (!admits(row, kind)) continue;
    if (row.norm === q) exact.push(row);
    else if (containsWords(row.norm, q) || containsWords(q, row.norm)) partial.push(row);
  }

  // Exact matches outrank partial ones entirely: "australia" must never
  // drag in "Australia"-adjacent partials once both exact entries hit.
  const hits = exact.length > 0 ? exact : partial;
  const unique: IndexedField[] = [];
  const seen = new Set<GeographyEntry>();
  for (const hit of hits) {
    if (!seen.has(hit.entry)) {
      seen.add(hit.entry);
      unique.push(hit);
    }
  }

  if (unique.length === 0) {
    return {
      error: `no verified geography fact for '${clip(rawQuery, 60)}' in the registry — do not guess`,
    };
  }
  if (unique.length === 1) {
    return { fact: toFact(unique[0].entry), matched_by: unique[0].field };
  }
  return {
    candidates: unique.slice(0, 3).map((hit) => ({
      kind: hit.entry.kind,
      name: clip(hit.entry.name, 120),
      ...(hit.entry.capital ? { capital: clip(hit.entry.capital, 120) } : {}),
    })),
    hint: `'${clip(rawQuery, 60)}' matches ${unique.length} registry entries — look one up by its exact name, or narrow with kind`,
  };
}
