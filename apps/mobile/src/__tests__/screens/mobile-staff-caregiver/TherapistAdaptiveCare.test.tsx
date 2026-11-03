import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";
import { TherapistAdaptiveCare } from "@mobile/screens/TherapistAdaptiveCare";
import { fetchNativeCareOverview } from "@mobile/lib/api/nativeParity";

jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: () => ({ params: { learnerId: "learner-1" } }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en" }),
}));
jest.mock("@mobile/lib/api/nativeParity", () => ({
  fetchNativeCareOverview: jest.fn(),
  submitNativeCareEvidence: jest.fn(),
}));

const fetchOverview = fetchNativeCareOverview as jest.Mock;

describe("TherapistAdaptiveCare", () => {
  it("renders synthetic review and evidence data", async () => {
    fetchOverview.mockResolvedValue({
      state: "success",
      data: {
        learnerFirstName: "Maya",
        review: { dueNow: 0, nextReviewAt: null, scheduledAhead: 0 },
        outcomes: { windowDays: 30, total: 0, remembered: 0, almost: 0, restored: 0 },
        plan: { present: false, itemCount: 0 },
        practice: { windowDays: 7, completedLessons: 0, subjects: [] },
      },
    });
    render(<TherapistAdaptiveCare />);
    await waitFor(() => expect(screen.getByText("careAdaptive.page.title")).toBeTruthy());
    expect(screen.getByText("careAdaptive.evidence.submit")).toBeTruthy();
  });

  it("shows loading and denied states without inventing an overview", async () => {
    fetchOverview.mockReturnValue(new Promise(() => {}));
    const view = render(<TherapistAdaptiveCare />);
    expect(screen.getAllByText("mobile.states.loading").length).toBeGreaterThan(0);

    view.unmount();
    fetchOverview.mockResolvedValue({ state: "denied", data: null });
    render(<TherapistAdaptiveCare />);
    await waitFor(() => expect(screen.getByText("mobile.states.accessRevoked.title")).toBeTruthy());
  });
});
