// @vitest-environment jsdom
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import en from "../../../../messages/en.json";

const lookup = (path: string): unknown =>
  path.split(".").reduce<unknown>((cur, k) => (cur && typeof cur === "object" ? (cur as Record<string, unknown>)[k] : undefined), en);

const translator = (ns: string) => {
  const t = (key: string, values?: Record<string, unknown>): string => {
    const v = lookup(`${ns}.${key}`);
    return typeof v === "string"
      ? v.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? `{${name}}`))
      : `${ns}.${key}`;
  };
  t.raw = (key: string) => lookup(`${ns}.${key}`);
  return t;
};

vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: (ns: string) => translator(ns) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en", getTranslations: async (ns: string) => translator(ns) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn(), getConsent: vi.fn(() => null), setConsent: vi.fn() }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));

import HomePage from "../../(approved-marketing)/page";
import HowItWorksPage from "../../(approved-marketing)/how-it-works/page";
import FamilyExperiencesPage from "../../(approved-marketing)/family-experiences/page";
import PricingPage from "../../(approved-marketing)/pricing/page";
import EducatorsPage from "../../(approved-marketing)/educators/page";
import { appHostUrl } from "@/lib/marketing-links";

// These tests describe the page with its switch off. Pin it, so a run with
// the switches on (switch-on.yml) tests the same screen; the switch-on
// screen has its own tests.
beforeEach(() => {
  vi.stubEnv("AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE", "false");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

async function resolveAsync(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveAsync));
  if (!React.isValidElement(node)) return node;
  const el = node as React.ReactElement<Record<string, unknown>>;
  const type = el.type as unknown;
  if (typeof type === "function" && (type as { constructor: { name: string } }).constructor.name === "AsyncFunction") {
    const out = await (type as (p: Record<string, unknown>) => Promise<React.ReactNode>)(el.props);
    return resolveAsync(out);
  }
  const props: Record<string, unknown> = {};
  if ("children" in el.props) props.children = await resolveAsync(el.props.children as React.ReactNode);
  if ("pricingContent" in el.props) props.pricingContent = await resolveAsync(el.props.pricingContent as React.ReactNode);
  return React.cloneElement(el, props);
}

const renderDoc = async (node: React.ReactNode) => {
  const markup = renderToStaticMarkup(<>{await resolveAsync(node)}</>);
  return new DOMParser().parseFromString(markup, "text/html");
};

describe("approved family marketing integration (five production pages)", () => {
  it("renders the approved homepage with exactly one header, main, footer, and h1", async () => {
    const doc = await renderDoc(<HomePage />);
    expect(doc.querySelectorAll("header").length).toBe(1);
    expect(doc.querySelectorAll("main#main").length).toBe(1);
    expect(doc.querySelectorAll("footer").length).toBe(1);
    const h1s = doc.querySelectorAll("h1");
    expect(h1s.length).toBe(1);
    expect(h1s[0]?.textContent).toBe("Learning that starts with your child.");
    // The interactive entry on the home page is the guided lesson launcher.
    expect([...doc.querySelectorAll("main button")].some((b) => /Try a guided math lesson/i.test(b.textContent ?? ""))).toBe(true);
  });

  it("resolves all approved marketing links to verified production routes", async () => {
    const doc = await renderDoc(<HomePage />);
    const hrefs = [...doc.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/how-it-works");
    expect(hrefs).toContain("/family-experiences");
    expect(hrefs).toContain("/pricing");
    expect(hrefs).toContain("/educators");
    expect(hrefs).toContain("/trust");
    expect(hrefs).toContain("/institutions/discovery");
    expect(hrefs).toContain(appHostUrl("/signin"));
    expect(hrefs).toContain(appHostUrl("/signup"));
    for (const h of hrefs) {
      expect(h, `unresolved .html link: ${h}`).not.toMatch(/\.html($|#)/);
    }
  });

  it("renders all five approved pages with approved photography, fraction models, pilot cases, and prices", async () => {
    const how = await renderDoc(<HowItWorksPage />);
    expect(how.querySelectorAll(".fraction-card").length).toBeGreaterThanOrEqual(3);

    const fam = await renderDoc(await FamilyExperiencesPage());
    expect(fam.querySelector("#pilot-averages")).not.toBeNull();

    const pricing = await renderDoc(<PricingPage />);
    const pricingText = pricing.body.textContent ?? "";
    expect(pricingText).toContain("$0");
    expect(pricingText).toContain("$119");
    expect(pricingText).toContain("$149.99");
    expect(pricingText).toContain("Homework Helper is limited to eligible accounts");
    expect(pricingText).toContain("eligible accounts with guardian consent can type a homework question");
    expect(pricingText).toContain("Photo and PDF reading is unavailable");
    expect(pricingText).not.toContain("Unlimited AI Homework Helper");

    const edu = await renderDoc(await EducatorsPage());
    expect(edu.querySelector("h1")?.textContent).toContain("See how a learner");
  });
});
