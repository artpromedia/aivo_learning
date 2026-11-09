import { writeFileSync } from "node:fs";
import { chronoWorkedExample, CHRONO_TOPIC_MAP } from "./chrono-topic-map.js";
import { generateChronoTimeline } from "./chrono-generators.js";
import { generateChronoTopicSegment } from "./chrono-generators.js";
import { chronoSourceFacts } from "./chrono-source-inquiry.js";
import { chronoMapFacts } from "./chrono-place-map.js";
import { chronoTimelineFacts } from "./chrono-timeline.js";
import { chronoCauseFacts } from "./chrono-cause-consequence.js";

export function dumpChronoScripts(): string {
  return CHRONO_TOPIC_MAP.map((row) => {
    const header = `${row.canonicalSkillId} | grade ${row.gradeBand}`;
    const generated = generateChronoTopicSegment(row, { segmentId: "copy-audit" });
    if (generated?.model.kind === "chrono-cause-consequence") {
      const model = generated.model;
      const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [
        beat.caption, beat.why ?? "", ...chronoCauseFacts(beat.state).events.map((event) => `${event.label}: ${event.date}; ${event.roleLabel}`),
        ...chronoCauseFacts(beat.state).links.map((link) => [link.from, link.to, link.evidence, link.relationLabel, link.mechanism, link.horizonLabel].filter(Boolean).join("; ")),
      ].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, task.state.context, ...task.hints,
        ...chronoCauseFacts(task.state).events.map((event) => `${event.label}: ${event.date}`),
        ...chronoCauseFacts(task.state).links.map((link) => `${link.from}; ${link.to}; ${link.evidence}`),
      ].join("\n"));
      return [header, generated.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    if (generated?.model.kind === "chrono-place-map") {
      const model = generated.model;
      const states = [...model.beats, ...model.misconception.reteach].map((beat) => [beat.caption, beat.why ?? "", ...chronoMapFacts(beat.state).places.map((place) => `${place.label}: ${place.symbolLabel}`), ...(chronoMapFacts(beat.state).valueLabels?.map((entry) => entry.label) ?? [])].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, task.state.context, ...task.hints, ...chronoMapFacts(task.state).places.map((place) => `${place.label}: ${place.symbolLabel}`), ...(chronoMapFacts(task.state).valueLabels?.map((entry) => entry.label) ?? [])].join("\n"));
      return [header, generated.path, ...states, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    if (generated?.model.kind === "chrono-source-inquiry") {
      const model = generated.model;
      const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [
        beat.caption, beat.why ?? "", ...chronoSourceFacts(beat.state).sources.flatMap((source) => [source.title, source.byline, source.citation, source.original, source.supportedReading ?? ""]),
      ].filter(Boolean).join("\n"));
      const tasks = [model.guided, model.fresh].map((task) => [task.prompt, task.statement, ...task.hints, ...chronoSourceFacts(task.state).sources.flatMap((source) => [source.title, source.byline, source.citation, source.original])].join("\n"));
      return [header, generated.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
    }
    const example = chronoWorkedExample(row);
    if (!example) return `${header}\nUNRESOLVED: ${row.status === "unresolved" ? row.reason : "Missing example"}\n`;
    const segment = generateChronoTimeline(example, { segmentId: "copy-audit" })!;
    const model = segment.model;
    const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [
      beat.caption, beat.why ?? "",
      ...chronoTimelineFacts(beat.state).events.map((event) => `${event.label}: ${event.dateLabel}; ${event.statusLabel}`),
    ].filter(Boolean).join("\n"));
    const tasks = [model.guided, model.fresh].map((task) => [
      task.state.title, task.state.context, task.prompt, ...task.hints,
      ...chronoTimelineFacts(task.state).events.map((event) => `${event.label}: ${event.dateLabel}; ${event.statusLabel}`),
    ].join("\n"));
    return [header, segment.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
  }).join("\n");
}

export function writeChronoScripts(output: string): void {
  writeFileSync(output, dumpChronoScripts(), "utf8");
}
