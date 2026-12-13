import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_TEMPLATE_COVERAGE,
  BAND_ACTIVITY_COVERAGE,
  LEARNER_WORK_MODE_COVERAGE,
  RENDERER_COVERAGE,
  SAFE_FALLBACKS,
  SCENE_PRIMITIVE_COVERAGE,
  SCIENCE_ACTIVITY_COVERAGE,
  STEP_KIND_COVERAGE,
  STUDIO_ACTION_COVERAGE,
  rendererCoverageProblems,
  type RendererCoverageContract,
  type RendererCoverageEntry,
  type SafeFallback,
} from "../src/index.js";
import {
  ACTIVITY_TEMPLATES,
  STUDIO_ACTION_BY_TEMPLATE,
  carrierRenderProblem,
  planLessonActivities,
  type ActivityTemplate,
} from "../src/generated-activity.js";
import { STUDIO_ACTIONS } from "../src/generated-activity-contract.js";
import { LEARNER_WORK_RESPONSE_MODES } from "../src/learner-work.js";
import { SCENE_PRIMITIVES, sceneBandActivitySchema } from "@aivo/content-pack/scene-spec";
import { P4_ACTIVITY_KINDS } from "@aivo/content-pack";
import { STEP_KINDS, type StepKind } from "../src/types.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const readSource = (path: string) => readFileSync(resolve(repoRoot, path), "utf8");
const webSteps = readSource("apps/web/src/components/learner/lesson-shell/StepActivity.tsx");
const mobileSteps = readSource("apps/mobile/src/components/lessonShell.tsx");
const webStudio = readSource("apps/web/src/components/learner/lesson-shell/GeneratedStudioWorkspace.tsx");
const mobileStudio = readSource("apps/mobile/src/components/lessonShellGeneratedActivity.tsx");
const generatedActivitySource = readSource("packages/lesson-shell/src/generated-activity.ts");

const registeredTemplates = ACTIVITY_TEMPLATES.map((template) => `${template.id}@${template.version}`);
const registeredBandKinds = sceneBandActivitySchema.options.map((option) => option.shape.kind.value);
const registries = {
  stepKinds: STEP_KINDS,
  studioActions: STUDIO_ACTIONS,
  templates: registeredTemplates,
  scenePrimitives: SCENE_PRIMITIVES,
  responseModes: LEARNER_WORK_RESPONSE_MODES,
  bandKinds: registeredBandKinds,
  scienceKinds: P4_ACTIVITY_KINDS,
};
const missingEntrySuffix = "add a renderer entry or a declared safe fallback";

function casePattern(kind: string): RegExp {
  return new RegExp(`case\\s+["']${kind.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']\\s*:`);
}

function unsupportedDirectActions(source: string): Set<string> {
  const expression = source.match(/const unsupported = ([^;]+);/)?.[1] ?? "";
  return new Set(
    expression
      .split("||")
      .map((clause) => clause.trim().match(/^(?:props\.)?task\.action === ["']([^"']+)["']$/)?.[1])
      .filter((action): action is string => Boolean(action)),
  );
}

function plannedTemplateTags(): Set<string> {
  const tags = new Set<string>();
  const objectives = [
    "choose an answer",
    "sort the objects into groups",
    "put the objects in order",
    "draw a picture",
    "find evidence in the passage",
    "predict the investigation result",
    "read the results of the investigation",
    "explain your thinking",
    "build a model",
    "look back on what you learned",
  ];
  for (const gradeTarget of ["4", "7", "10"]) {
    for (const objectiveText of objectives) {
      for (let seed = 0; seed < 8; seed += 1) {
        const plan = planLessonActivities({
          tutorSlug: "nova",
          gradeTarget,
          deliveryLevel: gradeTarget,
          accessClass: "standard",
          objectiveTexts: [objectiveText],
          seed,
          accessibleActions: true,
        });
        for (const slot of plan.slots) {
          if (slot.template) tags.add(`${slot.template.id}@${slot.template.version}`);
        }
      }
    }
  }
  return tags;
}

function allRendererEntries(
  coverage: RendererCoverageContract = RENDERER_COVERAGE,
): RendererCoverageEntry[] {
  return [
    ...Object.values(coverage.stepKinds),
    ...Object.values(coverage.studioActions),
    ...Object.values(coverage.templates),
    ...Object.values(coverage.scenePrimitives),
    ...Object.values(coverage.bandActivities ?? {}),
    ...Object.values(coverage.scienceActivities ?? {}),
  ];
}

describe("D11 renderer coverage contract", () => {
  it("covers each shared registry and the exported band and P4 science registries", () => {
    expect(registeredBandKinds).toHaveLength(38);
    expect(P4_ACTIVITY_KINDS).toHaveLength(13);
    expect(P4_ACTIVITY_KINDS.every((kind) => registeredBandKinds.includes(kind))).toBe(true);
    expect(rendererCoverageProblems(registries)).toEqual([]);
  });

  it("reports non-vacuous gaps and undeclared fallbacks", () => {
    const extraStep = rendererCoverageProblems({
      ...registries,
      stepKinds: [...registries.stepKinds, "d11_fake_step"],
    });
    expect(extraStep.some((problem) => problem.includes("d11_fake_step") && problem.endsWith(missingEntrySuffix))).toBe(true);

    const extraAction = rendererCoverageProblems({
      ...registries,
      studioActions: [...registries.studioActions, "d11_fake_action"],
    });
    expect(extraAction.some((problem) => problem.includes("d11_fake_action") && problem.endsWith(missingEntrySuffix))).toBe(true);

    const extraTemplate = rendererCoverageProblems({
      ...registries,
      templates: [...registries.templates, "d11-fake-template@1"],
    });
    expect(extraTemplate.some((problem) => problem.includes("d11-fake-template@1") && problem.endsWith(missingEntrySuffix))).toBe(true);

    const extraPrimitive = rendererCoverageProblems({
      ...registries,
      scenePrimitives: [...registries.scenePrimitives, "d11_fake_primitive"],
    });
    expect(extraPrimitive.some((problem) => problem.includes("d11_fake_primitive") && problem.endsWith(missingEntrySuffix))).toBe(true);

    const staleTemplate = rendererCoverageProblems(registries, {
      ...RENDERER_COVERAGE,
      templates: {
        ...ACTIVITY_TEMPLATE_COVERAGE,
        "d11-stale-template@1": STEP_KIND_COVERAGE.welcome,
      },
    });
    expect(staleTemplate.some((problem) => problem.includes("d11-stale-template@1") && problem.endsWith(missingEntrySuffix))).toBe(true);

    const invalidCoverage: RendererCoverageContract = {
      ...RENDERER_COVERAGE,
      stepKinds: {
        ...STEP_KIND_COVERAGE,
        welcome: {
          ...STEP_KIND_COVERAGE.welcome,
          web: { fallback: "not_declared" as SafeFallback, reason: "test-only invalid id" },
        },
      },
    };
    const invalidFallback = rendererCoverageProblems(registries, invalidCoverage);
    expect(invalidFallback.some((problem) => problem.includes('step kind "welcome"') && problem.includes("not_declared") && problem.endsWith(missingEntrySuffix))).toBe(true);
  });

  it("cross-checks step and Studio routes against both client dispatchers", () => {
    for (const [kind, entry] of Object.entries(STEP_KIND_COVERAGE)) {
      if ("renderer" in entry.web) expect(webSteps).toMatch(casePattern(kind));
      if ("renderer" in entry.mobile) expect(mobileSteps).toMatch(casePattern(kind));
    }

    const fallbackKind = "d11_unknown_fallback";
    const unknownFallback: RendererCoverageEntry = {
      ...STEP_KIND_COVERAGE.welcome,
      web: { fallback: "unknown_activity", reason: "The default renderer exits without replacing the activity." },
      mobile: { fallback: "unknown_activity", reason: "The default renderer exits without replacing the activity." },
    };
    const crossCheckedSteps = { ...STEP_KIND_COVERAGE, [fallbackKind]: unknownFallback };
    for (const [kind, entry] of Object.entries(crossCheckedSteps)) {
      if ("renderer" in entry.web) expect(webSteps).toMatch(casePattern(kind));
      if ("renderer" in entry.mobile) expect(mobileSteps).toMatch(casePattern(kind));
      if (entry.web.fallback === "unknown_activity") expect(webSteps).not.toMatch(casePattern(kind));
      if (entry.mobile.fallback === "unknown_activity") expect(mobileSteps).not.toMatch(casePattern(kind));
    }
    expect(webSteps.slice(webSteps.lastIndexOf("switch (step.kind)"))).toMatch(/default:[\s\S]*unknownFallback\(/);
    expect(mobileSteps.slice(mobileSteps.lastIndexOf("switch (step.kind)"))).toMatch(/default:[\s\S]*UnknownActivityCard/);

    const webUnsupported = unsupportedDirectActions(webStudio);
    const mobileUnsupported = unsupportedDirectActions(mobileStudio);
    for (const [action, entry] of Object.entries(STUDIO_ACTION_COVERAGE)) {
      for (const [source, route, unsupported] of [
        [webStudio, entry.web, webUnsupported],
        [mobileStudio, entry.mobile, mobileUnsupported],
      ] as const) {
        if ("fallback" in route && route.fallback === "studio_unsupported") {
          expect(unsupported.has(action)).toBe(true);
        } else {
          expect(unsupported.has(action)).toBe(false);
          expect(source).toMatch(casePattern(action));
        }
      }
    }

    expect(webSteps).toContain("unknownFallback(");
    expect(webSteps).toContain("UnknownActivityFallback");
    expect(mobileSteps).toContain("UnknownActivityCard");
    expect(webStudio).toContain("generated-studio-unsupported");
    expect(mobileStudio).toMatch(/if \(unsupported\) return [\s\S]*accessibilityRole="summary"[\s\S]*testID="studio-exit"/);
    expect(mobileStudio).toContain('testID="activity-unsupported-exit"');
    expect(SAFE_FALLBACKS).toEqual(["unknown_activity", "studio_unsupported", "starter_unsupported"]);
  });

  it("keeps template routes aligned with the planned action or carrier", () => {
    const plannerTags = plannedTemplateTags();
    for (const template of ACTIVITY_TEMPLATES) {
      const tag = `${template.id}@${template.version}`;
      const entry = ACTIVITY_TEMPLATE_COVERAGE[tag]!;
      const action = STUDIO_ACTION_BY_TEMPLATE[template.id] ?? null;
      const expected = action
        ? STUDIO_ACTION_COVERAGE[action]
        : STEP_KIND_COVERAGE[template.carrier];
      expect(entry.web).toEqual(expected.web);
      expect(entry.mobile).toEqual(expected.mobile);
      expect(entry.generated).toBe(plannerTags.has(tag));
    }

    const plannerStepKinds = new Set<StepKind>(["welcome", "teach"]);
    for (const tag of plannerTags) {
      const template = ACTIVITY_TEMPLATES.find((candidate) => `${candidate.id}@${candidate.version}` === tag);
      if (template) plannerStepKinds.add(template.carrier);
    }
    for (const kind of STEP_KINDS) {
      expect(STEP_KIND_COVERAGE[kind].generated).toBe(plannerStepKinds.has(kind));
    }
    for (const [action, entry] of Object.entries(STUDIO_ACTION_COVERAGE)) {
      expect(entry.generated).toBe(
        [...plannerTags].some((tag) => {
          const template = ACTIVITY_TEMPLATES.find((candidate) => `${candidate.id}@${candidate.version}` === tag);
          return template && STUDIO_ACTION_BY_TEMPLATE[template.id] === action;
        }),
      );
    }
  });

  it("keeps scene primitives on renderable carrier cases and code branches", () => {
    for (const [primitive, entry] of Object.entries(SCENE_PRIMITIVE_COVERAGE)) {
      expect("renderer" in STEP_KIND_COVERAGE[entry.carrierStepKind]!.web).toBe(true);
      expect("renderer" in STEP_KIND_COVERAGE[entry.carrierStepKind]!.mobile).toBe(true);
      expect(webSteps).toMatch(casePattern(entry.carrierStepKind));
      expect(mobileSteps).toMatch(casePattern(entry.carrierStepKind));
      expect(SCENE_PRIMITIVES).toContain(primitive);
    }
    expect(webSteps).toMatch(/primitive === "code"/);
    expect(mobileSteps).toMatch(/primitive === "code"/);

    const generatedPrimitives = new Set<string>();
    for (const tag of plannedTemplateTags()) {
      const template = ACTIVITY_TEMPLATES.find((candidate) => `${candidate.id}@${candidate.version}` === tag);
      if (template?.carrier === "manipulate") generatedPrimitives.add("manipulate");
      if (template?.carrier === "ink") generatedPrimitives.add("ink");
    }
    for (const [primitive, entry] of Object.entries(SCENE_PRIMITIVE_COVERAGE)) {
      expect(entry.generated).toBe(generatedPrimitives.has(primitive));
    }
    expect(generatedActivitySource).toContain("carrierRenderProblem");
  });

  it("uses non-empty key-safe projection descriptions for every renderer entry", () => {
    for (const entry of allRendererEntries()) {
      expect(entry.projection.trim().length).toBeGreaterThan(0);
      expect(entry.projection).toMatch(/no answer key is sent/i);
      expect(entry.projection.replace(/no answer key is sent/gi, "")).not.toMatch(
        /\banswer key\b[^.]*\b(?:sent|exposed|shared)\b/i,
      );
    }
    expect(Object.keys(LEARNER_WORK_MODE_COVERAGE).sort()).toEqual([...LEARNER_WORK_RESPONSE_MODES].sort());
  });

  it("confirms registered templates pass the generated carrier gate", () => {
    const generatedTemplate = ACTIVITY_TEMPLATES.find((template) => template.id === "choose-answer") as ActivityTemplate;
    const problems = carrierRenderProblem({
      kind: generatedTemplate.carrier,
      choices: [
        { id: "a", t: "first", correct: true },
        { id: "b", t: "second", correct: false },
      ],
      items: [],
      scene: undefined,
    } as never);
    expect(problems).toBeNull();
  });
});
