import { atlasFactSort, atlasSequence } from "./atlas-topic-spec-builders.js";
import type { AtlasTopicSpec } from "./atlas-generators.js";

export const ATLAS_FAMILY_01: Readonly<Record<string, AtlasTopicSpec>> = {
  "10.compare-mental-maps": atlasFactSort("evidence_sort", "ATL-01", "Compare two consenting public-place lists",
    "Shared means listed by both people; walker-only and rider-only mean present in just that person's list. Lists describe the same public area, not private addresses.",
    "The walker mentions a footbridge and the rider a bus stop. Their stated routes help explain omissions; an omitted feature need not be absent from the place.", "listedBy",
    [["shared feature", 3], ["walker-only feature", 1], ["rider-only feature", 2]],
    [["Civic park", "Walker: park, footbridge. Rider: park, bus stop. Both consent to these fictional lists.", 3], ["Footbridge", "The walker crosses this bridge; only the walker's list includes it.", 1], ["Bus stop", "The rider boards here; only the rider's list includes it.", 2]],
    "Fictional, consented public-area interview and place-list case, 2024; no learner-location collection.", "Which comparison is supported by the two lists?"),
  "3.compare-map-globe": atlasFactSort("map_purpose", "ATL-01", "Match globe features to flat-map changes",
    "Compare each named feature on the globe and on the stated Mercator map with a 180° seam. Sort stretch, seam splitting and projection limits separately.",
    "A projection changes the representation, not the land. A seam can divide one island group between two map edges; Mercator cannot show the poles.", "change",
    [["outline stretch", "stretch"], ["seam splitting", "seam"], ["projection limit", "limit"]],
    [["Greenland pair", "The same Greenland coastline appears enlarged relative to equatorial Africa on Mercator, unlike the globe.", "stretch"], ["Fiji pair", "The globe shows one island group across 180°. The flat map puts its eastern and western islands on opposite edges.", "seam"], ["Antarctica pair", "The globe includes the South Pole. This Mercator sheet stops at 85°S, leaving the pole outside the sheet.", "limit"]],
    "Public geography; Mercator projection with a stated 180° seam and 85° latitude cutoff. Text descriptions are accessible paired-view observations.", "Which flat-map choice explains this visible difference?"),
  "5.locate-world-regions": atlasFactSort("public_geography", "ATL-01", "Use a stated UN regional scheme",
    "UN M49 map key: subregion 155 is Western Europe; 030 is Eastern Asia; 014 is Eastern Africa; 151 is Eastern Europe. These are statistical groupings, not cultural identities.",
    "The scheme, not a guess from a country's name, fixes membership. Russia spans Europe and Asia but M49 assigns it to Eastern Europe for this statistical scheme.", "subregion",
    [["Western Europe", "155"], ["Eastern Asia", "030"], ["Eastern Africa", "014"], ["Eastern Europe", "151"]],
    [["France and Germany", "Supplied UN records: France 250 → subregion 155; Germany 276 → subregion 155.", "155"], ["China and Japan", "Supplied UN records: China 156 → subregion 030; Japan 392 → subregion 030.", "030"], ["Kenya and Uganda", "Supplied UN records: Kenya 404 → subregion 014; Uganda 800 → subregion 014.", "014"], ["Russia boundary case", "Supplied UN record: Russia 643 → subregion 151. Its territory spans Europe and Asia; this is one stated statistical assignment.", "151"]],
    "UN Statistics Division M49 geographic regions: https://unstats.un.org/unsd/methodology/m49/", "Which named subregion does this supplied map key assign?"),
  "9.show-nested-regions": atlasSequence("public_geography", "ATL-01", "Zoom from a town to wider containing regions",
    "Use the supplied fictional containment records. Order the same place from the smallest containing area to the worldwide view; compare what each scale makes visible.",
    "A local drain appears in a neighbourhood view; upstream catchment links appear at district scale. A wider view adds connections while hiding street detail.",
    "Which order moves from smallest containing area to the whole world?",
    [
      [["Pine Block", "Scope 1: public drain and street detail."], ["Pine Town", "Scope 2 contains Pine Block and the town's service routes."], ["Pine District", "Scope 3 contains Pine Town and upstream runoff sources."], ["Cedar Country", "Scope 4 contains Pine District and national water policy."], ["World view", "Scope 5 contains Cedar Country and cross-border water connections."]],
      [["Lake Ward", "Scope 1: a lakeside footpath and its puddles."], ["Lake Town", "Scope 2 contains Lake Ward and drainage maintenance."], ["Lake District", "Scope 3 contains Lake Town and the lake catchment."], ["Willow Country", "Scope 4 contains Lake District and national land-use rules."], ["Global view", "Scope 5 contains Willow Country and the global water cycle."]],
      [["Bridge Quarter", "Scope 1: bridge access and one blocked inlet."], ["Bridge Town", "Scope 2 contains Bridge Quarter and local flood routes."], ["Bridge District", "Scope 3 contains Bridge Town and tributary inflows."], ["Alder Country", "Scope 4 contains Bridge District and national warning services."], ["Earth view", "Scope 5 contains Alder Country and international weather links."]],
    ], "Fictional, explicitly nested administrative boundaries, 2024. No personal locations."),
};
