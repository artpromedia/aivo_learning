// @vitest-environment jsdom
/**
 * Contract tests for EvidenceBoard.
 * Design: AIVO Design Program Spec 3 §1, pattern 4 — evidence board:
 * slots label what they accept, cards cite source + version visibly,
 * comparison is a table (never color-alone).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { EvidenceBoard, type EvidenceBoardProps } from "./EvidenceBoard.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
  click,
  flush,
  liveText,
  stateOf,
  type Harness,
} from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  installMatchMedia(false);
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const CARDS = [
  { id: "c1", text: "Plants grow toward light", source: "Science journal", sourceVersion: "2024 edition", kind: "claim" },
  { id: "e1", text: "Bean plant bent toward the window", source: "Our class experiment", sourceVersion: "May 12", kind: "evidence" },
  { id: "r1", text: "Light helps plants make food", source: "Textbook ch. 4", sourceVersion: "v3", kind: "reasoning" },
];
const SLOTS = [
  { id: "claim", kind: "claim", label: "My claim", acceptsHint: "Takes: one claim card" },
  { id: "evidence", kind: "evidence", label: "My evidence", acceptsHint: "Takes: one evidence card" },
  { id: "reasoning", kind: "reasoning", label: "My reasoning", acceptsHint: "Takes: one reasoning card" },
];

function Controlled(props: Partial<EvidenceBoardProps>) {
  const [slotted, setSlotted] = React.useState<Record<string, string | null>>({
    claim: null,
    evidence: null,
    reasoning: null,
  });
  return (
    <EvidenceBoard cards={CARDS} slots={SLOTS} slotted={slotted} onSlottedChange={setSlotted} {...props} />
  );
}

function slotEl(id: string): HTMLElement {
  return h.container.querySelector(`[data-evidence-slot="${id}"]`) as HTMLElement;
}

describe("EvidenceBoard — states and select-then-place", () => {
  it("walks empty → collecting → slotted as cards land", async () => {
    h.render(<Controlled />);
    expect(stateOf(h.container)).toBe("empty");

    click(buttonByText(h.container, "Plants grow toward light"));
    click(buttonByText(h.container, "My claim"));
    expect(stateOf(h.container)).toBe("collecting");
    expect(slotEl("claim").getAttribute("data-slot-state")).toBe("filled");
    await flush();
    expect(liveText(h.container)).toContain("placed in My claim.");

    click(buttonByText(h.container, "Bean plant bent toward the window"));
    click(buttonByText(h.container, "My evidence"));
    click(buttonByText(h.container, "Light helps plants make food"));
    click(buttonByText(h.container, "My reasoning"));
    expect(stateOf(h.container)).toBe("slotted");
  });

  it("a slotted card can come back out (Take it out)", () => {
    h.render(<Controlled />);
    click(buttonByText(h.container, "Plants grow toward light"));
    click(buttonByText(h.container, "My claim"));
    click(buttonByText(h.container, "Take it out"));
    expect(slotEl("claim").getAttribute("data-slot-state")).toBe("empty");
    expect(stateOf(h.container)).toBe("empty");
  });

  it("kind mismatch coaches with words and does NOT slot the card", async () => {
    h.render(<Controlled />);
    click(buttonByText(h.container, "Plants grow toward light")); // a claim
    click(buttonByText(h.container, "My evidence")); // wrong slot
    expect(slotEl("evidence").getAttribute("data-slot-state")).toBe("empty");
    const coach = h.container.querySelector("[data-coach-message]");
    expect(coach?.textContent).toContain("That slot takes a different kind of card");
    await flush();
    expect(liveText(h.container)).toContain("different kind of card");
    // Never red.
    for (const el of Array.from(h.container.querySelectorAll<HTMLElement>("*"))) {
      expect(el.style.borderColor).not.toMatch(/red|#(f00|ff0000|dc2626|ef4444)/i);
    }
  });

  it("only matching slots show as eligible while a card is grabbed", () => {
    h.render(<Controlled />);
    click(buttonByText(h.container, "Bean plant bent toward the window")); // evidence
    expect(slotEl("evidence").getAttribute("data-slot-state")).toBe("eligible");
    expect(slotEl("claim").getAttribute("data-slot-state")).toBe("empty");
    expect(slotEl("evidence").textContent).toContain("Fits here"); // words too
  });
});

describe("EvidenceBoard — visible acceptance labels and citations", () => {
  it("every slot says what it accepts, in visible words", () => {
    h.render(<Controlled />);
    const hints = Array.from(h.container.querySelectorAll("[data-accepts-hint]")).map(
      (x) => x.textContent,
    );
    expect(hints).toEqual([
      "Takes: one claim card",
      "Takes: one evidence card",
      "Takes: one reasoning card",
    ]);
  });

  it("every card cites source + version visibly, in the tray AND in a slot", () => {
    h.render(<Controlled />);
    expect(buttonByText(h.container, "Plants grow toward light").textContent).toContain(
      "Source: Science journal · 2024 edition",
    );
    click(buttonByText(h.container, "Plants grow toward light"));
    click(buttonByText(h.container, "My claim"));
    expect(slotEl("claim").textContent).toContain("Source: Science journal · 2024 edition");
  });

  it("the cited state lists every slotted source in the recap", () => {
    h.render(<Controlled />);
    click(buttonByText(h.container, "Plants grow toward light"));
    click(buttonByText(h.container, "My claim"));
    click(buttonByText(h.container, "Show my sources"));
    expect(h.container.querySelector("[data-state]")?.getAttribute("data-cited")).toBe("true");
    const recap = h.container.querySelector("[data-sources-recap]");
    expect(recap?.textContent).toContain("My claim: Science journal · 2024 edition");
    click(buttonByText(h.container, "Hide my sources"));
    expect(h.container.querySelector("[data-sources-recap]")).toBeNull();
  });
});

describe("EvidenceBoard — comparison is a table, never color-alone", () => {
  it("renders caption, column headers, and row headers as a real table", () => {
    h.render(
      <Controlled
        comparison={{
          caption: "How the two plants grew",
          columns: ["Sunny window", "Dark closet"],
          rows: [
            { label: "Height", cells: ["12 cm", "4 cm"] },
            { label: "Leaf color", cells: ["Green", "Pale yellow"] },
          ],
        }}
      />,
    );
    expect(h.container.querySelector("[data-state]")?.getAttribute("data-compared")).toBe("true");
    const table = h.container.querySelector("table[data-comparison]") as HTMLTableElement;
    expect(table).toBeTruthy();
    expect(table.querySelector("caption")?.textContent).toBe("How the two plants grew");
    const colHeaders = Array.from(table.querySelectorAll('th[scope="col"]')).map((x) => x.textContent);
    expect(colHeaders).toEqual(["", "Sunny window", "Dark closet"]);
    const rowHeaders = Array.from(table.querySelectorAll('th[scope="row"]')).map((x) => x.textContent);
    expect(rowHeaders).toEqual(["Height", "Leaf color"]);
    // Values are words/numbers in cells — not color swatches.
    expect(table.textContent).toContain("Pale yellow");
  });
});

describe("EvidenceBoard — switch-scan seam", () => {
  it("registers every card, slot, and the sources toggle; remove joins when filled", () => {
    const scan = createScanSpy();
    h.render(<Controlled registerScanTarget={scan.register} />);
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining([
        "evidence:card:c1",
        "evidence:card:e1",
        "evidence:card:r1",
        "evidence:slot:claim",
        "evidence:slot:evidence",
        "evidence:slot:reasoning",
        "evidence:sources-toggle",
      ]),
    );
    expect(scan.activeIds()).not.toContain("evidence:slot:claim:remove");
    scan.activate("evidence:card:c1");
    scan.activate("evidence:slot:claim");
    expect(scan.activeIds()).toContain("evidence:slot:claim:remove");
    expect(slotEl("claim").getAttribute("data-slot-state")).toBe("filled");
  });
});

describe("EvidenceBoard — unavailable, reduced motion, hit targets", () => {
  it("unavailable composes UnavailableCard, alternate first", () => {
    const onAlternate = vi.fn();
    h.render(
      <EvidenceBoard
        cards={CARDS}
        slots={SLOTS}
        slotted={{}}
        onSlottedChange={() => {}}
        unavailable={{
          toolName: "The evidence cards aren't ready right now",
          alternateLabel: "Talk through your claim instead",
          onAlternate,
          icon: "🗃️",
          announce: "The evidence cards aren't ready. Let's talk it through.",
        }}
      />,
    );
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Talk through your claim instead");
    expect(h.container.querySelector("[data-evidence-slot]")).toBeNull();
    click(first);
    expect(onAlternate).toHaveBeenCalledTimes(1);
  });

  it("reduced motion removes transitions/scale; eligibility stays worded", () => {
    h.render(<Controlled reducedMotion />);
    click(buttonByText(h.container, "Plants grow toward light"));
    const claimButton = buttonByText(h.container, "My claim");
    expect(claimButton.style.transition).toBe("none");
    expect(claimButton.style.transform).toBe("none");
    expect(slotEl("claim").getAttribute("data-slot-state")).toBe("eligible");
  });

  it("cards and slots meet the learner hit target", () => {
    h.render(<Controlled />);
    for (const b of Array.from(h.container.querySelectorAll<HTMLButtonElement>("button"))) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});
