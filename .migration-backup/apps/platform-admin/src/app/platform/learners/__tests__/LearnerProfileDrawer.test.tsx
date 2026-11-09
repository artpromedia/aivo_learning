// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, createTranslator, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages, loadMessages } from "@/i18n/messages";
import { LearnerProfileDrawer } from "../LearnerProfileDrawer";
import { getLearnerProfile, startLearnerImpersonation } from "@/lib/platform-api";
import type { LearnerProfile, Result } from "@/lib/platform-api/types";
import type { ConfirmConfig } from "@/components/ui/ConfirmDialog";

vi.mock("@/lib/platform-api", () => ({ getLearnerProfile: vi.fn(), startLearnerImpersonation: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.clearAllMocks(); });

const profile: LearnerProfile = { id: "learner-1", name: "Jordan", initials: "JP", color: "#7C3AED", tenant: "School", grade: "4", level: 2, primaryTutor: "Nova", status: "active", mastery: null, engagement: null, streak: null, brainCloneSummary: null, tutors: [], iepGoals: [], unavailable: ["tutors", "iepGoals"] };
async function mount(locale: "en" | "de", result: Result<LearnerProfile> | null) {
  const messages = await loadMessages(locale);
  const t = createTranslator({ locale, messages, namespace: "platformB.learners" });
  vi.mocked(getLearnerProfile).mockImplementation(() => result ? Promise.resolve(result) : new Promise(() => {}));
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const onConfirm = vi.fn<(config: ConfirmConfig) => void>();
  const run = vi.fn(async (_operation, _title, attempt) => attempt("step-up-token"));
  await act(async () => root!.render(<NextIntlClientProvider locale={locale} timeZone="UTC" messages={scopedClientMessages(messages, ["learners"]) as AbstractIntlMessages} onError={error => { throw error; }}><LearnerProfileDrawer id={profile.id} canImpersonate onClose={() => {}} onConfirm={onConfirm} run={run} /></NextIntlClientProvider>));
  return { t, onConfirm, run, page: host! };
}
describe.each(["en", "de"] as const)("localized learner profile in %s", locale => {
  it("renders the loading state", async () => {
    const { page, t } = await mount(locale, null);
    expect(page.textContent).toContain(t("loadingAuditedProfile"));
    expect(page.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe(t("learner"));
  });
  it.each([{ status: "empty" }, { status: "error", error: "FORBIDDEN" }] as const)("renders $status without changing error codes", async result => {
    const { page, t } = await mount(locale, result);
    expect(page.textContent).toContain(t("profileFailure", { error: result.status === "error" ? result.error : t("emptyProfile") }));
  });
  it("preserves unavailable sections and localizes the impersonation confirmation", async () => {
    const { page, t, onConfirm, run } = await mount(locale, { status: "success", data: profile });
    expect(page.textContent).toContain(t("levelSupported"));
    expect(page.textContent).toContain(t("tutorDataIsUnavailableRightNow"));
    expect(page.textContent).toContain(t("goalsUnavailable"));
    expect(page.textContent).not.toContain("0%");
    await act(async () => [...page.querySelectorAll("button")].find(button => button.textContent === t("logInToLearner"))!.click());
    const config = onConfirm.mock.calls[0]![0];
    expect(config.title).toBe(t("loginTitle", { name: profile.name }));
    expect(config.body).toBe(t("loginBody", { name: profile.name }));
    await config.onConfirm("SUP-1234");
    expect(run).toHaveBeenCalledWith("impersonation.start", t("loginAction", { name: profile.name }), expect.any(Function));
    expect(startLearnerImpersonation).toHaveBeenCalledWith(profile.id, "SUP-1234", "step-up-token");
  });
  it("distinguishes empty sections and translates wire-status labels", async () => {
    const { page, t } = await mount(locale, { status: "success", data: { ...profile, unavailable: [], iepGoals: [{ area: "Backend area", description: "Backend goal", progress: 45, status: "needs support" }] } });
    expect(page.textContent).toContain(t("noTutorSessionsYet"));
    expect(page.textContent).toContain(t("goalStatus.needs_support"));
    expect(page.textContent).toContain("Backend goal");
    expect(page.textContent).not.toContain("platformB.learners.");
  });
});
