import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HARMONY_FAMILIES, HARMONY_MODEL_KINDS, HARMONY_TOPIC_MAP, HARMONY_FEELING_SPECS, HARMONY_SUPPORT_SPECS, HARMONY_STRENGTH_SPECS, HARMONY_GOAL_SPECS, HARMONY_CONSENT_SPECS, HARMONY_CONVERSATION_SPECS, HARMONY_PERSPECTIVE_SPECS, HARMONY_NEGOTIATION_SPECS, generateHarmonyTeachingSegment, harmonyTeachingSegmentSchema, resolveHarmonyTopic } from "../../src/teaching/domains/harmony.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { HARMONY_DECISION_SPECS, HARMONY_REQUEST_SPECS, HARMONY_SHARE_SPECS, HARMONY_SETTING_SPECS } from "../../src/teaching/domains/harmony-choice-specs.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as {
  skills: { id: string; subject: string; gradeBand: string; subDomain: string; universeRefs?: string[] }[];
});
const social = catalogue.skills.filter(s => s.subject === "social");

describe("Harmony catalogue crosswalk", () => {
  it("accounts for exactly all 209 canonical social skills without invented ids", () => {
    expect(social).toHaveLength(209);
    expect(HARMONY_TOPIC_MAP).toHaveLength(209);
    expect(new Set(HARMONY_TOPIC_MAP.map(r => r.skillId)).size).toBe(209);
    expect(HARMONY_TOPIC_MAP.map(r => r.skillId).sort()).toEqual(social.map(s => s.id).sort());
  });
  it.each(social)("preserves catalogue binding for $id", skill => {
    const row = resolveHarmonyTopic([skill.id]);
    expect(row).not.toBeNull();
    expect(row!.grade).toBe(skill.gradeBand);
    expect(row!.subDomain).toBe(skill.subDomain);
    expect(row!.universeRefs).toEqual(skill.universeRefs ?? []);
    expect(HARMONY_FAMILIES).toContain(row!.family);
    expect(HARMONY_MODEL_KINDS).toContain(row!.kind);
    if (row!.universeStatus === "unresolved") expect(row!.universeReason?.trim().length).toBeGreaterThan(0);
    else expect(row!.universeRefs.length).toBeGreaterThan(0);
    if (row!.binding === "unresolved") expect(row!.reason?.trim().length).toBeGreaterThan(0);
    if (row!.binding !== "mapped") expect(row!.spec).toBeNull();
  });
  it("CURRENT_PENDING_STUDIO_COUNT: all 209 package bindings are mapped, zero pending", () => {
    expect(HARMONY_TOPIC_MAP.filter(r => r.binding === "pending_studio")).toHaveLength(0);
    expect(HARMONY_TOPIC_MAP.filter(r => r.binding === "mapped")).toHaveLength(209);
  });
  it("maps every har-01 row to its own authored spec", () => {
    const rows = HARMONY_TOPIC_MAP.filter(r => r.family === "har-01");
    expect(rows.map(r => r.skillId).sort()).toEqual(Object.keys(HARMONY_FEELING_SPECS).sort());
    for (const row of rows) {
      expect(row.binding).toBe("mapped");
      expect(row.spec).toBe(HARMONY_FEELING_SPECS[row.skillId]);
      expect(new Set([row.spec!.demo.scene, row.spec!.guided.scene, row.spec!.fresh.scene]).size).toBe(3);
    }
  });
  it.each([
    ["support_menu", HARMONY_SUPPORT_SPECS],
    ["strength_evidence", HARMONY_STRENGTH_SPECS],
    ["goal_plan", HARMONY_GOAL_SPECS],
    ["consent_check", HARMONY_CONSENT_SPECS],
    ["conversation_repair", HARMONY_CONVERSATION_SPECS],
    ["perspective_board", HARMONY_PERSPECTIVE_SPECS],
    ["negotiation_table", HARMONY_NEGOTIATION_SPECS],
    ["decision_board", HARMONY_DECISION_SPECS],
    ["request_composer", HARMONY_REQUEST_SPECS],
    ["share_check", HARMONY_SHARE_SPECS],
    ["setting_guide", HARMONY_SETTING_SPECS],
  ] as const)("maps every %s row to an authored, example-specific script", (kind, specs) => {
    const rows = HARMONY_TOPIC_MAP.filter(r => r.kind === kind);
    expect(rows.map(r => r.skillId).sort()).toEqual(Object.keys(specs).sort());
    const scripts = rows.map(row => {
      expect(row.binding).toBe("mapped");
      expect(row.spec).toBe(specs[row.skillId]);
      expect(new Set([row.spec!.demo.scene, row.spec!.guided.scene, row.spec!.fresh.scene]).size).toBe(3);
      return generateHarmonyTeachingSegment(row.kind, row.spec!, { segmentId: "copy-review" })!;
    });
    for (const getText of [
      s => s.model.guided.prompt, s => s.model.guided.hints.join(" "), s => s.model.guided.right,
      s => s.model.misconception.prompt, s => s.model.misconception.feedbackYes, s => s.model.misconception.feedbackNo,
      s => s.model.misconception.reteach[0]!.caption,
    ] as ((s: NonNullable<ReturnType<typeof generateHarmonyTeachingSegment>>) => string)[]) {
      expect(new Set(scripts.map(getText)).size).toBe(rows.length);
    }
  });
  it.each(HARMONY_TOPIC_MAP.filter(r => r.binding === "mapped"))("generates schema-valid renderable teaching for $skillId", row => {
    const segment = generateHarmonyTeachingSegment(row.kind, row.spec!, { segmentId: "coverage" });
    expect(segment).not.toBeNull();
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(isRenderableTeachingSegment(segment)).toBe(true);
    expect(isRenderableTeachingSegment(segment, [row.kind])).toBe(true);
    expect(isRenderableTeachingSegment(segment, [])).toBe(false);
  });
  it("resolves graph skills in order and does not invent an unknown topic", () => {
    expect(resolveHarmonyTopic([])).toBeNull();
    expect(resolveHarmonyTopic(["not-a-skill"])).toBeNull();
    expect(resolveHarmonyTopic(["unknown", "prek.sel.name-feeling"])?.kind).toBe("feeling_explorer");
  });
});
