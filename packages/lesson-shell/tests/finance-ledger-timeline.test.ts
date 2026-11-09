import { describe, expect, it } from "vitest";
import { financeLedgerResult, financeLedgerTimeline } from "../src/teaching-segment.js";

const detail = (focus: string, values: number[]) => ({
  focus,
  values,
  text: [],
  nodes: [],
  edges: [],
  flags: [],
}) as Parameters<typeof financeLedgerTimeline>[0];

describe("finance ledger timelines", () => {
  it("uses exact-cent engine balances for compound interest year by year", () => {
    const input = detail("compound_interest", [100000, 500, 3]);
    expect(financeLedgerTimeline(input).map((point) => point.balanceCents)).toEqual([
      100000, 105000, 110250, 115763,
    ]);
    expect(financeLedgerResult(input)).toBe(115763);
  });

  it("shows all loan periods and settles the final balance at zero cents", () => {
    const timeline = financeLedgerTimeline(detail("loan_total", [200000, 100, 12]));
    expect(timeline).toHaveLength(13);
    expect(timeline[0]).toEqual({ period: 0, balanceCents: 200000 });
    expect(timeline.at(-1)).toEqual({ period: 12, balanceCents: 0 });
    expect(timeline.every((point) => Number.isInteger(point.balanceCents))).toBe(true);
  });
});
