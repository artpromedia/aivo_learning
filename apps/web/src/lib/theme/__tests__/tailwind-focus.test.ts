import postcss from "postcss";
import tailwindcss, { type Config } from "tailwindcss";
import { describe, expect, it } from "vitest";
import config from "../../../../tailwind.config";

// D1 sets one focus colour for every control. `ring-focus` and
// `outline-focus` are the utilities that name it, so a component that needs a
// focus utility never reaches for a brand colour (scripts/ci/check-design-ratchets.mjs).
async function compile(classes: string[]) {
  const result = await postcss([
    tailwindcss({
      ...(config as Config),
      content: [{ raw: `<div class="${classes.join(" ")}"></div>`, extension: "html" }],
    }),
  ]).process("@tailwind utilities", { from: undefined });
  return result.css;
}

describe("the focus colour utility", () => {
  it("compiles ring-focus and outline-focus to the approved focus ring colour", async () => {
    const css = await compile(["ring-focus", "outline-focus", "focus-visible:ring-focus", "focus-visible:outline-focus"]);
    const ring = /--tw-ring-color:\s*(?:var\(--focus-ring-color\)|rgb\(var\(--focus-ring-color-rgb\))/;
    const outline = /outline-color:\s*(?:var\(--focus-ring-color\)|rgb\(var\(--focus-ring-color-rgb\))/;
    const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split("}")[0];
    expect(css).toContain(".ring-focus {");
    expect(rule(".ring-focus")).toMatch(ring);
    expect(css).toContain(".outline-focus {");
    expect(rule(".outline-focus")).toMatch(outline);
    expect(css).toContain(".focus-visible\\:ring-focus:focus-visible {");
    expect(rule(".focus-visible\\:ring-focus:focus-visible")).toMatch(ring);
    expect(css).toContain(".focus-visible\\:outline-focus:focus-visible {");
    expect(rule(".focus-visible\\:outline-focus:focus-visible")).toMatch(outline);
  });

  it("is a single colour with no shades", async () => {
    const css = await compile(["ring-focus-500", "outline-focus-600"]);
    expect(css).not.toContain("ring-focus-500");
    expect(css).not.toContain("outline-focus-600");
  });
});
