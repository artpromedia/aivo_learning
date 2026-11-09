"use client";

/**
 * PlaybackNonAudioTwin — an audio activity wrapper that declares its
 * non-audio twin up front.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 6 (playback + non-audio twin):
 * - The twin is a FIRST-CLASS, equal-credit alternative: it is a render prop
 *   (not a degraded fallback), its switcher button is styled identically to
 *   the audio one, and "Both ways count the same." is visible from the start.
 * - Muted audio auto-OFFERS the twin (a visible, worded offer banner);
 *   unavailable audio composes the truthful UnavailableCard whose primary
 *   alternate switches to the twin.
 * - Captions surface as a real text region in captioned/both modes.
 * - States: audio | captioned | visual-twin | both (data-state = mode).
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";
import { UnavailableCard, type UnavailableCardProps } from "./UnavailableCard.js";
import { useReducedMotion } from "./useReducedMotion.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { useAnnouncer } from "./internal/useAnnouncer.js";
import {
  ACCENT,
  BG_SOFT,
  BORDER,
  FG1,
  FG2,
  HIT_TARGET,
  bodyText,
  hintText,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

export type PlaybackMode = "audio" | "captioned" | "visual-twin" | "both";

export type PlaybackAudioStatus = "available" | "muted" | "unavailable";

export interface PlaybackNonAudioTwinLabels {
  surface: string;
  equalCredit: string;
  modeAudio: string;
  modeCaptioned: string;
  modeTwin: string;
  modeBoth: string;
  captionsTitle: string;
  mutedOffer: string;
  mutedOfferCta: string;
  announceTwin: string;
}

const DEFAULT_LABELS: PlaybackNonAudioTwinLabels = {
  surface: "Listen or see it",
  equalCredit: "Both ways count the same.",
  modeAudio: "Listen",
  modeCaptioned: "Listen + captions",
  modeTwin: "See it instead",
  modeBoth: "Both together",
  captionsTitle: "Captions",
  mutedOffer: "Sound is off right now. The see-it version works just as well.",
  mutedOfferCta: "Switch to the see-it version",
  announceTwin: "Showing the see-it version. It counts the same.",
};

export interface PlaybackNonAudioTwinProps {
  /** The audio activity (player UI etc.). */
  renderAudio: () => React.ReactNode;
  /** The equal-credit non-audio twin — first-class render prop. */
  renderTwin: () => React.ReactNode;
  /** Caption lines for the captioned/both modes. */
  captions?: string[];
  /** The caller's truthful audio capability status. */
  audioStatus?: PlaybackAudioStatus;
  initialMode?: PlaybackMode;
  onModeChange?: (mode: PlaybackMode) => void;
  labels?: Partial<PlaybackNonAudioTwinLabels>;
  registerScanTarget?: RegisterScanTarget;
  reducedMotion?: boolean;
  /**
   * Copy for the unavailable-audio card. `onAlternate` defaults to switching
   * to the twin — the honest alternate IS the twin.
   */
  unavailable?: Omit<UnavailableCardProps, "onAlternate"> & { onAlternate?: () => void };
  className?: string;
  style?: React.CSSProperties;
}

const MODES: PlaybackMode[] = ["audio", "captioned", "visual-twin", "both"];

export function PlaybackNonAudioTwin({
  renderAudio,
  renderTwin,
  captions,
  audioStatus = "available",
  initialMode,
  onModeChange,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  unavailable,
  className,
  style,
}: PlaybackNonAudioTwinProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();

  const [mode, setModeState] = React.useState<PlaybackMode>(initialMode ?? "audio");
  const setMode = React.useCallback(
    (m: PlaybackMode) => {
      setModeState(m);
      onModeChange?.(m);
      if (m === "visual-twin") announce(labels.announceTwin);
    },
    [onModeChange, announce, labels.announceTwin],
  );

  const modeLabel: Record<PlaybackMode, string> = {
    audio: labels.modeAudio,
    captioned: labels.modeCaptioned,
    "visual-twin": labels.modeTwin,
    both: labels.modeBoth,
  };

  const scanAudio = useScanTarget(registerScanTarget, {
    id: "playback:mode:audio",
    label: labels.modeAudio,
    activate: () => setMode("audio"),
  });
  const scanCaptioned = useScanTarget(registerScanTarget, {
    id: "playback:mode:captioned",
    label: labels.modeCaptioned,
    activate: () => setMode("captioned"),
  });
  const scanTwin = useScanTarget(registerScanTarget, {
    id: "playback:mode:visual-twin",
    label: labels.modeTwin,
    activate: () => setMode("visual-twin"),
  });
  const scanBoth = useScanTarget(registerScanTarget, {
    id: "playback:mode:both",
    label: labels.modeBoth,
    activate: () => setMode("both"),
  });
  const scanMutedCta = useScanTarget(
    registerScanTarget,
    {
      id: "playback:muted-offer",
      label: labels.mutedOfferCta,
      activate: () => setMode("visual-twin"),
    },
    audioStatus === "muted" && (mode === "audio" || mode === "captioned"),
  );
  const scanRefs: Record<PlaybackMode, (n: HTMLElement | null) => void> = {
    audio: scanAudio,
    captioned: scanCaptioned,
    "visual-twin": scanTwin,
    both: scanBoth,
  };

  // Audio truly unavailable while an audio-bearing mode is selected:
  // the truthful card, whose PRIMARY alternate is the twin.
  if (audioStatus === "unavailable" && (mode === "audio" || mode === "captioned" || mode === "both")) {
    const fallbackCopy: Omit<UnavailableCardProps, "onAlternate"> = unavailable ?? {
      toolName: "The sound isn't working right now",
      body: "No problem — the see-it version counts just the same.",
      alternateLabel: labels.modeTwin,
      icon: "🔈",
      announce: "The sound isn't working. The see-it version counts the same.",
    };
    return (
      <UnavailableCard
        {...fallbackCopy}
        onAlternate={unavailable?.onAlternate ?? (() => setMode("visual-twin"))}
      />
    );
  }

  const showAudio = mode === "audio" || mode === "captioned" || mode === "both";
  const showTwin = mode === "visual-twin" || mode === "both";
  const showCaptions = (mode === "captioned" || mode === "both") && (captions?.length ?? 0) > 0;

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={mode}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      {/* Declared up front: the twin sits beside audio with EQUAL styling. */}
      <div role="radiogroup" aria-label={labels.surface} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {MODES.map((m) => {
          const active = mode === m;
          return (
            <button
              key={m}
              ref={scanRefs[m] as (n: HTMLButtonElement | null) => void}
              type="button"
              role="radio"
              aria-checked={active}
              data-mode-button={m}
              className={focusRing}
              onClick={() => setMode(m)}
              style={{
                minHeight: HIT_TARGET,
                minWidth: HIT_TARGET,
                borderRadius: 999,
                padding: "0 16px",
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer",
                background: active ? "var(--aivo-primary-soft, #F3EEFD)" : "transparent",
                border: `2px solid ${active ? ACCENT : BORDER}`,
                color: FG1,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                transition: reducedMotion ? "none" : "border-color 120ms ease",
              }}
            >
              {modeLabel[m]}
              {active && <span aria-hidden>✓</span>}
            </button>
          );
        })}
      </div>
      <p data-equal-credit style={hintText}>
        {labels.equalCredit}
      </p>

      {/* Muted: auto-OFFER the twin in words. */}
      {audioStatus === "muted" && (mode === "audio" || mode === "captioned") && (
        <div
          data-muted-offer
          style={{
            border: `2px solid ${BORDER}`,
            borderRadius: 14,
            padding: "10px 12px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 10,
            background: BG_SOFT,
          }}
        >
          <p style={{ ...bodyText, flex: "1 1 auto" }}>
            <span aria-hidden>🔇</span> {labels.mutedOffer}
          </p>
          <button
            ref={scanMutedCta as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={() => setMode("visual-twin")}
            style={{
              minHeight: HIT_TARGET,
              borderRadius: 999,
              padding: "0 16px",
              fontWeight: 700,
              fontSize: 14,
              cursor: "pointer",
              border: 0,
              background: ACCENT,
              color: "#FFFFFF",
            }}
          >
            {labels.mutedOfferCta}
          </button>
        </div>
      )}

      {showAudio && <div data-audio-region>{renderAudio()}</div>}
      {showTwin && <div data-twin-region>{renderTwin()}</div>}

      {showCaptions && (
        <div
          data-captions-region
          style={{
            border: `2px solid ${BORDER}`,
            borderRadius: 14,
            padding: "10px 12px",
            background: BG_SOFT,
          }}
        >
          <p style={{ ...bodyText, marginBottom: 4 }}>{labels.captionsTitle}</p>
          {captions?.map((line, i) => (
            <p key={i} style={{ ...hintText, color: FG2 }}>
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
