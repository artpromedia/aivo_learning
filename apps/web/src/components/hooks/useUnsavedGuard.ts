"use client";

import * as React from "react";

/**
 * Web equivalent of mobile `useUnsavedChanges` (design board 1d, AC-11):
 * while `dirty`, every way out of an editing surface funnels through an
 * explicit Keep editing / Discard decision —
 *
 *   • modal close / Esc / backdrop / Cancel: wrap the close handler with
 *     `guard.request(close)` — it runs immediately when clean, otherwise the
 *     confirm dialog opens and runs it only on Discard;
 *   • route-away: while dirty, same-origin link clicks are intercepted
 *     (capture phase) and routed through the same dialog;
 *   • hard navigation / tab close: a `beforeunload` handler is registered
 *     while dirty (the browser shows its own native prompt — the only UI the
 *     platform allows there).
 *
 * The hook owns no markup: render `UnsavedGuardDialog` (components/primitives)
 * with the returned state. Keep editing is the default-focused action.
 */
export interface UnsavedGuard {
  /** True while the Keep editing / Discard dialog should be shown. */
  confirming: boolean;
  /** Run `action` now if clean; otherwise ask first and run it on Discard. */
  request: (action: () => void) => void;
  keepEditing: () => void;
  discard: () => void;
}

export function useUnsavedGuard(dirty: boolean): UnsavedGuard {
  const [pendingAction, setPendingAction] = React.useState<(() => void) | null>(null);
  const dirtyRef = React.useRef(dirty);
  dirtyRef.current = dirty;

  const request = React.useCallback((action: () => void) => {
    if (!dirtyRef.current) {
      action();
      return;
    }
    setPendingAction(() => action);
  }, []);

  const keepEditing = React.useCallback(() => setPendingAction(null), []);

  const discard = React.useCallback(() => {
    setPendingAction((current) => {
      // Run the deferred action AFTER state settles so the dialog unmounts first.
      if (current) setTimeout(current, 0);
      return null;
    });
  }, []);

  // Hard navigation / tab close while dirty → native browser prompt.
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Chrome requires returnValue to be set for the prompt to appear.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // Route-away while dirty: intercept same-origin link clicks in capture
  // phase and funnel them through the dialog. (The App Router has no
  // navigation event to cancel, so the interception happens at the anchor.)
  React.useEffect(() => {
    if (!dirty) return;
    const onClickCapture = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      if (!href || href.startsWith("#")) return;
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin) return; // beforeunload covers external
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      const target = url.pathname + url.search + url.hash;
      setPendingAction(() => () => window.location.assign(target));
    };
    document.addEventListener("click", onClickCapture, true);
    return () => document.removeEventListener("click", onClickCapture, true);
  }, [dirty]);

  return { confirming: pendingAction !== null, request, keepEditing, discard };
}
