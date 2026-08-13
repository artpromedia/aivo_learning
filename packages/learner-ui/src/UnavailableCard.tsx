"use client";

/**
 * UnavailableCard — the truthful unavailable state, shared across learner
 * surfaces.
 *
 * Design: AIVO Design Program Spec 3 §2 — the truthful unavailable state:
 * - Names the THING, not the system ("The microphone isn't ready right now").
 *   Never a service name, never "the AI is down", never an error code.
 * - Never the learner's fault — copy externalizes ("while it gets sorted out").
 * - The alternate activity is the PRIMARY CTA (big accent button); retry is
 *   secondary and rendered after it in DOM order.
 * - Retry is honest: it re-probes the capability via `onRetry`. If the thing
 *   is still unavailable the card does NOT loop — it settles ("Let's stick
 *   with this way for today.") and hides retry.
 * - Announced once, calmly: a single aria-live=polite announcement, guarded
 *   against re-announce on re-render; icon + words, never color alone.
 * - Ops sees the truth: `cause`/`onEvidence` carry the real reason for
 *   logging — the card itself never renders it.
 *
 * Styling follows packages/stage-ui: inline styles reading the design-token
 * CSS variables (with literal fallbacks), so the package works without the
 * app's Tailwind pipeline. All buttons meet the learner hit target
 * (var(--learner-hit-target, 48px)).
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";

export type UnavailableEvidencePhase =
  /** Card mounted — the capability is unavailable. Fired once. */
  | "shown"
  /** The learner pressed retry; the capability is being re-probed. */
  | "retry"
  /** The re-probe found the capability available again. */
  | "recovered"
  /** The re-probe failed — the card settled and hid retry. */
  | "settled";

export interface UnavailableEvidence {
  phase: UnavailableEvidencePhase;
  /** The real cause (error code, probe detail) — for ops only, never rendered. */
  cause?: string;
}

export interface UnavailableCardProps {
  /**
   * What isn't ready, in the child's terms — a full friendly sentence naming
   * the thing, not the system (e.g. "I can't hear you on this device").
   */
  toolName: string;
  /** Supporting line; must externalize ("while it gets sorted out"). */
  body?: string;
  /** PRIMARY CTA — the alternate activity. Always present, always first. */
  alternateLabel: string;
  onAlternate: () => void;
  /** Secondary honest retry. Omit either to render no retry affordance. */
  retryLabel?: string;
  /** Re-probes the real capability; resolve `{ available: false }` truthfully. */
  onRetry?: () => Promise<{ available: boolean }>;
  /** Emoji marker (aria-hidden) — state is carried by words, never color alone. */
  icon: string;
  /** Accent for the primary CTA; defaults to the brand primary token. */
  accentColor?: string;
  /** Announced once via a polite live region; guarded against re-announce. */
  announce: string;
  /** Override for the settled line shown after a failed retry. */
  settledCopy?: string;
  /** The real cause, forwarded to `onEvidence` — never rendered. */
  cause?: string;
  /** Ops callback: shown once, then retry / recovered / settled transitions. */
  onEvidence?: (evidence: UnavailableEvidence) => void;
  /** Inset variant for surfaces that keep working (smaller, row CTAs). */
  compact?: boolean;
  /** Class passthrough for consumers that layout with utility classes. */
  className?: string;
  style?: React.CSSProperties;
}

const DEFAULT_SETTLED = "Let's stick with this way for today.";

export function UnavailableCard({
  toolName,
  body,
  alternateLabel,
  onAlternate,
  retryLabel,
  onRetry,
  icon,
  accentColor,
  announce,
  settledCopy,
  cause,
  onEvidence,
  compact,
  className,
  style,
}: UnavailableCardProps) {
  const [settled, setSettled] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);
  const shownReported = React.useRef(false);

  const evidenceRef = React.useRef(onEvidence);
  evidenceRef.current = onEvidence;
  const causeRef = React.useRef(cause);
  causeRef.current = cause;

  React.useEffect(() => {
    if (shownReported.current) return;
    shownReported.current = true;
    evidenceRef.current?.({ phase: "shown", cause: causeRef.current });
  }, []);

  const settledText = settledCopy ?? DEFAULT_SETTLED;
  const retryAvailable = !settled && Boolean(retryLabel && onRetry);

  const handleRetry = async () => {
    if (!onRetry || retrying || settled) return;
    setRetrying(true);
    evidenceRef.current?.({ phase: "retry", cause: causeRef.current });
    let available = false;
    try {
      available = (await onRetry()).available;
    } catch {
      // A probe that throws is a probe that failed — settle honestly.
      available = false;
    }
    setRetrying(false);
    if (available) {
      // The caller's probe succeeded; the caller unmounts this card and
      // restores the real thing. Nothing to pretend here.
      evidenceRef.current?.({ phase: "recovered", cause: causeRef.current });
      return;
    }
    setSettled(true);
    evidenceRef.current?.({ phase: "settled", cause: causeRef.current });
  };

  const hitTarget = "var(--learner-hit-target, 48px)";
  const accent = accentColor ?? "var(--aivo-primary, #7C3AED)";

  const cardStyle: React.CSSProperties = {
    background: "var(--aivo-bg, #FFFFFF)",
    border: "1px solid var(--border-default, #E2E8F0)",
    borderRadius: compact ? 14 : 20,
    padding: compact ? "12px 14px" : "20px 22px",
    display: "flex",
    flexDirection: "column",
    gap: compact ? 10 : 14,
    ...style,
  };

  const buttonBase: React.CSSProperties = {
    minHeight: hitTarget,
    minWidth: hitTarget,
    borderRadius: 999,
    padding: "0 20px",
    fontWeight: 700,
    fontSize: compact ? 14 : 15,
    cursor: "pointer",
  };

  return (
    <div role="group" aria-label={toolName} className={className} style={cardStyle}>
      <AnnounceOnce
        message={settled ? settledText : announce}
        announceKey={settled ? "settled" : "shown"}
      />
      <div style={{ display: "flex", alignItems: "flex-start", gap: compact ? 10 : 12 }}>
        <span aria-hidden style={{ fontSize: compact ? 22 : 28, lineHeight: 1 }}>
          {icon}
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <p
            style={{
              margin: 0,
              fontWeight: 700,
              fontSize: compact ? 14.5 : 17,
              lineHeight: 1.35,
              color: "var(--fg-1, #0F172A)",
            }}
          >
            {toolName}
          </p>
          {(settled || body) && (
            <p
              style={{
                margin: 0,
                fontWeight: 600,
                fontSize: compact ? 13 : 14.5,
                lineHeight: 1.45,
                color: "var(--fg-3, #64748B)",
              }}
            >
              {settled ? settledText : body}
            </p>
          )}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
        }}
      >
        {/* Alternate FIRST — the primary, big accent button. */}
        <button
          type="button"
          onClick={onAlternate}
          style={{
            ...buttonBase,
            border: 0,
            background: accent,
            color: "#FFFFFF",
            flex: compact ? undefined : "1 1 auto",
          }}
        >
          {alternateLabel}
        </button>
        {retryAvailable && (
          <button
            type="button"
            onClick={() => void handleRetry()}
            disabled={retrying}
            aria-busy={retrying}
            style={{
              ...buttonBase,
              background: "transparent",
              border: "2px solid var(--border-default, #E2E8F0)",
              color: "var(--fg-2, #1E293B)",
              opacity: retrying ? 0.6 : 1,
            }}
          >
            {retryLabel}
          </button>
        )}
      </div>
    </div>
  );
}
