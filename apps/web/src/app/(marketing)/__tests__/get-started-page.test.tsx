// @vitest-environment jsdom
/**
 * /families/get-started — the D01 §1 journey, rendered for real: the page
 * tree resolves its async server components to static HTML, the family-
 * pricing adapter is mocked at its module boundary, and the translator THROWS
 * on a missing key so an English fallback can never pass as copy.
 *   • the six steps render in the required order — account → add child →
 *     choose a plan → assessment → review profile → adapted learning;
 *   • the plan step shows the view model's plan names, display prices and the
 *     "no card" / trial chips, every figure bound from the VM (the fixture
 *     uses prices and a trial length no catalog string carries);
 *   • a degraded view model renders the plan copy plus the pricing link and
 *     no figure anywhere on the page;
 *   • the review step's three provenance labels sit on a synthetic-badged
 *     example, and no form input of any kind renders;
 *   • the continue CTA hands off to the app-host signup and, clicked in the
 *     rendered page, raises family_signup_started with the "get_started" label.
 * Plus the catalog contract, in EVERY locale: no retired "four steps / one
 * sitting" framing, no fixed-duration wording, no typed figure, a six-entry
 * `steps` array, and ICU parity with English.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import nodePath from "node:path";
import enMessages from "../../../../messages/en.json";
import { locales, defaultLocale } from "@/i18n/config";

const lookup = (key: string): unknown =>
  key.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
const translator = (ns: string) => {
  const t = (key: string, vals?: Record<string, unknown>) => {
    const raw = lookup(`${ns}.${key}`);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  };
  const rich = t as unknown as { raw: (k: string) => unknown; has: (k: string) => boolean };
  rich.raw = (key: string) => {
    const raw = lookup(`${ns}.${key}`);
    if (raw === undefined) throw new Error(`Missing i18n key: ${ns}.${key}`);
    return raw;
  };
  rich.has = (key: string) => lookup(`${ns}.${key}`) !== undefined;
  return t;
};
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: (ns: string) => translator(ns) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en", getTranslations: async (ns: string) => translator(ns) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn(), getConsent: vi.fn(() => null), setConsent: vi.fn() }));
vi.mock("@/lib/marketing/family-pricing", () => ({ getFamilyPricingViewModel: vi.fn() }));

import GetStartedPage from "../families/get-started/page";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import { track } from "@/lib/marketing/analytics";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { planDecision } from "@/lib/marketing/plan-decision";

/* ----------------------------------------------------------------- render */

/** Recursively resolve async server components so the tree can be printed or mounted. */
async function resolveAsync(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveAsync));
  if (!React.isValidElement(node)) return node;
  const el = node as React.ReactElement<Record<string, unknown>>;
  const type = el.type as unknown;
  if (typeof type === "function" && (type as { constructor: { name: string } }).constructor.name === "AsyncFunction") {
    const out = await (type as (p: Record<string, unknown>) => Promise<React.ReactNode>)(el.props);
    return resolveAsync(out);
  }
  if (el.props && "children" in el.props) {
    const children = await resolveAsync(el.props.children as React.ReactNode);
    // Positional children, not one array: static JSX children stay exempt from key validation.
    return React.cloneElement(el, undefined, ...positional(children));
  }
  return el;
}
/** Order-preserving positional children (nested static arrays flattened) for cloneElement / Fragment. */
const positional = (node: React.ReactNode): React.ReactNode[] => (Array.isArray(node) ? (node.flat(Infinity) as React.ReactNode[]) : [node]);
const fragmentOf = (node: React.ReactNode) => React.createElement(React.Fragment, null, ...positional(node));
const html = async (node: React.ReactNode) => renderToStaticMarkup(fragmentOf(await resolveAsync(node)));

/** Reader-visible text: JSON-LD stripped, tags collapsed. */
const visibleText = (out: string) => out.replace(/<script[^>]*>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
/** The markup from one anchor up to the next — keeps an assertion scoped to a single step. */
function between(out: string, from: string, to: string): string {
  const a = out.indexOf(from);
  expect(a, `missing ${from}`).toBeGreaterThan(-1);
  const b = out.indexOf(to, a + from.length);
  return out.slice(a, b === -1 ? undefined : b);
}

/* --------------------------------------------------------------- fixtures */

// Prices and a trial length that appear in NO catalog string: their presence
// in the output proves the figures are bound from the view model, not typed.
const plan = (over: Partial<FamilyPlanVM> & Pick<FamilyPlanVM, "id" | "name" | "amountCents">): FamilyPlanVM => ({
  annualAmountCents: null,
  displayPrice: over.amountCents === 0 ? "$0" : `$${(over.amountCents / 100).toFixed(2)}`,
  annualDisplayPrice: null,
  trialDays: over.amountCents === 0 ? 0 : 21,
  requiresCardForTrial: false,
  weeklyMinutes: over.amountCents === 0 ? 60 : null,
  coreSubjectCount: 2,
  includedTutorCount: over.id === "premium" ? 14 : 2,
  selectableSubjectLimit: over.id === "pro" ? 2 : 0,
  seats: { parent: 1, caregiver: over.amountCents === 0 ? 0 : 1, therapist: over.amountCents === 0 ? 0 : 1, teacher: over.amountCents === 0 ? 0 : 1 },
  selfServeCheckout: over.amountCents > 0,
  featured: over.id === "pro",
  signupHref: `https://app.aivolearning.com/signup?plan=${over.id}`,
  decision: planDecision(over.id, { annualAmountCents: null }),
  ...over,
});
const PLANS = [plan({ id: "free", name: "AIVO Free", amountCents: 0 }), plan({ id: "pro", name: "AIVO Pro", amountCents: 4321 }), plan({ id: "premium", name: "AIVO Premium", amountCents: 6543 })];
const base: FamilyPricingViewModel = {
  degraded: false,
  degradedReason: null,
  catalogVersion: "2026-08-15.1",
  plans: PLANS,
  annualAvailable: false,
  policy: null,
  policyState: "unavailable",
  focus: null,
  facts: { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 21, trialNeedsCard: false },
};
const cardRequired: FamilyPricingViewModel = { ...base, plans: PLANS.map((p) => (p.id === "pro" ? { ...p, requiresCardForTrial: true } : p)) };
const degraded: FamilyPricingViewModel = {
  ...base,
  degraded: true,
  degradedReason: "catalog_mismatch",
  plans: [],
  facts: { totalTutors: null, freeTutors: null, freeWeeklyMinutes: null, proSelectableSubjects: null, trialDays: null, trialNeedsCard: null },
};

const vmMock = vi.mocked(getFamilyPricingViewModel);
const trackMock = vi.mocked(track);
beforeEach(() => {
  vmMock.mockReset();
  trackMock.mockReset();
});

const catalog = enMessages.marketing.gtm.getStarted;
const STEP_ORDER = ["account", "child", "plan", "assessment", "review", "learn"];

/* ------------------------------------------------------------ the journey */

describe("/families/get-started journey (rendered)", () => {
  it("renders the six steps in the required order, driven by the catalog array", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<GetStartedPage />);
    const journey = between(out, 'id="get-started-journey"', 'data-testid="get-started-cta-row"');

    expect([...journey.matchAll(/data-step="([a-z]+)"/g)].map((m) => m[1])).toEqual(STEP_ORDER);
    const titles = catalog.steps.map((s) => s.title);
    expect(titles).toHaveLength(6);
    let cursor = 0;
    for (const title of titles) {
      const at = journey.indexOf(title, cursor);
      expect(at, `"${title}" missing or out of order`).toBeGreaterThan(-1);
      cursor = at + title.length;
    }
    // the step count is bound from the array, never typed into copy
    expect(journey).toContain("Step 1 of 6");
    expect(journey).toContain("Step 6 of 6");

    // breaks and resume are stated on the assessment step; the retired framing is gone
    expect(between(journey, 'data-step="assessment"', 'data-step="review"')).toMatch(/resume/i);
    expect(visibleText(out)).not.toMatch(/one sitting|four steps|first sitting/i);
  });

  it("plan step: catalog names, display prices and the no-card chips, all bound from the view model", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<GetStartedPage />);
    const plans = between(out, 'data-testid="get-started-plans"', 'data-step="assessment"');

    for (const p of base.plans) {
      const row = between(plans, `data-plan="${p.id}"`, "</li>");
      expect(row).toContain(p.name);
      expect(row).toContain(p.displayPrice);
    }
    expect(between(plans, 'data-plan="free"', "</li>")).toContain("Real $0, no card");
    expect(between(plans, 'data-plan="pro"', "</li>")).toContain("21-day free trial · no card");
    expect(between(plans, 'data-plan="premium"', "</li>")).toContain("21-day free trial · no card");
    expect(plans).not.toContain("card required");
    expect(plans).toContain('data-plan-catalog-version="2026-08-15.1"');
    expect(plans).toContain('href="/families/pricing"');
  });

  it("plan step: a paid plan whose trial needs a card gets the card-required wording and the converting note", async () => {
    vmMock.mockResolvedValue(cardRequired);
    const out = await html(<GetStartedPage />);
    expect(between(out, 'data-plan="pro"', "</li>")).toContain("21-day trial · card required");
    expect(between(out, 'data-plan="premium"', "</li>")).toContain("21-day free trial · no card");
    // The note states the terms the served catalog actually sells: a card
    // trial converts unless cancelled, so the "simply ends" wording is not used.
    expect(out).toContain(catalog.plan.noteCard);
    expect(out).not.toContain(catalog.plan.note);
  });

  it("plan step: no card trials anywhere → the simply-ends note; a paid plan without a trial gets no chip at all", async () => {
    vmMock.mockResolvedValue({ ...base, plans: PLANS.map((p) => (p.id === "pro" ? { ...p, trialDays: 0 } : p)) });
    const out = await html(<GetStartedPage />);
    expect(out).toContain(catalog.plan.note);
    expect(out).not.toContain(catalog.plan.noteCard);
    // Compare visible text, not markup (class names such as bg-card would match).
    const pro = between(out, 'data-plan="pro"', "</li>").replace(/^[^>]*>/, " ").replace(/<[^>]+>/g, " ");
    expect(pro).toContain("AIVO Pro");
    expect(pro).toContain("$43.21");
    expect(pro).not.toMatch(/-day|trial|card/i);
    expect(between(out, 'data-plan="premium"', "</li>")).toContain("21-day free trial · no card");
  });

  it("degraded view model: the plan copy and the pricing link, and no figure anywhere on the page", async () => {
    vmMock.mockResolvedValue(degraded);
    const out = await html(<GetStartedPage />);
    const step = between(out, 'data-step="plan"', 'data-step="assessment"');

    expect(step).toContain('data-testid="get-started-plans-degraded"');
    expect(step).toContain(catalog.plan.unavailable);
    expect(step).toContain('href="/families/pricing"');
    expect(out).not.toContain('data-testid="get-started-plans"');

    const visible = visibleText(out);
    expect(visible).not.toMatch(/\$\s?\d|\d\s?\$/);
    expect(visible).not.toMatch(/\d+\s?-?\s?(day|min)/i);
    for (const name of ["AIVO Pro", "AIVO Premium", "card required"]) expect(visible).not.toContain(name);
  });

  it("review step: the three provenance labels on a synthetic-badged example; no form input anywhere", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<GetStartedPage />);
    const example = between(out, 'data-testid="get-started-profile-example"', 'data-step="learn"');

    expect([...example.matchAll(/data-provenance="(\w+)"/g)].map((m) => m[1])).toEqual(["demonstrated", "reported", "notAssessed"]);
    for (const label of ["Demonstrated", "Reported by you", "Not yet assessed"]) expect(example).toContain(label);
    expect(example).toContain(enMessages.marketing.common.synthetic);
    const rows = catalog.steps[4].rows ?? [];
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(example).toContain(row);

    expect(out).not.toMatch(/<(input|textarea|select|form)\b/);
  });

  it("the continue CTA hands off to the app-host signup, beside the log-in link", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<GetStartedPage />);
    const row = between(out, 'data-testid="get-started-cta-row"', "</section>");

    expect(row).toContain('href="https://app.aivolearning.com/signup"');
    expect(row).toContain(catalog.continueCta);
    expect(row).toContain('href="https://app.aivolearning.com/signin"');
    expect(row).toContain(enMessages.marketing.cta.logIn);
  });
});

/* -------------------------------------------------------- instrumentation */

describe("/families/get-started instrumentation (mounted)", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;
  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it("mounting fires landing_page_viewed for the route; clicking continue fires family_signup_started from get_started", async () => {
    vmMock.mockResolvedValue(base);
    const tree = await resolveAsync(<GetStartedPage />);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root!.render(fragmentOf(tree)));

    expect(trackMock).toHaveBeenCalledWith({ name: "landing_page_viewed", route: "/families/get-started" });

    const row = container.querySelector('[data-testid="get-started-cta-row"]');
    const cta = row?.querySelector('a[href="https://app.aivolearning.com/signup"]');
    expect(cta?.textContent).toContain(catalog.continueCta);
    // jsdom does not navigate; cancel the default so the click stays observable.
    container.addEventListener("click", (e) => e.preventDefault());
    act(() => {
      cta!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(trackMock).toHaveBeenCalledWith({ name: "family_signup_started", from: "get_started" });
    expect(cta!.getAttribute("href")).toBe("https://app.aivolearning.com/signup"); // the event never rewrites the handoff
  });
});

/* ----------------------------------------------------------------- catalog */

describe("marketing.gtm.getStarted catalog (every locale)", () => {
  const NS = "marketing.gtm.getStarted";
  const dir = nodePath.join(process.cwd(), "messages");
  const read = (loc: string): unknown => JSON.parse(fs.readFileSync(nodePath.join(dir, `${loc}.json`), "utf8"));
  const get = (o: unknown, p: string): unknown =>
    p.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), o);
  function strings(o: unknown, prefix: string): [string, string][] {
    if (typeof o === "string") return [[prefix, o]];
    if (Array.isArray(o)) return o.flatMap((v, i) => strings(v, `${prefix}.${i}`));
    if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => strings(v, `${prefix}.${k}`));
    return [];
  }
  const icuTokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  /**
   * Retired framing per locale, taken from the strings this redesign replaced
   * ("Four steps, one sitting" and each catalog's rendering of it), plus the
   * locale's word for minutes — the assessment never states a duration.
   */
  const RETIRED: Record<string, string[]> = {
    en: ["four steps", "one sitting", "first sitting", "sitting", "minute"],
    es: ["cuatro pasos", "una sola vez", "sola sentada", "sentada", "minuto"],
    fr: ["quatre étapes", "une seule fois", "seule fois", "minute"],
    de: ["vier schritte", "einem durchgang", "durchgang", "minute"],
    pt: ["quatro passos", "uma só vez", "única vez", "minuto"],
    zh: ["四个步骤", "四步", "一次完成", "分钟"],
    ja: ["4つのステップ", "一度にまとめて", "一度で完了", "一度の取り組み", "分間"],
    ko: ["네 단계", "한 번에"],
    ar: ["أربع خطوات", "جلسة واحدة", "الخطوات الأربع", "دقيقة", "دقائق"],
    hi: ["चार चरण", "एक ही बैठक", "एक बैठक", "बैठक", "मिनट"],
  };
  const enStrings = new Map(strings(get(read(defaultLocale), NS), NS));

  for (const loc of locales) {
    it(`${loc}: no retired four-steps / one-sitting / fixed-duration framing, and no typed figure`, () => {
      const all = strings(get(read(loc), NS), NS);
      expect(all.length).toBeGreaterThan(0);
      const phrases = RETIRED[loc];
      expect(phrases, `no retired-phrase list for ${loc}`).toBeDefined();
      const retired = all.filter(([, v]) => phrases.some((p) => v.toLowerCase().includes(p.toLowerCase())));
      expect(retired, retired.map(([k, v]) => `${k}: ${v}`).join("\n")).toEqual([]);
      // Every figure on this page (price, trial days, step count) arrives as an
      // ICU value from the view model or the array — the catalog carries no digit.
      const figures = all.filter(([, v]) => /\d/.test(v));
      expect(figures, figures.map(([k, v]) => `${k}: ${v}`).join("\n")).toEqual([]);
    });

    it(`${loc}: steps is a six-entry array in journey order, with rows on the assessment, review and learn steps`, () => {
      const doc = read(loc);
      const steps = get(doc, `${NS}.steps`) as { title?: unknown; body?: unknown; rows?: unknown }[];
      expect(Array.isArray(steps) && steps.length === 6, `${loc}: steps must be an array of 6`).toBe(true);
      steps.forEach((step, i) => {
        expect(typeof step.title === "string" && step.title.trim().length > 0, `${loc}: steps[${i}].title`).toBe(true);
        expect(typeof step.body === "string" && step.body.trim().length > 0, `${loc}: steps[${i}].body`).toBe(true);
        if (i >= 3) expect(Array.isArray(step.rows) && step.rows.length === 3, `${loc}: steps[${i}].rows must be 3 strings`).toBe(true);
        else expect(step.rows, `${loc}: steps[${i}] carries rows`).toBeUndefined();
      });
      for (const k of ["example.demonstrated", "example.reported", "example.notAssessed", "plan.freeChip", "plan.trialNoCardChip", "plan.trialCardChip", "plan.unavailable", "continueCta", "hero.title", "close.title"]) {
        const v = get(doc, `${NS}.${k}`);
        expect(typeof v === "string" && v.trim().length > 0, `${loc}: ${k} missing`).toBe(true);
      }
    });

    if (loc !== defaultLocale) {
      it(`${loc}: complete, ICU-identical to English, and never an English fallback`, () => {
        const mine = strings(get(read(loc), NS), NS);
        expect(mine.map(([k]) => k).sort()).toEqual([...enStrings.keys()].sort());
        for (const [k, v] of mine) {
          const src = enStrings.get(k)!;
          expect(icuTokens(v), `${loc}: ICU drift at ${k}`).toEqual(icuTokens(src));
          expect(v, `${loc}: ${k} is identical to English`).not.toBe(src);
        }
      });
    }
  }
});
