import { chronoDisplaySchema, chronoTaskPresentationSchema, type ChronoDisplay } from "./chrono-display-schema.js";
import { chronoTimelineFacts, chronoSequenceFeedback, type ChronoTimelineModel, type ChronoTimelineState } from "./chrono-timeline.js";
import { chronoSourceFacts, chronoSourceTaskChoices, chronoSourceTaskFeedback, type ChronoSourceModel, type ChronoSourceState, type ChronoSourceTask } from "./chrono-source-inquiry.js";
import { chronoMapFacts, chronoMapChoices, chronoMapFeedback, type ChronoMapModel, type ChronoMapState } from "./chrono-place-map.js";
import { chronoCauseFacts, chronoCauseTaskChoices, chronoCauseTaskFeedback, type ChronoCauseModel, type ChronoCauseState, type ChronoCauseTask } from "./chrono-cause-consequence.js";
import { chronoCivicFacts, chronoCivicChoices, chronoCivicFeedback, type ChronoCivicModel, type ChronoCivicState } from "./chrono-civic-process.js";
import { chronoEconomicFacts, chronoEconomicChoices, chronoEconomicFeedback, type ChronoEconomicModel, type ChronoEconomicState } from "./chrono-economic-choice.js";
import { chronoClaimFacts, chronoClaimChoices, chronoClaimFeedback, type ChronoClaimModel, type ChronoClaimState } from "./chrono-claim-check.js";
import { chronoCaseDisplay, chronoCaseChoices, chronoCaseFeedback, type ChronoCaseModel } from "./chrono-case-reasoning.js";

type Model = ChronoTimelineModel | ChronoSourceModel | ChronoMapModel | ChronoCauseModel | ChronoCivicModel | ChronoEconomicModel | ChronoClaimModel | ChronoCaseModel;
type State = Model["guided"]["state"];
type Task = Model["guided"];
const glyphs = { settlement: "□", water: "≈", land: "△", service: "+" };
const rows = (labels: string[]) => labels.filter(Boolean).map((text) => { const at = text.indexOf(":"); return { label: at < 0 ? text : text.slice(0, at), detail: at < 0 ? "" : text.slice(at + 1).trim() }; });

function displayFor(kind: Model["kind"], input: State): ChronoDisplay {
  if ("caseRecord" in input) return chronoCaseDisplay(input.caseRecord, input.view);
  const display: ChronoDisplay = { title: input.title, notes: [], rows: [], sources: [], lanes: [] };
  if (kind === "chrono-timeline") {
    const state = input as ChronoTimelineState;
    const facts = chronoTimelineFacts(state);
    display.context = facts.context;
    const lanes = state.view === "cards" ? [...new Set(state.events.map((event) => event.lane))] : facts.lanes;
    display.lanes = lanes.map((label) => ({ label, events: facts.events.filter((event) => event.lane === label).map((event) => ({ label: event.label, date: event.dateLabel, ...(event.statusLabel ? { status: event.statusLabel } : {}) })) }));
  } else if (kind === "chrono-source-inquiry") {
    const state = input as ChronoSourceState;
    const facts = chronoSourceFacts(state);
    display.context = facts.question;
    display.sources = facts.sources.map((source) => ({ title: source.displayTitle, byline: source.byline, citation: source.displayCitation, original: source.original, provenance: source.provenanceLabel, ...(source.supportedReading ? { supportedReading: source.supportedReading } : {}), ...(state.interestBridge ? { bridge: state.interestBridge } : {}) }));
    display.notes = state.view === "evidence" ? [`${facts.evidence.label}: ${facts.evidence.text}`] : state.view === "interpretation" ? [`${facts.interpretation.label}: ${facts.interpretation.text}`] : state.view === "limits" ? [`${facts.unknown.label}: ${facts.unknown.text}`] : [];
  } else if (kind === "chrono-place-map") {
    const state = input as ChronoMapState;
    const facts = chronoMapFacts(state);
    display.context = facts.context;
    display.notes = [...(facts.dates ?? []), ...(state.measure ? [state.measure.label, state.measure.source, state.measure.limit] : []), ...(facts.explanation ? [facts.explanation] : [])];
    display.rows = facts.places.map((place) => ({ label: place.label, detail: [place.layer, place.earlierRegion ? `${place.earlierRegion} → ${place.region}` : place.region, facts.valueLabels?.find((entry) => entry.id === place.id)?.label].filter(Boolean).join("; ") }));
    display.rows.push(...facts.routes.map((route) => ({ label: `${route.fromLabel} → ${route.toLabel}`, detail: `${route.mode}; ${route.evidence}` })));
    display.map = { north: facts.northLabel, scale: facts.scaleLabel, key: facts.key.map((entry) => ({ glyph: glyphs[entry.symbol as keyof typeof glyphs], label: entry.label })),
      points: facts.places.map((place, index) => ({ x: place.x, y: place.screenY, glyph: glyphs[place.symbol], marker: String(index + 1), label: place.label, symbolLabel: facts.key.find((entry) => entry.symbol === place.symbol)!.label, positionLabel: `Grid coordinates from the bottom-left corner: ${place.x} east, ${place.y} north.` })),
      routes: facts.routes.map((route) => { const from = facts.places.find((place) => place.id === route.from)!; const to = facts.places.find((place) => place.id === route.to)!; return { x1: from.x, y1: from.screenY, x2: to.x, y2: to.screenY, label: `${route.fromLabel} → ${route.toLabel}` }; }),
    };
  } else if (kind === "chrono-cause-consequence") {
    const state = input as ChronoCauseState;
    const facts = chronoCauseFacts(state);
    display.context = facts.context;
    display.rows = facts.events.map((event) => ({ label: event.label, detail: [event.date, event.roleLabel].filter(Boolean).join("; ") }));
    display.notes = facts.links.map((link) => state.view === "events" ? link.evidence : [link.from, "→", link.to, link.relationLabel, link.evidence, link.mechanism, link.horizonLabel].filter(Boolean).join("; "));
  } else if (kind === "chrono-civic-process") {
    const state = input as ChronoCivicState;
    const facts = chronoCivicFacts(state);
    display.context = facts.context;
    display.notes = [facts.jurisdiction, facts.scenario, ...(state.action === "compare-policy" && facts.policyCriteriaLabel ? [facts.policyCriteriaLabel] : [])];
    display.rows = state.action === "count-vote" ? rows(facts.voteLabels) : state.action === "compare-policy" ? rows(facts.policyLabels ?? []) : state.action === "match-actor" ? facts.actors.map((actor) => ({ label: actor.label, detail: [...actor.powers, ...actor.limits].join("; ") })) : state.action === "choose-participation" ? (facts.participation ?? []).map((plan) => ({ label: plan.label, detail: "" })) : state.action === "follow-rule" ? (state.actions ?? []).map((entry) => ({ label: entry.label, detail: "" })) : state.action === "match-purpose" || state.action === "match-provision" ? [] : facts.steps.map((step) => ({ label: step.label, detail: [step.actorLabel, step.reason].filter(Boolean).join("; ") }));
    display.sources = state.action === "match-provision" ? (facts.provisions ?? []).map((provision) => ({ title: provision.label, byline: provision.citation, citation: provision.citation, original: provision.original })) : [];
    if (state.view !== "setup" && state.action === "count-vote") display.notes.push(`Valid votes: ${facts.totalVotes}; uncast: ${facts.uncastVotes}. ${facts.winnerLabels?.join(", ") || "No single winner under the stated rule"}.`);
  } else if (kind === "chrono-economic-choice") {
    const facts = chronoEconomicFacts(input as ChronoEconomicState);
    display.context = facts.context;
    display.rows = rows(facts.inputLabels);
    display.notes = facts.workedLabels ?? [];
  } else {
    const facts = chronoClaimFacts(input as ChronoClaimState);
    display.context = facts.context;
    display.sources = facts.records.map((record) => ({ title: record.sender, byline: record.date, citation: record.citation, original: record.original }));
    display.notes = facts.records.flatMap((record) => [record.roleLabel, ...(record.tacticLabels ?? [])].filter((value): value is string => !!value));
  }
  return chronoDisplaySchema.parse(display);
}

function interactionFor(kind: Model["kind"], task: Task) {
  if ("caseRecord" in task.state) {
    const record = task.state.caseRecord;
    const choices = chronoCaseChoices(record);
    return chronoTaskPresentationSchema.parse({ choices, responses: choices.map((choice) => ({ id: choice.id, explanation: chronoCaseFeedback(record, choice.id).explanation })) });
  }
  const choices = kind === "chrono-timeline" ? chronoTimelineFacts(task.state as ChronoTimelineState).events.map(({ id, label }) => ({ id, label }))
    : kind === "chrono-source-inquiry" ? chronoSourceTaskChoices(task as ChronoSourceTask)
    : kind === "chrono-place-map" ? chronoMapChoices(task.state as ChronoMapState)
    : kind === "chrono-cause-consequence" ? chronoCauseTaskChoices(task as ChronoCauseTask)
    : kind === "chrono-civic-process" ? chronoCivicChoices(task.state as ChronoCivicState)
    : kind === "chrono-economic-choice" ? chronoEconomicChoices(task.state as ChronoEconomicState)
    : chronoClaimChoices(task.state as ChronoClaimState);
  const responses = choices.map((choice) => ({ id: choice.id, explanation: (kind === "chrono-timeline" ? chronoSequenceFeedback(task.state as ChronoTimelineState, choice.id)
    : kind === "chrono-source-inquiry" ? chronoSourceTaskFeedback(task as ChronoSourceTask, choice.id)
    : kind === "chrono-place-map" ? chronoMapFeedback(task.state as ChronoMapState, choice.id)
    : kind === "chrono-cause-consequence" ? chronoCauseTaskFeedback(task as ChronoCauseTask, choice.id)
    : kind === "chrono-civic-process" ? chronoCivicFeedback(task.state as ChronoCivicState, choice.id)
    : kind === "chrono-economic-choice" ? chronoEconomicFeedback(task.state as ChronoEconomicState, choice.id)
    : chronoClaimFeedback(task.state as ChronoClaimState, choice.id)).explanation }));
  return chronoTaskPresentationSchema.parse({ choices, responses });
}

export function presentChronoModel<T extends Model>(model: T): T {
  const stateFor = (state: State) => ({ ...state, display: displayFor(model.kind, state) });
  const taskFor = (task: Task) => {
    const state = stateFor(task.state);
    if (model.kind === "chrono-source-inquiry") delete state.display.context;
    const presentation = interactionFor(model.kind, task);
    state.display.notes = state.display.notes.filter((note) => !task.prompt.includes(note));
    state.display.sources = state.display.sources.map((source, index) => ({ ...source, title: presentation.choices.some((choice) => source.title.toLowerCase().includes(choice.label.toLowerCase())) ? `Original excerpt ${index + 1}` : source.title }));
    return { ...task, state, presentation };
  };
  return { ...model, beats: model.beats.map((beat) => ({ ...beat, state: stateFor(beat.state) })), guided: taskFor(model.guided), fresh: taskFor(model.fresh), misconception: { ...model.misconception, reteach: model.misconception.reteach.map((beat) => ({ ...beat, state: stateFor(beat.state) })) } } as T;
}
