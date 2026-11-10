import { writeFileSync } from "node:fs";
import { CHRONO_TOPIC_MAP } from "./chrono-topic-map.js";
import { generateChronoTopicSegment } from "./chrono-generators.js";
import type { ChronoDisplay } from "./chrono-display-schema.js";

function displayLines(display: ChronoDisplay | undefined): string[] {
  if (!display) return [];
  return [display.title, display.context ?? "", ...display.notes,
    ...display.rows.map((row) => `${row.label}${row.detail ? `: ${row.detail}` : ""}`),
    ...display.sources.flatMap((source) => [source.title, source.byline, source.citation, source.provenance ?? "", source.original, source.supportedReading ?? "", source.bridge ?? ""]),
    ...display.lanes.flatMap((lane) => [lane.label, ...lane.events.map((event) => [event.label, event.date, event.status].filter(Boolean).join("; "))]),
    ...(display.map ? [display.map.north, display.map.scale, ...display.map.key.map((entry) => `${entry.glyph}: ${entry.label}`), ...display.map.points.map((point) => [point.marker, point.label, point.symbolLabel, point.positionLabel].join("; ")), ...display.map.routes.map((route) => route.label)] : []),
  ].filter(Boolean);
}

export function dumpChronoScripts(): string {
  return CHRONO_TOPIC_MAP.map((row) => {
    const header = `${row.canonicalSkillId} | grade ${row.gradeBand}`;
    const segment = generateChronoTopicSegment(row, { segmentId: "copy-audit" });
    if (!segment) return `${header}\nUNRESOLVED: ${row.status === "unresolved" ? row.reason : "Missing example"}\n`;
    const model = segment.model;
    const beats = [...model.beats, ...model.misconception.reteach].map((beat) => [beat.caption, beat.why ?? "", ...displayLines(beat.state.display)].filter(Boolean).join("\n"));
    const tasks = [model.guided, model.fresh].map((task) => [task.prompt, "statement" in task ? task.statement ?? "" : "", ...task.hints, ...displayLines(task.state.display), ...(task.presentation?.choices.map((choice) => choice.label) ?? []), ...(task.presentation?.responses.map((response) => `After a choice: ${response.explanation}`) ?? [])].filter(Boolean).join("\n"));
    return [header, segment.path, ...beats, model.misconception.claim, model.misconception.explanation, ...tasks, ""].join("\n");
  }).join("\n");
}

export function writeChronoScripts(output: string): void {
  writeFileSync(output, dumpChronoScripts(), "utf8");
}
