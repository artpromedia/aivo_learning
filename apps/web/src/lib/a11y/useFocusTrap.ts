"use client";

/**
 * Reusable focus-trap hook for modal-like surfaces (drawers, dialogs, sheets).
 *
 * A hand-rolled `role="dialog"` is not accessible on its own: keyboard and
 * screen-reader users can Tab out of it into the (inert) page behind, there is
 * no Escape-to-close, and assistive tech is not told the rest of the page is
 * blocked. This hook fixes all three so any owned drawer can adopt the same
 * contract instead of re-implementing it:
 *
 *   1. On open, focus moves INTO the container (first focusable, or the
 *      container itself) and the element that had focus before is remembered.
 *   2. Tab / Shift+Tab CYCLE within the container's focusable elements.
 *   3. Escape calls `onClose`.
 *   4. On close/unmount, focus is RESTORED to the previously-focused element.
 *
 * Pair it with `aria-modal="true"` + `role="dialog"` on the same node (see
 * {@link focusTrapDialogProps}).
 */
import * as React from "react";

// Elements that can receive keyboard focus. `[tabindex]:not([tabindex="-1"])`
// covers custom focusables; we filter out disabled / hidden nodes at runtime.
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function focusableWithin(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.hasAttribute("disabled")) return false;
    if (el.getAttribute("aria-hidden") === "true") return false;
    // offsetParent is null for display:none / detached nodes (not for position:fixed,
    // which drawers use — those still report client rects).
    return el.offsetParent !== null || el.getClientRects().length > 0;
  });
}

/**
 * Pure Tab-cycle decision, extracted so it is unit-testable without a DOM.
 *
 * Given the ordered focusable elements, the index of the currently-focused one
 * (`-1` if focus is currently outside the trap), and whether Shift is held,
 * returns the index that SHOULD receive focus next to keep focus cycling inside
 * the trap — or `null` when the browser's native Tab order already lands on the
 * right element (so we don't preventDefault unnecessarily).
 *
 *   - forward Tab off the last element → wrap to the first (0)
 *   - backward Tab off the first element → wrap to the last
 *   - focus outside the trap → pull back in (first for Tab, last for Shift+Tab)
 *   - empty list → 0 (caller pins focus to the container itself)
 */
export function nextTrapFocusIndex(
  count: number,
  currentIndex: number,
  shiftKey: boolean,
): number | null {
  if (count === 0) return 0;
  const outside = currentIndex < 0;
  if (shiftKey) {
    if (outside || currentIndex === 0) return count - 1;
    return null;
  }
  if (outside || currentIndex === count - 1) return 0;
  return null;
}

export interface FocusTrapOptions {
  /** Whether the trapped surface is currently open/mounted. */
  active: boolean;
  /** Called when the user presses Escape. */
  onClose: () => void;
}

/**
 * Attach the returned ref to the dialog container. While `active` is true the
 * hook traps focus inside it and wires Escape → `onClose`.
 */
export function useFocusTrap<T extends HTMLElement = HTMLElement>({
  active,
  onClose,
}: FocusTrapOptions): React.RefObject<T | null> {
  const containerRef = React.useRef<T | null>(null);
  // Keep onClose current without re-running the effect (which would steal focus
  // back to the top of the drawer on every parent re-render).
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;

    // 1) Move focus into the container.
    const initial = focusableWithin(container);
    if (initial.length > 0) {
      initial[0].focus();
    } else {
      // No focusable child yet — make the container itself focusable so focus
      // has somewhere to land inside the trap.
      if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
      container.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;

      // 2) Cycle Tab / Shift+Tab within the container.
      const focusable = focusableWithin(container);
      if (focusable.length === 0) {
        // Nothing to tab to — keep focus pinned to the container.
        e.preventDefault();
        container.focus();
        return;
      }
      const activeEl = document.activeElement as HTMLElement | null;
      const currentIndex = activeEl && container.contains(activeEl) ? focusable.indexOf(activeEl) : -1;
      const target = nextTrapFocusIndex(focusable.length, currentIndex, e.shiftKey);
      if (target !== null) {
        e.preventDefault();
        focusable[target].focus();
      }
    };

    // Capture phase so we intercept Tab before descendant handlers.
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      // 4) Restore focus to where it was before the trap opened.
      if (previouslyFocused && typeof previouslyFocused.focus === "function" && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [active]);

  return containerRef;
}

/**
 * Spread onto the same node the {@link useFocusTrap} ref is attached to so the
 * surface announces itself as a modal dialog to assistive technology.
 */
export function focusTrapDialogProps(label: string): {
  role: "dialog";
  "aria-modal": true;
  "aria-label": string;
} {
  return { role: "dialog", "aria-modal": true, "aria-label": label };
}
