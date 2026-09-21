// @vitest-environment jsdom
/**
 * ProductTour — the D02 walkthrough mounted for real (createRoot) with the
 * English catalog behind a STRICT translator and the analytics choke point
 * mocked:
 *   • seven keyboard-operable steps; the Free step binds its figures from
 *     props (none when degraded) and links to app-host Free signup + pricing;
 *   • the profile step renders the three provenance labels as distinct
 *     chips, and every learner-data step wears the real SyntheticBadge;
 *   • the lesson step renders the REAL learner ChoiceGrid; switching the
 *     support configuration changes the supports chips and the grid
 *     (reduced choices, large text);
 *   • "Show the answer" highlights exactly TOUR_REVEAL.choiceIndexes and
 *     dims the rest — nothing highlights before, and picking a choice marks
 *     nothing (no client-side grading, no key on the page);
 *   • analytics: product_tour_opened exactly once, tour_step_viewed with a
 *     number only, family_signup_started from the Free CTA.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../messages/en.json";

const lookup = (p: string): unknown =>
  p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
/** Strict: a missing key throws instead of falling back. */
const translator = (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
  const full = ns ? `${ns}.${key}` : key;
  const raw = lookup(full);
  if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
  return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
};
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: (ns?: string) => translator(ns) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en", getTranslations: async (ns?: string) => translator(ns) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn() }));

import { ProductTour, TOUR_STEPS, type ProductTourProps } from "../ProductTour";
import { SyntheticBadge } from "@/components/marketing/primitives/StatusChip";
import { buildTourFixture, TOUR_REVEAL } from "@/lib/marketing/tour-fixture";
import { track } from "@/lib/marketing/analytics";
import { appHostUrl } from "@/lib/marketing-links";

const SIGNUP = appHostUrl("/signup?plan=free");
const FREE = { name: "AIVO Free", price: "$0", tutors: 2, minutes: 60, trialDays: 14 };
const en = (key: string) => translator()(key);
const BADGE = en("marketing.common.synthetic");
const fixture = buildTourFixture((key) => en(`marketing.gtm.tour.walkthrough.data.${key}`));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.mocked(track).mockClear();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function mount(props: Partial<ProductTourProps> = {}) {
  // The badge is an async server component: resolve it the way the RSC layer does, then slot it in.
  const synthetic = await SyntheticBadge({});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<ProductTour freePlan={FREE} signupHref={SIGNUP} pricingHref="/families/pricing" synthetic={synthetic} {...props} />);
  });
}

const $ = <T extends Element = HTMLElement>(sel: string) => container!.querySelector(sel) as T | null;
const $$ = <T extends Element = HTMLElement>(sel: string) => [...container!.querySelectorAll(sel)] as T[];
const tabs = () => $$<HTMLButtonElement>('[role="tab"]');
const panel = () => $('[role="tabpanel"]')!;
const text = (el: Element | null = container) => (el?.textContent ?? "").replace(/\s+/g, " ");
const badges = (el: Element) => [...el.querySelectorAll("span")].filter((s) => s.textContent === BADGE);
const click = async (el: Element) => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
};
const key = async (el: Element, k: string) => {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  });
};
const goTo = async (step: (typeof TOUR_STEPS)[number]) => click(tabs()[TOUR_STEPS.indexOf(step)]);
const buttonByText = (label: string) => $$<HTMLButtonElement>("button").find((b) => (b.textContent ?? "").trim() === label)!;
const choiceButtons = () => $$<HTMLButtonElement>('[data-testid="tour-choice-step"] [role="group"] button');
const highlighted = (b: HTMLButtonElement) => b.className.includes("border-emerald-500");
const dimmed = (b: HTMLButtonElement) => b.className.includes("opacity-50");
const wrongMarked = (b: HTMLButtonElement) => b.className.includes("border-amber-400");

describe("ProductTour — steps, Free path and synthetic labelling", () => {
  it("renders the seven steps as a tablist; the Free step binds its figures from props and links to Free signup + family pricing", async () => {
    await mount();
    expect(tabs().length).toBe(TOUR_STEPS.length);
    expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
    expect(tabs().filter((t) => t.getAttribute("aria-selected") === "true").length).toBe(1);
    const free = panel();
    expect(free.querySelector('[data-testid="tour-step-free"]')).not.toBeNull();
    expect(text(free)).toContain(en("marketing.gtm.tour.walkthrough.steps.free.title"));
    expect(text(free)).toContain("AIVO Free: $0 per learner, per month");
    expect(text(free)).toContain("2 tutors · 60 minutes of instruction a week");
    expect(text(free)).toContain("Paid trials are 14 days and do not auto-convert.");
    expect(free.querySelector(`a[href="${SIGNUP}"]`)?.textContent).toBe(en("marketing.gtm.tour.walkthrough.steps.free.cta"));
    expect(free.querySelector('a[href="/families/pricing"]')?.textContent).toContain(en("marketing.cta.seeFamilyPricing"));
    // The learner strip shows learner-like data, so it wears the real badge.
    expect(badges($('[data-testid="tour-learner"]')!).length).toBe(1);
    expect(text()).toContain(en("marketing.gtm.tour.walkthrough.disclaimer"));
  });

  it("degraded pricing: copy and the safe Free CTA only — no figure at all", async () => {
    await mount({ freePlan: null });
    const free = panel();
    expect(text(free)).toContain(en("marketing.gtm.tour.walkthrough.steps.free.degraded"));
    expect(text(free)).not.toMatch(/\$|\b60\b|\b14\b/);
    expect(free.querySelector(`a[href="${SIGNUP}"]`)).not.toBeNull();
  });

  it("the profile step renders the three provenance labels as distinct chips, badged as synthetic", async () => {
    await mount();
    await goTo("profile");
    expect(tabs()[TOUR_STEPS.indexOf("profile")].getAttribute("aria-selected")).toBe("true");
    const p = panel();
    const chips = [...p.querySelectorAll("li span")].map((s) => s.textContent);
    for (const state of ["observed", "adult_reported", "not_assessed"]) {
      expect(chips.filter((c) => c === en(`marketing.gtm.tour.walkthrough.provenance.${state}`)).length, state).toBe(1);
    }
    for (const row of fixture.profile) expect(text(p)).toContain(row.text);
    expect(badges(p).length).toBe(1);
  });

  it("every step that shows learner-like data wears the badge; the generic steps do not", async () => {
    await mount();
    const expected: Record<(typeof TOUR_STEPS)[number], number> = { free: 0, inputs: 0, profile: 1, reason: 1, lesson: 1, summary: 1, next: 0 };
    for (const step of TOUR_STEPS) {
      await goTo(step);
      expect(badges(panel()).length, step).toBe(expected[step]);
    }
    // The reason step shows the profile-derived rationale; the summary keeps supported work labelled as supported.
    await goTo("reason");
    expect(text(panel())).toContain(fixture.reason);
    await goTo("summary");
    for (const outcome of ["independent", "supported", "not_assessed"]) {
      expect(text(panel())).toContain(en(`marketing.gtm.tour.walkthrough.outcome.${outcome}`));
    }
    await goTo("next");
    expect(panel().querySelector('[data-testid="tour-syllabus"]')?.textContent).toContain("syllabus and weekly-plan uploads");
    expect(panel().querySelector(`a[href="${SIGNUP}"]`)).not.toBeNull();
  });
});

describe("ProductTour — the adapted lesson through the real ChoiceGrid", () => {
  it("switching the support configuration changes the supports chips and how the grid renders", async () => {
    await mount();
    await goTo("lesson");
    const chips = () => $$('[data-testid="tour-supports"] li').map((li) => li.textContent);
    expect(chips()).toEqual(fixture.renderProfiles.focus.supports);
    expect(choiceButtons().length).toBe(fixture.lesson.steps[fixture.demoStepIndex].choices!.length);
    expect(choiceButtons().every((b) => b.className.includes("min-h-[56px]"))).toBe(true);
    expect(text(panel())).toContain(fixture.renderProfiles.focus.brainLine);

    const aac = buttonByText(en("marketing.gtm.tour.walkthrough.configs.aac"));
    expect(aac.getAttribute("aria-pressed")).toBe("false");
    await click(aac);
    expect(aac.getAttribute("aria-pressed")).toBe("true");
    expect(chips()).toEqual(fixture.renderProfiles.aac.supports);
    expect(chips()).not.toEqual(fixture.renderProfiles.focus.supports);
    // reducedChoices → the 2-item field; largeText → the bigger tiles.
    expect(choiceButtons().length).toBe(fixture.lesson.steps[fixture.demoStepIndex].reduced!.length);
    expect(choiceButtons().every((b) => b.className.includes("min-h-[64px]"))).toBe(true);
    expect(text(panel())).toContain(fixture.renderProfiles.aac.brainLine);
  });

  it("'Show the answer' highlights exactly TOUR_REVEAL.choiceIndexes and dims the rest — nothing before, and a pick marks nothing", async () => {
    await mount();
    await goTo("lesson");
    let buttons = choiceButtons();
    expect(buttons.some(highlighted)).toBe(false);
    expect(buttons.some(dimmed)).toBe(false);

    // Picking a choice is not graded here: no key on the page, so no mark either way.
    await click(buttons[0]);
    buttons = choiceButtons();
    expect(buttons.some(highlighted)).toBe(false);
    expect(buttons.some(wrongMarked)).toBe(false);
    expect(buttons.some(dimmed)).toBe(false);
    expect(text($('[role="status"]'))).toContain("checks that on the server");

    await click(buttonByText(en("marketing.gtm.tour.walkthrough.steps.lesson.reveal")));
    buttons = choiceButtons();
    const revealed = new Set(TOUR_REVEAL.choiceIndexes);
    expect(buttons.map(highlighted)).toEqual(buttons.map((_, i) => revealed.has(i)));
    expect(buttons.map(dimmed)).toEqual(buttons.map((_, i) => !revealed.has(i)));
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(buttons[TOUR_REVEAL.choiceIndexes![0]].textContent).toContain(en("learner.lesson.a11y.choiceCorrect"));

    await click(buttonByText(en("marketing.gtm.tour.walkthrough.steps.lesson.reset")));
    buttons = choiceButtons();
    expect(buttons.some(highlighted)).toBe(false);
    expect(buttons.some(dimmed)).toBe(false);
    expect(buttons.every((b) => !b.disabled)).toBe(true);
  });
});

describe("ProductTour — keyboard navigation and analytics", () => {
  it("arrow keys, Home and End move the selection and focus; Prev/Next buttons step the panel", async () => {
    await mount();
    await key(tabs()[0], "ArrowRight");
    expect(tabs()[1].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tabs()[1]);
    await key(tabs()[1], "End");
    expect(tabs()[TOUR_STEPS.length - 1].getAttribute("aria-selected")).toBe("true");
    await key(tabs()[TOUR_STEPS.length - 1], "ArrowRight"); // wraps
    expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
    await key(tabs()[0], "ArrowLeft"); // wraps back
    expect(tabs()[TOUR_STEPS.length - 1].getAttribute("aria-selected")).toBe("true");
    await key(tabs()[TOUR_STEPS.length - 1], "Home");
    expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
    expect(panel().getAttribute("aria-labelledby")).toBe(tabs()[0].id);

    const next = buttonByText(en("marketing.gtm.tour.walkthrough.next"));
    const prev = buttonByText(en("marketing.gtm.tour.walkthrough.prev"));
    expect(prev.disabled).toBe(true);
    await click(next);
    expect(tabs()[1].getAttribute("aria-selected")).toBe("true");
    expect(panel().getAttribute("aria-labelledby")).toBe(tabs()[1].id);
    expect(document.activeElement).toBe(panel());
    expect(text(panel())).toContain("Step 2 of 7");
  });

  it("tracks product_tour_opened once and tour_step_viewed with a number only; the Free CTA fires family_signup_started", async () => {
    await mount();
    const calls = () => vi.mocked(track).mock.calls.map(([e]) => e);
    expect(calls().filter((e) => e.name === "product_tour_opened")).toEqual([{ name: "product_tour_opened" }]);
    expect(calls().filter((e) => e.name === "tour_step_viewed")).toEqual([{ name: "tour_step_viewed", step: 1 }]);

    await goTo("profile");
    await goTo("lesson");
    await goTo("profile");
    expect(calls().filter((e) => e.name === "product_tour_opened").length).toBe(1);
    const steps = calls().filter((e) => e.name === "tour_step_viewed");
    expect(steps).toEqual([
      { name: "tour_step_viewed", step: 1 },
      { name: "tour_step_viewed", step: 3 },
      { name: "tour_step_viewed", step: 5 },
      { name: "tour_step_viewed", step: 3 },
    ]);
    for (const e of steps) {
      expect(Object.keys(e).sort()).toEqual(["name", "step"]);
      expect(typeof (e as { step: unknown }).step).toBe("number");
    }

    await goTo("free");
    await click(panel().querySelector(`a[href="${SIGNUP}"]`)!);
    expect(calls()).toContainEqual({ name: "family_signup_started", from: "product_tour_free" });
    // Nothing learner-shaped ever rides along.
    for (const e of calls()) expect(JSON.stringify(e)).not.toMatch(/learner|child|answer|email|profile|name":"Mia/i);
  });
});
