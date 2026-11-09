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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", () => {
  const t = Object.assign((key: string, vals?: Record<string, unknown>) => `${key}${vals ? JSON.stringify(vals) : ""}`, {
    rich: (key: string) => key,
  });
  return { useTranslations: () => t };
});

// Continue leaves the auth surface with a FULL document load (the auth
// document ships only the auth catalog; a soft docReplace kept it for the parent
// shell, which then rendered raw keys).
const docReplace = vi.fn();
vi.mock("@/lib/auth/document-navigation", () => ({
  documentNavigation: { replace: (url: string) => docReplace(url) },
}));
const recordOnboardingConfirmations = vi.fn();
vi.mock("@/lib/api", () => ({
  recordOnboardingConfirmations: (...a: unknown[]) => recordOnboardingConfirmations(...a),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children),
}));

import { WelcomeScreen, welcomeContinueHref } from "./WelcomeScreen";
import { SIGNUP_PLAN_STORAGE_KEY } from "@/lib/api/signupPlan";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  recordOnboardingConfirmations.mockResolvedValue({ status: "success", data: { confirmations: [] } });
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  docReplace.mockReset();
  recordOnboardingConfirmations.mockReset();
  window.sessionStorage.clear();
});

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
    expect(docReplace).toHaveBeenCalledWith("/onboarding/learner/new?plan=pro");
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
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
    expect(window.sessionStorage.getItem(SIGNUP_PLAN_STORAGE_KEY)).toBeNull();
  });

  it("never navigates before consent", async () => {
    await mount({ plan: "Aivo Pro", carriedPlan: "pro", maskedEmail: null });
    const button = Array.from(container!.querySelectorAll("button")).find((b) => b.textContent?.includes("cta"))!;
    await act(async () => button.click());
    expect(docReplace).not.toHaveBeenCalled();
    expect(container!.textContent).toContain("consentMissing");
    expect(recordOnboardingConfirmations).not.toHaveBeenCalled();
  });
});

describe("WelcomeScreen confirmation records", () => {
  it("stores each checkbox as its own versioned record — one post per kind, never merged", async () => {
    await mount({ plan: null, carriedPlan: null, maskedEmail: null });
    await consentAndContinue();
    expect(recordOnboardingConfirmations).toHaveBeenCalledTimes(2);
    const bodies = recordOnboardingConfirmations.mock.calls.map((c) => c[0]);
    expect(bodies).toContainEqual([
      { kind: "terms", documentVersion: expect.stringMatching(/^terms-[A-Za-z0-9._:+-]+$/) },
    ]);
    expect(bodies).toContainEqual([
      { kind: "guardian_attestation", documentVersion: expect.stringMatching(/^guardian-attestation-[A-Za-z0-9._:+-]+$/) },
    ]);
    for (const body of bodies) expect(body).toHaveLength(1);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
  });

  it("stays on the screen with the error banner when a record fails, and a retry succeeds", async () => {
    recordOnboardingConfirmations
      .mockResolvedValueOnce({ status: "success", data: { confirmations: [] } })
      .mockResolvedValueOnce({ status: "error", error: { code: "IDENTITY_UNAVAILABLE", message: "down", retryable: true } })
      .mockResolvedValue({ status: "success", data: { confirmations: [] } });
    await mount({ plan: null, carriedPlan: null, maskedEmail: null });
    await consentAndContinue();
    expect(docReplace).not.toHaveBeenCalled();
    expect(container!.textContent).toContain("confirmSaveError");
    // The records are idempotent, so the same Continue retries safely.
    const button = Array.from(container!.querySelectorAll("button")).find((b) => b.textContent?.includes("cta"))!;
    await act(async () => button.click());
    expect(recordOnboardingConfirmations).toHaveBeenCalledTimes(4);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
  });
});
