import { expect, it } from "vitest";
import { MUSE_TOPIC_MAP } from "../../src/teaching/domains/muse-topic-map.js";
import { generateMuseSegment } from "../../src/teaching/domains/muse.js";
import type { MuseModel } from "../../src/teaching/domains/muse-schema.js";

it("keeps identifiers, placeholders, long copy and answers out of learner instructions", () => {
  for (const row of MUSE_TOPIC_MAP) {
    const segment = generateMuseSegment(row, { segmentId: "copy" }); if (!segment) continue;
    const m = segment.model as unknown as MuseModel<{ title: string }>;
    const copy = [m.construct, ...m.beats.flatMap(b => [b.caption, b.why ?? ""]), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.flatMap(b => [b.caption, b.why ?? ""]), m.create.prompt, ...m.create.options.map(o => o.label), ...m.create.reflectionStems];
    for (const t of [m.guided, m.misconception.fresh]) {
      copy.push(t.prompt, ...t.hints, t.right, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""]));
      for (const c of t.choices.filter((_, i) => i !== t.correct)) expect(c.feedback?.toLowerCase().startsWith(t.state.title.toLowerCase())).toBe(false);
      const wrong = t.choices.filter((_, i) => i !== t.correct);
      expect(new Set(wrong.map(c => c.feedback)).size).toBe(2);
      for (const c of wrong) expect(c.feedback).toMatch(/^\p{Lu}/u);
      expect(new Set(wrong.map(c => c.feedback?.replace(/“[^”]+”/g, ""))).size).toBe(2);
      for (const text of [t.prompt, ...t.hints]) expect(text.toLowerCase()).not.toContain(t.choices[t.correct]!.label.toLowerCase());
    }
    for (const text of [m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.map(b => b.caption)]) {
      for (const state of [m.guided.state, m.misconception.fresh.state, ...m.beats.map(b => b.state)]) expect(text.toLowerCase().startsWith(state.title.toLowerCase())).toBe(false);
    }
    for (const text of copy) { expect(text.length).toBeLessThanOrEqual(280); expect(text).not.toMatch(/_|aivo\.|u\.art\.|TODO|TBD|placeholder|composition_canvas|color_lab|Here the result is|visible-area times|the number marks stacking/); }
    expect(new Set(m.create.options.map(o => o.label)).size).toBe(m.create.options.length);
  }
});

it("limits a repeated scenario title to half the rows of a focus, except singleton focuses", () => {
  const groups = new Map<string, string[]>();
  for (const row of MUSE_TOPIC_MAP) {
    const segment = generateMuseSegment(row, { segmentId: "scenario-audit" });
    if (!segment) continue;
    const key = row.kind + row.spec.focus;
    const titles = groups.get(key) ?? [];
    titles.push((segment.model as unknown as MuseModel<{ title: string }>).guided.state.title);
    groups.set(key, titles);
  }
  for (const titles of groups.values()) for (const title of new Set(titles)) expect(titles.filter(t => t === title).length).toBeLessThanOrEqual(Math.max(1, Math.floor(titles.length * .5)));
});

it("uses picture language rather than coordinates or decimal engine parameters", () => {
  const collect = (m: any) => [m.construct, ...m.beats.flatMap((b: any) => [b.caption, b.why ?? ""]), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.flatMap((b: any) => [b.caption, b.why ?? ""]), m.create.prompt, ...m.create.options.map((o: any) => o.label), ...m.create.reflectionStems, ...[m.guided, m.misconception.fresh].flatMap(t => [t.prompt, t.right, ...t.hints, ...t.choices.flatMap((c: any) => [c.label, c.feedback ?? ""])]), ...[...m.beats, m.guided, m.misconception.fresh, ...m.create.options].flatMap(s => s.state.visual?.flatMap((p: any) => [p.label, ...p.notes]) ?? [])];
  const problems = new Set<string>();
  for (const row of MUSE_TOPIC_MAP) {
    const segment = generateMuseSegment(row, { segmentId: "plain-copy" }); if (!segment) continue;
    for (const text of collect(segment.model)) {
      const noValueList = text.split(/(?<!\d)[.!?;]|[.!?;](?!\d)/).map(part => /\b(?:values?|value labels|plan records|widths|areas)\b/i.test(part) ? part.replace(/\b\d+(?:\.\d+)?(?:,\s*\d+(?:\.\d+)?)+\b/g, "measured value steps") : part).join(".");
      if (/\b\d+\s*,\s*\d+\b|\bRGB\b/i.test(noValueList)) problems.add(row.skillId + ": " + text);
      const withoutMeasurements = noValueList.replace(/\b\d+\.\d+\s+(?:of 10|to 1|cm|metres|units)\b/gi, "");
      if (/\b\d+\.\d+\b/.test(withoutMeasurements)) problems.add(row.skillId + ": " + text);
      if (row.spec.gradeBand === "prek2") {
        if (/\b(?:retained|criterion|provenance|parameters|subsequent|correspondence|regenerates|unobstructed|deficient|adhesive)\b/i.test(text)) problems.add(row.skillId + ": " + text);
        for (const sentence of text.split(/[.!?;]/)) if (sentence.trim().split(/\s+/).filter(Boolean).length > 20) problems.add(row.skillId + ": " + sentence);
      }
    }
  }
  expect([...problems].join("\n")).toBe("");
});
