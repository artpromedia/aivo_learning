/**
 * The shared overlay contract, proven headlessly: focus capture (default,
 * initialFocus), Tab cycling, Escape, focus restoration, reference-counted
 * scroll lock, and reference-counted background inertness — including the
 * stacked-overlay composition rules every consolidated surface relies on.
 */
import * as React from "react";
import { describe, it, expect, afterEach, beforeAll } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { useFocusTrap, nextTrapFocusIndex, focusTrapDialogProps } from "./index";

beforeAll(() => {
  // jsdom performs no layout: offsetParent is null and getClientRects() is
  // empty for every element, which would make the visibility filter treat
  // ALL focusables as hidden. Report one client rect so visible-by-default
  // elements pass, as they do in a real browser.
  Object.defineProperty(HTMLElement.prototype, "getClientRects", {
    configurable: true,
    value: () => [{ width: 10, height: 10 }],
  });
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

function Dialog({
  open,
  onClose,
  lockScroll,
  inertBackground,
  withInitialFocus,
  label = "Test dialog",
}: {
  open: boolean;
  onClose: () => void;
  lockScroll?: boolean;
  inertBackground?: boolean;
  withInitialFocus?: boolean;
  label?: string;
}) {
  const secondRef = React.useRef<HTMLButtonElement | null>(null);
  const ref = useFocusTrap<HTMLDivElement>({
    active: open,
    onClose,
    lockScroll,
    inertBackground,
    initialFocus: withInitialFocus ? secondRef : undefined,
  });
  if (!open) return null;
  return (
    <div ref={ref} {...focusTrapDialogProps(label)} data-testid="dialog">
      <button type="button">first</button>
      <button type="button" ref={secondRef}>
        second
      </button>
      <button type="button">last</button>
    </div>
  );
}

describe("nextTrapFocusIndex", () => {
  it("wraps forward off the last and backward off the first", () => {
    expect(nextTrapFocusIndex(3, 2, false)).toBe(0);
    expect(nextTrapFocusIndex(3, 0, true)).toBe(2);
    expect(nextTrapFocusIndex(3, 1, false)).toBeNull();
    expect(nextTrapFocusIndex(3, -1, false)).toBe(0);
    expect(nextTrapFocusIndex(3, -1, true)).toBe(2);
    expect(nextTrapFocusIndex(0, -1, false)).toBe(0);
  });
});

describe("useFocusTrap", () => {
  it("captures focus on open (first focusable) and restores it on close", () => {
    const outside = document.createElement("button");
    outside.textContent = "outside";
    document.body.appendChild(outside);
    outside.focus();

    const { rerender, getByText } = render(<Dialog open onClose={() => {}} />);
    expect(document.activeElement).toBe(getByText("first"));

    rerender(<Dialog open={false} onClose={() => {}} />);
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("does NOT steal focus back when the app parked it elsewhere before close", () => {
    // The teacher-quizzes delete flow: a successful delete focuses the page
    // H1 and removes the opener's row. Restoring to the opener would first
    // undo the deliberate move, then collapse to <body> when the row goes.
    const outside = document.createElement("button");
    outside.textContent = "outside";
    document.body.appendChild(outside);
    const heading = document.createElement("h1");
    heading.tabIndex = -1;
    document.body.appendChild(heading);
    outside.focus();

    const { rerender, getByText } = render(<Dialog open onClose={() => {}} />);
    expect(document.activeElement).toBe(getByText("first"));

    heading.focus(); // the app's deliberate post-action focus target
    rerender(<Dialog open={false} onClose={() => {}} />);
    expect(document.activeElement).toBe(heading);
    outside.remove();
    heading.remove();
  });

  it("honors initialFocus when it points inside the container", () => {
    const { getByText } = render(<Dialog open onClose={() => {}} withInitialFocus />);
    expect(document.activeElement).toBe(getByText("second"));
  });

  it("cycles Tab forward and backward within the container", () => {
    const { getByText } = render(<Dialog open onClose={() => {}} />);
    getByText("last").focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(getByText("first"));
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(getByText("last"));
  });

  it("Escape calls onClose", () => {
    let closed = 0;
    render(<Dialog open onClose={() => (closed += 1)} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(closed).toBe(1);
  });

  it("locks body scroll while open and releases on close (reference-counted)", () => {
    const a = render(<Dialog open onClose={() => {}} />);
    expect(document.body.style.overflow).toBe("hidden");
    const b = render(<Dialog open onClose={() => {}} label="Second dialog" />);
    a.unmount();
    // The second overlay still holds the lock.
    expect(document.body.style.overflow).toBe("hidden");
    b.unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("can opt out of the scroll lock", () => {
    render(<Dialog open onClose={() => {}} lockScroll={false} />);
    expect(document.body.style.overflow).toBe("");
  });

  it("inerts background siblings while open and releases them on close", () => {
    const sibling = document.createElement("main");
    sibling.textContent = "page";
    document.body.appendChild(sibling);

    const view = render(<Dialog open onClose={() => {}} />);
    expect(sibling.inert).toBe(true);
    expect(sibling.getAttribute("data-aivo-overlay-inert")).toBe("1");
    // The dialog's own ancestor chain is spared.
    expect(view.getByTestId("dialog").inert).toBeFalsy();

    view.unmount();
    expect(sibling.inert).toBe(false);
    expect(sibling.hasAttribute("data-aivo-overlay-inert")).toBe(false);
    sibling.remove();
  });

  it("stacked overlays compose: background stays inert until the LAST closes", () => {
    const sibling = document.createElement("main");
    document.body.appendChild(sibling);

    const a = render(<Dialog open onClose={() => {}} />);
    const b = render(<Dialog open onClose={() => {}} label="Second dialog" />);
    expect(sibling.getAttribute("data-aivo-overlay-inert")).toBe("2");
    a.unmount();
    expect(sibling.inert).toBe(true);
    b.unmount();
    expect(sibling.inert).toBe(false);
    sibling.remove();
  });

  it("leaves elements that were already inert before the overlay alone", () => {
    const preInert = document.createElement("aside");
    preInert.inert = true;
    document.body.appendChild(preInert);

    const view = render(<Dialog open onClose={() => {}} />);
    expect(preInert.hasAttribute("data-aivo-overlay-inert")).toBe(false);
    view.unmount();
    expect(preInert.inert).toBe(true);
    preInert.remove();
  });

  it("names the dialog for assistive technology", () => {
    const { getByRole } = render(<Dialog open onClose={() => {}} label="Jump to a page" />);
    const dialog = getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-label")).toBe("Jump to a page");
  });
});
