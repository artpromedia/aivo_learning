// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, type ReactElement } from "react";
import { useTranslations } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderWithIntl, WEB_LOCALES, type IntlRender, type WebLocale } from "@/test/render-with-intl";
import OnboardingLayout from "../layout";
import AddLearnerPage from "../learner/new/page";
import PlanPage from "../plan/page";
import BuildPage from "../brain-build/page";
import CreatePinPage from "../create-pin/page";
import SetupHomePage from "../setup/page";
import SchoolPage from "../learner/school/page";
import AssessmentPage from "../assessment/page";
import ContributorsPage from "../contributors/page";
import OfficialRecordPage from "../official-record/page";
import ReviewPage from "../brain-review/page";
import PinGatePage from "../pin-gate/page";
import { ToastProvider } from "@/components/primitives/Toast";

const api = vi.hoisted(() => ({
  flag: vi.fn(), role: vi.fn(), projection: vi.fn(), clear: vi.fn(), query: "",
  roster: vi.fn(), help: vi.fn(), push: vi.fn(), signIn: vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: api.flag }));
vi.mock("@/lib/auth/session", () => ({
  requireRole: api.role, getCurrentUser: () => ({ role: "parent", tenantId: "family" }),
}));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <p>Denied</p> }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => <button>Language</button> }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(api.query), useRouter: () => ({ push: api.push }) }));
vi.mock("@/lib/auth/actions", () => ({ signInLearner: api.signIn }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/lib/api", () => ({
  listLearnersForParent: api.roster,
  listTeamMembers: async () => ({ status: "success", data: [] }),
  requestPinHelp: api.help,
}));
vi.mock("@/lib/api/pending-learner-create", () => ({
  readSessionPendingLearnerCreate: () => null, writeSessionPendingLearnerCreate: api.clear,
}));
vi.mock("@/lib/api/onboarding-projection", async (original) => ({
  ...await original<typeof import("@/lib/api/onboarding-projection")>(),
  getAdaptiveOnboardingProjection: api.projection,
}));
vi.mock("@/components/brain-clone/BrainCloneWatch", () => ({ BrainCloneWatch: () => <div>Build</div> }));
vi.mock("@/lib/api/signupPlan", async (original) => ({
  ...await original<typeof import("@/lib/api/signupPlan")>(),
  fetchSignupPlans: async () => ({ plans: [], live: true, consistency: "live" }),
}));

let view: IntlRender;
beforeEach(() => {
  api.flag.mockReturnValue(true);
  api.role.mockResolvedValue({ user: { role: "parent" }, allowed: true });
  api.query = "";
  api.roster.mockResolvedValue({ status: "success", data: [] });
  api.projection.mockResolvedValue({ status: "success", data: { stages: [] } });
  api.help.mockResolvedValue({ status: "success" });
});
afterEach(() => {
  view?.unmount();
  vi.clearAllMocks();
});

// Read the real shipped JSON directly. Importing ten large catalogues through
// Vite would compile and retain a separate JavaScript module for each one.
function catalogue(locale: WebLocale) {
  const root = resolve(__dirname, "../../../../messages");
  const messages = JSON.parse(readFileSync(resolve(root, locale + ".json"), "utf8"));
  messages.auth.access = JSON.parse(readFileSync(resolve(root, "access", locale + ".json"), "utf8"));
  return messages;
}

async function show(children: ReactElement, locale: WebLocale = "en", messages = catalogue(locale)) {
  view = await renderWithIntl(await OnboardingLayout({ children }), { locale, messages });
  expect(view.intlErrors).toEqual([]);
  expect(api.role).toHaveBeenCalledWith(["parent"]);
  return view.container;
}

it.each([false, true])("keeps non-parent sessions out before reading the access switch (%s)", async (on) => {
  api.flag.mockReturnValue(on);
  api.role.mockResolvedValue({ user: { role: "teacher" }, allowed: false });
  expect((await show(<AddLearnerPage />)).textContent).toBe("Denied");
  expect(api.flag).not.toHaveBeenCalled();
});

it("leaves the current page and stepper intact with the switch off", async () => {
  api.flag.mockReturnValue(false);
  const root = await show(<><AddLearnerPage /><CatalogueCheck /></>);
  expect(root.querySelector('[data-testid="stepper-row-label-1"]')?.textContent).toBe("Add learner");
  expect(root.querySelector("[data-help]")?.textContent).not.toContain("Aivo Learning");
  expect(root.textContent).not.toContain("Language");
});

it("keeps the roster's empty state without guessing a learner's progress", async () => {
  const root = await show(<SetupHomePage />);
  expect(root.querySelector("main h1")).toBeTruthy();
  expect(root.querySelector("header")?.textContent).toContain("Language");
  expect(root.querySelector('[aria-current="step"]')).toBeNull();
  expect(api.projection).not.toHaveBeenCalled();
});

it("retains the exit target and clears only the departing draft", async () => {
  const root = await show(<AddLearnerPage />);
  const link = root.querySelector<HTMLAnchorElement>('header a[href="/parent/home"]')!;
  expect(link.textContent).toBe("Maybe later");
  expect(api.clear).not.toHaveBeenCalled();
  link.addEventListener("click", (event) => event.preventDefault());
  act(() => link.click());
  expect(api.clear).toHaveBeenCalledWith(null);
});

it("keeps a deep-linked plan at stage three without confirming a learner", async () => {
  const root = await show(await PlanPage());
  const steps = root.querySelectorAll('ol[aria-label="Setup stages"] li');
  expect(steps).toHaveLength(5);
  expect(steps[1]?.textContent).toContain("Not confirmed yet");
  expect(steps[2]?.getAttribute("aria-current")).toBe("step");
  expect(root.querySelector('button[aria-checked="true"]')).toBeNull();
});

it.each([true, false])("keeps build in Ready and shows only proven work (projection available %s)", async (available) => {
  api.query = "learnerId=l1";
  api.projection.mockResolvedValue(available
    ? { status: "success", data: { stages: [{ id: "parent_assessment", status: "complete" }] } }
    : { status: "error" });
  const root = await show(<BuildPage />);
  expect(root.querySelectorAll("ol li")).toHaveLength(5);
  expect(root.querySelector('[aria-current="step"]')?.textContent).toContain("Ready");
  const statuses = root.querySelectorAll("dl dd");
  expect(statuses[0]?.textContent).toBe(available ? "Complete" : "Not confirmed yet");
  expect(statuses[1]?.textContent).toBe("Not confirmed yet");
  expect(root.querySelector('a[href="/onboarding/create-pin?learnerId=l1"]')).toBeTruthy();
});

it("shows Ready on the PIN page without adding a route around PIN setup", async () => {
  const root = await show(<CreatePinPage />);
  expect(root.querySelector('[aria-current="step"]')?.textContent).toContain("Ready");
  expect(root.querySelector("header a")).toBeNull();
  expect(root.querySelectorAll("main")).toHaveLength(1);
});

it("keeps school edits outside numbered onboarding unless a legacy setup link continues to a plan", async () => {
  const root = await show(<ToastProvider><SchoolPage /></ToastProvider>);
  expect(root.querySelector("header")?.textContent).toContain("Language");
  expect(root.querySelector('[aria-current="step"]')).toBeNull();
  api.query = "learnerId=l1&plan=free";
  await view.rerender(await OnboardingLayout({ children: <ToastProvider><SchoolPage /></ToastProvider> }));
  expect(root.querySelector('[aria-current="step"]')?.textContent).toContain("Add learner");
});

it("keeps both learners selectable on the localized assessment picker", async () => {
  api.roster.mockResolvedValue({ status: "success", data: [{ id: "a", firstName: "A" }, { id: "b", firstName: "B" }] });
  const root = await show(<AssessmentPage />, "ar");
  expect(root.querySelector("main h1")?.textContent).toMatch(/[\u0600-\u06ff]/);
  expect(root.querySelectorAll("main li a")).toHaveLength(2);
  expect(root.querySelector('[aria-current="step"]')).toBeTruthy();
  expect(api.push).not.toHaveBeenCalled();
});

it.each([
  ["contributors", ContributorsPage],
  ["official-record", OfficialRecordPage],
] as const)("keeps %s within Assessment and the existing station open", async (_, Page) => {
  api.query = "learnerId=l1";
  const root = await show(<ToastProvider><Page /></ToastProvider>);
  expect(root.querySelector("main h1")).toBeTruthy();
  expect(root.querySelector('[aria-current="step"]')?.textContent).toContain("Assessment");
  expect(api.push).not.toHaveBeenCalled();
});

it("keeps review without a learner on the localized chooser notice", async () => {
  const root = await show(<ReviewPage />, "ar");
  expect(root.querySelector('main [role="status"]')?.textContent).toMatch(/[\u0600-\u06ff]/);
  expect(root.querySelectorAll("main")).toHaveLength(1);
  expect(api.projection).not.toHaveBeenCalled();
});

it("retains the grown-up help action on the PIN gate without replacing it with a link", async () => {
  api.query = "learnerId=l1";
  const root = await show(<PinGatePage />);
  const header = root.querySelector("header")!;
  expect(header.textContent).toContain("Language");
  expect(header.querySelector("a")).toBeNull();
  const exit = Array.from(header.querySelectorAll("button")).find((button) => button.textContent?.includes("Exit to parent"));
  await act(async () => exit!.click());
  expect(api.help).toHaveBeenCalledWith("l1");
  expect(api.push).toHaveBeenCalledWith("/parent/home");
  expect(api.signIn).not.toHaveBeenCalled();
});

function CatalogueCheck() {
  const t = useTranslations("onboarding");
  return <><p data-help>{t("addLearner.gradeHelp")}</p><p data-consent>{t("brainReview.consentBody", { name: "Sam" })}</p></>;
}

it.each(WEB_LOCALES)("renders one localized rail, logo and access header and preserves consent in %s", async (locale) => {
  const messages = catalogue(locale);
  const { onboarding } = messages;
  const root = await show(<><AddLearnerPage /><CatalogueCheck /></>, locale, messages);
  expect(root.querySelectorAll('img[src^="/assets/aivo-logo-"]')).toHaveLength(1);
  expect(root.querySelector("header")?.textContent).toContain("Language");
  expect(root.querySelectorAll("ol li")).toHaveLength(5);
  expect(root.querySelector('[aria-current="step"]')?.textContent).toContain(onboarding.steps.addLearner);
  expect(root.querySelector("[data-help]")?.textContent).toContain("Aivo Learning");
  if (locale === "ko") expect(root.querySelector("[data-help]")?.textContent).toContain("Aivo Learning은");
  expect(root.querySelector("[data-consent]")?.textContent).toBe(onboarding.brainReview.consentBody.replaceAll("{name}", "Sam"));
});
