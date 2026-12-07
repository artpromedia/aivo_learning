/**
 * CC7: learning-svc sends `support_context` to ai-svc on the Lesson Shell,
 * Studio and reserve paths, and the block is part of the grounding key.
 *
 *  - The builder: null without a profile; the age band from the birth date
 *    (8 is never the preschool band); an umbrella subject takes the more
 *    supportive presentation of its parts; adult choices and exclusions flow.
 *  - Both ai-svc clients send `support_context` only when given one.
 *  - The grounding key binds the block: a script generated under one block is
 *    not read back after low_stimulation, reading_load or content_exclusions
 *    change, and a cell without the block keeps its pre-CC7 key. The Lesson
 *    Shell reserve matches on this same key (lesson-reserve.ts).
 *  - Studio: the plan carries the block, puts ai-svc's exact exclusion line
 *    first in `context.supports` (the message digests cover it), and the
 *    profile pin, and so the Studio scope and reserve, change with the block.
 *  - The exclusion line is checked against ai-svc's own source text.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTENT_TOPICS, supportContextFor, type SupportContextWire } from "@aivo/aivo-intelligence-contracts";
import { mayaSupportProfileFixture, tomiSupportProfileFixture, typicalSupportProfileFixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import type { GoverningProfileLookup } from "@aivo/db";
import type { LearnerSupportProfile } from "@aivo/pedagogy";
import { generateLessonContent, generateLessonStudioTurn } from "../src/services/content-generator.js";
import { LESSON_STUDIO_DENY_SENSITIVE, LESSON_STUDIO_SUPPORT_MAX_CHARS } from "../src/services/iep-goal-summary.js";
import { resolveLeveledTemplate, scriptGroundingKey, type LeveledCell, type ScriptStore } from "../src/services/lesson-script-generator.js";
import { resolveStudioPlan, type ResolvedStudioPlan, type StudioAssignmentRow } from "../src/services/lesson-studio-plan.js";
import {
  lessonSupportContextFor,
  mergeSupportContexts,
  studioContentExclusionSupport,
  supportAgeBandForBirthDate,
  supportContextDigest,
  supportContextForCell,
} from "../src/services/support-context.js";
import { stubGenerateFor } from "./helpers/c9-stub-lesson.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const AS_OF = new Date("2026-12-07T12:00:00Z");
const LOG = { warn: () => {}, info: () => {} };

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function maya(over: Partial<LearnerSupportProfile> = {}): LearnerSupportProfile {
  return { ...(mayaSupportProfileFixture as unknown as LearnerSupportProfile), ...over };
}

/* -------------------------------- Builder -------------------------------- */

test("builder: no profile, no block", () => {
  assert.equal(lessonSupportContextFor({ subject: "Mathematics", supportProfile: null }), null);
  assert.equal(lessonSupportContextFor({ subject: "Mathematics", supportProfile: undefined, dateOfBirth: "2017-01-01" }), null);
});

test("builder: one subject is the Phase 0 wire for that subject, with the age band from the birth date", () => {
  const profile = maya();
  const built = lessonSupportContextFor({ subject: "Mathematics", supportProfile: profile, dateOfBirth: "2017-03-01", asOf: AS_OF });
  assert.deepEqual(built, supportContextFor(profile as never, "math", { ageBand: "8_10", adult: { accommodations: [] } }));
  assert.equal(built!.age_band, "8_10");
  assert.equal(built!.low_stimulation, true);
  assert.equal(built!.speech_optional, true, "an AAC user is never required to speak");
  // An unknown birth date is an unknown band, never a guessed one.
  assert.equal(lessonSupportContextFor({ subject: "Mathematics", supportProfile: profile, dateOfBirth: null })!.age_band, null);
});

test("builder: a learner who has turned 8 is never in the preschool band", () => {
  assert.equal(supportAgeBandForBirthDate("2018-12-07", AS_OF), "8_10");
  assert.equal(supportAgeBandForBirthDate("2018-12-08", AS_OF), "3_7");
  assert.equal(supportAgeBandForBirthDate(new Date("2008-12-07T00:00:00Z"), AS_OF), "18_21");
  assert.equal(supportAgeBandForBirthDate(undefined, AS_OF), null);
});

test("builder: adult choices and content exclusions reach the block; nothing else is added", () => {
  const profile = maya({ contentExclusions: [{ topic: "food_and_eating", source: "parent" }, { topic: "violence", source: "iep_team" }] });
  const built = lessonSupportContextFor({
    subject: "Mathematics",
    supportProfile: profile,
    adultAccommodations: ["reduced_choices", "simplified_language"],
    asOf: AS_OF,
  })!;
  assert.deepEqual(built.content_exclusions, ["food_and_eating", "violence"]);
  assert.equal(built.reading_load, "short");
  assert.ok(built.choice_load < 6);
  assert.deepEqual(Object.keys(built).sort(), Object.keys(supportContextFor(profile as never, "math", { ageBand: null })).sort());
});

test("builder: an umbrella subject takes the more supportive presentation of its parts", () => {
  // Reading is placed; writing is not, so writing reads the early stage.
  const profile: LearnerSupportProfile = {
    ...(tomiSupportProfileFixture as unknown as LearnerSupportProfile),
    academic: { reading: (typicalSupportProfileFixture as unknown as LearnerSupportProfile).academic.reading! },
  };
  const reading = supportContextFor(profile as never, "reading", { ageBand: null, adult: { accommodations: [] } });
  const writing = supportContextFor(profile as never, "writing", { ageBand: null, adult: { accommodations: [] } });
  assert.notEqual(reading.reading_load, writing.reading_load, "the fixture must differ by part");
  const merged = lessonSupportContextFor({ subject: "Reading & Writing", supportProfile: profile, asOf: AS_OF })!;
  assert.equal(merged.reading_load, writing.reading_load);
  assert.equal(merged.choice_load, Math.min(reading.choice_load, writing.choice_load));
  assert.equal(merged.early_learning_stage, "pre_intentional");
  assert.deepEqual(merged.communication_modes, reading.communication_modes);
  assert.deepEqual(mergeSupportContexts([reading]), reading);
});

test("a cell's block never carries more choices than the cell's access plan", () => {
  const ctx = lessonSupportContextFor({ subject: "Mathematics", supportProfile: maya(), asOf: AS_OF })!;
  assert.equal(ctx.choice_load, 6);
  assert.equal(supportContextForCell(ctx, 4)!.choice_load, 4, "the plan ceiling of 4 holds");
  assert.equal(supportContextForCell(ctx, 3)!.choice_load, 3, "a governed maximum of 3 holds");
  assert.equal(supportContextForCell(ctx, 5)!.choice_load, 4, "5 is not a choice load; the next one down is sent");
  const reduced = { ...ctx, choice_load: 2 as const };
  assert.equal(supportContextForCell(reduced, 4), reduced, "a lower load is never raised");
  assert.equal(supportContextForCell(ctx, undefined), ctx);
  assert.equal(supportContextForCell(null, 4), null);
  // Only choice_load changes.
  assert.deepEqual({ ...supportContextForCell(ctx, 3)!, choice_load: ctx.choice_load }, ctx);
});

/* ----------------------------- Request bodies ----------------------------- */

function captureFetch(): Array<Record<string, unknown>> {
  const bodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    bodies.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response(
      JSON.stringify({ content: "{}", model: "fake", prompt_tokens: 1, completion_tokens: 1, quality_score: 1, quality_gate_passed: true, quality_gate_log: {} }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  return bodies;
}

const GEN = {
  subject: "Mathematics",
  topic: "Fractions",
  gradeTarget: "4",
  deliveryLevel: "4",
  functioningLevel: "STANDARD",
  brainContext: { access_plan: { choiceCount: 4 } },
};

test("both ai-svc clients send support_context beside the access plan, and only when given one", async () => {
  const ctx = lessonSupportContextFor({ subject: "Mathematics", supportProfile: maya(), asOf: AS_OF })!;
  const bodies = captureFetch();
  await generateLessonContent(GEN);
  await generateLessonContent({ ...GEN, supportContext: ctx });
  const studio = {
    ...GEN,
    studioRequest: { context: { objective: "x" } },
    studioMessageDigests: { system_sha256: "a".repeat(64), user_sha256: "b".repeat(64) },
  };
  await generateLessonStudioTurn(studio);
  await generateLessonStudioTurn({ ...studio, supportContext: ctx });
  assert.equal("support_context" in bodies[0]!, false);
  assert.deepEqual(bodies[1]!.support_context, ctx);
  assert.deepEqual(bodies[1]!.brain_context, GEN.brainContext, "the access plan is unchanged");
  assert.equal("support_context" in bodies[2]!, false);
  assert.deepEqual(bodies[3]!.support_context, ctx);
});

/* ----------------------------- Grounding key ------------------------------ */

function cell(over: Partial<LeveledCell> = {}): LeveledCell {
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode: "4.NF.2", topic: "Comparing fractions", gradeTarget: "4", deliveryLevel: "4",
    functioningLevel: "STANDARD", difficultyBand: "on_grade", locale: "en", accessPlanClass: "standard",
    brainContext: { learner_id: "L1", tenant_id: "T1" }, ...over,
  };
}

const BASE_CTX: SupportContextWire = lessonSupportContextFor({ subject: "Mathematics", supportProfile: maya(), asOf: AS_OF })!;

test("grounding key: a cell without the block keeps its key; any changed field is a different cell", () => {
  const plain = scriptGroundingKey(cell());
  assert.equal(scriptGroundingKey(cell({ supportContext: null })), plain);
  assert.equal(scriptGroundingKey(cell({ supportContext: undefined })), plain);
  const withCtx = scriptGroundingKey(cell({ supportContext: BASE_CTX }));
  assert.notEqual(withCtx, plain);
  assert.equal(scriptGroundingKey(cell({ supportContext: structuredClone(BASE_CTX) })), withCtx);
  const variants: Array<[string, SupportContextWire]> = [
    ["low_stimulation", { ...BASE_CTX, low_stimulation: !BASE_CTX.low_stimulation }],
    ["reading_load", { ...BASE_CTX, reading_load: BASE_CTX.reading_load === "grade" ? "short" : "grade" }],
    ["content_exclusions", { ...BASE_CTX, content_exclusions: ["romance"] }],
    ["demand_style", { ...BASE_CTX, demand_style: BASE_CTX.demand_style === "direct" ? "low_demand" : "direct" } as SupportContextWire],
    ["speech_optional", { ...BASE_CTX, speech_optional: !BASE_CTX.speech_optional }],
  ];
  for (const [field, changed] of variants) {
    assert.notEqual(scriptGroundingKey(cell({ supportContext: changed })), withCtx, `${field} must change the key`);
    assert.notEqual(supportContextDigest(changed), supportContextDigest(BASE_CTX), `${field} must change the digest`);
  }
});

function keyedStore() {
  const rows = new Map<string, any>();
  const store: ScriptStore = {
    loadActive: async (c) => rows.get(scriptGroundingKey(c)) ?? null,
    save: async (c, row) => {
      rows.set(row.groundingKey ?? scriptGroundingKey(c), {
        id: `row-${rows.size + 1}`, template: JSON.parse(JSON.stringify(row.template)), model: row.model, qualityLog: row.qualityLog,
        safetyGateResult: row.safetyGateResult, contentHash: row.contentHash, createdAt: new Date("2026-11-01T00:00:00Z"), generationInputs: row.generationInputs,
      });
      return { id: `row-${rows.size}` };
    },
  };
  return { store, rows };
}

test("a script generated for one support context is not served after low_stimulation, reading_load or exclusions change", async (t) => {
  const prior = process.env.AIVO_LESSON_SCRIPT_MODE;
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  t.after(() => {
    if (prior === undefined) delete process.env.AIVO_LESSON_SCRIPT_MODE;
    else process.env.AIVO_LESSON_SCRIPT_MODE = prior;
  });
  const { store } = keyedStore();
  const stub = stubGenerateFor();
  const first = cell({ supportContext: BASE_CTX });
  const out = await resolveLeveledTemplate(store, first, LOG, stub.generate);
  assert.equal(out.outcome, "generated", out.outcome === "failed" ? out.reason : "");
  assert.equal((out as { cacheHit?: boolean }).cacheHit, false);
  assert.equal(stub.calls.length, 1);
  assert.deepEqual(stub.calls[0]!.supportContext, BASE_CTX, "the generator is told the block");
  // The same block is a cache hit.
  const again = await resolveLeveledTemplate(store, cell({ supportContext: structuredClone(BASE_CTX) }), LOG, stub.generate);
  assert.equal(again.outcome, "generated");
  assert.equal((again as { cacheHit?: boolean }).cacheHit, true);
  assert.equal(stub.calls.length, 1);
  // Each change regenerates instead of reading the old script.
  const changes: SupportContextWire[] = [
    { ...BASE_CTX, low_stimulation: !BASE_CTX.low_stimulation },
    { ...BASE_CTX, reading_load: "short" },
    { ...BASE_CTX, content_exclusions: ["food_and_eating"] },
  ];
  for (const [i, changed] of changes.entries()) {
    const fresh = await resolveLeveledTemplate(store, cell({ supportContext: changed }), LOG, stub.generate);
    assert.equal(fresh.outcome, "generated", fresh.outcome === "failed" ? fresh.reason : "");
    assert.equal((fresh as { cacheHit?: boolean }).cacheHit, false, `change ${i} must not read the old script`);
    assert.equal(stub.calls.length, 2 + i);
    assert.deepEqual(stub.calls[1 + i]!.supportContext, changed);
  }
  // A cell without a block sends none.
  await resolveLeveledTemplate(keyedStore().store, cell(), LOG, stub.generate);
  assert.equal("supportContext" in stub.calls.at(-1)!, false);
});

/* --------------------------------- Studio --------------------------------- */

const APPROVED_LOOKUP = {
  status: "approved",
  revision: {
    id: "rev-cc7-1",
    profileVersion: 2,
    accessProfile: { responseMode: "touch", readingDemand: "4", audioSupport: true },
    cognitiveProfile: { stepSize: "micro", breakPolicy: "frequent" },
  },
  requiredAccommodations: [],
  requiredAccommodationSources: [],
} as unknown as Extract<GoverningProfileLookup, { status: "approved" }>;

const DEFAULT_PREFS = { readAloud: false, reducedMotion: false, highContrast: false, largeText: false, captions: false, dyslexiaFont: false } as never;

function studioDb(learnerRow: Record<string, unknown>) {
  const row = {
    id: "learner-cc7-1",
    name: "Test Learner",
    gradeLevel: "4",
    curriculumAlignment: { grade_band: "4", delivery_level: "4" },
    supportPreferences: {},
    externalSchool: null,
    supportProfile: null,
    dateOfBirth: "2017-03-01",
    ...learnerRow,
  };
  const brainRow = {
    id: "brain-cc7-1",
    version: 1,
    approvalStatus: "approved",
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "4", delivery_level: "4" },
    functioningLevelProfile: { level: "STANDARD" },
    visualIdentity: {},
  };
  let selectCalls = 0;
  const chain = (rows: unknown[]) => ({
    from: () => ({ where: () => ({ limit: async () => rows, orderBy: () => ({ limit: async () => rows }) }) }),
  });
  return {
    execute: async () => ({ rows: [{ managed: false, active_revision_id: null, active_profile_version: null, brain_id: null }] }),
    select: () => {
      selectCalls += 1;
      if (selectCalls === 1) return chain([row]);
      if (selectCalls === 2) return chain([brainRow]);
      return chain([{ baselineCompletedAt: new Date() }]);
    },
  };
}

function assignment(): StudioAssignmentRow {
  return {
    id: "asg-row-cc7",
    tenantId: "tenant-cc7",
    learnerId: "learner-cc7-1",
    tutorSlug: "nova",
    assignmentId: "asg-cc7",
    occurrenceId: "occ-cc7-1",
    objective: { id: "obj-4nf2", version: "1", text: "Compare two fractions with different denominators using visual models.", graphSkillId: "ccss-math.4.NF.A.2", standardCodes: ["4.NF.A.2"] },
    rubric: {
      id: "rub-4nf2",
      version: "1",
      source: "host_authored",
      criteria: [{ id: "c1", text: "Explains which fraction is greater using a model." }],
      allowedModes: ["manipulate", "type", "ink", "dictate"],
    },
    plan: { subject: "Mathematics", subjectSlug: "math", targetGrade: "4", stepCount: 4, allowedTools: ["mark", "model", "compose"], maxChoices: 4, language: "English" },
    stepOccurrences: ["so_1", "so_2", "so_3", "so_4"],
  } as unknown as StudioAssignmentRow;
}

async function studioPlan(supportProfile: LearnerSupportProfile | null): Promise<ResolvedStudioPlan> {
  const res = await resolveStudioPlan(studioDb({ supportProfile }), assignment(), {
    lookupProfile: async () => APPROVED_LOOKUP,
    readAccessibilityPrefs: async () => DEFAULT_PREFS,
    resolveInterestTheme: async () => null,
    iepDeps: { readPlane: async () => "canonical", readCanonicalGoals: async () => ({ inForce: false, goals: [] }) },
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  return res as ResolvedStudioPlan;
}

test("Studio: the plan carries the block, the exclusion line leads the supports, and the profile pin follows the block", async () => {
  const none = await studioPlan(null);
  assert.equal(none.supportContext ?? null, null);
  assert.equal(none.context.supports.some((s) => s.startsWith("Exclude all references to:")), false);

  const base = maya({ learnerId: "learner-cc7-1" });
  const plain = await studioPlan(base);
  const expected = lessonSupportContextFor({ subject: "Mathematics", supportProfile: base, dateOfBirth: "2017-03-01" })!;
  assert.deepEqual({ ...plain.supportContext!, choice_load: expected.choice_load }, expected);
  assert.ok(plain.supportContext!.choice_load <= 4, "capped by the plan's choice count");
  assert.equal(plain.supportContext!.age_band, "8_10");
  assert.notEqual(plain.plan.request.profileRevision, none.plan.request.profileRevision);

  const excluded = await studioPlan(maya({ learnerId: "learner-cc7-1", contentExclusions: [{ topic: "violence", source: "parent" }, { topic: "food_and_eating", source: "parent" }] }));
  assert.equal(excluded.context.supports[0], studioContentExclusionSupport(excluded.supportContext));
  assert.equal(
    excluded.context.supports[0],
    "Exclude all references to: food and eating, violence. Use another topic for the same skill and demand, or decline without naming it.",
  );
  assert.notEqual(excluded.plan.request.profileRevision, plain.plan.request.profileRevision);

  // A change only the block carries still moves the pin (and so the Studio scope and reserve match).
  const calmer = await studioPlan(maya({ learnerId: "learner-cc7-1", sensory: { ...base.sensory, lowStimulation: false, sensitivities: { ...base.sensory.sensitivities, auditory: "typical" } } }));
  assert.notEqual(calmer.supportContext!.low_stimulation, plain.supportContext!.low_stimulation);
  assert.deepEqual(calmer.context.supports, plain.context.supports, "the supports alone do not show this change");
  assert.notEqual(calmer.plan.request.profileRevision, plain.plan.request.profileRevision);
});

/* --------------------- Parity with ai-svc's exclusion line --------------------- */

test("the Studio exclusion line is ai-svc's content_exclusion_instruction, label for label", () => {
  const source = readFileSync(resolve(HERE, "../../ai-svc/src/ai_svc/services/content_exclusions.py"), "utf8");
  const table = /_CONTENT_TOPIC_LABELS = \{([\s\S]*?)\n\}/.exec(source)?.[1] ?? "";
  const labels = [...table.matchAll(/"([a-z_]+)": "([^"]+)"/g)].map((m) => [m[1]!, m[2]!] as const);
  assert.deepEqual(labels.map(([code]) => code), [...CONTENT_TOPICS], "same codes, same policy order");
  assert.ok(source.includes(`f"Exclude all references to: {', '.join(labels)}. "`));
  assert.ok(source.includes(`"Use another topic for the same skill and demand, or decline without naming it."`));
  const line = (codes: string[]) => studioContentExclusionSupport({ ...BASE_CTX, content_exclusions: codes as never });
  for (const [code, label] of labels) {
    assert.equal(line([code]), `Exclude all references to: ${label}. Use another topic for the same skill and demand, or decline without naming it.`);
  }
  // Every topic at once, given in reverse: policy order, within the Studio line limits.
  const all = line([...CONTENT_TOPICS].reverse())!;
  assert.equal(all, `Exclude all references to: ${labels.map(([, l]) => l).join(", ")}. Use another topic for the same skill and demand, or decline without naming it.`);
  assert.ok(all.length <= LESSON_STUDIO_SUPPORT_MAX_CHARS);
  assert.equal(LESSON_STUDIO_DENY_SENSITIVE.test(all), false);
  assert.equal(line([]), null);
  assert.equal(studioContentExclusionSupport(null), null);
});
