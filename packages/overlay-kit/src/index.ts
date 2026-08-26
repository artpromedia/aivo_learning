"use client";

/**
 * THE shared overlay primitive (admin-estate Prompt 5) — one headless hook
 * every modal-like surface in apps/web and apps/platform-admin consolidates
 * on: dialogs, drawers, bottom sheets, command palettes.
 *
 * A hand-rolled `role="dialog"` is not accessible on its own. This hook
 * carries the full contract so no surface re-implements (or forgets) any
 * piece of it:
 *
 *   1. FOCUS CAPTURE — on open, focus moves into the container: the
 *      caller's `initialFocus` target when given, else the first focusable
 *      element, else the container itself (made focusable).
 *   2. FOCUS TRAP — Tab / Shift+Tab cycle within the container; focus that
 *      lands outside is pulled back in.
 *   3. ESCAPE — closes the surface.
 *   4. FOCUS RESTORATION — on close/unmount, focus returns to the element
 *      focused before the surface opened.
 *   5. SCROLL LOCK — body scrolling is suspended while any locking overlay
 *      is open (reference-counted, so stacked overlays release correctly).
 *   6. BACKGROUND INERTNESS — everything OUTSIDE the container gets the
 *      `inert` attribute (reference-counted per element), so screen-reader
 *      virtual cursors and pointer events cannot wander into the blocked
 *      page behind; `aria-modal` alone does not enforce this in all AT.
 *
 * Pair with `role="dialog"` + `aria-modal="true"` + a NAME (aria-label or
 * aria-labelledby) on the same node — {@link focusTrapDialogProps} spreads
 * the trio. Screen-reader STATE announcements (result counts, progress)
 * stay app-side in localized `role="status"` live regions; this kit is the
 * behaviour, not the words.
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

// ── Reference-counted body scroll lock ──────────────────────────────────────
// Stacked overlays (a dialog above a sheet, a confirm above an edit modal)
// each take a lock; the page unlocks only when the LAST one releases.
let scrollLocks = 0;
function acquireScrollLock(): () => void {
  scrollLocks += 1;
  document.body.style.overflow = "hidden";
  let released = false;
  return () => {
    if (released) return;
    released = true;
    scrollLocks = Math.max(0, scrollLocks - 1);
    if (scrollLocks === 0) document.body.style.overflow = "";
  };
}

// ── Reference-counted background inertness ──────────────────────────────────
// Walk from the container to <body>; at every level, every sibling that does
// not contain the container becomes `inert`. Reference counts live on the
// elements themselves (a data attribute), so stacked overlays compose: the
// outer overlay's siblings stay inert until BOTH overlays release. Elements
// that were inert before we touched them are left alone entirely.
const INERT_COUNT_ATTR = "data-aivo-overlay-inert";

function applyInertOutside(container: HTMLElement): () => void {
  const marked: HTMLElement[] = [];
  let node: HTMLElement | null = container;
  while (node && node !== document.body && node.parentElement) {
    const parent: HTMLElement = node.parentElement;
    for (const sibling of Array.from(parent.children)) {
      if (!(sibling instanceof HTMLElement)) continue;
      if (sibling === node) continue;
      const count = Number(sibling.getAttribute(INERT_COUNT_ATTR) ?? "0");
      if (count === 0 && sibling.inert) continue; // inert before us — not ours to manage
      sibling.setAttribute(INERT_COUNT_ATTR, String(count + 1));
      sibling.inert = true;
      marked.push(sibling);
    }
    node = parent;
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const el of marked) {
      const count = Number(el.getAttribute(INERT_COUNT_ATTR) ?? "0") - 1;
      if (count <= 0) {
        el.removeAttribute(INERT_COUNT_ATTR);
        el.inert = false;
      } else {
        el.setAttribute(INERT_COUNT_ATTR, String(count));
      }
    }
  };
}

export interface FocusTrapOptions {
  /** Whether the trapped surface is currently open/mounted. */
  active: boolean;
  /** Called when the user presses Escape. */
  onClose: () => void;
  /**
   * Element that receives focus when the surface opens. Default: per
   * `fallbackFocus`.
   */
  initialFocus?: React.RefObject<HTMLElement | null>;
  /**
   * Where focus lands when `initialFocus` is absent/unusable:
   * "first-focusable" (default — right for palettes and sheets, where the
   * first control is the point) or "container" (right for dialogs, where
   * the panel announces itself before the user reaches its controls).
   */
  fallbackFocus?: "first-focusable" | "container";
  /** Suspend body scrolling while active (default true). */
  lockScroll?: boolean;
  /** Make everything outside the container inert while active (default true). */
  inertBackground?: boolean;
}

/**
 * Attach the returned ref to the dialog container. While `active` is true the
 * hook traps focus inside it, locks scroll, inerts the background, and wires
 * Escape → `onClose`; on close it restores focus to where it was.
 */
/**
 * The imperative engine behind {@link useFocusTrap}: activate the full
 * overlay contract on `container` and get back a release function. The hook
 * is the normal way in; the engine exists so a drop-in component
 * ({@link DialogTrap}) can retrofit legacy hand-rolled dialogs whose markup
 * cannot easily grow a ref.
 */
export function activateOverlayTrap(
  container: HTMLElement,
  options: {
    onClose: () => void;
    initialFocus?: HTMLElement | null;
    fallbackFocus?: "first-focusable" | "container";
    lockScroll?: boolean;
    inertBackground?: boolean;
  },
): () => void {
  const {
    initialFocus = null,
    fallbackFocus = "first-focusable",
    lockScroll = true,
    inertBackground = true,
  } = options;

  const previouslyFocused = document.activeElement as HTMLElement | null;
  const releaseScroll = lockScroll ? acquireScrollLock() : null;
  const releaseInert = inertBackground ? applyInertOutside(container) : null;

  // 1) Move focus into the container.
  const focusContainer = () => {
    if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
    container.focus();
  };
  if (initialFocus && container.contains(initialFocus)) {
    initialFocus.focus();
  } else if (fallbackFocus === "container") {
    focusContainer();
  } else {
    const initial = focusableWithin(container);
    if (initial.length > 0) {
      initial[0].focus();
    } else {
      // No focusable child yet — the container is the only place focus
      // can land inside the trap.
      focusContainer();
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      options.onClose();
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

  let released = false;
  return () => {
    if (released) return;
    released = true;
    document.removeEventListener("keydown", onKeyDown, true);
    // Release inertness BEFORE restoring focus — an inert ancestor would
    // silently swallow the focus() call.
    releaseInert?.();
    releaseScroll?.();
    // 4) Restore focus to where it was before the trap opened — but only
    //    when focus is still inside the trap (or already lost to body). If
    //    the app deliberately parked focus elsewhere before closing (the
    //    post-delete heading focus on the teacher quizzes page, a
    //    navigation), stealing it back would undo that move — and when the
    //    opener is about to leave the DOM (its row was just deleted) the
    //    stolen focus then collapses to <body>.
    const nowFocused = document.activeElement;
    const focusStillOurs =
      !nowFocused || nowFocused === document.body || container.contains(nowFocused);
    if (
      focusStillOurs &&
      previouslyFocused &&
      typeof previouslyFocused.focus === "function" &&
      document.contains(previouslyFocused)
    ) {
      previouslyFocused.focus();
    }
  };
}

export function useFocusTrap<T extends HTMLElement = HTMLElement>({
  active,
  onClose,
  initialFocus,
  fallbackFocus = "first-focusable",
  lockScroll = true,
  inertBackground = true,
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
    return activateOverlayTrap(container, {
      onClose: () => onCloseRef.current(),
      initialFocus: initialFocus?.current ?? null,
      fallbackFocus,
      lockScroll,
      inertBackground,
    });
    // initialFocus is a ref object (stable identity expected from callers).
  }, [active, lockScroll, inertBackground, initialFocus, fallbackFocus]);

  return containerRef;
}

/**
 * Drop-in retrofit for LEGACY hand-rolled dialogs: render it as the first
 * child inside any `role="dialog"` element and that dialog gains the full
 * overlay contract (focus capture/trap/restoration, Escape → `onClose`,
 * scroll lock, inert background) without restructuring its markup. New
 * surfaces should use {@link useFocusTrap} directly.
 */
export function DialogTrap({
  onClose,
  fallbackFocus,
  lockScroll,
  inertBackground,
}: {
  onClose: () => void;
  fallbackFocus?: "first-focusable" | "container";
  lockScroll?: boolean;
  inertBackground?: boolean;
}): React.ReactElement {
  const markerRef = React.useRef<HTMLElement | null>(null);
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  React.useEffect(() => {
    const container = markerRef.current?.closest<HTMLElement>('[role="dialog"],[role="alertdialog"]');
    if (!container) return;
    return activateOverlayTrap(container, {
      onClose: () => onCloseRef.current(),
      fallbackFocus,
      lockScroll,
      inertBackground,
    });
  }, [fallbackFocus, lockScroll, inertBackground]);
  return React.createElement("span", { ref: markerRef, hidden: true });
}

/**
 * Spread onto the same node the {@link useFocusTrap} ref is attached to so the
 * surface announces itself as a NAMED modal dialog to assistive technology.
 */
export function focusTrapDialogProps(label: string): {
  role: "dialog";
  "aria-modal": true;
  "aria-label": string;
} {
  return { role: "dialog", "aria-modal": true, "aria-label": label };
}

/** Variant for surfaces whose visible heading provides the name. */
export function focusTrapDialogLabelledBy(labelledBy: string): {
  role: "dialog";
  "aria-modal": true;
  "aria-labelledby": string;
} {
  return { role: "dialog", "aria-modal": true, "aria-labelledby": labelledBy };
}
