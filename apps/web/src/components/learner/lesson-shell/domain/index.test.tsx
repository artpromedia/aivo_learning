// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import {
  DomainTaskPanel,
  FourTrackProgress,
  LanguagePairChips,
  ConstructSwapBanner,
} from "./index";
import type { Step } from "@aivo/lesson-shell";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

const step = (schema: string, payload: Record<string, unknown> = {}) =>
  ({ domainTask: { schema, construct: "c1", scored: true, payload } }) as unknown as Step;

describe("DomainTaskPanel", () => {
  it("renders nothing when the step has no domainTask", async () => {
    r = await renderWithIntl(<DomainTaskPanel step={{ id: "s1" } as unknown as Step} onRespond={vi.fn()} />);
    expect(r.container.querySelector("[data-testid]")).toBeNull();
  });

  it("unknown schema renders the honest generic fallback, not an error", async () => {
    const onRespond = vi.fn();
    r = await renderWithIntl(<DomainTaskPanel step={step("NOPE@v1")} onRespond={onRespond} />);
    expect(r.container.querySelector('[data-testid="domain-generic"]')).toBeTruthy();
    expect(r.container.textContent).toContain("general practice");
  });

  it("LING-R surface: read track, no read-aloud offered", async () => {
    r = await renderWithIntl(
      <DomainTaskPanel step={step("LING-R@v1", { passage: "Hola mundo", readAloudOff: true })} onRespond={vi.fn()} />,
    );
    expect(r.container.querySelector('[data-testid="lingua-surface"]')!.getAttribute("data-track")).toBe("read");
    expect(r.container.textContent).toContain("no read-aloud");
  });

  it("LING-S surface shows the rubric note and sends domainResponse on check", async () => {
    const onRespond = vi.fn();
    r = await renderWithIntl(<DomainTaskPanel step={step("LING-S@v1", { prompt: "Say hola" })} onRespond={onRespond} />);
    const input = r.container.querySelector('[data-testid="lingua-answer"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, "hola");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    (r.container.querySelector("button") as HTMLButtonElement).click();
    expect(onRespond).toHaveBeenCalledWith({ text: "hola" });
  });

  it("NOVA-RATIO renders the table with editable cells", async () => {
    r = await renderWithIntl(
      <DomainTaskPanel step={step("NOVA-RATIO@v1", { rows: [{ cells: [2, 4, null] }] })} onRespond={vi.fn()} />,
    );
    expect(r.container.querySelector('[data-testid="nova-ratio"]')).toBeTruthy();
    expect(r.container.querySelector("input")).toBeTruthy();
  });
});

describe("Lingua sub-components", () => {
  it("LanguagePairChips names both languages", async () => {
    r = await renderWithIntl(<LanguagePairChips instruction="English" target="Spanish" />);
    expect(r.container.textContent).toContain("English");
    expect(r.container.textContent).toContain("Spanish");
  });

  it("FourTrackProgress keeps the four tracks separate", async () => {
    r = await renderWithIntl(<FourTrackProgress tracks={{ listen: 40, read: null, speak: 10, write: null }} />);
    const tracks = r.container.querySelectorAll("[data-track]");
    expect(tracks.length).toBe(4);
    expect(r.container.textContent).toContain("40%");
    expect(r.container.textContent).not.toMatch(/total|overall/i);
  });

  it("ConstructSwapBanner names the swap", async () => {
    r = await renderWithIntl(<ConstructSwapBanner from="speaking" to="writing" />);
    expect(r.container.textContent).toContain("writing");
  });
});
