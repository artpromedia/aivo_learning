// @vitest-environment jsdom
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { locales, localePath } from "@/i18n/config";
import { appHostUrl } from "@/lib/marketing-links";
import { createTranslator } from "next-intl";

const state = vi.hoisted(() => ({ enabled: false, locale: "en" }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => state.enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => state.locale,
  getTranslations: async (namespace: string) => {
    const messages = (await import(`../../../messages/${state.locale}.json`)).default;
    return createTranslator({ locale: state.locale, messages, namespace });
  },
}));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/image", () => ({ default: ({ priority: _, unoptimized: _u, ...rest }: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean; unoptimized?: boolean }) => <img {...rest} /> }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => <button data-language /> }));
vi.mock("@/components/marketing/ConsentBanner", () => ({
  ConsentBanner: () => <aside data-consent />,
  ReopenConsentButton: ({ label }: { label: string }) => <button data-preferences>{label}</button>,
}));
vi.mock("@/components/marketing/MarketingAnalyticsProvider", () => ({ MarketingAnalyticsProvider: () => <aside data-analytics /> }));
vi.mock("@/components/marketing/MarketingPageView", () => ({ MarketingPageView: () => <aside data-view /> }));
vi.mock("@/components/marketing/landing/CampaignCta", () => ({ CampaignCta: () => <a data-campaign /> }));
vi.mock("@/components/marketing/landing/CampaignHeader", () => ({ CampaignHeader: () => <header data-old-campaign /> }));

vi.mock("@/components/gate3/Shell", () => ({ default: ({ children }: React.PropsWithChildren) => <main data-old-shell>{children}</main> }));
vi.mock("@/components/gate3/Family", () => ({ default: () => <div data-old-content /> }));
import { SITE_URL } from "@/lib/seo";
import HomePage, { generateMetadata } from "@/app/(approved-marketing)/page";
import HomeLayout from "@/app/(approved-marketing)/layout";
import PublicLayout from "@/app/(marketing)/layout";
import CampaignLayout from "@/app/(campaign)/layout";

async function resolve(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) return React.Children.toArray(await Promise.all(node.map(resolve)));
  if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return node;
  if (typeof node.type === "function" && node.type.constructor.name === "AsyncFunction") {
    return resolve(await (node.type as React.FunctionComponent)(node.props));
  }
  return "children" in node.props ? React.cloneElement(node, {}, await resolve(node.props.children)) : node;
}

async function mount(ui: React.ReactNode) {
  return new DOMParser().parseFromString(renderToStaticMarkup(await resolve(ui)), "text/html");
}
const home = () => mount(HomeLayout({children: <HomePage />}));

describe("public-site page selection", () => {
  it("leaves the existing home, secondary and campaign paths intact with the switch off", async () => {
    state.enabled = false;
    state.locale = "en";
    expect((await home()).querySelector("[data-old-shell] [data-old-content]")).toBeTruthy();
    expect((await mount(PublicLayout({children: "text"}))).querySelector("[data-old-shell]")).toBeTruthy();
    expect((await mount(CampaignLayout({children: "text"}))).querySelector("[data-old-campaign]")).toBeTruthy();
  });

  it.each(locales)("serves one frame and a real lesson destination for %s", async (locale) => {
    state.enabled = true;
    state.locale = locale;
    const doc = await home();
    expect((await generateMetadata()).openGraph?.url).toBe(SITE_URL + localePath(locale, "/"));
    for (const selector of ["header","main#main","footer","h1","[data-analytics]","[data-consent]","[data-view]","[data-preferences]","[data-language]"]) {
      expect(doc.querySelectorAll(selector), selector).toHaveLength(1);
    }
    expect(doc.querySelector("[data-old-content]")).toBeNull();
    expect(doc.querySelector("header img")?.getAttribute("alt")).toBe("Aivo Learning");
    expect(doc.querySelector("header a")?.getAttribute("href")).toBe("#main");
    expect(doc.querySelector('a[href="' + appHostUrl("/signin") + '"]')).toBeTruthy();
    expect(doc.querySelector("main a")?.getAttribute("href")).toBe(localePath(locale, "/platform/tour#preview"));
    expect(doc.querySelector('main a[href="' + localePath(locale, "/tutors") + '"]')).toBeTruthy();
    expect(doc.querySelector("[data-public-site]")?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    const title = doc.querySelector("h1")?.textContent;
    expect(title).toBeTruthy();
    expect(title === "Try a lesson with your child.").toBe(locale === "en");
    expect(doc.body.textContent).not.toMatch(/14 tutors|16 subjects|marketing\.|undefined/i);
  });

  it("wraps secondary and campaign content once and preserves the campaign signup", async () => {
    state.enabled = true;
    state.locale = "ar";
    for (const Layout of [PublicLayout, CampaignLayout]) {
      const doc = await mount(Layout({children: <p>Body</p>}));
      expect(doc.querySelectorAll("[data-public-site] main#main p")).toHaveLength(1);
      expect(doc.querySelector("[data-consent]")).toBeTruthy();
      expect(!!doc.querySelector("[data-campaign]")).toBe(Layout === CampaignLayout);
    }
  });
});

it("keeps a single frame on locale-prefixed aliases with their own landmarks", async () => {
  state.locale = "es";
  state.enabled = true;
  const doc = await mount(HomeLayout({ children: <><header /><main id="main" /><footer /></> }));
  for (const selector of ["header", "main", "footer"]) expect(doc.querySelectorAll(selector)).toHaveLength(1);
});

it("retains the compact, localized campaign and its trust disclosure", async () => {
  state.locale = "en";
  state.enabled = true;
  const doc = await mount(CampaignLayout({ children: "Body" }));
  const footer = doc.querySelector('footer[role="contentinfo"]');
  const messages = (await import("../../../messages/en.json")).default.marketing.start.footer;
  expect(doc.querySelector('header[role="banner"] [data-campaign]')).toBeTruthy();
  expect(doc.querySelector('[data-language], [aria-label="Open menu"]')).toBeNull();
  expect(footer?.textContent).toContain(messages.scope);
  expect(footer?.textContent).toContain("© " + new Date().getFullYear() + " Aivo Learning");
  expect(footer?.textContent).not.toMatch(/COPPA|FERPA/);
  expect(footer?.querySelector('a[href="/trust"]')).toBeTruthy();
});
