"use client";

/**
 * Switch-scan registration seam for @aivo/learner-ui domain surfaces.
 *
 * Design: AIVO Design Program Spec 3 §1 — every interactive control on a
 * domain surface must be reachable by a switch scanner. The package stays
 * AAC-provider-agnostic: surfaces accept a `registerScanTarget?(node, meta)`
 * prop and the app adapts it onto its real provider (e.g. the aac-bridge
 * AACTargetProvider). With no registrar the hook is inert and controls behave
 * as plain, fully keyboard-operable buttons — nothing pretends scanning is on.
 */
import * as React from "react";

export interface ScanTargetMeta {
  /** Stable id for the control within its surface. */
  id: string;
  /** Human label the scanner announces as the highlight lands. */
  label: string;
  /** Fires the SAME activation path a tap fires. */
  activate: () => void;
}

/**
 * Called once per mounted, enabled interactive control. May return a cleanup
 * function, invoked when the control unmounts or leaves the scan cycle
 * (e.g. becomes disabled — a switch user never burns passes on a no-op).
 */
export type RegisterScanTarget = (
  node: HTMLElement,
  meta: ScanTargetMeta,
) => (() => void) | void;

/**
 * Returns a ref callback that registers the node with the surface's scan
 * registrar. `meta.label`/`meta.activate` are read fresh at scan time, so
 * re-renders do not thrash registration; `enabled: false` unregisters.
 */
export function useScanTarget(
  register: RegisterScanTarget | undefined,
  meta: ScanTargetMeta,
  enabled = true,
): (node: HTMLElement | null) => void {
  const [node, setNode] = React.useState<HTMLElement | null>(null);
  const metaRef = React.useRef(meta);
  metaRef.current = meta;

  React.useEffect(() => {
    if (!node || !register || !enabled) return;
    const cleanup = register(node, {
      id: metaRef.current.id,
      get label() {
        return metaRef.current.label;
      },
      activate: () => metaRef.current.activate(),
    });
    return () => {
      if (typeof cleanup === "function") cleanup();
    };
  }, [node, register, enabled]);

  return setNode;
}
