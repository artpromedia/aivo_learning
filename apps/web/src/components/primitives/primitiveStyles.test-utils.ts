import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "postcss";
import { expect } from "vitest";
import styles from "./Primitives.module.css";

const sheet = parse(
  readFileSync(resolve("src/components/primitives/Primitives.module.css"), "utf8"),
);
const tokens = parse(
  readFileSync(resolve("../../packages/design-tokens/src/generated/tokens.css"), "utf8"),
);

// jsdom cannot toggle system media or evaluate max() with custom properties.
// Check the declarations that match the mounted element and its real ancestors.
export function rule(target: Element, property: string, media?: string) {
  const matches: string[] = [];
  sheet.walkRules((r) => {
    const group = r.parent;
    if (
      media
        ? group?.type !== "atrule" || group.name !== "media" || group.params !== `(${media})`
        : group?.type !== "root"
    )
      return;
    if (!r.nodes.some((node) => node.type === "decl" && node.prop === property)) return;
    for (const selector of r.selectors) {
      if (property === "outline" && !selector.endsWith(":focus-visible")) continue;
      // Resolve CSS Modules' local class names just as the component import does.
      const local = selector.replace(
        /:global\(([^)]+)\)|\.([\w-]+)/g,
        (_, global: string, name: string) => global ?? `.${styles[name]}`,
      );
      if (target.matches(local.replace(/:focus-visible$/, ""))) {
        r.walkDecls(property, (decl) => {
          matches.push(decl.value);
        });
        break;
      }
    }
  });
  return matches;
}

export function expectButtonTarget(button: HTMLButtonElement, register: "adult" | "learner") {
  expect(button.dataset.primitive).toBe("Button");
  expect(button.dataset.size).toBe("md");
  for (const axis of ["min-block-size", "min-inline-size"]) {
    expect(rule(button, axis).at(-1)).toBe("var(--primitive-target)");
  }
  expect(rule(button, "--primitive-target").at(-1)).toBe(
    "max(var(--primitive-floor), var(--learner-min-target, 0px))",
  );
  const token = `--access-${register}-target`;
  expect(rule(button, "--primitive-floor").at(-1)).toBe(`var(${token})`);
  let floor = "";
  tokens.walkRules(":root", (root) => {
    root.walkDecls(token, (decl) => {
      floor = decl.value;
    });
  });
  expect(floor).toMatch(/^\d+px$/);
  expect(parseInt(floor, 10)).toBeGreaterThanOrEqual(register === "adult" ? 44 : 64);
}
