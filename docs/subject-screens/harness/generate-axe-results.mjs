#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GALLERY_CARD_PATTERN_IDS,
  PATTERN_COVERAGE,
} from "../../../packages/content-pack/dist/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, value, index, values) => {
    if (!value.startsWith("--")) return pairs;
    pairs.push([value.slice(2), values[index + 1] ?? true]);
    return pairs;
  }, []),
);
const shots = path.resolve(root, args.shots ?? "/home/ubuntu/p9/out/shots-web");
const output = path.resolve(
  root,
  args.output ?? "docs/subject-screens/P9/a11y/axe-results.json",
);
const treeHash = String(args["tree-hash"] ?? "unknown");

function readSummaries(directory) {
  const entries = [];
  for (const name of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, name.name);
    if (name.isDirectory()) {
      entries.push(...readSummaries(absolute));
      continue;
    }
    if (!name.name.endsWith(".json")) continue;
    let value;
    try {
      value = JSON.parse(fs.readFileSync(absolute, "utf8"));
    } catch {
      continue;
    }
    if (Array.isArray(value)) entries.push(...value.filter((entry) => entry?.state));
    else if (value?.state && value?.results) {
      entries.push({
        state: value.state,
        axe: { violations: Array.isArray(value.results.violations) ? value.results.violations.length : 0 },
      });
    }
  }
  return entries;
}

const summaries = readSummaries(shots);
const cardToPatterns = GALLERY_CARD_PATTERN_IDS;
const records = [];
const uncovered = [];
for (const pattern of PATTERN_COVERAGE) {
  if (pattern.status === "planned") continue;
  const cards = Object.entries(cardToPatterns)
    .filter(([, ids]) => ids.includes(pattern.id))
    .map(([card]) => card);
  const states = summaries.filter(
    (entry) => cards.includes(entry.state.pattern) && entry.axe,
  );
  if (!cards.length || !states.length) {
    uncovered.push({ patternId: pattern.id, reason: !cards.length ? "No gallery card mapping." : "No captured gallery state." });
    continue;
  }
  const widthEvidence = (width) => {
    const runs = states
      .filter((entry) => Number(String(entry.state.width).split("x")[0]) === width)
      .map((entry) => entry.axe?.violations ?? 0);
    return { runs: runs.length, violations: runs.reduce((sum, count) => sum + count, 0) };
  };
  records.push({
    patternId: pattern.id,
    cards,
    states: {
      count: states.length,
      registers: [...new Set(states.map((entry) => entry.state.register))],
      widths: [...new Set(states.map((entry) => entry.state.width))],
      levels: [...new Set(states.map((entry) => entry.state.level))],
    },
    violationsAt375: widthEvidence(375).violations,
    violationsAt1440: widthEvidence(1440).violations,
    widths: { "375": widthEvidence(375), "1440": widthEvidence(1440) },
    locales: [...new Set(states.map((entry) => entry.state.locale))],
    ls: states.some((entry) => entry.state.ls),
  });
}
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(
  output,
  `${JSON.stringify({ generatedAt: new Date().toISOString(), treeHash, patterns: records, uncovered }, null, 2)}\n`,
);
console.log(`wrote ${records.length} records; uncovered ${uncovered.length}`);
