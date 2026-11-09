import type { AtlasFamilyId, AtlasModelKind } from "./atlas-engines.js";
import type { AtlasTopicSpec } from "./atlas-generators.js";
import { ATLAS_AUTHORED_TOPICS } from "./atlas-authored-topics.js";

export interface AtlasTopicRow {
  skillId: string;
  universeRefs: string[];
  grade: string;
  subDomain: string;
  family: AtlasFamilyId;
  status: "mapped" | "unresolved";
  kind?: AtlasModelKind;
  spec?: AtlasTopicSpec;
  reason?: string;
}

const catalogueTopics: readonly AtlasTopicRow[] = [
  {
    "skillId": "aivo.geography.1.compare-city-farm",
    "universeRefs": [
      "u.geography.aivo.places-regions.1.compare-city-farm"
    ],
    "grade": "1",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "sharpest_contrast",
      "family": "ATL-09",
      "title": "Find clues in city and farm scenes",
      "context": "Two pretend scenes have buildings and fields. Compare how much of each scene they cover.",
      "scenario": {
        "regions": [
          "City scene",
          "Farm scene"
        ],
        "attributes": [
          "building cover",
          "field cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.1.compare-then-now-photos",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.1.compare-then-now-photos"
    ],
    "grade": "1",
    "subDomain": "uses-of-geography",
    "family": "ATL-06",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "land_cover_change",
      "family": "ATL-06",
      "title": "Match a place across two photos",
      "context": "Explore a fictional example. Match a place across two photos."
    }
  },
  {
    "skillId": "aivo.geography.1.describe-own-place",
    "universeRefs": [
      "u.geography.aivo.places-regions.1.describe-own-place"
    ],
    "grade": "1",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "map_key",
      "family": "ATL-01",
      "title": "Make a picture guide to my town",
      "context": "Explore a fictional example. Make a picture guide to my town."
    }
  },
  {
    "skillId": "aivo.geography.1.do-conservation-action",
    "universeRefs": [
      "u.geography.aivo.environment-society.1.do-conservation-action"
    ],
    "grade": "1",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use marks on a chart to keep track of the days I save water, paper, or power. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.1.explain-towns-near-water",
    "universeRefs": [
      "u.geography.aivo.human-systems.1.explain-towns-near-water"
    ],
    "grade": "1",
    "subDomain": "human-systems",
    "family": "ATL-05",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show a job a river or lake can do for a town next to it. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.1.find-symbol-key",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.1.find-symbol-key"
    ],
    "grade": "1",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "map_key",
      "family": "ATL-01",
      "title": "Use a map key to find places",
      "context": "Explore a fictional example. Use a map key to find places."
    }
  },
  {
    "skillId": "aivo.geography.1.locate-town-state",
    "universeRefs": [
      "u.geography.aivo.places-regions.1.locate-town-state"
    ],
    "grade": "1",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can find a dot for a town and trace the larger area it belongs to. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.1.make-simple-map",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.1.make-simple-map"
    ],
    "grade": "1",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "map_key",
      "family": "ATL-01",
      "title": "Make a room map with my own symbols",
      "context": "Explore a fictional example. Make a room map with my own symbols."
    }
  },
  {
    "skillId": "aivo.geography.1.match-nature-materials",
    "universeRefs": [
      "u.geography.aivo.environment-society.1.match-nature-materials"
    ],
    "grade": "1",
    "subDomain": "environment-society",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "order_stages",
      "family": "ATL-08",
      "title": "Find what a familiar thing is made from",
      "context": "A cup begins with clay. Follow its material from the source through a workshop to a shop.",
      "scenario": {
        "chain": [
          "Clay source",
          "Pottery",
          "Cup shop"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.1.match-season-changes",
    "universeRefs": [
      "u.geography.aivo.physical-systems.1.match-season-changes"
    ],
    "grade": "1",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use what I see in local season pictures to choose a matching tree, clothing, or activity card. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.1.match-transport-trip",
    "universeRefs": [
      "u.geography.aivo.human-systems.1.match-transport-trip"
    ],
    "grade": "1",
    "subDomain": "human-systems",
    "family": "ATL-02",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can pick a way to travel that fits how far I am going or what I need to cross. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.1.name-basic-landforms",
    "universeRefs": [
      "u.geography.aivo.physical-systems.1.name-basic-landforms"
    ],
    "grade": "1",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "land_water",
      "family": "ATL-03",
      "title": "Recognize the shape of a hill, river, island, or lake",
      "context": "Explore a fictional example. Recognize the shape of a hill, river, island, or lake."
    }
  },
  {
    "skillId": "aivo.geography.1.observe-water-flow",
    "universeRefs": [
      "u.geography.aivo.physical-systems.1.observe-water-flow"
    ],
    "grade": "1",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "mapped",
    "kind": "atlas_elevation",
    "spec": {
      "kind": "atlas_elevation",
      "focus": "downhill_flow",
      "family": "ATL-05",
      "title": "Track a trickle downhill",
      "context": "Explore a fictional example. Track a trickle downhill."
    }
  },
  {
    "skillId": "aivo.geography.1.plan-playground-route",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.1.plan-playground-route"
    ],
    "grade": "1",
    "subDomain": "uses-of-geography",
    "family": "ATL-02",
    "status": "mapped",
    "kind": "atlas_route",
    "spec": {
      "kind": "atlas_route",
      "focus": "turn_sequence",
      "family": "ATL-02",
      "title": "Follow a playground path using landmarks",
      "context": "Explore a fictional example. Follow a playground path using landmarks."
    }
  },
  {
    "skillId": "aivo.geography.1.show-weather-choices",
    "universeRefs": [
      "u.geography.aivo.environment-society.1.show-weather-choices"
    ],
    "grade": "1",
    "subDomain": "environment-society",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can pick clothes and an activity that fit the weather shown on my card. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.1.site-class-item",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.1.site-class-item"
    ],
    "grade": "1",
    "subDomain": "uses-of-geography",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "weighted_total",
      "family": "ATL-11",
      "title": "Choose a place for a new classroom item",
      "context": "Choose a spot for a class reading box. Easy reach helps; noise makes reading harder.",
      "scenario": {
        "options": [
          "Door Spot",
          "Window Spot",
          "Wall Spot"
        ],
        "criteria": [
          "easy reach",
          "noise"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.1.sort-goods-services",
    "universeRefs": [
      "u.geography.aivo.human-systems.1.sort-goods-services"
    ],
    "grade": "1",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can put items I can carry in one group and work someone does for me in another. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.1.use-left-right",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.1.use-left-right"
    ],
    "grade": "1",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "position_words",
      "family": "ATL-01",
      "title": "Guide a partner around left and right turns",
      "context": "Explore a fictional example. Guide a partner around left and right turns."
    }
  },
  {
    "skillId": "aivo.geography.10.analyze-coastal-processes",
    "universeRefs": [
      "u.geography.aivo.physical-systems.10.analyze-coastal-processes"
    ],
    "grade": "10",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use maps from different dates to work out why sand is building up in one part of a coast and disappearing in another. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.analyze-resource-dependence",
    "universeRefs": [
      "u.geography.aivo.environment-society.10.analyze-resource-dependence"
    ],
    "grade": "10",
    "subDomain": "environment-society",
    "family": "ATL-08",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a country's export and revenue records to trace how a setback in one commodity can reach households or public services. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.analyze-supranational-region",
    "universeRefs": [
      "u.geography.aivo.places-regions.10.analyze-supranational-region"
    ],
    "grade": "10",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show how rules and trade connect countries in a regional group and where member priorities pull them apart. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.analyze-trade-chokepoints",
    "universeRefs": [
      "u.geography.aivo.human-systems.10.analyze-trade-chokepoints"
    ],
    "grade": "10",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "chokepoint",
      "family": "ATL-08",
      "title": "Find a trade route's weak links",
      "context": "A fictional shipping network has a narrow crossing. Test whether a bypass keeps users linked.",
      "scenario": {
        "chain": [
          "Cargo port",
          "Canal crossing",
          "Inland users"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.10.apply-buffer-analysis",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.10.apply-buffer-analysis"
    ],
    "grade": "10",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "buffer_count",
      "family": "ATL-10",
      "title": "Count what lies inside a distance band",
      "context": "Explore a fictional example. Count what lies inside a distance band."
    }
  },
  {
    "skillId": "aivo.geography.10.classify-adapt-mitigate",
    "universeRefs": [
      "u.geography.aivo.environment-society.10.classify-adapt-mitigate"
    ],
    "grade": "10",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can pick a response that lowers a place's exposure to climate harm and distinguish it from one that lowers the emissions driving warming. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.classify-distribution-pattern",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.10.classify-distribution-pattern"
    ],
    "grade": "10",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can separate grouped, spread-out, and line-shaped patterns on maps and offer a possible explanation for each. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.compare-density-totals",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.10.compare-density-totals"
    ],
    "grade": "10",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "density",
      "family": "ATL-01",
      "title": "Put population and area on a fair footing",
      "context": "Explore a fictional example. Put population and area on a fair footing."
    }
  },
  {
    "skillId": "aivo.geography.10.compare-mental-maps",
    "universeRefs": [
      "u.geography.aivo.places-regions.10.compare-mental-maps"
    ],
    "grade": "10",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can study two people's accounts of the same area and connect what they notice or leave out to the routes or purposes they describe. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.compare-urban-models",
    "universeRefs": [
      "u.geography.aivo.human-systems.10.compare-urban-models"
    ],
    "grade": "10",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use two city layouts as competing explanations for where homes and jobs cluster and show where the better model breaks down. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.conduct-field-survey",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.10.conduct-field-survey"
    ],
    "grade": "10",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can run a small location survey with a common counting rule and use my map to explain a pattern the survey can support. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.diagram-cycle-coupling",
    "universeRefs": [
      "u.geography.aivo.physical-systems.10.diagram-cycle-coupling"
    ],
    "grade": "10",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can draw where water movement changes the path carbon takes and show how two human activities can alter those links. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.evaluate-coastal-defense",
    "universeRefs": [
      "u.geography.aivo.environment-society.10.evaluate-coastal-defense"
    ],
    "grade": "10",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can advise a shoreline community on two ways to handle flooding after checking which people and places each option protects. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.evaluate-policy-spatially",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.10.evaluate-policy-spatially"
    ],
    "grade": "10",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a map and a service rule to check which residents gain access after a public change and who remains outside its reach. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.explain-enso-effects",
    "universeRefs": [
      "u.geography.aivo.physical-systems.10.explain-enso-effects"
    ],
    "grade": "10",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare weather during one El Niño with usual conditions and find places that did and did not fit the broader pattern. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.probe-region-averages",
    "universeRefs": [
      "u.geography.aivo.places-regions.10.probe-region-averages"
    ],
    "grade": "10",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "average_hides_variation",
      "family": "ATL-09",
      "title": "Find the variation inside a regional average",
      "context": "The member table records tree-cover percentages. Compare the range with what a regional average could hide.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.10.project-population-change",
    "universeRefs": [
      "u.geography.aivo.human-systems.10.project-population-change"
    ],
    "grade": "10",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can move today's age groups ahead one decade and estimate what their changing sizes could mean for schools or services. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.10.run-site-selection",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.10.run-site-selection"
    ],
    "grade": "10",
    "subDomain": "uses-of-geography",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "weighted_total",
      "family": "ATL-11",
      "title": "Rank locations for a proposed facility",
      "context": "Compare fictional sites with a stated five-point classroom rule. Higher access and lower cost are preferred in this example.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.11.analyze-feedback-loops",
    "universeRefs": [
      "u.geography.aivo.physical-systems.11.analyze-feedback-loops"
    ],
    "grade": "11",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can trace a climate change through two feedback loops and tell which loop makes the original change larger or smaller. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.analyze-place-branding",
    "universeRefs": [
      "u.geography.aivo.places-regions.11.analyze-place-branding"
    ],
    "grade": "11",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare what a city advertises about itself with what maps and records show about everyday life there. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.analyze-urban-change",
    "universeRefs": [
      "u.geography.aivo.human-systems.11.analyze-urban-change"
    ],
    "grade": "11",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare housing and household records over time to see who may be gaining or losing access to a neighborhood. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.assess-resource-geopolitics",
    "universeRefs": [
      "u.geography.aivo.human-systems.11.assess-resource-geopolitics"
    ],
    "grade": "11",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show how the location of a river intake or energy route changes the options two governments have when they disagree. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.audit-sustainability-claims",
    "universeRefs": [
      "u.geography.aivo.environment-society.11.audit-sustainability-claims"
    ],
    "grade": "11",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can find out what a high sustainability score rewards and test whether it overlooks a cost that would change my judgment. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.critique-published-forecast",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.11.critique-published-forecast"
    ],
    "grade": "11",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can review a published forecast by tracing its assumptions and testing an earlier prediction against observations from the same place. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.debate-region-definition",
    "universeRefs": [
      "u.geography.aivo.places-regions.11.debate-region-definition"
    ],
    "grade": "11",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can defend where to draw a boundary for a stated purpose and respond to evidence for a different line. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.design-geographic-inquiry",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.11.design-geographic-inquiry"
    ],
    "grade": "11",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can choose a way to collect and test location evidence for an inquiry I design. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.diagram-regional-linkages",
    "universeRefs": [
      "u.geography.aivo.places-regions.11.diagram-regional-linkages"
    ],
    "grade": "11",
    "subDomain": "places-regions",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "chokepoint",
      "family": "ATL-08",
      "title": "Locate the weak links in a region",
      "context": "A fictional region depends on links between farms, a market, and homes. Test a broken link.",
      "scenario": {
        "chain": [
          "Pine Farm",
          "River Market",
          "Hill Homes"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.11.evaluate-climate-evidence",
    "universeRefs": [
      "u.geography.aivo.physical-systems.11.evaluate-climate-evidence"
    ],
    "grade": "11",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can judge which climate records are strongest for a question by checking the time span, resolution, and assumptions of each one. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.evaluate-map-bias",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.11.evaluate-map-bias"
    ],
    "grade": "11",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show how changing a map's projection, symbols, or breaks changes the impression it gives about the same data. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.evaluate-migration-policy",
    "universeRefs": [
      "u.geography.aivo.human-systems.11.evaluate-migration-policy"
    ],
    "grade": "11",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can check whether a migration rule met one of its aims and use the results to propose a specific adjustment. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.join-attribute-data",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.11.join-attribute-data"
    ],
    "grade": "11",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "join_records",
      "family": "ATL-10",
      "title": "Join a table to a map without losing records",
      "context": "Explore a fictional example. Join a table to a map without losing records."
    }
  },
  {
    "skillId": "aivo.geography.11.model-hazard-risk",
    "universeRefs": [
      "u.geography.aivo.physical-systems.11.model-hazard-risk"
    ],
    "grade": "11",
    "subDomain": "physical-systems",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "risk_index",
      "family": "ATL-11",
      "title": "Rate the risk to a specific place",
      "context": "Compare fictional places with a labelled classroom index: hazard times exposure times vulnerability. It is not a prediction.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.11.model-land-scenarios",
    "universeRefs": [
      "u.geography.aivo.environment-society.11.model-land-scenarios"
    ],
    "grade": "11",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can put two proposed land plans on the same map and work out how each could change runoff, habitat, and employment. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.run-cost-benefit",
    "universeRefs": [
      "u.geography.aivo.environment-society.11.run-cost-benefit"
    ],
    "grade": "11",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "cost_benefit_who_pays",
      "family": "ATL-11",
      "title": "Track who pays for an environmental rule",
      "context": "A fictional land-use rule has different costs and benefits for residents and builders. Keep each group's row visible.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.11.test-historical-whatif",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.11.test-historical-whatif"
    ],
    "grade": "11",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use routes and barriers that existed at the time to judge what might have changed if a historical project had never happened. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.11.weight-site-criteria",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.11.weight-site-criteria"
    ],
    "grade": "11",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "rank_change_when_weights_change",
      "family": "ATL-11",
      "title": "Compare sites when priorities differ",
      "context": "Compare fictional sites with a stated five-point classroom rule. Higher access and lower cost are preferred in this example.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.12.argue-place-distinctiveness",
    "universeRefs": [
      "u.geography.aivo.places-regions.12.argue-place-distinctiveness"
    ],
    "grade": "12",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can explain what sets one place apart using a fair comparison and evidence that also shows where my claim has limits. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.assess-data-quality",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.12.assess-data-quality"
    ],
    "grade": "12",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "data_quality",
      "family": "ATL-10",
      "title": "Decide whether a spatial dataset is fit to use",
      "context": "Explore a fictional example. Decide whether a spatial dataset is fit to use."
    }
  },
  {
    "skillId": "aivo.geography.12.brief-decision-makers",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.12.brief-decision-makers"
    ],
    "grade": "12",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can give a decision maker a clear recommendation from a map or data table and show where the evidence leaves room for doubt. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.construct-own-regions",
    "universeRefs": [
      "u.geography.aivo.places-regions.12.construct-own-regions"
    ],
    "grade": "12",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can group parts of a continent using a method someone else can repeat and show how the groups change if I value one measure more. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.critique-development-indicators",
    "universeRefs": [
      "u.geography.aivo.human-systems.12.critique-development-indicators"
    ],
    "grade": "12",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use several measures to assess living conditions and explain why a strong result on one can hide a weak result on another. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.critique-model-forecast",
    "universeRefs": [
      "u.geography.aivo.physical-systems.12.critique-model-forecast"
    ],
    "grade": "12",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can read a flood or climate model's output and check which forecast conclusions depend on choices the modeler made. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.defend-project-position",
    "universeRefs": [
      "u.geography.aivo.environment-society.12.defend-project-position"
    ],
    "grade": "12",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can take a position on a proposed project that connects the local evidence to my judgment and answers the strongest objection. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.defend-risk-argument",
    "universeRefs": [
      "u.geography.aivo.physical-systems.12.defend-risk-argument"
    ],
    "grade": "12",
    "subDomain": "physical-systems",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "risk_index",
      "family": "ATL-11",
      "title": "Choose a region's priority physical risk",
      "context": "Compare fictional places with a labelled classroom index: hazard times exposure times vulnerability. It is not a prediction.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.12.design-gis-workflow",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.12.design-gis-workflow"
    ],
    "grade": "12",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can write a sequence of map and data steps that someone else could follow to answer the same place-based question. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.design-sustainability-plan",
    "universeRefs": [
      "u.geography.aivo.environment-society.12.design-sustainability-plan"
    ],
    "grade": "12",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can turn a community's environmental priority into targets people can track and connect each target to an action someone can take. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.evaluate-global-agreement",
    "universeRefs": [
      "u.geography.aivo.environment-society.12.evaluate-global-agreement"
    ],
    "grade": "12",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can check whether an international pact's rules and follow-up make it likely to deliver the changes its members promised. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.forecast-region-futures",
    "universeRefs": [
      "u.geography.aivo.places-regions.12.forecast-region-futures"
    ],
    "grade": "12",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use evidence about current changes to outline where a region might be in twenty years and identify what could send it in another direction. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.forecast-urban-futures",
    "universeRefs": [
      "u.geography.aivo.human-systems.12.forecast-urban-futures"
    ],
    "grade": "12",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use population and job trends to sketch how a metro area could grow by mid-century and show what might change that path. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.judge-cooperation-case",
    "universeRefs": [
      "u.geography.aivo.human-systems.12.judge-cooperation-case"
    ],
    "grade": "12",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can judge why a cross-border arrangement keeps working or breaks down by looking at what partners gain and how disputes are handled. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.present-spatial-findings",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.12.present-spatial-findings"
    ],
    "grade": "12",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can share a spatial finding in a form my audience can use and link each conclusion to the map or table it comes from. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.run-capstone-inquiry",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.12.run-capstone-inquiry"
    ],
    "grade": "12",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can carry a location question through data collection and analysis to a recommendation that a real audience can use. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.synthesize-region-systems",
    "universeRefs": [
      "u.geography.aivo.physical-systems.12.synthesize-region-systems"
    ],
    "grade": "12",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can build a region profile that shows how water, relief, climate, and living things shape one another. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.12.weigh-geospatial-ethics",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.12.weigh-geospatial-ethics"
    ],
    "grade": "12",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can judge who may be exposed when location data is collected or shared and choose two changes that reduce the risk. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.ask-place-history",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.2.ask-place-history"
    ],
    "grade": "2",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use two question cards to learn what a nearby place used to be like and share one thing I found. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.compare-culture-traditions",
    "universeRefs": [
      "u.geography.aivo.human-systems.2.compare-culture-traditions"
    ],
    "grade": "2",
    "subDomain": "human-systems",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can share a tradition I know and choose a picture that shows how another group does something similar. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.compare-two-communities",
    "universeRefs": [
      "u.geography.aivo.places-regions.2.compare-two-communities"
    ],
    "grade": "2",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "sharpest_contrast",
      "family": "ATL-09",
      "title": "Compare daily places in two communities",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.2.demo-erosion-model",
    "universeRefs": [
      "u.geography.aivo.physical-systems.2.demo-erosion-model"
    ],
    "grade": "2",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "mapped",
    "kind": "atlas_elevation",
    "spec": {
      "kind": "atlas_elevation",
      "focus": "erosion_deposition",
      "family": "ATL-05",
      "title": "Compare a stream tray before and after water moves",
      "context": "Explore a fictional example. Compare a stream tray before and after water moves."
    }
  },
  {
    "skillId": "aivo.geography.2.explain-town-location",
    "universeRefs": [
      "u.geography.aivo.human-systems.2.explain-town-location"
    ],
    "grade": "2",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show why a place where people can switch routes is a good spot for a town to grow. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.find-resources-in-objects",
    "universeRefs": [
      "u.geography.aivo.environment-society.2.find-resources-in-objects"
    ],
    "grade": "2",
    "subDomain": "environment-society",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "order_stages",
      "family": "ATL-08",
      "title": "Trace several materials inside one object",
      "context": "Follow materials through a fictional production network. Each arrow shows where an input goes next.",
      "scenario": {
        "chain": [
          "Trees",
          "Paper mill",
          "Book shop"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.2.locate-grid-square",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.2.locate-grid-square"
    ],
    "grade": "2",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "grid_reference",
      "family": "ATL-01",
      "title": "Find a place from its map grid address",
      "context": "Explore a fictional example. Find a place from its map grid address."
    }
  },
  {
    "skillId": "aivo.geography.2.match-habitat-needs",
    "universeRefs": [
      "u.geography.aivo.physical-systems.2.match-habitat-needs"
    ],
    "grade": "2",
    "subDomain": "physical-systems",
    "family": "ATL-06",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can choose where a plant or animal can get what it needs and mark the feature that helps it. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.name-continents-oceans",
    "universeRefs": [
      "u.geography.aivo.places-regions.2.name-continents-oceans"
    ],
    "grade": "2",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "unresolved",
    "reason": "Needs a globe/continent scene and clarification of the fictional-place-only rule for objectives requiring named real continents and oceans."
  },
  {
    "skillId": "aivo.geography.2.plan-class-saving",
    "universeRefs": [
      "u.geography.aivo.environment-society.2.plan-class-saving"
    ],
    "grade": "2",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can build a two-step waste-saving plan and use a chart to see whether our class followed it. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.sequence-place-changes",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.2.sequence-place-changes"
    ],
    "grade": "2",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can arrange pictures of the same place from earliest to latest and point to a clue for my order. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.sequence-water-cycle",
    "universeRefs": [
      "u.geography.aivo.physical-systems.2.sequence-water-cycle"
    ],
    "grade": "2",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use arrows to connect pictures of water going into the air, forming clouds, falling, and gathering again. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.sort-community-types",
    "universeRefs": [
      "u.geography.aivo.places-regions.2.sort-community-types"
    ],
    "grade": "2",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can choose whether a scene looks like a city, suburb, or rural area and show the clue I used. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.2.spot-land-changes",
    "universeRefs": [
      "u.geography.aivo.environment-society.2.spot-land-changes"
    ],
    "grade": "2",
    "subDomain": "environment-society",
    "family": "ATL-06",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "land_cover_change",
      "family": "ATL-06",
      "title": "Find new changes in the same landscape",
      "context": "Explore a fictional example. Find new changes in the same landscape."
    }
  },
  {
    "skillId": "aivo.geography.2.test-shorter-route",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.2.test-shorter-route"
    ],
    "grade": "2",
    "subDomain": "uses-of-geography",
    "family": "ATL-02",
    "status": "mapped",
    "kind": "atlas_route",
    "spec": {
      "kind": "atlas_route",
      "focus": "shortest_by_distance",
      "family": "ATL-02",
      "title": "Check which route is shorter",
      "context": "Explore a fictional example. Check which route is shorter."
    }
  },
  {
    "skillId": "aivo.geography.2.trace-neighborhood-route",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.2.trace-neighborhood-route"
    ],
    "grade": "2",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-02",
    "status": "mapped",
    "kind": "atlas_route",
    "spec": {
      "kind": "atlas_route",
      "focus": "turn_sequence",
      "family": "ATL-02",
      "title": "Put neighborhood turns in travel order",
      "context": "Explore a fictional example. Put neighborhood turns in travel order."
    }
  },
  {
    "skillId": "aivo.geography.2.trace-product-journey",
    "universeRefs": [
      "u.geography.aivo.human-systems.2.trace-product-journey"
    ],
    "grade": "2",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "order_stages",
      "family": "ATL-08",
      "title": "Put a product's stops in travel order",
      "context": "Follow materials through a fictional production network. Each arrow shows where an input goes next.",
      "scenario": {
        "chain": [
          "Trees",
          "Paper mill",
          "Book shop"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.2.use-cardinal-directions",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.2.use-cardinal-directions"
    ],
    "grade": "2",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "cardinal_direction",
      "family": "ATL-01",
      "title": "Find the compass direction from one place to another",
      "context": "Explore a fictional example. Find the compass direction from one place to another."
    }
  },
  {
    "skillId": "aivo.geography.3.choose-garden-site",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.3.choose-garden-site"
    ],
    "grade": "3",
    "subDomain": "uses-of-geography",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "weighted_total",
      "family": "ATL-11",
      "title": "Choose a place for a school garden",
      "context": "Choose a pretend school garden site. This classroom rule values sunlight and a short walk.",
      "scenario": {
        "options": [
          "Sunny Plot",
          "Wall Plot",
          "Gate Plot"
        ],
        "criteria": [
          "sunlight",
          "walking cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.3.compare-home-region",
    "universeRefs": [
      "u.geography.aivo.places-regions.3.compare-home-region"
    ],
    "grade": "3",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "sharpest_contrast",
      "family": "ATL-09",
      "title": "Compare my region with a farther one",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.3.compare-map-globe",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.3.compare-map-globe"
    ],
    "grade": "3",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can match a landmass on a round model and a flat map and show how its appearance changes. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.compare-two-biomes",
    "universeRefs": [
      "u.geography.aivo.physical-systems.3.compare-two-biomes"
    ],
    "grade": "3",
    "subDomain": "physical-systems",
    "family": "ATL-06",
    "status": "mapped",
    "kind": "atlas_climate_chart",
    "spec": {
      "kind": "atlas_climate_chart",
      "focus": "biome_match",
      "family": "ATL-06",
      "title": "Compare conditions in two biomes",
      "context": "Explore a fictional example. Compare conditions in two biomes."
    }
  },
  {
    "skillId": "aivo.geography.3.compare-with-scale",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.3.compare-with-scale"
    ],
    "grade": "3",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "scale_distance",
      "family": "ATL-01",
      "title": "Compare distances with a map scale",
      "context": "Explore a fictional example. Compare distances with a map scale."
    }
  },
  {
    "skillId": "aivo.geography.3.explain-community-change",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.3.explain-community-change"
    ],
    "grade": "3",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show how a nearby place changed and point to a source that tells me what came before. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.explain-dam-changes",
    "universeRefs": [
      "u.geography.aivo.environment-society.3.explain-dam-changes"
    ],
    "grade": "3",
    "subDomain": "environment-society",
    "family": "ATL-05",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a river model to trace what changes for fish, farms, and homes after a barrier goes across it. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.explain-river-shaping",
    "universeRefs": [
      "u.geography.aivo.physical-systems.3.explain-river-shaping"
    ],
    "grade": "3",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "mapped",
    "kind": "atlas_elevation",
    "spec": {
      "kind": "atlas_elevation",
      "focus": "erosion_deposition",
      "family": "ATL-05",
      "title": "Connect river movement to valleys and deltas",
      "context": "Explore a fictional example. Connect river movement to valleys and deltas."
    }
  },
  {
    "skillId": "aivo.geography.3.group-region-traits",
    "universeRefs": [
      "u.geography.aivo.places-regions.3.group-region-traits"
    ],
    "grade": "3",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "region_type",
      "family": "ATL-09",
      "title": "Group places using a shared feature",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.3.lay-out-event",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.3.lay-out-event"
    ],
    "grade": "3",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can place stations on a map so visitors can move between them and find what they need. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.map-community-land-use",
    "universeRefs": [
      "u.geography.aivo.human-systems.3.map-community-land-use"
    ],
    "grade": "3",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can add places for work, play, and home to a community map and use route clues to find its busiest spot. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.map-state-landforms",
    "universeRefs": [
      "u.geography.aivo.places-regions.3.map-state-landforms"
    ],
    "grade": "3",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a relief map to show where two or more large kinds of land appear in a state. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.match-homes-climate",
    "universeRefs": [
      "u.geography.aivo.environment-society.3.match-homes-climate"
    ],
    "grade": "3",
    "subDomain": "environment-society",
    "family": "ATL-06",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can choose a building feature that helps in a given climate and show what problem it solves. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.sort-push-pull",
    "universeRefs": [
      "u.geography.aivo.human-systems.3.sort-push-pull"
    ],
    "grade": "3",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "mapped",
    "kind": "atlas_population",
    "spec": {
      "kind": "atlas_population",
      "focus": "push_pull_sort",
      "family": "ATL-07",
      "title": "Sort reasons for moving in two directions",
      "context": "Explore a fictional example. Sort reasons for moving in two directions."
    }
  },
  {
    "skillId": "aivo.geography.3.sort-renewable-nonrenewable",
    "universeRefs": [
      "u.geography.aivo.environment-society.3.sort-renewable-nonrenewable"
    ],
    "grade": "3",
    "subDomain": "environment-society",
    "family": "ATL-08",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can tell which sources can be renewed on human timescales by checking how long it takes them to return. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.sort-weather-climate",
    "universeRefs": [
      "u.geography.aivo.physical-systems.3.sort-weather-climate"
    ],
    "grade": "3",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "mapped",
    "kind": "atlas_climate_chart",
    "spec": {
      "kind": "atlas_climate_chart",
      "focus": "weather_vs_climate",
      "family": "ATL-04",
      "title": "Tell a day's weather from a long pattern",
      "context": "Explore a fictional example. Tell a day's weather from a long pattern."
    }
  },
  {
    "skillId": "aivo.geography.3.trace-culture-sharing",
    "universeRefs": [
      "u.geography.aivo.human-systems.3.trace-culture-sharing"
    ],
    "grade": "3",
    "subDomain": "human-systems",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can put the stops of a food, word, or game on a map and show how someone carried it onward. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.3.use-intermediate-directions",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.3.use-intermediate-directions"
    ],
    "grade": "3",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "intermediate_direction",
      "family": "ATL-01",
      "title": "Use directions between compass points",
      "context": "Explore a fictional example. Use directions between compass points."
    }
  },
  {
    "skillId": "aivo.geography.4.compare-past-present-maps",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.4.compare-past-present-maps"
    ],
    "grade": "4",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can line up maps from two times, show what changed, and use another clue to suggest why. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.contrast-place-views",
    "universeRefs": [
      "u.geography.aivo.places-regions.4.contrast-place-views"
    ],
    "grade": "4",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show why people using the same place for different purposes can notice different things. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.describe-cultural-region",
    "universeRefs": [
      "u.geography.aivo.places-regions.4.describe-cultural-region"
    ],
    "grade": "4",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "fits_two_regions",
      "family": "ATL-09",
      "title": "Describe a cultural pattern without drawing a hard line",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.4.estimate-distance-scale",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.4.estimate-distance-scale"
    ],
    "grade": "4",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "scale_distance",
      "family": "ATL-01",
      "title": "Turn a measured map line into real distance",
      "context": "Explore a fictional example. Turn a measured map line into real distance."
    }
  },
  {
    "skillId": "aivo.geography.4.explain-settlement-sites",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.4.explain-settlement-sites"
    ],
    "grade": "4",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a map of earlier settlements to show how water, soil, or paths made one place useful to its residents. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.identify-country-regions",
    "universeRefs": [
      "u.geography.aivo.places-regions.4.identify-country-regions"
    ],
    "grade": "4",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can find the main areas shown on a country's regional map and describe the feature used to group each one. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.link-climate-foodweb",
    "universeRefs": [
      "u.geography.aivo.physical-systems.4.link-climate-foodweb"
    ],
    "grade": "4",
    "subDomain": "physical-systems",
    "family": "ATL-06",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "cascade",
      "family": "ATL-06",
      "title": "Trace two food-web effects of less rain",
      "context": "Less rain can affect grass and the animals that eat it. Trace possible effects, not a certain forecast.",
      "scenario": {
        "chain": [
          "Rain",
          "Grass",
          "Grazers"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.4.link-regions-trade",
    "universeRefs": [
      "u.geography.aivo.human-systems.4.link-regions-trade"
    ],
    "grade": "4",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "order_stages",
      "family": "ATL-08",
      "title": "Show why two regions exchange goods",
      "context": "Follow materials through a fictional production network. Each arrow shows where an input goes next.",
      "scenario": {
        "chain": [
          "Trees",
          "Paper mill",
          "Book shop"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.4.link-trees-erosion",
    "universeRefs": [
      "u.geography.aivo.environment-society.4.link-trees-erosion"
    ],
    "grade": "4",
    "subDomain": "environment-society",
    "family": "ATL-06",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use matching slopes to test what happens to the soil when the plant cover is gone. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.make-hazard-plan",
    "universeRefs": [
      "u.geography.aivo.environment-society.4.make-hazard-plan"
    ],
    "grade": "4",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use our local safety guidance to choose a safe action, supplies, and a contact or meeting point. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.map-quake-volcano-pattern",
    "universeRefs": [
      "u.geography.aivo.physical-systems.4.map-quake-volcano-pattern"
    ],
    "grade": "4",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can plot locations to see where earthquakes and volcanoes make a belt and where there are events away from it. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.map-settlement-growth",
    "universeRefs": [
      "u.geography.aivo.human-systems.4.map-settlement-growth"
    ],
    "grade": "4",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can follow several stages of settlement in a region and point to evidence for why people chose those places. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.name-hemispheres",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.4.name-hemispheres"
    ],
    "grade": "4",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_lat_long",
    "spec": {
      "kind": "atlas_lat_long",
      "focus": "hemisphere",
      "family": "ATL-01",
      "title": "Locate a continent on Earth's halves",
      "context": "Explore a fictional example. Locate a continent on Earth's halves."
    }
  },
  {
    "skillId": "aivo.geography.4.pick-right-map",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.4.pick-right-map"
    ],
    "grade": "4",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can decide whether I need a road, landform, or boundary map by checking what information each shows. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.plan-trip-route",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.4.plan-trip-route"
    ],
    "grade": "4",
    "subDomain": "uses-of-geography",
    "family": "ATL-02",
    "status": "mapped",
    "kind": "atlas_route",
    "spec": {
      "kind": "atlas_route",
      "focus": "shortest_by_distance",
      "family": "ATL-02",
      "title": "Plan a trip in stops and distances",
      "context": "Explore a fictional example. Plan a trip in stops and distances."
    }
  },
  {
    "skillId": "aivo.geography.4.read-population-map",
    "universeRefs": [
      "u.geography.aivo.human-systems.4.read-population-map"
    ],
    "grade": "4",
    "subDomain": "human-systems",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "density",
      "family": "ATL-01",
      "title": "Find where residents concentrate",
      "context": "Explore a fictional example. Find where residents concentrate."
    }
  },
  {
    "skillId": "aivo.geography.4.read-resource-map",
    "universeRefs": [
      "u.geography.aivo.environment-society.4.read-resource-map"
    ],
    "grade": "4",
    "subDomain": "environment-society",
    "family": "ATL-08",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can read a resource map to see which products come from a region and where several producers are close together. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.4.trace-watershed-drainage",
    "universeRefs": [
      "u.geography.aivo.physical-systems.4.trace-watershed-drainage"
    ],
    "grade": "4",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "mapped",
    "kind": "atlas_elevation",
    "spec": {
      "kind": "atlas_elevation",
      "focus": "watershed_outlet",
      "family": "ATL-05",
      "title": "Find which water drains to the same outlet",
      "context": "Explore a fictional example. Find which water drains to the same outlet."
    }
  },
  {
    "skillId": "aivo.geography.5.classify-earth-processes",
    "universeRefs": [
      "u.geography.aivo.physical-systems.5.classify-earth-processes"
    ],
    "grade": "5",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "mapped",
    "kind": "atlas_elevation",
    "spec": {
      "kind": "atlas_elevation",
      "focus": "erosion_deposition",
      "family": "ATL-05",
      "title": "Tell where the land builds up or wears away",
      "context": "Explore a fictional example. Tell where the land builds up or wears away."
    }
  },
  {
    "skillId": "aivo.geography.5.compare-immigration-waves",
    "universeRefs": [
      "u.geography.aivo.human-systems.5.compare-immigration-waves"
    ],
    "grade": "5",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show how two groups' routes, reasons, and destinations differed in two periods of migration. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.5.compare-region-traits",
    "universeRefs": [
      "u.geography.aivo.places-regions.5.compare-region-traits"
    ],
    "grade": "5",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "sharpest_contrast",
      "family": "ATL-09",
      "title": "Compare physical and daily-life traits across regions",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.5.describe-land-reclamation",
    "universeRefs": [
      "u.geography.aivo.environment-society.5.describe-land-reclamation"
    ],
    "grade": "5",
    "subDomain": "environment-society",
    "family": "ATL-06",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "land_cover_change",
      "family": "ATL-06",
      "title": "Read a reclaimed landscape",
      "context": "Explore a fictional example. Read a reclaimed landscape."
    }
  },
  {
    "skillId": "aivo.geography.5.explain-city-growth",
    "universeRefs": [
      "u.geography.aivo.human-systems.5.explain-city-growth"
    ],
    "grade": "5",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can connect a city's growth at two points to evidence about the routes or work that drew people there. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.5.explain-fuzzy-boundaries",
    "universeRefs": [
      "u.geography.aivo.places-regions.5.explain-fuzzy-boundaries"
    ],
    "grade": "5",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "fits_two_regions",
      "family": "ATL-09",
      "title": "Find a place that fits two regions",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.5.explain-resource-trade",
    "universeRefs": [
      "u.geography.aivo.environment-society.5.explain-resource-trade"
    ],
    "grade": "5",
    "subDomain": "environment-society",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "order_stages",
      "family": "ATL-08",
      "title": "Connect source and user regions",
      "context": "Follow materials through a fictional production network. Each arrow shows where an input goes next.",
      "scenario": {
        "chain": [
          "Trees",
          "Paper mill",
          "Book shop"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.5.link-geography-history",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.5.link-geography-history"
    ],
    "grade": "5",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a map to show how a feature of the land or routes helped shape what happened in one past event. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.5.locate-world-regions",
    "universeRefs": [
      "u.geography.aivo.places-regions.5.locate-world-regions"
    ],
    "grade": "5",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can point to several world regions and place two countries within each named region using a stated map scheme. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.5.map-school-issue",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.5.map-school-issue"
    ],
    "grade": "5",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can tally an issue by location and use the same map symbols to show where it happens most often. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.5.rate-park-sites",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.5.rate-park-sites"
    ],
    "grade": "5",
    "subDomain": "uses-of-geography",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "weighted_total",
      "family": "ATL-11",
      "title": "Score possible park sites",
      "context": "Compare fictional sites with a stated five-point classroom rule. Higher access and lower cost are preferred in this example.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.5.read-elevation-map",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.5.read-elevation-map"
    ],
    "grade": "5",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-03",
    "status": "mapped",
    "kind": "atlas_elevation",
    "spec": {
      "kind": "atlas_elevation",
      "focus": "total_climb",
      "family": "ATL-03",
      "title": "Compare how high two routes climb",
      "context": "Explore a fictional example. Compare how high two routes climb."
    }
  },
  {
    "skillId": "aivo.geography.5.relate-latitude-climate",
    "universeRefs": [
      "u.geography.aivo.physical-systems.5.relate-latitude-climate"
    ],
    "grade": "5",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "mapped",
    "kind": "atlas_climate_chart",
    "spec": {
      "kind": "atlas_climate_chart",
      "focus": "latitude_warmth",
      "family": "ATL-04",
      "title": "Test latitude as a clue to warmth",
      "context": "Explore a fictional example. Test latitude as a clue to warmth."
    }
  },
  {
    "skillId": "aivo.geography.5.sketch-mental-map",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.5.sketch-mental-map"
    ],
    "grade": "5",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "grid_reference",
      "family": "ATL-01",
      "title": "Place major features from memory",
      "context": "Explore a fictional example. Place major features from memory."
    }
  },
  {
    "skillId": "aivo.geography.5.trace-ocean-currents",
    "universeRefs": [
      "u.geography.aivo.physical-systems.5.trace-ocean-currents"
    ],
    "grade": "5",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can trace warm and cold currents and connect one of each to a coast it passes. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.5.track-cultural-diffusion",
    "universeRefs": [
      "u.geography.aivo.human-systems.5.track-cultural-diffusion"
    ],
    "grade": "5",
    "subDomain": "human-systems",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can follow a cultural practice through several places and identify how one stop changed the way it spread. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.5.use-latitude-longitude",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.5.use-latitude-longitude"
    ],
    "grade": "5",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_lat_long",
    "spec": {
      "kind": "atlas_lat_long",
      "focus": "locate_point",
      "family": "ATL-01",
      "title": "Find a location from latitude and longitude",
      "context": "Explore a fictional example. Find a location from latitude and longitude."
    }
  },
  {
    "skillId": "aivo.geography.5.weigh-farming-impacts",
    "universeRefs": [
      "u.geography.aivo.environment-society.5.weigh-farming-impacts"
    ],
    "grade": "5",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "cost_benefit_who_pays",
      "family": "ATL-11",
      "title": "Weigh the gains and costs of a farm practice",
      "context": "A fictional land-use rule has different costs and benefits for residents and builders. Keep each group's row visible.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.6.analyze-migration-case",
    "universeRefs": [
      "u.geography.aivo.human-systems.6.analyze-migration-case"
    ],
    "grade": "6",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "mapped",
    "kind": "atlas_population",
    "spec": {
      "kind": "atlas_population",
      "focus": "push_pull_sort",
      "family": "ATL-07",
      "title": "Find forces and barriers in a migration case",
      "context": "Explore a fictional example. Find forces and barriers in a migration case."
    }
  },
  {
    "skillId": "aivo.geography.6.apply-carrying-capacity",
    "universeRefs": [
      "u.geography.aivo.environment-society.6.apply-carrying-capacity"
    ],
    "grade": "6",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "carrying_capacity",
      "family": "ATL-11",
      "title": "Check whether a resource can keep up",
      "context": "A fictional shared resource has a fixed yearly supply. Check when growing annual demand first exceeds it.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.6.calculate-population-density",
    "universeRefs": [
      "u.geography.aivo.human-systems.6.calculate-population-density"
    ],
    "grade": "6",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "mapped",
    "kind": "atlas_population",
    "spec": {
      "kind": "atlas_population",
      "focus": "density",
      "family": "ATL-07",
      "title": "Calculate how much space populations share",
      "context": "Explore a fictional example. Calculate how much space populations share."
    }
  },
  {
    "skillId": "aivo.geography.6.classify-region-types",
    "universeRefs": [
      "u.geography.aivo.places-regions.6.classify-region-types"
    ],
    "grade": "6",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "region_type",
      "family": "ATL-09",
      "title": "Tell three ways a region can be defined",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.6.classify-settlement-patterns",
    "universeRefs": [
      "u.geography.aivo.human-systems.6.classify-settlement-patterns"
    ],
    "grade": "6",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can recognize whether buildings bunch together, spread out, or follow a line and look for a reason the pattern formed. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.combine-source-types",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.6.combine-source-types"
    ],
    "grade": "6",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use three kinds of records to check an idea about the same location and track which detail came from each. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.compare-arid-adaptations",
    "universeRefs": [
      "u.geography.aivo.environment-society.6.compare-arid-adaptations"
    ],
    "grade": "6",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show what two communities do to find and save water and why each method suits its setting. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.compare-projections",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.6.compare-projections"
    ],
    "grade": "6",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_lat_long",
    "spec": {
      "kind": "atlas_lat_long",
      "focus": "projection_stretch",
      "family": "ATL-01",
      "title": "Compare two ways to flatten Earth",
      "context": "Explore a fictional example. Compare two ways to flatten Earth."
    }
  },
  {
    "skillId": "aivo.geography.6.debate-land-use",
    "universeRefs": [
      "u.geography.aivo.environment-society.6.debate-land-use"
    ],
    "grade": "6",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can explain why two groups could make different choices about the same parcel using facts each would find relevant. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.describe-functional-region",
    "universeRefs": [
      "u.geography.aivo.places-regions.6.describe-functional-region"
    ],
    "grade": "6",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "region_type",
      "family": "ATL-09",
      "title": "Draw a region around its connections",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.6.explain-biome-location",
    "universeRefs": [
      "u.geography.aivo.physical-systems.6.explain-biome-location"
    ],
    "grade": "6",
    "subDomain": "physical-systems",
    "family": "ATL-06",
    "status": "mapped",
    "kind": "atlas_climate_chart",
    "spec": {
      "kind": "atlas_climate_chart",
      "focus": "biome_match",
      "family": "ATL-06",
      "title": "Explain why a biome occurs in a place",
      "context": "Explore a fictional example. Explain why a biome occurs in a place."
    }
  },
  {
    "skillId": "aivo.geography.6.explain-trade-route",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.6.explain-trade-route"
    ],
    "grade": "6",
    "subDomain": "uses-of-geography",
    "family": "ATL-02",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can follow a historical trade route and show why travelers took it instead of a path with harder obstacles. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.link-plates-landforms",
    "universeRefs": [
      "u.geography.aivo.physical-systems.6.link-plates-landforms"
    ],
    "grade": "6",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use arrows showing how plates move to explain why trenches, ridges, or mountains form at different boundaries. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.plot-coordinate-route",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.6.plot-coordinate-route"
    ],
    "grade": "6",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-02",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can record the coordinates of each stop so another person can follow my route in the right order. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.read-climate-graph",
    "universeRefs": [
      "u.geography.aivo.physical-systems.6.read-climate-graph"
    ],
    "grade": "6",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "mapped",
    "kind": "atlas_climate_chart",
    "spec": {
      "kind": "atlas_climate_chart",
      "focus": "annual_range",
      "family": "ATL-04",
      "title": "Read a climate chart through the year",
      "context": "Explore a fictional example. Read a climate chart through the year."
    }
  },
  {
    "skillId": "aivo.geography.6.read-density-map",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.6.read-density-map"
    ],
    "grade": "6",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "density",
      "family": "ATL-01",
      "title": "Read concentration from population symbols",
      "context": "Explore a fictional example. Read concentration from population symbols."
    }
  },
  {
    "skillId": "aivo.geography.6.recommend-school-fix",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.6.recommend-school-fix"
    ],
    "grade": "6",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can turn location counts into a specific change for one part of school and explain why that spot comes first. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.6.track-boundary-change",
    "universeRefs": [
      "u.geography.aivo.places-regions.6.track-boundary-change"
    ],
    "grade": "6",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "boundary_change",
      "family": "ATL-09",
      "title": "Trace a boundary across two dates",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.7.analyze-border-change",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.7.analyze-border-change"
    ],
    "grade": "7",
    "subDomain": "uses-of-geography",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "boundary_change",
      "family": "ATL-09",
      "title": "Connect a changed border to a dated decision",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.7.analyze-river-system",
    "universeRefs": [
      "u.geography.aivo.physical-systems.7.analyze-river-system"
    ],
    "grade": "7",
    "subDomain": "physical-systems",
    "family": "ATL-05",
    "status": "mapped",
    "kind": "atlas_elevation",
    "spec": {
      "kind": "atlas_elevation",
      "focus": "erosion_deposition",
      "family": "ATL-05",
      "title": "Locate shifts in river erosion and deposition",
      "context": "Explore a fictional example. Locate shifts in river erosion and deposition."
    }
  },
  {
    "skillId": "aivo.geography.7.analyze-water-scarcity",
    "universeRefs": [
      "u.geography.aivo.environment-society.7.analyze-water-scarcity"
    ],
    "grade": "7",
    "subDomain": "environment-society",
    "family": "ATL-05",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use maps and figures to tell when water is scarce because less is available and when people cannot reach or afford what is there. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.7.compare-energy-choices",
    "universeRefs": [
      "u.geography.aivo.environment-society.7.compare-energy-choices"
    ],
    "grade": "7",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "weighted_total",
      "family": "ATL-11",
      "title": "Choose an energy source for one place",
      "context": "Compare fictional energy plans using supplied classroom ratings. Changing priorities can change the preferred plan.",
      "scenario": {
        "options": [
          "Wind plan",
          "Solar plan",
          "Fuel plan"
        ],
        "criteria": [
          "reliability",
          "waste"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.7.compare-regions-data",
    "universeRefs": [
      "u.geography.aivo.places-regions.7.compare-regions-data"
    ],
    "grade": "7",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "sharpest_contrast",
      "family": "ATL-09",
      "title": "Find the sharpest contrast between regions",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.7.compare-urbanization-rates",
    "universeRefs": [
      "u.geography.aivo.human-systems.7.compare-urbanization-rates"
    ],
    "grade": "7",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "mapped",
    "kind": "atlas_population",
    "spec": {
      "kind": "atlas_population",
      "focus": "urban_share_change",
      "family": "ATL-07",
      "title": "Measure how fast urban shares are changing",
      "context": "Explore a fictional example. Measure how fast urban shares are changing."
    }
  },
  {
    "skillId": "aivo.geography.7.evaluate-siting-decision",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.7.evaluate-siting-decision"
    ],
    "grade": "7",
    "subDomain": "uses-of-geography",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "cost_benefit_who_pays",
      "family": "ATL-11",
      "title": "Judge who bore the costs of a past location decision",
      "context": "A fictional land-use rule has different costs and benefits for residents and builders. Keep each group's row visible.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.7.explain-gps-location",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.7.explain-gps-location"
    ],
    "grade": "7",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show how a GPS receiver uses signals from several satellites to narrow down where it is. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.7.explain-regional-identity",
    "universeRefs": [
      "u.geography.aivo.places-regions.7.explain-regional-identity"
    ],
    "grade": "7",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use an account from a real place to show how language, belief, or history helps people describe a shared identity. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.7.explain-storm-formation",
    "universeRefs": [
      "u.geography.aivo.physical-systems.7.explain-storm-formation"
    ],
    "grade": "7",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a cross-section to show how moist air can rise and cool when air masses meet, forming clouds and sometimes storms. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.7.interpret-choropleth",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.7.interpret-choropleth"
    ],
    "grade": "7",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "choropleth_class",
      "family": "ATL-01",
      "title": "Read ranks and exceptions from a shaded map",
      "context": "Explore a fictional example. Read ranks and exceptions from a shaded map."
    }
  },
  {
    "skillId": "aivo.geography.7.map-stakeholder-conflict",
    "universeRefs": [
      "u.geography.aivo.environment-society.7.map-stakeholder-conflict"
    ],
    "grade": "7",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can make a land-use decision map that shows what each affected group hopes to gain and what it might lose. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.7.match-map-purpose",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.7.match-map-purpose"
    ],
    "grade": "7",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_lat_long",
    "spec": {
      "kind": "atlas_lat_long",
      "focus": "projection_stretch",
      "family": "ATL-01",
      "title": "Choose a projection for a map's job",
      "context": "Explore a fictional example. Choose a projection for a map's job."
    }
  },
  {
    "skillId": "aivo.geography.7.predict-ecosystem-cascade",
    "universeRefs": [
      "u.geography.aivo.physical-systems.7.predict-ecosystem-cascade"
    ],
    "grade": "7",
    "subDomain": "physical-systems",
    "family": "ATL-06",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "cascade",
      "family": "ATL-06",
      "title": "Follow changes through an ecosystem",
      "context": "Less rain can affect grass and the animals that eat it. Trace possible effects, not a certain forecast.",
      "scenario": {
        "chain": [
          "Rain",
          "Grass",
          "Grazers"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.7.propose-local-solution",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.7.propose-local-solution"
    ],
    "grade": "7",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use local counts and a map to choose one workable fix and show who it would reach. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.7.read-population-pyramid",
    "universeRefs": [
      "u.geography.aivo.human-systems.7.read-population-pyramid"
    ],
    "grade": "7",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "mapped",
    "kind": "atlas_population",
    "spec": {
      "kind": "atlas_population",
      "focus": "pyramid_read",
      "family": "ATL-07",
      "title": "Read an age structure from its bars",
      "context": "Explore a fictional example. Read an age structure from its bars."
    }
  },
  {
    "skillId": "aivo.geography.7.sort-economic-sectors",
    "universeRefs": [
      "u.geography.aivo.human-systems.7.sort-economic-sectors"
    ],
    "grade": "7",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "order_stages",
      "family": "ATL-08",
      "title": "Trace jobs through the economy",
      "context": "Follow materials through a fictional production network. Each arrow shows where an input goes next.",
      "scenario": {
        "chain": [
          "Trees",
          "Paper mill",
          "Book shop"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.7.test-region-claim",
    "universeRefs": [
      "u.geography.aivo.places-regions.7.test-region-claim"
    ],
    "grade": "7",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "claim_uniform",
      "family": "ATL-09",
      "title": "Find where a broad region claim fails",
      "context": "A reader treats a region as uniform. Test the claimed tree-cover percentage against every town in its member table.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.8.analyze-hazard-patterns",
    "universeRefs": [
      "u.geography.aivo.physical-systems.8.analyze-hazard-patterns"
    ],
    "grade": "8",
    "subDomain": "physical-systems",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare where recorded events happen and use another map to explain one cluster. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.analyze-impact-data",
    "universeRefs": [
      "u.geography.aivo.environment-society.8.analyze-impact-data"
    ],
    "grade": "8",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can connect a measured air or water change to the timing of an action and check another possible cause before I draw a conclusion. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.analyze-industry-location",
    "universeRefs": [
      "u.geography.aivo.human-systems.8.analyze-industry-location"
    ],
    "grade": "8",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare several location advantages and show which ones best explain why an industry set up at one site. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.analyze-region-change",
    "universeRefs": [
      "u.geography.aivo.places-regions.8.analyze-region-change"
    ],
    "grade": "8",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare a region across time and support two reasons for its growth or decline with evidence tied to specific places. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.argue-geographic-evidence",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.8.argue-geographic-evidence"
    ],
    "grade": "8",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can make a historical claim stronger by showing how three pieces of place evidence connect to what happened. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.assess-technology-limits",
    "universeRefs": [
      "u.geography.aivo.environment-society.8.assess-technology-limits"
    ],
    "grade": "8",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can judge whether a water-saving or water-producing tool solves a local shortage and what the place would need to pay or provide. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.build-thematic-map",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.8.build-thematic-map"
    ],
    "grade": "8",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "choropleth_class",
      "family": "ATL-01",
      "title": "Build a map from a table of local values",
      "context": "Explore a fictional example. Build a map from a table of local values."
    }
  },
  {
    "skillId": "aivo.geography.8.combine-two-layers",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.8.combine-two-layers"
    ],
    "grade": "8",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "overlay_all_pass",
      "family": "ATL-10",
      "title": "Use two map layers to answer a place question",
      "context": "Explore a fictional example. Use two map layers to answer a place question."
    }
  },
  {
    "skillId": "aivo.geography.8.compare-climate-controls",
    "universeRefs": [
      "u.geography.aivo.physical-systems.8.compare-climate-controls"
    ],
    "grade": "8",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "mapped",
    "kind": "atlas_climate_chart",
    "spec": {
      "kind": "atlas_climate_chart",
      "focus": "latitude_warmth",
      "family": "ATL-04",
      "title": "Compare climates along the same latitude",
      "context": "Explore a fictional example. Compare climates along the same latitude."
    }
  },
  {
    "skillId": "aivo.geography.8.compare-footprints",
    "universeRefs": [
      "u.geography.aivo.environment-society.8.compare-footprints"
    ],
    "grade": "8",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use the same measure for two ways of living and find which activity contributes most to the difference. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.compare-territory-views",
    "universeRefs": [
      "u.geography.aivo.places-regions.8.compare-territory-views"
    ],
    "grade": "8",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can lay competing maps of one area side by side and point out what changes when I switch viewpoints. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.critique-map-choices",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.8.critique-map-choices"
    ],
    "grade": "8",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can identify a map choice that makes a pattern look stronger or weaker and propose a clearer design. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.forecast-development-effects",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.8.forecast-development-effects"
    ],
    "grade": "8",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare a proposed project with the way a place works now and predict two changes people could see. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.map-migration-flows",
    "universeRefs": [
      "u.geography.aivo.human-systems.8.map-migration-flows"
    ],
    "grade": "8",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can draw migration routes with arrows that show direction and size and use evidence to explain why people moved. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.model-monsoon-cycle",
    "universeRefs": [
      "u.geography.aivo.physical-systems.8.model-monsoon-cycle"
    ],
    "grade": "8",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show how winds and moisture change by season in a monsoon region and connect the shift to its rainy and drier months. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.profile-unfamiliar-region",
    "universeRefs": [
      "u.geography.aivo.places-regions.8.profile-unfamiliar-region"
    ],
    "grade": "8",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can pull together maps and figures to explain how land, people, and work vary within an unfamiliar region. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.read-cultural-landscape",
    "universeRefs": [
      "u.geography.aivo.human-systems.8.read-cultural-landscape"
    ],
    "grade": "8",
    "subDomain": "human-systems",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use visible buildings, signs, or land uses to propose how a place is used and verify the idea without guessing anyone's identity. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.8.simulate-planning-hearing",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.8.simulate-planning-hearing"
    ],
    "grade": "8",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can speak, sign, or use AAC for a role in a practice hearing and answer a different view with map evidence. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.analyze-biodiversity-gradient",
    "universeRefs": [
      "u.geography.aivo.physical-systems.9.analyze-biodiversity-gradient"
    ],
    "grade": "9",
    "subDomain": "physical-systems",
    "family": "ATL-06",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can test why one species group may have more kinds near the equator by comparing evidence for energy and long-term climate conditions. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.analyze-boundary-dispute",
    "universeRefs": [
      "u.geography.aivo.human-systems.9.analyze-boundary-dispute"
    ],
    "grade": "9",
    "subDomain": "human-systems",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can put competing territory claims on one map and show which geographic details each side uses to make its case. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.analyze-exposure-inequity",
    "universeRefs": [
      "u.geography.aivo.environment-society.9.analyze-exposure-inequity"
    ],
    "grade": "9",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "risk_index",
      "family": "ATL-11",
      "title": "Compare neighborhood exposure",
      "context": "Compare fictional places with a labelled classroom index: hazard times exposure times vulnerability. It is not a prediction.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.9.apply-demographic-transition",
    "universeRefs": [
      "u.geography.aivo.human-systems.9.apply-demographic-transition"
    ],
    "grade": "9",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "mapped",
    "kind": "atlas_population",
    "spec": {
      "kind": "atlas_population",
      "focus": "transition_stage",
      "family": "ATL-07",
      "title": "Read the pace of population transition",
      "context": "Explore a fictional example. Read the pace of population transition."
    }
  },
  {
    "skillId": "aivo.geography.9.apply-models-history",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.9.apply-models-history"
    ],
    "grade": "9",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can apply a map-based model to a historical pattern and point out where the model fits and where it misses. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.build-future-scenarios",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.9.build-future-scenarios"
    ],
    "grade": "9",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use the same starting trends to build two different futures and identify early signs of which one is taking shape. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.critique-regionalization",
    "universeRefs": [
      "u.geography.aivo.places-regions.9.critique-regionalization"
    ],
    "grade": "9",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "claim_uniform",
      "family": "ATL-09",
      "title": "Test the usefulness of a named region",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.9.evaluate-farm-systems",
    "universeRefs": [
      "u.geography.aivo.environment-society.9.evaluate-farm-systems"
    ],
    "grade": "9",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "weighted_total",
      "family": "ATL-11",
      "title": "Choose a farming system for a watershed",
      "context": "Compare farming plans for a fictional watershed. The classroom ratings weigh soil protection against cost.",
      "scenario": {
        "options": [
          "Cover crop plan",
          "Bare field plan",
          "Mixed crop plan"
        ],
        "criteria": [
          "soil protection",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.9.explain-commons-problem",
    "universeRefs": [
      "u.geography.aivo.environment-society.9.explain-commons-problem"
    ],
    "grade": "9",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "mapped",
    "kind": "atlas_decision_matrix",
    "spec": {
      "kind": "atlas_decision_matrix",
      "focus": "carrying_capacity",
      "family": "ATL-11",
      "title": "Test a rule for a shared fishery",
      "context": "A fictional shared resource has a fixed yearly supply. Check when growing annual demand first exceeds it.",
      "scenario": {
        "options": [
          "Hill Site",
          "Lake Site",
          "Park Site"
        ],
        "criteria": [
          "access",
          "cost"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.9.explain-soil-formation",
    "universeRefs": [
      "u.geography.aivo.physical-systems.9.explain-soil-formation"
    ],
    "grade": "9",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use layers in two soil profiles to tell how organisms, rock, and climate helped shape them. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.frame-spatial-question",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.9.frame-spatial-question"
    ],
    "grade": "9",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can turn a local concern into a place-based question and decide which maps or tables would help answer it. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.interpret-satellite-image",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.9.interpret-satellite-image"
    ],
    "grade": "9",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-06",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can tell likely land cover apart in an aerial view by using clues such as shape, texture, and repeating patterns. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.map-cultural-realms",
    "universeRefs": [
      "u.geography.aivo.places-regions.9.map-cultural-realms"
    ],
    "grade": "9",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "mapped",
    "kind": "atlas_region_compare",
    "spec": {
      "kind": "atlas_region_compare",
      "focus": "fits_two_regions",
      "family": "ATL-09",
      "title": "Draw and qualify cultural boundaries",
      "context": "Compare fictional places using matched percentages. Check the member table before making an every-place claim.",
      "scenario": {
        "regions": [
          "Pine Region",
          "Lake Region"
        ],
        "attributes": [
          "tree cover",
          "farm cover"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.9.overlay-gis-layers",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.9.overlay-gis-layers"
    ],
    "grade": "9",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "mapped",
    "kind": "atlas_data_layers",
    "spec": {
      "kind": "atlas_data_layers",
      "focus": "overlay_all_pass",
      "family": "ATL-10",
      "title": "Find the sites that pass every layer",
      "context": "Explore a fictional example. Find the sites that pass every layer."
    }
  },
  {
    "skillId": "aivo.geography.9.reframe-news-spatially",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.9.reframe-news-spatially"
    ],
    "grade": "9",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can turn a news story into a question about why something happened where it did and who else may be affected. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.show-nested-regions",
    "universeRefs": [
      "u.geography.aivo.places-regions.9.show-nested-regions"
    ],
    "grade": "9",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show what changes when I look at the same place as a neighborhood, part of a country, or part of a wider region. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.trace-energy-circulation",
    "universeRefs": [
      "u.geography.aivo.physical-systems.9.trace-energy-circulation"
    ],
    "grade": "9",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can build a model that links warm rising air and cooler sinking air to pressure zones and shows how Earth's rotation bends the winds. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.9.trace-supply-chain",
    "universeRefs": [
      "u.geography.aivo.human-systems.9.trace-supply-chain"
    ],
    "grade": "9",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "mapped",
    "kind": "atlas_flow_chain",
    "spec": {
      "kind": "atlas_flow_chain",
      "focus": "order_stages",
      "family": "ATL-08",
      "title": "Follow a product's work across borders",
      "context": "Follow materials through a fictional production network. Each arrow shows where an input goes next.",
      "scenario": {
        "chain": [
          "Trees",
          "Paper mill",
          "Book shop"
        ]
      }
    }
  },
  {
    "skillId": "aivo.geography.k.build-room-model",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.k.build-room-model"
    ],
    "grade": "K",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "position_words",
      "family": "ATL-01",
      "title": "Build a model of the room from above",
      "context": "Explore a fictional example. Build a model of the room from above."
    }
  },
  {
    "skillId": "aivo.geography.k.chart-daily-weather",
    "universeRefs": [
      "u.geography.aivo.physical-systems.k.chart-daily-weather"
    ],
    "grade": "K",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can choose a symbol for what I see outside and add it to the right day on our weather chart. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.find-with-class-map",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.k.find-with-class-map"
    ],
    "grade": "K",
    "subDomain": "uses-of-geography",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "grid_reference",
      "family": "ATL-01",
      "title": "Find a spot from the class map",
      "context": "Explore a fictional example. Find a spot from the class map."
    }
  },
  {
    "skillId": "aivo.geography.k.follow-two-step-route",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.k.follow-two-step-route"
    ],
    "grade": "K",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-02",
    "status": "mapped",
    "kind": "atlas_route",
    "spec": {
      "kind": "atlas_route",
      "focus": "turn_sequence",
      "family": "ATL-02",
      "title": "Take two stops in order",
      "context": "Explore a fictional example. Take two stops in order."
    }
  },
  {
    "skillId": "aivo.geography.k.match-food-source",
    "universeRefs": [
      "u.geography.aivo.human-systems.k.match-food-source"
    ],
    "grade": "K",
    "subDomain": "human-systems",
    "family": "ATL-08",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can choose a place card that fits where a food came from or was made. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.move-story-route",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.k.move-story-route"
    ],
    "grade": "K",
    "subDomain": "uses-of-geography",
    "family": "ATL-02",
    "status": "mapped",
    "kind": "atlas_route",
    "spec": {
      "kind": "atlas_route",
      "focus": "turn_sequence",
      "family": "ATL-02",
      "title": "Move a story figure along its path",
      "context": "Explore a fictional example. Move a story figure along its path."
    }
  },
  {
    "skillId": "aivo.geography.k.place-beside-between",
    "universeRefs": [
      "u.geography.aivo.world-in-spatial-terms.k.place-beside-between"
    ],
    "grade": "K",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "position_words",
      "family": "ATL-01",
      "title": "Place a piece using position clues",
      "context": "Explore a fictional example. Place a piece using position clues."
    }
  },
  {
    "skillId": "aivo.geography.k.sequence-daily-places",
    "universeRefs": [
      "u.geography.aivo.uses-of-geography.k.sequence-daily-places"
    ],
    "grade": "K",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can show where my class goes first, next, and last using school-place pictures. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.show-water-uses",
    "universeRefs": [
      "u.geography.aivo.environment-society.k.show-water-uses"
    ],
    "grade": "K",
    "subDomain": "environment-society",
    "family": "ATL-05",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can point to the water picture that fits a job at home or in a garden. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.sort-home-types",
    "universeRefs": [
      "u.geography.aivo.human-systems.k.sort-home-types"
    ],
    "grade": "K",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can put pictures of similar homes together and pick one like a place I know. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.sort-hot-cold-places",
    "universeRefs": [
      "u.geography.aivo.physical-systems.k.sort-hot-cold-places"
    ],
    "grade": "K",
    "subDomain": "physical-systems",
    "family": "ATL-04",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can sort pictures with cold and warm clues by putting each one on a matching mat. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.sort-land-water",
    "universeRefs": [
      "u.geography.aivo.places-regions.k.sort-land-water"
    ],
    "grade": "K",
    "subDomain": "places-regions",
    "family": "ATL-03",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "land_water",
      "family": "ATL-03",
      "title": "Sort land scenes from water scenes",
      "context": "Explore a fictional example. Sort land scenes from water scenes."
    }
  },
  {
    "skillId": "aivo.geography.k.sort-landform-water",
    "universeRefs": [
      "u.geography.aivo.physical-systems.k.sort-landform-water"
    ],
    "grade": "K",
    "subDomain": "physical-systems",
    "family": "ATL-03",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "land_water",
      "family": "ATL-03",
      "title": "Sort hills and flowing or standing water",
      "context": "Explore a fictional example. Sort hills and flowing or standing water."
    }
  },
  {
    "skillId": "aivo.geography.k.sort-reuse-throw",
    "universeRefs": [
      "u.geography.aivo.environment-society.k.sort-reuse-throw"
    ],
    "grade": "K",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can put things I can still use in a keep tray and used-up things in a discard tray. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.sort-transport-modes",
    "universeRefs": [
      "u.geography.aivo.human-systems.k.sort-transport-modes"
    ],
    "grade": "K",
    "subDomain": "human-systems",
    "family": "ATL-02",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can put a vehicle on the ground, water, or sky path where it usually moves. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.spot-neighborhood-places",
    "universeRefs": [
      "u.geography.aivo.places-regions.k.spot-neighborhood-places"
    ],
    "grade": "K",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "map_key",
      "family": "ATL-01",
      "title": "Find places near me from a picture",
      "context": "Explore a fictional example. Find places near me from a picture."
    }
  },
  {
    "skillId": "aivo.geography.k.tend-class-garden",
    "universeRefs": [
      "u.geography.aivo.environment-society.k.tend-class-garden"
    ],
    "grade": "K",
    "subDomain": "environment-society",
    "family": "ATL-06",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can help a seed grow by using picture cards to find my planting and watering jobs. Existing numerical examples do not yet express this evidence without a generic substitution."
  },
  {
    "skillId": "aivo.geography.k.touch-globe-land-water",
    "universeRefs": [
      "u.geography.aivo.places-regions.k.touch-globe-land-water"
    ],
    "grade": "K",
    "subDomain": "places-regions",
    "family": "ATL-01",
    "status": "unresolved",
    "reason": "Needs a globe/continent scene and clarification of the fictional-place-only rule for objectives requiring named real continents and oceans."
  },
  {
    "skillId": "ncge.depth.1.s1.symbols",
    "universeRefs": [],
    "grade": "1",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "map_key",
      "family": "ATL-01",
      "title": "Read map symbols using a map key",
      "context": "Explore a fictional example. Read map symbols using a map key."
    },
    "reason": "Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.depth.1.s3.position",
    "universeRefs": [],
    "grade": "1",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "position_words",
      "family": "ATL-01",
      "title": "Describe where places are with position words",
      "context": "Explore a fictional example. Describe where places are with position words."
    },
    "reason": "Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.depth.1.s4.community",
    "universeRefs": [],
    "grade": "1",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can point out natural features like hills and streams and people-made features like roads and schools in my community. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.depth.2.s1.directions",
    "universeRefs": [],
    "grade": "2",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-01",
    "status": "mapped",
    "kind": "atlas_grid_map",
    "spec": {
      "kind": "atlas_grid_map",
      "focus": "cardinal_direction",
      "family": "ATL-01",
      "title": "Use cardinal directions on maps",
      "context": "Explore a fictional example. Use cardinal directions on maps."
    },
    "reason": "Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.depth.2.s12.settlement",
    "universeRefs": [],
    "grade": "2",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can explain why towns often grow near rivers, farmland, or crossroads. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.depth.2.s4.compare-places",
    "universeRefs": [],
    "grade": "2",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare two places by their land, water, weather, and the ways people live there. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.k2.s1.1",
    "universeRefs": [],
    "grade": "K",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use a map or a globe to find where I live and other places. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.k2.s10.1",
    "universeRefs": [],
    "grade": "K",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can compare food, clothing, music, or homes from different cultures. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.k2.s2.1",
    "universeRefs": [],
    "grade": "K",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can draw a simple map of my home, classroom, or street. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.k2.s3.1",
    "universeRefs": [],
    "grade": "K",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs a globe/continent scene and clarification of the fictional-place-only rule for objectives requiring named real continents and oceans."
  },
  {
    "skillId": "ncge.k2.s4.1",
    "universeRefs": [],
    "grade": "K",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can tell about mountains, rivers, buildings, and people in a place. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std1.elem",
    "universeRefs": [],
    "grade": "3",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can use maps, globes, and spatial tools to find places and patterns. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std10.hs",
    "universeRefs": [],
    "grade": "10",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can analyze how culture shapes — and is shaped by — places and regions. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std11.ms",
    "universeRefs": [],
    "grade": "7",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can explain how trade and money link places across the world. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std14.ms",
    "universeRefs": [],
    "grade": "8",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can explain how human activities change the physical environment. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std15.hs",
    "universeRefs": [],
    "grade": "11",
    "subDomain": "environment-society",
    "family": "ATL-11",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can evaluate the environmental consequences of human decisions and propose alternatives. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std18.hs",
    "universeRefs": [],
    "grade": "12",
    "subDomain": "uses-of-geography",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can apply geographic thinking to interpret current events and plan for the future. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std2.hs",
    "universeRefs": [],
    "grade": "9",
    "subDomain": "world-in-spatial-terms",
    "family": "ATL-10",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can construct and use mental maps to analyze geographic patterns. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std4.elem",
    "universeRefs": [],
    "grade": "4",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can describe what a place is like — its landforms, climate, and people. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std5.ms",
    "universeRefs": [],
    "grade": "6",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can describe a region's identity and explain how regions change over time. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "ncge.std9.elem",
    "universeRefs": [],
    "grade": "5",
    "subDomain": "human-systems",
    "family": "ATL-07",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can explain how people change a place by building, farming, or settling. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  },
  {
    "skillId": "prek.geography.place",
    "universeRefs": [],
    "grade": "PRE_K",
    "subDomain": "places-regions",
    "family": "ATL-09",
    "status": "unresolved",
    "reason": "Needs an authored scenario expressing: I can recognize and describe a familiar place. Existing numerical examples do not yet express this evidence without a generic substitution. Catalogue has no universeRefs; this row is tracked by canonical skill ID only."
  }
];

export const ATLAS_TOPIC_MAP: readonly AtlasTopicRow[] = catalogueTopics.map(row => {
  const spec = ATLAS_AUTHORED_TOPICS[row.skillId];
  const resolved: AtlasTopicRow = spec ? { ...row, status: "mapped", kind: spec.kind, family: spec.family, spec, reason: row.universeRefs.length ? undefined : "Catalogue has no universeRefs; tracked by canonical skill ID." } : row;
  return resolved.spec ? { ...resolved, spec: { ...resolved.spec, grade: row.grade } } : resolved;
});

export function resolveAtlasTopic(ids: readonly string[]): AtlasTopicRow | undefined {
  for (const id of ids) {
    const row = ATLAS_TOPIC_MAP.find(r => r.skillId === id || r.universeRefs.includes(id));
    if (row?.status === "mapped") return row;
  }
  return undefined;
}
