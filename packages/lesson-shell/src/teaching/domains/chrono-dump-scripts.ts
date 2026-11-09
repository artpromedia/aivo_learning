import { writeFileSync } from "node:fs";
import { chronoWorkedExample, CHRONO_TOPIC_MAP } from "./chrono-topic-map.js";
import { generateChronoTimeline } from "./chrono-generators.js";
import { generateChronoTopicSegment } from "./chrono-generators.js";
import { chronoSourceFacts, chronoSourceTaskChoices } from "./chrono-source-inquiry.js";
import { chronoMapFacts, chronoMapChoices } from "./chrono-place-map.js";
import { chronoTimelineFacts } from "./chrono-timeline.js";
import { chronoCauseFacts, chronoCauseTaskChoices } from "./chrono-cause-consequence.js";
import { chronoClaimFacts, chronoClaimChoices } from "./chrono-claim-check.js";
import { chronoCivicFacts, chronoCivicChoices } from "./chrono-civic-process.js";
import { chronoEconomicFacts, chronoEconomicChoices } from "./chrono-economic-choice.js";

export function dumpChronoScripts(): string {
  return CHRONO_TOPIC_MAP.map((row) => {
    const header = `${row.canonicalSkillId} | grade ${row.gradeBand}`;
    const generated = generateChronoTopicSegment(row, { segmentId: "copy-audit" });
    if (generated?.model.kind === "chrono-economic-choice") {
      const model = generated.model;
      const content = (state: typeof model.guided.state) => { const facts = chronoEconomicFacts(state); return [facts.context, ...facts.inputLabels, ...(facts.workedLabels ?? [])]; };
      const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [beat.caption, beat.why ?? "", ...content(beat.state)].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, ...task.hints, ...content(task.state), ...chronoEconomicChoices(task.state).map((choice) => choice.label)].join("\n"));
      return [header, generated.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    if (generated?.model.kind === "chrono-civic-process") {
      const model = generated.model;
      const content = (state: typeof model.guided.state) => {
        const facts = chronoCivicFacts(state);
        return [facts.jurisdiction, facts.scenario, ...facts.actors.flatMap((actor) => [actor.label, ...actor.powers, ...actor.limits]),
          ...facts.steps.flatMap((step) => [step.label, step.actorLabel ?? "", step.reason ?? ""]),
          ...(state.action === "count-vote" ? facts.voteLabels : []), ...(state.action === "compare-policy" ? [facts.policyCriteriaLabel!, ...facts.policyLabels!] : []),
          ...(facts.provisions?.flatMap((provision) => [provision.label, provision.citation, provision.original]) ?? [])].filter(Boolean);
      };
      const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [beat.caption, beat.why ?? "", ...content(beat.state)].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, ...task.hints, ...content(task.state), ...chronoCivicChoices(task.state).map((choice) => choice.label)].join("\n"));
      return [header, generated.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    if (generated?.model.kind === "chrono-claim-check") {
      const model = generated.model;
      const content = (state: typeof model.guided.state) => chronoClaimFacts(state).records.flatMap((record) => [record.sender, record.date, record.citation, record.original, record.roleLabel ?? "", ...(record.tacticLabels ?? [])]);
      const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [beat.caption, beat.why ?? "", ...content(beat.state)].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, ...task.hints, ...content(task.state), ...chronoClaimChoices(task.state).map((choice) => choice.label)].join("\n"));
      return [header, generated.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    if (generated?.model.kind === "chrono-cause-consequence") {
      const model = generated.model;
      const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [
        beat.caption, beat.why ?? "", ...chronoCauseFacts(beat.state).events.map((event) => `${event.label}: ${event.date}${event.roleLabel ? `; ${event.roleLabel}` : ""}`),
        ...chronoCauseFacts(beat.state).links.map((link) => [link.from, link.to, link.evidence, link.relationLabel, link.mechanism, link.horizonLabel].filter(Boolean).join("; ")),
      ].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, task.state.context, ...task.hints,
        ...chronoCauseTaskChoices(task).map((choice) => choice.label),
        ...chronoCauseFacts(task.state).events.map((event) => `${event.label}: ${event.date}`),
        ...chronoCauseFacts(task.state).links.map((link) => `${link.from}; ${link.to}; ${link.evidence}`),
      ].join("\n"));
      return [header, generated.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    if (generated?.model.kind === "chrono-place-map") {
      const model = generated.model;
      const places = (state: typeof model.guided.state) => chronoMapFacts(state).places.map((place) => place.earlierRegion ? `${place.label}: ${place.earlierRegion} → ${place.region}` : place.region ? `${place.label}: ${place.region}` : place.label);
      const states = [...model.beats, ...model.misconception.reteach].map((beat) => [beat.caption, beat.why ?? "", ...(beat.state.dates ?? []), ...places(beat.state), ...(chronoMapFacts(beat.state).valueLabels?.map((entry) => entry.label) ?? [])].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, task.state.context, ...task.hints, ...(task.state.dates ?? []), ...places(task.state), ...(chronoMapFacts(task.state).valueLabels?.map((entry) => entry.label) ?? []), ...chronoMapChoices(task.state).map((choice) => choice.label)].join("\n"));
      return [header, generated.path, ...states, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    if (generated?.model.kind === "chrono-source-inquiry") {
      const model = generated.model;
      const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [
        beat.caption, beat.why ?? "", ...chronoSourceFacts(beat.state).sources.flatMap((source) => [source.title, source.byline, source.citation, source.original, source.supportedReading ?? ""]),
      ].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, task.statement, ...task.hints, ...chronoSourceTaskChoices(task).map((choice) => choice.label), ...chronoSourceFacts(task.state).sources.flatMap((source) => [source.title, source.byline, source.citation, source.original])].join("\n"));
      return [header, generated.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    const example = chronoWorkedExample(row);
    if (!example) return `${header}\nUNRESOLVED: ${row.status === "unresolved" ? row.reason : "Missing example"}\n`;
    const segment = generateChronoTimeline(example, { segmentId: "copy-audit", gradeBand: row.gradeBand })!;
    const model = segment.model;
    const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [
      beat.caption, beat.why ?? "",
      ...chronoTimelineFacts(beat.state).events.map((event) => `${event.label}: ${event.dateLabel}${event.statusLabel ? `; ${event.statusLabel}` : ""}`),
    ].filter(Boolean).join("\n"));
    const tasks = [model.guided, model.fresh].map((task) => [
      task.state.title, task.state.context, task.prompt, ...task.hints,
      ...chronoTimelineFacts(task.state).events.map((event) => `${event.label}: ${event.dateLabel}${event.statusLabel ? `; ${event.statusLabel}` : ""}`),
    ].join("\n"));
    return [header, segment.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
  }).join("\n");
}

export function writeChronoScripts(output: string): void {
  writeFileSync(output, dumpChronoScripts(), "utf8");
}
