// @vitest-environment jsdom
/**
 * Welcome (design contract screen E) — plan handoff (UX pack 2026-10-19, M-2):
 *   • a plan carried from a pricing CTA continues into learner setup with
 *     ?plan= (then plan selection preselects it) instead of being dropped at
 *     the parent home, and also rides the sessionStorage fallback;
 *   • without a carried plan, Continue keeps going to the parent home;
 *   • consent is still required before anything navigates.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", () => {
  const t = Object.assign((key: string, vals?: Record<string, unknown>) => `${key}${vals ? JSON.stringify(vals) : ""}`, {
    rich: (key: string) => key,
  });
  return { useTranslations: () => t };
});

const push = vi.fn();
const recordOnboardingConfirmations = vi.fn();
vi.mock("@/lib/api", () => ({
  recordOnboardingConfirmations: (...a: unknown[]) => recordOnboardingConfirmations(...a),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children),
}));

import { WelcomeScreen, welcomeContinueHref } from "./WelcomeScreen";
import { SIGNUP_PLAN_STORAGE_KEY } from "@/lib/api/signupPlan";
import { GUARDIAN_ATTESTATION_VERSION, TERMS_DOCUMENT_VERSION } from "@/lib/legal/document-versions";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  push.mockReset();
  recordOnboardingConfirmations.mockReset();
  recordOnboardingConfirmations.mockResolvedValue({ status: "success", data: { confirmations: [] } });
  window.sessionStorage.clear();
});

recordOnboardingConfirmations.mockResolvedValue({ status: "success", data: { confirmations: [] } });

async function mount(props: React.ComponentProps<typeof WelcomeScreen>) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(<WelcomeScreen {...props} />));
}

async function consentAndContinue() {
  const boxes = Array.from(container!.querySelectorAll('input[type="checkbox"]')) as HTMLInputElement[];
  expect(boxes).toHaveLength(2);
  for (const box of boxes) await act(async () => box.click());
  const button = Array.from(container!.querySelectorAll("button")).find((b) => b.textContent?.includes("cta"))!;
  await act(async () => button.click());
}

describe("welcomeContinueHref", () => {
  it("routes a carried plan into learner setup, otherwise to the parent home", () => {
    expect(welcomeContinueHref("pro")).toBe("/onboarding/learner/new?plan=pro");
    expect(welcomeContinueHref("free")).toBe("/onboarding/learner/new?plan=free");
    expect(welcomeContinueHref(null)).toBe("/parent/home");
  });
});

describe("WelcomeScreen plan handoff", () => {
  it("carries the plan into learner setup and the sessionStorage fallback", async () => {
    await mount({ plan: "Aivo Pro", carriedPlan: "pro", maskedEmail: "j***@example.com" });
    expect(container!.textContent).toContain('planPreserved{"plan":"Aivo Pro"}');
    await consentAndContinue();
    expect(push).toHaveBeenCalledWith("/onboarding/learner/new?plan=pro");
    expect(window.sessionStorage.getItem(SIGNUP_PLAN_STORAGE_KEY)).toBe("pro");
  });

  it("uses the Free-specific saved-plan copy", async () => {
    await mount({ plan: "Free", carriedPlan: "free", maskedEmail: "j***@example.com" });
    expect(container!.textContent).toContain("planPreservedFree");
    expect(container!.textContent).not.toContain('planPreserved{"plan":"Free"}');
  });

  it("without a carried plan, continues to the parent home and stores nothing", async () => {
    await mount({ plan: null, carriedPlan: null, maskedEmail: null });
    expect(container!.textContent).not.toContain("planPreserved");
    await consentAndContinue();
    expect(push).toHaveBeenCalledWith("/parent/home");
    expect(window.sessionStorage.getItem(SIGNUP_PLAN_STORAGE_KEY)).toBeNull();
  });

  it("never navigates before consent", async () => {
    await mount({ plan: "Aivo Pro", carriedPlan: "pro", maskedEmail: null });
    const button = Array.from(container!.querySelectorAll("button")).find((b) => b.textContent?.includes("cta"))!;
    await act(async () => button.click());
    expect(push).not.toHaveBeenCalled();
    expect(container!.textContent).toContain("consentMissing");
  });

  it("records terms and guardian attestation as two separate versioned confirmations", async () => {
    await mount({ plan: null, carriedPlan: null, maskedEmail: null });
    await consentAndContinue();
    expect(recordOnboardingConfirmations).toHaveBeenCalledWith([
      { kind: "terms", documentVersion: TERMS_DOCUMENT_VERSION },
      { kind: "guardian_attestation", documentVersion: GUARDIAN_ATTESTATION_VERSION },
    ]);
  });

  it("stays on the page with an error when the confirmations could not be saved", async () => {
    recordOnboardingConfirmations.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
    await mount({ plan: null, carriedPlan: null, maskedEmail: null });
    await consentAndContinue();
    expect(push).not.toHaveBeenCalled();
    expect(container!.textContent).toContain("confirmFailed");
  });
});
