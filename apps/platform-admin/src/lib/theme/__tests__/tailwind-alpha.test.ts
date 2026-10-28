import postcss from "postcss";
import tailwindcss, { type Config } from "tailwindcss";
import { describe, expect, it } from "vitest";
import config from "../../../../tailwind.config";

async function compile(classes: string[]) {
  const result = await postcss([
    tailwindcss({
      ...(config as Config),
      content: [{ raw: `<div class="${classes.join(" ")}"></div>`, extension: "html" }],
    }),
  ]).process("@tailwind utilities", { from: undefined });
  const rules = new Map<string, string>();
  postcss.parse(result.css).walkRules((rule) => {
    const selector = rule.selector.replace(/\\/g, "");
    for (const className of classes) {
      if (selector === `.${className}`) {
        rules.set(
          className,
          [...(rule.nodes ?? [])]
            .filter((node): node is postcss.Declaration => node.type === "decl")
            .map(({ prop, value }) => `${prop}: ${value}`)
            .join("; "),
        );
      }
    }
  });
  return rules;
}

describe("Tailwind runtime color alpha support", () => {
  it("compiles platform-admin opacity classes against RGB token channels", async () => {
    const classes = [
      "bg-slate-900/50",
      "border-violet-600/30",
      "bg-aivo-primary/[0.03]",
      "text-slate-500",
      "bg-plane-100/40",
      "bg-violet-50",
      "bg-purple-100",
      "bg-indigo-200",
      "text-violet-300",
    ];
    const rules = await compile(classes);

    expect(rules.size).toBe(classes.length);
    expect(rules.get("bg-slate-900/50")).toContain("0.5");
    expect(rules.get("bg-slate-900/50")).toContain("--slate-900-rgb");
    expect(rules.get("border-violet-600/30")).toContain("0.3");
    expect(rules.get("border-violet-600/30")).toContain("--brand-600-rgb");
    expect(rules.get("bg-aivo-primary/[0.03]")).toContain("0.03");
    expect(rules.get("bg-aivo-primary/[0.03]")).toContain("--brand-600-rgb");
    expect(rules.get("text-slate-500")).toMatch(/--tw-text-opacity: 1|\/ 1/);
    expect(rules.get("text-slate-500")).toContain("--slate-500-rgb");
    expect(rules.get("bg-plane-100/40")).toContain("0.4");
    expect(rules.get("bg-plane-100/40")).toContain("--admin-plane-100-rgb");
    expect(rules.get("bg-violet-50")).toContain("--brand-50-rgb");
    expect(rules.get("bg-purple-100")).toContain("--brand-100-rgb");
    expect(rules.get("bg-indigo-200")).toContain("--brand-200-rgb");
    expect(rules.get("text-violet-300")).toContain("--brand-300-rgb");
  });
});
