/**
 * Nova's fraction visuals: the number line has to be RIGHT.
 *
 * The bars↔number-line switch is the shell's "show me another way" promise
 * kept literally — the same two quantities, drawn a second way. That only
 * works if every marker sits at the fraction it claims to be. A marker one
 * tick out does not confuse a learner, it teaches them something false, and
 * it does so on the representation they reached for BECAUSE the first one
 * was not landing.
 *
 * So this suite never trusts the authored `at` on its own. It re-derives
 * each position from the step's own bars (`fill / den`) and requires the
 * two to agree exactly, then checks the series colors are the pair the
 * design specifies AND legible at the size the renderer draws them.
 */
import { describe, expect, it } from "vitest";
import { NOVA_TEMPLATES, SERIES_A, SERIES_B } from "../src/templates/nova.js";
import { NOVA_BAND_TEMPLATES } from "../src/templates/nova-band.js";
import type { Step, StepVisual } from "../src/types.js";

type BarsVisual = Extract<StepVisual, { type: "bars" }>;

const NOVA_STEPS: Step[] = [...NOVA_TEMPLATES, ...NOVA_BAND_TEMPLATES].flatMap((t) => t.lesson.steps);

function barsOf(step: Step): BarsVisual | null {
  return step.visual?.type === "bars" ? step.visual : null;
}

/** Every step in the Nova pack that draws bars. */
const BAR_STEPS = NOVA_STEPS.flatMap((step) => {
  const bars = barsOf(step);
  return bars ? [{ step, bars }] : [];
});

// ---------------------------------------------------------------------------
// Contrast — the renderer paints the series token onto small text
// ---------------------------------------------------------------------------

/**
 * WCAG 2.1 relative luminance + contrast ratio. Inlined rather than imported
 * so this package keeps its dependency list; the formula is the spec's.
 */
function luminance(hex: string): number {
  const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The surfaces a bars visual actually renders on: the white card, the two
 * light `--aivo-surface` themes, the warm learner theme, and the
 * `data-sensory="focus"` low-stimulation surface — the darkest of them, and
 * the mode where legibility matters most.
 */
const LEARNER_SURFACES = ["#FFFFFF", "#F8FAFC", "#F4F7FB", "#FBF8F2", "#F4F1FB", "#ECEBE7"];

describe("Nova series colors", () => {
  it("are the design pair: Nova violet first, teal second", () => {
    expect(SERIES_A).toBe("#7C3AED");
    // NOT the design's `#0891B2`: see the note in templates/nova.ts — that
    // hex is the CELL fill in W2 §5.1 (the label there is #5B4B8A), and this
    // renderer paints one token onto both.
    expect(SERIES_B).toBe("#0F766E");
  });

  it("stay legible as small text on every learner surface (StepVisualView draws the label at 12.5px in this token)", () => {
    for (const color of [SERIES_A, SERIES_B]) {
      for (const surface of LEARNER_SURFACES) {
        const ratio = contrast(color, surface);
        expect(ratio, `${color} on ${surface} is ${ratio.toFixed(2)}:1, under the 4.5:1 small-text floor`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("the design's cell-fill cyan would NOT pass as label text — the reason SERIES_B moved", () => {
    // Guards the comment in nova.ts against being "simplified" back later.
    expect(contrast("#0891B2", "#FFFFFF")).toBeLessThan(4.5);
  });
});

describe("Nova comparison steps carry the two authored series colors", () => {
  // Every step where the learner is asked to compare two quantities.
  const COMPARISON_STEP_IDS = ["n3", "n5", "n6", "n7", "n8"];

  it.each(COMPARISON_STEP_IDS)("%s draws series A in violet and series B in teal", (stepId) => {
    const entry = BAR_STEPS.find((b) => b.step.id === stepId);
    expect(entry, `step ${stepId} not found or draws no bars`).toBeDefined();
    expect(entry!.bars.bars).toHaveLength(2);
    expect(entry!.bars.bars[0].color).toBe(SERIES_A);
    expect(entry!.bars.bars[1].color).toBe(SERIES_B);
  });

  it("a step showing ONE quantity keeps the tutor color (no authored series color)", () => {
    for (const { step, bars } of BAR_STEPS) {
      if (bars.bars.length > 1) continue;
      for (const bar of bars.bars) {
        expect(bar.color, `${step.id}: a single quantity should not claim a comparison color`).toBeUndefined();
      }
    }
  });

  it("the teach step n4 is deliberately uncolored — the pair means 'your comparison', not decoration", () => {
    const n4 = BAR_STEPS.find((b) => b.step.id === "n4")!;
    expect(n4.bars.bars.every((bar) => bar.color === undefined)).toBe(true);
  });
});

describe("Nova number lines are mathematically correct", () => {
  const WITH_LINE = BAR_STEPS.filter((b) => b.bars.numberline);

  it("the steps the redesign calls for all carry one", () => {
    const ids = WITH_LINE.map((b) => b.step.id);
    // n6 (1/3 vs 1/2), n7 (3/6 vs 1/2), n8 (2/3 vs 2/4) are the required set;
    // n5 (2/4 vs 3/4) earns one too — same denominator reads cleanly on a line.
    for (const required of ["n5", "n6", "n7", "n8"]) {
      expect(ids, `step ${required} should offer the number-line representation`).toContain(required);
    }
    // n3 must NOT: its bars are labelled "A"/"B" on purpose, and a line would
    // have to print "1/2" beside a marker — which IS the answer to n3.
    expect(ids).not.toContain("n3");
  });

  it("every marker sits at fill/den of a bar the same step actually draws", () => {
    for (const { step, bars } of WITH_LINE) {
      const line = bars.numberline!;
      for (const point of line.points) {
        // The bars are the authored truth; the line must agree with them.
        const named = bars.bars.filter((bar) => point.label.includes(bar.label));
        expect(named.length, `${step.id}: marker "${point.label}" names no bar on this step`).toBeGreaterThan(0);
        for (const bar of named) {
          expect(
            point.at,
            `${step.id}: marker "${point.label}" is at ${point.at} but ${bar.label} is ${bar.fill}/${bar.den} = ${bar.fill / bar.den}`,
          ).toBe(bar.fill / bar.den);
        }
      }
    }
  });

  it("every bar the step draws is represented on the line", () => {
    for (const { step, bars } of WITH_LINE) {
      const labelled = bars.numberline!.points.map((p) => p.label).join(" ");
      for (const bar of bars.bars) {
        expect(labelled, `${step.id}: ${bar.label} has no marker — the line would show a different comparison`).toContain(bar.label);
      }
    }
  });

  it("runs 0 to 1 and never places a marker outside it", () => {
    for (const { step, bars } of WITH_LINE) {
      const line = bars.numberline!;
      expect(line.fromLabel, `${step.id}`).toBe("0");
      expect(line.toLabel, `${step.id}`).toBe("1");
      for (const point of line.points) {
        expect(point.at, `${step.id}/${point.label}`).toBeGreaterThanOrEqual(0);
        expect(point.at, `${step.id}/${point.label}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("marker colors match the bar they belong to", () => {
    for (const { step, bars } of WITH_LINE) {
      for (const point of bars.numberline!.points) {
        const named = bars.bars.filter((bar) => point.label.includes(bar.label));
        // A marker shared by two coincident bars (n7: 3/6 and 1/2 are the SAME
        // position) takes the first series' color — there is one marker there,
        // and two stacked labels at one x would be unreadable.
        const expected = named[0].color;
        expect(point.color, `${step.id}/${point.label}`).toBe(expected);
      }
    }
  });

  it("the values, spelled out: no marker is right by accident", () => {
    const expected: Record<string, Array<[string, number]>> = {
      n5: [["2/4", 0.5], ["3/4", 0.75]],
      n6: [["1/3", 1 / 3], ["1/2", 0.5]],
      // 3/6 and 1/2 are the same point. That IS the step.
      n7: [["3/6 and 1/2", 0.5]],
      n8: [["2/3", 2 / 3], ["2/4", 0.5]],
    };
    for (const [stepId, points] of Object.entries(expected)) {
      const line = BAR_STEPS.find((b) => b.step.id === stepId)!.bars.numberline!;
      expect(line.points.map((p) => [p.label, p.at] as [string, number])).toEqual(points);
    }
  });
});
