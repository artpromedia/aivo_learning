// @vitest-environment jsdom
import fs from "node:fs/promises";
import { renderToReadableStream } from "react-dom/server";
import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalDocumentPage as Original } from "@/components/marketing/inner/LegalDocumentPage";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { loadCatalog } from "@/i18n/catalog";
import type { Locale } from "@/i18n/config";
import { LegalDocumentPage } from "./LegalDocumentPage";

let locale: Locale = "en";
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) =>
    createTranslator({ locale, messages: await loadCatalog(locale), namespace, timeZone: "UTC" }),
}));
vi.mock("next/link", () => ({ default: "a" }));

async function render(page: React.ReactNode) {
  const html = await new Response(await renderToReadableStream(page)).text();
  return new DOMParser().parseFromString(html, "text/html").body;
}

function checkAppearance(body: HTMLElement) {
  const classes = Array.from(body.querySelectorAll("[class]"), node => node.className).join(" ");
  expect(classes.match(/\[#[0-9a-f]{3,8}\]/gi)).toBeNull();
  expect(classes.match(/focus(-visible)?:(ring|outline)-(primary|action|violet|purple|brand)/g)).toBeNull();
}

const status = LEGAL_PUBLICATION.security.status;
afterEach(() => {
  LEGAL_PUBLICATION.security.status = status;
  vi.restoreAllMocks();
  locale = "en";
});

describe.each(["security", "accessibility"] as const)("embedded %s statement", pageKey => {
  const props = { pageKey, embedded: true };
  it.each(["en", "es", "ar"] as const)("retains the original default and the published record in %s", async lang => {
    locale = lang;
    const old = await render(await Original(props));
    const fallback = await render(await LegalDocumentPage(props));
    expect(fallback.innerHTML).toBe(old.innerHTML);
    expect(fallback.innerHTML).toContain("focus-visible:outline-action");
    expect(fallback.innerHTML).toMatch(/\[#[0-9a-f]{3,8}\]/i);

    const page = await render(await LegalDocumentPage({ ...props, appearance: "public" }));
    checkAppearance(page);
    const publication = LEGAL_PUBLICATION[pageKey];
    expect(page.querySelector("h1")).toBeNull();
    expect(page.querySelector("h2")?.textContent).toBe(old.querySelector("h2")?.textContent);
    expect(page.textContent).toContain(publication.lastUpdated);
    expect(page.textContent).toContain(publication.version);
    expect(page.querySelector("#changes")?.textContent).toBe(old.querySelector("#changes")?.textContent);
    expect(page.querySelector("article")?.getAttribute("data-claim-ids")).toBe(publication.claimIds.join(" "));
    expect(page.querySelector("article")?.textContent).toBe(old.querySelector("article")?.textContent);
    expect(page.querySelector("article")?.lang).toBe("en");
    expect(page.querySelector("article")?.dir).toBe("ltr");
    const headings = (root: HTMLElement) => Array.from(root.querySelectorAll("article :is(h2,h3,h4)"), el =>
      [el.tagName, el.id, el.textContent]);
    expect(headings(page)).toEqual(headings(old));
    const links = (root: HTMLElement) => new Set(Array.from(root.querySelectorAll("a"), el => el.getAttribute("href")));
    expect(links(page)).toEqual(links(old));
    for (const heading of page.querySelectorAll("article h2")) {
      expect(page.querySelector(`nav a[href="#${heading.id}"]`)?.textContent).toBe(heading.textContent);
    }
  });
});

it.each(["draft", "marker"])("withholds a %s before rendering any policy text", async reason => {
  const read = vi.spyOn(fs, "readFile");
  if (reason === "draft") LEGAL_PUBLICATION.security.status = "draft";
  else {
    read.mockResolvedValueOnce("# Confidential draft\n\n[Date]");
    vi.spyOn(console, "error").mockImplementation(() => {});
  }
  const page = await render(await LegalDocumentPage({ pageKey: "security", embedded: true, appearance: "public" }));
  if (reason === "draft") expect(read).not.toHaveBeenCalled();
  expect(page.querySelector("article, h1, #changes, [data-claim-ids]")).toBeNull();
  expect(page.textContent).not.toContain("Confidential draft");
  expect(page.querySelector("[data-legal-withheld-reason]")).toBeTruthy();
  expect(page.querySelector('a[href="/security"]')).toBeTruthy();
  expect(page.querySelector('a[href="mailto:compliance@aivolearning.com"]')).toBeTruthy();
  checkAppearance(page);
});
