/**
 * generated-activity/v1: the template registry, the client capability table,
 * the planner and the shared fixture.
 *
 * The realizer, the check and the serving gates are exercised end to end in
 * learning-svc (`tests/c9-generated-activity*.test.ts`); this file pins what
 * both services and both clients import.
 *
 * FIXTURE (`fixtures/generated-activity-contract.json`) — the cross-language
 * pin between this registry/planner and ai-svc's prompt library:
 *   - `templates`, `gradeBands`, `defaultPlans` and each case's `input` and
 *     `plan` are written from THIS package:
 *       UPDATE_GENERATED_ACTIVITY_FIXTURE=1 pnpm --filter @aivo/lesson-shell exec vitest run tests/generated-activity.test.ts
 *   - each case's `example` (the lesson example ai-svc's prompt shows for
 *     that plan) is written from ai-svc:
 *       UPDATE_GENERATED_ACTIVITY_FIXTURE=1 python -m pytest tests/test_lesson_shell_activity_prompt.py
 *   Without the variable both suites only compare.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_CARRIER_CAPABILITIES,
  ACTIVITY_TEMPLATES,
  GENERATED_ACTIVITY_CONTRACT_VERSION,
  GENERATED_ACTIVITY_PLAN_VERSION,
  activityBandForGrade,
  activityDemandsOfPlan,
  activityTemplateTag,
  carrierAvailable,
  carrierRenderProblem,
  checkGeneratedActivities,
  getActivityTemplate,
  inferObjectiveEvidence,
  parseActivityTemplateTag,
  planLessonActivities,
  portfolioDemandCoverage,
  realizeGeneratedLesson,
  type ActivityAccessClass,
  type ActivityProfileInput,
  type ActivitySlot,
  type LessonActivityPlan,
  type LessonActivityPlanInput,
} from "../src/generated-activity.js";
import { projectActivityForClient, stepActivitySchema } from "../src/generated-activity-contract.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const FIXTURE_PATH = resolve(HERE, "../fixtures/generated-activity-contract.json");
const UPDATE = process.env.UPDATE_GENERATED_ACTIVITY_FIXTURE === "1";

const TUTORS = ["nova", "sage", "spark", "harmony", "homework"] as const;
const GRADES = ["K", "2", "4", "7", "10"] as const;
const ACCESS: readonly ActivityAccessClass[] = ["standard", "reduced_choices", "aac_first"];
const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const PROFILES: ReadonlyArray<ActivityProfileInput | null> = [
  null,
  { fullSupportLadder: true },
  { responseMode: "voice" },
  { responseMode: "pen" },
  { reducedReadingLoad: true, responseMode: "tap" },
];
const OBJECTIVES: ReadonlyArray<readonly string[]> = [
  [],
  ["Sort shapes by their attributes"],
  ["Explain why the two amounts are equal"],
  ["Cite evidence from the text to support a claim"],
  ["Put the events of the story in sequence"],
  ["Draw a picture to show the problem"],
];

/** The example a slot gets from ai-svc is a function of exactly these facts. */
export function slotExampleKey(slot: ActivitySlot, plan: LessonActivityPlan): string {
  if (!slot.template) return slot.kind;
  return [
    activityTemplateTag(slot.template),
    slot.role,
    slot.tier ?? "-",
    Math.max(2, Math.min(3, plan.limits.maxChoices)),
    plan.profile.supportLadder,
    slot.alternateOf ? activityTemplateTag(slot.alternateOf.template) : "-",
  ].join("|");
}

function matrix(): LessonActivityPlanInput[] {
  const inputs: LessonActivityPlanInput[] = [];
  for (const tutorSlug of TUTORS)
    for (const gradeTarget of GRADES)
      for (const accessClass of ACCESS)
        for (const objectiveTexts of OBJECTIVES)
          for (const profile of PROFILES)
            for (const seed of SEEDS) inputs.push({ tutorSlug, gradeTarget, deliveryLevel: gradeTarget, accessClass, objectiveTexts, seed, profile });
  return inputs;
}

interface FixtureCase {
  name: string;
  input: LessonActivityPlanInput;
  plan: LessonActivityPlan;
  example?: unknown;
}
interface Fixture {
  contractVersion: string;
  planVersion: string;
  templates: Array<{ tag: string; kind: string; scored: boolean }>;
  gradeBands: Record<string, string>;
  defaultPlans: Array<{ gradeTarget: string; deliveryLevel: string; plan: LessonActivityPlan }>;
  cases: FixtureCase[];
}

function expectedTemplates(): Fixture["templates"] {
  return ACTIVITY_TEMPLATES.map((t) => ({ tag: activityTemplateTag(t), kind: t.carrier, scored: t.scoring === "keyed" }));
}

const BAND_SAMPLES = ["PK", "K", "3", "5", "6", "8", "9", "12"];

function defaultPlans(): Fixture["defaultPlans"] {
  return ["3", "7", "10"].map((gradeTarget) => ({
    gradeTarget,
    deliveryLevel: gradeTarget,
    plan: planLessonActivities({ tutorSlug: "nova", gradeTarget, deliveryLevel: gradeTarget, accessClass: "standard", objectiveTexts: [], seed: 0 }),
  }));
}

/** A small set of matrix plans that shows every slot example ai-svc can be asked for (greedy set cover). */
function coveringCases(): FixtureCase[] {
  const candidates = new Map<string, { input: LessonActivityPlanInput; plan: LessonActivityPlan; keys: string[] }>();
  for (const input of matrix()) {
    const plan = planLessonActivities(input);
    const keys = [...new Set(plan.slots.map((slot) => slotExampleKey(slot, plan)))].sort();
    const signature = keys.join("\n");
    if (!candidates.has(signature)) candidates.set(signature, { input, plan, keys });
  }
  const uncovered = new Set([...candidates.values()].flatMap((c) => c.keys));
  const cases: FixtureCase[] = [];
  while (uncovered.size > 0) {
    let best: { input: LessonActivityPlanInput; plan: LessonActivityPlan; keys: string[] } | null = null;
    let bestGain = 0;
    for (const candidate of candidates.values()) {
      const gain = candidate.keys.filter((key) => uncovered.has(key)).length;
      if (gain > bestGain) {
        best = candidate;
        bestGain = gain;
      }
    }
    if (!best) break;
    best.keys.forEach((key) => uncovered.delete(key));
    const { input, plan } = best;
    cases.push({
      name: `${cases.length + 1}-${input.tutorSlug}-g${input.gradeTarget}-${input.accessClass}-${plan.profile.supportLadder}-seed${input.seed}`,
      input: { ...input, objectiveTexts: [...input.objectiveTexts] },
      plan,
    });
  }
  return cases;
}

/** One case per line: the fixture is read by tools, and a diff shows which case moved. */
function serializeFixture(fixture: Fixture): string {
  const { cases, ...head } = fixture;
  const body = JSON.stringify(head, null, 2).replace(/\n}$/, "");
  return `${body},\n  "cases": [\n${cases.map((c) => `    ${JSON.stringify(c)}`).join(",\n")}\n  ]\n}\n`;
}

function loadFixture(): Fixture {
  return JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as Fixture;
}

describe("generated-activity registry", () => {
  it("every template has a unique tag, a known carrier and a consistent scoring rule", () => {
    const tags = ACTIVITY_TEMPLATES.map(activityTemplateTag);
    expect(new Set(tags).size).toBe(tags.length);
    for (const template of ACTIVITY_TEMPLATES) {
      expect(ACTIVITY_CARRIER_CAPABILITIES[template.carrier]).toBeDefined();
      expect(template.keyedCriterion === null).toBe(template.scoring === "unscored");
      expect(getActivityTemplate(parseActivityTemplateTag(activityTemplateTag(template)))).toBe(template);
    }
    expect(getActivityTemplate({ id: "sort-into-groups", version: 99 })).toBeNull();
    expect(parseActivityTemplateTag("sort-into-groups")).toBeNull();
  });

  it("drawing and explanation are unscored: no approved scorer reads them, so they stay unassessed", () => {
    for (const id of ["draw-to-show", "explain-your-thinking", "predict-first", "look-back"]) {
      expect(ACTIVITY_TEMPLATES.find((t) => t.id === id)?.scoring).toBe("unscored");
    }
  });
});

describe("client capability table", () => {
  const web = readFileSync(resolve(REPO, "apps/web/src/components/learner/lesson-shell/StepActivity.tsx"), "utf8");
  const mobile = readFileSync(resolve(REPO, "apps/mobile/src/components/lessonShell.tsx"), "utf8");

  it("both dispatchers have a case for every carrier, and name the renderer the table names", () => {
    for (const capability of Object.values(ACTIVITY_CARRIER_CAPABILITIES)) {
      expect(web, `web case ${capability.carrier}`).toContain(`case "${capability.carrier}":`);
      expect(mobile, `mobile case ${capability.carrier}`).toContain(`case "${capability.carrier}":`);
      expect(web, `web renderer ${capability.web}`).toContain(`<${capability.web}`);
      expect(mobile, `mobile renderer ${capability.mobile}`).toContain(`<${capability.mobile}`);
    }
  });

  it("the web renderer shows nothing for a scene-less manipulate or ink step, which is why the table requires a scene", () => {
    expect(web).toMatch(/case "manipulate":\s+if \(!step\.scene\) return null;/);
    expect(web).toMatch(/case "ink":\s+if \(!step\.scene\) return null;/);
    expect(carrierRenderProblem({ kind: "ink", choices: undefined, items: undefined, scene: undefined })).toMatch(/needs a scene/);
    expect(carrierRenderProblem({ kind: "manipulate", choices: undefined, items: undefined, scene: undefined })).toMatch(/needs a scene/);
  });

  it("a reflection, a check-in or an exit with nothing to press is not renderable as an activity", () => {
    for (const kind of ["reflect", "checkin", "exit", "mcq"] as const) {
      expect(carrierRenderProblem({ kind, choices: [], items: undefined, scene: undefined })).toMatch(/at least 2 choices/);
      expect(carrierRenderProblem({ kind, choices: [{ t: "a" }, { t: "b" }], items: undefined, scene: undefined })).toBeNull();
    }
    expect(carrierRenderProblem({ kind: "pads", choices: undefined, items: undefined, scene: undefined })).toMatch(/not a carrier/);
  });

  it("only choice carriers are switch-scan targets, so AAC-first access gets choice alternates", () => {
    const dir = resolve(REPO, "apps/web/src/components/learner/lesson-shell");
    // AG5: carriers register through useLearnerAccessTarget, which adds
    // pointer dwell and registers the same aac-bridge scan target.
    const access = readFileSync(resolve(REPO, "apps/web/src/components/learner/access/LearnerAccessInputProvider.tsx"), "utf8");
    expect(access).toMatch(/export function useLearnerAccessTarget\([\s\S]*?useAACTarget\(/);
    const registers = (file: string) => /\buse(?:AAC|LearnerAccess)Target\(/.test(readFileSync(resolve(dir, file), "utf8"));
    expect(registers("ChoiceGrid.tsx")).toBe(true);
    expect(registers("OrderList.tsx")).toBe(false);
    expect(registers("SpeakPanel.tsx")).toBe(false);
    for (const capability of Object.values(ACTIVITY_CARRIER_CAPABILITIES)) {
      expect(carrierAvailable(capability.carrier, "aac_first", "nova") === null).toBe(capability.scanReachable);
      expect(carrierAvailable(capability.carrier, "standard", "nova")).toBeNull();
    }
    expect(carrierAvailable("manipulate", "standard", "homework")).toBe("carrier_unavailable");
  });
});

describe("planLessonActivities", () => {
  const plans = matrix().map((input) => ({ input, plan: planLessonActivities(input) }));

  it("is deterministic and always eight slots ending in an unscored reflection with choices", () => {
    for (const { input, plan } of plans) {
      expect(planLessonActivities(input)).toEqual(plan);
      expect(plan.slots.map((s) => s.id)).toEqual(["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"]);
      expect(plan.slots[7]!.template).toEqual({ id: "look-back", version: 1 });
      expect(plan.checkSlotId).toBe("s7");
    }
  });

  it("the band follows the grade TARGET, never the delivery level (grade goals survive simplified instructions)", () => {
    for (const gradeTarget of ["4", "7", "10"]) {
      const atGrade = planLessonActivities({ tutorSlug: "sage", gradeTarget, deliveryLevel: gradeTarget, accessClass: "standard", objectiveTexts: [], seed: 4 });
      const simplified = planLessonActivities({ tutorSlug: "sage", gradeTarget, deliveryLevel: "1", accessClass: "standard", objectiveTexts: [], seed: 4 });
      expect(simplified.band).toBe(activityBandForGrade(gradeTarget));
      expect(simplified.slots).toEqual(atGrade.slots);
      expect(simplified.gradeGoal).toEqual({ gradeTarget, deliveryLevel: "1", instructionsSimplified: true });
    }
  });

  it("early grades sort and draw, middle grades use passage evidence and investigations, secondary explains and models", () => {
    const primaries = (grade: string) => new Set(plans.filter((p) => p.input.gradeTarget === grade && p.input.objectiveTexts.length === 0 && p.plan.accessClass === "standard").map((p) => p.plan.evidence.primary));
    expect([...primaries("2")].sort()).toEqual(["draw", "sequence", "sort"]);
    expect(primaries("7").has("cite_evidence")).toBe(true);
    expect(primaries("7").has("investigate")).toBe(true);
    expect(primaries("10").has("explain")).toBe(true);
    expect(primaries("10").has("model")).toBe(true);
  });

  it("the objective's own words pick the evidence when the band has a template for it", () => {
    expect(inferObjectiveEvidence(["Sort shapes by their attributes"])).toContain("sort");
    const sorted = planLessonActivities({ tutorSlug: "nova", gradeTarget: "2", deliveryLevel: "2", accessClass: "standard", objectiveTexts: ["Sort shapes by their attributes"], seed: 1 });
    expect(sorted.evidence).toMatchObject({ primary: "sort", source: "objective_text" });
    const cited = planLessonActivities({ tutorSlug: "nova", gradeTarget: "7", deliveryLevel: "7", accessClass: "standard", objectiveTexts: ["Cite evidence from the text to support a claim"], seed: 1 });
    expect(cited.evidence.primary).toBe("cite_evidence");
    // A band without a template for the named evidence falls back to its default.
    const early = planLessonActivities({ tutorSlug: "nova", gradeTarget: "2", deliveryLevel: "2", accessClass: "standard", objectiveTexts: ["Cite evidence from the text to support a claim"], seed: 0 });
    expect(early.evidence.source).toBe("band_default");
  });

  it("no lesson asks for a drawing and an explanation, and the check of an unscored construct is keyed", () => {
    for (const { plan } of plans) {
      const unscored = plan.slots.filter((s) => s.role === "practice" && getActivityTemplate(s.template)?.scoring === "unscored");
      expect(unscored.length).toBeLessThanOrEqual(1);
      const check = plan.slots.find((s) => s.id === plan.checkSlotId)!;
      expect(getActivityTemplate(check.template)?.scoring).toBe("keyed");
      const primary = getActivityTemplate(plan.slots[4]!.alternateOf?.template ?? plan.slots[4]!.template)!;
      if (primary.scoring === "unscored" && plan.accessClass === "standard") expect(check.alternateOf?.reason).toBe("unscored_construct");
    }
  });

  it("the standard portfolio exercises drawing, manipulation and explanation", () => {
    const standard = plans.filter((p) => p.plan.accessClass === "standard" && p.input.tutorSlug !== "homework").map((p) => p.plan);
    expect(portfolioDemandCoverage(standard)).toEqual({ drawing: true, manipulation: true, explanation: true });
  });

  it("AAC-first access loses every non-scan work surface and gets an objective-preserving choice alternate", () => {
    for (const { plan } of plans.filter((p) => p.plan.accessClass === "aac_first")) {
      for (const slot of plan.slots) {
        if (!slot.template) continue;
        const template = getActivityTemplate(slot.template)!;
        expect(ACTIVITY_CARRIER_CAPABILITIES[template.carrier].scanReachable, `${slot.id} ${template.id}`).toBe(true);
      }
      expect(activityDemandsOfPlan(plan).filter((d) => d === "drawing" || d === "manipulation" || d === "explanation")).toEqual([]);
    }
    const aac = planLessonActivities({ tutorSlug: "nova", gradeTarget: "2", deliveryLevel: "2", accessClass: "aac_first", objectiveTexts: [], seed: 0 });
    expect(aac.slots[4]).toMatchObject({ kind: "mcq", template: { id: "choose-answer" }, alternateOf: { template: { id: "sort-into-groups" }, reason: "access_surface_unavailable" } });
  });

  it("the learner's profile selects among the options and never the band or the first practice slot", () => {
    const base: LessonActivityPlanInput = { tutorSlug: "nova", gradeTarget: "2", deliveryLevel: "2", accessClass: "standard", objectiveTexts: ["Sort shapes by their attributes"], seed: 3 };
    const none = planLessonActivities(base);
    const voice = planLessonActivities({ ...base, profile: { responseMode: "voice" } });
    const pen = planLessonActivities({ ...base, profile: { responseMode: "pen" } });
    const full = planLessonActivities({ ...base, profile: { fullSupportLadder: true, interestTheme: "Trains" } });
    for (const plan of [voice, pen, full]) {
      expect(plan.band).toBe(none.band);
      expect(plan.slots[4]).toEqual(none.slots[4]);
      expect(plan.evidence.primary).toBe("sort");
    }
    expect(voice.evidence.secondary).toBe("explain");
    expect(pen.evidence.secondary).toBe("draw");
    expect(full.profile).toEqual({ responseMode: null, reducedReadingLoad: false, supportLadder: "full", interestTheme: "Trains" });
    const reading = planLessonActivities({ tutorSlug: "sage", gradeTarget: "7", deliveryLevel: "3", accessClass: "standard", objectiveTexts: ["Put the events of the story in sequence"], seed: 9, profile: { reducedReadingLoad: true } });
    expect(reading.evidence.secondary).not.toBe("cite_evidence");
  });

  it("reduced-choice access caps choices at two and shrinks the sets", () => {
    const reduced = planLessonActivities({ tutorSlug: "nova", gradeTarget: "4", deliveryLevel: "4", accessClass: "reduced_choices", objectiveTexts: [], seed: 0 });
    expect(reduced.limits).toEqual({ maxChoices: 2, maxItems: 4, maxGroups: 2, maxParts: 3, maxOrderItems: 3 });
    expect(planLessonActivities({ tutorSlug: "nova", gradeTarget: "4", deliveryLevel: "4", accessClass: "standard", choiceCount: 9, objectiveTexts: [], seed: 0 }).limits.maxChoices).toBe(4);
  });
});

describe("work contract schema", () => {
  it("the client projection drops the rubric and the content slots", () => {
    const block = stepActivitySchema.parse({
      contractVersion: GENERATED_ACTIVITY_CONTRACT_VERSION,
      template: { id: "sort-into-groups", version: 1 },
      role: "practice",
      evidenceType: "sort",
      demand: "manipulation",
      responseForm: "manipulation",
      alternateOf: null,
      content: { groups: [{ id: "a", label: "Living" }, { id: "b", label: "Not living" }], items: [{ label: "a frog", group: "a" }, { label: "a rock", group: "b" }] },
      task: { goal: "Sort each thing.", maxParts: 2, maxResponseChars: 0 },
      starter: { contractVersion: "learner-work/v1", parts: [{ kind: "placement", id: "place", surfaceId: "s5:scene", operations: [] }] },
      accessibleEquivalent: { form: "choose_per_item", modes: ["tap", "aac", "switch"], preferredMode: null, prompt: null },
      responseBinding: { surfaceId: "s5:scene", carrier: "manipulate", partKinds: ["placement"], modes: ["tap"], preferredMode: "tap", keyboardOperable: true, scoring: "keyed", skip: false },
      rubric: { id: "sort-into-groups@1/practice", criteria: [{ id: "keyed", text: "Places every item in the group it belongs to." }], feedback: { met: null, notYet: "Ask: does it grow?" } },
      supportLadder: [{ rung: "hint", count: 1 }],
      independentCheck: { stepId: "s7", fresh: true },
    });
    const client = projectActivityForClient(block);
    expect(client).not.toHaveProperty("rubric");
    expect(client).not.toHaveProperty("content");
    expect(JSON.stringify(client)).not.toContain("a frog");
    expect(client.starter.parts).toHaveLength(1);
  });
});

describe("shared fixture (packages/lesson-shell/fixtures/generated-activity-contract.json)", () => {
  it("pins the registry, the band table, the default plans and the case plans", () => {
    const expected = {
      contractVersion: GENERATED_ACTIVITY_CONTRACT_VERSION,
      planVersion: GENERATED_ACTIVITY_PLAN_VERSION,
      templates: expectedTemplates(),
      gradeBands: Object.fromEntries(BAND_SAMPLES.map((grade) => [grade, activityBandForGrade(grade)])),
      defaultPlans: defaultPlans(),
    };
    if (UPDATE) {
      let previous: Fixture | null = null;
      try {
        previous = loadFixture();
      } catch {
        previous = null;
      }
      const cases = coveringCases().map((c) => {
        const before = previous?.cases.find((p) => JSON.stringify(p.plan) === JSON.stringify(c.plan));
        return before?.example !== undefined ? { ...c, example: before.example } : c;
      });
      writeFileSync(FIXTURE_PATH, serializeFixture({ ...expected, cases }));
    }
    const fixture = loadFixture();
    expect({ contractVersion: fixture.contractVersion, planVersion: fixture.planVersion, templates: fixture.templates, gradeBands: fixture.gradeBands, defaultPlans: fixture.defaultPlans }).toEqual(expected);
    for (const c of fixture.cases) expect(planLessonActivities(c.input), c.name).toEqual(c.plan);
  });

  it("the cases show every slot example a reachable plan can ask ai-svc for", () => {
    const fixture = loadFixture();
    const covered = new Set(fixture.cases.flatMap((c) => c.plan.slots.map((slot) => slotExampleKey(slot, c.plan))));
    const reachable = new Set(matrix().flatMap((input) => { const plan = planLessonActivities(input); return plan.slots.map((slot) => slotExampleKey(slot, plan)); }));
    expect([...reachable].filter((key) => !covered.has(key))).toEqual([]);
    // Every registered template appears.
    for (const template of ACTIVITY_TEMPLATES) expect([...covered].some((key) => key.startsWith(`${activityTemplateTag(template)}|`)), template.id).toBe(true);
  });

  it("enforces at least 3 choices on keyed choice steps for standard plans while allowing 2 for reduced_choices", () => {
    const fixture = loadFixture();
    const standardCase = fixture.cases.find((c) => c.plan.accessClass === "standard" && c.input.tutorSlug === "nova" && c.example);
    const reducedCase = fixture.cases.find((c) => c.plan.accessClass === "reduced_choices" && c.input.tutorSlug === "nova" && c.example);
    expect(standardCase).toBeDefined();
    expect(reducedCase).toBeDefined();

    const ctx = { tutorSlug: "nova", skillCode: "4.NF.2", subject: "Mathematics" };

    // Baseline standard example (with 3 choices on s4) realizes and validates cleanly.
    const okStd = realizeGeneratedLesson(structuredClone(standardCase!.example), standardCase!.plan, ctx);
    expect(okStd.lesson).not.toBeNull();
    expect(okStd.problems).toEqual([]);
    expect(checkGeneratedActivities(okStd.lesson as never, standardCase!.plan, ctx)).toEqual([]);

    // Trimming s4 (work-it-together@1) to 2 choices on a standard plan is rejected by checkGeneratedActivities.
    const twoChoiceStd = structuredClone(standardCase!.example) as { steps: Array<{ id: string; choices?: unknown[]; reduced?: unknown }> };
    const s4 = twoChoiceStd.steps.find((s) => s.id === "s4")!;
    s4.choices = s4.choices!.slice(0, 2);
    delete s4.reduced;
    const realizedTwoChoice = realizeGeneratedLesson(twoChoiceStd, standardCase!.plan, ctx);
    expect(realizedTwoChoice.lesson).not.toBeNull();
    const problems = checkGeneratedActivities(realizedTwoChoice.lesson as never, standardCase!.plan, ctx);
    expect(problems.some((p) => /step s4: 2 choice\(s\); at least 3 are needed/.test(p))).toBe(true);

    // Reduced-choices plan with 2 choices on s4 still validates cleanly.
    const okReduced = realizeGeneratedLesson(structuredClone(reducedCase!.example), reducedCase!.plan, ctx);
    expect(okReduced.lesson).not.toBeNull();
    expect(okReduced.problems).toEqual([]);
    expect(checkGeneratedActivities(okReduced.lesson as never, reducedCase!.plan, ctx)).toEqual([]);
  });
});
