import { describe, expect, it } from "vitest";
import { extractProseFromLesson, fleschKincaidGrade } from "@aivo/pedagogy";
import { deriveAdaptationProfile } from "../../src/adaptation.js";
import { composeLesson } from "../../src/compose.js";
import { getTemplateById } from "../../src/templates/index.js";
import { CHRONO_TOPIC_MAP } from "../../src/teaching/domains/chrono-topic-map.js";
import { generateChronoTopicSegment } from "../../src/teaching/domains/chrono-generators.js";
import { chronoMapChoices, chronoMapFacts, chronoMapFeedback } from "../../src/teaching/domains/chrono-place-map.js";
import { chronoSourceTaskChoices, chronoSourceTaskFeedback } from "../../src/teaching/domains/chrono-source-inquiry.js";
import { chronoCauseTaskChoices, chronoCauseTaskFeedback } from "../../src/teaching/domains/chrono-cause-consequence.js";
import { chronoTimelineFacts } from "../../src/teaching/domains/chrono-timeline.js";

const copyKeys = new Set(["title", "context", "question", "prompt", "caption", "why", "claim", "explanation", "hints", "label", "date", "dates", "author", "audience", "original", "supportedReading", "citation", "quote", "interpretation", "unknown", "statement", "mechanism", "evidence", "source", "limit", "mode", "region", "earlierRegion", "notes", "detail", "byline", "north", "scale", "status", "bridge"]);
const sharedConstructPrompts = new Set(["chrono-timeline/chronological-order/pick-earliest"]);
function copyStrings(value: unknown, parent = ""): string[] {
  if (typeof value === "string") return copyKeys.has(parent) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((entry) => copyStrings(entry, parent));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, entry]) => copyStrings(entry, key));
  return [];
}

describe("chrono learner copy and construct-specific tasks", () => {
  it("keeps the composed grade-five timeline within the instruction contract's reading ceiling", () => {
    const template = getTemplateById("chrono.moving-west.v1")!;
    const { lesson } = composeLesson({
      template,
      adaptation: deriveAdaptationProfile({
        learnerTenantId: "chrono-copy",
        tutorSlug: "chrono",
        gradeLevel: "5",
        brain: null,
      }),
      mode: "lesson",
    });
    expect(lesson.steps.some((step) => step.teaching?.model.kind === "chrono-timeline")).toBe(true);
    expect(fleschKincaidGrade(extractProseFromLesson(lesson))).toBeLessThanOrEqual(6);
  });

  it("rejects internal names, type-label suffixes, raw IDs and unframed misconceptions", () => {
    for (const row of CHRONO_TOPIC_MAP) {
      if (row.status !== "mapped") continue;
      const model = generateChronoTopicSegment(row, { segmentId: "copy" })!.model;
      const copy = copyStrings(model).join("\n");
      expect(copy, row.canonicalSkillId).not.toMatch(/\bCHRONO\b|:\s*Community(?:\s|$)|\b(?:place|event)-\d+\b|\baivo\.|\bc3\.|\bCHR-\d+\b|Already happened|Read the years aloud if helpful|\bundefined\b|\bNaN\b/);
      expect(copyStrings(model)).not.toContain("Community");
      expect(model.misconception.claim, row.canonicalSkillId).toMatch(/^Someone says: .+Is that right\?$/);
      expect(model.misconception.explanation.length).toBeGreaterThan(40);
      if (["PRE_K", "K", "1", "2"].includes(row.gradeBand) && ["chrono-source-inquiry", "chrono-cause-consequence"].includes(model.kind)) {
        for (const task of [model.guided, model.fresh]) expect(task.prompt).not.toMatch(/Transfer the evidence check|claim-limit check|explained contribution|shaped the choices|explanatory link/);
      }
      if (model.kind === "chrono-timeline" && ["K", "1", "2"].includes(row.gradeBand)) {
        expect(model.guided.prompt).toContain("which happened first?");
        for (const task of [model.guided, model.fresh]) {
          if (task.state.events.every((event) => event.time > 0)) expect(chronoTimelineFacts(task.state).events.every((event) => !event.dateLabel.includes("CE"))).toBe(true);
        }
      }
    }
  });

  it("does not reuse guided wording across different bands and constructs", () => {
    const prompts = new Map<string, { band: string; signature: string; id: string }[]>();
    for (const row of CHRONO_TOPIC_MAP) {
      if (row.status !== "mapped") continue;
      const model = generateChronoTopicSegment(row, { segmentId: "prompt" })!.model;
      const signature = `${model.kind}/${model.construct}/${model.guided.action}`;
      for (const previous of prompts.get(model.guided.prompt) ?? []) {
        if (previous.band === row.gradeBand) continue;
        expect(previous.signature === signature && sharedConstructPrompts.has(signature), `${previous.id} and ${row.canonicalSkillId}: ${model.guided.prompt}`).toBe(true);
      }
      prompts.set(model.guided.prompt, [...(prompts.get(model.guided.prompt) ?? []), { band: row.gradeBand, signature, id: row.canonicalSkillId }]);
    }
  });

  it("provides independently evaluated options for each new guided action without marking the answer", () => {
    const mapModes = new Set<string>();
    const sourceModes = new Set<string>();
    const causeModes = new Set<string>();
    for (const row of CHRONO_TOPIC_MAP) {
      if (row.status !== "mapped") continue;
      const model = generateChronoTopicSegment(row, { segmentId: "actions" })!.model;
      for (const task of [model.guided, model.fresh]) {
        if (model.kind === "chrono-place-map" && "places" in task.state) {
          const typed = task as typeof model.guided;
          mapModes.add(typed.action);
          expect(chronoMapFacts(typed.state)).not.toHaveProperty("direction");
          expect(chronoMapChoices(typed.state).some((choice) => chronoMapFeedback(typed.state, choice.id).accepted)).toBe(true);
          expect(chronoMapFeedback(typed.state, "invalid").accepted).toBe(false);
        } else if (model.kind === "chrono-source-inquiry" && "sources" in task.state) {
          const typed = task as typeof model.guided;
          sourceModes.add(typed.action);
          expect(chronoSourceTaskChoices(typed).some((choice) => chronoSourceTaskFeedback(typed, choice.id).accepted)).toBe(true);
          expect(chronoSourceTaskFeedback(typed, "invalid").accepted).toBe(false);
        } else if (model.kind === "chrono-cause-consequence" && "links" in task.state) {
          const typed = task as typeof model.guided;
          causeModes.add(typed.action);
          expect(chronoCauseTaskChoices(typed).some((choice) => chronoCauseTaskFeedback(typed, choice.id).accepted)).toBe(true);
          expect(chronoCauseTaskFeedback(typed, "invalid").accepted).toBe(false);
        }
      }
    }
    expect([...mapModes].sort()).toEqual(["change", "compare-values", "direction", "flow", "pattern", "read-symbol", "region"]);
    expect([...sourceModes].sort()).toEqual(["choose-follow-up", "choose-support", "classify-statement", "identify-limit", "read-provenance"]);
    expect([...causeModes].sort()).toEqual(["choose-cause", "choose-condition", "trace-effect"]);
  });
});
