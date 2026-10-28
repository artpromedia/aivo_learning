"use client";

/**
 * W4 §3.5 save chip — the case-header chip ONLY reflects a save state some
 * embedded surface actually reported. There is no default: with nothing
 * reported the chip is ABSENT, never a decorative "Saved". Today every tab
 * in the case workspace is a read composition (the write surfaces —
 * authoring, meeting mutations, PWN drafting — live on their own routes),
 * so in practice nothing reports and no chip renders; the context is the
 * seam a future embedded write surface plugs into with its REAL save
 * lifecycle.
 */
import * as React from "react";
import { useTranslations } from "next-intl";

export type CaseSaveState = "saving" | "saved" | "offline" | "readonly" | "error";

export interface CaseSaveStateApi {
  /** Report this surface's current save state; pass null when the surface unmounts or has nothing in flight. */
  report: (surfaceId: string, state: CaseSaveState | null) => void;
}

const CaseSaveStateContext = React.createContext<CaseSaveStateApi | null>(null);

export function useCaseSaveStateReporter(): CaseSaveStateApi | null {
  return React.useContext(CaseSaveStateContext);
}

/** Worst-first: an in-flight or failed save always outranks a finished one. */
const PRIORITY: readonly CaseSaveState[] = ["error", "saving", "offline", "readonly", "saved"];

export function combineSaveStates(states: readonly CaseSaveState[]): CaseSaveState | null {
  for (const p of PRIORITY) {
    for (const s of states) if (s === p) return p;
  }
  return null;
}

const CHIP_STYLE: Record<CaseSaveState, { text: string; bg: string; border: string }> = {
  saved: { text: "#047857", bg: "#ECFDF5", border: "#A7F3D0" },
  saving: { text: "#92400E", bg: "#FFFBEB", border: "#FDE68A" },
  offline: { text: "#8A5A00", bg: "#FFF7E6", border: "#F4D9A6" },
  readonly: { text: "#334155", bg: "#F1F5F9", border: "var(--slate-300)" },
  error: { text: "#B91C1C", bg: "#FEF2F2", border: "#FECACA" },
};

export function CaseSaveChip({ state }: { state: CaseSaveState | null }) {
  const t = useTranslations("staffIep.case.header.saveChip");
  if (!state) return null; // no reported save state — no chip at all
  const style = CHIP_STYLE[state];
  return (
    <span
      role="status"
      data-testid="case-save-chip"
      className="inline-flex items-center rounded-pill border px-2.5 py-1 text-[11px] font-extrabold"
      style={{ color: style.text, backgroundColor: style.bg, borderColor: style.border }}
    >
      {t(state)}
    </span>
  );
}

export function CaseSaveStateProvider({
  children,
  onChange,
}: {
  children: React.ReactNode;
  onChange: (combined: CaseSaveState | null) => void;
}) {
  const statesRef = React.useRef<Map<string, CaseSaveState>>(new Map());
  const api = React.useMemo<CaseSaveStateApi>(
    () => ({
      report: (surfaceId, state) => {
        if (state === null) statesRef.current.delete(surfaceId);
        else statesRef.current.set(surfaceId, state);
        onChange(combineSaveStates([...statesRef.current.values()]));
      },
    }),
    [onChange],
  );
  return <CaseSaveStateContext.Provider value={api}>{children}</CaseSaveStateContext.Provider>;
}
