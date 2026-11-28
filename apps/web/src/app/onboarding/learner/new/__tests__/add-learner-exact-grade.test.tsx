// @vitest-environment jsdom
/**
 * Add learner: date of birth (three labelled fields in the locale's order),
 * the server's grade suggestion with Confirm / Change, near-cutoff choices, a
 * gentle note for a far choice, and the exact grade + DOB travelling with the
 * create. Never a band.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const createLearner = vi.fn();
const resolveAffiliation = vi.fn();
const suggestLearnerGrade = vi.fn();
const updateLearner = vi.fn();
vi.mock("@/lib/api", () => ({
  createLearner: (...a: unknown[]) => createLearner(...a),
  suggestLearnerGrade: (...a: unknown[]) => suggestLearnerGrade(...a),
  updateLearner: (...a: unknown[]) => updateLearner(...a),
  mintOperationKey: (prefix = "op") => `${prefix}.test-operation-key-00000001`,
  resolveAffiliation: (...a: unknown[]) => resolveAffiliation(...a),
  getAffiliation: vi.fn(),
  confirmAffiliation: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import AddLearnerPage from "../page";
import { LEARNER_NAME_MAX_LENGTH } from "@/lib/onboarding/learner-name";

const suggestion = (over: Record<string, unknown> = {}) => ({
  status: "success",
  data: {
    suggestedGrade: "2",
    alternatives: [],
    confidence: "cutoff_rule",
    ageYears: 8,
    ageBand: "prek2",
    schoolYear: "2026-27",
    ruleVersion: "grade-placement/1",
    cutoff: { jurisdiction: "US-CA", date: "2026-09-01", source: null, reviewBy: null, districtMayVary: false },
    ...over,
  },
});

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
const pickMonth = async (month: string) => {
  const select = q("#ln-dob-month") as HTMLSelectElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(select, month);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};
const settle = () => act(async () => new Promise((r) => setTimeout(r, 300)));
const typeDob = async (day: string, month: string, year: string) => {
  await typeInto("#ln-dob-day", day);
  await pickMonth(month);
  await typeInto("#ln-dob-year", year);
  await settle();
};
const fillBasics = async (name = "Maya") => {
  await typeInto("#ln-name", name);
  await typeInto("#ln-zip", "94110");
};
const cta = () =>
  Array.from(view!.container.querySelectorAll("button")).find((b) => /Add learner/i.test(b.textContent ?? "")) as HTMLButtonElement;
const chips = () =>
  Array.from(view!.container.querySelectorAll('[data-testid^="exact-grade-"]:not([data-testid="exact-grade-grid"])'));

beforeEach(() => {
  // The page keeps an uncertain save in the tab's storage; no test inherits one.
  window.sessionStorage.clear();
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

describe("add learner — first name", () => {
  it("the field stops at the longest name that can be saved", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    expect((q("#ln-name") as HTMLInputElement).maxLength).toBe(LEARNER_NAME_MAX_LENGTH);
    expect(LEARNER_NAME_MAX_LENGTH).toBe(255);
  });
});

describe("add learner — date of birth and grade suggestion", () => {
  it("asks day, month name and year in the locale's order, before any grade list", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    const ids = Array.from(view.container.querySelectorAll("fieldset [id^='ln-dob-']")).map((e) => e.id);
    expect(ids.filter((i) => /day|month|year/.test(i))).toEqual(["ln-dob-month", "ln-dob-day", "ln-dob-year"]);
    expect(q('label[for="ln-dob-day"]')?.textContent).toBe("Day");
    expect((q("#ln-dob-month") as HTMLSelectElement).options[1]!.textContent).toBe("January");
    expect(chips()).toHaveLength(0);
    expect(q('[data-testid="grade-after-dob"]')).not.toBeNull();
    expect(view.intlErrors).toEqual([]);
  });

  it("uses day–month–year in French", async () => {
    view = await renderWithIntl(<AddLearnerPage />, { locale: "fr", messages: await messagesFor("fr") });
    const ids = Array.from(view.container.querySelectorAll("fieldset input, fieldset select")).map((e) => e.id);
    expect(ids).toEqual(["ln-dob-day", "ln-dob-month", "ln-dob-year"]);
  });

  it("confirms the suggested grade and sends the DOB, exact grade and IEP answer", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("4", "6", "2018");
    expect(suggestLearnerGrade).toHaveBeenCalledWith({ dateOfBirth: "2018-06-04", zipCode: "94110" });
    expect(q('[data-testid="grade-suggestion"]')?.textContent).toContain("Maya is likely in Grade 2 this school year (2026-27).");
    expect(cta().disabled).toBe(true);
    await click(q('[data-testid="grade-confirm"]'));
    expect(q('[data-testid="grade-confirm"]')?.getAttribute("aria-pressed")).toBe("true");
    await click(Array.from(view.container.querySelectorAll("button")).find((b) => b.textContent === "Yes") ?? null);
    expect(cta().disabled).toBe(false);
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: "Maya",
        dateOfBirth: "2018-06-04",
        grade: "2",
        iep: "yes",
        zipCode: "94110",
        country: "US",
        idempotencyKey: expect.stringMatching(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/),
      }),
    );
  });

  it("offers sign-in to the matched child before an explicitly separate enrollment", async () => {
    createLearner.mockResolvedValueOnce({ status:"error", error:{code:"DUPLICATE_LEARNER", details:{existingLearnerId:"old-child"}} });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("4", "6", "2018");
    await click(q('[data-testid="grade-confirm"]'));
    await click(cta());
    expect(q('a[href="/onboarding/pin-gate?learnerId=old-child"]')).not.toBeNull();
    expect(createLearner.mock.calls[0]![0]).not.toHaveProperty("allowDuplicate");
    await click(Array.from(view.container.querySelectorAll("button")).find(b => b.textContent?.includes("Create a separate profile")) ?? null);
    expect(createLearner.mock.calls[1]![0]).toMatchObject({ firstName:"Maya", allowDuplicate:true });
    expect(view.intlErrors).toEqual([]);
  });

  it("Change opens all 14 exact grades; a far choice gets a gentle note and still submits", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("4", "6", "2018");
    await click(q('[data-testid="grade-change"]'));
    expect(chips()).toHaveLength(14);
    expect(q('[data-testid="exact-grade-K"]')?.getAttribute("aria-label")).toBe("Kindergarten");
    await click(q('[data-testid="exact-grade-3"]'));
    expect(q('[data-testid="grade-far-note"]')).toBeNull();
    await click(q('[data-testid="exact-grade-7"]'));
    expect(q('[data-testid="grade-far-note"]')?.textContent).toContain("Many children");
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(expect.objectContaining({ grade: "7", dateOfBirth: "2018-06-04" }));
  });

  it("offers both grades near the cutoff and notes a district that may differ", async () => {
    suggestLearnerGrade.mockResolvedValue(
      suggestion({
        suggestedGrade: "1",
        alternatives: ["K"],
        confidence: "near_cutoff",
        cutoff: { jurisdiction: "US-TX", date: "2026-09-01", source: null, reviewBy: null, districtMayVary: true },
      }),
    );
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics("Leo");
    await typeDob("28", "8", "2020");
    expect(q('[data-testid="grade-suggestion"]')?.textContent).toContain("close to the school-entry date");
    expect(q('[data-testid="grade-check-note"]')).not.toBeNull();
    expect(q('[data-testid="suggested-grade-1"]')).not.toBeNull();
    await click(q('[data-testid="suggested-grade-K"]'));
    await click(cta());
    expect(createLearner).toHaveBeenCalledWith(expect.objectContaining({ grade: "K", dateOfBirth: "2020-08-28" }));
  });

  it("rejects a date that does not exist without asking for a suggestion", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("31", "2", "2018");
    expect(view.container.textContent).toContain("Check the date. It should be a real day in the past.");
    // The message names its kind by id, so a browser journey asserts the
    // reason without matching copy.
    expect(q("#ln-dob-error")?.getAttribute("data-reason")).toBe("invalid");
    expect(q("#ln-dob-day")?.getAttribute("aria-invalid")).toBe("true");
    expect(suggestLearnerGrade).not.toHaveBeenCalled();
    expect(cta().disabled).toBe(true);
  });

  it("falls back to the full grade list when the suggestion is unavailable", async () => {
    suggestLearnerGrade.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("4", "6", "2018");
    expect(chips()).toHaveLength(14);
    await click(q('[data-testid="exact-grade-2"]'));
    expect(cta().disabled).toBe(false);
  });

  it("shows the server's date-of-birth refusal on the date fields", async () => {
    createLearner.mockResolvedValue({
      status: "error",
      error: { code: "INVALID_DATE_OF_BIRTH", message: "bad", detail: "too_old" },
    });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("4", "6", "2018");
    await click(q('[data-testid="grade-confirm"]'));
    await click(cta());
    expect(q("#ln-dob-error")?.textContent).toBe("Aivo supports learners up to age 22.");
    expect(q("#ln-dob-error")?.getAttribute("data-reason")).toBe("too_old");
    expect(q("#ln-dob-day")?.getAttribute("aria-invalid")).toBe("true");
    expect(q("#ln-dob-year")?.getAttribute("aria-invalid")).toBe("true");
    expect(cta().disabled).toBe(true);
  });

  it("reuses the same idempotency key when retrying after a network error", async () => {
    createLearner
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "l-1" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("4", "6", "2018");
    await click(q('[data-testid="grade-confirm"]'));

    await click(cta());
    await click(cta());

    expect(createLearner).toHaveBeenCalledTimes(2);
    const [firstInput] = createLearner.mock.calls[0]!;
    const [secondInput] = createLearner.mock.calls[1]!;
    expect(firstInput).toEqual(secondInput);
    expect(firstInput.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
  });

  it("tells the parent when a correction after an uncertain save could not be written", async () => {
    createLearner
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "offline" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "l-1", firstName: "Ada" } });
    updateLearner.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "down" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillBasics();
    await typeDob("4", "6", "2018");
    await click(q('[data-testid="grade-confirm"]'));
    await click(cta());

    const nameInput = q("#ln-name") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(nameInput, "Kofi");
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(cta());

    expect(updateLearner).toHaveBeenCalledWith("l-1", { name: "Kofi" });
    expect(view.container.querySelector("h1")?.textContent).toContain("Ada is added");
    const notice = q('[data-testid="corrections-not-applied"]');
    expect(notice?.textContent).toContain("latest changes weren’t saved");
    expect(notice?.querySelector("a")?.getAttribute("href")).toBe("/parent/learners/l-1/edit");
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

/**
 * identity-svc commits the learner, the answer is lost (the BFF's retryable
 * 503), and the parent reloads the page. The operation key used to live only
 * in the page's memory, so the save after the reload carried a new key and
 * created the same child a second time.
 */
describe("add learner — a lost answer and a reload", () => {
  const lost = { status: "error", error: { code: "IDENTITY_UNAVAILABLE", message: "unknown outcome", retryable: true } };
  const storedRecord = () => window.sessionStorage.getItem("aivo.onboarding.pending-learner-create");
  const fillChild = async (name: string, year = "2018") => {
    await fillBasics(name);
    await typeDob("4", "6", year);
    await click(q('[data-testid="grade-confirm"]'));
  };
  /** A reload: the page's memory is gone, the tab's storage is not. */
  const reload = async () => {
    view?.unmount();
    view = await renderWithIntl(<AddLearnerPage />);
  };
  const keyOfCall = (n: number) => (createLearner.mock.calls[n]![0] as { idempotencyKey: string }).idempotencyKey;
  const bodyOfCall = (n: number) => {
    const { idempotencyKey: _key, ...body } = createLearner.mock.calls[n]![0] as Record<string, unknown>;
    return body;
  };

  it("the same child saved again after a reload carries the same operation key and body", async () => {
    createLearner.mockResolvedValueOnce(lost).mockResolvedValueOnce({ status: "success", data: { id: "l-1" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillChild("Maya");
    await click(cta());
    expect(createLearner).toHaveBeenCalledTimes(1);
    expect(storedRecord()).not.toBeNull();

    await reload();
    expect((q("#ln-name") as HTMLInputElement).value).toBe("");
    await fillChild("Maya");
    await click(cta());

    expect(createLearner).toHaveBeenCalledTimes(2);
    expect(keyOfCall(1)).toBe(keyOfCall(0));
    expect(bodyOfCall(1)).toEqual(bodyOfCall(0));
    expect(view.container.querySelector("h1")?.textContent).toContain("Maya is added");
    // Confirmed: nothing is kept for a later, different save.
    expect(storedRecord()).toBeNull();
  });

  it("a different child typed after the reload is a new save with a new key", async () => {
    createLearner.mockResolvedValueOnce(lost).mockResolvedValueOnce({ status: "success", data: { id: "l-2" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillChild("Maya");
    await click(cta());

    await reload();
    await fillChild("Noah");
    await click(cta());

    expect(createLearner).toHaveBeenCalledTimes(2);
    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
    expect(bodyOfCall(1)).toMatchObject({ firstName: "Noah" });
    expect(storedRecord()).toBeNull();
  });

  it("a twin with the same date of birth is a new save with a new key", async () => {
    createLearner.mockResolvedValueOnce(lost).mockResolvedValueOnce(lost);
    view = await renderWithIntl(<AddLearnerPage />);
    await fillChild("Maya");
    await click(cta());

    await reload();
    await fillChild("Mara");
    await click(cta());

    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
    expect(bodyOfCall(1)).toMatchObject({ firstName: "Mara", dateOfBirth: "2018-06-04" });
    // The twin's own unknown outcome is what is pending now.
    expect(JSON.parse(storedRecord()!)).toMatchObject({ key: keyOfCall(1), body: { firstName: "Mara" } });
  });

  it("leaving the form abandons the draft: the key is not kept for a later save", async () => {
    createLearner.mockResolvedValueOnce(lost).mockResolvedValueOnce({ status: "success", data: { id: "l-3" } });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillChild("Maya");
    await click(cta());
    expect(storedRecord()).not.toBeNull();

    await click(Array.from(view.container.querySelectorAll("a")).find((a) => a.textContent === "Maybe later") ?? null);
    expect(storedRecord()).toBeNull();

    await reload();
    await fillChild("Maya");
    await click(cta());
    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
  });

  it("a save that was confirmed leaves nothing behind", async () => {
    view = await renderWithIntl(<AddLearnerPage />);
    await fillChild("Maya");
    await click(cta());
    expect(createLearner).toHaveBeenCalledTimes(1);
    expect(storedRecord()).toBeNull();
  });

  it("a save refused for certain leaves nothing behind", async () => {
    createLearner.mockResolvedValueOnce({ status: "error", error: { code: "LEARNER_LIMIT", message: "limit", retryable: false } });
    view = await renderWithIntl(<AddLearnerPage />);
    await fillChild("Maya");
    await click(cta());
    expect(storedRecord()).toBeNull();
  });
});
