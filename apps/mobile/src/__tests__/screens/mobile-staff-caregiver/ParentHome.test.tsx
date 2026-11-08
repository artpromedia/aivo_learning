import { fireEvent, render, screen } from "@testing-library/react-native";
import { renderBatch4Screen } from "./batch-4-test-utils";
import { mockAppState, mockUseData, readSuccess, resetTestState } from "./test-utils";
import { ParentHome } from "@mobile/screens/ParentHome";

describe("ParentHome", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "parent";
  });

  it("renders the parent dashboard", () => {
    expect(renderBatch4Screen("ParentHome")).toBeTruthy();
  });

  it("guardian-consent blocker opens onboarding with the consent intent", () => {
    mockUseData.mockImplementation((loader, _deps, initialData) => {
      const source = String(loader);
      if (source.includes("listLearnersForParent")) {
        return readSuccess([{
          id: "learner-1",
          firstName: "Maya",
          lastName: "Chen",
          status: "setup_needed",
        }]);
      }
      if (source.includes("getBaselineReadiness")) {
        return readSuccess({ blockers: [{ code: "required_guardian_consent" }] });
      }
      return readSuccess(initialData === undefined ? [] : initialData);
    });

    render(<ParentHome />);
    expect(screen.queryByTestId("parent-home-baseline-start-cta")).toBeNull();
    fireEvent.press(screen.getByTestId("parent-home-guardian-consent-cta"));
    expect(mockAppState.navigate).toHaveBeenCalledWith("onboarding", {
      detail: { kind: "learner", id: "learner-1", title: "Maya Chen", startAt: "consent" },
    });
  });
});
