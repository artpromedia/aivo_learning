// @vitest-environment jsdom
/**
 * FE-T1: number fields render as text inputs (inputMode="decimal") so locale
 * digits and decimal commas can be typed. The word-problem callers feed the
 * parsed number back as the controlled value, so the field must keep the
 * learner's in-progress text ("2.", "-", "2,") instead of replacing it with
 * the parse of an unfinished entry.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { num } from "@/lib/comprehension-language/wordProblem";
import { DomainTextField } from "./domainKit";

function NumberHarness({ onValue }: { onValue: (n: number | null) => void }) {
  const [n, setN] = React.useState<number | null>(null);
  return (
    <DomainTextField
      register="g35"
      label="Answer"
      type="number"
      value={n == null ? "" : String(n)}
      onChange={(raw) => {
        const parsed = num(raw);
        setN(parsed);
        onValue(parsed);
      }}
    />
  );
}

const field = () => document.body.querySelector('input[aria-label="Answer"]') as HTMLInputElement;

function typeChars(el: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  let current = el.value;
  for (const ch of Array.from(text)) {
    current += ch;
    act(() => {
      setter.call(el, current);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    current = el.value;
  }
}

let mounted: { unmount(): void } | null = null;
afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

async function render() {
  const values: Array<number | null> = [];
  mounted = await renderWithIntl(<NumberHarness onValue={(v) => values.push(v)} />);
  return values;
}

describe("DomainTextField number entry", () => {
  it.each([
    ["2.5", 2.5],
    ["-3", -3],
    ["2,5", 2.5],
    ["١٢", 12],
    ["٢٫٥", 2.5],
  ])("keeps the learner's text while typing %s", async (typed, expected) => {
    const values = await render();
    act(() => field().focus());
    typeChars(field(), typed);
    expect(field().value).toBe(typed);
    expect(values.at(-1)).toBe(expected);
  });

  it("shows the stored value once the learner leaves the field", async () => {
    await render();
    act(() => field().focus());
    typeChars(field(), "2.");
    expect(field().value).toBe("2.");
    act(() => field().blur());
    expect(field().value).toBe("2");
  });

  it("uses a text input with a decimal keypad", async () => {
    await render();
    expect(field().type).toBe("text");
    expect(field().inputMode).toBe("decimal");
  });
});
