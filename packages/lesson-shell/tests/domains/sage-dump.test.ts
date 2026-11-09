import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { it, expect } from "vitest";
import { generateSageSegment, sageModel } from "../../src/teaching/domains/sage-generators.js";
import { SAGE_TOPIC_MAP } from "../../src/teaching/domains/sage-topic-map.js";
import { SAGE_KINDS } from "../../src/teaching/domains/sage-engine.js";

it("dumps every row with pending kinds explicitly marked", () => {
  const lines: string[] = [];
  let generated = 0;
  for (const row of SAGE_TOPIC_MAP) {
    lines.push(`${row.family} | ${row.skillId} | ${row.label}`);
    if (!(SAGE_KINDS as readonly string[]).includes(row.kind)) { lines.push(`PENDING: ${row.kind}`, ""); continue; }
    const segment = generateSageSegment(row.spec, { segmentId: "sage-dump" });
    expect(segment, row.skillId).not.toBeNull();
    const model = sageModel(segment!);
    const source = (state: typeof model.guided.state) => {
      for (const [index, passage] of (state.passages ?? []).entries()) lines.push(`Text ${index + 1}: ${passage.title}`, ...passage.sentences.map((sentence, i) => `${state.sentenceNumbers?.[i] ?? i + 1}. ${sentence}`));
    };
    source(model.beats[0]!.state);
    for (const beat of model.beats) lines.push(beat.caption, ...(beat.why ? [`Why: ${beat.why}`] : []));
    for (const task of [model.guided, model.misconception.fresh]) { source(task.state); lines.push(task.prompt, task.choices.map((choice) => choice.label).join(" | "), task.right); }
    lines.push(model.misconception.prompt, model.misconception.feedbackNo, "");
    generated++;
  }
  expect(generated).toBeGreaterThan(0);
  if (process.env.SAGE_DUMP === "1") writeFileSync(`${homedir()}/sage-work/sage-scripts-dump.txt`, lines.join("\n"));
  console.info(`SAGE dump: ${generated} generated; ${SAGE_TOPIC_MAP.length - generated} pending rows.`);
});
