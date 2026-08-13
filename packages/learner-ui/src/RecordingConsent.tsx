"use client";

/**
 * RecordingConsent — mic input wrapped in an explicit consent envelope.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 5 (recording + consent):
 * - Consent is asked IN CHILD TERMS before any capture UI is armed: the
 *   consent-needed state renders NO record button at all.
 * - The component NEVER touches getUserMedia — capture is injected as
 *   start/stop/play callbacks, so the package stays platform-agnostic and
 *   can never secretly record.
 * - NEVER auto-starts: recording begins only from an explicit press.
 * - The recording indicator is visible (dot + the word) and announced once.
 * - Deletion is honest: "gone means gone" — the delete button fires the
 *   caller's onDelete and the UI says it's gone, only because it asked the
 *   caller to make it gone.
 * - Simulated capture is labeled truthfully ("Pretend mode — not really
 *   recording") — a pretend mic never masquerades as a real one.
 * - A start() that fails is reported honestly: nothing was recorded.
 * - States: consent-needed → ready → recording → reviewing → accepted
 *   (gentle); mic-unavailable composes UnavailableCard (no record button).
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";
import { UnavailableCard, type UnavailableCardProps } from "./UnavailableCard.js";
import { useReducedMotion } from "./useReducedMotion.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { useAnnouncer } from "./internal/useAnnouncer.js";
import {
  ACCENT,
  BORDER,
  FG2,
  bodyText,
  hintText,
  quietButton,
  solidButton,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

/** Injected capture callbacks — the package never opens a microphone itself. */
export interface RecordingCapture {
  start: () => void | Promise<void>;
  stop: () => void | Promise<void>;
  /** Optional review playback of the take just captured. */
  play?: () => void | Promise<void>;
}

export type RecordingConsentState =
  | "consent-needed"
  | "ready"
  | "recording"
  | "reviewing"
  | "accepted"
  | "mic-unavailable";

export interface RecordingConsentLabels {
  surface: string;
  consentTitle: string;
  consentBody: string;
  consentYes: string;
  consentNo: string;
  record: string;
  stop: string;
  recordingIndicator: string;
  play: string;
  keep: string;
  deleteTake: string;
  acceptedNote: string;
  simulatedBadge: string;
  startFailedNote: string;
  announceRecording: string;
  announceStopped: string;
  announceDeleted: string;
  announceAccepted: string;
}

const DEFAULT_LABELS: RecordingConsentLabels = {
  surface: "Talk it out",
  consentTitle: "Can we record your voice for this activity?",
  consentBody: "Only if you say yes. You can listen first, and you can delete it any time.",
  consentYes: "Yes, you can record me",
  consentNo: "No thanks, not today",
  record: "Start recording",
  stop: "Stop",
  recordingIndicator: "Recording",
  play: "Listen to it",
  keep: "Keep it",
  deleteTake: "Delete it — gone means gone",
  acceptedNote: "Saved. Thanks for sharing your voice.",
  simulatedBadge: "Pretend mode — not really recording",
  startFailedNote: "The microphone didn't start, so nothing was recorded. Want to try again?",
  announceRecording: "Recording now.",
  announceStopped: "Recording stopped. You can listen, keep it, or delete it.",
  announceDeleted: "Deleted. It's gone for real.",
  announceAccepted: "Saved your recording.",
};

export interface RecordingConsentProps {
  capture: RecordingCapture;
  /** Truthful pretend mode — visibly labeled, still consent-gated. */
  simulated?: boolean;
  /** Called when the learner keeps the take. */
  onAccept: () => void;
  /** Called when the learner deletes the take — make it ACTUALLY gone. */
  onDelete: () => void;
  /** Consent decisions, for the caller's consent ledger. */
  onConsent?: (granted: boolean) => void;
  /** Declining consent hands over to the caller's alternative activity. */
  onDecline?: () => void;
  labels?: Partial<RecordingConsentLabels>;
  registerScanTarget?: RegisterScanTarget;
  reducedMotion?: boolean;
  /** Mic truly unavailable — composes UnavailableCard; no record button. */
  unavailable?: UnavailableCardProps;
  className?: string;
  style?: React.CSSProperties;
}

export function RecordingConsent({
  capture,
  simulated,
  onAccept,
  onDelete,
  onConsent,
  onDecline,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  unavailable,
  className,
  style,
}: RecordingConsentProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();

  const [phase, setPhase] = React.useState<Exclude<RecordingConsentState, "mic-unavailable">>(
    "consent-needed",
  );
  const [startFailed, setStartFailed] = React.useState(false);
  const busyRef = React.useRef(false);

  const consentYes = () => {
    onConsent?.(true);
    setPhase("ready");
  };
  const consentNo = () => {
    onConsent?.(false);
    onDecline?.();
  };

  const startRecording = async () => {
    if (busyRef.current || phase !== "ready") return;
    busyRef.current = true;
    setStartFailed(false);
    try {
      await capture.start();
      setPhase("recording");
      announce(labels.announceRecording);
    } catch {
      // Honest: the mic did not start; nothing was captured.
      setStartFailed(true);
    } finally {
      busyRef.current = false;
    }
  };

  const stopRecording = async () => {
    if (busyRef.current || phase !== "recording") return;
    busyRef.current = true;
    try {
      await capture.stop();
    } finally {
      busyRef.current = false;
    }
    setPhase("reviewing");
    announce(labels.announceStopped);
  };

  const deleteTake = () => {
    onDelete();
    setPhase("ready");
    announce(labels.announceDeleted);
  };

  const keepTake = () => {
    onAccept();
    setPhase("accepted");
    announce(labels.announceAccepted);
  };

  // Scan targets — armed only for controls that exist in the current phase.
  const scanConsentYes = useScanTarget(
    registerScanTarget,
    { id: "recording:consent-yes", label: labels.consentYes, activate: consentYes },
    phase === "consent-needed",
  );
  const scanConsentNo = useScanTarget(
    registerScanTarget,
    { id: "recording:consent-no", label: labels.consentNo, activate: consentNo },
    phase === "consent-needed" && Boolean(onDecline),
  );
  const scanRecord = useScanTarget(
    registerScanTarget,
    { id: "recording:record", label: labels.record, activate: () => void startRecording() },
    phase === "ready",
  );
  const scanStop = useScanTarget(
    registerScanTarget,
    { id: "recording:stop", label: labels.stop, activate: () => void stopRecording() },
    phase === "recording",
  );
  const scanPlay = useScanTarget(
    registerScanTarget,
    { id: "recording:play", label: labels.play, activate: () => void capture.play?.() },
    phase === "reviewing" && Boolean(capture.play),
  );
  const scanKeep = useScanTarget(
    registerScanTarget,
    { id: "recording:keep", label: labels.keep, activate: keepTake },
    phase === "reviewing",
  );
  const scanDelete = useScanTarget(
    registerScanTarget,
    { id: "recording:delete", label: labels.deleteTake, activate: deleteTake },
    phase === "reviewing",
  );

  if (unavailable) {
    // Mic-unavailable: the truthful card, and NO record affordance anywhere.
    return <UnavailableCard {...unavailable} />;
  }

  const simulatedBadge = simulated && (
    <span
      data-simulated-badge
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontWeight: 700,
        fontSize: 12.5,
        color: FG2,
        border: `2px solid ${BORDER}`,
        borderRadius: 999,
        padding: "4px 10px",
        alignSelf: "flex-start",
      }}
    >
      <span aria-hidden>🎭</span> {labels.simulatedBadge}
    </span>
  );

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={phase}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      {phase === "consent-needed" && (
        <>
          {/* Consent in child terms. NO record button exists yet. */}
          <p style={{ ...bodyText, fontSize: 16.5 }}>
            <span aria-hidden>🎙️</span> {labels.consentTitle}
          </p>
          <p style={hintText}>{labels.consentBody}</p>
          {simulatedBadge}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              ref={scanConsentYes as (n: HTMLButtonElement | null) => void}
              type="button"
              className={focusRing}
              onClick={consentYes}
              style={solidButton()}
            >
              {labels.consentYes}
            </button>
            {onDecline && (
              <button
                ref={scanConsentNo as (n: HTMLButtonElement | null) => void}
                type="button"
                className={focusRing}
                onClick={consentNo}
                style={quietButton()}
              >
                {labels.consentNo}
              </button>
            )}
          </div>
        </>
      )}

      {phase === "ready" && (
        <>
          {simulatedBadge}
          {startFailed && (
            <p data-start-failed style={{ ...hintText, color: FG2 }}>
              <span aria-hidden>🔇</span> {labels.startFailedNote}
            </p>
          )}
          <button
            ref={scanRecord as (n: HTMLButtonElement | null) => void}
            type="button"
            data-record-button
            className={focusRing}
            onClick={() => void startRecording()}
            style={solidButton()}
          >
            <span aria-hidden>●</span> {labels.record}
          </button>
        </>
      )}

      {phase === "recording" && (
        <>
          {simulatedBadge}
          {/* Visible + announced indicator: dot AND the word. */}
          <p
            data-recording-indicator
            style={{ ...bodyText, display: "flex", alignItems: "center", gap: 8 }}
          >
            <span
              aria-hidden
              style={{
                width: 12,
                height: 12,
                borderRadius: 999,
                background: ACCENT,
                display: "inline-block",
                animation: reducedMotion ? "none" : "aivo-lui-pulse 1.2s ease-in-out infinite",
              }}
            />
            {labels.recordingIndicator}
          </p>
          <button
            ref={scanStop as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={() => void stopRecording()}
            style={solidButton()}
          >
            <span aria-hidden>■</span> {labels.stop}
          </button>
        </>
      )}

      {phase === "reviewing" && (
        <>
          {simulatedBadge}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {capture.play && (
              <button
                ref={scanPlay as (n: HTMLButtonElement | null) => void}
                type="button"
                className={focusRing}
                onClick={() => void capture.play?.()}
                style={quietButton()}
              >
                <span aria-hidden>▶</span> {labels.play}
              </button>
            )}
            <button
              ref={scanKeep as (n: HTMLButtonElement | null) => void}
              type="button"
              className={focusRing}
              onClick={keepTake}
              style={solidButton()}
            >
              {labels.keep}
            </button>
            <button
              ref={scanDelete as (n: HTMLButtonElement | null) => void}
              type="button"
              className={focusRing}
              onClick={deleteTake}
              style={quietButton()}
            >
              {labels.deleteTake}
            </button>
          </div>
        </>
      )}

      {phase === "accepted" && (
        // Gentle: calm words, no fanfare.
        <p data-accepted style={{ ...bodyText, color: FG2 }}>
          <span aria-hidden>✓</span> {labels.acceptedNote}
        </p>
      )}
    </div>
  );
}
