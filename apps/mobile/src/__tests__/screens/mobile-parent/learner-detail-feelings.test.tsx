import { render, screen } from "@testing-library/react-native";

let mockResult: unknown = { status: "loading", data: null };
jest.mock("@mobile/useData", () => ({ useData: () => mockResult }));
jest.mock("@mobile/i18n", () => {
  const cache = new Map();
  return { useTranslations: (ns = "") => { if (!cache.has(ns)) cache.set(ns, (k: string) => `es:${ns}.${k}`); return cache.get(ns); }, useLocale: () => ({ locale: "es", dir: "ltr" }) };
});

import { RecentFeelingsCard } from "@mobile/screens/LearnerDetail";

test("RT-04: recent check-ins render newest first with localized labels", () => {
  mockResult = { status: "success", data: { recentCheckins: [{ code: "worried", at: "2026-12-05T18:00:00.000Z" }, { code: "happy", at: "2026-12-04T18:00:00.000Z" }] } };
  render(<RecentFeelingsCard learnerId="l-1" />);
  const rows = screen.getAllByTestId("learner-detail-feeling-row");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent(/es:mobile\.pages\.specialNeeds\.feeling\.worried/);
  expect(rows[1]).toHaveTextContent(/es:mobile\.pages\.specialNeeds\.feeling\.happy/);
  expect(screen.queryByText(/Worried|Happy/)).toBeNull();
});

test("RT-04: no check-ins shows the empty state", () => {
  mockResult = { status: "success", data: { recentCheckins: [] } };
  render(<RecentFeelingsCard learnerId="l-1" />);
  expect(screen.getByTestId("learner-detail-feelings-empty")).toBeTruthy();
});

test("AG1 (WEB-DB-02): shows localized reading re-check notice when pending and hides when cleared", () => {
  mockResult = {
    status: "success",
    data: {
      recentCheckins: [],
      readingMasteryRecheck: {
        subject: "reading",
        status: "pending",
        eventCount: 3,
        summedDeltaPct: 12,
        lastEventAt: "2026-11-12T10:00:00.000Z",
        clearedAt: null,
        clearedBySource: null,
      },
    },
  };
  const { rerender } = render(<RecentFeelingsCard learnerId="l-1" />);
  const notice = screen.getByTestId("learner-detail-reading-recheck");
  expect(notice).toHaveTextContent(/es:mobile\.pages\.learnerDetail\.readingRecheckTitle/);
  expect(notice).toHaveTextContent(/es:mobile\.pages\.learnerDetail\.readingRecheckBody/);

  mockResult = {
    status: "success",
    data: {
      recentCheckins: [],
      readingMasteryRecheck: {
        subject: "reading",
        status: "cleared",
        eventCount: 3,
        summedDeltaPct: 12,
        lastEventAt: "2026-11-12T10:00:00.000Z",
        clearedAt: "2026-12-05T20:00:00.000Z",
        clearedBySource: "lesson-shell",
      },
    },
  };
  rerender(<RecentFeelingsCard learnerId="l-1" />);
  expect(screen.queryByTestId("learner-detail-reading-recheck")).toBeNull();
});
