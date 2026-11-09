import { writeFileSync } from "node:fs";
import { chronoWorkedExample, CHRONO_TOPIC_MAP } from "./chrono-topic-map.js";
import { generateChronoTimeline } from "./chrono-generators.js";
import { chronoTimelineFacts } from "./chrono-timeline.js";

export function dumpChronoScripts(): string {
  return CHRONO_TOPIC_MAP.map((row) => {
    const header = `${row.canonicalSkillId} | grade ${row.gradeBand}`;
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
