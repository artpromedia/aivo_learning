import { DEVICE_SCENARIOS } from "../../src/teaching/domains/pixel-device-scenarios.js";
import { deviceBenchModelSchema } from "../../src/teaching/domains/pixel-device-model.js";
import { CHANGE_SCENARIOS } from "../../src/teaching/domains/pixel-change-scenarios.js";
import { changeReviewModelSchema } from "../../src/teaching/domains/pixel-change-model.js";
import { EVAL_SCENARIOS } from "../../src/teaching/domains/pixel-eval-scenarios.js";
import { evalModelSchema } from "../../src/teaching/domains/pixel-eval-model.js";
import { accessControlModelSchema } from "../../src/teaching/domains/pixel-access-model.js";
import { ACCESS_SCENARIOS } from "../../src/teaching/domains/pixel-access-scenarios.js";
import { networkPathModelSchema } from "../../src/teaching/domains/pixel-network-model.js";
import { NETWORK_SCENARIOS } from "../../src/teaching/domains/pixel-network-scenarios.js";
import { dataQueryModelSchema } from "../../src/teaching/domains/pixel-query-model.js";
import { QUERY_SCENARIOS } from "../../src/teaching/domains/pixel-query-scenarios.js";
import { uiEventFlowModelSchema } from "../../src/teaching/domains/pixel-ui-model.js";
import { UI_SCENARIOS } from "../../src/teaching/domains/pixel-ui-scenarios.js";
import { moduleContractModelSchema } from "../../src/teaching/domains/pixel-module-model.js";
import { MODULE_SCENARIOS } from "../../src/teaching/domains/pixel-module-scenarios.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PIXEL_TOPIC_MAP, resolvePixelTopic } from "../../src/teaching/domains/pixel-topic-map.js";
import { generatePixelSegment, PENDING_KINDS, pixelTeachingDomain } from "../../src/teaching/domains/pixel.js";
import { PIXEL_FAMILIES, PIXEL_KINDS } from "../../src/teaching/domains/pixel-schema.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";
import { commandGridModelSchema } from "../../src/teaching/domains/pixel-grid-model.js";
import { blockEventsModelSchema } from "../../src/teaching/domains/pixel-event-model.js";
import { textTraceModelSchema } from "../../src/teaching/domains/pixel-trace-model.js";
import { debugTestModelSchema } from "../../src/teaching/domains/pixel-debug-model.js";
import { dataStructureModelSchema } from "../../src/teaching/domains/pixel-structure-model.js";
import { algorithmTraceModelSchema } from "../../src/teaching/domains/pixel-algorithm-model.js";
import { EVENT_SCENARIOS } from "../../src/teaching/domains/pixel-event-scenarios.js";
import { TRACE_SCENARIOS } from "../../src/teaching/domains/pixel-trace-scenarios.js";
import { DEBUG_SCENARIOS } from "../../src/teaching/domains/pixel-debug-scenarios.js";
import { STRUCTURE_SCENARIOS } from "../../src/teaching/domains/pixel-structure-scenarios.js";
import { ALGORITHM_SCENARIOS } from "../../src/teaching/domains/pixel-algorithm-scenarios.js";
import { scenariosForGridFocus, type GridFocus } from "../../src/teaching/domains/pixel-grid-scenarios.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as {
  skills: { id: string; subject: string; label: string; gradeBand: string; subDomain?: string; universeRefs?: string[] }[];
});
const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/coding.json", import.meta.url), "utf8")) as { entries: { id: string }[] };
const coding = catalogue.skills.filter(skill => skill.subject === "coding");
const unresolved = [
  "csta.1a-ic-16", "csta.1a-ic-17", "csta.1a.ic.18", "csta.1b-ap-16", "csta.1b-ic-18", "csta.1b-ic-20", "csta.2-ic-20", "csta.3a-ic-24", "csta.3a-ic-27",
  "csta.3a-ic-28", "csta.3a-ic-30", "csta.3a-ni-07", "csta.3a-ni-08",
  "csta.3b-ic-25", "csta.3b-ic-26", "csta.3b-ic-27", "csta.3b-ic-28",
];

describe("pixel catalogue crosswalk", () => {
  it("accounts for all 133 coding skills, retaining exact canonical metadata", () => {
    expect(coding).toHaveLength(133);
    expect(PIXEL_TOPIC_MAP).toHaveLength(coding.length);
    expect(new Set(PIXEL_TOPIC_MAP.map(row => row.skillId)).size).toBe(coding.length);
    expect(PIXEL_TOPIC_MAP.map(row => row.skillId).sort()).toEqual(coding.map(skill => skill.id).sort());
    for (const skill of coding) {
      const row = PIXEL_TOPIC_MAP.find(row => row.skillId === skill.id)!;
      expect(row.label, skill.id).toBe(skill.label);
      expect(row.grade, skill.id).toBe(skill.gradeBand);
      expect(row.subDomain, skill.id).toBe(skill.subDomain ?? "");
      expect(row.universeIds, skill.id).toEqual(skill.universeRefs ?? []);
      for (const ref of row.universeIds) expect(universe.entries.some(entry => entry.id === ref), ref).toBe(true);
    }
  });
  it("pins the unresolved denominator and requires concrete reasons and owners", () => {
    const rows = PIXEL_TOPIC_MAP.filter(row => row.status === "unresolved");
    expect(rows.map(row => row.skillId)).toEqual(unresolved);
    for (const row of rows) {
      expect(row.reason.length).toBeGreaterThan(50);
      expect(row.owner).toBe("coding curriculum and assessment owners");
    }
  });
  it("maps all fourteen families to their designated studio kinds", () => {
    const rows = PIXEL_TOPIC_MAP.filter(row => row.status === "mapped");
    expect(rows).toHaveLength(116);
    expect(new Set(rows.map(row => row.family)).size).toBe(14);
    for (const row of rows) {
      expect(row.kind).toBe(PIXEL_KINDS[PIXEL_FAMILIES.indexOf(row.family)]);
      expect(row.spec.kind).toBe(row.kind);
      expect(row.spec.focus.length).toBeGreaterThan(0);
      expect(row.spec.scenario).toBeTruthy();
      const grade = Number(row.grade);
      expect(row.spec.gradeBand).toBe(Number.isNaN(grade) || grade <= 2 ? "prek2" : grade <= 5 ? "35" : grade <= 8 ? "68" : "912");
      const segment = generatePixelSegment(row, { segmentId: `pixel-${row.skillId}` });
      if (PENDING_KINDS.includes(row.kind)) expect(segment).toBeNull();
      else {
        expect(isRenderableTeachingSegment(segment), row.skillId).toBe(true);
        if (row.kind === "command_grid") {
          expect(scenariosForGridFocus(row.spec.focus as GridFocus).some(s => s.id === row.spec.scenario)).toBe(true);
          expect(commandGridModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "text_trace") {
          expect(TRACE_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(textTraceModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "debug_test") {
          expect(DEBUG_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(debugTestModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "data_structure") {
          expect(STRUCTURE_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(dataStructureModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "device_bench") {
          expect(DEVICE_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(deviceBenchModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "change_review") {
          expect(CHANGE_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(changeReviewModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "model_eval") {
          expect(EVAL_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(evalModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "access_control") {
          expect(ACCESS_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(accessControlModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "network_path") {
          expect(NETWORK_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(networkPathModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "data_query") {
          expect(QUERY_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(dataQueryModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "ui_event_flow") {
          expect(UI_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(uiEventFlowModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "module_contract") {
          expect(MODULE_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(moduleContractModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else if (row.kind === "algorithm_trace") {
          expect(ALGORITHM_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(algorithmTraceModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        } else {
          expect(row.kind).toBe("block_events");
          expect(EVENT_SCENARIOS.some(s => s.id === row.spec.scenario)).toBe(true);
          expect(blockEventsModelSchema.safeParse(segment?.model).success, row.skillId).toBe(true);
        }
      }
    }
    expect(rows.filter(row => !PENDING_KINDS.includes(row.kind))).toHaveLength(116);
  });
  it("resolves case-insensitive canonical and universe ids, preferring canonical matches", () => {
    for (const row of PIXEL_TOPIC_MAP) expect(resolvePixelTopic([row.skillId.toUpperCase()])?.skillId).toBe(row.skillId);
    for (const row of PIXEL_TOPIC_MAP) for (const ref of row.universeIds) {
      const resolved = resolvePixelTopic([` ${ref.toUpperCase()} `]);
      expect(resolved?.universeIds).toContain(ref);
    }
    expect(resolvePixelTopic(["u.coding.csta.1a-ap-08", "csta.1a.ap.8"])?.skillId).toBe("csta.1a.ap.8");
    expect(resolvePixelTopic([])).toBeUndefined();
    expect(resolvePixelTopic(["no-such-skill"])).toBeUndefined();
  });
  it("leaves unknown and pending lessons unchanged instead of substituting an unrelated demo", () => {
    const lesson = { steps: [{ id: "teach", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    for (const row of PIXEL_TOPIC_MAP) {
      const attached = pixelTeachingDomain.attach?.(lesson, { tutorSlug: "pixel", templateId: "test", graphSkillIds: [row.skillId] });
      if (row.kind && !PENDING_KINDS.includes(row.kind)) expect(isRenderableTeachingSegment(attached?.steps[0]?.teaching)).toBe(true);
      else expect(attached).toBe(lesson);
    }
    expect(pixelTeachingDomain.attach?.(lesson, { tutorSlug: "nova", templateId: "test" })).toBe(lesson);
    expect(pixelTeachingDomain.attach?.(lesson, { tutorSlug: "pixel", templateId: "test", skillCode: "unknown" })).toBe(lesson);
  });
  it("does not overwrite a server teachingModel and can attach to the next eligible step", () => {
    const teachingModel = { version: "server-authored", content: "keep this model" };
    const first = { id: "authored", stage: "learn", kind: "teach", teachingModel };
    const context = { tutorSlug: "pixel", templateId: "preserve", skillCode: "csta.1a.ap.8" };
    const authored = { steps: [first] } as unknown as Lesson;
    expect(pixelTeachingDomain.attach?.(authored, context)).toBe(authored);
    const lesson = { steps: [first, { id: "available", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    const result = pixelTeachingDomain.attach?.(lesson, context);
    expect(result?.steps[0]).toBe(first);
    expect((result?.steps[0] as unknown as { teachingModel: unknown }).teachingModel).toBe(teachingModel);
    expect(isRenderableTeachingSegment(result?.steps[1]?.teaching)).toBe(true);
    expect(lesson.steps[1]?.teaching).toBeUndefined();
  });
});
