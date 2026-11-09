"use client";

/**
 * HintLadder — the progressive hint card shared across learner surfaces.
 *
 * Design: Aivo redesign handoff W2 §4.7 (hint box) + W3 (the seven-rung hint
 * ladder) + W6 §13 (hint card):
 * - Progressive disclosure, never the answer: this card NEVER holds or
 *   reveals an answer. `hintText` is the current rung's hint copy, supplied
 *   by the app/service — the package never generates or embeds hint content.
 * - A ladder with a hard top: `totalRungs` is 4 for lessons and 7 for
 *   homework. Below the cap the single button advances one rung (`nextLabel`
 *   → `onNext`); AT the cap it becomes the final affordance (`finalLabel`,
 *   e.g. "Review my attempt with Nova" → `onFinal`) — there is no rung that
 *   hands over a solution.
 * - Warm, calm styling: the soft amber "saving" token triplet
 *   (`--session-saving-{fg|bg|border}` with the ratified fallback hexes) — a
 *   help surface, not a warning.
 * - Announced once, calmly: an optional `announce` message goes through
 *   AnnounceOnce keyed by the rung, so each newly revealed hint is announced
 *   exactly once via a polite live region, never re-announced on re-render.
 * - ALL user-visible copy comes in via props (`headerLabel`, `hintText`,
 *   `nextLabel`, `finalLabel`, `announce`) — apps localize; the package
 *   embeds no English strings.
 *
 * Styling follows the package convention (see UnavailableCard, Aivo redesign
 * handoff W1/W2): inline styles reading design-token CSS variables with
 * literal fallbacks — no Tailwind pipeline required by consumers. The one
 * button meets the learner hit target (var(--learner-hit-target, 44px)).
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";

export interface HintLadderProps {
  /** Current rung, 1-based (1 = first, gentlest hint). */
  rung: number;
  /** Ladder height: 4 for lessons, 7 for homework (W3). */
  totalRungs: number;
  /** Localized header, e.g. "HINT 2 OF 4". Also the section's aria-label. */
  headerLabel: string;
  /**
   * The current rung's hint copy — supplied by the app/service, never
   * generated here, and never an answer.
   */
  hintText: string;
  /** Localized label for advancing one rung (shown while rung < totalRungs). */
  nextLabel: string;
  /**
   * Localized label for the top of the ladder (shown at rung === totalRungs),
   * e.g. "Review my attempt with Nova". Never an answer reveal.
   */
  finalLabel: string;
  /** Advance one rung. Only reachable while rung < totalRungs. */
  onNext: () => void;
  /** The final affordance at the top of the ladder (e.g. review with Nova). */
  onFinal: () => void;
  /**
   * Optional message announced once (politely) when a new hint appears —
   * keyed by `rung`, so each rung announces exactly once.
   */
  announce?: string;
  /** Class passthrough for consumers that layout with utility classes. */
  className?: string;
  style?: React.CSSProperties;
}

export function HintLadder({
  rung,
  totalRungs,
  headerLabel,
  hintText,
  nextLabel,
  finalLabel,
  onNext,
  onFinal,
  announce,
  className,
  style,
}: HintLadderProps) {
  const atTop = rung >= totalRungs;

  const cardStyle: React.CSSProperties = {
    background: "var(--session-saving-bg, #FFFBEB)",
    border: "1.5px solid var(--session-saving-border, #FDE68A)",
    borderRadius: 14,
    padding: "12px 14px",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    ...style,
  };

  return (
    <section aria-label={headerLabel} className={className} style={cardStyle}>
      {announce !== undefined && (
        <AnnounceOnce message={announce} announceKey={String(rung)} />
      )}
      <p
        style={{
          margin: 0,
          fontSize: 11.5,
          fontWeight: 800,
          lineHeight: 1.2,
          letterSpacing: 0.5,
          color: "var(--session-saving-fg, #8A5A00)",
        }}
      >
        {headerLabel}
      </p>
      <p
        style={{
          margin: 0,
          fontSize: 13,
          fontWeight: 600,
          lineHeight: 1.5,
          // Warm amber ink — literal per the ratified handoff (W6 §13).
          color: "#713F12",
        }}
      >
        {hintText}
      </p>
      <button
        type="button"
        onClick={atTop ? onFinal : onNext}
        style={{
          minHeight: "var(--learner-hit-target, 44px)",
          borderRadius: 999,
          padding: "0 16px",
          fontSize: 13,
          fontWeight: 700,
          cursor: "pointer",
          background: "#FFFFFF",
          border: "1.5px solid var(--session-saving-border, #FDE68A)",
          color: "var(--session-saving-fg, #8A5A00)",
          alignSelf: "flex-start",
        }}
      >
        {atTop ? finalLabel : nextLabel}
      </button>
    </section>
  );
}
