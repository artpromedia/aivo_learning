/**
 * The retired Gate 3 warm look (cream and sage bands, forest ink, old violet, Manrope and
 * DM Sans, a centred hero) belongs to the old shell only. With the one-product public site
 * on, MarketingSurface pages sit inside the PublicSite shell ([data-public-site]) and must
 * keep the D1 values the tokens already resolve to. With the flag off they sit inside the
 * gate3 Shell ([data-gate3]) and keep the old look unchanged.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "MarketingSurface.module.css"), "utf8");

type Rule = { selector: string; body: string };

/** Top-level and @media-nested style rules, with comments removed. */
function rules(source: string): Rule[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Rule[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const selector = m[1].trim();
    if (!selector.startsWith("@")) found.push({ selector, body: m[2] });
  }
  return found;
}

/** Splits a selector list on top-level commas (not those inside :is()/:not()). */
function selectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of list) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      out.push(current.trim());
      current = "";
    } else current += ch;
  }
  out.push(current.trim());
  return out;
}

const WARM = /#fffaf1|#143f35|#e0eddb|#6836aa|#425c52|#ced6c9|Manrope|"DM Sans"|DM Sans/i;
const all = rules(css);
// Old Gate 3 layout traits (M4): a centred hero, centred calls to action and the
// asymmetric image radius.
const OLD_LAYOUT = /text-align:\s*center|justify-content:\s*center|border-radius:\s*6px 40px/i;
const oldLayoutRules = all.filter(
  (r) => r.selector.includes("[data-marketing-surface") && OLD_LAYOUT.test(r.body),
);

describe("MarketingSurface warm override is scoped to the old shell", () => {
  it("finds the warm rules it is guarding", () => {
    expect(all.filter((r) => WARM.test(r.body)).length).toBeGreaterThanOrEqual(2);
  });

  it("every rule that sets a warm value or old font starts with :global([data-gate3])", () => {
    for (const rule of all.filter((r) => WARM.test(r.body))) {
      for (const sel of selectors(rule.selector)) {
        expect(sel, rule.selector).toMatch(/^:global\(\[data-gate3\]\)\s/);
      }
    }
  });

  it("the centred hero and the asymmetric image radius are old-shell only", () => {
    expect(oldLayoutRules.length).toBeGreaterThanOrEqual(3);
    for (const rule of oldLayoutRules) {
      for (const sel of selectors(rule.selector)) {
        expect(sel, rule.selector).toMatch(/^:global\(\[data-gate3\]\)\s/);
      }
    }
  });

  it("under the public-site shell the focus ring is the D1 blue", () => {
    const publicRules = all.filter((r) => r.selector.includes(":global([data-public-site])"));
    const focus = publicRules.find((r) => r.selector.includes(":focus-visible"));
    expect(focus, "a [data-public-site] :focus-visible rule").toBeDefined();
    expect(focus!.body).toMatch(/outline:\s*3px solid var\(--access-focus\)/);
    expect(focus!.body).toMatch(/outline-offset:\s*3px/);
  });
});
