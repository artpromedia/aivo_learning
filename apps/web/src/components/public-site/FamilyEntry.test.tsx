// @vitest-environment jsdom
import * as React from "react";
import { renderToReadableStream } from "react-dom/server";
import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { dirForLocale, type Locale } from "@/i18n/config";
import { appHostUrl } from "@/lib/marketing-links";
import GetStarted from "@/app/(marketing)/families/get-started/page";
import Recover from "@/app/(marketing)/families/recover/page";
import WelcomeBack from "@/app/(marketing)/families/welcome-back/page";
import Start from "@/app/(campaign)/start/page";

let locale: Locale = "en";
let enabled = false;
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) => createTranslator({
    locale, namespace, messages: await loadCatalog(locale), timeZone: "UTC",
    onError: error => { throw error; },
  }),
}));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/image", () => ({
  default: ({ src, alt }: React.ImgHTMLAttributes<HTMLImageElement>) => <img src={src} alt={alt} />,
}));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn() }));
// Use the real offline pricing adapter and its canonical plan order.
vi.mock("@/server/services/billing/publicCatalog", () => ({
  readServedBillingCatalog: async () => ({ status: "unavailable" }),
}));

afterEach(() => { enabled = false; locale = "en"; });

async function render(route: typeof GetStarted) {
  const root = document.createElement("main");
  root.innerHTML = await new Response(await renderToReadableStream(await route())).text();
  return root;
}

const signup = appHostUrl("/signup");
const signin = appHostUrl("/signin");
const free = appHostUrl("/signup?plan=free");
const pricing = "/families/pricing";
const status = process.env.NEXT_PUBLIC_STATUS_PAGE_URL || "https://status.aivolearning.com";

// Ordered link snapshots from the existing page bodies, without shell links.
const pages = [
  ["get-started", GetStarted, [signup, pricing, pricing, signup, signin, signup, pricing]],
  ["recover", Recover, [signin, status]],
  ["welcome-back", WelcomeBack, [signin, "/families/recover"]],
  ["start", Start, [free, "/institutions/discovery", free]],
] as const;

function contract(root: HTMLElement) {
  const data = [...root.querySelectorAll("*")].flatMap(element =>
    [...element.attributes].filter(a => a.name.startsWith("data-") && a.name !== "data-marketing-surface")
      .map(a => [a.name, a.value]),
  );
  return {
    data,
    links: [...root.querySelectorAll("a")].map(a => [a.getAttribute("href"), a.textContent]),
    graph: [...root.querySelectorAll("script")].map(s => s.textContent),
    headings: [...root.querySelectorAll("h1,h2,h3")].map(h => [h.tagName, h.id, h.textContent]),
    text: root.textContent?.replace(/\s+/g, " ").trim(),
  };
}

describe.each(pages)("family entry /%s", (name, route, links) => {
  it.each(["en", "es", "ar"] as const)("keeps the original body when off in %s", async language => {
    locale = language;
    const old = await render(route);
    if (name === "start") expect(old.querySelector('[class*="--workspace-warm-"]')).toBeTruthy();
    else expect(old.querySelector('[data-marketing-surface="journey"]')).toBeTruthy();
    expect([...old.querySelectorAll("a")].map(a => a.getAttribute("href"))).toEqual(links);
  });

  it.each(["en", "es", "ar"] as const)("keeps handoffs, data, structured data and copy in %s", async language => {
    locale = language;
    const old = await render(route);
    enabled = true;
    const page = await render(route);
    expect(page.querySelector("[data-marketing-surface], [data-gate3], form, input, select, textarea")).toBeNull();
    for (const node of page.querySelectorAll("[class]")) {
      expect(node.getAttribute("class")).not.toMatch(/--workspace-warm-|!bg-action|focus(-visible)?:!?(ring|outline)-(primary|action|violet|purple|brand)/i);
    }
    expect(page.querySelector("h1")?.closest("[lang]")?.getAttribute("lang")).toBe(locale);
    expect(page.querySelector("h1")?.closest("[dir]")?.getAttribute("dir")).toBe(dirForLocale(locale));
    expect([...page.querySelectorAll("a")].map(a => a.getAttribute("href"))).toEqual(links);
    expect(contract(page)).toEqual(contract(old));
    if (name === "get-started") {
      expect([...page.querySelectorAll<HTMLElement>("[data-step]")].map(el => el.dataset.step))
        .toEqual(["account", "child", "plan", "assessment", "review", "learn"]);
      expect([...page.querySelectorAll<HTMLElement>("[data-plan]")].map(el => el.dataset.plan))
        .toEqual(["free", "pro", "premium"]);
      expect([...page.querySelectorAll<HTMLElement>("[data-provenance]")].map(el => el.dataset.provenance))
        .toEqual(["demonstrated", "reported", "notAssessed"]);
    }
  });
});
