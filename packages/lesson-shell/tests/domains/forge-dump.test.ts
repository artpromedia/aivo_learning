import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FORGE_TOPIC_MAP, FORGE_UNIVERSE_ONLY } from "../../src/teaching/domains/forge-topic-map.js";
import { generateForgeModel } from "../../src/teaching/domains/forge.js";

// FORGE_DUMP=/path/out.txt pnpm vitest run tests/domains/forge-dump.test.ts writes every topic's script for review.
describe("FORGE script dump", () => {
  it("renders a full script for every mapped topic", () => {
    const out: string[] = [];
    for (const row of [...FORGE_TOPIC_MAP, ...FORGE_UNIVERSE_ONLY.map(r => ({ ...r, skillId: r.universeId, label: r.universeId }))]) {
      if (!row.spec) { out.push(`## ${row.skillId} — UNRESOLVED: ${"unresolvedReason" in row ? row.unresolvedReason : ""}`); continue; }
      const m = generateForgeModel(row as never, { segmentId: `dump:${row.skillId}`.slice(0, 80) })!;
      expect(m).not.toBeNull();
      const task = (label: string, t: typeof m.guided) => [`${label}: ${t.prompt}`, ...t.choices.map((c, i) => `  ${i === t.correct ? "*" : "-"} ${c.label}${c.feedback ? ` — ${c.feedback}` : ""}`), ...t.hints.map(h => `  hint: ${h}`), `  right: ${t.right}`, ...t.state.derived.rows.map(r => `  row: ${r.label} = ${r.value}`)];
      out.push(`## ${row.skillId} (${row.label}) — ${m.kind}/${m.focus}/${row.spec.scenario}/${row.spec.gradeBand}`, `construct: ${m.construct}`,
        ...m.beats.flatMap(b => [`beat: ${b.caption}${b.why ? ` [why: ${b.why}]` : ""}`]), ...m.beats[0]!.state.derived.rows.map(r => `  row: ${r.label} = ${r.value}`), `  verdict: ${m.beats.at(-1)!.state.derived.verdict}`,
        ...task("guided", m.guided), `check: ${m.misconception.prompt}`, `  yes: ${m.misconception.feedbackYes}`, `  no: ${m.misconception.feedbackNo}`,
        ...m.misconception.reteach.map(b => `reteach: ${b.caption}`), ...task("fresh", m.misconception.fresh), "");
    }
    if (process.env.FORGE_DUMP) writeFileSync(process.env.FORGE_DUMP, out.join("\n"));
    expect(out.length).toBeGreaterThan(124);
  });
});
