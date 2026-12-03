import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import en from "../../../../../messages/en.json";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/components/marketing/PlatformPage", () => ({
  PlatformPage: ({ ns, path }: { ns: string; path: string }) => <div data-platform-page={ns} data-path={path} />,
  platformMetadata: async () => ({}),
}));

import FocusPage from "../page";

/**
 * The public /focus page follows three settings of its environment: the fleet
 * flag AIVO_FEATURE_FOCUS_SESSIONS, the global kill switch AIVO_KILL_FOCUS and
 * the flag's own kill switch AIVO_KILL_FOCUS_SESSIONS. The release persona
 * gate (S16, e2e/persona/commercial.ts) checks whichever state its target is
 * declared to be in, so on staging, where the flag is on, it never sees the
 * switched-off notice production serves. Both states are pinned here, with
 * the exact strings S16 looks for. The product page itself, as the real
 * layout renders it, is pinned in focus-product-page.test.tsx.
 */
const UNAVAILABLE_HEADING = "Aivo Focus is not currently available";
const PRODUCT_HEADING = "Help your child stay with their learning";

function render(env: Record<string, string>): string {
  // Start from "unset" for all three, whatever the shell running the tests exports.
  vi.stubEnv("AIVO_FEATURE_FOCUS_SESSIONS", "");
  vi.stubEnv("AIVO_KILL_FOCUS", "");
  vi.stubEnv("AIVO_KILL_FOCUS_SESSIONS", "");
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return renderToStaticMarkup(<FocusPage />);
}

function expectUnavailable(html: string) {
  expect(html).toContain(`>${UNAVAILABLE_HEADING}</h1>`);
  expect(html).toMatch(/not available for purchase/i);
  expect(html).not.toMatch(/\bcoming soon\b/i);
  expect(html).not.toContain("data-platform-page");
  // The only way on from the notice is the pricing page: no checkout, no sign-up.
  expect([...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1])).toEqual(["/pricing"]);
}

describe("public /focus page", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("shows the switched-off notice while the fleet flag is unset or off", () => {
    expectUnavailable(render({}));
    expectUnavailable(render({ AIVO_FEATURE_FOCUS_SESSIONS: "false" }));
  });

  it("shows the product page, and none of the notice, while the fleet flag is on", () => {
    const html = render({ AIVO_FEATURE_FOCUS_SESSIONS: "true" });
    expect(html).toContain('data-platform-page="focus"');
    expect(html).toContain('data-path="/focus"');
    expect(html).not.toContain(UNAVAILABLE_HEADING);
    expect(html).not.toMatch(/not available for purchase/i);
  });

  it("shows the notice when the global kill switch is pulled, flag on or not", () => {
    expectUnavailable(render({ AIVO_FEATURE_FOCUS_SESSIONS: "true", AIVO_KILL_FOCUS: "true" }));
    expectUnavailable(render({ AIVO_KILL_FOCUS: "true" }));
  });

  it("shows the notice when the flag's own kill switch is pulled while the flag is on", () => {
    expectUnavailable(render({ AIVO_FEATURE_FOCUS_SESSIONS: "true", AIVO_KILL_FOCUS_SESSIONS: "true" }));
  });

  it("does not let a kill switch set to false hide the product page", () => {
    const html = render({ AIVO_FEATURE_FOCUS_SESSIONS: "true", AIVO_KILL_FOCUS: "false", AIVO_KILL_FOCUS_SESSIONS: "false" });
    expect(html).toContain('data-platform-page="focus"');
    expect(html).not.toContain(UNAVAILABLE_HEADING);
  });

  it("keeps the product page's heading and copy in the words S16 checks", () => {
    expect(en.marketing.focus.hero.title).toBe(PRODUCT_HEADING);
    const copy = JSON.stringify(en.marketing.focus);
    expect(copy).not.toMatch(/\bcoming soon\b/i);
    expect(copy).not.toMatch(/not available for purchase/i);
  });

  it("is checked by S16 with the same two headings", async () => {
    const { readFile } = await import("node:fs/promises");
    const { fileURLToPath } = await import("node:url");
    const s16 = await readFile(fileURLToPath(new URL("../../../../../../../e2e/persona/commercial.ts", import.meta.url)), "utf8");
    expect(s16).toContain(`name: "${UNAVAILABLE_HEADING}", exact: true`);
    expect(s16).toContain(`name: "${PRODUCT_HEADING}", exact: true`);
  });
});
