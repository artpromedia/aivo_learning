// @vitest-environment jsdom
/**
 * AG2 (CS1): Atkinson Hyperlegible dyslexia font end-to-end verification.
 *
 * Locks:
 *  1. Real Atkinson Hyperlegible WOFF2 files (400 & 700) and SIL OFL 1.1
 *     license file are shipped in apps/web/src/app/fonts and loaded in layout.tsx.
 *  2. The contract's dyslexia sentinel resolves to the shipped Atkinson
 *     Hyperlegible stack (no unshipped OpenDyslexic claim).
 *  3. Lesson shell, Stage, Studio, Homework and Calm all apply
 *     --learner-font-family, --learner-letter-spacing and --learner-line-height.
 *  4. Web lesson-shell store reads dyslexiaFriendlyFont -> dyslexia_font token
 *     and renderProfile.dyslexiaFont without conflating it into largeText.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as fs from "node:fs";
import * as path from "node:path";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, afterEach, vi } from "vitest";
import { getTutorShell, standardRenderProfile } from "@aivo/lesson-shell/server";
import { ACCESSIBILITY_DEFAULTS } from "@aivo/accessibility-contract";
import {
  WEB_DYSLEXIA_FONT_STACK,
  readingPrefCssVars,
  readingSurfaceStyle,
} from "./accessibility-profile";
import {
  learnerSupportTokensFromPrefs,
  mergeLearnerDeliveryPrefsIntoRenderProfile,
} from "@/server/services/lesson-shell/store";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const { StepVisualView } = await import("@/components/learner/lesson-shell/StepVisualView");

const APP_ROOT = path.resolve(__dirname, "../../..");

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe("AG2 — Atkinson Hyperlegible font assets and layout wiring", () => {
  it("ships Atkinson Hyperlegible 400/700 WOFF2 files and SIL OFL 1.1 license", () => {
    const fontsDir = path.join(APP_ROOT, "src/app/fonts");
    const f400 = path.join(fontsDir, "atkinson-hyperlegible-400.woff2");
    const f700 = path.join(fontsDir, "atkinson-hyperlegible-700.woff2");
    const license = path.join(fontsDir, "ATKINSON-HYPERLEGIBLE-OFL.txt");

    expect(fs.statSync(f400).size).toBeGreaterThan(10_000);
    expect(fs.statSync(f700).size).toBeGreaterThan(10_000);
    expect(fs.readFileSync(license, "utf8")).toContain("SIL Open Font License");

    const layoutSrc = fs.readFileSync(path.join(APP_ROOT, "src/app/layout.tsx"), "utf8");
    expect(layoutSrc).toContain("atkinson-hyperlegible-400.woff2");
    expect(layoutSrc).toContain("atkinson-hyperlegible-700.woff2");
    expect(layoutSrc).toContain("--font-atkinson-hyperlegible");
    expect(layoutSrc).toContain("atkinsonHyperlegible.variable");
  });

  it("resolves the dyslexia sentinel to shipped Atkinson Hyperlegible without OpenDyslexic", () => {
    const vars = readingPrefCssVars({ largeText: false, dyslexiaFriendlyFont: true });
    expect(vars["--learner-font-family"]).toBe(WEB_DYSLEXIA_FONT_STACK);
    expect(vars["--learner-font-family"]).toContain("--font-atkinson-hyperlegible");
    expect(vars["--learner-font-family"]).toContain("Atkinson Hyperlegible");
    expect(vars["--learner-font-family"]).not.toContain("OpenDyslexic");
    expect(vars["--learner-letter-spacing"]).toBe("0.03em");
    expect(vars["--learner-line-height"]).toBe("1.7");

    const style = readingSurfaceStyle(vars);
    expect(style.fontFamily).toBe("var(--learner-font-family, inherit)");
    expect(style.letterSpacing).toBe("var(--learner-letter-spacing, normal)");
    expect(style.lineHeight).toBe("var(--learner-line-height, inherit)");
  });

  it("applies learner reading vars in globals.css and LearnerStageFrame.module.css", () => {
    const globalsCss = fs.readFileSync(path.join(APP_ROOT, "src/app/globals.css"), "utf8");
    expect(globalsCss).toContain('[data-learner-reading-surface="dyslexia"]');
    expect(globalsCss).toContain("var(--learner-font-family");
    expect(globalsCss).toContain("var(--learner-letter-spacing");
    expect(globalsCss).toContain("var(--learner-line-height");

    const stageCss = fs.readFileSync(
      path.join(APP_ROOT, "src/components/learner/stage/LearnerStageFrame.module.css"),
      "utf8",
    );
    expect(stageCss).toContain("var(--learner-font-family");
    expect(stageCss).toContain("var(--learner-letter-spacing");
    expect(stageCss).toContain("var(--learner-line-height");
  });
});

describe("AG2 — web lesson-shell store reads dyslexiaFriendlyFont", () => {
  it("maps dyslexiaFriendlyFont to dyslexia_font without conflating into large_text", () => {
    const tokens = learnerSupportTokensFromPrefs({
      ...ACCESSIBILITY_DEFAULTS,
      dyslexiaFriendlyFont: true,
      largeText: false,
    });
    expect(tokens).toContain("dyslexia_font");
    expect(tokens).not.toContain("large_text");
  });

  it("merges dyslexiaFriendlyFont onto RenderProfile separately from largeText", () => {
    const base = standardRenderProfile();
    const merged = mergeLearnerDeliveryPrefsIntoRenderProfile(base, {
      ...ACCESSIBILITY_DEFAULTS,
      dyslexiaFriendlyFont: true,
      largeText: false,
    });
    expect(merged.dyslexiaFont).toBe(true);
    expect(merged.largeText).toBe(false);
    expect(merged.supports).toContain("Easy-read letters");
  });
});

describe("AG2 — StepVisualView passage renders Atkinson Hyperlegible when enabled", () => {
  it("applies Atkinson Hyperlegible fontFamily, letterSpacing and lineHeight", () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root!.render(
        <StepVisualView
          visual={{ type: "passage", sentences: ["The fox jumped over the log."] }}
          tutor={getTutorShell("sage")!}
          revealClues={false}
          largeText={false}
          dyslexiaDefault={true}
        />,
      );
    });
    const p = container.querySelector("p")!;
    expect(p).toBeTruthy();
    expect(p.style.fontFamily).toContain("Atkinson Hyperlegible");
    expect(p.style.letterSpacing).toContain("--learner-letter-spacing");
    expect(p.style.lineHeight).toContain("--learner-line-height");
  });
});

describe("AG2 / CC2 parity — web lesson store matches render-settings-parity.json", () => {
  const fixturePath = path.resolve(
    APP_ROOT,
    "../../packages/accessibility-contract/fixtures/render-settings-parity.json",
  );
  const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as {
    cases: Array<{
      name: string;
      prefs: Record<string, unknown> | null;
      sensory: { visual?: string | null; auditory?: string | null; mode?: string | null } | null;
      expected: {
        dyslexiaFont: boolean;
        lowStimulation: boolean;
        hapticsEnabled: boolean;
        extraHints: boolean;
      };
    }>;
  };

  it.each(fixture.cases)("case: $name", ({ prefs, sensory, expected }) => {
    const merged = mergeLearnerDeliveryPrefsIntoRenderProfile(
      standardRenderProfile(),
      ACCESSIBILITY_DEFAULTS,
      { rawPrefs: prefs, sensory },
    );
    expect({
      dyslexiaFont: Boolean(merged.dyslexiaFont),
      lowStimulation: Boolean(merged.lowStimulation),
      hapticsEnabled: Boolean(merged.hapticsEnabled),
      extraHints: Boolean(merged.extraHints),
    }).toEqual(expected);
  });
});
