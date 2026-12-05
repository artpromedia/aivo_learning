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
