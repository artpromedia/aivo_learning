/**
 * All-Tutors Agentic Program — select_regulation_activity executor tests.
 *
 * The selector must be deterministic, honest about impossible filters,
 * bounded for the turn prompt, and menu-only: reviewed offers, never
 * emotional diagnosis, never crisis/escalation content (that lives in the
 * deterministic safety layer upstream).
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  selectRegulationActivity,
  SELECT_REGULATION_ACTIVITY_SCHEMA,
  SEL_ACTIVITY_BANK,
} from "../src/agent/domain/sel-activities.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

function ctxWith(
  brain?: Record<string, unknown>,
  frustrationEvent = false,
): DomainToolContext {
  const observation: LessonObservation = {
    beatIndex: 3,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
    prompt: "When something feels hard, what could you try first?",
    learnerResponse: "i dont know",
    isCorrect: false,
    skillId: "sel.self-management.2",
    frustrationEvent,
  };
  return { learnerId: "11111111-1111-4111-8111-111111111111", observation, brain };
}

const brainAt = (level: unknown): Record<string, unknown> => ({
  functioning_level_profile: { level },
});

interface ActivityPayload {
  id: string;
  name: string;
  kind: string;
  duration_sec: number;
  steps: string[];
}

const activityOf = (r: Record<string, unknown>): ActivityPayload => {
  assert.equal(r.error, undefined);
  return r.activity as ActivityPayload;
};
const altIds = (r: Record<string, unknown>): string[] =>
  (r.alternatives as Array<{ id: string }>).map((a) => a.id);

describe("select_regulation_activity schema", () => {
  it("advertises an object schema that names the upstream safety layer", () => {
    assert.equal(
      (SELECT_REGULATION_ACTIVITY_SCHEMA.parameters as { type: string }).type,
      "object",
    );
    assert.equal(SELECT_REGULATION_ACTIVITY_SCHEMA.parameters.additionalProperties, false);
    assert.match(SELECT_REGULATION_ACTIVITY_SCHEMA.description, /crisis/i);
    assert.match(SELECT_REGULATION_ACTIVITY_SCHEMA.description, /deterministic safety layer/i);
    assert.match(SELECT_REGULATION_ACTIVITY_SCHEMA.description, /rather than inferring an emotion/i);
    const props = (SELECT_REGULATION_ACTIVITY_SCHEMA.parameters as {
      properties: Record<string, { enum?: string[] }>;
    }).properties;
    assert.deepEqual(props.need.enum, [
      "frustration",
      "fatigue",
      "overstimulation",
      "disappointment",
      "restlessness",
    ]);
    assert.deepEqual(props.kind.enum, ["regulation", "reflection"]);
  });
});

describe("select_regulation_activity happy paths", () => {
  it("selects a regulation activity for frustration with capped alternatives", () => {
    const result = selectRegulationActivity({ need: "frustration" }, ctxWith());
    const activity = activityOf(result);
    assert.equal(activity.id, "box-breathing");
    assert.equal(activity.kind, "regulation");
    assert.ok(activity.steps.length >= 2 && activity.steps.length <= 4);
    assert.ok(activity.duration_sec > 0);
    assert.deepEqual(altIds(result), ["finger-trace-breathing", "hand-squeeze"]);
  });

  it("selects a reflection activity when kind is reflection", () => {
    const result = selectRegulationActivity(
      { need: "disappointment", kind: "reflection" },
      ctxWith(brainAt("STANDARD")),
    );
    const activity = activityOf(result);
    assert.equal(activity.id, "feelings-check-in-card");
    assert.equal(activity.kind, "reflection");
    assert.deepEqual(altIds(result), ["draw-your-feeling", "gratitude-pair"]);
  });

  it("honors max_duration_sec strictly", () => {
    const result = selectRegulationActivity(
      { need: "frustration", max_duration_sec: 30 },
      ctxWith(),
    );
    const activity = activityOf(result);
    assert.equal(activity.id, "hand-squeeze");
    assert.ok(activity.duration_sec <= 30);
    assert.deepEqual(altIds(result), ["shoulder-rolls"]);
  });
});

describe("select_regulation_activity no-need default", () => {
  it("offers a universal regulation reset instead of inferring an emotion", () => {
    const result = selectRegulationActivity({}, ctxWith());
    const activity = activityOf(result);
    assert.equal(activity.id, "water-break");
    assert.equal(activity.kind, "regulation");
    assert.deepEqual(altIds(result), ["shoulder-rolls"]);
  });

  it("ignores observation.frustrationEvent — the tool never diagnoses", () => {
    const calm = selectRegulationActivity({}, ctxWith(undefined, false));
    const frustrated = selectRegulationActivity({}, ctxWith(undefined, true));
    assert.deepEqual(calm, frustrated);
  });
});

describe("select_regulation_activity functioning-level gating", () => {
  it("widens the menu when the brain names a level the entry supports", () => {
    const args = { need: "overstimulation", kind: "regulation" };
    const known = selectRegulationActivity(args, ctxWith(brainAt("STANDARD")));
    const unknown = selectRegulationActivity(args, ctxWith());
    assert.deepEqual(altIds(known), ["finger-trace-breathing", "grounding-5-4-3-2-1"]);
    // Without a known level, verbal-dependent activities must not surface.
    assert.deepEqual(altIds(unknown), ["finger-trace-breathing", "hand-squeeze"]);
  });

  it("accepts a lowercase brain level and treats junk levels as unknown", () => {
    const lower = selectRegulationActivity(
      { need: "overstimulation", kind: "regulation" },
      ctxWith(brainAt("standard")),
    );
    assert.deepEqual(altIds(lower), ["finger-trace-breathing", "grounding-5-4-3-2-1"]);
    for (const junk of ["ULTRA", 42, null, { level: "STANDARD" }]) {
      const result = selectRegulationActivity({}, ctxWith(brainAt(junk)));
      assert.equal(activityOf(result).id, "water-break", "junk level falls back to universal");
    }
  });

  it("never hands a PRE_SYMBOLIC learner an activity outside their level", () => {
    const byId = new Map(SEL_ACTIVITY_BANK.map((a) => [a.id, a]));
    const needs = ["frustration", "fatigue", "overstimulation", "disappointment", "restlessness"];
    for (const need of [undefined, ...needs]) {
      for (const kind of [undefined, "regulation", "reflection"]) {
        const result = selectRegulationActivity(
          { ...(need ? { need } : {}), ...(kind ? { kind } : {}) },
          ctxWith(brainAt("PRE_SYMBOLIC")),
        );
        if (typeof result.error === "string") continue;
        const entry = byId.get(activityOf(result).id);
        assert.ok(entry, "selected activity exists in the bank");
        assert.ok(
          entry!.functioningLevels.includes("PRE_SYMBOLIC"),
          `${entry!.id} offered beyond its levels`,
        );
      }
    }
  });

  it("refuses honestly when no reflection activity exists at PRE_SYMBOLIC", () => {
    const result = selectRegulationActivity(
      { need: "disappointment", kind: "reflection" },
      ctxWith(brainAt("PRE_SYMBOLIC")),
    );
    assert.ok(typeof result.error === "string" && result.error.includes("no reviewed activity"));
    assert.equal(result.activity, undefined, "no fallback across functioning levels");
  });
});

describe("select_regulation_activity honest failures", () => {
  it("refuses any need outside the enum with the safety-layer pointer", () => {
    const expected =
      "unsupported need — regulation menu only; safety concerns are handled by the deterministic safety layer";
    for (const need of ["self_harm", "crisis", "panic", "meltdown", "", 42, null, ["frustration"]]) {
      const result = selectRegulationActivity(
        { need } as Record<string, unknown>,
        ctxWith(brainAt("STANDARD")),
      );
      assert.equal(result.error, expected);
      assert.equal(result.activity, undefined);
    }
  });

  it("refuses an invalid kind", () => {
    const result = selectRegulationActivity({ kind: "escalation" }, ctxWith());
    assert.ok(typeof result.error === "string" && result.error.includes("kind"));
  });

  it("refuses a non-positive or non-numeric max_duration_sec", () => {
    for (const bad of [-5, 0, Number.NaN, "60", {}]) {
      const result = selectRegulationActivity(
        { max_duration_sec: bad } as Record<string, unknown>,
        ctxWith(),
      );
      assert.ok(typeof result.error === "string" && result.error.includes("max_duration_sec"));
    }
  });

  it("refuses an impossible time budget with actionable guidance", () => {
    const result = selectRegulationActivity(
      { need: "fatigue", max_duration_sec: 10 },
      ctxWith(brainAt("STANDARD")),
    );
    assert.ok(typeof result.error === "string" && result.error.includes("max_duration_sec"));
  });

  it("never throws on hostile args", () => {
    for (const args of [
      { need: {} },
      { kind: 7 },
      { max_duration_sec: Number.POSITIVE_INFINITY },
      { need: "frustration", kind: null },
    ]) {
      assert.doesNotThrow(() =>
        selectRegulationActivity(args as Record<string, unknown>, ctxWith()),
      );
    }
  });
});

describe("select_regulation_activity output bounding", () => {
  it("caps alternatives at 2 and steps at 4 short phrases", () => {
    const result = selectRegulationActivity(
      { need: "restlessness" },
      ctxWith(brainAt("STANDARD")),
    );
    const activity = activityOf(result);
    assert.ok((result.alternatives as unknown[]).length <= 2);
    assert.ok(activity.steps.length >= 2 && activity.steps.length <= 4);
    assert.ok(activity.steps.every((s) => s.length <= 200));
    assert.ok(activity.name.length <= 60);
  });

  it("is deterministic: identical input yields an identical payload", () => {
    const a = selectRegulationActivity({ need: "fatigue" }, ctxWith(brainAt("SUPPORTED")));
    const b = selectRegulationActivity({ need: "fatigue" }, ctxWith(brainAt("SUPPORTED")));
    assert.deepEqual(a, b);
  });
});

describe("select_regulation_activity reviewed-bank invariants", () => {
  it("keeps the bank at 12-16 well-formed entries with unique ids", () => {
    assert.ok(SEL_ACTIVITY_BANK.length >= 12 && SEL_ACTIVITY_BANK.length <= 16);
    const ids = new Set(SEL_ACTIVITY_BANK.map((a) => a.id));
    assert.equal(ids.size, SEL_ACTIVITY_BANK.length);
    for (const a of SEL_ACTIVITY_BANK) {
      assert.ok(a.steps.length >= 2 && a.steps.length <= 4, `${a.id} step count`);
      assert.ok(a.steps.every((s) => s.length > 0 && s.length <= 200));
      assert.ok(a.durationSec > 0);
      assert.ok(a.needs.length > 0 && a.functioningLevels.length > 0);
      assert.ok(["regulation", "reflection"].includes(a.kind));
    }
  });

  it("offers, never asserts: no step or name diagnoses the learner's emotion", () => {
    const diagnosis = /\byou (must )?feel\b|\byou are (sad|mad|angry|upset|scared|anxious|frustrated|tired|overwhelmed)\b/i;
    for (const a of SEL_ACTIVITY_BANK) {
      for (const text of [a.name, ...a.steps]) {
        assert.ok(!diagnosis.test(text), `emotional claim in ${a.id}: "${text}"`);
      }
    }
  });

  it("contains no crisis-response content anywhere in the module", () => {
    const responseContent = /suicide|self[- ]?harm|hotline|lifeline|911|emergenc/i;
    for (const a of SEL_ACTIVITY_BANK) {
      for (const text of [a.name, ...a.steps]) {
        assert.ok(!responseContent.test(text), `crisis content in ${a.id}`);
      }
    }
    // Whole-source scan: the disclaimer may SAY "crisis" (to point the model
    // at the upstream safety layer) but the module must carry no scripts,
    // numbers, or instructions for responding to one.
    const source = readFileSync(
      fileURLToPath(new URL("../src/agent/domain/sel-activities.ts", import.meta.url)),
      "utf8",
    );
    assert.ok(!responseContent.test(source));
  });
});
