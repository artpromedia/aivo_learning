// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  CommunicationBoard,
  StudioAccessRegion,
  StudioCommunicationContext,
  type CommunicationBoardSymbol,
} from "@aivo/studio-slices/web/access";

afterEach(() => {
  cleanup();
});

function BoardHarness({ saved }: { saved: CommunicationBoardSymbol[] }) {
  const [sequence, setSequence] = React.useState<{ id: string; label: string }[]>([]);
  return (
    <StudioCommunicationContext.Provider value={{ saved, locale: "es", aac: true }}>
      <CommunicationBoard fringe={[]} sequence={sequence} onChange={setSequence} />
      <output data-testid="composed-json">{JSON.stringify(sequence)}</output>
    </StudioCommunicationContext.Provider>
  );
}

describe("Studio CommunicationBoard — Spanish safetyGloss & gendered compositionLabels (DV3/AG5)", () => {
  it("displays safetyGloss separately from the spoken Spanish label for all_done and composes Spanish only", () => {
    render(
      <BoardHarness
        saved={[
          { id: "all_done", label: "terminé", safetyGloss: "all done" },
          { id: "hurt", label: "me duele", safetyGloss: "hurt" },
        ]}
      />,
    );
    const board = within(screen.getByRole("group", { name: "Communication symbols" }));
    const allDoneBtn = board.getByRole("button", { name: "terminé" });
    expect(allDoneBtn.getAttribute("data-aac-symbol-id")).toBe("all_done");
    expect(allDoneBtn.getAttribute("data-aac-spoken-label")).toBe("terminé");
    const gloss = allDoneBtn.querySelector('[data-aac-safety-gloss="all done"]');
    expect(gloss?.textContent).toBe("all done");
    expect(allDoneBtn.querySelector(".aivo-aac-symbol-label")?.textContent).toBe("terminé");

    fireEvent.click(allDoneBtn);
    const composed = JSON.parse(screen.getByTestId("composed-json").textContent!);
    expect(composed).toEqual([{ id: "all_done", label: "terminé" }]);
    expect(board.getByLabelText("Symbol sequence").textContent).toBe("terminé");
    expect(board.getByLabelText("Symbol sequence").textContent).not.toContain("all done");
  });

  it("offers both pequeño and pequeña as direct composition choices for little and supports two-switch scanning", () => {
    function SwitchHarness() {
      const [sequence, setSequence] = React.useState<{ id: string; label: string }[]>([]);
      return (
        <StudioCommunicationContext.Provider
          value={{
            locale: "es",
            aac: true,
            saved: [
              {
                id: "little",
                label: "pequeño",
                compositionLabels: ["pequeño", "pequeña"],
              },
            ],
          }}
        >
          <StudioAccessRegion scan="switch_2">
            <CommunicationBoard fringe={[]} sequence={sequence} onChange={setSequence} />
          </StudioAccessRegion>
          <output data-testid="composed-json">{JSON.stringify(sequence)}</output>
        </StudioCommunicationContext.Provider>
      );
    }

    render(<SwitchHarness />);
    const board = within(screen.getByRole("group", { name: "Communication symbols" }));
    const group = board.getByRole("group", { name: "pequeño" });
    expect(group.getAttribute("data-aac-composition-group")).toBe("little");

    const mascBtn = within(group).getByRole("button", { name: "pequeño" });
    const femBtn = within(group).getByRole("button", { name: "pequeña" });
    expect(mascBtn.getAttribute("data-aac-composition-choice")).toBe("pequeño");
    expect(femBtn.getAttribute("data-aac-composition-choice")).toBe("pequeña");

    // Step with two-switch scanner to pequeña and select it.
    for (let i = 0; femBtn.dataset.scanHighlighted !== "true" && i < 40; i++) {
      fireEvent.keyDown(window, { key: "ArrowRight" });
    }
    expect(femBtn.dataset.scanHighlighted).toBe("true");
    fireEvent.keyDown(document.activeElement ?? window, { key: "Enter" });

    fireEvent.click(mascBtn);
    const composed = JSON.parse(screen.getByTestId("composed-json").textContent!);
    expect(composed).toEqual([
      { id: "little", label: "pequeña" },
      { id: "little", label: "pequeño" },
    ]);
    expect(board.getByLabelText("Symbol sequence").textContent).toBe("pequeña pequeño");
  });
});
