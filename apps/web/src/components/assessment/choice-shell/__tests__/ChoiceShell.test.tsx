// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import {
  ChoiceShell,
  ChoiceShellCard,
  ChoiceShellPrompt,
  shouldUseSingleColumn,
  type ChoiceShellOption,
} from "../ChoiceShell";

afterEach(() => {
  cleanup();
});

const SAMPLE_OPTIONS: ChoiceShellOption[] = [
  {
    id: "a",
    label: "photosynthesis",
    testId: "baseline-choice-a",
    speakTestId: "baseline-choice-speak-a",
  },
  {
    id: "b",
    label: "1,000,000,000",
    testId: "baseline-choice-b",
    speakTestId: "baseline-choice-speak-b",
  },
  {
    id: "c",
    label: "3/4+1/8=7/8",
    testId: "baseline-choice-c",
    speakTestId: "baseline-choice-speak-c",
  },
  {
    id: "d",
    label: "x² + 2x + 1 = 0",
    testId: "baseline-choice-d",
    speakTestId: "baseline-choice-speak-d",
  },
];

const CHOICE_SHELL_MESSAGES = { choiceShell: enMessages.choiceShell };

function renderShell(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={CHOICE_SHELL_MESSAGES}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("ChoiceShell", () => {
  it("renders a radiogroup named by the prompt with role='radio' and aria-checked (no aria-pressed)", () => {
    renderShell(
      <ChoiceShellCard>
        <ChoiceShellPrompt id="q-1">Which answer fits best?</ChoiceShellPrompt>
        <ChoiceShell
          labelledBy="q-1"
          options={SAMPLE_OPTIONS}
          selectedId="b"
          onSelect={vi.fn()}
          onSpeak={vi.fn()}
        />
      </ChoiceShellCard>,
    );

    const group = screen.getByRole("radiogroup", { name: "Which answer fits best?" });
    expect(group).toBeTruthy();

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(4);
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
      "false",
      "false",
    ]);
    for (const radio of radios) {
      expect(radio.hasAttribute("aria-pressed")).toBe(false);
    }

    // Selected tile carries both letter badge and a decorative check icon (never colour alone).
    const selectedRadio = screen.getByTestId("baseline-choice-b");
    expect(selectedRadio.getAttribute("data-selected")).toBe("true");
    expect(selectedRadio.querySelector("svg")).toBeTruthy();
  });

  it("preserves baseline-choice-* and baseline-choice-speak-* testids and never nests the speaker inside the radio", () => {
    const onSelect = vi.fn();
    const onSpeak = vi.fn();

    renderShell(
      <ChoiceShell
        options={SAMPLE_OPTIONS}
        selectedId={null}
        onSelect={onSelect}
        onSpeak={onSpeak}
      />,
    );

    for (const opt of SAMPLE_OPTIONS) {
      const radio = screen.getByTestId(`baseline-choice-${opt.id}`);
      const speaker = screen.getByTestId(`baseline-choice-speak-${opt.id}`);
      expect(radio.getAttribute("role")).toBe("radio");
      expect(radio.contains(speaker)).toBe(false);
      expect(speaker.contains(radio)).toBe(false);
    }

    fireEvent.click(screen.getByTestId("baseline-choice-speak-b"));
    expect(onSpeak).toHaveBeenCalledTimes(1);
    expect(onSpeak.mock.calls[0]?.[0]?.id).toBe("b");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("supports roving tabindex, arrow keys to move, Space/Enter to select, and number keys 1-4 to select", () => {
    const onSelect = vi.fn();

    function Controlled() {
      const [selected, setSelected] = React.useState<string | null>(null);
      return (
        <ChoiceShell
          options={SAMPLE_OPTIONS}
          selectedId={selected}
          onSelect={(id) => {
            onSelect(id);
            setSelected(id);
          }}
        />
      );
    }

    renderShell(<Controlled />);

    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1]);

    // ArrowRight / ArrowDown move focus without selecting.
    radios[0].focus();
    fireEvent.keyDown(radios[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(radios[1]);
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.keyDown(radios[1], { key: "ArrowDown" });
    expect(document.activeElement).toBe(radios[2]);
    expect(onSelect).not.toHaveBeenCalled();

    // Space selects the focused choice.
    fireEvent.keyDown(radios[2], { key: " " });
    expect(onSelect).toHaveBeenLastCalledWith("c");
    expect(radios[2].getAttribute("aria-checked")).toBe("true");

    // ArrowUp moves backward; Enter selects.
    fireEvent.keyDown(radios[2], { key: "ArrowUp" });
    expect(document.activeElement).toBe(radios[1]);
    fireEvent.keyDown(radios[1], { key: "Enter" });
    expect(onSelect).toHaveBeenLastCalledWith("b");
    expect(radios[1].getAttribute("aria-checked")).toBe("true");

    // Wrapping backward from first option reaches last option.
    fireEvent.keyDown(radios[1], { key: "Home" });
    expect(document.activeElement).toBe(radios[0]);
    fireEvent.keyDown(radios[0], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(radios[3]);

    // Number keys 1-4 directly focus and select.
    fireEvent.keyDown(radios[3], { key: "1" });
    expect(document.activeElement).toBe(radios[0]);
    expect(onSelect).toHaveBeenLastCalledWith("a");
    expect(radios[0].getAttribute("aria-checked")).toBe("true");

    // Global number shortcut (focus on body) selects option 4.
    (document.activeElement as HTMLElement)?.blur();
    fireEvent.keyDown(window, { key: "4" });
    expect(document.activeElement).toBe(radios[3]);
    expect(onSelect).toHaveBeenLastCalledWith("d");
    expect(radios[3].getAttribute("aria-checked")).toBe("true");
  });

  it("ignores global number shortcuts while typing in an input or when a dialog is open", () => {
    const onSelect = vi.fn();
    renderShell(
      <div>
        <input aria-label="notes" />
        <ChoiceShell options={SAMPLE_OPTIONS} selectedId={null} onSelect={onSelect} />
      </div>,
    );

    const input = screen.getByLabelText("notes");
    input.focus();
    fireEvent.keyDown(input, { key: "2" });
    expect(onSelect).not.toHaveBeenCalled();

    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    document.body.appendChild(dialog);
    try {
      fireEvent.keyDown(window, { key: "2" });
      expect(onSelect).not.toHaveBeenCalled();
    } finally {
      dialog.remove();
    }
  });

  it("switches to a single column when any label exceeds 28 characters or contains a line break", () => {
    expect(shouldUseSingleColumn(SAMPLE_OPTIONS)).toBe(false);
    expect(
      shouldUseSingleColumn([
        { label: "short" },
        { label: "A turn that goes the opposite way from the hands of a clock." },
      ]),
    ).toBe(true);
    expect(shouldUseSingleColumn([{ label: "Line one\nLine two" }])).toBe(true);

    const { rerender } = renderShell(
      <ChoiceShell options={SAMPLE_OPTIONS} selectedId={null} onSelect={vi.fn()} />,
    );
    expect(screen.getByRole("radiogroup").getAttribute("data-choice-shell-columns")).toBe("auto");

    rerender(
      <NextIntlClientProvider locale="en" messages={CHOICE_SHELL_MESSAGES}>
        <ChoiceShell
          options={[
            ...SAMPLE_OPTIONS.slice(0, 3),
            {
              id: "long",
              label: "A turn that goes the opposite way from the hands of a clock.",
            },
          ]}
          selectedId={null}
          onSelect={vi.fn()}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("radiogroup").getAttribute("data-choice-shell-columns")).toBe("single");
  });

  it("renders held-choice feedback when a connection drops and disables interaction when busy", () => {
    const onSelect = vi.fn();
    renderShell(
      <ChoiceShell
        options={SAMPLE_OPTIONS}
        selectedId="a"
        heldId="a"
        disabled
        onSelect={onSelect}
      />,
    );

    const heldTile = screen.getByTestId("baseline-choice-a") as HTMLButtonElement;
    expect(heldTile.disabled).toBe(true);
    expect(heldTile.getAttribute("data-held")).toBe("true");
    expect(screen.getByTestId("choice-shell-held-badge").textContent).toBe("Saved");
    const descId = heldTile.getAttribute("aria-describedby");
    expect(descId).toBeTruthy();
    expect(document.getElementById(descId!)?.textContent).toContain("saved while we reconnect");

    fireEvent.click(heldTile);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("accepts optional icon and image props for future picture choices", () => {
    renderShell(
      <ChoiceShell
        options={[
          {
            id: "pic",
            label: "Three apples",
            image: { src: "/assets/apples.png", alt: "Three red apples" },
            icon: <span data-testid="choice-icon">*</span>,
          },
        ]}
        selectedId={null}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByAltText("Three red apples")).toBeTruthy();
    expect(screen.getByTestId("choice-icon")).toBeTruthy();
  });
});
