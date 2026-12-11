// @vitest-environment jsdom
/**
 * /institutions/discovery and /partners/enquiry — the D01 §1 intake at the
 * decision point (M05), rendered for real: async server components resolve to
 * static HTML with the translator throwing on any missing key, and the api
 * boundary mocked.
 *   • the intake form mounts INSIDE #intake on both pages, beside the
 *     "come prepared" substance and the standing honesty lines;
 *   • the primary CTA in the hero (and the close band) targets #intake on-page
 *     instead of looping to the page's own URL;
 *   • no mailto is the primary action — none renders at all until the
 *     pipeline is unavailable;
 *   • mounted, the island hydrates inside #intake and its first focus raises
 *     institutional_form_started on the discovery page only.
 * Plus the catalog contract in every locale: both intake namespaces carry the
 * full key set with ICU parity, and no typed figure.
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
// English renders the redesigned Institutions surface; every other locale keeps
// the catalog-driven page. The translator reads the English catalog either
// way, so "fr" here selects the catalog-driven LAYOUT, not French copy.
const active = vi.hoisted(() => ({ locale: "fr" }));
vi.mock("next-intl/server", () => ({ getLocale: async () => active.locale, getTranslations: async (ns: string) => translator(ns) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn(), getConsent: vi.fn(() => null), setConsent: vi.fn() }));
vi.mock("@/lib/api", () => ({ submitEnquiry: vi.fn() }));

import DiscoveryPage from "../institutions/discovery/page";
import PartnerEnquiryPage from "../partners/enquiry/page";
import { track } from "@/lib/marketing/analytics";

/* ----------------------------------------------------------------- render */

/** Recursively resolve async server components so the tree can be printed or mounted.
 *  The page default exports are sync and hook-free, so tests call them directly. */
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
    return React.cloneElement(el, undefined, ...positional(children));
  }
  return el;
}
const positional = (node: React.ReactNode): React.ReactNode[] => (Array.isArray(node) ? (node.flat(Infinity) as React.ReactNode[]) : [node]);
const fragmentOf = (node: React.ReactNode) => React.createElement(React.Fragment, null, ...positional(node));
const html = async (node: React.ReactNode) => renderToStaticMarkup(fragmentOf(await resolveAsync(node)));

const visibleText = (out: string) => out.replace(/<script[^>]*>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
function between(out: string, from: string, to: string): string {
  const a = out.indexOf(from);
  expect(a, `missing ${from}`).toBeGreaterThan(-1);
  const b = out.indexOf(to, a + from.length);
  return out.slice(a, b === -1 ? undefined : b);
}
/** The whole #intake section (the band closes before the first structured section). */
const intakeBand = (out: string) => between(out, 'id="intake"', "</section>");
const hero = (out: string) => out.slice(0, out.indexOf('id="intake"'));

const trackMock = vi.mocked(track);
beforeEach(() => {
  trackMock.mockReset();
  active.locale = "fr";
});

const cta = enMessages.marketing.cta;
const discovery = enMessages.marketing.gtm.discovery;
const enquiry = enMessages.marketing.gtm.enquiry;

/* --------------------------------------------------------------- rendered */

describe("/institutions/discovery (rendered)", () => {
  it("mounts the discovery intake inside #intake beside the come-prepared steps and the honesty lines", async () => {
    const out = await html(await DiscoveryPage());
    const band = intakeBand(out);
    expect(band).toContain('data-testid="intake-form"');
    expect(band).toContain('data-kind="discovery"');
    expect(band).toMatch(/<form\b/);
    expect(band).toContain('id="intake-name"');
    expect(band).toContain('id="intake-email"');
    expect(band).toContain('id="intake-organization"');
    expect(band).toContain('id="intake-role"');
    expect(band).toContain(discovery.intake.eyebrow);
    expect(band).toContain(discovery.intake.title);
    expect(band).toContain(discovery.intake.submit);
    for (const step of [discovery.step1, discovery.step2]) {
      expect(band).toContain(step.title);
      for (const field of step.fields) expect(band).toContain(field);
    }
    expect(band).toContain(discovery.fallbackNote);
    expect(band).toContain(discovery.intake.noLearnerRecords);
    expect(band).not.toMatch(/<(input|select|textarea)[^>]*name="[^"]*(learner|child|student)/i);
  });

  it("the primary CTA row targets #intake on-page and no mailto is an action", async () => {
    const out = await html(await DiscoveryPage());
    const heroHtml = hero(out);
    expect(heroHtml).toContain(`href="#intake"`);
    expect(between(heroHtml, 'href="#intake"', "</a>")).toContain(cta.bookDiscoveryCall);
    expect(heroHtml).not.toContain('href="/institutions/discovery"');
    // hero and close band both focus the in-page intake
    expect((out.match(/href="#intake"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(out).not.toContain("mailto:");
    // The mailto CTA and its keys (bookTitle/bookBody/bookCta) are retired from every catalog.
    expect(out).not.toContain("Email to book a discovery call");
  });
});

describe("/partners/enquiry (rendered)", () => {
  it("mounts the partner intake inside #intake beside the what-to-include card and the confirmation note", async () => {
    const out = await html(await PartnerEnquiryPage());
    const band = intakeBand(out);
    expect(band).toContain('data-testid="intake-form"');
    expect(band).toContain('data-kind="partner"');
    expect(band).toMatch(/<form\b/);
    expect(band).toContain(enquiry.intake.eyebrow);
    expect(band).toContain(enquiry.intake.title);
    expect(band).toContain(enquiry.intake.submit);
    expect(band).toContain(enquiry.fieldsTitle);
    for (const field of enquiry.fields) expect(band).toContain(field);
    expect(band).toContain(enquiry.confirmationNote);
    expect(band).toContain(enquiry.intake.noLearnerRecords);
  });

  it("the primary CTA row targets #intake on-page and no mailto is an action", async () => {
    const out = await html(await PartnerEnquiryPage());
    const heroHtml = hero(out);
    expect(heroHtml).toContain(`href="#intake"`);
    expect(between(heroHtml, 'href="#intake"', "</a>")).toContain(cta.explorePartnership);
    expect(heroHtml).not.toContain('href="/partners/enquiry"');
    expect((out.match(/href="#intake"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(out).not.toContain("mailto:");
    // The mailto CTA and its key (emailCta) are retired from every catalog.
    expect(out).not.toContain("Email the partnerships team");
    // partner surfaces never show self-service signup
    expect(visibleText(out)).not.toContain(cta.startFree);
  });
});

/* ---------------------------------------------------------------- mounted */

describe("intake pages (mounted)", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;
  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
  });
  async function mount(page: React.ReactElement) {
    const tree = await resolveAsync(page);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root!.render(fragmentOf(tree)));
    return container;
  }
  const focusName = (c: HTMLDivElement) =>
    act(async () => {
      c.querySelector("#intake-name")!.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });

  it("discovery: the island hydrates inside #intake, the hero CTA points at it, first focus starts the institutional form", async () => {
    const c = await mount(await DiscoveryPage());
    const band = c.querySelector("#intake")!;
    expect(band.querySelector('[data-testid="intake-form"][data-kind="discovery"]')).toBeTruthy();
    expect(band.querySelector('form button[type="submit"]')?.textContent).toContain(discovery.intake.submit);
    expect(c.querySelector('a[href="#intake"]')?.textContent).toContain(cta.bookDiscoveryCall);
    expect(c.querySelector('a[href^="mailto:"]')).toBeNull();
    await focusName(c);
    expect(trackMock).toHaveBeenCalledWith({ name: "institutional_form_started" });
  });

  it("partner: the island hydrates inside #intake and raises no event", async () => {
    const c = await mount(await PartnerEnquiryPage());
    expect(c.querySelector('#intake [data-testid="intake-form"][data-kind="partner"]')).toBeTruthy();
    expect(c.querySelector('a[href="#intake"]')?.textContent).toContain(cta.explorePartnership);
    await focusName(c);
    expect(trackMock).not.toHaveBeenCalled();
  });
});

/* ------------------------------------------------ English (redesigned) */

describe("intake pages in English (redesigned Institutions surface)", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;
  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
  });
  async function mountEnglish(page: () => Promise<React.ReactElement>) {
    active.locale = "en";
    const tree = await resolveAsync(await page());
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root!.render(fragmentOf(tree)));
    return container;
  }

  it("partner enquiry: the same intake form mounts inside #intake, with structured data and no mailto action", async () => {
    const c = await mountEnglish(PartnerEnquiryPage);
    await vi.waitFor(() => expect(c.querySelector('#intake [data-testid="intake-form"][data-kind="partner"]')).toBeTruthy());
    expect(c.querySelectorAll("h1").length).toBe(1);
    expect(c.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(c.querySelectorAll('script[type="application/ld+json"]').length).toBe(1);
    expect(c.textContent).toContain(enquiry.intake.noLearnerRecords);
    expect(c.querySelector('#intake input[name*="learner" i], #intake input[name*="child" i], #intake input[name*="student" i]')).toBeNull();
  });

  it("discovery: one h1, an #intake section, structured data and no mailto action", async () => {
    const c = await mountEnglish(DiscoveryPage);
    expect(c.querySelector("#intake")).toBeTruthy();
    expect(c.querySelectorAll("h1").length).toBe(1);
    expect(c.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(c.querySelectorAll('script[type="application/ld+json"]').length).toBe(1);
  });
});

/* ---------------------------------------------------------------- catalog */

describe("intake catalogs (every locale)", () => {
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
  const NAMESPACES = ["marketing.gtm.discovery.intake", "marketing.gtm.enquiry.intake"];
  const en = read(defaultLocale);

  for (const ns of NAMESPACES) {
    const enStrings = new Map(strings(get(en, ns), ns));
    it(`${ns}: English carries the full state matrix with the ref and seconds placeholders`, () => {
      for (const key of ["eyebrow", "title", "body", "submit", "sending", "received.title", "received.body", "received.reference", "received.another", "duplicate.title", "duplicate.body", "failed.title", "failed.body", "failed.retry", "rateLimited.title", "rateLimited.body", "unavailable.title", "unavailable.body", "unavailable.emailFallback", "noLearnerRecords", "validation.name", "validation.email", "validation.organization", "validation.role", "validation.message", "fields.name", "fields.email", "fields.organization", "fields.role", "fields.rolePlaceholder", "fields.message", "fields.optional"]) {
        expect(typeof get(en, `${ns}.${key}`), `${ns}.${key}`).toBe("string");
      }
      for (const role of ["district", "school", "provider", "foundation", "referral", "research", "other"]) {
        expect(typeof get(en, `${ns}.roles.${role}`), `${ns}.roles.${role}`).toBe("string");
      }
      expect(icuTokens(get(en, `${ns}.received.reference`) as string)).toEqual(["ref"]);
      expect(icuTokens(get(en, `${ns}.rateLimited.body`) as string)).toEqual(["seconds"]);
      expect(get(en, `${ns}.received.body`)).toMatch(/not a booked meeting/i);
    });

    for (const loc of locales) {
      it(`${loc} ${ns}: every English key present, ICU parity, no typed figure`, () => {
        const all = strings(get(read(loc), ns), ns);
        const have = new Map(all);
        for (const [key, enValue] of enStrings) {
          const value = have.get(key);
          expect(typeof value, `${loc}: ${key}`).toBe("string");
          expect(icuTokens(value as string), `${loc}: ${key}`).toEqual(icuTokens(enValue));
        }
        const figures = all.filter(([, v]) => /\d/.test(v));
        expect(figures, figures.map(([k, v]) => `${k}: ${v}`).join("\n")).toEqual([]);
      });
    }
  }
});
