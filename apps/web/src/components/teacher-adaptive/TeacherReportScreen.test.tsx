// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { fetchTeacherReport } from "./api";
import { TeacherReportScreen } from "./TeacherReportScreen";

vi.mock("./api", () => ({ fetchTeacherReport: vi.fn() }));
afterEach(cleanup);

it("opens the selected learner's adaptive page from the teacher report", async () => {
  vi.mocked(fetchTeacherReport).mockResolvedValue({
    state: "live",
    data: {
      rows: [{
        learnerRef: { id: "campus/learner 1", name: "Amara Q", grade: "5" },
        activity: { state: "no-evidence" },
        immediate: { state: "no-evidence" },
        retention: { state: "no-evidence", dueNow: 0 },
        freshestAt: null,
      }],
    },
  });
  render(
    <NextIntlClientProvider locale="en" messages={await loadCatalog("en")} timeZone="UTC">
      <TeacherReportScreen />
    </NextIntlClientProvider>,
  );
  const link = await screen.findByRole("link", { name: "Amara Q" });
  expect(link.getAttribute("href")).toBe("/teacher/students/campus%2Flearner%201/adaptive");
});
