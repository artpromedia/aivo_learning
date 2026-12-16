// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { webDestinations } from "@aivo/nav-registry";
import { locales, localePath } from "@/i18n/config";
import { useEducatorChoice } from "@/components/teacher/EducatorChoice";
import TeacherLayout from "../layout";
import TherapistLayout from "../../therapist/layout";

const state = vi.hoisted(() => ({ guard: vi.fn(), enabled: vi.fn(), path: "/teacher" }));
vi.mock("@/lib/auth/session", () => ({ requireRole: state.guard }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductEducatorEnabled: state.enabled }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-aivo-pathname": state.path }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => state.path,
  useSelectedLayoutSegment: () => state.path.split("/teacher/")[1]?.split("/")[0] ?? null,
}));
vi.mock("next-intl/server", () => ({ getTranslations: () => (key: string) => key }));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <p>Denied</p> }));
vi.mock("@/components/shell/RoleAppShell", () => ({
  RoleAppShell: ({ navGroup, children }: { navGroup: string; children: ReactNode }) => (
    <main data-testid={navGroup}>{children}</main>
  ),
}));
vi.mock("@/components/handoff/HandoffCompletion", () => ({ HandoffCompletion: () => <p>Handoff</p> }));
vi.mock("@/components/therapist/TherapistScope", () => ({
  TherapistScopeProvider: ({ children }: { children: ReactNode }) => <section aria-label="Scope">{children}</section>,
}));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => <button>Language</button> }));
vi.mock("@/components/auth/SignOutForm", () => ({
  SignOutForm: ({ children }: { children: ReactNode }) => <form>{children}</form>,
}));
vi.mock("@/components/shell/useNavBadges", () => ({ useNavBadges: () => () => null }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

type Area = "teacher" | "therapist";

function Content() {
  return <p data-choice={useEducatorChoice()}>Current page</p>;
}

async function show(area: Area, enabled: boolean, path: string, locale = "en", role: string = area, allowed = true) {
  state.path = localePath(locale, path);
  state.guard.mockResolvedValue({ user: { role, name: "Sample Teacher", id: "staff" }, allowed });
  state.enabled.mockResolvedValue(enabled);
  const layout = area === "teacher" ? TeacherLayout : TherapistLayout;
  const messages = (await import(`../../../../messages/${locale}.json`)).default;
  const errors = vi.fn();
  const page = await layout({ children: <Content /> });
  render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC" onError={errors}>
      {page}
    </NextIntlClientProvider>,
  );
  if (allowed && role === "paraprofessional" && path !== "/teacher/students") {
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(screen.queryByText("Current page")).toBeNull();
  } else if (allowed) {
    const expected = enabled && role === area;
    expect(screen.getByText("Current page").getAttribute("data-choice")).toBe(String(expected));
  }
  expect(errors).not.toHaveBeenCalled();
}

const teacher = ["/teacher", "/teacher/students", "/teacher/assignments", "/teacher/review-queue", "/teacher/messages"];
const therapist = ["/therapist", "/therapist/caseload", "/therapist/sessions", "/therapist/goals", "/therapist/messages"];

describe.each(["teacher", "therapist"] as const)("%s layout", area => {
  it("denies before reading the switch", async () => {
    await show(area, true, "/" + area, "en", "learner", false);
    expect(state.guard).toHaveBeenCalledWith(area === "teacher"
      ? ["teacher", "paraprofessional"]
      // D15 choice 7 (7.1): /therapist is therapist-only; case managers and
      // counselors land on /staff/me/caseload.
      : ["therapist"]);
    expect(state.enabled).not.toHaveBeenCalled();
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(screen.queryByText("Current page")).toBeNull();
  });

  it("keeps the old shell and handoff when disabled", async () => {
    await show(area, false, "/" + area);
    const original = within(screen.getByTestId(area));
    expect(original.getByText("Handoff")).toBeTruthy();
    expect(original.getByText("Current page")).toBeTruthy();
    if (area === "therapist") expect(original.getByRole("region", { name: "Scope" })).toBeTruthy();
  });

  it.each([...locales])("renders the same five real destinations and a single main in %s", async locale => {
    const routes = area === "teacher" ? teacher : therapist;
    const path = area === "teacher" ? "/teacher/students/abc/work" : "/therapist/clients/abc/adaptive";
    await show(area, true, path, locale);
    const header = within(screen.getByRole("banner"));
    const bar = within(header.getByRole("navigation"));
    expect(bar.getAllByRole("link").map(link => link.getAttribute("href"))).toEqual(
      routes.map(route => localePath(locale, route)),
    );
    expect(bar.getByRole("link", { current: "page" }).getAttribute("href")).toBe(localePath(locale, routes[1]!));
    expect(header.getAllByRole("img")).toHaveLength(1);
    const main = screen.getByRole("main");
    expect(main.id).toBe("main");
    expect(within(main).getByText("Handoff")).toBeTruthy();
    const content = area === "therapist" ? within(main).getByRole("region", { name: "Scope" }) : main;
    expect(within(content).getByText("Current page")).toBeTruthy();
    const record = within(main).getByRole("navigation");
    expect(within(record).getByRole("link", { current: "page" }).getAttribute("href")).toBe(state.path);
    expect(record.textContent).not.toContain("abc");
    if (locale === "en") {
      expect(bar.getAllByRole("link").map(link => link.textContent)).toEqual(area === "teacher"
        ? ["Today", "My class", "Classwork", "Review", "Messages"]
        : ["Today", "Caseload", "Sessions", "Goals & data", "Messages"]);
    }
  });

  it("retains secondary destinations and sign-out in the account menu", async () => {
    await show(area, true, "/" + area);
    fireEvent.click(screen.getByRole("button", { name: /Signed in as/ }));
    const menu = within(screen.getByRole("menu"));
    expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeTruthy();
    const targets = screen.getAllByRole("link").concat(menu.getAllByRole("menuitem")).map(link => link.getAttribute("href"));
    expect(targets).toContain("https://help.aivolearning.com");
    expect(targets).toContain("/" + area + "/settings?tab=accessibility");
    for (const route of webDestinations(area)) expect(targets).toContain(route.route);
  });
});

it.each([
  ["teacher", "paraprofessional"],
] as const)("preserves the admitted %s session for %s", async (area, role) => {
  await show(area, true, role === "paraprofessional" ? "/teacher/students" : "/" + area, "en", role);
  expect(within(screen.getByTestId(area)).getByText("Current page")).toBeTruthy();
  expect(state.enabled).not.toHaveBeenCalled();
});

it("keeps the classwork tabs on a nested quiz and marks the current destination", async () => {
  await show("teacher", true, "/teacher/quizzes/abc");
  const bar = within(screen.getByRole("banner")).getByRole("navigation");
  expect(within(bar).getByRole("link", { current: "page" }).textContent).toBe("Classwork");
  const tabs = within(screen.getByRole("main")).getByRole("navigation");
  expect(within(tabs).getByRole("link", { current: "page" }).textContent).toBe("Quizzes");
  expect(within(tabs).getAllByRole("link").map(link => link.textContent)).toEqual([
    "Assignments", "Quizzes", "Gradebook", "Syllabus",
  ]);
});

it.each([false, true])("refuses the teacher home and gradebook to a paraprofessional with choice %s", async enabled => {
  for (const path of ["/teacher", "/teacher/gradebook"]) {
    await show("teacher", enabled, path, "en", "paraprofessional");
    expect(screen.getByText("Denied")).toBeTruthy();
    expect(screen.queryByText("Current page")).toBeNull();
    expect(screen.queryByText("Handoff")).toBeNull();
    expect(state.enabled).not.toHaveBeenCalled();
    cleanup();
  }
});

it("keeps the admitted teacher in the existing shell if the choice cannot be read", async () => {
  state.enabled.mockRejectedValueOnce(new Error("Tenant unavailable"));
  await show("teacher", false, "/teacher/students");
  expect(within(screen.getByTestId("teacher")).getByText("Current page")).toBeTruthy();
});
