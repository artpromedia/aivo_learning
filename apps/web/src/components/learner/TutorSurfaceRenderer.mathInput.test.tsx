// @vitest-environment jsdom
/**
 * AG1-6 (MI-10): TutorSurfaceRenderer `math_expression` input must have an
 * associated i18n accessible label (`<label htmlFor>`) and a format hint
 * ("Fractions like 3/4 are OK") linked via `aria-describedby`.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { TutorStageBeat } from "@/lib/contracts/types";
import { normalizeStageBeats } from "@/lib/tutor-stage/beatAdapter";
import enMessages from "../../../messages/en.json";
import { TutorSurfaceRenderer } from "./TutorSurfaceRenderer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const lookup = (obj: unknown, keyPath: string): string | undefined => {
      let cur = obj as Record<string, unknown> | undefined;
      for (const seg of keyPath.split(".")) {
        if (!cur || typeof cur !== "object") return undefined;
        cur = cur[seg] as Record<string, unknown> | undefined;
      }
      return typeof cur === "string" ? cur : undefined;
    };
    const t = (key: string) => lookup(enMessages, ns ? `${ns}.${key}` : key) ?? (ns ? `${ns}.${key}` : key);
    t.raw = (key: string) => t(key);
    return t;
  },
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("AG1-6 TutorSurfaceRenderer math_expression accessibility (MI-10)", () => {
  it("associates an i18n label and aria-describedby format hint with the math_expression input", () => {
    const [beat] = normalizeStageBeats([
      {
        id: "math-1",
        type: "math_expression",
        narration: "Write an equivalent fraction.",
        prompt: "What is 1/2 + 1/4?",
      } as TutorStageBeat,
    ]);

    act(() => {
      root.render(<TutorSurfaceRenderer beat={beat} onCapture={vi.fn()} />);
    });

    const input = container.querySelector("input") as HTMLInputElement | null;
    expect(input).toBeTruthy();
    expect(input!.id, "math_expression input must have an id").toBeTruthy();

    const label = Array.from(container.querySelectorAll("label")).find((l) => l.htmlFor === input!.id);
    expect(label, "math_expression input must have an associated <label htmlFor>").toBeTruthy();
    expect(label!.textContent?.trim()).toBe("Math answer");

    const describedBy = input!.getAttribute("aria-describedby");
    expect(describedBy, "math_expression input must have aria-describedby").toBeTruthy();
    const hint = document.getElementById(describedBy!);
    expect(hint, "aria-describedby target must exist").toBeTruthy();
    expect(hint!.textContent?.trim()).toBe("Fractions like 3/4 are OK");
  });

  it("provides mathExpressionLabel and mathExpressionHint in all 10 locales", () => {
    const messagesDir = path.resolve(__dirname, "../../../messages");
    for (const locale of ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"]) {
      const json = JSON.parse(readFileSync(path.join(messagesDir, `${locale}.json`), "utf8"));
      const stage = json.learner.lesson.stage as Record<string, unknown>;
      expect(stage.mathExpressionLabel, `${locale}.mathExpressionLabel`).toBeTruthy();
      expect(stage.mathExpressionHint, `${locale}.mathExpressionHint`).toBeTruthy();
      const keypad = stage.mathKeypad as Record<string, string> | undefined;
      expect(keypad, `${locale}.mathKeypad`).toBeTruthy();
      for (const k of ["keypadLabel", "divide", "decimal", "minus", "openParen", "closeParen", "fraction", "fractionLabel", "backspace"]) {
        expect(keypad?.[k], `${locale}.mathKeypad.${k}`).toBeTruthy();
        expect(keypad?.[k], `${locale}.mathKeypad.${k} has no em-dash`).not.toContain("—");
      }
    }
  });

  it("AG2-2 / S10 mounts shared MathKeypad and submits multi-digit fractions entered via keypad", () => {
    const onCapture = vi.fn();
    const [beat] = normalizeStageBeats([
      {
        id: "math-keypad-1",
        type: "math_expression",
        narration: "Enter a fraction.",
        prompt: "What is 1/2 + 1/4?",
      } as TutorStageBeat,
    ]);

    act(() => {
      root.render(<TutorSurfaceRenderer beat={beat} onCapture={onCapture} />);
    });

    const keypad = container.querySelector('[data-testid="tutor-math-keypad"]');
    expect(keypad, "shared MathKeypad must mount on math_expression surface").toBeTruthy();

    const submit = container.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const input = container.querySelector("input") as HTMLInputElement;

    // M7: unfinished fraction ("□/□", "12/□", "12/") cannot be submitted
    act(() => {
      container.querySelector<HTMLButtonElement>('button[data-key="fraction"]')?.click();
      container.querySelector<HTMLButtonElement>('button[data-key="1"]')?.click();
      container.querySelector<HTMLButtonElement>('button[data-key="2"]')?.click();
    });
    expect(input.value).toBe("12/□");
    expect(submit.disabled).toBe(true);
    act(() => {
      container.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onCapture).not.toHaveBeenCalled();

    act(() => {
      container.querySelector<HTMLButtonElement>('button[data-key="/"]')?.click();
    });
    expect(input.value).toBe("12/");
    expect(submit.disabled).toBe(true);
    act(() => {
      container.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onCapture).not.toHaveBeenCalled();

    act(() => {
      container.querySelector<HTMLButtonElement>('button[data-key="5"]')?.click();
    });
    expect(input.value).toBe("12/5");
    expect(submit.disabled).toBe(false);

    act(() => submit.click());
    expect(onCapture).toHaveBeenCalledWith({ kind: "math", value: "12/5" });
  });
});

