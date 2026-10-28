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
  it("compiles representative opacity and plain classes against RGB token channels", async () => {
    const classes = [
      "bg-slate-900/50",
      "border-violet-600/30",
      "bg-primary/10",
      "bg-primary/[0.03]",
      "border-primary-light/60",
      "text-slate-500",
      "bg-canvas/50",
      "bg-surface/60",
      "bg-ws-panel/40",
      "text-ink/70",
      "text-muted/80",
      "border-default/60",
      "border-subtle/70",
      "bg-violet-50",
      "bg-purple-100",
      "bg-indigo-200",
      "text-violet-300",
    ];
    const rules = await compile(classes);

    expect(rules.size).toBe(classes.length);
    expect(rules.get("bg-slate-900/50")).toContain("rgb(var(--slate-900-rgb) / 0.5)");
    expect(rules.get("border-violet-600/30")).toContain(
      "rgb(var(--brand-600-rgb) / 0.3)",
    );
    expect(rules.get("bg-primary/10")).toContain("rgb(var(--aivo-primary-rgb) / 0.1)");
    expect(rules.get("bg-primary/[0.03]")).toContain(
      "rgb(var(--aivo-primary-rgb) / 0.03)",
    );
    expect(rules.get("border-primary-light/60")).toContain(
      "rgb(var(--aivo-primary-light-rgb) / 0.6)",
    );
    expect(rules.get("text-slate-500")).toMatch(/--tw-text-opacity: 1|\/ 1/);
    expect(rules.get("text-slate-500")).toContain("--slate-500-rgb");
    expect(rules.get("bg-canvas/50")).toContain("rgb(var(--canvas-rgb) / 0.5)");
    expect(rules.get("bg-surface/60")).toContain("rgb(var(--aivo-surface-rgb) / 0.6)");
    expect(rules.get("bg-ws-panel/40")).toContain(
      "rgb(var(--workspace-panel-rgb) / 0.4)",
    );
    expect(rules.get("text-ink/70")).toContain("rgb(var(--ink-rgb) / 0.7)");
    expect(rules.get("text-muted/80")).toContain("rgb(var(--fg-3-rgb) / 0.8)");
    expect(rules.get("border-default/60")).toContain(
      "rgb(var(--border-default-rgb) / 0.6)",
    );
    expect(rules.get("border-subtle/70")).toContain(
      "rgb(var(--border-subtle-rgb) / 0.7)",
    );
    expect(rules.get("bg-violet-50")).toContain("--brand-50-rgb");
    expect(rules.get("bg-purple-100")).toContain("--brand-100-rgb");
    expect(rules.get("bg-indigo-200")).toContain("--brand-200-rgb");
    expect(rules.get("text-violet-300")).toContain("--brand-300-rgb");
  });
});
