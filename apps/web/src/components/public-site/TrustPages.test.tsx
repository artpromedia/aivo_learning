// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import type { AnchorHTMLAttributes, ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getClaim } from "@aivo/public-claims-registry";
import Governance from "@/app/(marketing)/trust/ai-governance/page";
import ChildData from "@/app/(marketing)/trust/privacy-child-data/page";
import Providers from "@/app/(marketing)/trust/subprocessors/page";
import LegalHub from "@/app/(marketing)/legal/page";
import TrustHome from "@/app/(marketing)/trust/page";
import { Legal, Trust } from "@/components/gate3/PublicPages";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { localePath } from "@/i18n/config";
import * as reads from "@/lib/marketing/public-site-reads";
import { trustLabels } from "./Trust";

const state = vi.hoisted(() => ({ enabled: true, locale: "en" }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => state.enabled }));
vi.mock("next-intl/server", () => ({ getLocale: async () => state.locale }));
vi.mock("next/link", () => ({
  default: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} />,
}));
vi.mock("@/components/marketing/ConsentBanner", () => ({
  ReopenConsentButton: ({ label }: { label: string }) => <button>{label}</button>,
}));
vi.mock("@/components/gate3/PublicPages.module.css", () => ({
  default: Object.fromEntries(["page", "intro", "cream", "sage", "list", "providers", "verified"].map(key => [key, "gate3-" + key])),
}));

function body(element: ReactElement) {
  const host = document.createElement("main");
  host.innerHTML = renderToStaticMarkup(element);
  return host.firstElementChild!;
}

const cases = [
  ["ai", Governance, () => <Trust page="ai" />, "ai-governance"],
  ["privacy", ChildData, () => <Trust page="privacy" />, "your-controls"],
  ["providers", Providers, () => <Trust page="providers" />, "subprocessors"],
  ["legal", LegalHub, () => <Legal />, "contact"],
  ["hold", TrustHome, () => <Trust page="home" />, ""],
] as const;

const { trust, security } = LEGAL_PUBLICATION;
const original = { trust: trust.status, security: security.status };
beforeEach(() => {
  state.enabled = true;
  state.locale = "en";
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-17T00:00:00Z"));
});
afterEach(() => {
  trust.status = original.trust;
  security.status = original.security;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each(cases)("%s", (kind, page, old, anchor) => {
  it.each(["en", "es", "ar"])("uses the public body and preserves English copy in %s", async locale => {
    state.locale = locale;
    if (kind === "hold") trust.status = "draft";
    const root = body(await page());
    expect(root.outerHTML).not.toMatch(/gate3-|data-gate3/);
    expect(root.getAttribute("lang")).toBe(locale);
    expect(root.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    expect(root.querySelectorAll("h1")).toHaveLength(1);
    expect(root.querySelector("em")).toBeNull();
    expect(root.querySelector("h1")?.closest('[lang="en"][dir="ltr"]')).toBeTruthy();
    expect(root.querySelector("h1")?.textContent).toBe(body(old()).querySelector("h1")?.textContent);
    if (kind === "hold") {
      expect(root.textContent).toContain("compliance@aivolearning.com");
      expect(root.querySelector("[data-claim-id], #pilot-summary, #contact")).toBeNull();
      return;
    }
    for (const id of new Set([anchor, "contact", "dpa"])) expect(root.querySelectorAll("#" + id)).toHaveLength(1);
    if (kind === "ai" || kind === "providers") {
      const claim = root.querySelector('[data-claim-id="model-disclosure"][lang="en"][dir="ltr"]');
      expect(claim?.textContent).toContain(getClaim("model-disclosure")!.publicText);
    }
    if (kind === "ai" || kind === "privacy") {
      const target = kind === "ai" ? "/platform/tour#lesson" : "/privacy";
      expect(root.querySelector("a")?.getAttribute("href")).toBe(localePath(locale, target));
    }
    if (kind === "providers") {
      expect(root.querySelectorAll("table tbody tr")).toHaveLength(5);
      for (const item of body(old()).querySelectorAll("details :is(b, small, dd)")) {
        expect(root.textContent).toContain(item.textContent);
      }
    }
    if (kind === "legal") {
      expect(root.querySelector("button")?.textContent).toBe("Cookie choices");
      for (const key of ["accessibility", "security"] as const) {
        const target = localePath(locale, "/trust/" + key + "#statement");
        expect(root.querySelector(`a[href="${target}"]`)?.textContent).toContain(LEGAL_PUBLICATION[key].lastUpdated);
      }
    }
  });

  it("keeps the original class sequence and anchors when off", async () => {
    state.enabled = false;
    if (kind === "hold") trust.status = "draft";
    const snapshot = (el: Element) => [el, ...el.querySelectorAll("[class], [id], a")].map(node =>
      [node.tagName, node.getAttribute("class"), node.id, node.getAttribute("href")]);
    const root = body(await page());
    expect(root.classList.contains("gate3-page")).toBe(true);
    expect(snapshot(root)).toEqual(snapshot(body(old())));
  });
});

it("keeps all existing Trust Center fragment targets on the published overview", async () => {
  const root = body(await TrustHome());
  for (const id of ["ai-governance", "your-controls", "subprocessors", "assurance", "research", "reliability", "contact", "dpa"]) {
    expect(root.querySelectorAll("#" + id)).toHaveLength(1);
  }
});

it("excludes a withheld policy and its date from the directory", async () => {
  security.status = "draft";
  const root = body(await LegalHub());
  expect(root.querySelector('a[href="/trust/security#statement"]')).toBeNull();
  expect(root.querySelector('a[href="/trust/accessibility#statement"]')).toBeTruthy();
});

it.each([Governance, Providers])("uses the overview title when the registry withholds the disclosure", async page => {
  vi.spyOn(reads, "readGovernedPublicClaim").mockReturnValue({
    status: "unavailable", reason: "not_renderable", claimId: "model-disclosure",
  });
  const root = body(await page());
  expect(root.querySelector("h1")?.textContent).toBe(trustLabels("en").title);
  expect(root.textContent).not.toContain(getClaim("model-disclosure")!.publicText);
});

it("honors the publication hold on every trust sub-page before reading a claim", async () => {
  trust.status = "draft";
  const read = vi.spyOn(reads, "readGovernedPublicClaim");
  for (const page of [Governance, Providers, ChildData]) {
    const root = body(await page());
    expect(root.textContent).toContain("Trust Center update");
    expect(root.outerHTML).not.toContain("gate3-");
  }
  expect(read).not.toHaveBeenCalled();
});

it("uses public tokens, start alignment and a blue focus ring", () => {
  const css = readFileSync(__dirname + "/TrustPages.module.css", "utf8");
  expect(css).not.toMatch(/#[a-f0-9]{3,8}\b|Manrope|DM Sans|Georgia|text-align:\s*center/i);
  expect(css).toMatch(/:focus-visible[^{]*\{[^}]*var\(--access-focus\)/);
});

it("keeps a visible column label beside each value when provider rows stack", async () => {
  const root = body(await Providers());
  const headings = [...root.querySelectorAll("thead th")].slice(1).map(label => label.textContent);
  for (const row of root.querySelectorAll("tbody tr")) {
    expect([...row.querySelectorAll("td")].map(cell => cell.querySelector('[aria-hidden="true"]')?.textContent)).toEqual(headings);
  }
});
