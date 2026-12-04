// @vitest-environment jsdom
/**
 * The one-time third-party-AI question in the parent shell (product owner
 * decision 2026-12-03). What is pinned:
 *   • it shows only for a learner whose ACTIVE guardian consent lacks
 *     `third_party_ai` and never carried it — not when the consent already
 *     has it, not when there is no guardian consent, not when the parent
 *     agreed once and later turned it off, and not when the read fails;
 *   • it repeats the full AI-use disclosure, with an affirmative agree action
 *     and "Not now";
 *   • agree calls setAiProcessingConsent(learnerId, true, evidenceRef) with an
 *     evidenceRef naming the surface and the disclosure text version;
 *   • "Not now" records nothing on the server, is remembered in this browser,
 *     and the question does not come back for that learner.
 *
 * Translations resolve from the REAL messages/en.json so the shipped copy is
 * what the test locks.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

type Facts = { learnerId: string; active: boolean; thirdPartyAi: boolean; guardianActive: boolean; thirdPartyAiEverGranted: boolean };
const NEEDS: Omit<Facts, "learnerId"> = { active: true, thirdPartyAi: false, guardianActive: true, thirdPartyAiEverGranted: false };
let facts: Record<string, unknown> = {};
let setResult: unknown = { status: "success", data: { updated: true, id: "c2", allowed: true } };
const mockDecision = vi.fn(async (learnerId: string) => facts[learnerId] ?? { status: "error", error: { code: "NETWORK", message: "down" } });
const mockSet = vi.fn(async (..._args: unknown[]) => setResult);
vi.mock("@/lib/api", () => ({
  getThirdPartyAiDecisionStatus: (learnerId: string) => mockDecision(learnerId),
  setAiProcessingConsent: (...args: unknown[]) => mockSet(...args),
}));

let learners: Array<{ id: string; firstName: string; lastName: string }> = [];
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({ parentId: "parent-1", learners }),
}));

import { ThirdPartyAiConsentPrompt, THIRD_PARTY_AI_PROMPT_SURFACE } from "./ThirdPartyAiConsentPrompt";

const EVIDENCE = "web/parent#third-party-ai-prompt;policy-text=enrollment-ai-disclosure/2026-12-04";
const KEY = (learnerId: string) => `aivo.thirdPartyAiPrompt.v1.parent-1.${learnerId}`;
const ok = (learnerId: string, over: Partial<Facts> = {}) => ({ status: "success", data: { learnerId, ...NEEDS, ...over } });

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
beforeEach(() => {
  window.localStorage.clear();
  mockDecision.mockClear();
  mockSet.mockClear();
  setResult = { status: "success", data: { updated: true, id: "c2", allowed: true } };
  facts = {};
  learners = [];
});

async function flush() {
  for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); });
}
async function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root!.render(<ThirdPartyAiConsentPrompt />); });
  await flush();
}
async function unmount() {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
}
const prompt = () => container!.querySelector<HTMLElement>('[data-testid="third-party-ai-prompt"]');
const agreeBtn = () => container!.querySelector<HTMLButtonElement>('[data-testid="third-party-ai-prompt-agree"]')!;
const notNowBtn = () => container!.querySelector<HTMLButtonElement>('[data-testid="third-party-ai-prompt-not-now"]')!;

describe("ThirdPartyAiConsentPrompt — the one-time question", () => {
  it("names the web parent surface in the evidenceRef", () => {
    expect(THIRD_PARTY_AI_PROMPT_SURFACE).toBe("web/parent#third-party-ai-prompt");
  });

  it("shows for a learner whose active guardian consent lacks third_party_ai, with the full disclosure", async () => {
    learners = [{ id: "ari", firstName: "Ari", lastName: "Stone" }];
    facts = { ari: ok("ari") };
    await mount();
    const el = prompt();
    expect(el).not.toBeNull();
    expect(el!.getAttribute("data-learner-id")).toBe("ari");
    const text = el!.textContent ?? "";
    expect(text).toContain("Third-party AI for Ari's lessons");
    expect(text).toContain("The consent you gave for Ari does not include third-party AI.");
    expect(text).toContain("How AI is used");
    expect(text).toContain("AI models create your child's lessons and the baseline assessment your child takes. They also work with the assessments you provide.");
    expect(text).toContain("The models use your child's learning profile and the curriculum behind your child's plan: one uploaded by their school, their teacher or you, or their district's curriculum.");
    expect(text).toContain("Until Aivo's own models are qualified, a third-party AI provider runs these models. It receives the information about your child that is needed to create these lessons and assessments. Our list of subprocessors names this provider.");
    expect(text).toContain("Agreeing also gives permission for this third-party AI. You can turn it off at any time in Privacy settings.");
    expect(agreeBtn().textContent).toBe("I agree to third-party AI");
    expect(notNowBtn().textContent).toBe("Not now");
    // Reading the status is all mounting does: nothing is recorded.
    expect(mockSet).not.toHaveBeenCalled();
  });

  it.each([
    ["the consent already includes third_party_ai", { thirdPartyAi: true, thirdPartyAiEverGranted: true }],
    ["there is no active guardian consent", { active: false, guardianActive: false }],
    ["only a district decision is active", { active: true, guardianActive: false }],
    ["the parent agreed before and later turned it off", { thirdPartyAiEverGranted: true }],
  ] as const)("does not show when %s", async (_label, over) => {
    learners = [{ id: "ari", firstName: "Ari", lastName: "Stone" }];
    facts = { ari: ok("ari", over) };
    await mount();
    expect(prompt()).toBeNull();
    expect(mockDecision).toHaveBeenCalledWith("ari");
  });

  it("fails closed: a consent read that fails never shows the question", async () => {
    learners = [{ id: "ari", firstName: "Ari", lastName: "Stone" }];
    facts = { ari: { status: "error", error: { code: "NETWORK", message: "down" } } };
    await mount();
    expect(prompt()).toBeNull();
  });

  it("skips learners that do not need it and asks about the first one that does", async () => {
    learners = [
      { id: "ari", firstName: "Ari", lastName: "Stone" },
      { id: "bea", firstName: "Bea", lastName: "Stone" },
    ];
    facts = { ari: ok("ari", { thirdPartyAi: true, thirdPartyAiEverGranted: true }), bea: ok("bea") };
    await mount();
    expect(prompt()!.getAttribute("data-learner-id")).toBe("bea");
  });

  it("agree records it through setAiProcessingConsent(learnerId, true, evidenceRef) and closes", async () => {
    learners = [{ id: "ari", firstName: "Ari", lastName: "Stone" }];
    facts = { ari: ok("ari") };
    await mount();
    await act(async () => { agreeBtn().click(); });
    await flush();
    expect(mockSet).toHaveBeenCalledTimes(1);
    expect(mockSet).toHaveBeenCalledWith("ari", true, EVIDENCE);
    expect(prompt()).toBeNull();
    // Agreeing is a server record, not a device note.
    expect(window.localStorage.getItem(KEY("ari"))).toBeNull();
  });

  it("agree then moves on to the next learner that needs the question", async () => {
    learners = [
      { id: "ari", firstName: "Ari", lastName: "Stone" },
      { id: "bea", firstName: "Bea", lastName: "Stone" },
    ];
    facts = { ari: ok("ari"), bea: ok("bea") };
    await mount();
    expect(prompt()!.getAttribute("data-learner-id")).toBe("ari");
    await act(async () => { agreeBtn().click(); });
    await flush();
    expect(prompt()!.getAttribute("data-learner-id")).toBe("bea");
    expect(mockSet).toHaveBeenCalledWith("ari", true, EVIDENCE);
  });

  it("a failed agree says so and keeps the question open; nothing is stored", async () => {
    learners = [{ id: "ari", firstName: "Ari", lastName: "Stone" }];
    facts = { ari: ok("ari") };
    setResult = { status: "error", error: { code: "NETWORK", message: "down" } };
    await mount();
    await act(async () => { agreeBtn().click(); });
    await flush();
    expect(prompt()).not.toBeNull();
    expect(container!.querySelector('[role="alert"]')?.textContent).toBe("Your choice wasn't saved. Please try again.");
    expect(window.localStorage.getItem(KEY("ari"))).toBeNull();
  });

  it('"Not now" records nothing on the server and the question does not come back on this browser', async () => {
    learners = [{ id: "ari", firstName: "Ari", lastName: "Stone" }];
    facts = { ari: ok("ari") };
    await mount();
    await act(async () => { notNowBtn().click(); });
    await flush();
    expect(prompt()).toBeNull();
    expect(mockSet).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(KEY("ari"))).toBe("not-now");

    // Next sign-in on this browser: the server still says the consent lacks
    // third_party_ai, but the question stays closed for this learner.
    await unmount();
    mockDecision.mockClear();
    await mount();
    expect(prompt()).toBeNull();
    expect(mockDecision).not.toHaveBeenCalled();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('"Not now" is per learner: a sibling who still needs it is asked', async () => {
    learners = [
      { id: "ari", firstName: "Ari", lastName: "Stone" },
      { id: "bea", firstName: "Bea", lastName: "Stone" },
    ];
    facts = { ari: ok("ari"), bea: ok("bea") };
    await mount();
    await act(async () => { notNowBtn().click(); });
    await flush();
    expect(prompt()!.getAttribute("data-learner-id")).toBe("bea");
    expect(mockSet).not.toHaveBeenCalled();
  });
});
