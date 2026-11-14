import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The case study screens render only from the AIVO design tokens
 * (packages/design-tokens/tokens.json, exposed through the web Tailwind theme).
 *
 * They were first written in the stock Tailwind palette: emerald, amber and
 * rose utilities, an indigo that is not the brand, hex and rgba chart colours,
 * 10.5px labels and a dark slate console the admin tokens do not define. None
 * of that follows a theme change (workspace theme, high contrast, sensory
 * modes), and the dark console failed contrast in over a hundred places.
 */
const REPO = path.resolve(__dirname, "../../../..");
const SCREENS = [
  "apps/web/src/app/case-study/CaseStudyDashboardClient.tsx",
  "apps/web/src/app/console/pilot-monitor/ConsolePilotMonitorClient.tsx",
  "apps/web/src/app/investor-teaser/InvestorTeaserClient.tsx",
  "packages/case-study-kit/src/components/LearnerSpotlightModal.tsx",
  "packages/case-study-kit/src/components/ParentTestimonialsSection.tsx",
];
/** Tailwind families with no token behind them in apps/web/tailwind.config.ts. */
const STOCK_FAMILIES =
  "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|rose|pink|fuchsia|zinc|neutral|stone";
const COLOUR_UTILITY = "bg|text|border|ring|divide|from|via|to|fill|stroke|outline|decoration|accent|caret|placeholder|shadow";

const source = (file: string) =>
  readFileSync(path.join(REPO, file), "utf8")
    // comments may quote a value while explaining why it is gone
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
const matches = (text: string, pattern: RegExp) => [...new Set(text.match(pattern) ?? [])];

describe.each(SCREENS)("%s follows the AIVO design tokens", (file) => {
  const code = source(file);

  it("has no colour literal: every colour is a token", () => {
    expect(matches(code, /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\([^)]*\)/g)).toEqual([]);
  });

  it("uses no stock Tailwind palette family, nor raw white or black", () => {
    const stock = new RegExp(`\\b(?:${COLOUR_UTILITY})-(?:${STOCK_FAMILIES})-\\d{2,3}(?:/\\d+)?\\b`, "g");
    const rawWhiteOrBlack = new RegExp(`\\b(?:${COLOUR_UTILITY})-(?:white|black)(?:/\\d+)?\\b`, "g");
    expect(matches(code, stock)).toEqual([]);
    expect(matches(code, rawWhiteOrBlack)).toEqual([]);
  });

  it("keeps type on the scale: no arbitrary font size", () => {
    expect(matches(code, /\btext-\[[\d.]+(?:px|rem|em)\]/g)).toEqual([]);
  });

  it("gives every heading the heading font (or the mono font, for an identifier)", () => {
    const headings = [...code.matchAll(/<h[1-4]\b[^>]*?className="([^"]*)"/g)].map((m) => m[1]);
    expect(headings.length).toBeGreaterThan(0);
    expect(headings.filter((cls) => !/\bfont-(?:heading|mono)\b/.test(cls))).toEqual([]);
  });

  it("draws chart marks from the token variables", () => {
    const paints = [...code.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
    expect(paints.filter((value) => !/^(?:none|currentColor|var\(--[\w-]+\))$/.test(value))).toEqual([]);
  });
});
