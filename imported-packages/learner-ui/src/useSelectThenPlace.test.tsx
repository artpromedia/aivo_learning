// @vitest-environment jsdom
/**
 * Contract tests for the shared select-then-place core and the switch-scan
 * registration seam.
 * Design: AIVO Design Program Spec 3 §1 — never drag-only; every interactive
 * control reachable by a switch scanner.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { useSelectThenPlace } from "./useSelectThenPlace.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { createHarness, createScanSpy, click, buttonByText, type Harness } from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.clearAllMocks();
});

function StpProbe({ onPlace }: { onPlace: (i: string, t: string) => void }) {
  const stp = useSelectThenPlace(onPlace);
  return (
    <div>
      <output>{stp.isSelecting ? `selecting:${stp.selectedId}` : "idle"}</output>
      <button type="button" onClick={() => stp.select("a")}>
        select-a
      </button>
      <button type="button" onClick={() => stp.select("b")}>
        select-b
      </button>
      <button type="button" onClick={() => stp.place("t1")}>
        place-t1
      </button>
      <button type="button" onClick={() => stp.cancel()}>
        cancel
      </button>
    </div>
  );
}

function output(): string {
  return h.container.querySelector("output")?.textContent ?? "";
}

describe("useSelectThenPlace", () => {
  it("select → place fires onPlace once and clears the selection", () => {
    const onPlace = vi.fn();
    h.render(<StpProbe onPlace={onPlace} />);
    click(buttonByText(h.container, "select-a"));
    expect(output()).toBe("selecting:a");
    click(buttonByText(h.container, "place-t1"));
    expect(onPlace).toHaveBeenCalledTimes(1);
    expect(onPlace).toHaveBeenCalledWith("a", "t1");
    expect(output()).toBe("idle");
  });

  it("place with nothing selected is a no-op", () => {
    const onPlace = vi.fn();
    h.render(<StpProbe onPlace={onPlace} />);
    click(buttonByText(h.container, "place-t1"));
    expect(onPlace).not.toHaveBeenCalled();
  });

  it("selecting the same item toggles it off; another item switches the grab", () => {
    const onPlace = vi.fn();
    h.render(<StpProbe onPlace={onPlace} />);
    click(buttonByText(h.container, "select-a"));
    click(buttonByText(h.container, "select-a"));
    expect(output()).toBe("idle");
    click(buttonByText(h.container, "select-a"));
    click(buttonByText(h.container, "select-b"));
    expect(output()).toBe("selecting:b");
  });

  it("cancel releases without placing", () => {
    const onPlace = vi.fn();
    h.render(<StpProbe onPlace={onPlace} />);
    click(buttonByText(h.container, "select-a"));
    click(buttonByText(h.container, "cancel"));
    expect(output()).toBe("idle");
    click(buttonByText(h.container, "place-t1"));
    expect(onPlace).not.toHaveBeenCalled();
  });
});

function ScanProbe({
  register,
  enabled,
  label,
}: {
  register?: RegisterScanTarget;
  enabled: boolean;
  label: string;
}) {
  const activate = vi.fn();
  const ref = useScanTarget(register, { id: "probe", label, activate }, enabled);
  return (
    <button ref={ref as (n: HTMLButtonElement | null) => void} type="button">
      probe
    </button>
  );
}

describe("useScanTarget", () => {
  it("registers on mount and unregisters on unmount", () => {
    const scan = createScanSpy();
    h.render(<ScanProbe register={scan.register} enabled label="Probe" />);
    expect(scan.activeIds()).toEqual(["probe"]);
    h.unmount();
    h.remount();
    expect(scan.activeIds()).toEqual([]);
  });

  it("enabled=false removes the control from the scan cycle", () => {
    const scan = createScanSpy();
    h.render(<ScanProbe register={scan.register} enabled label="Probe" />);
    expect(scan.activeIds()).toEqual(["probe"]);
    h.render(<ScanProbe register={scan.register} enabled={false} label="Probe" />);
    expect(scan.activeIds()).toEqual([]);
    h.render(<ScanProbe register={scan.register} enabled label="Probe" />);
    expect(scan.activeIds()).toEqual(["probe"]);
  });

  it("reads the label FRESH at scan time (re-renders don't thrash registration)", () => {
    const scan = createScanSpy();
    h.render(<ScanProbe register={scan.register} enabled label="Before" />);
    h.render(<ScanProbe register={scan.register} enabled label="After" />);
    expect(scan.all()).toHaveLength(1); // no re-registration churn
    expect(scan.all()[0].meta.label).toBe("After");
  });

  it("is inert with no registrar — the control is a plain button", () => {
    h.render(<ScanProbe enabled label="Probe" />);
    expect(buttonByText(h.container, "probe")).toBeTruthy();
  });
});
