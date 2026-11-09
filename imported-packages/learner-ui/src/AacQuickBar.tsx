"use client";

/**
 * AacQuickBar — the Non-Verbal quick-words toolbar (Yes / No / Help / Break).
 *
 * Design: Aivo redesign handoff W1 §7.1.7 + W2 §4.8 — the always-reachable
 * quick-words strip for non-verbal learners:
 * - A `role="toolbar"` strip of big tap targets; each word is emoji + label
 *   (the emoji is aria-hidden — the accessible name is the label, never a
 *   pictogram alone, never color alone).
 * - ALL copy arrives via props (`ariaLabel`, item `label`s) — apps localize;
 *   the package embeds no English strings.
 * - Per-word calm color coding with ratified defaults for the four canonical
 *   ids (yes / no / help / break), overridable per item. Colors are wrapped in
 *   design-token CSS variables only where a matching token exists
 *   (`--learner-warm-calm-bg/-border` for break); the rest are literal
 *   fallbacks at this primitive layer.
 * - Every button meets the learner hit target: minHeight is 64px with the
 *   var(--learner-hit-target, 48px) floor respected via max().
 * - Switch-scan seam: `registerScanTarget` registers every button so a
 *   scanner reaches each word through the SAME activation path a tap uses
 *   (see scanTarget.ts). With no registrar the bar is a plain, fully
 *   keyboard-operable toolbar.
 * - `sticky` docks the bar to the bottom of its scroll container so the
 *   quick words never scroll out of reach mid-activity.
 *
 * Styling follows the package idiom: inline styles reading the design-token
 * CSS variables with literal fallbacks (see internal/styles.ts).
 */
import * as React from "react";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { useLearnerUiBaseStyle } from "./internal/styles.js";

export interface AacQuickBarItem {
  /** Stable id — `yes` / `no` / `help` / `break` get the ratified colors. */
  id: string;
  /** Decorative icon, rendered aria-hidden; the accessible name is `label`. */
  emoji: React.ReactNode;
  /** Localized word — the button's visible text AND accessible name. */
  label: string;
  /** Fires on tap, keyboard activation, and switch-scan activation alike. */
  onPress: () => void;
  /** Override the per-id default background. */
  background?: string;
  /** Override the per-id default border color. */
  borderColor?: string;
}

export interface AacQuickBarProps {
  /** Localized accessible name for the toolbar (e.g. "Quick words"). */
  ariaLabel: string;
  items: AacQuickBarItem[];
  /** Dock to the bottom of the scroll container so the words stay reachable. */
  sticky?: boolean;
  /** Switch-scan seam — registers every button (see scanTarget.ts). */
  registerScanTarget?: RegisterScanTarget;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Ratified per-id colors (redesign handoff W2 §4.8). Only `break` has a
 * matching design token (the calm pair); the rest are literals by design.
 */
const DEFAULT_COLORS: Record<string, { background: string; borderColor: string }> = {
  yes: { background: "#DCFCE7", borderColor: "#86EFAC" },
  no: { background: "#FEE2E2", borderColor: "#FCA5A5" },
  help: { background: "#FFF7E6", borderColor: "#F4D9A6" },
  break: {
    background: "var(--learner-warm-calm-bg, #EBF7F8)",
    borderColor: "var(--learner-warm-calm-border, #BFE3E8)",
  },
};

export function AacQuickBar({
  ariaLabel,
  items,
  sticky,
  registerScanTarget,
  className,
  style,
}: AacQuickBarProps) {
  const focusRing = useLearnerUiBaseStyle();

  return (
    <div
      role="toolbar"
      aria-label={ariaLabel}
      className={className}
      style={{
        background: "var(--aivo-bg, #FFFFFF)",
        border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
        borderRadius: 20,
        padding: 10,
        display: "flex",
        gap: 8,
        ...(sticky ? { position: "sticky" as const, bottom: 0, zIndex: 10 } : null),
        ...style,
      }}
    >
      {items.map((item) => (
        <QuickWordButton
          key={item.id}
          item={item}
          focusRing={focusRing}
          registerScanTarget={registerScanTarget}
        />
      ))}
    </div>
  );
}

function QuickWordButton({
  item,
  focusRing,
  registerScanTarget,
}: {
  item: AacQuickBarItem;
  focusRing: string;
  registerScanTarget?: RegisterScanTarget;
}) {
  const scanRef = useScanTarget(registerScanTarget, {
    id: `aac-quick:${item.id}`,
    label: item.label,
    activate: () => item.onPress(),
  });
  const defaults = DEFAULT_COLORS[item.id];
  const background =
    item.background ?? defaults?.background ?? "var(--learner-warm-soft-bg, #FAF7F2)";
  const borderColor =
    item.borderColor ?? defaults?.borderColor ?? "var(--learner-warm-control-border, #E4DCD2)";

  return (
    <button
      ref={scanRef as (n: HTMLButtonElement | null) => void}
      type="button"
      className={focusRing}
      onClick={item.onPress}
      style={{
        flex: 1,
        minHeight: "max(64px, var(--learner-hit-target, 48px))",
        borderRadius: 14,
        border: `1.5px solid ${borderColor}`,
        background,
        color: "var(--learner-warm-ink, #1F1B16)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        padding: "8px 6px",
        cursor: "pointer",
      }}
    >
      <span aria-hidden style={{ fontSize: 22, lineHeight: 1 }}>
        {item.emoji}
      </span>
      <span style={{ fontWeight: 800, fontSize: 12.5, lineHeight: 1.2 }}>{item.label}</span>
    </button>
  );
}
