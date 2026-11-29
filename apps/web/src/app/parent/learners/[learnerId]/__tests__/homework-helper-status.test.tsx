// @vitest-environment jsdom
/**
 * E2E-02 (CC-1): the parent's homework tab (/parent/learners/[learnerId]/homework)
 * says what the Homework Helper cannot do for this child right now and what
 * the parent can do, from GET /api/tutors/homework/parent/:parentId.
 *
 * Rendered through the real page under the real parent learner provider and
 * the real English catalog; only the api boundary and the route params are
 * stubbed.
 */
import * as React from "react";
import { createRequire } from "node:module";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

vi.mock("next/navigation", () => ({
  useParams: () => ({ learnerId: "child-1" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/parent/learners/child-1/homework",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

type Helper = {
  typedEntry: true;
  photoReading: "available" | "unavailable";
  photoReadingReason: string | null;
  helperChat: { state: "available" | "unavailable"; reason: string | null; nextStep: string | null; servedBy: string | null } | null;
} | null;
let helper: Helper = null;
let parentRead: "ok" | "error" = "ok";
const listParentHomework = vi.fn(async (_parentId: string) =>
  parentRead === "error"
    ? { status: "error", error: { code: "SVC_503", message: "x", ref: "AIVO-SVC-503" } }
    : {
        status: "success",
        data: [
          { learnerId: "child-1", learnerName: "Sample Child", helper, assignments: [] },
          { learnerId: "child-2", learnerName: "Sibling", helper: null, assignments: [] },
        ],
      },
);
vi.mock("@/lib/api", () => ({
  listLearnersForParent: async () => ({ status: "success", data: [{ id: "child-1", firstName: "Sam" }] }),
  listLessonRuns: async () => ({ status: "success", data: [] }),
  listHomework: async () => ({
    status: "success",
    data: [{ id: "hw-1", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 2, adaptedCount: 2, createdAt: "2026-11-29T00:00:00Z" }],
  }),
  getLearner: async () => ({ status: "success", data: { id: "child-1", firstName: "Sam" } }),
  getHomeworkArtifact: async () => ({ status: "error", error: { code: "not_mocked" } }),
  listParentHomework: (parentId: string) => listParentHomework(parentId),
}));

import { ParentLearnerProvider } from "@/components/parent/ParentLearnerContext";
import HomeworkTab from "../homework/page";

const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve("eslint-config-next"));
const a11yRequire = createRequire(nextRequire.resolve("eslint-plugin-jsx-a11y"));
const axe = a11yRequire("axe-core") as {
  run: (element: HTMLElement, options: unknown) => Promise<{ violations: { id: string; nodes: unknown[] }[] }>;
};

let r: IntlRender | null = null;

async function render() {
  r = await renderWithIntl(
    <ParentLearnerProvider parentId="parent-1">
      <HomeworkTab />
    </ParentLearnerProvider>,
  );
  for (let i = 0; i < 6; i++) await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  return r;
}

const status = () => r!.container.querySelector('[data-testid="parent-homework-helper-status"]');
const chatLine = () => r!.container.querySelector('[data-testid="parent-homework-helper-chat"]');

beforeEach(() => {
  helper = null;
  parentRead = "ok";
  listParentHomework.mockClear();
});
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("parent homework tab: what the Homework Helper can't do right now", () => {
  it("reads the parent route for the signed-in parent and still lists the child's homework", async () => {
    helper = { typedEntry: true, photoReading: "available", photoReadingReason: null, helperChat: { state: "available", reason: null, nextStep: null, servedBy: "owned" } };
    await render();
    expect(listParentHomework).toHaveBeenCalledWith("parent-1");
    expect(r!.container.querySelector('[data-testid="parent-uploaded-homework-hw-1"]')).not.toBeNull();
    // Everything works: nothing to say.
    expect(status()).toBeNull();
    expect(r!.intlErrors).toEqual([]);
  });

  it("photo reading off and chat needing permission: says both and links to the AI permission in Privacy & data", async () => {
    helper = {
      typedEntry: true,
      photoReading: "unavailable",
      photoReadingReason: "model_not_served",
      helperChat: { state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null },
    };
    await render();
    expect(status()?.textContent).toContain("What the Homework Helper can't do right now");
    expect(r!.container.querySelector('[data-testid="parent-homework-helper-photo"]')?.textContent).toBe(
      "Photo reading is off for now. Sam can type homework or upload a PDF that has text.",
    );
    expect(chatLine()?.getAttribute("data-next-step")).toBe("ask_grown_up");
    expect(chatLine()?.textContent).toContain("Homework chat needs your permission. Turn on partner AI for Sam in Privacy & data.");
    const link = chatLine()?.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/parent/privacy/consent?learnerId=child-1");
    expect(link?.textContent).toBe("Open Privacy & data");
    expect(status()?.textContent).not.toMatch(/model_not_served|guardian_consent_required|ask_grown_up/);
    expect(r!.intlErrors).toEqual([]);
    expect((await axe.run(status() as HTMLElement, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });

  it("chat off for now: says so with no link", async () => {
    helper = {
      typedEntry: true,
      photoReading: "available",
      photoReadingReason: null,
      helperChat: { state: "unavailable", reason: "hosted_window_closed", nextStep: "keep_working", servedBy: null },
    };
    await render();
    expect(r!.container.querySelector('[data-testid="parent-homework-helper-photo"]')).toBeNull();
    expect(chatLine()?.getAttribute("data-next-step")).toBe("keep_working");
    expect(chatLine()?.textContent).toBe("Homework chat isn't available right now. Sam can still work through the steps.");
    expect(chatLine()?.querySelector("a")).toBeNull();
  });

  it("a chat check that could not run says so", async () => {
    helper = {
      typedEntry: true,
      photoReading: "available",
      photoReadingReason: null,
      helperChat: { state: "unavailable", reason: "capability_check_failed", nextStep: "try_again", servedBy: null },
    };
    await render();
    expect(chatLine()?.textContent).toBe("We couldn't check homework chat just now. Try again later.");
  });

  it("a failed parent read says the status could not be checked; an older service with no helper block claims nothing", async () => {
    parentRead = "error";
    await render();
    expect(r!.container.querySelector('[data-testid="parent-homework-helper-status-unavailable"]')?.textContent).toBe(
      "We couldn't check what the Homework Helper can do right now.",
    );
    r!.unmount();
    parentRead = "ok";
    helper = null;
    await render();
    expect(status()).toBeNull();
    expect(r!.container.querySelector('[data-testid="parent-homework-helper-status-unavailable"]')).toBeNull();
  });
});
