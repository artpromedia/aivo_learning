// @vitest-environment jsdom
import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { locales } from "@/i18n/config";
import Layout from "../../layout";
import Caseload from "../page";

// Exercise the layout choice, context provider, access filters and selection together.
const source = vi.hoisted(() => ({
  enabled: vi.fn(),
  guard: vi.fn(),
  profiles: vi.fn(),
  access: { listAccessibleLearners: vi.fn(), listMyCaseload: vi.fn(), getEffectivePermissions: vi.fn() },
}));
vi.mock("@/lib/auth/session", () => ({ requireRole: source.guard }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductEducatorEnabled: source.enabled }));
vi.mock("@/lib/api", () => ({ listCaseload: source.profiles }));
vi.mock("@/lib/api/wire/access", () => source.access);
vi.mock("next/navigation", () => ({ usePathname: () => "/therapist/caseload" }));
vi.mock("next-intl/server", () => ({ getTranslations: () => (key: string) => key }));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <p>Denied</p> }));
vi.mock("@/components/shell/RoleAppShell", () => ({
  RoleAppShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/teacher/EducatorShell", () => ({
  EducatorShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/handoff/HandoffCompletion", () => ({ HandoffCompletion: () => null }));
vi.mock("@/components/brain/lens/RoleLens", () => ({ AccessEndedGate: () => <p>Access ended</p> }));

const learners = ["first", "second", "missing"].map(learnerId => ({
  learnerId, relationship: "parent_invited_therapist", status: "ACCEPTED",
}));
const profiles = [
  { id: "first", name: "Zed R.", initials: "ZR", provisioning: "parent", focus: "Speech", goalsCount: 0, nextSession: "15:30 UTC" },
  { id: "second", name: "Ari T.", initials: "AT", provisioning: "parent", focus: "Language" },
  { id: "outside", name: "Other workspace", initials: "OW", focus: "Private focus" },
];

beforeEach(() => {
  vi.resetAllMocks();
  source.guard.mockResolvedValue({ allowed: true, user: { role: "therapist", name: "Sample" } });
  source.access.listAccessibleLearners.mockResolvedValue({ learners });
  source.access.listMyCaseload.mockResolvedValue({ caseload: [] });
  source.access.getEffectivePermissions.mockResolvedValue({ grants: [] });
  source.profiles.mockResolvedValue({ status: "success", data: profiles });
});
afterEach(cleanup);

async function show(enabled: boolean, locale = "en") {
  source.enabled.mockResolvedValue(enabled);
  const url = new NodeURL(`../../../../../messages/${locale}.json`, import.meta.url);
  const messages = JSON.parse(readFileSync(url, "utf8"));
  const errors = vi.fn();
  const page = await Layout({ children: <Caseload /> });
  render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC" onError={errors}>
      {page}
    </NextIntlClientProvider>,
  );
  return { errors, messages };
}

describe.each([false, true])("therapist caseload, educator enabled = %s", enabled => {
  it("selects a list or a table with the same scoped learners, plan links and actions", async () => {
    await show(enabled);
    await screen.findByText("Zed R.");
    const view = within(screen.getByRole(enabled ? "table" : "list"));
    expect(screen.queryByRole(enabled ? "list" : "table")).toBeNull();
    expect(view.getAllByRole(enabled ? "rowheader" : "listitem")).toHaveLength(3);
    expect(view.getByText("Name unavailable")).toBeTruthy();
    expect(view.getByText("0 goals")).toBeTruthy();
    expect(view.getByText("15:30 UTC")).toBeTruthy();
    expect(screen.queryByText("Other workspace")).toBeNull();
    expect(screen.queryByText("Private focus")).toBeNull();
    expect(view.getAllByRole("link").map(a => a.getAttribute("href")).filter(href => href?.endsWith("/iep")))
      .toEqual(learners.map(row => "/learners/" + row.learnerId + "/iep"));
    expect(view.getByRole("button", { name: /Zed R\./, pressed: true })).toBeTruthy();
    fireEvent.click(view.getByRole("button", { name: /Ari T\./ }));
    expect(await view.findByRole("button", { name: /Ari T\./, pressed: true })).toBeTruthy();
    expect(source.access.getEffectivePermissions.mock.calls).toEqual([["first"], ["second"]]);
    expect(source.profiles).toHaveBeenCalledTimes(1);
  });

  it("refuses a different role before reading the switch or any caseload", async () => {
    source.guard.mockResolvedValue({ allowed: false, user: { role: "teacher" } });
    await show(enabled);
    expect(source.guard).toHaveBeenCalledWith(["therapist"]);
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(source.enabled).not.toHaveBeenCalled();
    expect(source.access.listAccessibleLearners).not.toHaveBeenCalled();
    expect(source.profiles).not.toHaveBeenCalled();
  });

  it("never turns profiles into grants", async () => {
    source.access.listAccessibleLearners.mockResolvedValue({ learners: [] });
    const { messages } = await show(enabled);
    expect(await screen.findByText(messages.therapist.caseload.noAccessTitle)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(source.access.getEffectivePermissions).not.toHaveBeenCalled();
  });

  it("keeps failed profiles distinct from empty and retries only that read", async () => {
    source.profiles.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE" } });
    const { messages } = await show(enabled);
    await screen.findByRole("alert");
    expect(screen.queryByText(messages.therapist.caseload.emptyTitle)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: messages.common.actions.tryAgain }));
    await screen.findByText("Zed R.");
    expect(screen.getByRole(enabled ? "table" : "list")).toBeTruthy();
    expect(source.profiles).toHaveBeenCalledTimes(2);
    expect(source.access.listAccessibleLearners).toHaveBeenCalledTimes(1);
  });
});

it("sorts, searches initials, combines filters and restores roster order without fresh reads", async () => {
  await show(true);
  await screen.findByText("Zed R.");
  const sort = screen.getByRole("button", { name: "Sort by Client" });
  const firstRow = () => screen.getAllByRole("rowheader")[0].textContent;
  fireEvent.click(sort);
  expect(sort.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
  expect(firstRow()).toContain("Ari T.");
  fireEvent.click(sort);
  expect(sort.closest("th")?.getAttribute("aria-sort")).toBe("descending");
  expect(firstRow()).toContain("Zed R.");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: " at " } });
  expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  expect(firstRow()).toContain("Ari T.");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Speech" } });
  expect(screen.getByText(/No matches/)).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(sort.closest("th")?.getAttribute("aria-sort")).toBe("none");
  expect(firstRow()).toContain("Zed R.");
  expect(screen.getAllByRole("rowheader")).toHaveLength(3);
  expect(source.profiles).toHaveBeenCalledTimes(1);
  expect(source.access.getEffectivePermissions).toHaveBeenCalledTimes(1);
});

it("clears search when changing context and exposes only the active assignment", async () => {
  source.access.listMyCaseload.mockResolvedValue({
    caseload: [{ learnerId: "outside", organizationId: "school", status: "ACCEPTED" }],
  });
  await show(true);
  await screen.findByText("Other workspace");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Other" } });
  fireEvent.click(screen.getByRole("button", { name: "Parent-invited learners" }));
  await screen.findByText("Zed R.");
  expect(screen.queryByText("Other workspace")).toBeNull();
  expect(screen.queryByText("Private focus")).toBeNull();
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
  expect(source.profiles).toHaveBeenCalledTimes(1);
});

it.each([...locales])("uses localized headings, unavailable counts and scoped record links in %s", async locale => {
  const { messages, errors } = await show(true, locale);
  await screen.findByText("Ari T.");
  const table = screen.getByRole("table", { name: messages.therapist.caseload.title });
  const row = within(screen.getByText("Ari T.").closest("tr")!);
  expect(within(table).getByRole("columnheader", { name: messages.therapist.clients.colGoals })).toBeTruthy();
  expect(row.getAllByText(messages.states.data.unavailable).length).toBeGreaterThan(0);
  expect(row.getAllByRole("link").map(link => link.getAttribute("href"))).toContain("/therapist/clients/second/adaptive-care");
  expect(table.textContent).not.toContain("missing");
  expect(errors).not.toHaveBeenCalled();
});
