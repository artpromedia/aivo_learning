import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NATIVE_TOKENS as native } from "./generated/tokens";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = (path: string) => source(`../../../apps/${path}`);
const web = app("web/src/app/globals.css");
const admin = app("platform-admin/src/app/globals.css");

describe("Shared client treatments", () => {
  it("serves the approved Inter and Arabic weights locally on both websites", () => {
    const shared = source("./approved-frontend.css");
    expect(shared).toContain('@import "./fonts/faces.css"');
    const faces = source("./fonts/faces.css");
    for (const client of ["web", "platform-admin"]) {
      expect(app(`${client}/src/app/layout.tsx`)).toContain("@aivo/design-tokens/approved-frontend.css");
    }
    for (const name of ["inter", "inter-bold", "arabic", "arabic-bold"]) {
      expect(faces).toContain(`url("./${name}.woff2")`);
      expect(readFileSync(new URL(`./fonts/${name}.woff2`, import.meta.url)).toString("ascii", 0, 4)).toBe("wOF2");
    }
    expect(faces).not.toMatch(/https?:/);
  });

  it("limits the web root to the optional learner faces and monospace", () => {
    const layout = app("web/src/app/layout.tsx");
    const sources = [...layout.matchAll(/["']\.\/fonts\/([^"']+)\.woff2["']/g)].map((match) => match[1]);
    expect(sources.sort()).toEqual([
      "atkinson-hyperlegible-400",
      "atkinson-hyperlegible-700",
      "fredoka",
      "jetbrains-mono",
      "nunito",
    ]);
    for (const name of ["fredoka", "nunito", "jetbrains", "atkinsonHyperlegible"]) {
      expect(layout).toContain(`${name}.variable`);
    }
    expect(layout).not.toMatch(/(?:manrope|dmSans|quicksand)\.variable/);
  });

  it("resolves legacy stage font variables at the root and inside reading preferences", () => {
    const rules = web.replace(/\/\*[\s\S]*?\*\//g, "").split("}");
    for (const selector of [
      ":root",
      '[data-learner-type="rounded"]',
      '[data-learner-reading-surface="dyslexia"]',
    ]) {
      const declarations = rules
        .filter((rule) => rule.split("{")[0]?.split(",").some((part) => part.trim() === selector))
        .join("\n");
      expect(declarations).toContain("--font-manrope: var(--font-heading)");
      expect(declarations).toContain("--font-dm-sans: var(--font-body)");
    }
  });

  it("keeps rounded and reading options separate from learner motion settings", () => {
    expect(web).toContain("[data-learner-type=\"rounded\"]");
    expect(web).toContain("--font-heading: var(--font-rounded-heading)");
    expect(web).toContain("--font-body: var(--font-rounded)");
    expect(web).toContain("--font-heading: var(--font-reading)");
    expect(web).toContain("[data-low-stimulation=\"true\"]");
    expect(web).toContain("var(--learner-letter-spacing");
  });

  it("keeps learner Start violet even when the saved shell is theme-warm", () => {
    // Today and Mission use the older action-primary class inside LearnerAppShell.
    const shell = app("web/src/components/learner/LearnerAppShell.tsx");
    expect(shell).toContain("data-learner-shell");
    const learnerRules = web.match(/:root\[data-workspace-theme\] :is\(\[data-learner-shell\][^{]+\{([^}]+)\}/);
    expect(learnerRules, "missing learner action override").not.toBeNull();
    expect(learnerRules?.[0]).toContain("[data-learner-lesson-shell]");
    expect(learnerRules?.[0]).toContain("[data-learner-studio-surface]");
    expect(learnerRules?.[0]).toContain("[data-learner-shell] .action-primary[data-primary-action]");
    for (const suffix of ["", "-rgb", "-alpha"]) {
      expect(learnerRules?.[1]).toContain(`--action-bg${suffix}: var(--access-accent${suffix})`);
    }
    expect(learnerRules?.[1]).toContain("--action-fg: var(--fg-inverse)");
    expect(learnerRules?.[1]).not.toMatch(/--(?:session|status|stage-color)-/);
    expect(native.access.accent).toBe("#6331C8");
  });

  it("keeps the operator focus ring distinct from the adult action in both layouts", () => {
    const panel = app("platform-admin/src/app/control-plane.css");
    for (const sheet of [admin, panel]) {
      expect(sheet).toContain("--focus-ring-color: var(--access-focus)");
      expect(sheet).not.toContain("--font-dm-sans");
    }
    expect(admin).toContain("--action-bg: var(--access-adult-action)");
    expect(panel).toContain("5px var(--focus-ring-color)");
    expect(panel).toContain("solid Highlight");
  });

  it("keeps native reading and size settings on the generated tokens", () => {
    const theme = app("mobile/src/theme.ts");
    expect(theme).toContain("DYSLEXIA_FONT = T.fontReading");
    expect(theme).toContain("ROUNDED_FONT = T.fontRounded");
    expect(theme).toContain("T.register[register].target");
    expect(native.type.bodyMinAdult).toBeGreaterThanOrEqual(16);
    expect(native.type.bodyMinLearner).toBeGreaterThanOrEqual(18);
    expect(native.target.tabLearner).toBeGreaterThanOrEqual(native.access.learnerTarget);
    for (const radius of [native.radius, native.radiusWarm]) {
      expect(radius.card).toBe(native.access.cardRadius);
      expect(radius.action).toBe(native.access.buttonRadius);
    }
  });
});
