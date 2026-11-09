import { writeFileSync } from "node:fs";
import {
  MATH_TOPIC_MAP,
  NOVA_PROPOSED_TOPICS,
  generateTeachingSegment,
  proposedTopicTeachingSpec,
  topicTeachingSpec,
} from "../dist/index.js";

const OUTPUT = "/home/ubuntu/math_map/scripts-dump.txt";
function taskLines(name, task) {
  if (!task) return [`${name}: none`];
  const lines = [`${name} prompt: ${task.prompt}`];
  if (task.state) lines.push(`${name} picture: ${JSON.stringify(task.state)}`);
  if (task.choices?.length) {
    lines.push(`${name} choices: ${task.choices.map((choice, index) =>
      `${index === task.correct ? "✓ " : ""}${choice.label}`,
    ).join(" | ")}`);
  }
  if (task.right) lines.push(`${name} right: ${task.right}`);
  if (task.hints?.length) lines.push(`${name} hints: ${task.hints.join(" / ")}`);
  return lines;
}

function blockFor(header, spec, segmentId) {
  const teaching = spec && generateTeachingSegment(spec, { segmentId });
  if (!teaching) throw new Error(`No generated teaching segment for ${header}`);
  const { model } = teaching;
  const lines = [header, "BEATS:"];
  for (const beat of model.beats ?? []) {
    lines.push(`- ${beat.caption}${beat.why ? ` [why: ${beat.why}]` : ""}`);
  }
  lines.push(...taskLines("GUIDED", model.guided));
  if (model.misconception) {
    lines.push(
      `MISCONCEPTION prompt: ${model.misconception.prompt}`,
      `MISCONCEPTION claimHolds: ${model.misconception.claimHolds}`,
      `MISCONCEPTION feedbackYes: ${model.misconception.feedbackYes}`,
      `MISCONCEPTION feedbackNo: ${model.misconception.feedbackNo}`,
      "RETEACH:",
      ...model.misconception.reteach.map((beat) => `- ${beat.caption}${beat.why ? ` [why: ${beat.why}]` : ""}`),
    );
    lines.push(...taskLines("FRESH", model.misconception.fresh));
  } else if (model.fresh) {
    lines.push(...taskLines("FRESH", model.fresh));
  }
  return lines.join("\n");
}

const blocks = [
  ...MATH_TOPIC_MAP.map((row) => {
    const header = `## ${row.key} | grade ${row.grade} | ${row.subDomain} | ${row.kind} | ${JSON.stringify(row.spec)}`;
    return blockFor(header, topicTeachingSpec(row), `topic-copy:${row.key}`);
  }),
  ...NOVA_PROPOSED_TOPICS.map((topic) => {
    const header = `## ${topic.id} | proposed_unbound | ${topic.family} | ${topic.kind} | ${JSON.stringify(topic.spec)}`;
    return blockFor(header, proposedTopicTeachingSpec(topic), `topic-copy:${topic.id}`);
  }),
];

writeFileSync(OUTPUT, `${blocks.join("\n\n")}\n`, "utf8");
console.log(`Wrote ${blocks.length} topic scripts to ${OUTPUT}`);
