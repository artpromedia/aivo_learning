// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MathKeypad } from "./MathKeypad.js";
import {
  applyMathKeypadKey,
  getMathKeypadGridKeys,
  hasUnfilledMathSlot,
  MATH_KEYPAD_KEYS,
  mathKeypadTargetPx,
  type MathKeypadKeyId,
} from "./mathKeypadModel.js";
import type { RegisterScanTarget, ScanTargetMeta } from "./scanTarget.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
  vi.restoreAllMocks();
});

describe("mathKeypadModel (AG2-2 / S10 / M7)", () => {
  it("computes target size floors for adults (>= 44px), learner registers (>= 64px), prek2 (72px), and scaled stages", () => {
    expect(mathKeypadTargetPx("adult")).toBe(44);
    expect(mathKeypadTargetPx("learner")).toBe(64);
    expect(mathKeypadTargetPx("learner", "g35")).toBe(64);
    expect(mathKeypadTargetPx("learner", "g68")).toBe(64);
    expect(mathKeypadTargetPx("learner", "g912")).toBe(64);
    expect(mathKeypadTargetPx("learner", "prek2")).toBe(72);
    // Counter-scaled inside a 0.5x stage stays >= 64px effective size.
    expect(mathKeypadTargetPx("learner", "g35", 0.5) * 0.5).toBeGreaterThanOrEqual(64);
  });

  it("keeps caret in the numerator until / is pressed (S10) and builds multi-character numerators and denominators", () => {
    const typeKeys = (keys: readonly MathKeypadKeyId[], initial = "") =>
      keys.reduce((acc, k) => applyMathKeypadKey(acc, k), initial);

    // S10 regression cases: multi-digit numerator and negative numerator stay in numerator until "/"
    expect(typeKeys(["fraction"])).toBe("□/□");
    expect(typeKeys(["fraction", "1", "2", "5"])).toBe("125/□");
    expect(typeKeys(["fraction", "1", "2", "/", "5"])).toBe("12/5");
    expect(typeKeys(["fraction", "1", "2", "/", "3", "4"])).toBe("12/34");
    expect(typeKeys(["fraction", "−", "3", "4"])).toBe("-34/□");
    expect(typeKeys(["fraction", "−", "3", "/", "4"])).toBe("-3/4");
    expect(typeKeys(["fraction", "3", "/", "4"])).toBe("3/4");
    expect(typeKeys(["fraction", "3", "/", "4", "backspace"])).toBe("3/");
    expect(typeKeys(["fraction", "1", "2", "backspace"])).toBe("1/□");
    expect(typeKeys(["fraction", "1", "backspace"])).toBe("□/□");
    expect(typeKeys(["fraction", "backspace"])).toBe("");

    // Prefix whole number + fraction key advances straight to denominator
    expect(typeKeys(["1", "2", "fraction"])).toBe("12/");
    expect(typeKeys(["1", "2", "fraction", "5"])).toBe("12/5");
    expect(typeKeys(["1", "2", "fraction", "5", "6"])).toBe("12/56");
    expect(typeKeys(["1", "2", "fraction", "backspace"])).toBe("12");

    // Decimals, negatives, and parentheses
    expect(typeKeys(["−", "0", ".", "7", "5"])).toBe("-0.75");
    expect(typeKeys(["(", "−", "3", ")", "/", "4"])).toBe("(-3)/4");

    // Unfinished fractions are flagged by hasUnfilledMathSlot (M7 / E1)
    expect(hasUnfilledMathSlot("□/□")).toBe(true);
    expect(hasUnfilledMathSlot("3/□")).toBe(true);
    expect(hasUnfilledMathSlot("12/□")).toBe(true);
    expect(hasUnfilledMathSlot("12/")).toBe(true);
    expect(hasUnfilledMathSlot("/5")).toBe(true);
    expect(hasUnfilledMathSlot("-/34")).toBe(true);
    expect(hasUnfilledMathSlot("./5")).toBe(true);
    expect(hasUnfilledMathSlot("3/-")).toBe(true);
    expect(hasUnfilledMathSlot("3/.")).toBe(true);
    expect(hasUnfilledMathSlot("1/2/3")).toBe(true);
    expect(hasUnfilledMathSlot("12/5")).toBe(false);
    expect(hasUnfilledMathSlot("-3/4")).toBe(false);
    expect(hasUnfilledMathSlot("")).toBe(false);

    // E1: fraction and "/" must not follow a bare sign or decimal point
    expect(typeKeys(["−", "fraction", "3", "4"])).toBe("-34");
    expect(typeKeys([".", "fraction", "5"])).toBe(".5");
    expect(typeKeys(["−", ".", "fraction", "5"])).toBe("-.5");
    expect(typeKeys(["−", "/", "3", "4"])).toBe("-34");
    expect(typeKeys([".", "/", "5"])).toBe(".5");
  });

  it("omits unsupported fraction and bracket keys when capabilities restrict them (M7)", () => {
    const decimalOnly = getMathKeypadGridKeys({ fractions: false, parentheses: false });
    const ids = decimalOnly.map((k) => k.id);
    expect(ids).not.toContain("/");
    expect(ids).not.toContain("fraction");
    expect(ids).not.toContain("(");
    expect(ids).not.toContain(")");
    expect(ids).toEqual(expect.arrayContaining(["0", "1", "9", "−", "."]));
  });
});

describe("MathKeypad web component (AG2-2)", () => {
  it("renders 0-9, /, ., −, (, ), fraction template, and backspace with >= 64px learner keys and >= 44px adult keys", () => {
    const pressed: MathKeypadKeyId[] = [];
    act(() => {
      root.render(<MathKeypad audience="learner" register="g35" onKey={(k) => pressed.push(k)} />);
    });

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
    expect(buttons).toHaveLength(17);
    const keyIds = buttons.map((b) => b.getAttribute("data-key"));
    expect(keyIds).toEqual(MATH_KEYPAD_KEYS.map((k) => k.id));

    for (const btn of buttons) {
      expect(parseFloat(btn.style.minHeight)).toBeGreaterThanOrEqual(64);
      expect(parseFloat(btn.style.minWidth)).toBeGreaterThanOrEqual(64);
      expect(btn.getAttribute("aria-label")).toBeTruthy();
    }

    act(() => {
      container.querySelector<HTMLButtonElement>('button[data-key="3"]')?.click();
      container.querySelector<HTMLButtonElement>('button[data-key="/"]')?.click();
      container.querySelector<HTMLButtonElement>('button[data-key="4"]')?.click();
      container.querySelector<HTMLButtonElement>('button[data-key="backspace"]')?.click();
    });
    expect(pressed).toEqual(["3", "/", "4", "backspace"]);

    // Adult audience uses >= 44px floor
    act(() => {
      root.render(<MathKeypad audience="adult" onKey={vi.fn()} />);
    });
    const adultButtons = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
    for (const btn of adultButtons) {
      expect(parseFloat(btn.style.minHeight)).toBeGreaterThanOrEqual(44);
      expect(parseFloat(btn.style.minWidth)).toBeGreaterThanOrEqual(44);
    }
  });

  it("registers every key in deterministic row-major switch-scan order with translated labels", () => {
    const registered: ScanTargetMeta[] = [];
    const registerScanTarget: RegisterScanTarget = (_node, meta) => {
      registered.push(meta);
      return () => {};
    };
    const onKey = vi.fn();

    act(() => {
      root.render(
        <MathKeypad
          onKey={onKey}
          registerScanTarget={registerScanTarget}
          labels={{
            keypadLabel: "Teclado de matemáticas",
            divide: "Dividir",
            minus: "Menos",
            decimal: "Punto decimal",
            openParen: "Abrir paréntesis",
            closeParen: "Cerrar paréntesis",
            fraction: "Fracción",
            fractionLabel: "Plantilla de fracción",
            backspace: "Borrar",
          }}
        />,
      );
    });

    expect(registered).toHaveLength(17);
    expect(registered.map((r) => r.id)).toEqual(
      MATH_KEYPAD_KEYS.map((k) => `math-keypad-${k.actionIdSuffix}`),
    );
    expect(registered[3]?.label).toBe("Dividir");
    expect(registered[15]?.label).toBe("Plantilla de fracción");
    expect(registered[16]?.label).toBe("Borrar");

    // Activating a scan target invokes the same callback as clicking.
    act(() => registered[15]!.activate());
    expect(onKey).toHaveBeenCalledWith("fraction");
  });
});
