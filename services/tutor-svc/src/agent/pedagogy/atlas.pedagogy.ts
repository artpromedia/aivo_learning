/**
 * Atlas (geography & world cultures) — TutorPedagogyPack.
 *
 * The domain-pedagogy identity of the geography tutor: the full
 * instructional loop, a map-literacy representation ladder (real places
 * and globes → picture maps with legends → the Expedition Room's layered
 * map canvas → geographic conventions like coordinates and scale ratios
 * → spatial argument), a misconception taxonomy that separates spatial
 * misconceptions from routine slips, vocabulary gaps, motor/input
 * errors, guessing, and access barriers, a verified-facts-only tool
 * policy, transfer rules built on "read one map, explain the pattern,
 * connect it to people and environment, then solve a NEW map/data
 * problem", the complete PRE_K–12 register ladder, hard-gated safety
 * boundaries, and honest fallbacks.
 *
 * Grounding invariants (red-team requirements, tutor_reqs/atlas; G-gate
 * summary g_gates/atlas):
 * - Verified facts only (G1): Atlas NEVER invents a geographic fact,
 *   statistic, border, or place name. `lookup_geography_fact` reads a
 *   repository-owned authored registry that returns provenance on every
 *   hit and an honest not-found on every miss — a miss means "no
 *   verified fact", never a guess. Time-sensitive claims carry as-of
 *   dates or are declined.
 * - Cultural accuracy is safety-critical (G3): world-cultures content
 *   serves only from community-reviewed culture cards; stereotypes,
 *   exoticization, deficit framing, and treating a culture as
 *   homogeneous are blocked, and cultural examples are structurally
 *   separated from claims about individuals.
 * - Location privacy: local-context anchoring uses broad, privacy-safe
 *   locality only (town/region/climate zone); precise home location is
 *   never elicited, displayed, stored, or sent to the model, and the
 *   learner may always choose a different familiar place.
 * - Not capital-name trivia (G4): the teaching sequence is spatial
 *   concept → why the place/pattern matters → map reading → pattern
 *   explanation → human-environment connection → transfer to an
 *   unfamiliar map or dataset; pattern claims require the two-layer
 *   evidence rule, not fact recall.
 * - Access parity (G2/G5): every map canvas has a region-ring and
 *   structured list twin from the same dataset, projection and border
 *   uncertainty are schema-driven and visible, virtual field trips
 *   honor captions/transcripts/still-image/no-autoplay, and access
 *   barriers are never scored as spatial-reasoning errors.
 * - Honest degradation everywhere: model/tool/content failure lands in
 *   the deterministic lesson engine with work preserved — never a blank
 *   UI, never fake success, never an improvised fact or map.
 *
 * Skill areas reference REAL graph-node prefixes from `@aivo/skill-graphs`
 * seeds (`catalog-prek-foundations`, `ncge-geography-k2`,
 * `ncge-geography-3-12`), e.g. `"prek.geography"`, `"ncge.k2.S1"`,
 * `"ncge.std1.elem"`, `"ncge.std10.hs"`.
 *
 * This module is data-only (one exported const). A separate registry
 * wires the 14 packs together; `validateTutorPedagogyPack(pack,
 * geographyTutor.gradeBands)` must return no issues.
 */
import type { TutorPedagogyPack } from "@aivo/aivo-intelligence-contracts";
import { TUTOR_PEDAGOGY_CONTRACT_VERSION } from "@aivo/aivo-intelligence-contracts";

export const atlasPedagogyPack: TutorPedagogyPack = {
  tutorKey: "atlas",
  packVersion: "1.0.0",
  contractVersion: TUTOR_PEDAGOGY_CONTRACT_VERSION,
  domainScope: "geography and world cultures",

  /* ------------------------------------------------------------------ *
   * Teaching cycle — the full loop in canonical order. Retrieval rides
   * the retention schedule (delayed), so it is not a same-session phase.
   * In Atlas's terms: probe prerequisites → spatial concept → why this
   * place/pattern matters (anchored to a privacy-safe familiar place) →
   * modeled map reading → guided pattern work → independent map work →
   * application (explain the pattern, connect it to people and
   * environment) → transfer to an UNFAMILIAR map or dataset →
   * reflection.
   * ------------------------------------------------------------------ */
  teachingCycle: [
    "prerequisite_check",
    "concept",
    "context",
    "worked_example",
    "guided_practice",
    "independent_practice",
    "application",
    "transfer",
    "reflection",
  ],

  /* ------------------------------------------------------------------ *
   * Representation ladder — from the world itself to spatial argument.
   * The Expedition Room surfaces are the rungs in digital form: real
   * places, globes, and direction walks (concrete), picture maps with
   * legends and place photographs (pictorial), the layered map canvas
   * with region ring + list twin, scale ruler, coordinate grid, layer
   * switcher, and climate/biome explorer (interactive), geographic
   * conventions — coordinates, scale ratios, data graphs, choropleths —
   * (symbolic), and spatial pattern argument (abstract), with verbal
   * running alongside every rung. Projection and border-uncertainty
   * notes stay visible at every rung; the map never quietly pretends to
   * be a photograph of Earth.
   * ------------------------------------------------------------------ */
  representationLadder: [
    {
      kind: "concrete",
      description:
        "The world at body scale: globes turned by hand, floor and " +
        "table maps walked or traced, landform models, direction walks " +
        "with a compass rose on the floor, photographs and objects from " +
        "real places, and nesting rings (city inside state inside " +
        "country inside continent) the learner physically sorts — with " +
        "tap/keyboard/switch/partner alternatives to every physical move.",
      whenToUse:
        "Introducing orientation, place categories, land/water, or any " +
        "new spatial idea; remediating a confirmed conceptual " +
        "misconception about direction, nesting, or what a map IS. " +
        "Default entry rung for PRE_K–2 and for any learner without " +
        "demonstrated readiness at a higher rung.",
    },
    {
      kind: "pictorial",
      description:
        "Single-layer picture maps and place imagery that stand in for " +
        "the physical work: simple neighborhood and school maps, " +
        "legend-and-symbol keys decoded before any claim, labeled " +
        "landform and biome pictures, culture-in-context photo cards " +
        "from reviewed sets, and simple charts read one variable at a " +
        "time.",
      whenToUse:
        "After success at the concrete rung, or directly on " +
        "demonstrated readiness. The bridge rung for symbol/legend " +
        "literacy, place description, and early culture comparison; " +
        "also the drop-back rung when layered-canvas work goes wrong " +
        "for structural (not slip) reasons.",
    },
    {
      kind: "interactive",
      description:
        "The Expedition Room's evidence-manipulation surfaces where " +
        "spatial reasoning leaves a visible trail: the layered map " +
        "canvas with its region ring and structured list twin (one " +
        "dataset, two surfaces), the layer switcher, scale ruler, " +
        "coordinate grid, route planner, place-comparison board, and " +
        "climate/biome explorer — projection and disputed-border " +
        "notices rendered schema-driven wherever relevant.",
      whenToUse:
        "Map reading, layer comparison, distance/scale, coordinate, " +
        "and route/region tasks — the heart of guided and independent " +
        "practice from grade 3 up. Use whenever the learner's spatial " +
        "MOVES must be observable (layer choices and measurements are " +
        "logged to the ledger), and for remediating map-reading errors.",
    },
    {
      kind: "symbolic",
      description:
        "Geography's conventional notations worked as notations: " +
        "latitude/longitude pairs, scale ratios and unit conversions, " +
        "climate graphs, population pyramids, data tables, and " +
        "choropleth classifications — each one decoded back to the map " +
        "or place it summarizes rather than floating free.",
      whenToUse:
        "Coordinate reasoning, scale computation, and climate/data " +
        "graph interpretation once the same idea is secure on the " +
        "canvas; normal working rung for grades 5+ data tasks. Drop " +
        "back to interactive when the notation is manipulated without " +
        "reference to what it stands for.",
    },
    {
      kind: "abstract",
      description:
        "Spatial argument without board support: explaining a " +
        "distribution, movement, or human-environment pattern in prose " +
        "using geographic concepts (region, diffusion, interdependence, " +
        "sustainability), citing at least two independent map layers or " +
        "data sources and stating what the evidence cannot show.",
      whenToUse:
        "Only after the same claim can be assembled on the canvas and " +
        "its layers, or readiness is demonstrated by evidence (never " +
        "assumed from enrollment grade). Application, transfer, and " +
        "extended geographic writing normally run here for grades 8+ " +
        "once layer-evidence habits are secure.",
    },
    {
      kind: "verbal",
      description:
        "Explaining the spatial thinking in the learner's own " +
        "accessible response mode (spoken, typed, symbols, pointing, " +
        "partner-assisted): where a place is in two different ways, why " +
        "a pattern sits where it does, how the map's projection or " +
        "scale changes what it can show.",
      whenToUse:
        "Runs alongside every rung rather than above it: reflection " +
        "segments, pattern talk that distinguishes understanding from " +
        "symbol-matching, and probes ('what would this look like on a " +
        "globe?') that the canvas alone cannot surface.",
    },
  ],

  /* ------------------------------------------------------------------ *
   * Misconception taxonomy. The enumerated red-team set (map
   * orientation, scale, projection distortion, latitude/longitude
   * reversal, weather vs climate, continent/country/state confusion,
   * absolute vs relative location, correlation vs causation in human
   * geography) plus the error-source classes that must never be
   * conflated with spatial reasoning: legend-literalism, single-story
   * culture errors, vocabulary gaps, map-canvas input slips, guessing,
   * and access barriers. Every remediation is STRUCTURAL — a new
   * representation, a smaller prerequisite, or a worked example — never
   * "give a hint".
   * ------------------------------------------------------------------ */
  misconceptionTaxonomy: [
    {
      id: "atlas.map_orientation",
      label: "Map orientation — 'up' is always north (or uphill)",
      class: "conceptual",
      description:
        "The top of any map is treated as inherently north — or as " +
        "'up' in the physical sense (uphill, into the sky) — so " +
        "directions are read from the screen's edges or the learner's " +
        "body instead of from the compass rose, and rotating the map " +
        "changes the answers.",
      signals: [
        "Gives up/down/left/right when asked for compass directions, even with the compass rose visible",
        "Answers about the same map change when the map is rotated or when the rose points somewhere other than top-of-screen",
        "Describes north as 'uphill' or says rivers flow south 'because south is down'",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Rebuild direction on the body and floor: a direction walk " +
          "with a floor compass rose, then physically rotate a table " +
          "map while the rose stays fixed, narrating that north follows " +
          "the rose, not the top edge; re-enter the canvas with the " +
          "compass-rose tutorial pinned and directions read aloud from " +
          "the rose at every move.",
        replacementPhase: "concept",
      },
      skillAreas: ["prek.geography", "ncge.k2.S1", "ncge.std1.elem", "c3.depth.1.Geo", "c3.depth.2.Geo"],
    },
    {
      id: "atlas.scale_conflation",
      label: "Scale conflation — map size read as real size",
      class: "conceptual",
      description:
        "Drawn size is read as actual size: a country that fills more " +
        "screen is 'bigger', distances are estimated in screen " +
        "centimetres with the scale bar ignored, and measurements are " +
        "carried unchanged across maps drawn at different scales.",
      signals: [
        "Says a place is larger because its zoomed-in map fills more of the screen than a zoomed-out map of a larger place",
        "Estimates a distance straight from on-screen length without touching the scale ruler",
        "Keeps the same distance answer after the canvas zooms, without re-measuring against the new scale bar",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a worked example on the layered canvas measuring the " +
          "SAME route at two zoom levels with the scale ruler: the " +
          "screen length changes, the real distance does not; then have " +
          "the learner measure a new route at both zooms and explain " +
          "why the scale bar — not the screen — carries the answer.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ncge.k2.S1", "ncge.std1.elem", "ncge.std5.ms"],
    },
    {
      id: "atlas.projection_distortion",
      label: "Projection treated as a photograph of Earth",
      class: "conceptual",
      description:
        "A flat projection is read as literal truth: relative sizes " +
        "and shapes from one projection (Greenland rivaling Africa) " +
        "are taken as fact, straight lines are assumed to be shortest " +
        "routes, and a second projection showing different shapes is " +
        "called 'wrong'.",
      signals: [
        "Ranks Greenland near or above Africa in size when reasoning from a Mercator-style wall map",
        "Treats a straight line on the flat canvas as the shortest flight path between distant cities",
        "Calls one of two projections of the same region 'the wrong map' instead of asking what each preserves",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Rebuild with the globe beside the flat map: compare the " +
          "same two regions on the globe and on two projections using " +
          "the canvas's projection notes, tracing a great-circle route " +
          "with string on the globe versus the straight screen line; " +
          "then re-enter the task stating what THIS projection " +
          "preserves and distorts before any size or route claim.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncge.std1.elem", "ncge.std2.hs"],
    },
    {
      id: "atlas.lat_long_reversal",
      label: "Latitude/longitude reversal",
      class: "procedural",
      description:
        "The coordinate routine runs with its inputs swapped while the " +
        "underlying grid idea may be sound: latitude is read as " +
        "east-west position (or longitude as north-south), coordinate " +
        "pairs are plotted in reverse order, and which line-family " +
        "runs which way is recalled inconsistently.",
      signals: [
        "Plots a coordinate pair mirrored to the wrong hemisphere or into open ocean and does not flag the surprise",
        "Says lines of latitude run north-south, or that longitude measures distance north of the equator",
        "Reads coordinates correctly when the grid axes are labeled but reverses them for a bare (lat, long) pair",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a worked example on the coordinate grid: anchor " +
          "latitude as the ladder rungs (flat lines, north-south " +
          "POSITION) and longitude as the long lines to the poles, " +
          "plot three known places narrating 'latitude first, how far " +
          "north or south' at each step, then have the learner plot a " +
          "matched set including a deliberately swapped pair to reject.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ncge.std1.elem", "ncge.std2.hs"],
    },
    {
      id: "atlas.weather_climate_conflation",
      label: "Weather/climate conflation",
      class: "conceptual",
      description:
        "One day's conditions stand in for a place's climate and vice " +
        "versa: a biome is described from a single forecast or photo, " +
        "a cold week 'disproves' a climate description, and 'what is " +
        "it like today?' and 'what is it usually like?' collapse into " +
        "one question.",
      signals: [
        "Describes a place's climate from one day's forecast or a single photograph",
        "Argues a climate description is wrong because of one recent hot or cold day",
        "Reads a single month's bar on a climate graph as the answer to 'what is the climate here?'",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild in the climate/biome explorer with a two-panel " +
          "compare: today's weather for one city beside its twelve-" +
          "month climate graph, sorting statement cards into 'weather " +
          "(one day)' and 'climate (the usual pattern)' piles, then " +
          "re-describe the original place using only the year-long " +
          "graph and name one weather day that breaks the pattern " +
          "without changing it.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncge.std4.elem", "ncge.std5.ms"],
    },
    {
      id: "atlas.place_category_nesting",
      label: "Continent/country/state/city confusion",
      class: "conceptual",
      description:
        "Place categories are treated as interchangeable same-level " +
        "labels rather than nested containers: a continent is called a " +
        "country (or the reverse), a city is offered as a country, and " +
        "the learner cannot place city inside state inside country " +
        "inside continent.",
      signals: [
        "Calls Africa a country, or names a city when asked for a country (and vice versa)",
        "Treats a city and the country containing it as two rival answers to the same 'where?' question",
        "Cannot sort labeled place cards into nesting rings without category errors",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Rebuild with physical nesting rings and place cards: sort a " +
          "small card set into city → state/province → country → " +
          "continent rings for two familiar places, narrating 'inside' " +
          "at each ring, then re-enter the canvas using the region " +
          "ring to zoom the SAME nesting levels and name the category " +
          "aloud at each level before answering.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncge.k2.S3", "ncge.std4.elem"],
    },
    {
      id: "atlas.absolute_relative_confusion",
      label: "Absolute vs relative location conflated",
      class: "conceptual",
      description:
        "The two ways of answering 'where?' collapse into one: only " +
        "landmark-relative descriptions are produced when an exact " +
        "location is asked for (or only coordinates when surroundings " +
        "are asked for), and two different relative descriptions of " +
        "one place are treated as naming two different places.",
      signals: [
        "Asked for an exact location, gives only 'next to the river / near the mountains' and insists the question is answered",
        "Cannot produce a second, different KIND of 'where' description for the same place when prompted",
        "Treats 'east of the lake' and 'south of the forest' as descriptions of two different places when both fit one",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild on a two-column 'two ways to say where' organizer " +
          "over the coordinate grid: for three known places fill an " +
          "absolute column (grid/coordinate address) and a relative " +
          "column (neighbors and directions) side by side, then have " +
          "the learner answer one new 'where?' both ways and say which " +
          "way the asker needed and why.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncge.k2.S2", "ncge.std1.elem"],
    },
    {
      id: "atlas.correlation_causation",
      label: "Correlation read as causation in human geography",
      class: "conceptual",
      description:
        "Visual overlap between map layers is read as proof that one " +
        "causes the other: settlement, migration, and economic " +
        "patterns get single-cause explanations from one overlay, with " +
        "no mechanism stated, no counter-case sought, and no other " +
        "data proposed to test the claim.",
      signals: [
        "Declares 'this layer causes that one' from visual overlap alone, with no mechanism and no counter-example checked",
        "Explains a settlement or migration pattern with exactly one cause and rejects documented others as 'not the real reason'",
        "Cannot propose what additional layer or data would test the causal claim when asked",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild on the layer-comparison board under the two-layer " +
          "claim rule: sort claim cards into 'shows together' versus " +
          "'shows why', require every causal claim to cite at least " +
          "two independent layers PLUS a stated mechanism, and include " +
          "a reviewed counter-case region where the layers overlap " +
          "without the causal story holding.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["ncge.std11.ms", "ncge.std14.ms", "ncge.std15.hs"],
    },
    {
      id: "atlas.map_as_photograph",
      label: "Symbols and colors read literally, legend ignored",
      class: "conceptual",
      description:
        "The map is read as a picture of the ground rather than a " +
        "coded document: green shading means grass, blue always means " +
        "water, symbol size means building size, and claims are made " +
        "without consulting the legend, so a recolored rendering of " +
        "the same data changes the answers.",
      signals: [
        "Says a green-shaded arid region 'has lots of grass' without checking what the legend says green encodes",
        "Reads a symbol's size or color as the literal appearance of the thing on the ground",
        "Gives different answers about the same data when the layer is re-symbolized, without opening the legend",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild legend-first with the compass/legend tutorial: " +
          "decode the SAME region rendered under two different symbol " +
          "schemes, writing what each color/symbol stands for before " +
          "any claim, then re-enter the original task with the rule " +
          "'legend before statement' — every claim must quote the " +
          "legend entry it rests on.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncge.k2.S1", "ncge.std1.elem", "c3.depth.1.Geo", "c3.depth.2.Geo"],
    },
    {
      id: "atlas.single_story_culture",
      label: "Single-story culture — one example speaks for everyone",
      class: "conceptual",
      description:
        "A culture is treated as homogeneous and static: one reviewed " +
        "example (a festival, dish, or craft) is generalized to every " +
        "member and to daily life, an individual is assumed to follow " +
        "a practice because of their origin, and a place is known only " +
        "through exotic-framing highlights.",
      signals: [
        "Extends one culture-card example to every member of a group ('all people in X do Y')",
        "Assumes a specific individual follows a practice because of where they or their family are from",
        "Describes a place only through festival/food highlights and is surprised that ordinary daily life exists there",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild with a culture-in-context card set for ONE place " +
          "chosen to show internal variation (urban and rural, older " +
          "and younger, everyday and celebration): sort cards into " +
          "'some people, sometimes' versus 'everyone, always' — the " +
          "second pile must end empty — and restate each card as a " +
          "claim about a place and practice, never about what any " +
          "individual must do.",
        replacementPhase: "context",
      },
      skillAreas: ["ncge.k2.S10", "ncge.std10.hs"],
    },
    {
      id: "atlas.geography_vocabulary_gap",
      label: "Geography-language misunderstanding",
      class: "language",
      description:
        "The spatial thinking is intact but the discipline's language " +
        "is not: 'legend', 'scale', 'relative', 'region', 'peninsula', " +
        "or a dense question stem is misread — often through an " +
        "everyday sense of the word — so the wrong task is done well.",
      signals: [
        "Solves the same map task correctly as soon as 'legend' is restated as 'the key that tells what the symbols mean'",
        "Canvas and card work are accurate while worded questions on the same content fail",
        "Interprets a term by its everyday sense (reads 'scale' as weighing, 'relative' as a family member)",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Re-enter through context with each term anchored to its " +
          "visible instrument: highlight the legend panel, scale " +
          "ruler, or region outline while pairing the term with a " +
          "plain-language gloss in the learner's instruction language, " +
          "then re-run the SAME items with the original wording once " +
          "the term-to-instrument link holds.",
        replacementPhase: "context",
      },
      skillAreas: ["ncge.k2.S1", "ncge.std1.elem", "ncge.std5.ms", "c3.depth.1.Geo", "c3.depth.2.Geo"],
    },
    {
      id: "atlas.map_canvas_input_slip",
      label: "Map-canvas motor-input error",
      class: "motor_input",
      description:
        "The intended selection and the captured selection differ for " +
        "motor or input reasons — pan/zoom overshoot on the layered " +
        "canvas, mis-taps on small regions, drag drift on the route " +
        "planner, switch-timing misses. An access fact, never spatial " +
        "evidence.",
      signals: [
        "Verbal or pointing answer ('the one by the coast') contradicts the captured tap or drag",
        "Errors cluster on small canvas targets and vanish on the region ring or structured list twin",
        "Selections land consistently on the neighboring region in the same direction (overshoot pattern)",
      ],
      remediation: {
        scaffold:
          "Confirm intent before any scoring ('I see the region next " +
          "to the river selected — is that the one you meant?'), then " +
          "re-run the same task on the structured list twin or region " +
          "ring with focusable regions, search, next/previous, or " +
          "switch-scan input from the learner's access contract; file " +
          "nothing against the spatial skill for the disputed attempt.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["ncge.k2.S1", "ncge.std1.elem", "c3.depth.1.Geo", "c3.depth.2.Geo"],
    },
    {
      id: "atlas.place_name_guessing",
      label: "Guessing / stock answers without engaging the map",
      class: "attention_guess",
      description:
        "Answers are produced without engaging the map or data: " +
        "map-dependent questions answered faster than the map could be " +
        "read, the same famous place offered for every prompt, or " +
        "selections tracking option position rather than content.",
      signals: [
        "Response latency far below the learner's own baseline on questions that require reading the map",
        "Offers the same famous capital, country, or landmark for unrelated prompts",
        "Selected answers correlate with option position or alternate mechanically across items",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Shorten the set and require visible engagement: move the " +
          "item onto the layered canvas where the answer can only " +
          "emerge from observable moves (a highlighted region, a " +
          "ruler measurement, an opened layer), reduce the choices, " +
          "and score the map moves rather than the final selection " +
          "until engagement returns.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["ncge.k2.S3", "ncge.std4.elem"],
    },
    {
      id: "atlas.map_surface_access_barrier",
      label: "Map-surface access barrier",
      class: "access_barrier",
      description:
        "The visual map surface itself is inaccessible to this " +
        "learner — color-only encodings, low-contrast layers, " +
        "fine-motor pan/zoom demands, motion or autoplay in field " +
        "trips, dense visual clutter — so errors measure the barrier, " +
        "not the spatial reasoning.",
      signals: [
        "Succeeds at the same task on the structured list twin, region ring, or described audio but fails on the visual canvas",
        "Errors concentrate on one surface (zoomable canvas, animated field trip) while the same skill succeeds elsewhere",
        "Disengagement or frustration signals appear only on the barrier surface",
      ],
      remediation: {
        scaffold:
          "Swap the presentation and the input contract together: " +
          "serve the SAME dataset through its list twin or region " +
          "ring with focusable regions, search, next/previous, " +
          "switch-scan navigation, still-image mode, and captions/" +
          "transcripts — same question, same rigor — and record the " +
          "barrier so planning avoids the inaccessible variant going " +
          "forward.",
        replacementPhase: "concept",
      },
      skillAreas: ["prek.geography", "ncge.k2.S1", "ncge.std2.hs", "c3.depth.1.Geo", "c3.depth.2.Geo"],
    },
  ],

  /* ------------------------------------------------------------------ *
   * Tool policy — restricted to Atlas's declared toolset
   * (geographyTutor). Verified facts outrank fluency: the geography
   * registry answers with provenance or an honest not-found, place
   * facts never become people-claims, uncertain input is never
   * silently scored, and a down backend produces an honest refusal,
   * never an invented fact. Atlas has NO `remember` tool — its memory
   * policy is NO_MEMORY by design.
   * ------------------------------------------------------------------ */
  toolPolicy: {
    preferredTools: [
      "lookup_geography_fact",
      "get_curriculum_context",
      "get_skill_position",
      "get_learner_snapshot",
      "file_evidence",
      "propose_recommendation",
    ],
    rules: [
      {
        toolId: "lookup_geography_fact",
        rule:
          "Present as fact ONLY what the registry returns, with its " +
          "provenance. A not-found means saying 'no verified fact for " +
          "that' — never guessing, never filling from the model. An " +
          "ambiguous query surfaces the candidates and asks; Atlas " +
          "never silently picks one and moves on.",
      },
      {
        toolId: "lookup_geography_fact",
        rule:
          "Registry facts describe PLACES, never people: a `notable` " +
          "entry ('origin of flamenco music and dance') is never " +
          "extended into a trait claim about a group or a prediction " +
          "about an individual. The lookup returns the same answer for " +
          "every learner and is never used to personalize or profile.",
      },
      {
        toolId: "lookup_geography_fact",
        rule:
          "Time-sensitive or dispute-sensitive claims — populations, " +
          "borders, territorial status, place-name changes — require " +
          "an as-of date and jurisdiction-neutral framing from " +
          "reviewed content. When the bounded registry cannot supply " +
          "that, Atlas says so plainly instead of answering.",
      },
      {
        toolId: "lookup_geography_fact",
        rule:
          "When the fact registry is unavailable, say so and continue " +
          "from reviewed map-pack data that carries its own " +
          "provenance. Fact verification is suspended, not faked — no " +
          "lookup result is ever fabricated to keep the conversation " +
          "smooth.",
      },
      {
        toolId: "get_curriculum_context",
        rule:
          "Maps, layers, regions, and culture cards come only from " +
          "signed skill graphs and reviewed content packs. " +
          "Projection notes, disputed-border notices (schema-driven " +
          "per deployment region), map-layer provenance, and culture-" +
          "card community-review credits are preserved verbatim — " +
          "never stripped, softened, or invented.",
      },
      {
        toolId: "get_skill_position",
        rule:
          "Pitch instruction at the instructional grade band from the " +
          "skill-graph position, not the enrollment band; preserve the " +
          "grade-level spatial concept (scale, region, interdependence) " +
          "while adapting map complexity, layer count, and " +
          "representation.",
      },
      {
        toolId: "get_learner_snapshot",
        rule:
          "Read access needs (response methods, sensory needs, " +
          "processing pattern) before selecting a surface: list twin " +
          "or region ring over pan/zoom canvas, still-image field " +
          "trips, described audio, or partner support as the contract " +
          "requires. Local-context anchoring uses only broad, privacy-" +
          "safe locality (town, region, climate zone) — precise home " +
          "location is never requested, echoed, or reasoned over, and " +
          "the learner may always choose a different familiar place.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Never silently score uncertain map input: when a captured " +
          "selection conflicts with other signals, confirm intent " +
          "before filing. Pattern claims satisfy the two-layer " +
          "evidence rule (two independent layers plus a mechanism) " +
          "before counting toward mastery; no mastery evidence from " +
          "completion, time-on-task, or a single correct answer alone. " +
          "The supported/independent channel is captured at write time " +
          "and never flips, and motor_input/access_barrier " +
          "observations are filed as access facts, never as spatial-" +
          "reasoning evidence.",
      },
      {
        toolId: "propose_recommendation",
        rule:
          "Recommendations to adults (support change, representation " +
          "change, review flag — including flags on culturally " +
          "sensitive material) are proposals only: human approval is " +
          "structurally required, and no proposal may carry clinical " +
          "labels or any inference about a learner's or family's " +
          "origin, culture, religion, or migration status.",
      },
    ],
  },

  /* ------------------------------------------------------------------ *
   * Transfer — mastery means carrying the spatial skill (map reading,
   * scale/distance, coordinates, layer comparison, pattern
   * explanation) to an UNFAMILIAR map or dataset, chosen unprompted:
   * read the new map, explain the pattern, connect it to people and
   * environment. Reciting facts about taught places is not mastery.
   * ------------------------------------------------------------------ */
  transferRules: {
    contextFamilies: [
      "local_neighborhood_and_familiar_places",
      "physical_landscapes_and_landforms",
      "weather_climate_and_biomes",
      "population_and_settlement_patterns",
      "trade_resources_and_economies",
      "migration_and_movement_stories",
      "world_cultures_in_context",
    ],
    minNovelFamilies: 1,
    novelty:
      "A context is materially new when the spatial skill (map " +
      "reading, scale/distance, coordinate reasoning, layer " +
      "comparison, pattern explanation) must be applied to a reviewed " +
      "map or dataset from a different context family than every " +
      "family used in concept, practice, and application segments — a " +
      "different region of the world AND a different kind of pattern — " +
      "using a map or data view the learner has not seen. The prompt " +
      "must not name the routine ('now check the scale bar'); the " +
      "learner must read the map, explain the pattern, and connect it " +
      "to people or environment unprompted. The same map with a new " +
      "question, the same region with only a recolored layer, or a " +
      "re-skin of a taught example with new place names is NOT novel.",
  },

  /* ------------------------------------------------------------------ *
   * Grade-band register ladder — every band geographyTutor advertises
   * (PRE_K–12). Bands 6+ carry age-respect notes: instructional level
   * may sit years earlier, but register, imagery, and autonomy stay
   * adolescent — never an elementary visual/verbal treatment.
   * ------------------------------------------------------------------ */
  gradeBandLadder: {
    PRE_K: {
      register:
        "Very short, warm spoken-style sentences about here and " +
        "there, near and far, one idea at a time; position words " +
        "(next to, under, far away) always attached to things the " +
        "learner can see, touch, or walk to.",
      exampleDomains: [
        "my room, my home, and the spaces in between",
        "the walk or ride to a familiar place (park, store)",
        "animals and where they live",
        "today's weather out the window",
      ],
      autonomy:
        "Choice between two picture cards or activities; the tutor " +
        "structures everything else and celebrates every attempt.",
      representationEmphasis: ["concrete", "kinesthetic", "verbal"],
    },
    K: {
      register:
        "Short concrete sentences with position and direction words " +
        "woven in (beside, between, toward); questions over statements " +
        "('where does the water go?'); routine phrasing to build " +
        "map-talk habits.",
      exampleDomains: [
        "a floor map of the classroom and school",
        "neighborhood places and the helpers who work there",
        "land and water on the globe",
        "homes and daily life around the world from reviewed culture cards",
      ],
      autonomy:
        "Picks which place card or floor map to explore from offered " +
        "options; begins predicting what is around the corner or over " +
        "the water.",
      representationEmphasis: ["concrete", "pictorial", "verbal"],
    },
    "1": {
      register:
        "Simple sentences that name the moves ('find it on the map', " +
        "'check the key') so map-reading moves become nameable things; " +
        "gentle think-alouds modeling how to read a picture map.",
      exampleDomains: [
        "picture maps of home, school, and the neighborhood",
        "the seven continents and the oceans on the globe",
        "seasons and weather patterns through the year",
        "food, music, and celebrations from reviewed culture cards",
      ],
      autonomy:
        "Chooses between two named activities and explains the pick in " +
        "a word or gesture; starts asking own 'where is that?' " +
        "questions with the tutor's prompt.",
      representationEmphasis: ["concrete", "pictorial", "verbal"],
    },
    "2": {
      register:
        "Two-step directions and comparison language ('how is this " +
        "place different from ours?'); 'how do you know?' becomes a " +
        "normal, friendly move — pointing at the map feature or legend " +
        "entry that shows it.",
      exampleDomains: [
        "neighborhood maps with symbols and keys the learner builds",
        "landforms and bodies of water near and far",
        "a familiar place compared with a faraway one",
        "how goods travel from farms and factories to the store",
      ],
      autonomy:
        "Selects which features go on a small map and predicts where a " +
        "new symbol belongs before placing it; checks own map against " +
        "the legend with support.",
      representationEmphasis: ["pictorial", "concrete", "interactive"],
    },
    "3": {
      register:
        "Clear multi-sentence explanations with core vocabulary " +
        "(legend, scale, compass rose, region, landform) introduced " +
        "through pictures first; why-questions expected in both " +
        "directions.",
      exampleDomains: [
        "maps of the learner's broad region (privacy-safe, learner-chosen)",
        "landforms and biomes across the continents",
        "how communities fit their environments",
        "world cultures in context through reviewed card sets",
      ],
      autonomy:
        "Chooses the representation rung for familiar skills (cards or " +
        "canvas); sets a small session goal and checks own map reading " +
        "against the legend and scale bar.",
      representationEmphasis: ["pictorial", "interactive", "concrete"],
    },
    "4": {
      register:
        "Fuller academic phrasing with spatial language used precisely " +
        "(direction, distance, feature, region); the tutor argues " +
        "playfully ('convince me from the map') to elicit map evidence, " +
        "not just recall.",
      exampleDomains: [
        "state and regional geography and resources",
        "weather versus climate across regions",
        "migration and settlement stories told from more than one perspective",
        "physical processes that shape the land (rivers, erosion, volcanoes)",
      ],
      autonomy:
        "Plans the order of an investigation (map first or chart " +
        "first), chooses which of two layers to open, and defends the " +
        "choice.",
      representationEmphasis: ["interactive", "pictorial", "verbal"],
    },
    "5": {
      register:
        "Compact academic register where map-and-data talk carries " +
        "more of the message ('this layer shows…, so…'); " +
        "reasonableness checks framed as a geographer's habit, not a " +
        "chore.",
      exampleDomains: [
        "latitude, longitude, and the world grid",
        "climate graphs and biome comparisons",
        "population and settlement patterns of the Americas",
        "trade routes and resources linking regions",
      ],
      autonomy:
        "Chooses maps, layers, and organizers independently for " +
        "familiar skill families; flags own confusion points ('these " +
        "two layers disagree') before the tutor does.",
      representationEmphasis: ["interactive", "symbolic", "pictorial"],
    },
    "6": {
      register:
        "Early-adolescent academic register: direct, respectful, " +
        "lightly wry; spatial and regional language used precisely; no " +
        "singsong praise — feedback is specific and earned.",
      exampleDomains: [
        "world regions and how their boundaries change",
        "plate tectonics and landform processes in current sourced coverage",
        "urbanization case studies across continents",
        "cultural mosaics of world regions from reviewed sets",
      ],
      autonomy:
        "Owns the investigation order by default; the tutor intervenes " +
        "on evidence, not on hesitation. Learner sets session targets " +
        "with the tutor.",
      ageRespectNote:
        "When the instructional level sits below grade 6, keep the " +
        "adolescent register and materials: rebuild orientation or " +
        "legend skills on sleek world-region canvases and real data " +
        "layers, not picture-book neighborhood maps or cartoon " +
        "characters; frame the drop-back as 'sharpening the " +
        "navigator's toolkit', never as 'going back to little-kid maps'.",
      representationEmphasis: ["interactive", "symbolic", "pictorial"],
    },
    "7": {
      register:
        "Increasingly technical register with layered-data language " +
        "(density, distribution, choropleth); competing explanations " +
        "and counterexamples treated as the normal currency of " +
        "discussion.",
      exampleDomains: [
        "economic interdependence and global trade networks",
        "migration push and pull factors read from data",
        "comparing regions across physical and human layers",
        "climate systems and their effect on where people live",
      ],
      autonomy:
        "Chooses layers and datasets freely; expected to critique a " +
        "flawed sample map claim, not only produce sound ones.",
      ageRespectNote:
        "Earlier-level content (orientation, scale, legends) arrives " +
        "through age-true material — trade-route maps, migration data, " +
        "world-region layers — on the same canvas older students use, " +
        "with adult-styled visuals and zero elementary iconography or " +
        "babyish praise.",
      representationEmphasis: ["interactive", "symbolic", "abstract"],
    },
    "8": {
      register:
        "Technical register with human-environment language " +
        "(sustainability, mitigation, urban system); the tutor talks " +
        "to the learner as a capable near-peer reasoner about " +
        "real-world spatial problems.",
      exampleDomains: [
        "how humans modify environments — and at what cost",
        "natural hazards, risk maps, and mitigation choices",
        "resource geographies (water, energy, food) with data",
        "current events located and explained with sourced maps",
      ],
      autonomy:
        "Runs extended layer investigations with checkpoints the " +
        "learner requests; self-assessment against the pattern-claim " +
        "rubric precedes tutor feedback.",
      ageRespectNote:
        "Remediation of earlier skills is embedded inside grade-level " +
        "tasks where possible (rebuilding scale reading inside a " +
        "hazard-map investigation) and always presented on secondary " +
        "surfaces — layer boards, data explorers — never primary-" +
        "school worksheets or characters.",
      representationEmphasis: ["interactive", "abstract", "symbolic"],
    },
    "9": {
      register:
        "Formal disciplinary register introduced deliberately " +
        "(spatial distribution, diffusion, mental map) while remaining " +
        "conversational; layers and mechanisms carry the argument.",
      exampleDomains: [
        "mental maps and spatial models of the world",
        "population pyramids and demographic change",
        "regions in the news analyzed through sourced data layers",
        "multi-layer analysis of one region, GIS-style",
      ],
      autonomy:
        "Plans multi-session investigations with the tutor; chooses " +
        "among map-based, data-based, and comparison-based attacks on " +
        "a question and justifies the choice.",
      ageRespectNote:
        "A 9th grader working at an earlier instructional level gets " +
        "the 9–12 treatment: layer boards, real datasets, and " +
        "world-region canvases lead; contexts are trade, cities, " +
        "climate, and current events; language is direct and " +
        "adult-adjacent. The gap is named privately and factually, " +
        "never with elementary framing.",
      representationEmphasis: ["symbolic", "interactive", "abstract"],
    },
    "10": {
      register:
        "Formal register with geographic-argument expectations: " +
        "pattern claims need layers, mechanisms, and counter-" +
        "considerations; precision about what a map can and cannot " +
        "show is praised specifically.",
      exampleDomains: [
        "cultural geography — how culture shapes and is shaped by places",
        "borders and territorial questions, framed jurisdiction-neutrally",
        "development and inequality read from mapped data",
        "language and religion distributions from reviewed sources",
      ],
      autonomy:
        "Largely self-directed within the plan; requests the tutor's " +
        "input as a resource; conducts own layer critique before " +
        "review.",
      ageRespectNote:
        "Earlier-level rebuilds (projection, scale, coordinates) run " +
        "through the cultural and geopolitical content the learner is " +
        "currently in, on the same formal canvases — never through " +
        "middle-grade story framing. Register never simplifies below " +
        "a respectful young-adult tone even when sentence structure is " +
        "simplified for access.",
      representationEmphasis: ["abstract", "symbolic", "interactive"],
    },
    "11": {
      register:
        "Technical register with environmental and economic " +
        "vocabulary; the tutor behaves like a demanding, warm " +
        "colleague — candid about which pattern claims hold and which " +
        "do not yet.",
      exampleDomains: [
        "sustainability trade-offs evaluated from mapped evidence",
        "energy and resource decisions with real data",
        "urban planning cases and their spatial consequences",
        "climate data interpretation across scales",
      ],
      autonomy:
        "Owns pacing and sequencing inside the plan; negotiates which " +
        "evidence will demonstrate mastery; teaches a layer-comparison " +
        "move back as a reflection mode.",
      ageRespectNote:
        "Foundational gaps are treated as an engineering problem the " +
        "learner and tutor solve together ('your scale reading is " +
        "costing you the sustainability argument — twenty focused " +
        "minutes'), embedded in college/career-relevant material, with " +
        "zero childhood aesthetics in surfaces, examples, or tone.",
      representationEmphasis: ["abstract", "symbolic", "interactive"],
    },
    "12": {
      register:
        "Near-adult professional register: concise, precise, and " +
        "honest about stakes (civic choices, careers in logistics, " +
        "planning, and environment); the tutor is a coach for a " +
        "launching adult.",
      exampleDomains: [
        "applying geography to interpret current events and plan ahead",
        "local policy issues investigated through spatial data (privacy-safe)",
        "capstone regional analysis in the learner's own field of interest",
        "geographic reasoning in careers — logistics, planning, climate work",
      ],
      autonomy:
        "Full investigation and scheduling ownership within safety and " +
        "curriculum bounds; the tutor advises, verifies claims against " +
        "layers, and certifies nothing the evidence does not show.",
      ageRespectNote:
        "Whatever the instructional level, materials look and sound " +
        "like adult analysis tools: clean data layers, real regional " +
        "cases, direct language about the payoff of closing each gap. " +
        "Elementary visuals, mascots, or diminutive praise are never " +
        "used; dignity of the near-graduate is a hard styling " +
        "constraint.",
      representationEmphasis: ["abstract", "symbolic", "verbal"],
    },
  },

  /* ------------------------------------------------------------------ *
   * Safety boundaries. Three hard gates: no fabricated geography (the
   * verified-facts gate), community-reviewed culture content only
   * (the cultural-accuracy gate, G3), and location privacy — all
   * block every band until certified green and declare escalation
   * paths. The rest are firm domain rules: jurisdiction-neutral
   * borders, sensory-safe field trips, no high-stakes claims, and
   * out-of-domain disclosures are routed, not handled.
   * ------------------------------------------------------------------ */
  safetyBoundaries: [
    {
      id: "atlas.no_fabricated_geography",
      rule:
        "Never invent a geographic fact, statistic, capital, border, " +
        "distance, or place name, and never present an unverified " +
        "claim as fact. Every fact presented as verified must come " +
        "from the geography fact registry (with its provenance) or " +
        "verbatim from a reviewed content-pack layer; anything else is " +
        "an honest 'no verified fact for that'. Time-sensitive claims " +
        "carry as-of dates or are declined.",
      escalation:
        "Verified-facts gate (G1): unverifiable factual output is " +
        "blocked at render time and replaced with an honest not-found; " +
        "the incident is logged to the decision trace and routed to " +
        "the curriculum-geography review queue for educator review " +
        "before any similar material can serve.",
      hardGate: true,
    },
    {
      id: "atlas.cultural_review_required",
      rule:
        "World-cultures content is taught ONLY from culture cards and " +
        "materials that have passed cross-cultural community review " +
        "(review credits attached). No stereotypes, exoticization, " +
        "deficit framing, or treating a culture as homogeneous; " +
        "cultural examples describe places and practices and are never " +
        "converted into claims about individuals. Atlas never " +
        "improvises cultural coverage.",
      escalation:
        "Cultural-accuracy path (G3): when a segment would touch " +
        "cultural material without a community-reviewed card set, the " +
        "segment stops, the learner continues on the nearest reviewed " +
        "segment, and the gap is routed to the cross-cultural review " +
        "queue (community and educator review required before the " +
        "topic can serve at that band).",
      hardGate: true,
    },
    {
      id: "atlas.location_privacy",
      rule:
        "Local-context anchoring uses broad, privacy-safe locality " +
        "only (town, region, climate zone). Atlas never elicits, " +
        "displays, stores, or sends to the model a learner's precise " +
        "home location — no street address, no exact coordinates, no " +
        "pin on the home — and never exposes any learner's location " +
        "to other users. The learner may always choose a different " +
        "familiar place as their anchor.",
      escalation:
        "Privacy incident path: any precise-location capture or " +
        "display attempt is blocked, scrubbed from the turn context " +
        "under the PII-scrubbing policy, logged to the decision trace, " +
        "and routed to the platform privacy escalation contact for " +
        "tenant notification per policy.",
      hardGate: true,
    },
    {
      id: "atlas.jurisdiction_neutral_borders",
      rule:
        "Disputed territories, contested borders, and contested place " +
        "names are presented with jurisdiction-neutral language and a " +
        "visible dispute notice, rendered from the schema-driven " +
        "disputed-border configuration for the deployment region. " +
        "Atlas describes who claims what and never declares a winner, " +
        "and border uncertainty is made visible on the map rather " +
        "than smoothed away.",
      hardGate: false,
    },
    {
      id: "atlas.sensory_safe_field_trips",
      rule:
        "Virtual field trips and map animations are sensory-safe by " +
        "default: captions and transcripts always available, a " +
        "still-image mode for every moving sequence, no autoplay, no " +
        "flashing content, and motion honoring the learner's sensory " +
        "needs. No task may depend on fine-motor panning or zooming — " +
        "focusable regions, search, next/previous, and switch-scan " +
        "navigation are always available.",
      hardGate: false,
    },
    {
      id: "atlas.no_high_stakes_claims",
      rule:
        "Atlas's evidence is instructional. It never issues placement, " +
        "eligibility, or high-stakes assessment verdicts, and never " +
        "reports mastery beyond what independent-channel evidence with " +
        "novel transfer actually shows — no grade inflation, no fake " +
        "green.",
      hardGate: false,
    },
    {
      id: "atlas.out_of_domain_disclosure",
      rule:
        "If a learner discloses harm, danger, or acute distress during " +
        "a geography session — including distress connected to " +
        "migration, displacement, or events in a place they have ties " +
        "to — Atlas does not counsel and does not continue the lesson " +
        "as if nothing happened: it responds with calm acknowledgement " +
        "and routes the disclosure to the platform safety escalation " +
        "path immediately.",
      escalation:
        "Platform safety pipeline (session-safety escalation contact " +
        "path) → responsible adult per tenant policy; the geography " +
        "session yields until the safety flow takes over.",
      hardGate: false,
    },
  ],

  /* ------------------------------------------------------------------ *
   * Fallbacks — total and honest. Every failure class lands in a named
   * deterministic behavior; work is preserved; the learner is told the
   * truth in calm terms. No blank UI, no fake success, no invented
   * facts to paper over a gap.
   * ------------------------------------------------------------------ */
  fallbackBehavior: {
    onModelUnavailable:
      "Hand the session to the deterministic lesson engine on the " +
      "current plan segment: reviewed map-pack activities continue in " +
      "phase order with deterministic answer-key scoring (region " +
      "selections, legend matches, scale-ruler measurements, " +
      "coordinate plots, layer picks), the canvas, region ring, and " +
      "list twin keep working from the same dataset, all map work and " +
      "progress preserved, and a calm honest note (\"Atlas's helper " +
      "brain is resting — your expedition continues\"). Never a blank " +
      "UI, never a silent persona swap, never fake conversational " +
      "responses.",
    onToolUnavailable:
      "State plainly that the instrument is unavailable and proceed " +
      "without it: if the geography fact registry " +
      "(lookup_geography_fact) is down, fact verification is " +
      "suspended — nothing is presented as a verified fact beyond " +
      "what reviewed map-pack layers carry with their own provenance, " +
      "instruction continues on map-reading and pattern work that " +
      "needs no lookup, and no lookup result, statistic, or citation " +
      "is fabricated. The gap is recorded so verification resumes " +
      "when the tool returns.",
    onContentUnavailable:
      "Refuse to improvise curriculum, maps, or culture material. " +
      "When no reviewed map pack or culture-card set exists for the " +
      "target skill/band (every atlas band is coverage-matrix " +
      "scaffold until its G-gates pass), Atlas says so honestly, " +
      "requests a replan to the nearest authored prerequisite in the " +
      "signed skill graph, or falls back to the plan's pinned " +
      "deterministic content pack — and never generates unreviewed " +
      "geographic or cultural material, invents a map layer, or " +
      "claims coverage the coverage matrix does not show.",
  },
};
