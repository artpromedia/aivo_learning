import * as React from "react";
import { render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockSetScreen = jest.fn();

jest.mock("@mobile/useData", () => ({ useData: (...args: unknown[]) => mockUseData(...args) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { kind: "learner", id: "learner-1", title: "Maya R." },
    role: "parent",
    setScreen: mockSetScreen,
    navigate: jest.fn(),
  }),
  useLearnerApiId: () => "learner-1",
  useRouteIntent: () => null,
  useRouteCommand: () => null,
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string) =>
    namespace === "mobileParent" && key === "common.unavailable"
      ? "Unavailable"
      : `${namespace}.${key}`,
}));
jest.mock("@mobile/components/OversightCard", () => ({ OversightCard: () => null }));
jest.mock("@mobile/components/MeasurementParticipationCard", () => ({ MeasurementParticipationCard: () => null }));
jest.mock("@mobile/components/LearnerSupportCasesCard", () => ({ LearnerSupportCasesCard: () => null }));

import { LearnerDetail } from "@mobile/screens/LearnerDetail";

const reload = jest.fn();
const populatedReads = () => [
  { status: "success", data: { id: "learner-1", firstName: "Maya", lastName: "R.", status: "active" }, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: null, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: [], reload },
  { status: "success", data: [], reload },
  { status: "success", data: null, reload },
  { status: "success", data: null, reload },
  { status: "success", data: [], reload },
  { status: "success", data: null, reload },
];

beforeEach(() => {
  reload.mockClear();
  mockSetScreen.mockClear();
  const reads = populatedReads();
  let index = 0;
  mockUseData.mockImplementation(() => reads[index++]);
});

test("renders missing engagement KPIs as unavailable rather than zero", () => {
  render(<LearnerDetail />);

  expect(screen.getByTestId("learner-detail-root").props.accessibilityValue.text).toBe("learner-1");
  expect(screen.getAllByText("Unavailable")).toHaveLength(4);
  expect(screen.queryByText("0")).toBeNull();
});
