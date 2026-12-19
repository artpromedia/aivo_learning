// @vitest-environment jsdom
import * as React from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTranslator } from "next-intl";
import { getClaim } from "@aivo/public-claims-registry";
import { locales, type Locale } from "@/i18n/config";
import { loadCatalog } from "@/i18n/catalog";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import Evidence from "@/app/(marketing)/trust/evidence/page";
import Security from "@/app/(marketing)/trust/security/page";
import Accessibility from "@/app/(marketing)/trust/accessibility/page";
import messages from "../gate3/pilotMessages.json";

const state = vi.hoisted(() => ({ enabled: true, locale: "en" as Locale, legacyErrors: [] as string[] }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => state.enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => state.locale,
  getTranslations: async (namespace: string) => createTranslator({
    locale: state.locale, messages: await loadCatalog(state.locale), namespace,
    onError: error => {
      if (state.enabled) throw error;
      state.legacyErrors.push(error.message);
    },
  }),
}));
vi.mock("next/link", () => ({ default: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} /> }));
vi.mock("@/components/gate3/Pilot.module.css", () => ({
  default: new Proxy({}, { get: (_, key) => "Pilot_" + String(key) }),
}));

async function render(page: typeof Evidence | typeof Security | typeof Accessibility) {
  const root = document.createElement("main");
  root.innerHTML = await new Response(await renderToReadableStream(await page())).text();
  return root;
}

beforeEach(() => {
  state.enabled = true;
  state.locale = "en";
  state.legacyErrors = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-17T00:00:00Z"));
});
afterEach(() => { vi.useRealTimers(); });

describe.each([
  ["evidence", Evidence], ["security", Security], ["accessibility", Accessibility],
] as const)("%s statement", (key, page) => {
  it.each(["en", "es", "ar"] as const)("preserves published content and metadata for %s", async locale => {
    state.locale = locale;
    state.enabled = false;
    const old = await render(page);
    // Arabic has translated capability identifiers in the original data. Record every failure on that path.
    if (key === "evidence" && locale === "ar") {
      expect(state.legacyErrors).toEqual(Array(4).fill(expect.stringContaining("marketing.evidence.level.القدرة")));
    } else expect(state.legacyErrors).toEqual([]);
    expect(old.innerHTML).toContain("focus-visible:outline-action");
    if (key === "evidence") expect(old.innerHTML).toContain("Pilot_");
    state.enabled = true;
    const root = await render(page);
    expect(root.innerHTML).not.toMatch(/data-gate3|Pilot_|data-marketing-surface/);
    for (const node of root.querySelectorAll("[class]")) {
      expect(node.getAttribute("class")).not.toMatch(/focus(-visible)?\]?:!?(ring|outline)-(primary|action|violet|purple|brand)|\[#[0-9a-f]{3,8}\]/i);
    }
    expect(root.querySelectorAll("h1")).toHaveLength(1);
    expect(root.querySelector("h1")?.textContent).toEqual(old.querySelector("h1")?.textContent);
    expect(root.querySelector("h1")?.closest("[dir]")?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    expect(root.querySelector("script")?.textContent).toEqual(old.querySelector("script")!.textContent);
    const destinations = (el: Element) => [...el.querySelectorAll('a[href="/institutions/discovery"],a[href="/trust"]')].map(a => a.getAttribute("href"));
    expect(destinations(root)).toEqual(destinations(old));
    if (key === "evidence") {
      const pilot = getClaim("pilot-summary")!;
      const claim = root.querySelector('[data-claim-id="pilot-summary"]');
      expect(claim?.textContent).toContain(pilot.publicText);
      expect(claim?.textContent).toContain(pilot.figures!.source);
      expect(claim?.textContent).toContain(pilot.disclosure);
      for (const text of [messages.en.join, messages.en.measurement, messages.en.comparison, messages.en.english]) {
        expect(claim?.textContent).toContain(text);
      }
      for (const id of ["pilot-averages", "pilot-weeks", "reporting-method"]) {
        expect(root.querySelector("#" + id)).toBeTruthy();
      }
      expect(root.querySelectorAll("ol li")).toHaveLength(5);
    } else {
      const statement = root.querySelector("#statement")!;
      expect(statement.querySelector("article")?.textContent).toBe(old.querySelector("article")!.textContent);
      expect(statement.textContent).toContain(LEGAL_PUBLICATION[key].lastUpdated);
      if (key === "security") {
        for (const id of ["soc2-status", "penetration-testing"]) {
          const claim = root.querySelector(`[data-claim-id="${id}"]`)!;
          expect(claim.textContent).toBe(getClaim(id)!.publicText);
          expect(claim.closest("[lang]")?.getAttribute("lang")).toBe("en");
          expect(claim.closest("[dir]")?.getAttribute("dir")).toBe("ltr");
        }
      } else {
        const t = createTranslator({ locale, messages: await loadCatalog(locale), namespace: "marketing.gtm.trustAccessibility" });
        expect(root.textContent).toContain(t("wcagBody"));
        expect(root.textContent).toContain(t("acrBody"));
      }
    }
  });
});

it.each(locales)("renders the existing capability and unmeasured badges in %s", async locale => {
  state.locale = locale;
  const root = await render(Evidence);
  const t = createTranslator({ locale, messages: await loadCatalog(locale), namespace: "marketing.evidence.level" });
  const labels = [...root.querySelectorAll("span")].map(el => el.textContent);
  expect(labels.filter(text => text === t("capability"))).toHaveLength(4);
  expect(labels.filter(text => text === t("not_measured"))).toHaveLength(1);
  expect(root.textContent).not.toContain("marketing.evidence.level.");
});
