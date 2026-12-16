// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { locales } from "@/i18n/config";
import FacilitatorHomePage from "@/app/facilitator/page";

const state = vi.hoisted(() => ({ guard: vi.fn(), enabled: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireRole: state.guard }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductEducatorEnabled: state.enabled }));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <p>Denied</p> }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => <button>Language</button> }));

const roster = ["A", "B"].map(letter => ({
  learnerId: "opaque-" + letter, cohortId: "group-" + letter, displayName: "Sample " + letter,
  gradeBand: "K–5", approvedSupportCue: "Visual timer", weeklyCheckins: 3, needsCalmSupport: false,
}));
const workspace = {
  orgName: "Sample site", facilitatorName: "Sample facilitator", cohorts: [],
  summary: { assignedLearners: 2, checkinsThisWeek: 6, learnersNeedingCalmSupport: 0 },
  roster, recentCheckins: [],
};
const read = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", read);
  read.mockResolvedValue({ ok: true, json: async () => workspace });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

async function open(locale = "en", role = "community_facilitator", enabled = true, allowed = true) {
  state.guard.mockResolvedValue({ user: { role, name: "Sample facilitator" }, allowed });
  state.enabled.mockResolvedValue(enabled);
  const messages = (await import(`../../../../messages/${locale}.json`)).default;
  render(<NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
    {await FacilitatorHomePage()}
  </NextIntlClientProvider>);
}

it("checks admission before the flag or a roster read", async () => {
  await open("en", "learner", true, false);
  expect(state.guard).toHaveBeenCalledWith(["community_facilitator", "district_admin"]);
  expect(screen.getByText("Denied")).toBeTruthy();
  expect(state.enabled).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
});

it.each([["district_admin", true], ["community_facilitator", false]] as const)(
  "preserves the established workspace for %s with switch %s", async (role, enabled) => {
    await open("en", role, enabled);
    expect(await screen.findByText("Assigned Cohort Roster")).toBeTruthy();
    if (role === "district_admin") expect(state.enabled).not.toHaveBeenCalled();
  },
);

it.each([...locales])("exposes only present sections and approved roster fields in %s", async locale => {
  await open(locale);
  const table = await screen.findByRole("table");
  expect(within(table).getAllByText("Visual timer")).toHaveLength(2);
  const links = within(screen.getByRole("navigation")).getAllByRole("link");
  expect(links.map(a => a.getAttribute("href"))).toEqual(["#today", "#learners", "#checkins"]);
  for (const link of links) expect(document.querySelector(link.getAttribute("href")!)).toBeTruthy();
  expect(document.body.textContent).not.toContain("opaque-");
  expect(screen.getAllByRole("img")).toHaveLength(1);
});

it("keeps the selected learner, cohort, mode, note and calm support, then refreshes", async () => {
  await open();
  const table = await screen.findByRole("table");
  fireEvent.click(within(table).getAllByRole("button")[1]!);
  const dialog = await screen.findByRole("dialog");
  fireEvent.change(within(dialog).getAllByRole("combobox")[1]!, { target: { value: "device_handoff" } });
  fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "  Timer used  " } });
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
  expect(read.mock.calls[1]![0]).toBe("/api/bff/family/api/family/facilitator/checkins");
  expect(JSON.parse(read.mock.calls[1]![1].body)).toEqual({
    cohortId: "group-B", learnerId: "opaque-B", mode: "device_handoff", note: "Timer used", needsCalmSupport: true,
  });
});

it("shows a retry without raw server details, invented counts or inactive links", async () => {
  read.mockResolvedValueOnce({ ok: false, json: async () => ({ message: "private-server-detail" }) });
  await open();
  expect((await screen.findByRole("alert")).textContent).not.toContain("private-server-detail");
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByRole("navigation")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("table")).toBeTruthy();
});
