// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PROJECT_RESPONSE_METHODS,
  SUBJECT_IDS,
  type CapabilitySupport,
  type ProjectCapabilityCell,
  type ProjectResponseMethod,
} from "@aivo/aivo-intelligence-contracts";
import { renderWithIntl, type IntlRender, type WebLocale } from "@/test/render-with-intl";
import { methodOptions, unavailableMethods } from "./project-methods";

/**
 * Design sweep P2: production printed one line per subject × response method
 * under "Start a project" (16 × 8 = 128), each a raw subject key and a key
 * path or the server's English note. These render the real catalogs with the
 * matrix the server sends and assert none of that reaches the learner.
 */
const api = vi.hoisted(() => ({
  listProjects: vi.fn(),
  listProjectTemplates: vi.fn(),
  getProjectCapabilities: vi.fn(),
  createProject: vi.fn(),
  getProject: vi.fn(),
  uploadProjectPhoto: vi.fn(),
}));

vi.mock("@/lib/api/learning-experience/projects", () => ({
  ...api,
  getProjectGoalReport: async () => ({ status: "error", error: { code: "SERVICE_UNREACHABLE" } }),
  completeProject: vi.fn(),
  completeProjectMilestone: vi.fn(),
  decideProjectSuggestion: vi.fn(),
  requestProjectFeedback: vi.fn(),
  submitProjectReflection: vi.fn(),
  saveArtifactRevision: vi.fn(),
  resolveArtifactConflict: vi.fn(),
  revisionConflictDetails: vi.fn(),
  addPortfolioEntry: vi.fn(),
  previewPortfolioShare: vi.fn(),
  sharePortfolioEntry: vi.fn(),
}));

const { ProjectsExperience } = await import("./ProjectsExperience");
const { ProjectWorkspace } = await import("./ProjectWorkspace");

/** The server's rules (services/learning-svc/src/services/projects/templates.ts). */
function serverMatrix(): ProjectCapabilityCell[] {
  return SUBJECT_IDS.flatMap((subjectKey) => PROJECT_RESPONSE_METHODS.map((responseMethod) => {
    const support: CapabilitySupport = responseMethod === "selection" && subjectKey !== "math" ? "unsupported"
      : responseMethod === "aac" || responseMethod === "scribed" ? "supported_with_adult" : "supported";
    return {
      subjectKey,
      responseMethod,
      support,
      explanation: support === "unsupported" ? "There is no reviewed set of choices for this subject yet. Writing, drawing, a photo, a recording or AAC symbols work instead." : responseMethod === "photo_of_physical_work" ? "Photos are stored privately and only shared when the learner shares a portfolio entry." : null,
      tutorFeedback: "unavailable",
    };
  }));
}

const template = {
  templateId: "template-plants",
  key: "plants",
  title: "Plant journal",
  question: "How do plants grow?",
  reviewStatus: "reviewed" as const,
  subjectKeys: ["science", "social-studies"],
  responseMethods: [...PROJECT_RESPONSE_METHODS] as ProjectResponseMethod[],
  milestones: [],
  objectiveRefs: [],
};

const project = {
  projectId: "project-1",
  learnerId: "learner-1",
  version: 1,
  question: "How do plants grow?",
  objectives: [
    { objectiveId: "o-1", label: "Observe change", subject: "science" },
    { objectiveId: "o-2", label: "Map a place", subject: "social-studies" },
  ],
  state: "active" as const,
  milestones: [],
  artifacts: [{
    artifactId: "artifact-1",
    title: "My notes",
    currentRevisionId: "revision-1",
    version: 1,
    revisions: [{ revisionId: "revision-1", parentRevisionId: null, createdAt: "2026-03-04T15:30:00.000Z", content: { kind: "text" as const, text: "Notes" }, contributions: ["learner_authored" as const] }],
    conflict: null,
  }],
  feedback: [],
  suggestions: [],
  workload: { plannerItemId: null },
  evidence: { state: "not_evaluated" as const, criteria: [] },
};

const FORBIDDEN = /learningExperience\.|\b[a-z]+_[a-z_]+\b|There is no reviewed|Photos are stored privately|^(reading|math|science|social-studies|executive-function):/;

function textNodes(root: HTMLElement): string[] {
  const out: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (text) out.push(text);
  }
  for (const element of root.querySelectorAll("[aria-label]")) out.push(element.getAttribute("aria-label") ?? "");
  return out;
}

async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

const renders: IntlRender[] = [];
beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
  api.listProjects.mockResolvedValue({ status: "success", data: { projects: [] } });
  api.listProjectTemplates.mockResolvedValue({ status: "success", data: { templates: [template] } });
  api.getProjectCapabilities.mockResolvedValue({ status: "success", data: { cells: serverMatrix() } });
  api.getProject.mockResolvedValue({ status: "success", data: project });
});
afterEach(() => { while (renders.length) renders.pop()!.unmount(); });

describe("project method choices", () => {
  it("offers what every one of the template's subjects supports, marking adult help", () => {
    const options = methodOptions(template, serverMatrix());
    expect(options.map((option) => option.method)).toEqual(["writing", "drawing", "diagram", "audio", "photo_of_physical_work", "aac", "scribed"]);
    expect(options.filter((option) => option.withAdult).map((option) => option.method)).toEqual(["aac", "scribed"]);
    expect(methodOptions({ ...template, subjectKeys: ["math"] }, serverMatrix()).map((option) => option.method)).toContain("selection");
  });

  it("names an unavailable method once for the whole project, not once per subject", () => {
    expect(unavailableMethods(["science", "social-studies", "reading"], serverMatrix())).toEqual(["selection"]);
    expect(unavailableMethods(["math", "science"], serverMatrix())).toEqual([]);
  });
});

describe.each<WebLocale>(["en", "es", "ar"])("projects page copy (%s)", (locale) => {
  it("shows no key path, raw subject key or capability dump, before or after choosing a starting point", async () => {
    const r = await renderWithIntl(<ProjectsExperience learnerId="learner-1" enabled />, { locale });
    renders.push(r);
    await settle();
    expect(r.container.querySelector('[data-testid="project-ways-to-show"] li')).toBeNull();
    expect(textNodes(r.container).filter((text) => FORBIDDEN.test(text))).toEqual([]);

    await act(async () => r.container.querySelector<HTMLButtonElement>('[data-testid="project-template-template-plants"]')!.click());
    const chips = r.container.querySelectorAll('[data-testid="project-ways-to-show"] [data-method]');
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.length).toBeLessThanOrEqual(PROJECT_RESPONSE_METHODS.length);
    expect([...chips].map((chip) => chip.getAttribute("data-method"))).not.toContain("selection");
    expect(r.container.textContent).toContain(r.container.querySelector('[data-method="aac"]')!.textContent);
    expect(textNodes(r.container).filter((text) => FORBIDDEN.test(text))).toEqual([]);
    expect(r.intlErrors).toEqual([]);
  });

  it("names the starting point's subjects by their display names", async () => {
    const r = await renderWithIntl(<ProjectsExperience learnerId="learner-1" enabled />, { locale });
    renders.push(r);
    await settle();
    await act(async () => r.container.querySelector<HTMLButtonElement>('[data-testid="project-template-template-plants"]')!.click());
    const messages = (await import(`../../../messages/${locale}.json`)).default as { subjectNames: Record<string, string> };
    expect(r.container.textContent).toContain(messages.subjectNames.socialStudies);
    expect(r.container.textContent).not.toContain("social-studies");
  });

  it("keeps the workspace header to one line per unavailable method and formats times in the app locale", async () => {
    const r = await renderWithIntl(<ProjectWorkspace learnerId="learner-1" projectId="project-1" enabled />, { locale });
    renders.push(r);
    await settle();
    const lines = r.container.querySelectorAll('[data-testid="project-unavailable-methods"] li');
    expect(lines).toHaveLength(1);
    expect(textNodes(r.container).filter((text) => FORBIDDEN.test(text))).toEqual([]);
    const expected = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date("2026-03-04T15:30:00.000Z"));
    expect(r.container.textContent).toContain(expected);
    expect(r.intlErrors).toEqual([]);
  });

  it("names a removed photo instead of printing its state key", async () => {
    api.uploadProjectPhoto.mockResolvedValue({ status: "success", data: { mediaId: "m-1", state: "deleted" } });
    const r = await renderWithIntl(<ProjectWorkspace learnerId="learner-1" projectId="project-1" enabled />, { locale });
    renders.push(r);
    await settle();
    const [description] = [...r.container.querySelectorAll<HTMLInputElement>('[data-testid="artifact-artifact-1"] input:not([type="file"])')];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { setter.call(description, "My plant"); description!.dispatchEvent(new Event("input", { bubbles: true })); });
    const file = r.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(file, "files", { value: [new File(["x"], "plant.png", { type: "image/png" })] });
    await act(async () => { file.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
    const messages = (await import(`../../../messages/${locale}.json`)).default as { learningExperience: { projects: { photoStates: Record<string, string> } } };
    expect(r.container.textContent).toContain(messages.learningExperience.projects.photoStates.deleted);
    expect(textNodes(r.container).filter((text) => FORBIDDEN.test(text))).toEqual([]);
    expect(r.intlErrors).toEqual([]);
  });
});
