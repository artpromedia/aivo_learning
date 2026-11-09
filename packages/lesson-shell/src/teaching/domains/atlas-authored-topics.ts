import type { AtlasFamilyId, AtlasModelKind, AtlasStates } from "./atlas-engines.js";
import { atlasExample } from "./atlas-examples.js";
import type { AtlasTopicSpec } from "./atlas-generators.js";
import type { AtlasPlaceSortState } from "./atlas-place-sort.js";
import { ATLAS_WORLD_FEATURES } from "./atlas-public-geography.js";
import { atlasTopic, sortTopic, atlasFactSort, atlasWorldTopic, atlasContinentHemispheres } from "./atlas-topic-spec-builders.js";
import { atlasDamChanges, atlasBoundaryCase, atlasSiteDecision, atlasComparison } from "./atlas-crosswalk-helpers.js";
import { ATLAS_FAMILY_01 } from "./atlas-family-01.js";
import { ATLAS_FAMILY_02_06 } from "./atlas-family-02-06.js";
import { ATLAS_FAMILY_07_09 } from "./atlas-family-07-09.js";
import { ATLAS_FAMILY_10_11 } from "./atlas-family-10-11.js";
import { ATLAS_SEMANTIC_OVERRIDES } from "./atlas-semantic-audit.js";

const early: Record<string, AtlasTopicSpec> = {
  "3.explain-dam-changes": atlasDamChanges(),
  "5.sketch-mental-map": atlasTopic("atlas_grid_map", "mental_map", "ATL-01", "Reconstruct five public city landmarks", "Use a supplied rough UK sketch: London, York, Norwich, Edinburgh and Cardiff. Preserve relative positions; the sketch is not to scale."),
  "11.analyze-feedback-loops": atlasTopic("atlas_flow_chain", "feedback_sign", "ATL-06", "Trace amplifying and balancing Earth-system feedback", "Compare ice–albedo, plant–carbon and open rainfall–soil traces. Signs describe directions of influence, not whether consequences are good."),
  "6.track-boundary-change": atlasBoundaryCase("Compare dated fictional district boundaries", "Trace one place's changed formal membership; dates alone do not change membership."),
  "7.analyze-border-change": atlasBoundaryCase("Separate formal boundary change from service control", "The legal district line changes; the supplied water-service arrangement does not. Formal membership is not the same as service control."),
  "3.choose-garden-site": atlasSiteDecision("ATL-11", "Compare garden sites with a common rule", "Use supplied plant needs and water, slope and growing-fit ratings.", ["Pine Plot", "Willow Plot", "Stone Plot"], ["Water access", "Slope burden", "Plant fit"]),
  "5.rate-park-sites": atlasSiteDecision("ATL-11", "Compare supplied park sites", "Balance access, cost and habitat with the stated priorities.", ["Pine Site", "Lake Site", "Hill Site"], ["Public access", "Cost burden", "Habitat retained"]),
  "3.compare-home-region": atlasComparison("ATL-09", "Compare supplied home and peer regions", "Use fictional regions, not the learner's home. The three supplied shares use comparable periods and denominators.", ["Pine Region", "Lake Region"], ["Wet-day share", "Urban population share", "Service-employment share"]),
  "prek.geography.place": sortTopic("familiar_place", "ATL-09", "Recognize a familiar public place", "Use supplied shop, park and library cards. Look for a clue about what people do there."),
  "k.spot-neighborhood-places": sortTopic("familiar_place", "ATL-09", "Find places in a supplied neighbourhood", "Match public-place pictures to borrowing, buying and playing clues. No private addresses are used."),
  "k.match-food-source": sortTopic("food_source", "ATL-08", "Connect foods to their source places", "Match milk, an apple and bread to the place that produces or makes each one."),
  "k.sequence-daily-places": sortTopic("daily_places_order", "ATL-02", "Arrange supplied school-day places", "These are supplied routines, not the learner's schedule. Use each time clue to order the places."),
  "k.show-water-uses": sortTopic("water_uses", "ATL-05", "Match water to a job", "Match water-action clues to a cup, a wash basin and a dry plant."),
  "k.sort-home-types": sortTopic("home_type_features", "ATL-07", "Recognize visible home features", "Compare supplied buildings. A window alone may fit both home types. Do not share a home address."),
  "k.sort-land-water": sortTopic("land_water_scene", "ATL-03", "Sort scenes by their main surface", "Find the main surface even when the scene includes a small area of the other surface."),
  "k.sort-reuse-throw": sortTopic("reuse_sort", "ATL-11", "Find things that can have another turn", "Use clean usable-item cards and unusable-item pictures. An adult handles unsafe items."),
  "k.sort-transport-modes": sortTopic("transport_mode_fit", "ATL-02", "Send vehicles to their usual paths", "Match bus, ferry and airplane cards to ground, water and sky paths."),
  "k.tend-class-garden": sortTopic("garden_steps", "ATL-06", "Follow supplied garden picture steps", "Order the supplied pot, seed and water jobs. Follow adult guidance for a real garden."),
  "k.sort-hot-cold-places": atlasFactSort("weather_clothing", "ATL-04", "Find temperature clues in scenes", "Sort by the supplied temperature clue, not the picture's colour.", "Ice and measured temperature are evidence about conditions; colour alone is not.", "temperature clue", [["cold", "ice"], ["warm", "warm reading"]], [["Frozen pond", "Ice covers the pond.", "ice"], ["Warm garden", "The supplied thermometer reads 25 °C.", "warm reading"], ["Snowy yard", "Snow and ice remain on the ground.", "ice"], ["Warm courtyard", "The supplied thermometer reads 27 °C.", "warm reading"]]),
  "k.chart-daily-weather": atlasFactSort("weather_records", "ATL-04", "Keep a supplied five-day weather record", "Choose the symbol that matches each day's supplied observation.", "A weather chart pairs each observation with its day; it does not fill gaps by guessing.", "observation", [["rain symbol", "rain"], ["sun symbol", "sun"], ["cloud symbol", "cloud"]], [["Monday", "Rain falls in the supplied Monday picture.", "rain"], ["Tuesday", "The supplied Tuesday picture shows clear sunshine.", "sun"], ["Wednesday", "Cloud covers the sky in the supplied Wednesday picture.", "cloud"], ["Thursday", "The supplied Thursday picture shows more rain.", "rain"], ["Friday", "The supplied Friday picture shows clouds.", "cloud"]]),
  "k.sort-landform-water": atlasFactSort("landform_shapes", "ATL-03", "Sort the marked feature, not the whole scene", "Sort only the named feature as ground or water.", "An island is ground even though water surrounds it; a lake is water even though land surrounds it.", "named surface", [["ground", "solid"], ["water", "liquid"]], [["Hill marker", "The marker sits on raised solid ground beside a stream.", "solid"], ["River marker", "The marker sits in the flowing channel beside a field.", "liquid"], ["Island marker", "The marker sits on solid land surrounded by water.", "solid"], ["Lake marker", "The marker sits on standing water surrounded by land.", "liquid"]]),
  "k.touch-globe-land-water": atlasFactSort("public_geography", "ATL-01", "Find land and water on an Earth model", "Match the marked public feature to land or water on the supplied globe.", "A globe represents both solid land and connected oceans; blue paper or card colour alone is not the rule.", "surface", [["land", "solid"], ["water", "ocean"]], [["Africa marker", "The marker lies in the interior of Africa.", "solid"], ["Pacific marker", "The marker lies in the Pacific Ocean.", "ocean"], ["Australia marker", "The marker lies inside mainland Australia.", "solid"], ["Atlantic marker", "The marker lies in the Atlantic Ocean.", "ocean"]]),
  "1.compare-city-farm": sortTopic("city_farm_clues", "ATL-09", "Match clues to city and farm scenes", "Match features to the supplied scenes. A road may belong in both scenes."),
  "1.match-nature-materials": sortTopic("resource_materials", "ATL-08", "Match familiar objects to their natural materials", "Match untreated wood, wool and clay objects to source pictures."),
  "1.match-season-changes": sortTopic("season_match", "ATL-04", "Match clues to supplied temperate seasons", "These are supplied local-season pictures from one fictional temperate garden, not worldwide season rules."),
  "1.name-basic-landforms": sortTopic("landform_shapes", "ATL-03", "Recognize hill, river, island and lake shapes", "Use each named feature's shape and edge. Compare an island with a lake."),
  "1.show-weather-choices": sortTopic("weather_clothing", "ATL-04", "Choose protection for supplied weather", "Use the weather clue to choose suitable protection, rather than favourite colours."),
  "1.sort-goods-services": sortTopic("goods_services", "ATL-08", "Sort goods, services and combined offers", "A service can involve a physical tool without selling that tool. Read what the customer receives."),
  "1.do-conservation-action": atlasFactSort("reuse_sort", "ATL-11", "Record a supplied saving habit over five days", "Add a mark after a completed paper-saving action; leave a blank when it did not happen.", "A tally records an event that happened, not an intention to act.", "completed", [["add a mark", true], ["leave blank", false]], [["Monday", "The supplied class reused paper for drawing.", true], ["Tuesday", "The supplied class did not reuse paper.", false], ["Wednesday", "The supplied class reused paper again.", true], ["Thursday", "No paper-saving action was completed.", false], ["Friday", "The class completed its paper-saving action.", true]]),
  "1.explain-towns-near-water": atlasFactSort("water_uses", "ATL-05", "Match a town's riverside jobs and reasons", "Match each supplied waterside feature to the job it supports.", "Water can support transport and supply, but not every nearby feature serves the same purpose.", "use", [["boat travel", "navigation"], ["water supply", "intake"], ["crossing", "bridge"]], [["Pine Wharf", "Boats stop at a landing beside the river.", "navigation"], ["Town intake", "A pipe draws river water toward the treatment works.", "intake"], ["River bridge", "A deck connects the two banks.", "bridge"]]),
  "1.match-transport-trip": atlasFactSort("transport_mode_fit", "ATL-02", "Choose transport that fits the trip constraint", "Use the stated crossing or distance constraint, not the vehicle's colour.", "A workable trip needs a route and a vehicle that can use it.", "constraint", [["ferry", "water only"], ["bus", "road trip"], ["walk or roll", "short accessible path"]], [["Island crossing", "The supplied route crosses a channel with no road bridge.", "water only"], ["Town visit", "The supplied trip follows a long road with a bus service.", "road trip"], ["Library visit", "The supplied destination is close along a step-free path.", "short accessible path"]]),
  "1.locate-town-state": atlasFactSort("public_geography", "ATL-09", "Trace a supplied town's containing state", "Use the supplied enclosing boundary, not a nearby state's label.", "A town belongs to the area containing its point, not every area nearby.", "enclosing state", [["Pine State", "Pine"], ["Lake State", "Lake"], ["Hill State", "Hill"]], [["Willow Town", "The supplied town dot lies inside Pine State's outline.", "Pine"], ["Bridge Town", "The supplied town dot lies inside Lake State's outline.", "Lake"], ["Meadow Town", "The supplied town dot lies inside Hill State's outline.", "Hill"]]),
  "2.ask-place-history": sortTopic("source_questions", "ATL-10", "Choose relevant questions about a place's past", "Use the supplied consenting interview rather than asking for private family information."),
  "2.compare-culture-traditions": sortTopic("cultural_practices", "ATL-09", "Compare supplied traditions without generalizing", "Use the two supplied music accounts to identify a shared practice and a documented difference."),
  "2.match-habitat-needs": sortTopic("habitat_needs", "ATL-06", "Match species needs to habitat features", "Use the supplied species profiles to find water, food or shelter."),
  "2.name-continents-oceans": atlasWorldTopic("Locate seven continents and five oceans", "Use the supplied seven-continent/five-ocean world model. Markers identify representative places inside the named features."),
  "2.sequence-place-changes": sortTopic("then_now_order", "ATL-10", "Order three dated scenes of one supplied site", "Within each set, the scenes show the same fictional place at three dates. Use the dates and changed features."),
  "2.sort-community-types": sortTopic("community_types", "ATL-07", "Use settlement clues to sort communities", "Compare building spacing and connections to the supplied city, suburb and rural scenes."),
  "2.find-resources-in-objects": sortTopic("resource_materials", "ATL-08", "Connect object materials to their sources", "Use the supplied untreated wood, wool and clay examples; a shop is not the original material source."),
  "2.plan-class-saving": atlasFactSort("reuse_sort", "ATL-11", "Compare two supplied class-saving tallies", "Match completed actions to their five-day tallies; a plan alone does not earn a tally.", "Comparable tally windows let a class check whether its planned actions happened.", "record", [["paper reuse tally", "paper"], ["lights-off tally", "power"], ["not completed", "none"]], [["Paper action", "The supplied chart shows paper reuse on Monday, Wednesday and Friday: three marks.", "paper"], ["Power action", "The supplied chart shows lights off after four completed checks: four marks.", "power"], ["Unfinished reminder", "A reminder was posted, but the action was not completed on Tuesday.", "none"]]),
  "3.match-homes-climate": sortTopic("climate_home_features", "ATL-04", "Match home features to climate problems", "Use the supplied building sections to link rain, cold or heat to the feature that addresses it."),
  "3.sort-renewable-nonrenewable": sortTopic("renewable_sort", "ATL-08", "Check renewal times instead of green labels", "Compare replenishing energy flows with coal formation and reusable materials. Renewable does not mean unlimited."),
  "3.sort-weather-climate": sortTopic("weather_records", "ATL-04", "Use record duration to separate weather and climate", "Read the dated event, thirty-year record and undated note before sorting."),
  "3.sort-push-pull": sortTopic("push_pull", "ATL-07", "Separate migration pressures and attractions", "Use origin and destination conditions in the supplied stories, without assuming that everybody would move."),
  "4.pick-right-map": sortTopic("map_layers", "ATL-01", "Choose the map layer a question needs", "Use road, relief and boundary-map clues rather than selecting the most colourful sheet."),
  "4.name-hemispheres": atlasContinentHemispheres(),
  "5.classify-earth-processes": sortTopic("earth_processes", "ATL-03", "Track local material gains and losses", "Follow sediment from an eroding bank through transport to a depositing river mouth."),
  "5.use-latitude-longitude": {
    kind: "atlas_lat_long", focus: "locate_point", family: "ATL-01", title: "Locate public cities with ordered coordinates", context: "Use approximate London, Tokyo and Sydney city-centre coordinates. Latitude precedes longitude; these are not navigation fixes.",
    states: [0, 1, 2].map(i => ({ ...atlasExample("atlas_lat_long", "named_place", i), focus: "locate_point" as const })) as [AtlasStates["atlas_lat_long"], AtlasStates["atlas_lat_long"], AtlasStates["atlas_lat_long"]],
  },
  "6.classify-settlement-patterns": sortTopic("spatial_patterns", "ATL-07", "Classify settlement patterns before explaining them", "Compare the supplied equal-scale point maps. A visible pattern alone does not establish its cause."),
  "6.link-plates-landforms": sortTopic("plate_boundaries", "ATL-03", "Connect plate motions to boundary landforms", "Use spreading, subduction and continental-collision arrows to match ridges, trenches and mountains."),
  "7.explain-gps-location": atlasTopic("atlas_grid_map", "gps_trilateration", "ATL-01", "Find an exact range-circle intersection on a grid", "This exact 2D classroom model is not GPS positioning. Real GPS also estimates height and receiver clock offset with additional signals."),
  "7.sort-economic-sectors": sortTopic("economic_sectors", "ATL-08", "Sort jobs by activity rather than their tools", "Follow timber harvesting, table making and customer advice through primary, secondary and tertiary work."),
  "7.match-map-purpose": sortTopic("map_purpose", "ATL-01", "Choose a projection for the map's job", "Compare equal-area area comparison with Mercator constant-bearing navigation, accepting the stated trade-off."),
  "10.classify-adapt-mitigate": sortTopic("adapt_mitigate", "ATL-11", "Separate climate adaptation and mitigation", "Use stated effects on exposure, emissions and carbon storage; some responses do both."),
  "10.classify-distribution-pattern": sortTopic("spatial_patterns", "ATL-10", "Describe grouped, dispersed and linear patterns", "Use the same map scale and separate the observed pattern from a testable explanation."),
};

const questions: Record<string, string> = {
  "k.sort-hot-cold-places": "Which temperature condition does the clue show?",
  "k.chart-daily-weather": "Which weather symbol records this day's observation?",
  "k.sort-landform-water": "Is the marked feature ground or water?",
  "k.touch-globe-land-water": "Is the marked feature land or water?",
  "1.do-conservation-action": "Should this completed action receive a tally mark?",
  "1.match-transport-trip": "Which transport fits this supplied trip?",
  "1.locate-town-state": "Which supplied state contains this town?",
  "2.plan-class-saving": "Which action record matches this five-day tally?",
};
function withQuestion(id: string, spec: AtlasTopicSpec): AtlasTopicSpec {
  const question = questions[id];
  if (question && spec.kind === "atlas_place_sort" && spec.states) return { ...spec, states: spec.states.map(s => ({ ...s, question })) as typeof spec.states };
  return spec;
}
export const ATLAS_AUTHORED_TOPICS: Readonly<Record<string, AtlasTopicSpec>> = Object.fromEntries(Object.entries({ ...early, ...ATLAS_FAMILY_01, ...ATLAS_FAMILY_02_06, ...ATLAS_FAMILY_07_09, ...ATLAS_FAMILY_10_11, ...ATLAS_SEMANTIC_OVERRIDES }).map(([id, spec]) => [/^(?:\d+|k)\./.test(id) ? `aivo.geography.${id}` : id, withQuestion(id, spec)]));
