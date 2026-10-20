import React from "react";
import renderer, { act } from "react-test-renderer";
import { CoLearningLearnerPanel } from "@mobile/screens/LearningExperience";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ currentUser: { userId: "learner-1" }, logout: jest.fn() }),
}));

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLxCapabilities: () => ({ status: "ready", caps: {} }),
  isLxEnabled: () => true,
}));

jest.mock("@mobile/lib/learning-experience/api", () => ({
  createCoLearningInvitation: jest.fn(),
  getLearnerCoLearningStatus: jest.fn().mockResolvedValue({ ok: true, data: { active: false } }),
  getCoLearningCoach: jest.fn().mockResolvedValue({
    ok: true,
    data: { cue: { text: "SECRET COACH CUE" }, goalExplanation: "SECRET COACH GOAL" },
  }),
  requestCoLearningHelp: jest.fn(),
}));

describe("learner co-learning panel privacy", () => {
  it("does not render coach response text in any rendered node", async () => {
    let tree: renderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = renderer.create(<CoLearningLearnerPanel sessionId="session-1" />);
    });
    const renderedTree = JSON.stringify(tree?.toJSON());
    expect(renderedTree).not.toContain("SECRET COACH CUE");
    expect(renderedTree).not.toContain("SECRET COACH GOAL");
    await act(async () => tree?.unmount());
  });
});
