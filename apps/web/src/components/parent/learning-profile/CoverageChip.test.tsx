// @vitest-environment jsdom
/**
 * CoverageChip — render-level coverage honesty (D01 03 / 24):
 *   • each of the eight served states renders its own visible label and an
 *     aria-description with its meaning (text, never colour alone);
 *   • derived chips (stale, sources differ) qualify counted evidence only;
 *   • ELA renders the two-part label, never one averaged word;
 *   • no coverage state is ever red (red is reserved for service failure);
 *   • every label and meaning resolves in every locale catalog.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
import { COVERAGE_STATES, type CoverageState } from "@aivo/aivo-intelligence-contracts";
import enMessages from "../../../../messages/en.json";
import { WEB_LOCALES, messagesFor, renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { CoverageChip } from "./CoverageChip";

const copy = enMessages.parent.learningProfile.fourAreas;

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

async function chip(props: React.ComponentProps<typeof CoverageChip>) {
  r?.unmount();
  r = await renderWithIntl(<CoverageChip {...props} />);
  const el = r.container.querySelector("[data-coverage]") as HTMLElement;
  return {
    el,
    text: el.textContent ?? "",
    kind: el.getAttribute("data-coverage"),
    description: el.getAttribute("aria-description"),
    errors: r.intlErrors,
  };
}

const EXPECTED: Record<CoverageState, { label: string; meaning: string; tone: string }> = {
  not_started: { label: "Not started", meaning: copy.coverageMeaning.notStarted, tone: "bg-slate-100" },
  assessing: { label: "Assessing", meaning: copy.coverageMeaning.assessing, tone: "bg-violet-50" },
  sufficient: { label: "Sufficient evidence", meaning: copy.coverageMeaning.sufficient, tone: "bg-emerald-50" },
  provisional: { label: "Provisional", meaning: copy.coverageMeaning.provisional, tone: "bg-amber-50" },
  insufficient: { label: "Not enough evidence", meaning: copy.coverageMeaning.insufficient, tone: "bg-amber-50" },
  inaccessible: { label: "Inaccessible on device", meaning: copy.coverageMeaning.inaccessible, tone: "bg-orange-50" },
  unsupported: { label: "Unsupported", meaning: copy.coverageMeaning.unsupported, tone: "bg-orange-50" },
  deferred: { label: "Deferred", meaning: copy.coverageMeaning.deferred, tone: "bg-orange-50" },
};

describe("CoverageChip — the eight served states", () => {
  it.each(COVERAGE_STATES)("%s: visible label, aria-description meaning, palette tone", async (state) => {
    const c = await chip({ state });
    expect(c.kind).toBe(state);
    expect(c.text).toBe(EXPECTED[state].label);
    expect(c.description).toBe(EXPECTED[state].meaning);
    expect(c.el.className).toContain(EXPECTED[state].tone);
    expect(c.el.className).not.toMatch(/\bred-|#[0-9a-f]{3,8}/i);
    expect(c.errors).toEqual([]);
  });

  it("every state has a distinct label (no two states read alike)", () => {
    const labels = COVERAGE_STATES.map((s) => EXPECTED[s].label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("CoverageChip — derived chips", () => {
  it("stale evidence over a counted state, with its own meaning", async () => {
    const c = await chip({ state: "sufficient", stale: true });
    expect([c.kind, c.text, c.description]).toEqual(["stale", "Stale evidence", copy.coverageMeaning.stale]);
    expect(c.el.className).toContain("bg-amber-50");
  });

  it("sources differ over a counted state", async () => {
    const c = await chip({ state: "provisional", sourcesDiffer: true });
    expect([c.kind, c.text, c.description]).toEqual(["sources_differ", "Sources differ", copy.coverageMeaning.sourcesDiffer]);
    expect(c.el.className).toContain("bg-orange-50");
  });

  it("never claims stale evidence for an area that has none", async () => {
    const c = await chip({ state: "not_started", stale: true, sourcesDiffer: true });
    expect([c.kind, c.text]).toEqual(["not_started", "Not started"]);
  });
});

describe("CoverageChip — ELA two-part label", () => {
  it("names both subdomains, never one averaged word", async () => {
    const c = await chip({
      state: "provisional",
      subdomains: [
        { key: "reading", state: "sufficient" },
        { key: "writing", state: "provisional" },
      ],
    });
    expect(c.text).toBe("Reading: Sufficient evidence · Writing: Provisional");
    expect(c.kind).toBe("provisional");
    expect(c.description).toBe(copy.coverageMeaning.provisional);
    expect(c.errors).toEqual([]);
  });

  it("a writing subdomain that has not started stays visible as such", async () => {
    const c = await chip({
      state: "not_started",
      subdomains: [
        { key: "reading", state: "provisional" },
        { key: "writing", state: "not_started" },
      ],
    });
    expect(c.text).toBe("Reading: Provisional · Writing: Not started");
  });
});

describe("CoverageChip — every locale carries every label and meaning", () => {
  it.each(WEB_LOCALES)("%s", async (locale) => {
    const messages = await messagesFor(locale);
    const cases: Array<React.ComponentProps<typeof CoverageChip>> = [
      ...COVERAGE_STATES.map((state) => ({ state })),
      { state: "sufficient", stale: true },
      { state: "sufficient", sourcesDiffer: true },
      {
        state: "insufficient",
        subdomains: [
          { key: "reading", state: "sufficient" },
          { key: "writing", state: "insufficient" },
        ],
      },
    ];
    const seen = new Set<string>();
    for (const props of cases) {
      r = await renderWithIntl(<CoverageChip {...props} />, { locale, messages });
      expect(r.intlErrors).toEqual([]);
      const el = r.container.querySelector("[data-coverage]") as HTMLElement;
      expect(el.getAttribute("aria-description")?.trim()).toBeTruthy();
      seen.add(el.textContent ?? "");
      r.unmount();
      r = null;
    }
    expect(seen.size).toBe(cases.length);
  });
});
