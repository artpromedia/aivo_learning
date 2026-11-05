// @vitest-environment jsdom
/**
 * FX05 + the grade picker (docs/onboarding/dob-grade-wire-contract.md, "For
 * the screens"): the add-learner step collects the date of birth, asks the
 * grade-suggestion route once the date and ZIP are valid, and shows Confirm /
 * Change. The exact-grade grid (PreK, K, 1–12 — never a band) is the Change
 * path and the whole fallback when the suggestion call fails. The IEP answer
 * travels with the create, and "unsure" shows the explainer. Range codes are
 * never sent.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const createLearner = vi.fn();
const resolveAffiliation = vi.fn();
const suggestLearnerGrade = vi.fn();
vi.mock("@/lib/api", () => ({
  createLearner: (...a: unknown[]) => createLearner(...a),
  mintOperationKey: (prefix = "op") => `${prefix}.test-operation-key-00000001`,
  resolveAffiliation: (...a: unknown[]) => resolveAffiliation(...a),
  suggestLearnerGrade: (...a: unknown[]) => suggestLearnerGrade(...a),
  getAffiliation: vi.fn(),
  confirmAffiliation: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import AddLearnerPage from "../page";

let view: IntlRender | null = null;
const q = (sel: string) => view!.container.querySelector(sel) as HTMLElement | null;
const click = async (el: HTMLElement | null) => {
  expect(el).not.toBeNull();
  await act(async () => el!.click());
};
const typeInto = async (sel: string, value: string) => {
  const input = q(sel) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const typeName = (value: string) => typeInto("#ln-name", value);
// FX10 made the curriculum ZIP a required companion field on this form.
const typeZip = (value = "94110") => typeInto("#ln-zip", value);
// A second grader in the 2026-27 school year (the suggestion mock agrees).
const typeDob = (value = "2019-04-12") => typeInto("#ln-dob", value);
const flush = () => act(async () => {});
const cta = () =>
  Array.from(view!.container.querySelectorAll("button")).find((b) => /Add learner|Continue|Create/i.test(b.textContent ?? "") && !b.hasAttribute("aria-pressed")) as HTMLButtonElement;

const suggestion = (over: Record<string, unknown> = {}) => ({
  status: "success",
  data: {
    suggestedGrade: "2",
    alternatives: [],
    confidence: "cutoff_rule",
    ageYears: 7,
    ageBand: "prek2",
    schoolYear: "2026-27",
    ruleVersion: "grade-placement/1+test",
    cutoff: { jurisdiction: "US-CA", date: "2026-09-01", source: "test", reviewBy: null, districtMayVary: false },
    ...over,
  },
});

beforeEach(() => {
  createLearner.mockReset();
  createLearner.mockResolvedValue({ status: "success", data: { id: "l-1" } });
  resolveAffiliation.mockReset();
  resolveAffiliation.mockResolvedValue({ status: "success", data: null });
  suggestLearnerGrade.mockReset();
  suggestLearnerGrade.mockResolvedValue(suggestion());
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("FX05 add learner — date of birth and the grade picker", () => {
  it("asks the suggestion route once the date and ZIP are valid, and never before", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    expect(q('[data-testid="exact-grade-grid"]')).toBeNull();
    await typeDob();
    expect(suggestLearnerGrade).not.toHaveBeenCalled();
    await typeZip();
    await flush();
    expect(suggestLearnerGrade).toHaveBeenCalledTimes(1);
    expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2019-04-12", zipCode: "94110" });
    expect(q('[data-testid="grade-suggestion"]')?.textContent).toContain("Grade 2");
    expect(view.intlErrors).toEqual([]);
  });

  it("confirms the suggested grade and forwards the date, grade and IEP answer unchanged", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeDob();
    await typeZip();
    await flush();
    expect(cta().disabled).toBe(true);
    await click(q('[data-testid="suggestion-confirm"]'));
    await click(Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent === "Yes") ?? null);
    expect(q('[data-testid="iep-yes-next"]')).not.toBeNull();
    expect(cta().disabled).toBe(false);
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: "Maya",
        grade: "2",
        dateOfBirth: "2019-04-12",
        iep: "yes",
        zipCode: "94110",
        country: "US",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
  });

  it("'Change' opens the full exact-grade grid (all 14, never a band code) and records the parent's pick", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeDob();
    await typeZip();
    await flush();
    await click(q('[data-testid="suggestion-change"]'));
    const chips = view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])');
    expect(chips).toHaveLength(14);
    expect(q('[data-testid="exact-grade-K"]')?.getAttribute("aria-label")).toBe("Kindergarten");
    expect(q('[data-testid="exact-grade-6"]')?.getAttribute("aria-label")).toBe("Grade 6");
    await click(q('[data-testid="exact-grade-5"]'));
    // More than one grade from the suggestion: the gentle note, never a block.
    expect(q('[data-testid="override-note"]')).not.toBeNull();
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({ grade: "5", dateOfBirth: "2019-04-12" }),
    );
  });

  it("near the cutoff, offers both likely grades as choices", async () => {
    suggestLearnerGrade.mockResolvedValue(
      suggestion({ confidence: "near_cutoff", suggestedGrade: "1", alternatives: ["K"] }),
    );
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeDob("2020-08-20");
    await typeZip();
    await flush();
    expect(q('[data-testid="suggestion-grade-1"]')).not.toBeNull();
    expect(q('[data-testid="suggestion-grade-K"]')).not.toBeNull();
    await click(q('[data-testid="suggestion-grade-K"]'));
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(expect.objectContaining({ grade: "K" }));
  });

  it("shows the check-this note for a default rule and for a district-may-vary cutoff", async () => {
    suggestLearnerGrade.mockResolvedValue(suggestion({ confidence: "default_rule" }));
    view = await renderWithIntl(<AddLearnerPage />);
    await typeDob();
    await typeZip();
    await flush();
    expect(q('[data-testid="suggestion-check-note"]')).not.toBeNull();
    view.unmount();

    suggestLearnerGrade.mockResolvedValue(
      suggestion({ cutoff: { jurisdiction: "US-NJ", date: "2026-10-01", source: "test", reviewBy: null, districtMayVary: true } }),
    );
    view = await renderWithIntl(<AddLearnerPage />);
    await typeDob();
    await typeZip();
    await flush();
    expect(q('[data-testid="suggestion-district-note"]')).not.toBeNull();
  });

  it("offers PreK to a child younger than most PreK learners, and the transition track past grade 12", async () => {
    suggestLearnerGrade.mockResolvedValue(suggestion({ suggestedGrade: "PreK", reason: "too_young" }));
    view = await renderWithIntl(<AddLearnerPage />);
    await typeDob("2024-01-15");
    await typeZip();
    await flush();
    await click(q('[data-testid="suggestion-confirm"]'));
    await typeName("Nilo");
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(expect.objectContaining({ grade: "PreK" }));
    view.unmount();

    suggestLearnerGrade.mockResolvedValue(
      suggestion({ suggestedGrade: "12", reason: "past_grade_12", alternatives: ["transition"] }),
    );
    view = await renderWithIntl(<AddLearnerPage />);
    createLearner.mockClear();
    await typeDob("2007-02-01");
    await typeZip();
    await flush();
    await click(q('[data-testid="suggestion-transition"]'));
    // The transition track stores grade 12 — the only value identity-svc
    // accepts — with the note shown, never a range code.
    expect(q('[data-testid="transition-note"]')).not.toBeNull();
    await typeName("Sam");
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(expect.objectContaining({ grade: "12" }));
  });

  it("falls back to the exact-grade grid when the suggestion call fails, so the parent is never blocked", async () => {
    suggestLearnerGrade.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeDob();
    await typeZip();
    await flush();
    expect(q('[data-testid="grade-suggestion"]')).toBeNull();
    const chips = view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])');
    expect(chips).toHaveLength(14);
    await click(q('[data-testid="exact-grade-2"]'));
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(expect.objectContaining({ grade: "2", dateOfBirth: "2019-04-12" }));
  });

  it("requires a real date of birth: the future and out-of-range dates show the field error", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeZip();
    await typeDob("2031-01-01");
    await act(async () => {
      q("#ln-dob")!.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(suggestLearnerGrade).not.toHaveBeenCalled();
    expect(cta().disabled).toBe(true);
    expect(view.container.textContent).toContain("can’t be in the future");
  });

  it("reuses the same idempotency key when retrying after a network error", async () => {
    createLearner
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "l-1" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Maya");
    await typeDob();
    await typeZip();
    await flush();
    await click(q('[data-testid="suggestion-confirm"]'));

    await click(cta());
    await click(cta());

    expect(createLearner).toHaveBeenCalledTimes(2);
    const [firstInput] = createLearner.mock.calls[0]!;
    const [secondInput] = createLearner.mock.calls[1]!;
    expect(firstInput).toEqual(secondInput);
    expect(firstInput.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
  });

  it("'not sure' narrows by age band but still needs an exact grade", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await typeName("Leo");
    await typeDob();
    await typeZip();
    await flush();
    await click(q('[data-testid="suggestion-change"]'));
    const toggle = q('button[aria-expanded="false"]');
    await click(toggle);
    expect(view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])')).toHaveLength(0);
    const band = Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent?.startsWith("6–8")) ?? null;
    await click(band);
    const chips = Array.from(view.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])'));
    expect(chips.map((c) => c.getAttribute("data-testid"))).toEqual(["exact-grade-6", "exact-grade-7", "exact-grade-8"]);
    expect(cta().disabled).toBe(true);
    await click(q('[data-testid="exact-grade-7"]'));
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        grade: "7",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
  });

  it("'unsure' about an IEP shows the short explainer", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await click(Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent === "Not sure") ?? null);
    expect(q('[data-testid="iep-unsure-explainer"]')?.textContent).toContain("504");
  });

  it.each(WEB_LOCALES)("renders with no missing copy in %s", async (locale) => {
    view = await renderWithIntl(<AddLearnerPage />, { locale, messages: await messagesFor(locale) });
    expect(view.intlErrors).toEqual([]);
  });
});
