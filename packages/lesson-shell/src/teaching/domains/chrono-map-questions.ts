import type { ChronoMapExample, ChronoMapState } from "./chrono-place-map.js";

type Mode = NonNullable<ChronoMapState["question"]>["kind"];
const groups: Record<Mode, readonly string[]> = {
  "read-symbol": ["aivo.social-studies.k.classroom-map-cards", "aivo.social-studies.k.land-water-sort", "aivo.social-studies.1.map-key-symbols", "c3.depth.1.geo.1", "c3.k2.d2.geo.3", "c3.depth.2.geo.2.photographs", "c3.3.d2.geo.2.images"],
  direction: ["aivo.social-studies.1.my-places-map", "aivo.social-studies.2.grid-map-directions", "c3.3.d2.geo.1", "c3.3.d2.geo.2", "c3.depth.2.geo.2"],
  change: ["aivo.social-studies.4.change-environment-costs", "aivo.social-studies.8.rails-redraw-map", "aivo.social-studies.8.territorial-growth-map", "aivo.social-studies.9.border-change-maps", "c3.3.d2.geo.5", "c3.3.d2.geo.11", "c3.6.d2.geo.2", "c3.6.d2.geo.8", "c3.6.d2.geo.12", "c3.9-12.d2.geo.2.place-dynamics", "c3.9-12.d2.geo.4", "c3.9-12.d2.geo.5", "c3.9-12.d2.geo.6", "c3.9-12.d2.geo.10.trade-land-use", "c3.k2.d2.geo.10"],
  flow: ["aivo.social-studies.k.walk-the-route", "aivo.social-studies.5.migration-route-factors", "aivo.social-studies.6.trade-route-why-there", "aivo.social-studies.7.geography-spread-barriers", "aivo.social-studies.9.resource-geopolitics-case", "aivo.social-studies.10.population-flow-patterns", "c3.3.d2.geo.7", "c3.3.d2.geo.12", "c3.6.d2.geo.7", "c3.6.d2.geo.9", "c3.6.d2.geo.11", "c3.7.d2.geo.9", "c3.9-12.d2.geo.7", "c3.9-12.d2.geo.11", "c3.9-12.d2.geo.12", "c3.k2.d2.geo.7", "c3.k2.d2.geo.8", "c3.k2.d2.geo.11"],
  region: ["aivo.social-studies.2.nested-maps-locate", "aivo.social-studies.3.continents-oceans-locate", "aivo.social-studies.4.latitude-longitude-cities", "c3.3.d2.geo.3", "c3.6.d2.geo.4"],
  pattern: ["aivo.social-studies.3.environment-use-compare", "aivo.social-studies.3.location-shapes-settlement", "aivo.social-studies.4.state-landforms-settlement", "aivo.social-studies.5.colonies-geography-economy", "aivo.social-studies.6.flood-farming-civilizations", "aivo.social-studies.7.two-maps-one-conclusion", "aivo.social-studies.10.colonial-borders-conflicts", "aivo.social-studies.11.gis-layers-policy", "aivo.social-studies.11.redlining-lasting-patterns", "aivo.social-studies.12.climate-shift-scenarios", "aivo.social-studies.12.map-policy-brief", "c3.3.d2.geo.4", "c3.3.d2.geo.6.cultural-reasons", "c3.3.d2.geo.8", "c3.3.d2.geo.9", "c3.3.d2.geo.10", "c3.4.d2.geo.6", "c3.6.d2.geo.4.culture-shapes-places", "c3.6.d2.geo.5", "c3.6.d2.geo.6", "c3.6.d2.geo.10", "c3.9-12.d2.geo.1", "c3.9-12.d2.geo.2", "c3.9-12.d2.geo.3", "c3.9-12.d2.geo.8", "c3.9-12.d2.geo.9", "c3.9-12.d2.geo.10", "c3.k2.d2.geo.5", "c3.k2.d2.geo.6", "c3.k2.d2.geo.9", "c3.k2.d2.geo.12"],
  "compare-values": ["aivo.social-studies.1.hot-cold-places-sort", "aivo.social-studies.2.community-types-sort", "c3.6.d2.geo.1", "c3.6.d2.geo.3", "c3.k2.d2.geo.4"],
};

const modes = new Map(Object.entries(groups).flatMap(([mode, ids]) => ids.map((id) => [id, mode as Mode] as const)));

function questionFor(state: ChronoMapState, mode: Mode): NonNullable<ChronoMapState["question"]> {
  const first = state.places.find((place) => place.id === state.reference)!;
  const target = state.places.find((place) => place.id === state.target)!;
  if (mode === "read-symbol") {
    const symbol = state.places.some((place) => place.symbol === "water") ? "water" : "service";
    return { kind: mode, symbol, prompt: `On “${state.title}”, which labelled place uses the ${symbol === "water" ? "water" : "public-facility"} symbol in the key?` };
  }
  if (mode === "direction") return { kind: mode, prompt: `Use the north arrow on “${state.title}”: where is “${target.label}” compared with “${first.label}”?` };
  if (mode === "flow") {
    const route = state.routes[0]!;
    const receiver = state.places.find((place) => place.id === route.to)!;
    return { kind: mode, prompt: `In “${state.title}”, which place is at the start of the marked arrow leading to “${receiver.label}”? Explain what could be interrupted at that destination if the connection stops.` };
  }
  if (mode === "change") return { kind: mode, prompt: `Compare the ${state.dates![0]} and ${state.dates![1]} layers of “${state.title}”. Which labelled place changed? Use its earlier and later entries, not the size of the label.` };
  if (mode === "region") return { kind: mode, region: state.places[0]!.region!, prompt: `On “${state.title}”, which labelled place belongs to ${state.places[0]!.region}? Use the membership labels, not map-symbol size.` };
  if (mode === "pattern") return { kind: mode, prompt: `Does the “${state.measure!.label}” layer for “${state.title}” establish why the places differ? Check what this layer records and what it leaves out.` };
  return { kind: mode, prompt: `Read ${state.measure!.label.toLowerCase()} on “${state.title}”. Which place has ${state.measure!.rule === "smallest" ? "the smallest amount" : state.measure!.rule === "greatest-increase" ? "the greatest increase between the two entries" : "the greatest amount"}, using ${state.measure!.unit}?` };
}

export function chronoMapQuestions(id: string, input: ChronoMapExample): ChronoMapExample {
  const mode = modes.get(id);
  if (!mode) throw new Error(`No reviewed map task for ${id}`);
  const example = structuredClone(input);
  const states = [example.demo, example.guided, example.fresh];
  states.forEach((state, phase) => {
    state.title = phase === 0 ? input.construct : `${input.construct}: ${phase === 1 ? "second" : "third"} practice map`;
    if (state.measure) state.measure.source = "Made-up practice numbers";
    if (mode === "flow" && phase > 0) {
      const labels = id === "aivo.social-studies.9.resource-geopolitics-case"
        ? phase === 1 ? ["Birch reservoir", "Pine city", "Bay factories"] : ["Cedar reservoir", "Elm city", "Reed farms"]
        : phase === 1 ? ["Eastern starting point", "Crossing stop", "Western destination"] : ["Valley starting point", "Bridge stop", "Hill destination"];
      state.places.forEach((place, index) => { place.label = labels[index]!; });
    }
    if (mode === "flow") {
      state.routes[0]!.mode = id === "aivo.social-studies.9.resource-geopolitics-case" ? "Water flows from the reservoir to the downstream user" : `Follow the marked connection from ${state.places[0]!.label} to ${state.places[2]!.label}`;
      if (id === "aivo.social-studies.9.resource-geopolitics-case") state.routes[0]!.evidence = "Keeping more water upstream can protect a reserve but reduce downstream supply. Releasing more can help downstream users but reduce that reserve. Volumes alone do not show legal rights, needs or negotiating power.";
    }
    if (mode === "change") {
      state.dates = ["Practice year 1", "Practice year 2"];
      if (id === "aivo.social-studies.9.border-change-maps" || id === "aivo.social-studies.8.territorial-growth-map") {
        state.measure = undefined;
        state.dates = phase === 0 ? ["1914", "1923"] : phase === 1 ? ["Practice year 3", "Practice year 4"] : ["Practice year 5", "Practice year 6"];
        state.context = "This is a fictional boundary-change exercise, not an authentic historical border map. Compare each place's governing region in both dated layers. A changed boundary does not mean the residents moved or that the land was empty.";
        state.places.forEach((place, index) => { place.label = `${["River town", "Hill town", "Coast town"][index]} ${phase + 1}`; place.earlierRegion = "Western region"; place.region = index === phase % 3 ? "Eastern region" : "Western region"; delete place.value; delete place.earlierValue; });
      } else {
        state.places.forEach((place, index) => { place.earlierValue ??= place.value! - (index === phase % 3 ? 5 : 0); });
        if (phase > 0) state.places.forEach((place, index) => { if (index !== phase % 3) place.value = place.earlierValue; });
      }
    }
    if (mode === "region") {
      if (id === "aivo.social-studies.4.latitude-longitude-cities") {
        const cities = phase === 0 ? [["Cairo", "Northern hemisphere"], ["London", "Northern hemisphere"], ["Sydney", "Southern hemisphere"]] : phase === 1 ? [["Lima", "Southern hemisphere"], ["Tokyo", "Northern hemisphere"], ["Quito", "Southern hemisphere"]] : [["Nairobi", "Southern hemisphere"], ["Delhi", "Northern hemisphere"], ["Ottawa", "Northern hemisphere"]];
        state.places.forEach((place, index) => { place.label = cities[index]![0]!; place.region = cities[index]![1]!; });
        state.measure = undefined;
        state.context = "Read the hemisphere membership supplied beside each city. The drawing is schematic, not a latitude-longitude projection. North or south means relative to the equator, not relative to another city on the page.";
      } else {
        if (id === "aivo.social-studies.3.continents-oceans-locate") {
          const continents = phase === 0 ? ["Africa", "Asia", "South America"] : phase === 1 ? ["Europe", "Australia", "North America"] : ["Antarctica", "Africa", "Asia"];
          state.places.forEach((place, index) => { place.label = `Marked point ${["A", "B", "C"][index]} on map ${phase + 1}`; place.region = continents[index]!; });
          state.measure = undefined;
          state.context = "The region labels name the continent containing each marked point. This is a schematic membership exercise, not an accurate world-map projection; use a world map to locate the full continent outlines and oceans.";
        } else if (id === "c3.6.d2.geo.4") {
          state.places.forEach((place) => { place.region = place.value! >= 50 ? "the majority-farmland group" : "the less-than-half-farmland group"; });
        } else {
          state.places.forEach((place, index) => { place.region = index === 0 ? "the local-detail group" : "the wider-area group"; });
          state.context += " The local-detail map covers a smaller area; the wider-area maps provide regional context but less street detail.";
        }
      }
    }
    state.question = questionFor(state, mode);
    if (id === "aivo.social-studies.9.resource-geopolitics-case" && phase === 2) state.question = { kind: "pattern", prompt: `Do the supplied water volumes establish that scarcity must cause conflict between “${state.places[0]!.label}” and “${state.places[2]!.label}”? Check whether the map includes rights, needs, alternatives or negotiations.` };
  });
  return example;
}
