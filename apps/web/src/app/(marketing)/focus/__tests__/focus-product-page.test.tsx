import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import en from "../../../../../messages/en.json";

type Messages = { [key: string]: Messages | string | Messages[] | string[] };
const at = (root: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], root);

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
// The real English messages, read the way next-intl reads them: t("a.b") and t.raw("a").
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => {
    const node = at(en as unknown as Messages, namespace);
    const t = (key: string) => at(node, key);
    return Object.assign(t, { raw: t });
  },
  getLocale: async () => "en",
}));

import { PlatformPage } from "@/components/marketing/PlatformPage";
import { SolutionLayout } from "@/components/marketing/SolutionLayout";

/**
 * What the public /focus page serves while the fleet Focus flag is on: the
 * real layout with the real English copy. focus-page.test.tsx replaces
 * PlatformPage with a marker, so it cannot say what a visitor, or S16, sees
 * on the product page. S16 (e2e/persona/commercial.ts) finds this page by its
 * heading, by exact name, and requires that the notice's words are absent.
 */
const PRODUCT_HEADING = "Help your child stay with their learning";
const UNAVAILABLE_HEADING = "Aivo Focus is not currently available";

/** PlatformPage and SolutionLayout are async server components; resolve both, then render. */
async function renderProductPage(): Promise<string> {
  const page = (await PlatformPage({ ns: "focus", path: "/focus" })) as React.ReactElement<{ children: React.ReactNode }>;
  const children = React.Children.toArray(page.props.children) as React.ReactElement[];
  const layout = children.find((child) => child.type === SolutionLayout);
  if (!layout) throw new Error("PlatformPage no longer renders SolutionLayout: update this test to follow it");
  const resolved = await SolutionLayout(layout.props as Parameters<typeof SolutionLayout>[0]);
  return renderToStaticMarkup(
    <>
      {children.map((child, index) => (child === layout ? <React.Fragment key={index}>{resolved}</React.Fragment> : child))}
    </>,
  );
}

describe("public /focus product page, as the real layout renders it", () => {
  it("has one heading of level 1, in the words S16 looks for", async () => {
    const html = await renderProductPage();
    const headings = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((match) => match[1]);
    expect(headings).toEqual([PRODUCT_HEADING]);
    expect(en.marketing.focus.hero.title).toBe(PRODUCT_HEADING);
  });

  it("carries none of the switched-off notice in what a visitor reads", async () => {
    const html = await renderProductPage();
    // Structured data is not shown to a visitor; S16 reads the page's text.
    const text = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
    expect(text).toContain(PRODUCT_HEADING);
    expect(text).not.toContain(UNAVAILABLE_HEADING);
    expect(text).not.toMatch(/not available for purchase/i);
    expect(text).not.toMatch(/\bcoming soon\b/i);
  });
});
