import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ParentSessionReviewPage from "@/app/parent/learners/[learnerId]/sessions/[sessionId]/page";
import TeacherAdaptiveView from "@/app/teacher/students/[learnerId]/adaptive/TeacherAdaptiveView";
import { DistrictBrainReview } from "@/components/brain/DistrictBrainReview";
import { TeacherRecommendationDecisions } from "@/components/brain/TeacherRecommendationDecisions";
import { SessionEvidenceExplainer } from "../LessonEvidenceExplainer";

const auth = vi.hoisted(() => ({ user: vi.fn(), redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }) }));
const useResult = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: auth.user }));
vi.mock("@/lib/api/useResult", () => ({ useResult }));
vi.mock("next/navigation", () => ({ useParams: () => ({ learnerId: "learner-1" }), redirect: auth.redirect }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

function findMount<P>(node: React.ReactNode, type: React.ComponentType<P>): React.ReactElement<P> | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) continue;
    if (child.type === type) return child as React.ReactElement<P>;
    const nested = findMount(child.props.children, type);
    if (nested) return nested;
  }
}
beforeEach(() => {
  auth.user.mockReset();
  auth.redirect.mockClear();
  useResult.mockReset().mockReturnValue({ status: "loading" });
});

describe("authorized adult page mounts", () => {
  it("mounts a per-session explainer beside the existing parent review", async () => {
    auth.user.mockResolvedValue({ id: "parent-1", role: "parent" });
    const tree = await ParentSessionReviewPage({ params: Promise.resolve({ learnerId: "learner-1", sessionId: "session-1" }) });
    expect(findMount(tree, SessionEvidenceExplainer)?.props).toEqual({ learnerId: "learner-1", sessionId: "session-1" });
  });
  it("redirects an anonymous parent-page request before mounting any evidence", async () => {
    auth.user.mockResolvedValue(null);
    await expect(ParentSessionReviewPage({ params: Promise.resolve({ learnerId: "learner-1", sessionId: "session-1" }) })).rejects.toThrow("redirect:/signin");
  });
  it("mounts the teacher latest-summary explainer for the route learner", () => {
    expect(findMount(TeacherAdaptiveView({}), SessionEvidenceExplainer)?.props).toEqual({ learnerId: "learner-1" });
  });
  it("offers the invite and Virtual Brain review for the selected classroom learner without a parent email", () => {
    useResult.mockReturnValue({ status: "success", data: [
      { learnerId: "other-learner", source: "parent_invite", parentEmail: "parent@example.test" },
      { learnerId: "learner-1", source: "both", parentEmail: null },
    ] });
    const tree = TeacherAdaptiveView({});
    expect(findMount(tree, TeacherRecommendationDecisions)?.props).toEqual({
      learnerId: "learner-1", canInvitePlacementParent: true,
    });
    expect(findMount(tree, DistrictBrainReview)?.props).toEqual({ learnerId: "learner-1" });

    useResult.mockReturnValue({ status: "success", data: [
      { learnerId: "learner-1", source: "classroom", parentEmail: "parent@example.test" },
      { learnerId: "other-learner", source: "both", parentEmail: null },
    ] });
    const linked = TeacherAdaptiveView({});
    expect(findMount(linked, TeacherRecommendationDecisions)?.props.canInvitePlacementParent).toBe(false);
    expect(findMount(linked, DistrictBrainReview)).toBeUndefined();
  });
});
