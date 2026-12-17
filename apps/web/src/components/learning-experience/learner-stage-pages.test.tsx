// @vitest-environment jsdom
import { act } from "react";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUPPORT_REQUEST_KEYS } from "@aivo/aivo-intelligence-contracts";
import { renderWithIntl, type IntlRender, type WebLocale } from "@/test/render-with-intl";

/**
 * Design sweep P7: /learner/projects, the project workspace and /learner/voice
 * on the learner design system (the owner kept them on, 17 Dec). D1 palette
 * through the Stage tokens, no raw palette class or hex, and every control at
 * least the Stage target (64 px, D11/D13).
 */
const projectsApi = vi.hoisted(() => ({
  listProjects: vi.fn(),
  listProjectTemplates: vi.fn(),
  getProjectCapabilities: vi.fn(),
  getProject: vi.fn(),
}));
const voiceApi = vi.hoisted(() => ({ getLearnerVoiceOverview: vi.fn(), getLearnerSupportCard: vi.fn() }));
vi.mock("@/lib/api/learning-experience/projects", () => ({
  ...projectsApi,
  getProjectGoalReport: async () => ({ status: "error", error: { code: "SERVICE_UNREACHABLE" } }),
  createProject: vi.fn(),
  completeProject: vi.fn(),
  completeProjectMilestone: vi.fn(),
  decideProjectSuggestion: vi.fn(),
  requestProjectFeedback: vi.fn(),
  submitProjectReflection: vi.fn(),
  saveArtifactRevision: vi.fn(),
  resolveArtifactConflict: vi.fn(),
  revisionConflictDetails: vi.fn(),
  uploadProjectPhoto: vi.fn(),
  addPortfolioEntry: vi.fn(),
  previewPortfolioShare: vi.fn(),
  sharePortfolioEntry: vi.fn(),
}));
vi.mock("@/lib/api/learning-experience/learner-voice", () => ({
  ...voiceApi,
  createSupportCardRevision: vi.fn(),
  createLearnerVoiceGoal: vi.fn(),
  createLearnerVoiceShare: vi.fn(),
  previewLearnerVoiceShare: vi.fn(),
  revokeLearnerVoiceShare: vi.fn(),
  submitLearnerVoiceReflection: vi.fn(),
  updateLearnerVoiceGoal: vi.fn(),
}));

const { ProjectsExperience } = await import("./ProjectsExperience");
const { ProjectWorkspace } = await import("./ProjectWorkspace");
const { VoiceExperience } = await import("./VoiceExperience");

const here = path.join(process.cwd(), "src/components/learning-experience");
const PAGE_FILES = [
  "ProjectsExperience.tsx",
  "ProjectWorkspace.tsx",
  "VoiceExperience.tsx",
  "LearnerStagePage.tsx",
  "LearnerStagePage.module.css",
  "LxOffline.tsx",
  "LxUnavailable.tsx",
  "ReflectionForm.tsx",
  "SaveStatus.tsx",
  "GoalReportCard.tsx",
];

describe("source: the learner pages use Stage tokens only", () => {
  it.each(PAGE_FILES)("%s has no raw palette class, hex colour, sub-64 px target or brand focus ring", (file) => {
    const source = fs.readFileSync(path.join(here, file), "utf8");
    expect(source.match(/\b(?:text|bg|border|ring)-(?:slate|emerald|amber|violet|red|teal|green|gray|purple)-\d/g) ?? []).toEqual([]);
    expect(source.match(/#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b/g) ?? []).toEqual([]);
    // The 36-48 px control heights the adult primitives use (text blocks such as min-h-5 are not controls).
    expect(source.match(/\bmin-h-(?:9|10|11|12|\[(?:3\d|4\d|5\d)px\])(?![\w-])/g) ?? []).toEqual([]);
    expect(source.match(/\bsize-(?:\d|1[0-5])\b/g) ?? []).toEqual([]);
    expect(source.match(/focus(?:-visible)?:ring-primary/g) ?? []).toEqual([]);
  });

  it("puts the page controls on the Stage target variable", () => {
    const css = fs.readFileSync(path.join(here, "LearnerStagePage.module.css"), "utf8");
    expect(css).toMatch(/--lx-target:\s*max\(var\(--stage-geometry-target\)/);
    expect(css).toMatch(/\.root :is\(button, a, select, textarea, input[^)]*\)[^{]*\)\s*\{[^}]*min-height:\s*var\(--lx-target\)/);
    const tokens = fs.readFileSync(path.join(process.cwd(), "../../packages/design-tokens/src/generated/tokens.css"), "utf8");
    expect(tokens).toMatch(/\[data-learner-stage\]\s*\{[^}]*--stage-geometry-target:\s*64px/);
  });

  it("no longer uses the adult Card and Button primitives or native selects on these pages", () => {
    for (const file of ["ProjectsExperience.tsx", "ProjectWorkspace.tsx", "VoiceExperience.tsx"]) {
      const source = fs.readFileSync(path.join(here, file), "utf8");
      expect(source, file).not.toMatch(/primitives\/(?:Button|Card)"/);
      expect(source, file).not.toMatch(/<select\b/);
    }
  });
});

const requireFromHere = createRequire(import.meta.url);
const nextRequire = createRequire(requireFromHere.resolve("eslint-config-next"));
const a11yRequire = createRequire(nextRequire.resolve("eslint-plugin-jsx-a11y"));
const axe = a11yRequire("axe-core") as { run: (element: HTMLElement, options: unknown) => Promise<{ violations: Array<{ id: string; nodes: unknown[] }> }> };

const cells = [{ subjectKey: "science", responseMethod: "selection", support: "unsupported", explanation: null, tutorFeedback: "unavailable" }];
const template = { templateId: "t-1", key: "plants", title: "Plant journal", question: "", reviewStatus: "reviewed", subjectKeys: ["science"], responseMethods: ["writing", "drawing", "aac"], milestones: [], objectiveRefs: [] };
const project = {
  projectId: "project-1", learnerId: "learner-1", version: 1, question: "How do plants grow?",
  objectives: [{ objectiveId: "o-1", label: "Observe change", subject: "science" }], state: "active",
  milestones: [{ milestoneId: "m-1", label: "Plant a seed", state: "planned", version: 1 }, { milestoneId: "m-2", label: "Water it", state: "done", version: 1 }],
  artifacts: [{ artifactId: "a-1", title: "My notes", currentRevisionId: "r-1", version: 1, revisions: [{ revisionId: "r-1", parentRevisionId: null, createdAt: "2026-03-04T15:30:00.000Z", content: { kind: "text", text: "Notes" }, contributions: ["learner_authored"] }], conflict: null }],
  feedback: [{ feedbackId: "f-1", revisionId: "r-1", source: "adult", text: "Lovely.", currency: "current", createdAt: "2026-03-04" }],
  suggestions: [{ suggestionId: "s-1", revisionId: "r-1", source: "tutor_ai", text: "Add a drawing.", state: "proposed" }],
  workload: { plannerItemId: null }, evidence: { state: "not_evaluated", criteria: [] },
};
const card = {
  revisionId: "card-1", revision: 1,
  strengths: [{ key: null, expression: { mode: "text", value: "I notice details", symbolRefs: [] } }],
  preferences: [], usefulSupports: [],
  requests: SUPPORT_REQUEST_KEYS.slice(0, 3).map((requestKey) => ({ requestKey, expression: null, context: null })),
  shares: [],
};

async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

const renders: IntlRender[] = [];
beforeEach(() => {
  projectsApi.listProjects.mockResolvedValue({ status: "success", data: { projects: [{ projectId: "project-1", question: "How do plants grow?" }] } });
  projectsApi.listProjectTemplates.mockResolvedValue({ status: "success", data: { templates: [template] } });
  projectsApi.getProjectCapabilities.mockResolvedValue({ status: "success", data: { cells } });
  projectsApi.getProject.mockResolvedValue({ status: "success", data: project });
  voiceApi.getLearnerVoiceOverview.mockResolvedValue({ status: "success", data: { goals: [{ id: "g-1", statement: { mode: "text", value: "Read more", symbolRefs: [] }, nextStep: null, objectiveRefs: [], projectId: null, status: "active", minutesPerWeek: null, workloadFit: "exceeds_capacity", contributorKind: "learner", version: 1, updatedAt: "" }], shares: [], reviewItems: [], policy: {} } });
  voiceApi.getLearnerSupportCard.mockResolvedValue({ status: "success", data: { card, currentRevision: 1 } });
});
afterEach(() => { while (renders.length) renders.pop()!.unmount(); });

const pages = {
  projects: () => <ProjectsExperience learnerId="learner-1" enabled />,
  workspace: () => <ProjectWorkspace learnerId="learner-1" projectId="project-1" enabled />,
  voice: () => <VoiceExperience learnerId="learner-1" enabled workKind="project" workId="project-1" />,
  unavailable: () => <ProjectsExperience learnerId="learner-1" enabled={false} />,
};

describe.each<WebLocale>(["en", "ar"])("rendered learner pages (%s)", (locale) => {
  it.each(Object.keys(pages) as Array<keyof typeof pages>)("%s: every control sits on the Stage target and axe finds nothing", async (name) => {
    const r = await renderWithIntl(pages[name](), { locale });
    renders.push(r);
    await settle();
    const root = r.container.querySelector<HTMLElement>("main[data-learner-stage]");
    expect(root, "a Stage root").not.toBeNull();
    expect(root!.getAttribute("data-theme")).toBe("light");
    const controls = [...r.container.querySelectorAll<HTMLElement>("button, a, input, select, textarea")];
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect(root!.contains(control), control.outerHTML.slice(0, 120)).toBe(true);
      const small = [...control.classList].filter((cls) => /^min-h-(\d+)$/.test(cls) && Number(cls.slice(6)) < 16);
      expect(small, control.outerHTML.slice(0, 120)).toEqual([]);
      if (control.id.startsWith("stage-action-")) expect(control.style.getPropertyValue("--stage-action-base")).toBe("64px");
    }
    expect(r.container.querySelector("select")).toBeNull();
    const { violations } = await axe.run(r.container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(violations.map((violation) => violation.id)).toEqual([]);
    expect(r.intlErrors).toEqual([]);
  });
});
