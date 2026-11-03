// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DataTableChart,
  InteractiveCanvas,
  LocaleNumberInput,
  ScanSlider,
  Sequencer,
  SimControls,
  SortBins,
  Stepper,
  WorkbenchFrame,
} from "./index";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

afterEach(cleanup);

describe("stage workbench kit", () => {
  it("renders the frame and gives canvas cells the register target size", () => {
    render(
      <WorkbenchFrame register="prek2">
        <InteractiveCanvas register="prek2" rows={2} columns={2} />
      </WorkbenchFrame>,
    );
    expect(screen.getByRole("region", { name: "title" })).toBeTruthy();
    const cells = screen.getAllByRole("gridcell");
    expect(cells[0].getAttribute("data-register-target")).toBe("prek2");
    expect((cells[0] as HTMLButtonElement).style.minHeight).toBe("var(--register-prek2-target)");
  });

  it("moves the canvas cursor with arrow keys and announces its position", async () => {
    const user = userEvent.setup();
    render(<InteractiveCanvas register="g35" rows={2} columns={2} />);
    const grid = screen.getByRole("grid");
    expect(within(grid).getAllByRole("row")).toHaveLength(2);
    expect(within(grid).getAllByRole("gridcell")).toHaveLength(4);
    const cells = screen.getAllByRole("gridcell");
    await user.click(cells[0]);
    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(screen.getByRole("status").textContent).toContain("row 2");
    expect(screen.getByRole("status").textContent).toContain("column 2");
  });

  it("announces the canvas target while keeping its glyph decorative", () => {
    render(
      <InteractiveCanvas
        register="g35"
        rows={2}
        columns={2}
        targetCell={{ row: 2, column: 2, glyph: "★", label: "target star" }}
      />,
    );
    expect(screen.getByRole("gridcell", { name: /target star/ })).toBeTruthy();
    expect(screen.getByText("★").getAttribute("aria-hidden")).toBe("true");
  });

  it("supports keyboard range adjustment and register sizing", () => {
    const onChange = vi.fn();
    render(<ScanSlider register="g35" value={2} min={0} max={5} onChange={onChange} />);
    const slider = screen.getByRole("slider", { name: "slider" }) as HTMLInputElement;
    expect(slider.style.minHeight).toBe("var(--register-g35-target)");
    fireEvent.change(slider, { target: { value: "3" } });
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it("steps values within bounds and exposes register-sized targets", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Stepper register="g35" value={1} min={0} max={2} onChange={onChange} />);
    const next = screen.getByRole("button", { name: "next" });
    expect((next as HTMLButtonElement).style.minHeight).toBe("var(--register-g35-target)");
    await user.click(next);
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("operates the stepper from the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Stepper register="g35" value={1} min={0} max={2} onChange={onChange} />);
    await user.tab();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("validates locale number input without replacing the learner's text", () => {
    render(<LocaleNumberInput register="g35" locale="de" value="abc" onChange={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "value" }).getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("invalidNumber");
  });

  it("renders the data table, chart and live description", () => {
    render(
      <DataTableChart
        register="g35"
        rows={[{ label: "A", value: 2 }, { label: "B", value: 4 }]}
      />,
    );
    expect(screen.getByRole("table", { name: "table" })).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("A");
    expect(screen.getByRole("status").textContent).toContain("chartDescription");
  });

  it("keeps simulation step-only under reduced motion", async () => {
    const user = userEvent.setup();
    const onStep = vi.fn();
    render(<SimControls register="g35" totalSteps={3} reducedMotion onStep={onStep} />);
    expect(screen.getByRole("button", { name: "play" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("reducedMotion");
    await user.click(screen.getByRole("button", { name: "step" }));
    expect(onStep).toHaveBeenCalledWith(1);
  });

  it("uses tap-then-place sorting and preserves an incorrect placement", async () => {
    const user = userEvent.setup();
    const onCheck = vi.fn();
    render(
      <SortBins
        register="prek2"
        items={[{ id: "apple", label: "Apple" }]}
        bins={[{ id: "fruit", label: "Fruit" }]}
        acceptedAssignments={[{ apple: "other" }]}
        onCheck={onCheck}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Apple" }));
    await user.click(screen.getByRole("button", { name: "Fruit" }));
    const bin = screen.getByRole("button", { name: "Fruit" });
    expect(within(bin).getByText("Apple")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "check" }));
    expect(onCheck).toHaveBeenCalledWith(false, { apple: "fruit" });
    expect(screen.getByRole("status").textContent).toBe("tryAgain");
  });

  it("keeps a low-verbal content glyph out of the accessible item name", () => {
    render(
      <SortBins
        register="g35"
        items={[{ id: "dog", label: "Dog", glyph: "●" }]}
        bins={[{ id: "land", label: "Lives on land" }]}
        acceptedAssignments={[{ dog: "land" }]}
      />,
    );
    const item = screen.getByRole("button", { name: "Dog" });
    expect(within(item).getByText("●").getAttribute("aria-hidden")).toBe("true");
  });

  it("scans one highlighted choice with a single Next choice/Select pair and Check", async () => {
    const user = userEvent.setup();
    const onCheck = vi.fn();
    render(
      <SortBins
        register="g35"
        items={[{ id: "dog", label: "Dog" }]}
        bins={[{ id: "land", label: "Land" }]}
        acceptedAssignments={[{ dog: "land" }]}
        singleSwitch
        onCheck={onCheck}
      />,
    );
    const dog = screen.getByRole("button", { name: "Dog" });
    const next = screen.getByRole("button", { name: "scan.nextChoice" });
    const select = screen.getByRole("button", { name: "scan.select" });
    expect(dog.getAttribute("aria-current")).toBe("true");
    expect(screen.getAllByRole("status")[0].textContent).toBe("scan.choiceHighlighted");
    expect(screen.getAllByRole("button", { name: "check" })).toHaveLength(1);
    await user.click(select);
    await user.click(next);
    expect(screen.getByRole("button", { name: "Land" }).getAttribute("aria-current")).toBe("true");
    await user.click(select);
    await user.click(screen.getByRole("button", { name: "check" }));
    expect(onCheck).toHaveBeenCalledWith(true, { dog: "land" });
  });

  it("allows an owning domain surface to provide the sole Check without changing default scoring", () => {
    render(<Sequencer register="g35" items={[{ id: "a", label: "First" }]} order={["a"]} acceptedOrders={[["a"]]} onOrderChange={vi.fn()} showCheck={false} />);
    expect(screen.queryByRole("button", { name: "check" })).toBeNull();
    expect(screen.getByRole("button", { name: "First, 1" })).toBeTruthy();
  });

  it("supports tap-tap sequencing and keyboard movement", async () => {
    const user = userEvent.setup();
    const onCheck = vi.fn();
    function ControlledSequencer() {
      const [order, setOrder] = React.useState(["a", "b"]);
      return (
        <Sequencer
          register="g35"
          items={[{ id: "a", label: "First" }, { id: "b", label: "Second" }]}
          order={order}
          acceptedOrders={[["b", "a"]]}
          onOrderChange={setOrder}
          onCheck={onCheck}
        />
      );
    }
    render(<ControlledSequencer />);
    await user.click(screen.getByRole("button", { name: "First, 1" }));
    await user.click(screen.getByRole("button", { name: "Second, 2" }));
    await user.click(screen.getByRole("button", { name: "check" }));
    expect(onCheck).toHaveBeenCalledWith(true);
  });
});
