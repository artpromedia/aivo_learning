import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LINGUA_TOPIC_MAP, LINGUA_KINDS, generateLinguaTeachingSegment, linguaTeachingSegmentSchema } from "../../src/teaching/domains/lingua.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

it("accounts for every catalogue skill, including explicit content gaps", () => {
  const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8"))).skills.filter((s: { subject: string }) => s.subject === "world-languages");
  const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/world-languages.json", import.meta.url), "utf8")).entries;
  expect(catalogue).toHaveLength(228);
  expect(LINGUA_TOPIC_MAP.filter(r => r.binding === "mapped")).toHaveLength(228);
  console.info("Lingua coverage: 228/228 mapped");
  expect(LINGUA_TOPIC_MAP.map(r => r.skillId).sort()).toEqual(catalogue.map((s: { id: string }) => s.id).sort());
  for (const skill of catalogue) {
    const row = LINGUA_TOPIC_MAP.find(r => r.skillId === skill.id)!;
    expect(row.universeRefs).toEqual(skill.universeRefs ?? []);
    expect(LINGUA_KINDS).toContain(row.kind);
    for (const ref of row.universeRefs) expect(universe.some((entry: { id: string }) => entry.id === ref), ref).toBe(true);
    if (!row.universeRefs.length) expect(row.universeReason).toBeTruthy();
    if (row.binding === "mapped") {
      expect(row.spec).toBeTruthy();
      const segment = generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: row.skillId.slice(0, 80) });
      expect(segment, row.skillId).not.toBeNull();
      expect(linguaTeachingSegmentSchema.safeParse(segment).success, row.skillId).toBe(true);
    } else if (row.binding === "pending_studio") {
      throw new Error(`Pending studio: ${row.skillId}`);
    } else expect(row.unresolvedReason).toBeTruthy();
  }
});

it("maps all 23 listening skills with different transcripts, speakers and answers across phases", () => {
  const rows = LINGUA_TOPIC_MAP.filter(row => row.family === "lingua-03");
  expect(rows).toHaveLength(23);
  for (const row of rows) {
    expect(row.binding, row.skillId).toBe("mapped");
    const phases = [row.spec!.demo, row.spec!.guided, row.spec!.fresh];
    expect(new Set(phases.map(e => e.lines.map(l => l.text).join(" "))).size, row.skillId).toBe(3);
    expect(new Set(phases.map(e => e.lines.map(l => l.speaker).join(" "))).size, row.skillId).toBe(3);
    expect(new Set(phases.map(e => e.goal.value)).size, row.skillId).toBe(3);
    if (Number(row.grade) >= 9) for (const phase of phases) expect(new Set(phase.lines.map(l => l.speaker)).size, row.skillId).toBeGreaterThan(1);
  }
  console.info("Lingua listening coverage: 23/23 mapped");
});

it("maps all 47 interaction skills with distinct phases and valid alternative replies", () => {
  const rows = LINGUA_TOPIC_MAP.filter(row => row.family === "lingua-09");
  expect(rows).toHaveLength(47);
  for (const row of rows) {
    expect(row.binding, row.skillId).toBe("mapped");
    const phases = [row.spec!.demo, row.spec!.guided, row.spec!.fresh];
    expect(new Set(phases.map(e => e.lines.map(l => l.text).join(" "))).size, row.skillId).toBe(3);
    expect(new Set(phases.map(e => e.lines.map(l => l.speaker).join(" "))).size, row.skillId).toBe(3);
    expect(new Set(phases.map(e => e.options[1]!.message)).size, row.skillId).toBe(3);
    for (const phase of phases) {
      expect(phase.interaction?.simulation).toBe(true);
      expect(phase.interaction?.alternative.message).not.toBe(phase.options[1]!.message);
    }
  }
  console.info("Lingua interaction coverage: 47/47 mapped");
});
