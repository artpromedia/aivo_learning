// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { ResponsiveNavigation } from "@/components/shell/ResponsiveNavigation";
import { ParaprofessionalStudentsList } from "../ParaprofessionalStudentsList";
import en from "../../../../messages/en.json";
import ar from "../../../../messages/ar.json";

const api = vi.hoisted(() => ({
  listStudentsForTeacher: vi.fn(), listConversations: vi.fn(), listNotifications: vi.fn(),
}));
vi.mock("@/lib/api", () => api);
vi.mock("next/navigation", () => ({ usePathname: () => "/teacher/students" }));
vi.mock("@/components/auth/SignOutForm", () => ({ SignOutForm: () => null }));

function show(children: React.ReactNode, locale: "en" | "ar" = "en") {
  const messages = locale === "en" ? en : ar;
  return render(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages as unknown as AbstractIntlMessages}>
      {children}
    </NextIntlClientProvider>,
  );
}

const user = { name: "Pat", email: "pat@example.org", role: "paraprofessional" } as const;
const empty = { status: "success", data: [] };
beforeEach(() => {
  vi.resetAllMocks();
  api.listConversations.mockResolvedValue(empty);
  api.listNotifications.mockResolvedValue(empty);
});
afterEach(cleanup);

it("only offers the learner list across desktop, tablet and phone without reading teacher badges", () => {
  const { container } = show(<ResponsiveNavigation role="teacher" user={user} />);
  const links = Array.from(container.querySelectorAll("a"), a => a.getAttribute("href"));
  expect(links).toEqual(Array(3).fill("/teacher/students"));
  expect(api.listConversations).not.toHaveBeenCalled();
  expect(api.listNotifications).not.toHaveBeenCalled();
});

it("never bypasses an additional visibility restriction", () => {
  const { container } = show(<ResponsiveNavigation role="teacher" user={user} isVisible={() => false} />);
  expect(container.querySelector("a")).toBeNull();
});

it.each(["en", "ar"] as const)("keeps measured zero distinct from no evidence in %s", async locale => {
  api.listStudentsForTeacher.mockResolvedValue({ status: "success", data: [
    { id: "one", name: "Alex", mastery: { value: 0, observationCount: 2, status: "measured" } },
    { id: "two", name: "Sam", masteryPct: null },
  ] });
  const messages = locale === "en" ? en : ar;
  const view = show(<ParaprofessionalStudentsList />, locale);
  expect(view.getByRole("status").textContent).toContain(messages.common.states.loading);
  const table = await view.findByRole("table", { name: messages.teacher.students.title });
  expect([...table.querySelectorAll("th[scope=col]")].map(cell => cell.textContent))
    .toEqual([messages.teacher.students.colStudent, messages.teacher.students.colMastery]);
  expect([...table.querySelectorAll("th[scope=row]")].map(cell => cell.textContent)).toEqual(["Alex", "Sam"]);
  expect(table.querySelector("tbody tr:first-child [role=img]")).toBeTruthy();
  expect(table.querySelector("tbody tr:last-child")?.textContent).toContain(messages.teacher.mastery.insufficientEvidence);
  expect(table.querySelector("tbody tr:last-child [role=img]")).toBeNull();
  expect(view.container.querySelector("a,button,input,select,textarea,form")).toBeNull();
  expect(view.container.textContent).not.toContain("Grade 2");
});

it("retries an unsuccessful read and shows empty only after the retry succeeds", async () => {
  api.listStudentsForTeacher.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE" } })
    .mockResolvedValueOnce(empty);
  const view = show(<ParaprofessionalStudentsList />);
  expect((await view.findByRole("alert")).textContent).toContain(en.teacher.students.errorTitle);
  expect(view.queryByText(en.teacher.students.empty)).toBeNull();
  fireEvent.click(view.getByRole("button", { name: en.common.actions.tryAgain }));
  await view.findByText(en.teacher.students.empty);
  expect(api.listStudentsForTeacher).toHaveBeenCalledTimes(2);
  expect(view.queryByRole("table")).toBeNull();
});

it("shows permission denied without retry or a list on a refused read", async () => {
  api.listStudentsForTeacher.mockResolvedValue({ status: "error", error: { code: "403" } });
  const view = show(<ParaprofessionalStudentsList />);
  await view.findByText(en.teacher.states.deniedTitle);
  expect(view.container.querySelector("table,button,a")).toBeNull();
});
