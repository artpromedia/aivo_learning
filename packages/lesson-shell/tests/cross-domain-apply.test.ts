/**
 * applyCrossDomainPlan — presentation flags are only ever ADDED, a bridge is
 * modeled before the first guided step, and the target script is untouched.
 */
import { describe, expect, it } from "vitest";
import type { CrossDomainSupportPlan } from "@aivo/pedagogy";
import { applyCrossDomainPlan } from "../src/cross-domain.js";
import { standardRenderProfile } from "../src/adaptation.js";
import { projectLessonForClient } from "../src/answer-key.js";
import { getTemplateById } from "../src/templates/index.js";

const lesson = getTemplateById("spark.what-plants-need.v1")!.lesson;
const basePlan = (actions: CrossDomainSupportPlan["actions"]): CrossDomainSupportPlan => ({
  schema: "cross-domain-support-plan/v1",
  target: { subject: "science", skillId: "ngss.3-ls1-1" },
  pins: { projectionRevision: "r1", relationsDigest: "d1", computedAt: "2026-11-09T00:00:00.000Z" },
  actions,
  considered: [],
  uncertainty: [],
  assessmentSupports: [],
  creditPolicy: "none",
});
const bridge: CrossDomainSupportPlan["actions"][number] = {
  kind: "strategy_bridge",
  relationId: "FIXTURE-REL",
  relationVersion: 1,
  sourceEvidenceIds: ["s:1"],
  supports: [],
  bridge: { title: "Point to the proof", learnerCue: "Let's use the point-to-the-proof steps we practised.", modelChunks: ["Find what we observed.", "Say how it shows the claim."] },
  provisional: true,
  targetCheck: "fresh check",
  retainIf: "x",
  rejectIf: "y",
};

describe("applyCrossDomainPlan", () => {
  it("a bridge tool rides on the bridge step; its explanation is never in the chunks (no answer before the try-it)", () => {
    const tool = { kind: "observation_table" as const, instruction: "Pick the row that supports the claim.", claim: "Plants with light grew taller.", columns: ["Plant", "Light", "Height after 7 days (cm)"], rows: [["A", "yes", "9"], ["B", "no", "3"]], supportingRowIndex: 0, explanation: "Plant A had light and grew to 9 cm." };
    const out = applyCrossDomainPlan(lesson, standardRenderProfile(), basePlan([{ ...bridge, bridge: { ...bridge.bridge!, tool } }]));
    const step = out.lesson.steps.find((s) => s.id === "xd-FIXTURE-REL")!;
    expect(step.bridgeTool).toEqual(tool);
    expect(step.chunks).toEqual(["Find what we observed.", "Say how it shows the claim."]);
    expect(JSON.stringify(step.chunks)).not.toContain(tool.explanation);
    expect(projectLessonForClient(out.lesson).steps.find((s) => s.id === "xd-FIXTURE-REL")!.bridgeTool).toEqual(tool);
  });

  it("an empty plan changes nothing", () => {
    const out = applyCrossDomainPlan(lesson, standardRenderProfile(), basePlan([]));
    expect(out.lesson).toBe(lesson);
    expect(out.bridgeStepIds).toEqual([]);
  });

  it("presentation support only adds flags and chips; it never turns a flag off", () => {
    const on = { ...standardRenderProfile(), readAloudAuto: true, largeText: true };
    const out = applyCrossDomainPlan(lesson, on, basePlan([{ ...bridge, kind: "presentation_access", relationId: null, relationVersion: null, bridge: null, supports: ["chunking"] }]));
    expect(out.renderProfile).toMatchObject({ readAloudAuto: true, largeText: true, chunking: true });
    expect(out.renderProfile.supports).toContain("Smaller steps");
    expect(out.lesson.steps).toEqual(lesson.steps);
  });

  it("a bridge is a teaching step placed before the first guided step; the target items are untouched", () => {
    const out = applyCrossDomainPlan(lesson, standardRenderProfile(), basePlan([bridge]));
    const ids = out.lesson.steps.map((s) => s.id);
    const guidedAt = out.lesson.steps.findIndex((s) => s.stage === "guided");
    expect(ids.indexOf("xd-FIXTURE-REL")).toBe(guidedAt - 1);
    const step = out.lesson.steps[guidedAt - 1]!;
    expect(step).toMatchObject({ kind: "teach", stage: "learn", purpose: "teaching", objectiveRole: "target" });
    expect(step.masteryDelta).toBeUndefined();
    expect(out.lesson.steps.filter((s) => s.id !== "xd-FIXTURE-REL")).toEqual(lesson.steps);
    // Applying twice does not duplicate the bridge.
    expect(applyCrossDomainPlan(out.lesson, standardRenderProfile(), basePlan([bridge])).lesson.steps).toHaveLength(out.lesson.steps.length);
    // The wire carries the bridge copy and still no keys.
    const wire = JSON.stringify(projectLessonForClient(out.lesson));
    expect(wire).toContain("point-to-the-proof");
    expect(wire).not.toContain('"correct":true');
  });
});
