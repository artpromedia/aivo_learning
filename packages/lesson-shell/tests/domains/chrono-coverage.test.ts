import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHRONO_TOPIC_MAP, chronoWorkedExample, resolveChronoTopic } from "../../src/teaching/domains/chrono-topic-map.js";
import { generateChronoTimeline } from "../../src/teaching/domains/chrono-generators.js";
import { generateChronoTopicSegment } from "../../src/teaching/domains/chrono-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { dumpChronoScripts } from "../../src/teaching/domains/chrono-dump-scripts.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as {
  skills: { id: string; subject: string; subDomain: string; gradeBand: string; universeRefs?: string[] }[];
});
const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/social-studies.json", import.meta.url), "utf8")) as {
  entries: { id: string }[];
};

describe("chrono crosswalk ledger and renderable defaults", () => {
  it("accounts for all canonical rows, preserves universe refs and validates every implemented segment", () => {
    const skills = catalogue.skills.filter((skill) => skill.subject === "social-studies");
    expect(skills).toHaveLength(502);
    expect(CHRONO_TOPIC_MAP).toHaveLength(skills.length);
    expect(new Set(CHRONO_TOPIC_MAP.map((row) => row.canonicalSkillId)).size).toBe(skills.length);
    const universeIds = new Set(universe.entries.map((entry) => entry.id));
    let mapped = 0;
    for (const skill of skills) {
      const row = resolveChronoTopic([skill.id]);
      expect(row, skill.id).not.toBeNull();
      expect(row!.universeRefs, skill.id).toEqual(skill.universeRefs ?? []);
      expect(row!.gradeBand, skill.id).toBe(skill.gradeBand);
      for (const ref of row!.universeRefs) expect(universeIds.has(ref), ref).toBe(true);
      if (row!.status === "unresolved") {
        expect(row!.reason.length).toBeGreaterThan(20);
        expect(chronoWorkedExample(row!)).toBeNull();
      } else {
        const segment = generateChronoTopicSegment(row!, { segmentId: "coverage" });
        expect(isRenderableTeachingSegment(segment, [row!.kind]), skill.id).toBe(true);
        mapped++;
      }
    }
    expect(mapped).toBe(502);
    expect(CHRONO_TOPIC_MAP.filter((row) => row.status === "unresolved")).toHaveLength(0);
    for (const [subDomain, count] of [["history", 103], ["inquiry-and-sources", 76], ["geography-in-social-studies", 86], ["civics", 99], ["economics", 102], ["personal-finance", 36]] as const) {
      const domainSkills = skills.filter((skill) => skill.subDomain === subDomain);
      expect(domainSkills).toHaveLength(count);
      expect(domainSkills.filter((skill) => resolveChronoTopic([skill.id])?.status !== "mapped")).toEqual([]);
    }
  });

  it("does not guess unknown or ambiguous universe bindings", () => {
    expect(resolveChronoTopic([])).toBeNull();
    expect(resolveChronoTopic(["not-a-skill"])).toBeNull();
    expect(resolveChronoTopic(["u.social-studies.c3.d2-his-1-3-5"])).toBeNull();
    expect(resolveChronoTopic(["C3.DEPTH.1.HIS.1"])?.canonicalSkillId).toBe("c3.depth.1.his.1");
    expect(resolveChronoTopic(["c3.depth.1.his.1", "c3.k2.d2.his.1"])).toBeNull();
  });

  it("keeps learner copy concrete, free of internal identifiers and unsupported claims", () => {
    for (const row of CHRONO_TOPIC_MAP) {
      const example = chronoWorkedExample(row);
      if (!example) continue;
      const segment = generateChronoTimeline(example, { segmentId: "copy-lint" })!;
      const model = segment.model;
      const copy = [segment.path, ...model.beats.flatMap((beat) => [beat.caption, beat.why]),
        model.misconception.claim, model.misconception.explanation,
        ...model.misconception.reteach.flatMap((beat) => [beat.caption, beat.why]),
        ...[model.guided, model.fresh].flatMap((task) => [task.prompt, ...task.hints]),
      ].filter(Boolean).join("\n");
      expect(copy).not.toMatch(/\b(?:undefined|NaN|mastered|score|correct answer|chronological-order|pick-earliest|event-\d+)\b|CHR-\d+|aivo\.|c3\./i);
      expect(model.beats.some((beat) => beat.why?.includes("earliest"))).toBe(true);
      expect(model.misconception.explanation).toContain(example.demo.events[0]!.label);
      if (["schoolYear", "personal", "familiar", "pastPresentFuture"].includes(row.status === "mapped" ? row.exampleKey : "")) {
        expect(model.guided.state.context).toMatch(/made-up/);
        expect(model.fresh.state.context).toMatch(/made-up/);
      }
    }
    const dump = dumpChronoScripts();
    expect(dump).toContain("Maya is born");
    expect(dump).not.toContain("UNRESOLVED:");
    expect(dump.match(/\| grade /g)).toHaveLength(502);
  });
});
