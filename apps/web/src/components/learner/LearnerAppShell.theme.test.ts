import postcss from "postcss";
import tailwindcss from "tailwindcss";
import { describe, expect, it } from "vitest";
import { getLearnerShellThemeClasses } from "@/lib/theme/learner-shell-theme";
import config from "../../../tailwind.config";

describe("learner shell workspace theme", () => {
  it.each([
    ["warm", "theme-warm bg-[var(--canvas)]"],
    ["classic", "theme-cool bg-[var(--canvas)] text-ink"],
  ] as const)("paints the solid learner canvas in %s", async (preference, expected) => {
    const classes = getLearnerShellThemeClasses(preference);
    // Compile only this shell. Scanning all of src would also pick up the
    // other preference and the expected class strings in this test.
    const result = await postcss([
      tailwindcss({
        ...config,
        content: [{ raw: `<div class="${classes}"></div>`, extension: "html" }],
      }),
    ]).process("@tailwind utilities;", { from: undefined });

    const backgrounds: string[] = [];
    result.root.walkDecls(/^background(?:-|$)/, ({ prop, value }) => {
      backgrounds.push(`${prop}: ${value}`);
    });
    // A gradient assigned to background-color is dropped by the browser.
    expect(backgrounds).toEqual(["background-color: var(--canvas)"]);
    expect(classes).toBe(expected);
  });
});
