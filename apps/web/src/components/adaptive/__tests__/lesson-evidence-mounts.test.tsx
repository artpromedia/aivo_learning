import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ParentSessionReviewPage from "@/app/parent/learners/[learnerId]/sessions/[sessionId]/page";
import TeacherAdaptiveView from "@/app/teacher/students/[learnerId]/adaptive/TeacherAdaptiveView";
import { SessionEvidenceExplainer } from "../LessonEvidenceExplainer";

const auth = vi.hoisted(() => ({ user: vi.fn(), redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }) }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: auth.user }));
vi.mock("next/navigation", () => ({ useParams: () => ({ learnerId: "learner-1" }), redirect: auth.redirect }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

function findExplainer(node: React.ReactNode): React.ReactElement<{ learnerId: string; sessionId?: string }> | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) continue;
    if (child.type === SessionEvidenceExplainer) return child as React.ReactElement<{ learnerId: string; sessionId?: string }>;
    const nested = findExplainer(child.props.children);
    if (nested) return nested;
  }
}
beforeEach(() => { auth.user.mockReset(); auth.redirect.mockClear(); });

describe("authorized adult page mounts", () => {
  it("mounts a per-session explainer beside the existing parent review", async () => {
    auth.user.mockResolvedValue({ id: "parent-1", role: "parent" });
    const tree = await ParentSessionReviewPage({ params: Promise.resolve({ learnerId: "learner-1", sessionId: "session-1" }) });
    expect(findExplainer(tree)?.props).toEqual({ learnerId: "learner-1", sessionId: "session-1" });
  });
  it("redirects an anonymous parent-page request before mounting any evidence", async () => {
    auth.user.mockResolvedValue(null);
    await expect(ParentSessionReviewPage({ params: Promise.resolve({ learnerId: "learner-1", sessionId: "session-1" }) })).rejects.toThrow("redirect:/signin");
  });
  it("mounts the teacher latest-summary explainer for the route learner", () => {
    expect(findExplainer(TeacherAdaptiveView({}))?.props).toEqual({ learnerId: "learner-1" });
  });
});
